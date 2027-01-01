import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const storage=new Map()
const ctx=vm.createContext({crypto:globalThis.crypto,TextEncoder,structuredClone,console,CloverLocal:{
 async get(k,f){return structuredClone(storage.get(k)??f)},
 async update(k,f,fn){const s=structuredClone(storage.get(k)??f);const r=fn(s);storage.set(k,s);return r}
}})
vm.runInContext(fs.readFileSync('cricket-core.js','utf8')+'\nthis.ck=CloverCricket;this.keys=CK_METRICS;',ctx)
const {ck,keys}=ctx
function fixture(from,to,exported,rows,office='test-office',shiftAvailable=true){
 const activity_daily=rows.map(([day,v])=>({day,employee_id:'account:1',campaign_id:'campaign',metrics:{...Object.fromEntries(keys.map(k=>[k,0])),events:v*10,outbound_calls:v*10,connected_calls:v*5,conversations:v*4,meeting_outcomes:v*2,call_meetings:v,verified_outbound_calls:v*3}}))
 const totals=Object.fromEntries(keys.map(k=>[k,activity_daily.reduce((s,r)=>s+r.metrics[k],0)]))
 return {schema:'cricket.cloveros.analytics',schema_version:1,source:'cricket',source_office_id:office,exported_at:exported,range:{from,to,timezone:'UTC',inclusive:true},coverage:{full_office:true,activity:'documented_activity_including_archived_rollups',employee_mode:'account',shift_data_available:shiftAvailable,shift_data:'closed_only',current_day_provisional:false},clients:[{id:'client',name:'Synthetic client'}],campaigns:[{id:'campaign',client_id:'client',name:'Synthetic campaign',monthly_target:10,active:true}],employees:[{id:'account:1',name:'Synthetic SDR',kind:'account'}],activity_daily,shift_daily:shiftAvailable?rows.map(([day,v])=>({day,employee_id:'account:1',closed_shifts_started:1,closed_shift_seconds:v*3600})):[],totals}
}
const catalog=[{kind:'clients',id:'c',name:'Client',target:10},{kind:'employees',id:'e',name:'SDR'},{kind:'campaigns',id:'p',name:'Campaign',target:10,client_id:'c'}]
const mappings=[{kind:'clients',id:'client',target:'c'},{kind:'employees',id:'account:1',target:'e'},{kind:'campaigns',id:'campaign',target:'p'}]
async function save(snapshot){const pre=await ck.call('preview',{snapshot});return ck.call('commit',{snapshot,digest:pre.digest,bindOffice:snapshot.source_office_id,catalog,mappings})}
let first=fixture('2025-01-01','2025-01-03','2025-01-04T00:00:00Z',[['2025-01-01',1],['2025-01-02',2],['2025-01-03',3]])
assert.equal((await save(first)).duplicate,false)
assert.equal((await save(first)).duplicate,true)
let r=await ck.call('report',{from:'2025-01-01',to:'2025-01-03'})
assert.equal(r.totals.outbound_calls,60);assert.equal(r.totals.meeting_outcomes,12);assert.equal(r.employees[0].hours,6)
let next=fixture('2025-01-02','2025-01-04','2025-01-05T00:00:00Z',[['2025-01-03',1],['2025-01-04',1]])
await save(next);r=await ck.call('report',{from:'2025-01-01',to:'2025-01-04'})
assert.equal(r.totals.outbound_calls,30);assert.equal(r.trend[1].metrics.outbound_calls,0);assert.equal(r.trend[1].covered,true);assert.equal(r.clients[0].label,'Client')
await assert.rejects(save(fixture('2025-01-02','2025-01-02','2025-01-04T00:00:01Z',[])),/Stale/)
await assert.rejects(save(fixture('2025-01-02','2025-01-02','2025-01-06T00:00:00Z',[],'other-office')),/different Cricket office/)
const bad=structuredClone(first);bad.totals.events++;await assert.rejects(ck.call('preview',{snapshot:bad}),/Totals mismatch/)
const invalid=structuredClone(first);invalid.activity_daily.push(invalid.activity_daily[0]);await assert.rejects(ck.call('preview',{snapshot:invalid}),/Duplicate activity/)
const noShift=fixture('2025-01-02','2025-01-04','2025-01-06T00:00:00Z',[['2025-01-04',1]],'test-office',false);await save(noShift)
r=await ck.call('report',{from:'2025-01-01',to:'2025-01-04'});assert.equal(r.shiftComplete,false);assert.equal(r.employees[0].hours,null);assert.equal(r.totals.outbound_calls,20)
ck.validateBackup(storage.get('cricket'))
vm.runInContext(fs.readFileSync('hubspot.js','utf8')+'\nthis.parse=hsParseCSV;this.normalize=hsNormalize;this.validateHub=validateHubBackup;',ctx)
const contacts=ctx.normalize('contacts',ctx.parse('Record ID,First Name,Last Name,Email,Company Name\r\n123,Test,Contact,test@example.org,"Example, Inc."'))
assert.equal(contacts[0].company,'Example, Inc.');assert.equal(contacts[0].name,'Test Contact');ctx.validateHub({contacts,deals:[]})
const ui=fs.readFileSync('index.html','utf8')
for(const m of ui.matchAll(/(?:src|href)="\.\/([^"]+)"/g))assert.ok(fs.existsSync(m[1].split('?')[0]),'Missing relative asset '+m[1])
for(const p of ['app.js','cricket.js','cricket-core.js','hubspot.js','storage.js'])assert.ok(!/fetch\(\s*['"]\/api\//.test(fs.readFileSync(p,'utf8')),'Backend dependency in '+p)
console.log('Static Cricket validation, duplicate/overlap/empty-day replacement, stale and office isolation, mapping, rollback, reporting, shift coverage, HubSpot import and relative assets passed.')
