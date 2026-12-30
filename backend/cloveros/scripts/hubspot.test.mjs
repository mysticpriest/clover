import worker from '../dist/worker.mjs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import {makeDatabase,fixtureUser,post} from './test-db.mjs'
const {sqlite:db,env}=makeDatabase()
const own=fixtureUser(db,'owner'),steven=fixtureUser(db,'admin','b'.repeat(43),'steven@example.test')
const key='mock-secret-only'
globalThis.fetch=async(url,options)=>{
 assert.ok(url.startsWith('https://api.hubapi.com/crm/v3/'))
 assert.equal(options.method,undefined)
 if(options.headers.Authorization!=='Bearer '+key)return new Response(null,{status:401})
 return Response.json(url.includes('/pipelines/')?{results:[{id:'default',label:'Agency',stages:[{id:'a',label:'Discovery'}]}]}:{results:[{id:1,properties:{dealname:'Sample',dealstage:'a',pipeline:'default',amount:'400'}}],paging:{next:{after:'123'}}})
}
async function call(action,body={},user='owner'){
 const req=post('hubspot/'+action,body,user==='owner'?own:user==='steven'?steven:'')
 let r=await worker.fetch(req,env);const out=await r.text()
 assert.ok(!out.includes(key))
 return {status:r.status,...JSON.parse(out)}
}
assert.equal((await call('status',{},'')).status,403)
assert.equal((await call('connect',{key:'not-valid-key'})).status,401)
assert.equal((await call('status')).connected,false)
assert.equal((await call('connect',{key})).deals[0].stage,'Discovery')
assert.ok(!db.prepare('SELECT sealed FROM hubspot_connections').get().sealed.includes(key))
assert.equal((await call('status',{},'other')).status,403)
assert.equal((await call('deals',{},'steven')).after,'123')
assert.equal((await call('disconnect',{},'steven')).status,403)
assert.equal((await call('status',{},'steven')).connected,true)
assert.equal((await call('deals')).after,'123')
assert.equal((await call('deals',{after:'123'})).deals[0].name,'Sample')
assert.equal((await call('disconnect')).connected,false)
assert.equal((await call('status')).connected,false)
console.log('Passed')
assert.equal((await call('connect',{key})).connected,true)
const dealsMock=globalThis.fetch
let seen=false
globalThis.fetch=async(url,opts)=>{
 const auth=opts.headers.Authorization
 if(url.includes('/deals')){
 if(auth==='Bearer contacts-only')return new Response(null,{status:403})
 return dealsMock(url,{...opts,headers:{Authorization:'Bearer '+key}})
 }
 assert.ok(url.startsWith('https://api.hubapi.com/crm/v3/objects/contacts'))
 if(auth==='Bearer '+key)return new Response(null,{status:403})
 if(url.endsWith('/search')){
 const payload=JSON.parse(opts.body)
 assert.equal(payload.query,'Example')
 assert.equal(payload.after,'123')
 seen=true
 }else assert.ok(!opts.method)
 return Response.json({results:[{id:'123',properties:{firstname:'Example',lastname:'Person',email:'test@example.org',phone:'123',internal:'hidden'}}],paging:{next:{after:'123'}}})
}
assert.equal((await call('contacts')).status,403)
assert.equal((await call('replace',{key:'contacts-only'})).status,400)
assert.equal((await call('contacts')).status,403)
const r=await call('replace',{key:'both-scopes-key'})
assert.equal(r.contacts[0].name,'Example Person')
assert.equal(r.contacts[0].internal,undefined)
assert.equal((await call('contacts',{query:'Example',after:r.after})).contacts[0].phone,'123')
assert.ok(seen)
assert.equal((await call('contacts',{},'other')).status,403)
assert.equal((await call('deals')).status,200)
assert.equal((await call('disconnect')).connected,false)
console.log('Contacts passed')
