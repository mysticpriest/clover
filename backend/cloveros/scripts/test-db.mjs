import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
const digest=x=>createHash('sha256').update(x).digest('hex')
export function makeDatabase(){
 const sqlite=new DatabaseSync(':memory:')
 for(const path of fs.readdirSync('migrations').sort())sqlite.exec(fs.readFileSync('migrations/'+path,'utf8'))
 let inject=false
 const db={prepare(sql){return {bind(...args){const p=sqlite.prepare(sql);return {first:()=>p.get(...args),all:()=>({results:p.all(...args)}),run:()=>p.run(...args),sql}}}},
 async batch(stmts){sqlite.exec('BEGIN');try{const r=[];for(let i=0;i<stmts.length;i++){if(inject&&i===6)throw Error('Injected rollback');let s=stmts[i];r.push(s.sql.startsWith('SELECT')?s.all():s.run())}sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}}}
 return {sqlite,env:{DB:db,CLOVER_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64')},inject(v){inject=v}}
}
export function fixtureUser(sqlite,role='owner',token='a'.repeat(43),email='owner@example.test'){
 sqlite.prepare('INSERT INTO clover_users(email,name,role,password_hash,must_rotate) VALUES(?,?,?,?,0)').run(email,role,role,'fixture-not-a-password')
 sqlite.prepare('INSERT INTO clover_sessions(token_digest,email,credential_version,expires) VALUES(?,?,1,?)').run(digest(token),email,Math.floor(Date.now()/1000)+3600)
 return '__Host-clover_session='+token
}
export function post(path,body={},cookie='',extras={}){
 return new Request('https://cloverb2b.online/cloveros/api/'+path,{method:'POST',headers:{Origin:'https://cloverb2b.online','Content-Type':'application/json','X-Clover':'1',...(cookie?{Cookie:cookie}:{}),...extras},body:JSON.stringify(body)})
}
