/* Campaign Builder: browser-local records; no remote enrichment or analytics fabrication. */
const CloverCampaign=(()=>{
 const stages=['Onboarding','Building','Ready','Live','Optimizing','Paused','Completed'];
 const signals=['None','Hiring','Expansion','New funding','New location','Leadership change','Active advertising','Technology change','Expressed need','Other'];
 const leadStates=['New','Researched','Ready','Contacted','Interested','Not qualified','Opted out'];
 const meetingStates=['Scheduled','Confirmed','Held','No-show','Cancelled'];
 const tasks=['Offer and qualification approved by client','Calling hours, timezone and exclusions agreed','Lead list quality and permission reviewed','SDR completed roleplay and objection handling','Calendar, dialer and handoff tested'];
 const blank=()=>({version:1,campaigns:[]});
 // randomUUID is a secure-context-only API; getRandomValues also works on HTTP.
 const uid=()=>{
  const c=globalThis.crypto;
  if(!c||typeof c.getRandomValues!=='function')throw Error('This browser cannot generate a record ID. Open CloverOS in a current Chrome, Firefox or Safari browser.');
  if(typeof c.randomUUID==='function'){try{return c.randomUUID()}catch{/* use random bytes instead */}}
  const b=c.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
  const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
 };
 const day=()=>new Date().toISOString().slice(0,10);
 const text=(v,max=3000)=>typeof v==='string'&&v.length<=max;
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const month=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
 const id=v=>text(v,100)&&/^[A-Za-z0-9_-]+$/.test(v);
 const nonneg=(v,max=1e9)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
 const integer=v=>nonneg(v)&&Number.isSafeInteger(v);
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
 const keys=(v,shape)=>{assert(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===Object.keys(shape).length&&Object.entries(shape).every(([k,fn])=>Object.hasOwn(v,k)&&fn(v[k])),'Invalid campaign record or field.');return true};
 const one=a=>v=>a.includes(v), bool=v=>typeof v==='boolean', optionalDate=v=>v===''||date(v), optionalId=v=>v===''||id(v), optionalNumber=v=>v===null||nonneg(v), short=v=>text(v,500), note=v=>text(v,12000), positive=v=>integer(v)&&v>0;
 const list=(a,check,max=20000)=>Array.isArray(a)&&a.length<=max&&a.every(check);
 const distinct=(a,k='id')=>new Set(a.map(v=>v[k])).size===a.length;
 const icpBlank=()=>({industries:'',locations:'',titles:'',minEmployees:null,maxEmployees:null,exclude:'',pain:'',intent:'',minScore:50});
 const create=({name,clientId,sdrId='',target=10,created=day()})=>({id:uid(),name,clientId,sdrId,target,stage:'Onboarding',created,launchDate:'',paid:false,paidDate:'',offer:'',positioning:'',qualification:'',handoff:'',timezone:'',icp:icpBlank(),tasks:tasks.map(()=>false),scripts:[],leads:[],meetings:[],financials:[],reviews:[]});
 const lead=()=>({id:uid(),company:'',name:'',title:'',industry:'',location:'',employees:null,email:'',phone:'',website:'',source:'',signal:'None',evidence:'',signalDate:'',status:'New',notes:''});
 const shapeLead={id,company:short,name:short,title:short,industry:short,location:short,employees:v=>v===null||integer(v),email:short,phone:short,website:short,source:short,signal:one(signals),evidence:note,signalDate:optionalDate,status:one(leadStates),notes:note};
 const shapeScript={id,label:short,body:note,created:date,approved:bool};
 const shapeMeeting={id,leadId:optionalId,prospect:short,booked:date,scheduled:date,time:short,status:one(meetingStates),qualified:one(['Pending','Yes','No']),scriptId:optionalId,notes:note};
 const shapeFinance={month,fee:nonneg,cost:nonneg,clientProfit:v=>v===null||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e9,notes:note};
 const shapeReview={id,date,observation:note,experiment:note,success:note,owner:short,status:one(['Open','In progress','Done']),result:note};
 function validate(root){
  assert(keys(root,{version:v=>v===1,campaigns:v=>list(v,c=>keys(c,{id,name:v=>short(v)&&!!v.trim(),clientId:id,sdrId:optionalId,target:positive,stage:one(stages),created:date,launchDate:optionalDate,paid:bool,paidDate:optionalDate,offer:note,positioning:note,qualification:note,handoff:note,timezone:short,icp:v=>keys(v,{industries:short,locations:short,titles:short,minEmployees:v=>v===null||integer(v),maxEmployees:v=>v===null||integer(v),exclude:short,pain:note,intent:note,minScore:v=>integer(v)&&v<=100}),tasks:v=>Array.isArray(v)&&v.length===tasks.length&&v.every(bool),scripts:v=>list(v,s=>keys(s,shapeScript)&&!!s.label.trim()&&!!s.body.trim(),1000)&&distinct(v),leads:v=>list(v,l=>keys(l,shapeLead)&&!!(l.company.trim()||l.name.trim()))&&distinct(v),meetings:v=>list(v,m=>keys(m,shapeMeeting)&&!!m.prospect.trim()&&m.scheduled>=m.booked&&(m.status==='Held'||m.qualified==='Pending'))&&distinct(v),financials:v=>list(v,f=>keys(f,shapeFinance),1200)&&distinct(v,'month'),reviews:v=>list(v,r=>keys(r,shapeReview)&&!!r.observation.trim(),5000)&&distinct(v)}),1000)}),'Invalid Campaign Builder backup.');
  assert(distinct(root.campaigns),'Duplicate campaigns.');
  for(const c of root.campaigns){
   assert(!c.paid||!!c.paidDate,'Payment confirmation requires a date.');
   assert(c.icp.minEmployees===null||c.icp.maxEmployees===null||c.icp.minEmployees<=c.icp.maxEmployees,'Minimum employees cannot exceed maximum.');
   assert(!['Live','Optimizing','Completed'].includes(c.stage)||!!c.launchDate,'Launch date required.');
   assert(c.scripts.filter(s=>s.approved).length<=1,'Choose exactly one active approved script.');
   const leads=new Set(c.leads.map(l=>l.id)),scripts=new Set(c.scripts.map(s=>s.id));
   for(const m of c.meetings){assert((!m.leadId||leads.has(m.leadId))&&(!m.scriptId||scripts.has(m.scriptId)),'Meeting references a missing lead or script.');assert(m.booked<=day()&&(!['Held','No-show'].includes(m.status)||m.scheduled<=day()),'Cannot record attendance or booking in the future.');}
  }
  return root;
 }
 const terms=s=>s.split(/[,;\n]/).map(v=>v.trim().toLowerCase()).filter(Boolean);
 const includes=(v,arr)=>arr.some(x=>x.length<=3?v.toLowerCase().split(/[^a-z0-9]+/).includes(x):v.toLowerCase().includes(x));
 function score(l,icp,asOf=day()){
  const fields=[['industry',terms(icp.industries),25],['location',terms(icp.locations),15],['title',terms(icp.titles),20]];
  let earned=0,possible=0,miss=[],unknown=[];
  for(const [k,t,w] of fields)if(t.length){possible+=w;if(!l[k].trim())unknown.push(k);else if(includes(l[k],t))earned+=w;else miss.push(k)}
  if(icp.minEmployees!==null||icp.maxEmployees!==null){possible+=15;if(l.employees===null)unknown.push('employees');else if((icp.minEmployees===null||l.employees>=icp.minEmployees)&&(icp.maxEmployees===null||l.employees<=icp.maxEmployees))earned+=15;else miss.push('employees')}
  const excluded=includes([l.company,l.industry,l.location,l.title,l.notes].join(' '),terms(icp.exclude));
  const age=l.signalDate&&date(l.signalDate)?(Date.parse(asOf)-Date.parse(l.signalDate))/86400000:null;
  const evidence=l.signal!=='None'&&!!l.evidence.trim()&&age!==null&&age>=0;
  const intent=evidence?(age<=30?25:age<=90?12:5):0;
  // Fit and evidence remain independently visible; no intent is inferred from a job title.
  const fit=possible?Math.round(100*earned/possible):null;
  const total=fit===null?null:Math.round(fit*.75+intent);
  const blocked=excluded||['Opted out','Not qualified'].includes(l.status);
  return {fit,intent,total,age,excluded,blocked,miss,unknown,eligible:!blocked&&fit!==null&&miss.length===0&&unknown.length===0&&total>=icp.minScore};
 }
 const norm=s=>String(s??'').trim().toLowerCase();
 const phone=s=>String(s??'').replace(/\D/g,'');
 const identities=l=>[l.email?'mail:'+norm(l.email):'',phone(l.phone).length>=7?'phone:'+phone(l.phone):'',l.name&&l.company?'person:'+norm(l.name)+'|'+norm(l.company):'',!l.name&&!l.email&&!l.phone&&l.company?'company:'+norm(l.company):''].filter(Boolean);
 function mergeLeads(c,incoming){
  const seen=new Map();for(const l of c.leads)for(const key of identities(l))seen.set(key,l);let added=0,skipped=0,suppressed=0;
  for(const l of incoming){let ids=identities(l);if(!l.company.trim()&&!l.name.trim()){skipped++;continue}if(ids.some(x=>seen.has(x))){if(l.status==='Opted out')for(const old of new Set(ids.map(x=>seen.get(x)).filter(Boolean))){if(old.status!=='Opted out'){old.status='Opted out';suppressed++}}skipped++;continue}assert(c.leads.length<20000,'Campaign lead limit reached (20,000).');c.leads.push(l);ids.forEach(x=>seen.set(x,l));added++}
  return {added,skipped,suppressed};
 }
 function normalizeLead(row,source='Imported file'){
  assert(row&&typeof row==='object'&&!Array.isArray(row),'Invalid lead row.');
  const normKey=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
  const props=new Map(Object.entries(row).map(([k,v])=>[normKey(k),v]));
  const get=(...keys)=>{for(const k of keys){let v=props.get(normKey(k));if(typeof v==='string'||typeof v==='number'){v=String(v).trim();if(v)return v.slice(0,500)}}return ''};
  const n=get('employees','employee count','number of employees','headcount');
  const sig=get('signal','intent signal'),sd=get('signal date','evidence date');
  return {...lead(),company:get('company','company name','organization','business name'),name:get('name','full name','contact name')||[get('first name','firstname'),get('last name','lastname')].filter(Boolean).join(' ').slice(0,500),title:get('title','job title','jobtitle'),industry:get('industry','sector'),location:get('location','city','state','country'),employees:n&&integer(Number(n))?Number(n):null,email:get('email'),phone:get('phone','mobile','phone number','mobilephone'),website:get('website','domain','company website'),source:get('source')||source,signal:signals.find(x=>norm(x)===norm(sig))||'None',evidence:get('evidence','intent evidence'),signalDate:date(sd)?sd:'',status:/^(true|yes|1|opted out|unsubscribed)$/i.test(get('opted out','do not contact','unsubscribed','status'))?'Opted out':'New',notes:get('notes')};
 }
 function readiness(c,workspace){
  return [
   ['Payment received and recorded',c.paid&&!!c.paidDate&&c.paidDate<=day()],['Existing client linked',workspace.clients.some(x=>x.id===c.clientId)],['Offer, qualification and handoff written',!!(c.offer.trim()&&c.qualification.trim()&&c.handoff.trim()&&c.timezone.trim())],['ICP defined',!!(c.icp.industries.trim()&&c.icp.locations.trim()&&c.icp.titles.trim())],['At least one eligible ready lead',c.leads.some(l=>l.status==='Ready'&&score(l,c.icp).eligible)],['Script approved',c.scripts.some(s=>s.approved)],['Existing SDR assigned',!!c.sdrId&&workspace.team.some(x=>x.id===c.sdrId)],...tasks.map((t,i)=>[t,c.tasks[i]])
  ];
 }
 function transition(c,next,workspace,now=day()){
  assert(stages.includes(next),'Unknown campaign stage.');
  if(['Ready','Live','Optimizing'].includes(next))assert(readiness(c,workspace).every(x=>x[1]),'Complete all launch checklist requirements first.');
  if(next==='Optimizing'||next==='Completed')assert(c.launchDate,'Launch the campaign before changing to this stage.');
  if(next==='Live'&&!c.launchDate)c.launchDate=now;
  c.stage=next;
 }
 function stats(c,period,asOf=day()){
  const booked=c.meetings.filter(m=>m.booked.startsWith(period)&&m.booked<=asOf).length;
  const cohort=c.meetings.filter(m=>m.scheduled.startsWith(period)&&m.scheduled<=asOf);
  const held=cohort.filter(m=>m.status==='Held').length,qualified=cohort.filter(m=>m.status==='Held'&&m.qualified==='Yes').length,noShow=cohort.filter(m=>m.status==='No-show').length,cancelled=cohort.filter(m=>m.status==='Cancelled').length,pending=cohort.filter(m=>['Scheduled','Confirmed'].includes(m.status)).length;
  const finance=c.financials.find(x=>x.month===period),profit=finance?finance.fee-finance.cost:null;
  const end=new Date(Date.UTC(+period.slice(0,4),+period.slice(5),0)).getUTCDate(),elapsed=period<asOf.slice(0,7)?end:period===asOf.slice(0,7)?+asOf.slice(8):0;
  return {booked,held,qualified,noShow,cancelled,pending,showRate:held+noShow?100*held/(held+noShow):null,qualifiedRate:held?100*qualified/held:null,forecast:elapsed?Math.round(qualified*end/elapsed):null,finance,profit,margin:finance?.fee?100*profit/finance.fee:null,costPerHeld:finance&&held?finance.cost/held:null,clientReturn:finance?.clientProfit==null?null:finance.clientProfit-finance.fee};
 }
 function consistency(c,asOf=day()){
  const start=new Date(asOf.slice(0,7)+'-01T00:00:00Z');const periods=[];for(let i=0;i<2;i++){start.setUTCMonth(start.getUTCMonth()-1);periods.push(start.toISOString().slice(0,7))}
  return periods.map(period=>({period,...stats(c,period,asOf)})).map(r=>({...r,met:r.qualified>=c.target,profitable:r.profit!==null&&r.profit>0,clientProfitable:r.clientReturn!==null&&r.clientReturn>0}));
 }
 function scriptDraft(c){return `OPENER\nHi [first name], this is [SDR] calling on behalf of [client]. Have I caught you at an okay time for 30 seconds?\n\nRELEVANCE\nWe work with ${c.icp.industries||'[target industry]'} teams who are dealing with ${c.icp.pain||'[verified pain point]'}. ${c.offer||'[approved offer]'}. Is improving that a priority for you right now?\n\nDISCOVERY\nWhat are you currently doing about [problem]? What would a successful outcome look like? ${c.qualification||'[qualification questions]'}\n\nPOSITIONING\n${c.positioning||'[approved differentiator or proof, no unsupported claims]'}\n\nOBJECTIONS\nNot interested: Understood. Is this not a priority, or is the timing off? Respect a clear no.\nAlready have a provider: Makes sense. What would have to improve to make a comparison worthwhile?\nSend info: Happy to. What would make it relevant to you? Confirm permission and channel.\n\nCTA\nIf it makes sense, would you be open to a short discussion with the team? Confirm date, time, timezone and contact details.\n\nHANDOFF\n${c.handoff||'[send invite, document qualification and confirm attendance]' }\nDo not promise results or claim proof that the client has not approved.`}
 return {uid,blank,create,lead,validate,stages,signals,leadStates,meetingStates,tasks,score,mergeLeads,normalizeLead,readiness,transition,stats,consistency,scriptDraft,day,identities};
})();
