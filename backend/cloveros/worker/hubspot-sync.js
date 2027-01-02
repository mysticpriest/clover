// One-way, background HubSpot sync. Source generations are published only after all pages succeed.
const hsKinds=['deals','contacts','companies','owners','payments','employees','payroll'];
const hsOptional=new Set(['employees','payroll']);
const hsMaxPagesPerTick=8,hsMaxPagesPerSnapshot=200,hsLeaseSeconds=180;
const hsString=(v,max=300)=>typeof v==='string'?v.slice(0,max):'';
const hsId=v=>{const s=String(v??'');if(!/^[A-Za-z0-9_-]{1,100}$/.test(s))throw Error('Invalid source record ID. Previous snapshot retained.');return s};
const hsProp=v=>typeof v==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(v);
const hsCurrency=v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v)?v:null;
const hsAmount=v=>(typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1e12?Number(v):null;
const hsBool=v=>v===true||v==='true'?true:v===false||v==='false'?false:null;
function hsDay(v){
 if(typeof v!=='string'&&typeof v!=='number')return null;
 const t=/^\d{12,13}$/.test(String(v))?Number(v):v;
 if(typeof t==='string'&&!/^\d{4}-\d{2}-\d{2}(?:T.*Z)?$/.test(t))return null;
 const d=new Date(t);if(Number.isNaN(d.getTime()))return null;const day=d.toISOString().slice(0,10);return typeof t==='string'&&day!==t.slice(0,10)?null:day
}
function hsValidateConfig(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['employees','payroll','dealCurrency'].includes(k)))throw Error('Invalid sync configuration.');
 const out={employees:null,payroll:null,dealCurrency:null};
 if(input.dealCurrency){out.dealCurrency=hsCurrency(input.dealCurrency);if(!out.dealCurrency)throw Error('Enter the confirmed three-letter HubSpot deal currency.')}
 for(const k of hsOptional){
  const x=input[k];if(x==null)continue;
  const fields=k==='employees'?['name','status']:['employee','amount','date','currency'];
  if(typeof x!=='object'||Array.isArray(x)||!/^2-\d{1,20}$/.test(x.objectType)||Object.keys(x).some(a=>a!=='objectType'&&!fields.includes(a)))throw Error('Select the HubSpot custom object ID (2-…) and internal property names.');
  const clean={objectType:x.objectType};
  for(const f of fields){if(k==='employees'&&f==='status'&&!x[f])continue;if(!hsProp(x[f]))throw Error('Invalid '+k+' '+f+' property.');clean[f]=x[f]}
  out[k]=clean
 }
 return out
}
async function hsTag(sealed){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(sealed))),b=>b.toString(16).padStart(2,'0')).join('')}
function hsSafeError(e){return e instanceof Error&&/^HubSpot (?:rejected|denied|rate limit|returned|could not)|^Source |^Invalid source |^Snapshot /.test(e.message)?e.message:'Synchronization could not finish. Previous snapshot retained. Retry later.'}
async function hsGet(token,path){
 const r=await hub(token,path);
 if(!r.ok)throw Error(({401:'HubSpot rejected the saved key. Ask the owner to update it.',403:'HubSpot denied access. Check the read-only object scopes.',429:'HubSpot rate limit reached. Sync will retry later.'})[r.status]||'HubSpot could not load data. Retry later.');
 const result=await r.json();if(!Array.isArray(result?.results))throw Error('HubSpot returned an unexpected response.');return result
}
async function hsStages(token){
 try{const p=await hsGet(token,'/crm/v3/pipelines/deals'),m=new Map();
 for(const pipe of p.results)for(const s of (pipe.stages||[])){const closed=hsBool(s.metadata?.isClosed),prob=s.metadata?.probability;let outcome=closed===true?(prob!=null&&prob!==''&&Number(prob)===1?'won':prob!=null&&prob!==''&&Number(prob)===0?'lost':'unknown'):closed===false?'open':'unknown';m.set(String(pipe.id)+':'+String(s.id),{pipeline:hsString(pipe.label),stage:hsString(s.label),outcome})}return m
 }catch{return new Map()}
}
function hsRecord(kind,r,config,stages){
 const id=hsId(r.id),p=r.properties||{},base={id};let data,month=null,amount=null,currency=null,outcome=null;
 if(kind==='deals'){
  const meta=stages.get(String(p.pipeline)+':'+String(p.dealstage)),won=hsBool(p.hs_is_closed_won),closed=hsBool(p.hs_is_closed);
  outcome=won===true?'won':closed===true&&won===false?'lost':closed===false?'open':meta?.outcome||'unknown';
  amount=hsAmount(p.amount);currency=hsCurrency(p.deal_currency_code)||config.dealCurrency||null;const close=hsDay(p.closedate);month=close?.slice(0,7)||null;
  data={...base,name:hsString(p.dealname)||'Unnamed deal',stage:meta?.stage||hsString(p.dealstage),pipeline:meta?.pipeline||hsString(p.pipeline),ownerId:hsString(p.hubspot_owner_id,100),amount,currency,close,outcome};
 }else if(kind==='contacts')data={...base,name:[hsString(p.firstname),hsString(p.lastname)].filter(Boolean).join(' ')||'Unnamed contact',company:hsString(p.company),title:hsString(p.jobtitle),email:hsString(p.email),phone:hsString(p.phone),mobile:hsString(p.mobilephone)};
 else if(kind==='companies')data={...base,name:hsString(p.name)||'Unnamed company',domain:hsString(p.domain),industry:hsString(p.industry),ownerId:hsString(p.hubspot_owner_id,100)};
 else if(kind==='owners')data={...base,name:[hsString(r.firstName),hsString(r.lastName)].filter(Boolean).join(' ')||'Unnamed CRM owner',archived:r.archived===true};
 else if(kind==='payments'){const date=hsDay(p.hs_initiated_date);month=date?.slice(0,7)||null;amount=hsAmount(p.hs_initial_amount);currency=hsCurrency(p.hs_currency_code);outcome=hsString(p.hs_latest_status,50)||'unknown';data={...base,date,amount,currency,status:outcome}}
 else if(kind==='employees'){const m=config.employees;data={...base,name:hsString(p[m.name])||'Unnamed employee',status:hsString(p[m.status])}}
 else if(kind==='payroll'){const m=config.payroll;amount=hsAmount(p[m.amount]);currency=hsCurrency(p[m.currency]);const date=hsDay(p[m.date]);month=date?.slice(0,7)||null;data={...base,employee:hsString(p[m.employee]),date,amount,currency};outcome='recorded'}
 return {id,data:JSON.stringify(data),month,amount,currency,outcome}
}
function hsPath(kind,config,after){
 const props={payments:['hs_initial_amount','hs_currency_code','hs_initiated_date','hs_latest_status'],deals:['dealname','dealstage','pipeline','amount','deal_currency_code','closedate','hs_is_closed_won','hs_is_closed','hubspot_owner_id'],contacts:['firstname','lastname','company','jobtitle','email','phone','mobilephone'],companies:['name','domain','industry','hubspot_owner_id']};
 const q=new URLSearchParams({limit:'100',archived:'false'});if(after)q.set('after',after)
 if(kind==='owners')return '/crm/v3/owners?'+q
 const type=hsOptional.has(kind)?config[kind].objectType:kind==='payments'?'commerce_payments':kind;
 const fields=hsOptional.has(kind)?Object.entries(config[kind]).filter(([k])=>k!=='objectType').map(([,v])=>v):props[kind];
 q.set('properties',[...new Set(fields)].join(','));
 return '/crm/v3/objects/'+type+'?'+q
}
async function hsSettings(db,owner){
 const r=await db.prepare('SELECT config,revision FROM hubspot_sync_settings WHERE owner=?').bind(owner).first();
 return {config:hsValidateConfig(r?JSON.parse(r.config):{}),revision:r?.revision??0}
}
const hsRevision=(kind,revision)=>hsOptional.has(kind)||kind==='deals'?revision:0
async function hsSyncOne(env,owner,sealed,kind){
 if(!hsKinds.includes(kind))throw Error('Invalid source.');
 const db=env.DB,{config,revision}=await hsSettings(db,owner);if(hsOptional.has(kind)&&!config[kind])return {kind,status:'not_configured'};
 const tag=await hsTag(sealed),rev=hsRevision(kind,revision),lease=crypto.randomUUID(),now=Math.floor(Date.now()/1000),stamp=new Date().toISOString();
 // Reset cursor and hide the old mirror if credentials or field mapping changed.
 await db.prepare(`INSERT INTO hubspot_sync_sources(owner,kind,credential_tag,revision) SELECT ?,?,?,?
 WHERE EXISTS(SELECT 1 FROM hubspot_connections WHERE owner=? AND sealed=?) AND (?=0 OR COALESCE((SELECT revision FROM hubspot_sync_settings WHERE owner=?),0)=?)
 ON CONFLICT(owner,kind) DO UPDATE SET credential_tag=excluded.credential_tag,revision=excluded.revision,
 live_generation=NULL,live_at=NULL,live_count=NULL,pending_generation=NULL,pending_cursor=NULL,pending_pages=0,lease=NULL,lease_until=0,error=NULL
 WHERE hubspot_sync_sources.credential_tag<>excluded.credential_tag OR hubspot_sync_sources.revision<>excluded.revision`).bind(owner,kind,tag,rev,owner,sealed,hsOptional.has(kind)||kind==='deals'?1:0,owner,rev).run()
 const start=await db.prepare(`UPDATE hubspot_sync_sources SET lease=?,lease_until=?,attempt_at=?,error=NULL,pending_generation=COALESCE(pending_generation,?)
 WHERE owner=? AND kind=? AND credential_tag=? AND revision=? AND (lease IS NULL OR lease_until<?)
 AND EXISTS(SELECT 1 FROM hubspot_connections WHERE owner=? AND sealed=?) AND (?=0 OR COALESCE((SELECT revision FROM hubspot_sync_settings WHERE owner=?),0)=?) RETURNING pending_generation,pending_cursor,pending_pages`).bind(lease,now+hsLeaseSeconds,stamp,crypto.randomUUID(),owner,kind,tag,rev,now,owner,sealed,hsOptional.has(kind)||kind==='deals'?1:0,owner,rev).first()
 if(!start)return {kind,status:'busy'};
 let cursor=start.pending_cursor,pages=start.pending_pages,generation=start.pending_generation;
 try{
  const token=await secret(env,owner,sealed,false),stages=kind==='deals'?await hsStages(token):new Map();
  for(let i=0;i<hsMaxPagesPerTick;i++){
   if(pages>=hsMaxPagesPerSnapshot)throw Error('Snapshot exceeds safe pagination capacity. Contact your administrator to increase the sync capacity.');
   const raw=await hsGet(token,hsPath(kind,config,cursor));
   if(raw.results.length>100)throw Error('HubSpot returned an oversized page.');
   const rows=raw.results.map(r=>hsRecord(kind,r,config,stages));
   const next=raw.paging?.next?.after==null?null:String(raw.paging.next.after);
   if(next&&(next.length>300||next===cursor))throw Error('HubSpot returned an invalid paging cursor.');
   // One D1 statement per provider page, unique source IDs; no duplicate revenue if the API repeats an ID.
   const args=[owner,kind,generation,JSON.stringify(rows),owner,kind,tag,rev,lease,owner,sealed];
   const write=db.prepare(`INSERT INTO hubspot_sync_records(owner,kind,generation,source_id,data,month,amount,currency,outcome)
    SELECT ?,?,?,json_extract(j.value,'$.id'),json_extract(j.value,'$.data'),json_extract(j.value,'$.month'),json_extract(j.value,'$.amount'),json_extract(j.value,'$.currency'),json_extract(j.value,'$.outcome')
    FROM json_each(?) j WHERE EXISTS(SELECT 1 FROM hubspot_sync_sources WHERE owner=? AND kind=? AND credential_tag=? AND revision=? AND lease=?)
    AND EXISTS(SELECT 1 FROM hubspot_connections WHERE owner=? AND sealed=?)
    ON CONFLICT(owner,kind,generation,source_id) DO UPDATE SET data=excluded.data,month=excluded.month,amount=excluded.amount,currency=excluded.currency,outcome=excluded.outcome`).bind(...args);
   pages++;
   const step=db.prepare(`UPDATE hubspot_sync_sources SET pending_cursor=?,pending_pages=? WHERE owner=? AND kind=? AND credential_tag=? AND revision=? AND lease=? AND EXISTS(SELECT 1 FROM hubspot_connections WHERE owner=? AND sealed=?)`).bind(next,pages,owner,kind,tag,rev,lease,owner,sealed);
   await db.batch([write,step]);
   if(!next){
    const when=new Date().toISOString();
    const done=await db.prepare(`UPDATE hubspot_sync_sources SET live_generation=?,live_at=?,live_count=(SELECT COUNT(*) FROM hubspot_sync_records WHERE owner=? AND kind=? AND generation=?),
      pending_generation=NULL,pending_cursor=NULL,pending_pages=0,lease=NULL,lease_until=0,error=NULL
      WHERE owner=? AND kind=? AND credential_tag=? AND revision=? AND lease=? AND EXISTS(SELECT 1 FROM hubspot_connections WHERE owner=? AND sealed=?) RETURNING live_count`).bind(generation,when,owner,kind,generation,owner,kind,tag,rev,lease,owner,sealed).first()
    if(!done)return {kind,status:'superseded'};
    // Only clean generations not referenced by current live/pending pointers. A new run cannot lose its staged records.
    await db.prepare(`DELETE FROM hubspot_sync_records WHERE owner=? AND kind=? AND NOT EXISTS(SELECT 1 FROM hubspot_sync_sources s WHERE s.owner=hubspot_sync_records.owner AND s.kind=hubspot_sync_records.kind AND (s.live_generation=hubspot_sync_records.generation OR s.pending_generation=hubspot_sync_records.generation))`).bind(owner,kind).run()
    return {kind,status:'success',count:done.live_count,syncedAt:when}
   }
   cursor=next;
  }
  await db.prepare('UPDATE hubspot_sync_sources SET lease=NULL,lease_until=0 WHERE owner=? AND kind=? AND credential_tag=? AND revision=? AND lease=?').bind(owner,kind,tag,rev,lease).run()
  return {kind,status:'in_progress',pages}
 }catch(e){
  const error=hsSafeError(e);
  // Retain the last complete data; restart a failed generation from the beginning next time.
  await db.prepare('UPDATE hubspot_sync_sources SET pending_generation=NULL,pending_cursor=NULL,pending_pages=0,lease=NULL,lease_until=0,error=? WHERE owner=? AND kind=? AND credential_tag=? AND revision=? AND lease=?').bind(error,owner,kind,tag,rev,lease).run()
  await db.prepare(`DELETE FROM hubspot_sync_records WHERE owner=? AND kind=? AND generation=? AND NOT EXISTS(SELECT 1 FROM hubspot_sync_sources s WHERE s.owner=hubspot_sync_records.owner AND s.kind=hubspot_sync_records.kind AND (s.live_generation=hubspot_sync_records.generation OR s.pending_generation=hubspot_sync_records.generation))`).bind(owner,kind,generation).run()
  return {kind,status:'error',error}
 }
}
function hsValidMonth(v){return typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v)}
async function hsSnapshot(db,owner,sealed,month,role){
 const tag=await hsTag(sealed),{config,revision}=await hsSettings(db,owner);
 const r=await db.prepare('SELECT kind,revision,live_generation,live_at,live_count,pending_generation,pending_pages,lease_until,attempt_at,error FROM hubspot_sync_sources WHERE owner=? AND credential_tag=?').bind(owner,tag).all();
 const current=new Map(r.results.filter(x=>x.revision===hsRevision(x.kind,revision)).map(x=>[x.kind,x]));
 const sources=hsKinds.map(kind=>{const s=current.get(kind),configured=!hsOptional.has(kind)||!!config[kind];return {kind,configured,available:configured&&!!s?.live_generation,count:configured?s?.live_count??null:null,lastSuccessful:configured?s?.live_at??null:null,lastAttempt:configured?s?.attempt_at??null:null,status:!configured?'not_configured':s?.error?'error':s?.pending_generation?'in_progress':s?.live_generation?(Date.now()-Date.parse(s.live_at)>90*60000?'stale':'synced'):'waiting',error:configured?s?.error??null:null}});
 const sums=async(kind,outcome)=>{
  const s=current.get(kind);if(!s?.live_generation||hsOptional.has(kind)&&!config[kind])return null;
  const q=await db.prepare(`SELECT currency,SUM(amount) AS amount,COUNT(amount) AS count FROM hubspot_sync_records WHERE owner=? AND kind=? AND generation=? AND month=? AND outcome=? GROUP BY currency`).bind(owner,kind,s.live_generation,month,outcome).all();
  const missing=await db.prepare(`SELECT COUNT(*) AS n FROM hubspot_sync_records WHERE owner=? AND kind=? AND generation=? AND outcome=? AND (month IS NULL OR (month=? AND (amount IS NULL OR currency IS NULL)))`).bind(owner,kind,s.live_generation,outcome,month).first();
  return {byCurrency:q.results.filter(x=>x.currency&&x.amount!==null).map(x=>({currency:x.currency,amount:x.amount,count:x.count})),incomplete:missing?.n??0}
 }
 const revenue=await sums('deals','won'),payroll=await sums('payroll','recorded'),payments=await sums('payments','succeeded');
 const unknown=async()=>{const s=current.get('deals');if(!s?.live_generation)return null;return (await db.prepare("SELECT COUNT(*) AS n FROM hubspot_sync_records WHERE owner=? AND kind='deals' AND generation=? AND outcome='unknown'").bind(owner,s.live_generation).first())?.n??0};
 return {connected:true,month,sources,revenue,payroll,payments,unknownDealOutcomes:await unknown(),...(role==='owner'?{config}:{})}
}
async function hsSyncApi(req,env,member,path,saved){
 if(!saved)return fail('Connect your HubSpot account first.',409);
 const db=env.DB,owner=member.owner;
 const raw=await req.text();if(raw.length>16000)return fail('Request too large.',413);
 let input;try{input=JSON.parse(raw||'{}')}catch{return fail('Invalid JSON.')}
 if(!input||typeof input!=='object'||Array.isArray(input))return fail('Invalid request.');
 if(path==='sync-config'){
  if(member.role!=='owner')return fail('Only the workspace owner can configure HubSpot mappings.',403);
  let config;try{config=hsValidateConfig(input)}catch(e){return fail(e.message)}
  const previous=await hsSettings(db,owner);if(JSON.stringify(previous.config)===JSON.stringify(config))return json({saved:true});
  await db.prepare(`INSERT INTO hubspot_sync_settings(owner,config,revision) VALUES(?,?,1) ON CONFLICT(owner) DO UPDATE SET config=excluded.config,revision=hubspot_sync_settings.revision+1`).bind(owner,JSON.stringify(config)).run()
  return json({saved:true})
 }
 if(path==='sync-now'){
  if(!hsKinds.includes(input.kind))return fail('Choose a source to sync.');
  return json(await hsSyncOne(env,owner,saved.sealed,input.kind))
 }
 if(path==='sync-status'){
  const month=input.month||new Date().toISOString().slice(0,7);if(!hsValidMonth(month))return fail('Choose a valid reporting month.');
  return json(await hsSnapshot(db,owner,saved.sealed,month,member.role))
 }
 if(path==='sync-records'){
  const k=input.kind,offset=input.offset??0;if(!hsKinds.includes(k)||!Number.isSafeInteger(offset)||offset<0||offset>20000)return fail('Invalid record page.');
  if(k==='payroll'&&member.role!=='owner')return fail('Only the owner can view individual HubSpot payroll records.',403);
  const tag=await hsTag(saved.sealed),{revision,config}=await hsSettings(db,owner);
  if(hsOptional.has(k)&&!config[k])return json({records:[],available:false,next:null});
  const s=await db.prepare('SELECT live_generation,live_count,live_at FROM hubspot_sync_sources WHERE owner=? AND kind=? AND credential_tag=? AND revision=?').bind(owner,k,tag,hsRevision(k,revision)).first();
  if(!s?.live_generation)return json({records:[],available:false,next:null});
  const r=await db.prepare('SELECT data FROM hubspot_sync_records WHERE owner=? AND kind=? AND generation=? ORDER BY source_id LIMIT 50 OFFSET ?').bind(owner,k,s.live_generation,offset).all()
  return json({records:r.results.map(x=>JSON.parse(x.data)),available:true,next:offset+50<s.live_count?offset+50:null,count:s.live_count,syncedAt:s.live_at})
 }
 return fail('Unknown sync action.',404)
}
// Each five-minute tick services one source. Each source is visited every 35 minutes.
// Large mirrors resume paging on their next tick; partial generations stay invisible.
async function hsScheduled(controller,env){
 if(!env.DB||!env.CLOVER_ENCRYPTION_KEY)return;
 const kind=hsKinds[Math.floor(controller.scheduledTime/300000)%hsKinds.length];
 const connections=await env.DB.prepare('SELECT owner,sealed FROM hubspot_connections ORDER BY owner LIMIT 1').bind().all()
 for(const c of connections.results)await hsSyncOne(env,c.owner,c.sealed,kind)
}
