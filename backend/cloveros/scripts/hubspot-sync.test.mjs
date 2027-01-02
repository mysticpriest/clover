import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../dist/worker.mjs'
import {makeDatabase,fixtureUser,post} from './test-db.mjs'

test('background HubSpot sync is authorized, paginated, deduplicated, currency-safe, and independent of workspace data',async()=>{
 const {sqlite:db,env}=makeDatabase();
 const owner=fixtureUser(db,'owner'),admin=fixtureUser(db,'admin','b'.repeat(43),'admin@example.test'),key='synthetic-hubspot-key';
 const month='2027-01',pipelines={results:[{id:'p',label:'Sales',stages:[{id:'w',label:'Custom won label',metadata:{isClosed:'true',probability:'1.0'}},{id:'o',label:'Working',metadata:{isClosed:'false',probability:'0.5'}},{id:'l',label:'Custom lost label',metadata:{isClosed:'true',probability:'0.0'}}]}]};
 const deal=(id,amount,currency,stage='w',date='2027-01-04')=>({id,properties:{dealname:'Synthetic '+id,pipeline:'p',dealstage:stage,amount,deal_currency_code:currency,closedate:date}});
 let version=1,mode='pages',calls=[];
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);assert.equal(u.origin,'https://api.hubapi.com');assert.equal(opts.headers.Authorization,'Bearer '+key);assert.equal(opts.method,undefined);calls.push(u.pathname);
  if(u.pathname.includes('/pipelines/'))return Response.json(pipelines)
  if(u.pathname.endsWith('/deals')){
   if(mode==='connect')return Response.json({results:[deal('1','100','USD')]});
   if(mode==='resume'){const i=Number(u.searchParams.get('after')||0);return Response.json({results:[deal('resume-'+i,'1','USD')],...(i<8?{paging:{next:{after:String(i+1)}}}:{})})}
   if(mode==='rollback'&&u.searchParams.has('after'))return new Response(null,{status:429})
   if(mode==='pages'||mode==='rollback'){
    if(!u.searchParams.has('after'))return Response.json({results:[deal('1','100','USD'),deal('2','60','EUR'),deal('3','999','USD','o')],paging:{next:{after:'3'}}})
    return Response.json({results:[deal('1','125','USD'),deal('4','999','USD','l'),deal('5','10',null),deal('6','75','USD','w','2026-12-01'),deal('7','5','USD','unknown')]})
   }
   return Response.json({results:[deal('2','250','EUR')]})
  }
  if(u.pathname.endsWith('/commerce_payments'))return Response.json({results:[{id:'paid',properties:{hs_initial_amount:'500',hs_currency_code:'USD',hs_initiated_date:'2027-01-04T00:00:00Z',hs_latest_status:'succeeded'}},{id:'refund',properties:{hs_initial_amount:'100',hs_currency_code:'USD',hs_initiated_date:'2027-01-04',hs_latest_status:'refunded'}},{id:'pending',properties:{hs_initial_amount:'900',hs_currency_code:'USD',hs_initiated_date:'2027-01-04',hs_latest_status:'processing'}}]})
  if(u.pathname.endsWith('/owners'))return Response.json({results:[{id:5,firstName:'Synthetic',lastName:'Owner',email:'secret@example.test'}]})
  if(u.pathname.endsWith('/contacts'))return Response.json({results:[{id:'c',properties:{firstname:'Synthetic',lastname:'Contact',email:'fixture@example.test'}}]})
  if(u.pathname.endsWith('/companies'))return Response.json({results:[{id:'co',properties:{name:'Synthetic Company'}}]})
  if(u.pathname.endsWith('/2-123'))return Response.json({results:[{id:'emp',properties:{employee_name:'Synthetic employee',employment_status:'Active'}}]})
  if(u.pathname.endsWith('/2-456'))return Response.json({results:[
   {id:'pay1',properties:{employee_ref:'emp',pay_amount:'350',pay_date:'2027-01-01',pay_currency:'USD'}},
   {id:'pay2',properties:{employee_ref:'emp',pay_amount:'120',pay_date:'2027-01-10',pay_currency:'EUR'}},
   {id:'pay3',properties:{employee_ref:'emp',pay_amount:'120',pay_date:'2027-01-10',pay_currency:''}},
   {id:'pay4',properties:{employee_ref:'emp',pay_amount:'900',pay_date:'2027-02-01',pay_currency:'USD'}}
  ]})
  return new Response(null,{status:403})
 }
 const call=async(action,body={},cookie=owner)=>{const r=await worker.fetch(post('hubspot/'+action,body,cookie),env);const t=await r.text();assert.ok(!t.includes(key));return {status:r.status,...JSON.parse(t)}};
 assert.equal((await call('sync-status',{month},'')).status,403);
 assert.equal((await call('sync-status',{month})).status,409);
 mode='connect';assert.equal((await call('connect',{key})).status,200);mode='pages';
 const config={dealCurrency:null,employees:{objectType:'2-123',name:'employee_name',status:'employment_status'},payroll:{objectType:'2-456',employee:'employee_ref',amount:'pay_amount',date:'pay_date',currency:'pay_currency'}};
 assert.equal((await call('sync-config',config,admin)).status,403);
 assert.equal((await call('sync-config',{payroll:{objectType:'../../bad'}})).status,400);
 assert.equal((await call('sync-config',config)).saved,true);
 assert.equal((await call('sync-status',{month})).sources.every(x=>!x.available),true);
 const manual={team:[],clients:[],logs:[],deals:[],costs:[{id:'cost',name:'Manual expense',date:month,amount:100}]};
 db.prepare('INSERT INTO clover_workspace(owner,data,revision,updated,updated_by) VALUES(?,?,?,?,?)').run('cloverb2b',JSON.stringify(manual),1,'2027-01-01','owner');
 const result=await call('sync-now',{kind:'deals'},admin);assert.equal(result.status,'success');assert.equal(result.count,7);
 for(const kind of ['contacts','companies','owners','payments','employees','payroll'])assert.equal((await call('sync-now',{kind})).status,'success',kind);
 let report=await call('sync-status',{month},admin);
 assert.equal(report.config,undefined);assert.equal(report.revenue.incomplete,1);assert.equal(report.unknownDealOutcomes,1);
 assert.deepEqual(report.revenue.byCurrency,[{currency:'EUR',amount:60,count:1},{currency:'USD',amount:125,count:1}]);
 assert.deepEqual(report.payments.byCurrency,[{currency:'USD',amount:500,count:1}]);
 assert.deepEqual(report.payroll.byCurrency,[{currency:'EUR',amount:120,count:1},{currency:'USD',amount:350,count:1}]);assert.equal(report.payroll.incomplete,1);
 assert.equal(report.sources.find(x=>x.kind==='employees').count,1);
 assert.equal((await call('sync-records',{kind:'payroll'},admin)).status,403);
 assert.equal((await call('sync-records',{kind:'payroll'})).records.length,4);
 const owners=await call('sync-records',{kind:'owners'});assert.equal(owners.records[0].email,undefined);
 assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM clover_workspace').get().data),manual);
 // Repeated identifiers only contribute once; failed page leaves the prior complete view intact.
 mode='rollback';assert.equal((await call('sync-now',{kind:'deals'})).status,'error');
 report=await call('sync-status',{month});assert.equal(report.sources.find(x=>x.kind==='deals').status,'error');assert.equal(report.revenue.byCurrency[1].amount,125);
 // The scheduled handler refreshes deals (minute 0) without a browser session.
 mode='new';const slot=Math.floor(Date.parse('2027-01-01T00:00:00Z')/300000);await worker.scheduled({scheduledTime:(slot+(7-slot%7)%7)*300000},env);
 report=await call('sync-status',{month});assert.deepEqual(report.revenue.byCurrency,[{currency:'EUR',amount:250,count:1}]);assert.equal(report.sources.find(x=>x.kind==='deals').count,1);
 // Partial paged generation stays invisible; resume next tick and atomically promote.
 mode='resume';assert.equal((await call('sync-now',{kind:'deals'})).status,'in_progress');
 report=await call('sync-status',{month});assert.equal(report.revenue.byCurrency[0].amount,250);
 assert.equal((await call('sync-now',{kind:'deals'})).status,'success');
 report=await call('sync-status',{month});assert.equal(report.sources.find(x=>x.kind==='deals').count,9);assert.deepEqual(report.revenue.byCurrency,[{currency:'USD',amount:9,count:9}]);
 // Optional payroll mapping must be explicit and old cache cannot be read if mapping changes.
 assert.equal((await call('sync-config',{...config,payroll:null})).saved,true);
 assert.equal((await call('sync-status',{month})).payroll,null);assert.equal((await call('sync-records',{kind:'payroll'})).available,false);
 assert.equal((await call('disconnect',{},admin)).status,403);
 assert.equal((await call('disconnect')).connected,false);assert.equal(db.prepare('SELECT count(*) AS n FROM hubspot_sync_records').get().n,0);
 assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM clover_workspace').get().data),manual);
 db.close()
})
