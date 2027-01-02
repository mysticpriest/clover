const enc = new TextEncoder()
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error,status=400)=>json({error},status)
async function secret(env,owner,value,seal){
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(env.CLOVER_ENCRYPTION_KEY),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt'])
 const bytes=seal?null:Uint8Array.from(atob(value),c=>c.charCodeAt(0))
 const iv=seal?crypto.getRandomValues(new Uint8Array(12)):bytes.slice(0,12)
 const opts={name:'AES-GCM',iv,additionalData:enc.encode(owner)}
 if(!seal)return new TextDecoder().decode(await crypto.subtle.decrypt(opts,key,bytes.slice(12)))
 const encrypted=await crypto.subtle.encrypt(opts,key,enc.encode(value))
 return btoa(String.fromCharCode(...iv,...new Uint8Array(encrypted)))
}
async function hub(token,path){
 return fetch('https://api.hubapi.com'+path,{redirect:'error',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(12000)})
}
async function api(req,env,path){
 const member=await workspaceMember(req,env)
 if(!member)return fail('Sign in with an authorized CloverOS account.',403)
 const owner=member.owner
 if(member.role!=='owner'&&['connect','replace','disconnect'].includes(path))return fail('Only the workspace owner can manage the HubSpot service key.',403)
 if(!sameOriginPost(req))return fail('Open CloverOS directly to continue.',403)
 if(!env.DB||!env.CLOVER_ENCRYPTION_KEY)return fail('The secure connection store is unavailable.',503)
 const db=env.DB
 if(path==='disconnect'){
 await db.batch([db.prepare('DELETE FROM hubspot_connections WHERE owner=?').bind(owner),db.prepare('DELETE FROM hubspot_sync_records WHERE owner=?').bind(owner),db.prepare('DELETE FROM hubspot_sync_sources WHERE owner=?').bind(owner),db.prepare('DELETE FROM hubspot_sync_settings WHERE owner=?').bind(owner)])
 return json({connected:false})
 }
 const saved=await db.prepare('SELECT sealed FROM hubspot_connections WHERE owner=?').bind(owner).first()
 if(path==='status')return json({connected:!!saved})
 if(path.startsWith('sync-'))return hsSyncApi(req,env,member,path,saved)
 if(!['connect','deals','contacts','replace'].includes(path))return fail('Unknown action.')
 const input=await req.json()
 if(path==='connect'&&saved)return fail('Disconnect your existing account first.')
 if(path!=='connect'&&!saved)return fail('Connect your HubSpot account first.')
 const token=saved&&path!=='replace'?await secret(env,owner,saved.sealed,false):String(input.key||'').trim()
 if(!/^[!-~]{10,500}$/.test(token))return fail('Enter the complete HubSpot service key.')
 if(path==='contacts'||path==='replace'){
 const properties=['firstname','lastname','company','jobtitle','email','phone','mobilephone']
 const after=String(input.after??'')
 if(after&&!/^\d{1,32}$/.test(after))return fail('Invalid page.')
 const q=path==='contacts'?String(input.query||'').trim():''
 if(q.length>180)return fail('Shorten your search to 180 characters.')
 const route='/crm/v3/objects/contacts'
 const params={properties,limit:100,...(after?{after}:{})}
 const res=q?await fetch('https://api.hubapi.com'+route+'/search',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(12000),body:JSON.stringify({...params,query:q})}):await hub(token,route+'?'+new URLSearchParams({...params,properties:properties.join(',')}))
 if(!res.ok)return fail(({401:'HubSpot rejected the key. Check that it is active.',403:'Contact access requires crm.objects.contacts.read. Update your key with both read permissions.',429:'HubSpot rate limit reached. Retry shortly.',400:'Try a narrower search.'})[res.status]||'HubSpot could not load contacts.',res.status)
 const data=await res.json()
 if(!Array.isArray(data.results))return fail('Unexpected HubSpot response.',502)
 const contacts=data.results.map(({id,properties:p})=>({id,name:[p.firstname,p.lastname].filter(Boolean).join(' ')||'Unnamed contact',company:p.company,title:p.jobtitle,email:p.email,phone:p.phone,mobile:p.mobilephone}))
 if(path==='replace'){
 const verify=await hub(token,'/crm/v3/objects/deals?limit=1&properties=dealname')
 if(!verify.ok||!Array.isArray((await verify.json()).results))return fail('Could not verify crm.objects.deals.read. Your existing key is unchanged.')
 await db.prepare('UPDATE hubspot_connections SET sealed=? WHERE owner=?').bind(await secret(env,owner,token,true),owner).run()
 }
 return json({connected:true,contacts,after:data.paging?.next?.after||null})
 }
 const query=new URLSearchParams({limit:'100',properties:'dealname,dealstage,pipeline,amount,deal_currency_code,closedate'})
 if(input.after&&/^\d{1,32}$/.test(input.after))query.set('after',input.after)
 const res=await hub(token,'/crm/v3/objects/deals?'+query)
 if(!res.ok)return fail(({401:'HubSpot rejected this key. Check that it is active.',403:'HubSpot denied deal access. Check crm.objects.deals.read and your account permissions.',429:'HubSpot rate limit reached. Try again shortly.'})[res.status]||'HubSpot could not load deals. Try again later.',res.status)
 const data=await res.json()
 if(!Array.isArray(data.results))return fail('Unexpected HubSpot response.',502)
 const stages=new Map()
 try{
 const p=await hub(token,'/crm/v3/pipelines/deals')
 if(p.ok)for(const pipe of (await p.json()).results)for(const s of pipe.stages)stages.set(pipe.id+':'+s.id,[pipe.label,s.label])
 }catch{}
 const deals=data.results.map(({id,properties:p})=>{
 const [pipeline,stage]=stages.get(p.pipeline+':'+p.dealstage)||[p.pipeline,p.dealstage]
 return {id,name:p.dealname||'Unnamed deal',pipeline,stage,amount:p.amount,currency:p.deal_currency_code,close:p.closedate?.slice(0,10)}
 })
 if(!saved)await db.prepare('INSERT INTO hubspot_connections (owner,sealed) VALUES (?,?)').bind(owner,await secret(env,owner,token,true)).run()
 return json({connected:true,deals,after:data.paging?.next?.after||null,labels:stages.size>0})
}

const secureHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Strict-Transport-Security':'max-age=31536000'}
function privatePage(body,login=false){
 const csp=login?"default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"
 return new Response(body,{headers:{...secureHeaders,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':csp}})
}
function goTo(url,path){return new Response(null,{status:302,headers:{...secureHeaders,Location:new URL(path,url).href}})}
function asset(body,type){return new Response(body,{headers:{...secureHeaders,'Content-Type':type}})}
export default {async scheduled(controller,env){await hsScheduled(controller,env)},async fetch(req,env){
 const url=new URL(req.url),path=url.pathname
 // No fallback worker hostname: the route is the existing public apex.
 if(url.hostname!=='cloverb2b.online'||url.protocol!=='https:')return new Response('Not found',{status:404})
 try{
 if(path.startsWith('/cloveros/api/auth/'))return await auth(req,env,path.slice('/cloveros/api/auth/'.length))
 if(path.startsWith('/cloveros/api/workspace/'))return await workspaceApi(req,env,path.slice('/cloveros/api/workspace/'.length))
 if(path.startsWith('/cloveros/api/cricket/'))return await cricketApi(req,env,path.slice('/cloveros/api/cricket/'.length))
 if(path.startsWith('/cloveros/api/hubspot/'))return await api(req,env,path.slice('/cloveros/api/hubspot/'.length))
 if(req.method!=='GET'&&req.method!=='HEAD')return new Response('Method not allowed',{status:405})
 if(path==='/login')return goTo(url,'/login/')
 if(path==='/login/'||path==='/login/index.html'){
  const m=await sessionMember(req,env)
  return m?goTo(url,m.rotate?'/cloveros/change-password':'/cloveros'):privatePage(loginHtml,true)
 }
 if(path==='/cloveros/change-password'){
  const m=await sessionMember(req,env)
  return m?privatePage(changeHtml,true):goTo(url,'/login/')
 }
 if(path==='/cloveros/clover.svg')return asset(logo,'image/svg+xml')
 if(path==='/cloveros/login.css')return asset(loginCss,'text/css;charset=utf-8')
 if(path==='/cloveros/login.js')return asset(loginScript,'application/javascript;charset=utf-8')
 if(path==='/cloveros/inspect.js')return asset(inspectScript,'application/javascript;charset=utf-8')
 if(path==='/cloveros'||path==='/cloveros/'||path==='/cloveros/index.html'){
  const m=await sessionMember(req,env)
  return m?m.rotate?goTo(url,'/cloveros/change-password'):privatePage(html):goTo(url,'/login/')
 }
 return new Response('Not found',{status:404,headers:secureHeaders})
 }catch{return fail('CloverOS could not process this request. Please try again.',503)}
}}

