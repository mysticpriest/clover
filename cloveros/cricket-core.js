/* Existing Cricket v1 validator, adapted for atomic browser storage. */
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

const ckKinds=['employees','clients','campaigns']
const ckDimension=(kind,v,target)=>({...v,employee_kind:kind==='employees'?v.kind:undefined,kind,target})
async function ckDigest(s){
 const canonical={office:s.office,exported:s.exported,range:s.days,coverage:Object.fromEntries(['full_office','activity','employee_mode','shift_data_available','shift_data','current_day_provisional'].map(k=>[k,s.coverage[k]])),dimensions:ckKinds.map(k=>[...s.dims[k].values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)),activity:[...s.activity].sort((a,b)=>JSON.stringify([a.day,a.employee,a.campaign]).localeCompare(JSON.stringify([b.day,b.employee,b.campaign]))),shifts:[...s.shifts].sort((a,b)=>JSON.stringify([a.day,a.employee]).localeCompare(JSON.stringify([b.day,b.employee])))}
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical)))),x=>x.toString(16).padStart(2,'0')).join('')
}

const ckKey=(kind,id)=>JSON.stringify([kind,id])
function ckEmpty(){return {office:null,history:[],coverage:[],dimensions:[],catalog:[],activity:[],shifts:[]}}
function ckConflictState(state,s,digest){
 ckAssert(!state.office||state.office===s.office,'This browser workspace is bound to a different Cricket office: '+state.office+'.',409)
 const overlap=state.coverage.filter(v=>s.days.includes(v.day))
 return {office:state.office,duplicate:state.history.some(v=>v.digest===digest),overlap:overlap.map(v=>v.day).sort(),stale:overlap.filter(v=>v.exported>=s.exported).map(v=>v.day).sort()}
}
function ckMapState(state,s,body){
 const map=new Map(state.catalog.map(v=>[ckKey(v.kind,v.id),v])),incoming=new Set()
 for(const v of ckArray(body.catalog??[],'Clover mapping directory',3000)){
  ckAssert(ckObj(v)&&ckKinds.includes(v.kind)&&ckStr(v.id)&&ckStr(v.name),'Invalid mapping directory record.')
  if(v.kind!=='employees')ckAssert(v.target===null||ckInt(v.target),'Invalid Clover target.')
  if(v.kind==='campaigns')ckAssert(v.client_id===null||ckStr(v.client_id),'Invalid Clover campaign client.')
  const k=ckKey(v.kind,v.id);ckAssert(!incoming.has(k),'Duplicate Clover mapping directory entry.');incoming.add(k)
  map.set(k,{kind:v.kind,id:v.id,name:v.name,...(v.kind!=='employees'?{target:v.target}:{}),...(v.kind==='campaigns'?{client_id:v.client_id}:{})})
 }
 for(const v of map.values())if(v.kind==='campaigns'&&v.client_id!==null)ckAssert(map.has(ckKey('clients',v.client_id)),'Campaign references a missing Clover client.')
 const known=new Map(state.dimensions.map(v=>[ckKey(v.kind,v.id),v]))
 if(s)for(const kind of ckKinds)for(const v of s.dims[kind].values()){
  const k=ckKey(kind,v.id),old=known.get(k)
  if(!old||s.exported>=old.exported)known.set(k,{...ckDimension(kind,v,old?.target??null),exported:s.exported})
 }
 const seen=new Set()
 for(const m of ckArray(body.mappings??[],'mappings',9000)){
  ckAssert(ckObj(m)&&ckKinds.includes(m.kind)&&ckStr(m.id)&&(m.target===null||ckStr(m.target)),'Invalid mapping.')
  const k=ckKey(m.kind,m.id),v=known.get(k);ckAssert(v&&!seen.has(k),'Unknown or duplicate Cricket mapping: '+m.id);seen.add(k)
  ckAssert(m.target===null||map.has(ckKey(m.kind,m.target)),'Select an existing CloverOS record.')
  ckAssert(m.id!=='unassigned'||m.kind!=='employees'||m.target===null,'Unassigned activity cannot be assigned to an employee.')
  known.set(k,{...v,target:m.target})
 }
 for(const v of known.values())if(v.kind==='campaigns'&&v.target!==null){
  const target=map.get(ckKey('campaigns',v.target)),client=known.get(ckKey('clients',v.client_id))
  ckAssert(target&&target.client_id===(client?.target??null),'Campaign '+v.name+' must belong to its mapped Clover client.')
 }
 state.catalog=[...map.values()];state.dimensions=[...known.values()]
}
function ckCommitState(state,s,digest,body){
 const c=ckConflictState(state,s,digest);if(c.duplicate)return {duplicate:true}
 ckAssert(!c.stale.length,'Stale or conflicting export for '+c.stale.join(', ')+'. Download a newer snapshot.',409)
 ckAssert(c.office||body.bindOffice===s.office,'Explicitly confirm the Cricket office before the first import.')
 ckMapState(state,s,body)
 const now=ckNow(),replaced=new Set(s.days)
 state.office=s.office
 state.coverage=state.coverage.filter(v=>!replaced.has(v.day)).concat(s.days.map(day=>({day,exported:s.exported,digest,shifts_available:+s.coverage.shift_data_available,provisional:+(s.coverage.current_day_provisional&&day===s.exported.slice(0,10))})))
 state.activity=state.activity.filter(v=>!replaced.has(v.day)).concat(s.activity)
 state.shifts=state.shifts.filter(v=>!replaced.has(v.day)).concat(s.shifts)
 state.history.unshift({digest,office:s.office,exported:s.exported,start_day:s.days[0],end_day:s.days.at(-1),imported:now,totals:s.totals,rows_count:s.activity.length,shifts_count:s.shifts.length})
 return {duplicate:false,imported:now,days:s.days.length}
}
function ckReportState(state,from,to){
 const days=ckDays(from,to,366),range=new Set(days),coverage=state.coverage.filter(v=>range.has(v.day)).sort((a,b)=>a.day.localeCompare(b.day)),dims=state.dimensions,catalog=state.catalog,D=new Map(dims.map(v=>[ckKey(v.kind,v.id),v])),C=new Map(catalog.map(v=>[ckKey(v.kind,v.id),v]))
 const activity=state.activity.filter(v=>range.has(v.day)),shiftRows=state.shifts.filter(v=>range.has(v.day)),finalizedDays=new Set(coverage.filter(v=>!v.provisional).map(v=>v.day))
 const group=(list,field)=>{let out=new Map();for(const v of list){let a=out.get(v[field]);if(!a){a={[field]:v[field],...ckZero()};out.set(v[field],a)}ckAdd(a,v.metrics)}return [...out.values()]}
 const daily=group(activity,'day'),empRaw=group(activity,'employee'),campRaw=group(activity,'campaign'),finalRaw=group(activity.filter(v=>finalizedDays.has(v.day)),'campaign')
 const sm=new Map()
 for(const v of shiftRows){const a=sm.get(v.employee)||{employee:v.employee,seconds:0,starts:0};a.seconds+=v.seconds;a.starts+=v.starts;ckAssert(ckInt(a.seconds)&&ckInt(a.starts),'Shift totals exceed safe limits.');sm.set(v.employee,a)}
 const shifts=[...sm.values()],lastRows=state.history.length?[{last:state.history.map(v=>v.imported).sort().at(-1)}]:[]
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
function ckValidateBackup(s){
 ckAssert(ckObj(s)&&['history','coverage','dimensions','catalog','activity','shifts'].every(k=>Array.isArray(s[k])),'Invalid Cricket backup.')
 ckAssert(s.office===null||ckStr(s.office),'Invalid office identity.')
 ckAssert(s.office!==null||['history','coverage','dimensions','catalog','activity','shifts'].every(k=>!s[k].length),'Unbound backup contains data.')
 const unique=(a,k,msg)=>{const m=new Set();for(const x of a){const id=k(x);ckAssert(!m.has(id),msg);m.add(id)}return m}
 const checkMetrics=m=>{ckAssert(ckObj(m)&&Object.keys(m).length===CK_METRICS.length&&CK_METRICS.every(k=>ckInt(m[k])),'Invalid backup metric.');ckAssert(m.verified_outbound_calls<=m.outbound_calls&&m.call_meetings<=m.meeting_outcomes&&m.conversations<=m.connected_calls&&m.connected_calls<=m.outbound_calls&&m.call_meetings<=m.conversations,'Invalid backup call subsets.')}
 const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&/^\d{4}-\d{2}-\d{2}T/.test(v)
 const history=unique(s.history,v=>v.digest,'Duplicate backup import.')
 for(const h of s.history){ckAssert(/^[0-9a-f]{64}$/.test(h.digest)&&h.office===s.office&&stamp(h.exported)&&stamp(h.imported)&&ckDay(h.start_day)&&ckDay(h.end_day)&&h.start_day<=h.end_day&&ckInt(h.rows_count)&&ckInt(h.shifts_count),'Invalid import history.');checkMetrics(h.totals)}
 const coverage=unique(s.coverage,v=>v.day,'Duplicate backup day.')
 for(const v of s.coverage)ckAssert(ckDay(v.day)&&stamp(v.exported)&&history.has(v.digest)&&[0,1].includes(v.shifts_available)&&[0,1].includes(v.provisional),'Invalid coverage entry.')
 const dims=unique(s.dimensions,v=>ckKey(v.kind,v.id),'Duplicate backup identity.'),catalog=unique(s.catalog,v=>ckKey(v.kind,v.id),'Duplicate mapping entry.')
 for(const v of s.catalog){ckAssert(ckKinds.includes(v.kind)&&ckStr(v.id)&&ckStr(v.name),'Invalid Clover catalog.');if(v.kind!=='employees')ckAssert(v.target===null||ckInt(v.target),'Invalid catalog target.');if(v.kind==='campaigns')ckAssert(v.client_id===null||catalog.has(ckKey('clients',v.client_id)),'Invalid catalog client.')}
 for(const v of s.dimensions){ckAssert(ckKinds.includes(v.kind)&&ckStr(v.id)&&ckStr(v.name)&&stamp(v.exported)&&(v.target===null||catalog.has(ckKey(v.kind,v.target))),'Invalid Cricket dimension.');if(v.kind==='campaigns')ckAssert((v.client_id===null||dims.has(ckKey('clients',v.client_id)))&&(v.monthly_target===null||ckInt(v.monthly_target))&&typeof v.active==='boolean','Invalid source campaign.');if(v.kind==='employees')ckAssert(['work_as','account','unassigned'].includes(v.employee_kind),'Invalid source employee.')}
 unique(s.activity,v=>JSON.stringify([v.day,v.employee,v.campaign]),'Duplicate activity.')
 for(const v of s.activity){ckAssert(coverage.has(v.day)&&dims.has(ckKey('employees',v.employee))&&(v.campaign===''||dims.has(ckKey('campaigns',v.campaign))),'Invalid activity reference.');checkMetrics(v.metrics)}
 unique(s.shifts,v=>JSON.stringify([v.day,v.employee]),'Duplicate shift.')
 for(const v of s.shifts)ckAssert(coverage.has(v.day)&&s.coverage.find(x=>x.day===v.day).shifts_available===1&&dims.has(ckKey('employees',v.employee))&&ckInt(v.starts)&&ckInt(v.seconds),'Invalid shift record.')
}
const CloverCricket={empty:ckEmpty,validateBackup:ckValidateBackup,async call(path,body={}){
 if(path==='status'){const s=await CloverLocal.get('cricket',ckEmpty());return {office:s.office,catalog:s.catalog,dimensions:s.dimensions,history:s.history.slice(0,100)}}
 if(path==='report')return ckReportState(await CloverLocal.get('cricket',ckEmpty()),body.from,body.to)
 if(path==='map')return CloverLocal.update('cricket',ckEmpty(),s=>{ckAssert(s.office,'Import an office first.');ckMapState(s,null,body);return {saved:true}})
 ckAssert(['preview','commit'].includes(path),'Unknown action.')
 const snapshot=ckValidate(body.snapshot),digest=await ckDigest(snapshot)
 if(path==='preview'){const state=await CloverLocal.get('cricket',ckEmpty());const conflicts=ckConflictState(state,snapshot,digest);return {...conflicts,digest,sourceOffice:snapshot.office,exported:snapshot.exported,days:snapshot.days,coverage:snapshot.coverage,totals:snapshot.totals,activityRows:snapshot.activity.length,shiftRows:snapshot.shifts.length,dimensions:ckKinds.flatMap(k=>[...snapshot.dims[k].values()].map(v=>ckDimension(k,v,null)))}}
 ckAssert(body.digest===digest,'File changed since preview. Preview again.')
 return CloverLocal.update('cricket',ckEmpty(),s=>ckCommitState(s,snapshot,digest,body))
}}
