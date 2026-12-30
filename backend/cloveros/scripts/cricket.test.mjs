import worker from '../dist/worker.mjs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import {makeDatabase,fixtureUser,post} from './test-db.mjs'
const {sqlite:db,env,inject:setInject}=makeDatabase()
const own=fixtureUser(db,'owner'),steven=fixtureUser(db,'admin','b'.repeat(43),'steven@example.test')
const otherTenant=makeDatabase(),otherOwner=fixtureUser(otherTenant.sqlite,'owner')
const keys='events outbound_calls inbound_calls connected_calls call_seconds timed_calls email_attempts email_bounces emails_sent email_replies message_attempts message_delivery_failures messages_sent message_replies qualified_outcomes meeting_outcomes opt_outs conversations positive_calls call_meetings callbacks voicemails verified_outbound_calls'.split(' ')
const metric=n=>({...Object.fromEntries(keys.map(k=>[k,0])),events:n*10,outbound_calls:n*10,connected_calls:n*5,conversations:n*4,meeting_outcomes:n*2,call_meetings:n,verified_outbound_calls:n*3})
function snapshot(from,to,exported,rows,office='office01'){
 const activity_daily=rows.map(([day,n,employee_id='account:1',campaign_id='campaign'])=>({day,employee_id,campaign_id,metrics:metric(n)}))
 const totals=Object.fromEntries(keys.map(k=>[k,activity_daily.reduce((a,r)=>a+r.metrics[k],0)]))
 return {schema:'cricket.cloveros.analytics',schema_version:1,source:'cricket',source_office_id:office,exported_at:exported,range:{from,to,timezone:'UTC',inclusive:true},coverage:{full_office:true,activity:'documented_activity_including_archived_rollups',employee_mode:'account',shift_data_available:true,shift_data:'closed_only',current_day_provisional:false},clients:[{id:'client',name:'Client A'}],campaigns:[{id:'campaign',client_id:'client',name:'Campaign A',monthly_target:10,active:true}],employees:[{id:'account:1',name:'Rep A',kind:'account'},{id:'unassigned',name:'Unassigned',kind:'unassigned'}],activity_daily,shift_daily:rows.filter(x=>!x[2]&&x[1]>0).map(([day,n])=>({day,employee_id:'account:1',closed_shifts_started:1,closed_shift_seconds:3600*n})),totals}
}
const catalog=[{kind:'employees',id:'e1',name:'Clover Rep'},{kind:'clients',id:'c1',name:'Clover Client',target:10},{kind:'campaigns',id:'p1',name:'Clover Campaign',client_id:'c1',target:10}]
const mappings=[{kind:'employees',id:'account:1',target:'e1'},{kind:'clients',id:'client',target:'c1'},{kind:'campaigns',id:'campaign',target:'p1'}]
async function call(action,b={},owner='owner',email='owner@example.test'){
 const session=owner==='owner'&&email==='owner@example.test'?own:owner==='steven'?steven:owner==='tenant2'?otherOwner:''
 const r=await worker.fetch(post('cricket/'+action,b,session),owner==='tenant2'?otherTenant.env:env),data=await r.json();return {status:r.status,...data}
}
async function commit(snapshot,owner='owner',bindOffice=snapshot.source_office_id){
 const pre=await call('preview',{snapshot},owner)
 assert.equal(pre.status,200,JSON.stringify(pre))
 return call('commit',{snapshot,digest:pre.digest,bindOffice,catalog,mappings},owner)
}
const a=snapshot('2025-01-01','2025-01-03','2025-01-04T04:00:00Z',[['2025-01-01',1],['2025-01-02',2],['2025-01-03',3]])
assert.equal((await call('preview',{snapshot:a},'other','rep@example.test')).status,403)
assert.equal((await call('preview',{snapshot:a},'','owner@example.test')).status,403)
let pre=await call('preview',{snapshot:a});assert.equal(pre.status,200,JSON.stringify(pre));assert.equal(pre.overlap.length,0)
assert.equal((await call('commit',{snapshot:a,digest:pre.digest,catalog,mappings})).status,400)
let first=await commit(a);assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.duplicate,false)
assert.equal((await commit(a)).duplicate,true)
let report=await call('report',{from:'2025-01-01',to:'2025-01-03'});assert.equal(report.status,200,JSON.stringify(report));assert.equal(report.totals.outbound_calls,60);assert.equal(report.totals.meeting_outcomes,12);assert.equal(report.totals.call_meetings,6);assert.equal(report.employees[0].hours,6)
const b=snapshot('2025-01-02','2025-01-04','2025-01-05T00:00:00Z',[['2025-01-03',1],['2025-01-04',1]])
assert.equal((await commit(b)).status,200)
report=await call('report',{from:'2025-01-01',to:'2025-01-04'});assert.equal(report.totals.outbound_calls,30);assert.equal(report.trend[1].metrics.outbound_calls,0);assert.equal(report.trend[1].covered,true);assert.equal(report.employees[0].hours,3);assert.equal(report.clients[0].label,'Clover Client')
const stale=snapshot('2025-01-02','2025-01-02','2025-01-04T07:00:00Z',[['2025-01-02',5]])
assert.equal((await commit(stale)).status,409)
const same=snapshot('2025-01-02','2025-01-02','2025-01-05T00:00:00Z',[])
assert.equal((await commit(same)).status,409)
const invalid=structuredClone(a);invalid.totals.events+=1;assert.equal((await call('preview',{snapshot:invalid})).status,400)
const invalidRef=structuredClone(a);invalidRef.activity_daily[0].employee_id='bad';assert.equal((await call('preview',{snapshot:invalidRef})).status,400)
const duplicate=structuredClone(a);duplicate.activity_daily.push(duplicate.activity_daily[0]);assert.equal((await call('preview',{snapshot:duplicate})).status,400)
const negative=structuredClone(a);negative.activity_daily[0].metrics.events=-1;assert.equal((await call('preview',{snapshot:negative})).status,400)
const outside=structuredClone(a);outside.range.to='2025-02-01';assert.equal((await call('preview',{snapshot:outside})).status,400)
const other=structuredClone(a);other.source_office_id='office02';assert.equal((await call('preview',{snapshot:other})).status,409);assert.equal((await commit(other,'tenant2')).status,200)
assert.equal((await call('status',{},'tenant2')).office,'office02')
assert.equal((await call('status')).office,'office01');assert.equal((await call('status',{},'steven','steven@example.test')).office,'office01')
assert.equal((await call('status')).history.length,2)
const c=snapshot('2025-01-02','2025-01-04','2025-01-06T00:00:00Z',[['2025-01-02',4]])
setInject(true);assert.equal((await commit(c)).status,409);setInject(false)
report=await call('report',{from:'2025-01-01',to:'2025-01-04'});assert.equal(report.totals.outbound_calls,30)
assert.equal((await call('status')).history.length,2)
const d=snapshot('2025-01-02','2025-01-04','2025-01-07T00:00:00Z',[['2025-01-04',2,'unassigned',null]])
d.coverage.shift_data_available=false;d.shift_daily=[]
assert.equal((await commit(d)).status,200);report=await call('report',{from:'2025-01-01',to:'2025-01-04'});assert.equal(report.totals.outbound_calls,30);assert.equal(report.shiftComplete,false);assert.equal(report.employees.find(x=>!x.mapped).hours,null);assert.equal(report.clients.find(x=>!x.mapped).metrics.outbound_calls,20)
assert.equal((await call('map',{catalog,mappings:[{kind:'employees',id:'unassigned',target:'e1'}]})).status,400)
assert.equal((await call('map',{catalog,mappings:[{kind:'employees',id:'account:1',target:null}]})).status,200)
report=await call('report',{from:'2025-01-01',to:'2025-01-04'});assert.ok(report.employees.every(x=>!x.mapped))
assert.equal(db.prepare('SELECT COUNT(*) n FROM hubspot_connections').get().n,0)
console.log('Cricket validation, duplicate, overlapping, empty dates, stale, authorization, office isolation, rollback, mapping, and shift coverage tests passed.')
const empty=snapshot('2025-02-01','2025-02-28','2025-03-01T00:00:00Z',[])
assert.equal((await commit(empty)).status,200)
let feb=await call('report',{from:'2025-02-01',to:'2025-02-28'})
assert.equal(feb.covered,28);assert.equal(feb.forecastOk,true);assert.equal(feb.clients.find(x=>x.mapped).forecast,0);assert.equal(feb.employees.find(x=>x.mapped).hours,0)
const utc=new Date().toISOString().slice(0,10)
const current=snapshot(utc,utc,new Date().toISOString(),[[utc,1]])
current.coverage.current_day_provisional=true
assert.equal((await commit(current)).status,200)
let live=await call('report',{from:utc,to:utc});assert.deepEqual(live.provisional,[utc]);assert.equal(live.totals.outbound_calls,10)
const partial=structuredClone(current);partial.coverage.full_office=false
assert.equal((await call('preview',{snapshot:partial})).status,400)
console.log('Empty full month, forecasts, current UTC provisional and partial coverage tests passed.')
