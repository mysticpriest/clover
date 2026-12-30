// Authentication uses only server-verified, opaque sessions. Request headers cannot grant access.
import { scrypt, timingSafeEqual, randomBytes, createHash } from 'node:crypto'
import { Buffer } from 'node:buffer'
const SESSION_COOKIE='__Host-clover_session'
const SESSION_SECONDS=12*60*60
const WORKSPACE='cloverb2b'
const HASH_PARAMS={N:16384,r:8,p:5,maxmem:32*1024*1024}
const nowSeconds=()=>Math.floor(Date.now()/1000)
const digest=value=>createHash('sha256').update(value).digest('hex')
const base64=bytes=>Buffer.from(bytes).toString('base64url')
const derive=(password,salt)=>new Promise((resolve,reject)=>scrypt(password,salt,32,HASH_PARAMS,(error,key)=>error?reject(error):resolve(key)))
async function hashPassword(password){
 const salt=randomBytes(16)
 return 'scrypt-v1$'+base64(salt)+'$'+base64(await derive(password,salt))
}
async function verifyPassword(password,hash){
 // Unknown accounts still perform the same expensive operation.
 const parts=(hash||'scrypt-v1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA').split('$')
 if(parts.length!==3||parts[0]!=='scrypt-v1'||!/^[-_A-Za-z0-9]{22}$/.test(parts[1])||!/^[-_A-Za-z0-9]{43}$/.test(parts[2]))return false
 const salt=Buffer.from(parts[1],'base64url'),expected=Buffer.from(parts[2],'base64url')
 const actual=await derive(password,salt)
 return !!hash&&expected.length===actual.length&&timingSafeEqual(expected,actual)
}
function readSession(req){
 const cookies=req.headers.get('Cookie')||''
 const matches=cookies.split(';').map(x=>x.trim()).filter(x=>x.startsWith(SESSION_COOKIE+'='))
 if(matches.length!==1)return null
 const raw=matches[0].slice(SESSION_COOKIE.length+1)
 return /^[A-Za-z0-9_-]{43}$/.test(raw)?raw:null
}
function cookie(token,maxAge=SESSION_SECONDS){
 return SESSION_COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+maxAge
}
async function sessionMember(req,env){
 const token=readSession(req)
 if(!token||!env.DB)return null
 const row=await env.DB.prepare('SELECT u.email,u.name,u.role,u.must_rotate,u.credential_version,u.password_hash FROM clover_sessions s JOIN clover_users u ON u.email=s.email AND u.credential_version=s.credential_version WHERE s.token_digest=? AND s.expires>? AND u.active=1').bind(digest(token),nowSeconds()).first()
 if(!row)return null
 return {email:row.email,name:row.name,role:row.role,owner:WORKSPACE,rotate:row.must_rotate===1,version:row.credential_version,hash:row.password_hash}
}
async function workspaceMember(req,env){
 const m=await sessionMember(req,env)
 return m&&!m.rotate?m:null
}
function sameOriginPost(req){
 return req.method==='POST'&&req.headers.get('Content-Type')==='application/json'&&req.headers.get('X-Clover')==='1'&&req.headers.get('Origin')===new URL(req.url).origin&&(!req.headers.has('Sec-Fetch-Site')||req.headers.get('Sec-Fetch-Site')==='same-origin')
}
async function newSession(db,email,version){
 const token=base64(randomBytes(32))
 await db.prepare('INSERT INTO clover_sessions(token_digest,email,credential_version,expires) VALUES(?,?,?,?)').bind(digest(token),email,version,nowSeconds()+SESSION_SECONDS).run()
 return token
}
function authResponse(body,status=200,token,clear=false){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
 if(clear)headers['Set-Cookie']=cookie('',0)
 else if(token)headers['Set-Cookie']=cookie(token)
 return Response.json(body,{status,headers})
}
async function throttle(db,req,email,action){
 const bucket=Math.floor(nowSeconds()/600),ip=req.headers.get('CF-Connecting-IP')||'local'
 const scopes=[[digest(action+':ip:'+ip),18],[digest(action+':pair:'+ip+':'+email),6]]
 const query='INSERT INTO clover_auth_rate(key,bucket,hits) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN bucket=excluded.bucket THEN hits+1 ELSE 1 END,bucket=excluded.bucket RETURNING hits'
 const counts=await Promise.all(scopes.map(async ([key,max])=>({max,row:await db.prepare(query).bind(key,bucket).first()})))
 // Bound storage growth; these records hold digests only, not the raw IP or supplied email.
 await db.prepare('DELETE FROM clover_auth_rate WHERE bucket<?').bind(bucket-144).run()
 return counts.every(({max,row})=>row&&row.hits<=max)
}
async function auth(bodyRequest,env,path){
 if(!sameOriginPost(bodyRequest))return authResponse({error:'Open the CloverOS login directly.'},403)
 if(!env.DB)return authResponse({error:'CloverOS authentication is unavailable.'},503)
 const db=env.DB,member=await sessionMember(bodyRequest,env)
 if(path==='logout'){
  const token=readSession(bodyRequest)
  if(token)await db.prepare('DELETE FROM clover_sessions WHERE token_digest=?').bind(digest(token)).run()
  return authResponse({redirect:'/login/'},200,null,true)
 }
 if(!['login','change-password'].includes(path))return authResponse({error:'Not found.'},404)
 const raw=await bodyRequest.text()
 if(raw.length>8192)return authResponse({error:'Invalid request.'},400)
 let payload;try{payload=JSON.parse(raw)}catch{return authResponse({error:'Invalid request.'},400)}
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return authResponse({error:'Invalid request.'},400)
 if(path==='login'){
  const email=typeof payload.email==='string'?payload.email.trim().toLowerCase():''
  const password=payload.password
  if(email.length>254||typeof password!=='string'||password.length<1||password.length>256)return authResponse({error:'Invalid email or password.'},401)
  if(!await throttle(db,bodyRequest,email,'login'))return authResponse({error:'Too many sign-in attempts. Try again in 10 minutes.'},429)
  const user=await db.prepare('SELECT email,role,must_rotate,credential_version,password_hash FROM clover_users WHERE email=? AND active=1').bind(email).first()
  const valid=await verifyPassword(password,user?.password_hash)
  if(!user||!valid)return authResponse({error:'Invalid email or password.'},401)
  await db.prepare('DELETE FROM clover_sessions WHERE expires<=?').bind(nowSeconds()).run()
  const prior=readSession(bodyRequest)
  if(prior)await db.prepare('DELETE FROM clover_sessions WHERE token_digest=?').bind(digest(prior)).run()
  const token=await newSession(db,user.email,user.credential_version)
  return authResponse({redirect:user.must_rotate?'/cloveros/change-password':'/cloveros'},200,token)
 }
 if(!member)return authResponse({error:'Sign in first.'},401)
 const old=payload.currentPassword,next=payload.newPassword
 if(typeof old!=='string'||old.length<1||old.length>256||typeof next!=='string'||next.length<14||next.length>256||old===next)return authResponse({error:'Choose a new password of at least 14 characters, different from the temporary password.'},400)
 if(!await throttle(db,bodyRequest,member.email,'password-change'))return authResponse({error:'Too many attempts. Try again in 10 minutes.'},429)
 if(!await verifyPassword(old,member.hash))return authResponse({error:'The current password is incorrect.'},401)
 const passwordHash=await hashPassword(next)
 const updated=await db.prepare('UPDATE clover_users SET password_hash=?,must_rotate=0,credential_version=credential_version+1 WHERE email=? AND credential_version=? RETURNING credential_version').bind(passwordHash,member.email,member.version).first()
 if(!updated)return authResponse({error:'Your account changed. Sign in again.'},409)
 // All prior sessions fail immediately because their credential version no longer matches.
 await db.prepare('DELETE FROM clover_sessions WHERE email=?').bind(member.email).run()
 const token=await newSession(db,member.email,updated.credential_version)
 return authResponse({redirect:'/cloveros'},200,token)
}
