// Lightweight UI/controller integration checks with a simulated DOM and IndexedDB adapter.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const elements=new Map(),stored=new Map(),events=new Map();
let failNextWrite=false;const notices=[];
const elem=()=>({innerHTML:'',className:'',isConnected:true,hidden:false,textContent:'',addEventListener(k,fn){events.set(k,fn)},querySelector(){return elem()},scrollIntoView(){},focus(){}});
const root=elem();
const $=s=>{if(s==='#cbWorkspace')return root;if(!elements.has(s))elements.set(s,elem());return elements.get(s)};
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;');
const db={clients:[{id:'c1',name:'Synthetic client',fee:1500,target:10,rep:'s1'}],team:[{id:'s1',name:'Synthetic SDR',pay:400}],logs:[],deals:[],costs:[]};
// Deliberately simulate an HTTP/older browser: randomUUID is unavailable.
const ctx=vm.createContext({console,crypto:{getRandomValues:a=>globalThis.crypto.getRandomValues(a)},structuredClone,db,$,document:{querySelectorAll:()=>[]},demo:false,I:()=>'',brand:'CloverOS',esc,num:x=>Number(x).toFixed(2),money:x=>'$'+x,uid:()=>crypto.randomUUID(),table:(title,act,headers,rows)=>title+act+headers+rows,localStorage:{getItem:()=>JSON.stringify(db)},FormData:class{constructor(f){return Object.entries(f.values)}},CloverLocal:{async get(k,f){return structuredClone(stored.get(k)??f)},async update(k,f,fn){const s=structuredClone(stored.get(k)??f);const r=fn(s);if(failNextWrite){failNextWrite=false;throw Error('Simulated storage write failed')}stored.set(k,s);return r}},notify:message=>notices.push(message),confirm:()=>true,ckCall:async()=>({days:1,covered:0,campaigns:[],provisional:[]})});
for(const f of ['campaign-core.js','campaigns.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx);
const click=(act,val='')=>events.get('click')({target:{closest:()=>({dataset:{cb:act,val}})}});
const submit=(kind,values,id='')=>events.get('submit')({preventDefault(){},target:{closest:()=>({dataset:{cbform:kind,id},values})}});
const html=()=>root.innerHTML, state=()=>stored.get('campaign-builder').campaigns[0];
await vm.runInContext('campaignPage()',ctx);assert.match(html(),/Campaign portfolio/);
await click('new');assert.match(html(),/Create campaign/);
const newValues={name:'Synthetic Campaign',clientId:'c1',sdrId:'s1',target:'10'};
failNextWrite=true;
await submit('new',newValues);
assert.equal(stored.has('campaign-builder'),false,'Failed transaction must not create records');
assert.match(notices.at(-1),/Could not save: Simulated storage write failed/);
assert.match(html(),/Create campaign/,'The create form remains visible after an aborted write');
await submit('new',{...newValues,target:'0'});
assert.match(notices.at(-1),/whole-number monthly target/);
await submit('new',newValues);
assert.equal(state().stage,'Onboarding');assert.match(html(),/Synthetic Campaign/);
assert.match(state().id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
assert.equal(stored.get('campaign-builder').campaigns.length,1);
assert.equal(state().clientId,'c1');assert.equal(state().sdrId,'s1');assert.equal(state().target,10);
await submit('stage',{stage:'Live'});assert.equal(state().stage,'Onboarding');
await click('tab','onboarding');assert.match(html(),/Client brief/);
const today=new Date().toISOString().slice(0,10);
await submit('onboard',{name:state().name,sdrId:'s1',target:'10',paid:'on',paidDate:today,timezone:'UTC',offer:'Service',positioning:'Proof',qualification:'Decision maker',handoff:'Calendar'});
assert.equal(state().paid,true);
await click('tab','icp');assert.match(html(),/Ideal customer profile/);
await submit('icp',{industries:'SaaS',locations:'US',titles:'Founder',exclude:'',minEmployees:'1',maxEmployees:'100',minScore:'70',pain:'Demand',intent:'Hiring'});
await click('tab','leads');assert.match(html(),/Advanced filters/);
await click('addLead');await submit('lead',{company:'Test Co',name:'Test Person',industry:'SaaS',location:'US',title:'Founder',employees:'20',email:'example@example.org',signal:'Hiring',signalDate:today,evidence:'Listing',status:'Ready'},'new');
assert.equal(state().leads.length,1);assert.equal(state().leads[0].status,'Ready');
await submit('filter',{q:'absent',signal:'',status:'',fit:'',min:'',industry:'',location:'',title:'',source:'',days:'',minEmp:'',maxEmp:''});assert.match(html(),/0 matches/);
await click('resetFilter');assert.match(html(),/1 matches/);
await click('tab','scripts');await click('draft');assert.match(html(),/Synthetic client/);
await submit('script',{label:'V1',body:'Test script'});await click('approve',state().scripts[0].id);assert.equal(state().scripts[0].approved,true);
await click('tab','training');await submit('tasks',{t0:'on',t1:'on',t2:'on',t3:'on',t4:'on'});await click('launch');assert.equal(state().stage,'Live');
await click('tab','meetings');await click('addMeeting');await submit('meeting',{leadId:state().leads[0].id,prospect:'',booked:today,scheduled:today,time:'14:00 UTC',status:'Held',qualified:'Yes',scriptId:state().scripts[0].id,notes:'Confirmed by client'},'new');assert.equal(state().meetings[0].qualified,'Yes');assert.match(html(),/Test Person/);
await click('tab','performance');await submit('finance',{fee:'1500',cost:'500',clientProfit:'3000',notes:'Test allocation'});assert.equal(state().financials[0].cost,500);assert.match(html(),/\$1000/);
await click('addReview');await submit('review',{date:today,observation:'Improve attendance',experiment:'Confirm earlier',success:'More held',owner:'Test SDR',status:'Open',result:''},'new');assert.equal(state().reviews.length,1);
await click('cricketReport');assert.match(html(),/No mapped Cricket activity/);
await vm.runInContext('campaignPage()',ctx);assert.match(html(),/Synthetic Campaign/);
const catalog=await vm.runInContext('cbCatalog()',ctx);assert.equal(catalog[0].id,state().id);
await click('back');assert.match(html(),/Campaign portfolio/);
console.log('Campaign controller integration (including missing randomUUID, aborted save, validation and retry) passed: all eight tabs, launch gating, local save and reopen, filtering, script, meeting attribution, finance, review and Cricket catalog.')
