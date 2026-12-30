import assert from 'node:assert/strict'
import test from 'node:test'
import {randomBytes,scryptSync} from 'node:crypto'
import worker from '../dist/worker.mjs'
import {makeDatabase,post,fixtureUser} from './test-db.mjs'
const {sqlite,env}=makeDatabase()
const pwd='temporary-test-only-long-password'
const salt=randomBytes(16),stored='scrypt-v1$'+salt.toString('base64url')+'$'+scryptSync(pwd,salt,32,{N:16384,r:8,p:5,maxmem:32*1024*1024}).toString('base64url')
sqlite.prepare('INSERT INTO clover_users(email,name,role,password_hash,must_rotate) VALUES(?,?,?,?,1)').run('admin@example.test','Test admin','admin',stored)
async function call(path,payload={},session='',extra={}){return worker.fetch(post(path,payload,session,extra),env)}
const get=(path,session='',extra={})=>worker.fetch(new Request('https://cloverb2b.online'+path,{headers:{...(session?{Cookie:session}:{}),...extra}}),env)
test('independent login, forced password change, and opaque sessions',async()=>{
 assert.equal((await get('/cloveros')).headers.get('location'),'https://cloverb2b.online/login/')
 const html=await (await get('/login/')).text()
 assert.match(html,/Sign in to CloverOS/)
 assert.doesNotMatch(html,/ChatGPT|chatgpt\.site|admin@example\.test|scrypt-v1/)
 assert.equal((await get('/cloveros','',{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'})).status,302)
 assert.equal((await call('workspace/state',{},'',{'oai-authenticated-user-email':'owner@example.test','oai-authenticated-user-id':'owner'})).status,403)
 assert.equal((await call('auth/login',{email:'admin@example.test',password:pwd},'',{Origin:'https://evil.example'})).status,403)
 const bad=await call('auth/login',{email:'admin@example.test',password:'bad'})
 assert.equal(bad.status,401)
 const signed=await call('auth/login',{email:'admin@example.test',password:pwd})
 assert.equal(signed.status,200)
 assert.deepEqual(await signed.json(),{redirect:'/cloveros/change-password'})
 const header=signed.headers.get('set-cookie')
 assert.match(header,/HttpOnly; SameSite=Strict/)
 assert.match(header,/Secure/)
 const temp=header.split(';')[0]
 assert.equal((await get('/cloveros',temp)).headers.get('location'),'https://cloverb2b.online/cloveros/change-password')
 assert.equal((await call('workspace/state',{},temp)).status,403)
 for(const route of ['cricket/status','hubspot/status'])assert.equal((await call(route,{},temp)).status,403)
 assert.equal((await call('auth/change-password',{currentPassword:pwd,newPassword:'short'},temp)).status,400)
 const change=await call('auth/change-password',{currentPassword:pwd,newPassword:'a-new-long-password-test-only'},temp)
 assert.equal(change.status,200)
 const session=change.headers.get('set-cookie').split(';')[0]
 assert.equal((await get('/cloveros',session)).status,200)
 assert.equal((await get('/cloveros',temp)).status,302)
 assert.equal((await call('workspace/state',{},session)).status,200)
 assert.equal(sqlite.prepare('SELECT must_rotate FROM clover_users WHERE email=?').get('admin@example.test').must_rotate,0)
 assert.notEqual(sqlite.prepare('SELECT password_hash FROM clover_users WHERE email=?').get('admin@example.test').password_hash,stored)
 assert.notEqual(sqlite.prepare('SELECT token_digest FROM clover_sessions').get().token_digest,session.split('=')[1])
 assert.equal((await call('auth/logout',{},session)).status,200)
 assert.equal((await call('workspace/state',{},session)).status,403)
})
test('rate limiting, no external origin or fallback host',async()=>{
 for(let i=0;i<6;i++)assert.equal((await call('auth/login',{email:'missing@example.test',password:'x'},'',{'CF-Connecting-IP':'198.51.100.1'})).status,401)
 assert.equal((await call('auth/login',{email:'missing@example.test',password:'x'},'',{'CF-Connecting-IP':'198.51.100.1'})).status,429)
 assert.equal((await worker.fetch(new Request('https://cloveros.example.net/login/'),env)).status,404)
})
test('authorized roles share records, conflicting writes rejected',async()=>{
 const owner=fixtureUser(sqlite,'owner'),admin=fixtureUser(sqlite,'admin','b'.repeat(43),'second@example.test')
 const data={clients:[{id:'c1',name:'Client',fee:1500,target:10,rep:'r1'}],team:[{id:'r1',name:'SDR',pay:400}],logs:[],deals:[],costs:[]}
 let r=await call('workspace/save',{revision:0,data},owner);assert.equal(r.status,200)
 const a=await call('workspace/state',{},admin);assert.equal(a.status,200)
 const j=await a.json();assert.deepEqual(j.data,data);assert.equal(j.person.role,'admin')
 const change=structuredClone(data);change.clients[0].fee=1800
 assert.equal((await call('workspace/save',{revision:1,data:change},admin)).status,200)
 assert.equal((await call('workspace/save',{revision:1,data},owner)).status,409)
 assert.equal((await call('hubspot/disconnect',{},admin)).status,403)
 assert.equal((await call('workspace/save',{revision:2,data},admin,{Origin:'https://another.example'})).status,403)
})
