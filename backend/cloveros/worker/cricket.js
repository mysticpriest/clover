// Cricket snapshots are isolated from all existing CloverOS and HubSpot records.
const CK_METRICS='events outbound_calls inbound_calls connected_calls call_seconds timed_calls email_attempts email_bounces emails_sent email_replies message_attempts message_delivery_failures messages_sent message_replies qualified_outcomes meeting_outcomes opt_outs conversations positive_calls call_meetings callbacks voicemails verified_outbound_calls'.split(' ')
const ckZero=()=>Object.fromEntries(CK_METRICS.map(k=>[k,0]))
const ckAdd=(a,b)=>{for(const k of CK_METRICS){a[k]+=b[k];ckAssert(Number.isSafeInteger(a[k]),'Metric sum exceeds safe integer range. Split the export.')}return a}
const ckAssert=(ok,msg,status=400)=>{if(!ok)throw Object.assign(new Error(msg),{http:status})}
const ckObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const ckStr=(x,max=300)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f]/.test(x)
const ckInt=x=>Number.isSafeInteger(x)&&x>=0
const ckDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x
const ckNow=()=>new Date().toISOString()
const ckDays=(from,to,max=31)=>{
 ckAssert(ckDay(from)&&ckDay(to)&&from<=to&&to<=ckNow().slice(0,10),'Use a valid inclusive UTC range ending today or earlier.')
 let days=[];for(let t=Date.parse(from);t<=Date.parse(to);t+=86400000){days.push(new Date(t).toISOString().slice(0,10));ckAssert(days.length<=max,'Date range is too long. Select at most '+max+' days.')}
 return days
}
const ckArray=(x,name,max=20000)=>{ckAssert(Array.isArray(x)&&x.length<=max,name+' must be an array of at most '+max+' records. Split oversized exports.');return x}
function ckValidate(x){
 ckAssert(ckObj(x)&&x.schema==='cricket.cloveros.analytics'&&x.schema_version===1&&x.source==='cricket','Expected Cricket CloverOS analytics schema version 1. Export a new JSON from Cricket.')
 ckAssert(ckStr(x.source_office_id),'Missing or invalid source_office_id.')
 ckAssert(typeof x.exported_at==='string'&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?Z$/.test(x.exported_at)&&ckDay(x.exported_at.slice(0,10))&&Number.isFinite(Date.parse(x.exported_at))&&+new Date(x.exported_at)<=Date.now()+60000,'Invalid or future exported_at UTC timestamp. Re-export from Cricket.')
 const exported=new Date(x.exported_at).toISOString(),r=x.range,c=x.coverage
 ckAssert(ckObj(r)&&r.timezone==='UTC'&&r.inclusive===true,'Range must be inclusive UTC.')
 const days=ckDays(r.from,r.to)
 ckAssert(r.to<=exported.slice(0,10),'Export ends after its creation date.')
 ckAssert(ckObj(c)&&c.full_office===true&&c.activity==='documented_activity_including_archived_rollups'&&['legacy','account','disabled'].includes(c.employee_mode)&&typeof c.shift_data_available==='boolean'&&c.shift_data==='closed_only'&&typeof c.current_day_provisional==='boolean','Coverage must be a complete office snapshot with closed-only shift coverage.')
 ckAssert(c.current_day_provisional===(r.to===exported.slice(0,10)),'Provisional flag must match whether the export includes its current UTC day.')
 const dims={}
 for(const kind of ['clients','campaigns','employees']){
  const map=new Map()
  for(const v of ckArray(x[kind],kind,3000)){
   ckAssert(ckObj(v)&&ckStr(v.id)&&ckStr(v.name)&&!map.has(v.id),'Invalid or duplicate '+kind+' ID/name.')
   if(kind==='employees')ckAssert((v.kind==='work_as'&&v.id.startsWith('work-as:')&&v.id.length>8)||(v.kind==='account'&&v.id.startsWith('account:')&&v.id.length>8)||(v.kind==='unassigned'&&v.id==='unassigned'),'Employee kind and ID disagree: '+v.id)
   if(kind==='campaigns')ckAssert((v.client_id===null||dims.clients.has(v.client_id))&&(v.monthly_target===null||ckInt(v.monthly_target))&&typeof v.active==='boolean','Invalid campaign client, target or status: '+v.id)
   map.set(v.id,kind==='clients'?{id:v.id,name:v.name}:kind==='employees'?{id:v.id,name:v.name,kind:v.kind}:{id:v.id,name:v.name,client_id:v.client_id,monthly_target:v.monthly_target,active:v.active})
  }dims[kind]=map
 }
 const metrics=(v,label)=>{
  ckAssert(ckObj(v)&&Object.keys(v).length===CK_METRICS.length&&CK_METRICS.every(k=>ckInt(v[k])),label+' requires every metric as a nonnegative safe integer.')
  ckAssert(v.verified_outbound_calls<=v.outbound_calls&&v.call_meetings<=v.meeting_outcomes&&v.conversations<=v.connected_calls&&v.connected_calls<=v.outbound_calls&&v.call_meetings<=v.conversations,'Inconsistent call subsets in '+label+'.')
  return Object.fromEntries(CK_METRICS.map(k=>[k,v[k]]))
 }
 let activity=[],shifts=[],seen=new Set(),totals=ckZero()
 for(const v of ckArray(x.activity_daily,'activity_daily')){
  ckAssert(ckObj(v)&&days.includes(v.day)&&dims.employees.has(v.employee_id)&&(v.campaign_id===null||dims.campaigns.has(v.campaign_id)),'Activity row has an invalid day or missing employee/campaign reference.')
  let key=JSON.stringify([v.day,v.employee_id,v.campaign_id]);ckAssert(!seen.has(key),'Duplicate activity key: '+key);seen.add(key)
  let m=metrics(v.metrics,'activity '+v.day);ckAdd(totals,m);activity.push({day:v.day,employee:v.employee_id,campaign:v.campaign_id??'',metrics:m})
 }
 seen.clear()
 for(const v of ckArray(x.shift_daily,'shift_daily')){
  ckAssert(c.shift_data_available&&ckObj(v)&&days.includes(v.day)&&dims.employees.has(v.employee_id)&&ckInt(v.closed_shifts_started)&&ckInt(v.closed_shift_seconds),'Invalid shift row or shift data marked unavailable.')
  let key=JSON.stringify([v.day,v.employee_id]);ckAssert(!seen.has(key),'Duplicate shift key: '+key);seen.add(key);shifts.push({day:v.day,employee:v.employee_id,starts:v.closed_shifts_started,seconds:v.closed_shift_seconds})
 }
 const claimed=metrics(x.totals,'totals');for(const k of CK_METRICS)ckAssert(claimed[k]===totals[k],'Totals mismatch for '+k+'. Re-export from Cricket.')
 return {office:x.source_office_id,exported,days,coverage:c,dims,activity,shifts,totals}
}
async function ckBody(req){
 const limit=4*1024*1024;ckAssert(!req.headers.get('Content-Length')||+req.headers.get('Content-Length')<=limit,'File exceeds 4 MiB. Split the Cricket export.',413)
 const reader=req.body?.getReader();ckAssert(reader,'Missing JSON request.')
 let bytes=0,parts=[];while(true){let {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>limit){await reader.cancel();ckAssert(false,'File exceeds 4 MiB. Split the Cricket export.',413)}parts.push(value)}
 let all=new Uint8Array(bytes),off=0;for(const a of parts){all.set(a,off);off+=a.length}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all))}catch{ckAssert(false,'Invalid UTF-8 JSON. Upload the unmodified Cricket export.')}
}
const ckKinds=['employees','clients','campaigns']
const ckRows=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results
const ckCatalog=async(db,o)=>(await ckRows(db,'SELECT kind,id,metadata FROM cricket_catalog WHERE owner=?',o)).map(v=>({kind:v.kind,...JSON.parse(v.metadata)}))
const ckDimension=(kind,v,target)=>({...v,employee_kind:kind==='employees'?v.kind:undefined,kind,target})
const ckDimensions=async(db,o)=>(await ckRows(db,'SELECT kind,source_id,metadata,target_id,exported FROM cricket_dimension WHERE owner=?',o)).map(v=>({...ckDimension(v.kind,JSON.parse(v.metadata),v.target_id),exported:v.exported}))
const ckOffice=async(db,o)=>(await db.prepare('SELECT office FROM cricket_office WHERE owner=?').bind(o).first())?.office??null
const ckHistory=async(db,o)=>(await ckRows(db,'SELECT digest,office,exported,start_day,end_day,imported,totals,rows_count,shifts_count FROM cricket_import WHERE owner=? ORDER BY imported DESC LIMIT 100',o)).map(v=>({...v,totals:JSON.parse(v.totals)}))
async function ckRegisters(db,o,provided){
 const map=new Map((await ckCatalog(db,o)).map(v=>[JSON.stringify([v.kind,v.id]),v]))
 const incoming=[]
 const incomingKeys=new Set()
 for(const v of ckArray(provided??[],'Clover mapping directory',3000)){
  ckAssert(ckObj(v)&&ckKinds.includes(v.kind)&&ckStr(v.id)&&ckStr(v.name),'Invalid CloverOS mapping record.')
  if(v.kind==='clients'||v.kind==='campaigns')ckAssert(v.target===null||ckInt(v.target),'Invalid CloverOS target.')
  if(v.kind==='campaigns')ckAssert(v.client_id===null||ckStr(v.client_id),'Invalid CloverOS campaign client.')
  const m={kind:v.kind,id:v.id,name:v.name,...(v.kind!=='employees'?{target:v.target}:{}),...(v.kind==='campaigns'?{client_id:v.client_id}:{})}
  const k=JSON.stringify([m.kind,m.id]);ckAssert(!incomingKeys.has(k),'Duplicate CloverOS mapping directory entry.');incomingKeys.add(k);map.set(k,m);incoming.push(m)
 }
 for(const v of map.values())if(v.kind==='campaigns'&&v.client_id!==null)ckAssert(map.has(JSON.stringify(['clients',v.client_id])),'Campaign directory references a missing CloverOS client.')
 return {map,incoming}
}
async function ckMappings(db,o,s,body){
 const {map,incoming}=await ckRegisters(db,o,body.catalog)
 const known=new Map((await ckDimensions(db,o)).map(v=>[JSON.stringify([v.kind,v.id]),v]))
 if(s)for(const kind of ckKinds)for(const v of s.dims[kind].values()){let k=JSON.stringify([kind,v.id]),old=known.get(k);if(!old||s.exported>=old.exported)known.set(k,ckDimension(kind,v,old?.target??null))}
 const changes=[],seen=new Set()
 for(const m of ckArray(body.mappings??[],'mappings',9000)){
  ckAssert(ckObj(m)&&ckKinds.includes(m.kind)&&ckStr(m.id)&&(m.target===null||ckStr(m.target)),'Invalid mapping.')
  const k=JSON.stringify([m.kind,m.id]),v=known.get(k)
  ckAssert(v&&!seen.has(k),'Unknown or duplicate Cricket mapping: '+m.id);seen.add(k)
  ckAssert(m.target===null||map.has(JSON.stringify([m.kind,m.target])),'Select an existing CloverOS '+m.kind+' record.')
  ckAssert(m.id!=='unassigned'||m.kind!=='employees'||m.target===null,'Unassigned activity cannot be assigned to an employee.')
  v.target=m.target;changes.push(m)
 }
 for(const v of known.values())if(v.kind==='campaigns'&&v.target!==null){
  const target=map.get(JSON.stringify(['campaigns',v.target])), client=known.get(JSON.stringify(['clients',v.client_id]))
  ckAssert(target&&target.client_id===(client?.target??null),'Campaign '+v.name+' must map to a Clover campaign belonging to its mapped client (or both unassigned).')
 }
 return {incoming,changes,known}
}
async function ckDigest(s){
 const canonical={office:s.office,exported:s.exported,range:s.days,coverage:Object.fromEntries(['full_office','activity','employee_mode','shift_data_available','shift_data','current_day_provisional'].map(k=>[k,s.coverage[k]])),dimensions:ckKinds.map(k=>[...s.dims[k].values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)),activity:[...s.activity].sort((a,b)=>JSON.stringify([a.day,a.employee,a.campaign]).localeCompare(JSON.stringify([b.day,b.employee,b.campaign]))),shifts:[...s.shifts].sort((a,b)=>JSON.stringify([a.day,a.employee]).localeCompare(JSON.stringify([b.day,b.employee])))}
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(JSON.stringify(canonical)))),x=>x.toString(16).padStart(2,'0')).join('')
}
async function ckConflicts(db,o,s,digest){
 const office=await ckOffice(db,o)
 ckAssert(!office||office===s.office,'This CloverOS workspace is bound to a different Cricket office. Export from '+office+'.',409)
 const prior=await db.prepare('SELECT digest FROM cricket_import WHERE owner=? AND digest=?').bind(o,digest).first()
 const overlap=await ckRows(db,'SELECT day,exported FROM cricket_day WHERE owner=? AND day BETWEEN ? AND ? ORDER BY day',o,s.days[0],s.days.at(-1))
 const stale=overlap.filter(v=>v.exported>=s.exported).map(v=>v.day)
 return {office,duplicate:!!prior,overlap:overlap.map(v=>v.day),stale}
}
function ckChunk(rows){
 let chunks=[],group=[],size=0;for(const r of rows){let n=JSON.stringify(r).length*3; if(size+n>400000&&group.length){chunks.push(group);group=[];size=0}group.push(r);size+=n}if(group.length)chunks.push(group);return chunks
}
function ckMappingStatements(db,o,info){
 const q=(sql,...a)=>db.prepare(sql).bind(...a)
 let statements=[]
 for(const chunk of ckChunk(info.incoming))statements.push(q("INSERT INTO cricket_catalog(owner,kind,id,metadata) SELECT ?,json_extract(value,'$.kind'),json_extract(value,'$.id'),value FROM json_each(?) WHERE 1 ON CONFLICT(owner,kind,id) DO UPDATE SET metadata=excluded.metadata",o,JSON.stringify(chunk)))
 for(const chunk of ckChunk(info.changes))statements.push(q("UPDATE cricket_dimension SET target_id=(SELECT json_extract(value,'$.target') FROM json_each(?) WHERE json_extract(value,'$.kind')=cricket_dimension.kind AND json_extract(value,'$.id')=cricket_dimension.source_id) WHERE owner=? AND EXISTS (SELECT 1 FROM json_each(?) WHERE json_extract(value,'$.kind')=cricket_dimension.kind AND json_extract(value,'$.id')=cricket_dimension.source_id)",JSON.stringify(chunk),o,JSON.stringify(chunk)))
 return statements
}
async function ckCommit(db,o,s,digest,body,info){
 const c=await ckConflicts(db,o,s,digest)
 if(c.duplicate)return {duplicate:true}
 ckAssert(!c.stale.length,'Stale or conflicting export for '+c.stale.join(', ')+'. Download a newer snapshot.',409)
 ckAssert(c.office||body.bindOffice===s.office,'Explicitly confirm the Cricket office before the first import.')
 const q=(sql,...a)=>db.prepare(sql).bind(...a),from=s.days[0],to=s.days.at(-1),now=ckNow()
 // D1 batch is transactional. NOT NULL guard rejects concurrent stale or cross-office writes even after preview.
 let stm=[q('INSERT INTO cricket_office(owner,office) VALUES (?,?) ON CONFLICT(owner) DO NOTHING',o,s.office),
 q('INSERT INTO cricket_import(owner,digest,office,exported,start_day,end_day,imported,totals,rows_count,shifts_count) VALUES (?,?,CASE WHEN EXISTS(SELECT 1 FROM cricket_office WHERE owner=? AND office=?) AND NOT EXISTS(SELECT 1 FROM cricket_day WHERE owner=? AND day BETWEEN ? AND ? AND exported>=?) THEN ? ELSE NULL END,?,?,?,?,?,?,?)',o,digest,o,s.office,o,from,to,s.exported,s.office,s.exported,from,to,now,JSON.stringify(s.totals),s.activity.length,s.shifts.length)]
 for(const table of ['cricket_activity','cricket_shift','cricket_day'])stm.push(q('DELETE FROM '+table+' WHERE owner=? AND day BETWEEN ? AND ?',o,from,to))
 stm.push(q("INSERT INTO cricket_day(owner,day,exported,digest,shifts_available,provisional) SELECT ?,value,?,?,?,CASE WHEN value=? THEN 1 ELSE 0 END FROM json_each(?)",o,s.exported,digest,+s.coverage.shift_data_available,s.coverage.current_day_provisional?s.exported.slice(0,10):'',JSON.stringify(s.days)))
 for(const rows of ckChunk(s.activity))stm.push(q("INSERT INTO cricket_activity(owner,day,employee,campaign,metrics) SELECT ?,json_extract(value,'$.day'),json_extract(value,'$.employee'),json_extract(value,'$.campaign'),json_extract(value,'$.metrics') FROM json_each(?)",o,JSON.stringify(rows)))
 for(const rows of ckChunk(s.shifts))stm.push(q("INSERT INTO cricket_shift(owner,day,employee,starts,seconds) SELECT ?,json_extract(value,'$.day'),json_extract(value,'$.employee'),json_extract(value,'$.starts'),json_extract(value,'$.seconds') FROM json_each(?)",o,JSON.stringify(rows)))
 for(const kind of ckKinds)for(const rows of ckChunk([...s.dims[kind].values()]))stm.push(q("INSERT INTO cricket_dimension(owner,kind,source_id,metadata,exported) SELECT ?,?,json_extract(value,'$.id'),value,? FROM json_each(?) WHERE 1 ON CONFLICT(owner,kind,source_id) DO UPDATE SET metadata=excluded.metadata,exported=excluded.exported WHERE excluded.exported>=cricket_dimension.exported",o,kind,s.exported,JSON.stringify(rows)))
 stm.push(...ckMappingStatements(db,o,info))
 ckAssert(stm.length<=90,'Export is too large for one atomic transaction. Split the date range.')
 try{await db.batch(stm)}catch{const after=await ckConflicts(db,o,s,digest);if(after.duplicate)return {duplicate:true};ckAssert(!after.stale.length,'A newer import was saved while you were previewing. Re-export and retry.',409);ckAssert(false,'Import rolled back. No activity was changed. Retry or split the export.',409)}
 return {duplicate:false,imported:now,days:s.days.length}
}
const ckPct=(n,d)=>d?100*n/d:null
async function ckReport(db,o,from,to){
 const days=ckDays(from,to,366)
 const select=CK_METRICS.map(k=>"SUM(CAST(json_extract(metrics,'$."+k+"') AS INTEGER)) AS "+k).join(',')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const group=expr=>q('SELECT '+expr+','+select+' FROM cricket_activity WHERE owner=? AND day BETWEEN ? AND ? GROUP BY '+expr,o,from,to)
 // D1 batch provides one consistent read snapshot for every report grouping.
 const result=await db.batch([
 q('SELECT day,shifts_available,provisional,exported FROM cricket_day WHERE owner=? AND day BETWEEN ? AND ? ORDER BY day',o,from,to),
 q('SELECT kind,source_id,metadata,target_id,exported FROM cricket_dimension WHERE owner=?',o),
 q('SELECT kind,id,metadata FROM cricket_catalog WHERE owner=?',o),
 group('day'),group('employee'),group('campaign'),
 q('SELECT campaign,'+select+' FROM cricket_activity WHERE owner=? AND day BETWEEN ? AND ? AND day IN (SELECT day FROM cricket_day WHERE owner=? AND provisional=0) GROUP BY campaign',o,from,to,o),
 q('SELECT employee,SUM(seconds) AS seconds,SUM(starts) AS starts FROM cricket_shift WHERE owner=? AND day BETWEEN ? AND ? GROUP BY employee',o,from,to),
 q('SELECT MAX(imported) AS last FROM cricket_import WHERE owner=?',o)
 ])
 const [coverage,dimRows,catRows,daily,empRaw,campRaw,finalRaw,shifts,lastRows]=result.map(v=>v.results)
 const dims=dimRows.map(v=>({...ckDimension(v.kind,JSON.parse(v.metadata),v.target_id),exported:v.exported})),catalog=catRows.map(v=>({kind:v.kind,...JSON.parse(v.metadata)})),D=new Map(dims.map(v=>[JSON.stringify([v.kind,v.id]),v])),C=new Map(catalog.map(v=>[JSON.stringify([v.kind,v.id]),v]))
 const dim=(k,id)=>D.get(JSON.stringify([k,id])),dest=(k,v)=>C.get(JSON.stringify([k,v?.target]))
 const shiftComplete=coverage.length===days.length&&coverage.every(d=>d.shifts_available===1),available=coverage.filter(d=>d.shifts_available).length
 const totals=ckZero();daily.forEach(v=>ckAdd(totals,v))
 const dayMap=new Map(daily.map(d=>[d.day,d])),coverMap=new Map(coverage.map(d=>[d.day,d]))
 const trend=days.map(day=>({day,covered:coverMap.has(day),provisional:!!coverMap.get(day)?.provisional,metrics:dayMap.get(day)??ckZero()}))
 const employees=new Map(),campaigns=new Map(),clients=new Map()
 const add=(map,id,label,m,meta={})=>{let v=map.get(id);if(!v)map.set(id,v={id,label,metrics:ckZero(),...meta});if(m)ckAdd(v.metrics,m);return v}
 const emp=(id,m)=>{const d=dim('employees',id),t=dest('employees',d);return add(employees,t?'mapped:'+t.id:'source:'+id,t?t.name:d?.name??id,m,{mapped:!!t,seconds:0,starts:0})}
 empRaw.forEach(v=>emp(v.employee,v));shifts.forEach(v=>{const e=emp(v.employee);e.seconds+=v.seconds;e.starts+=v.starts})
 const camp=(id,m,final=false)=>{
 const d=dim('campaigns',id),t=dest('campaigns',d),clientDim=dim('clients',d?.client_id),client=dest('clients',clientDim)
 const a=add(campaigns,t?'mapped:'+t.id:'source:'+id,t?t.name:d?.name??'Unassigned campaign',final?null:m,{mapped:!!t,sourceTarget:d?.monthly_target??null,target:t?.target??null,final:0})
 const b=add(clients,client?'mapped:'+client.id:'source:'+(d?.client_id??''),client?client.name:clientDim?.name??'Unassigned client',final?null:m,{mapped:!!client,target:client?.target??null,final:0})
 if(final){a.final+=m.meeting_outcomes;b.final+=m.meeting_outcomes}
 }
 campRaw.forEach(v=>camp(v.campaign,v));finalRaw.forEach(v=>camp(v.campaign,v,true))
 // Include mapped catalog entries with zero outcomes when there is actual coverage.
 if(coverage.length){for(const v of catalog){if(v.kind==='employees'&&dims.some(d=>d.kind===v.kind&&d.target===v.id))add(employees,'mapped:'+v.id,v.name,null,{mapped:true,seconds:0,starts:0});if(v.kind==='clients'&&dims.some(d=>d.kind===v.kind&&d.target===v.id))add(clients,'mapped:'+v.id,v.name,null,{mapped:true,target:v.target,final:0});if(v.kind==='campaigns'&&dims.some(d=>d.kind===v.kind&&d.target===v.id))add(campaigns,'mapped:'+v.id,v.name,null,{mapped:true,target:v.target,final:0})}}
 const monthDays=new Date(Date.UTC(+from.slice(0,4),+from.slice(5,7),0)).getUTCDate(),now=ckNow().slice(0,10),monthEnd=from.slice(0,7)+'-'+String(monthDays).padStart(2,'0'),through=now<monthEnd?new Date(Date.parse(now)-86400000).toISOString().slice(0,10):monthEnd
 let finalized=coverage.filter(d=>!d.provisional&&d.day<=through).length
 let forecastOk=from.endsWith('-01')&&from.slice(0,7)===to.slice(0,7)&&through>=from&&to>=through&&finalized===ckDays(from,through).length
 for(const v of [...clients.values(),...campaigns.values()]){v.forecast=forecastOk&&v.mapped?Math.round(v.final*monthDays/finalized):null;v.progress=from.endsWith('-01')&&from.slice(0,7)===to.slice(0,7)&&v.mapped&&v.target?100*v.metrics.meeting_outcomes/v.target:null}
 for(const v of employees.values()){v.hours=shiftComplete?v.seconds/3600:null;v.knownHours=available?v.seconds/3600:null;v.productivity=shiftComplete&&v.seconds?v.metrics.outbound_calls*3600/v.seconds:null}
 return {from,to,covered:coverage.length,days:days.length,provisional:coverage.filter(x=>x.provisional).map(x=>x.day),shiftComplete,shiftDays:available,forecastOk,totals,trend,employees:[...employees.values()].sort((a,b)=>b.metrics.meeting_outcomes-a.metrics.meeting_outcomes),campaigns:[...campaigns.values()],clients:[...clients.values()],last:lastRows[0]?.last??null}
}
async function cricketApi(req,env,path){
 try{
 const member=await workspaceMember(req,env)
 ckAssert(member,'Cricket analytics is restricted to authorized CloverOS administrators.',403)
 const o=member.owner
 ckAssert(sameOriginPost(req),'Open CloverOS directly.',403)
 const db=env.DB;ckAssert(db,'CloverOS database is unavailable.',503)
 const b=await ckBody(req);ckAssert(ckObj(b),'Invalid request.')
 if(path==='status')return json({office:await ckOffice(db,o),catalog:await ckCatalog(db,o),dimensions:await ckDimensions(db,o),history:await ckHistory(db,o)})
 if(path==='report')return json(await ckReport(db,o,b.from,b.to))
 if(path==='map'){ckAssert(await ckOffice(db,o),'Import an office first.');let info=await ckMappings(db,o,null,b);await db.batch(ckMappingStatements(db,o,info));return json({saved:true})}
 ckAssert(['preview','commit'].includes(path),'Unknown action.',404)
 const s=ckValidate(b.snapshot),digest=await ckDigest(s),conflicts=await ckConflicts(db,o,s,digest)
 if(path==='preview')return json({...conflicts,digest,sourceOffice:s.office,exported:s.exported,days:s.days,coverage:s.coverage,totals:s.totals,activityRows:s.activity.length,shiftRows:s.shifts.length,dimensions:ckKinds.flatMap(k=>[...s.dims[k].values()].map(v=>ckDimension(k,v,null)))})
 if(conflicts.duplicate)return json({duplicate:true})
 ckAssert(b.digest===digest,'File changed since preview. Preview again.')
 const info=await ckMappings(db,o,s,b)
 return json(await ckCommit(db,o,s,digest,b,info))
 }catch(e){return fail(e.http?e.message:'Cricket request failed. No partial import was saved. Retry or contact the administrator.',e.http||500)}
}
