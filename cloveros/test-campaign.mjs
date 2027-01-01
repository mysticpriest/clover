import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const ctx=vm.createContext({crypto:globalThis.crypto,console,structuredClone})
vm.runInContext(fs.readFileSync('campaign-core.js','utf8')+'\nthis.cb=CloverCampaign;',ctx)
const C=ctx.cb, root=C.blank(),c=C.create({name:'Synthetic campaign',clientId:'client1',sdrId:'sdr1',target:2,created:'2026-10-01'});root.campaigns.push(c);
const workspace={clients:[{id:'client1'}],team:[{id:'sdr1'}]};
C.validate(root);
assert.throws(()=>C.transition(c,'Live',workspace),/requirements/);
c.paid=true;c.paidDate='2026-10-01';c.offer='Test offer';c.qualification='Decision maker';c.handoff='Confirm invite';c.timezone='UTC';
Object.assign(c.icp,{industries:'SaaS',locations:'US',titles:'Founder',minEmployees:2,maxEmployees:100,minScore:70});
const l={...C.lead(),company:'Test Co',name:'Sample Person',industry:'SaaS',location:'US',title:'Founder',employees:15,email:'test@example.org',signal:'Hiring',evidence:'Public job listing',signalDate:C.day(),status:'Ready'};
assert.equal(C.score(l,c.icp).total,100);assert.equal(C.score(l,c.icp).eligible,true);
assert.equal(C.score({...l,employees:null},c.icp).eligible,false);
assert.equal(C.score({...l,status:'Opted out'},c.icp).blocked,true);
assert.equal(C.score({...l,evidence:''},c.icp).intent,0);
assert.equal(C.score({...l,signalDate:'2099-01-01'},c.icp).intent,0);
assert.equal(C.mergeLeads(c,[l]).added,1);assert.equal(C.mergeLeads(c,[{...l,id:'dup'}]).skipped,1);
assert.equal(C.mergeLeads(c,[{...l,id:'dup',status:'Opted out'}]).suppressed,1);assert.equal(c.leads[0].status,'Opted out');
c.leads[0].status='Ready';c.tasks=c.tasks.map(()=>true);
c.scripts.push({id:'version1',label:'V1',body:C.scriptDraft(c),created:'2026-10-01',approved:true});
assert.ok(C.readiness(c,workspace).every(x=>x[1]));C.transition(c,'Ready',workspace);C.transition(c,'Live',workspace,'2026-10-02');assert.equal(c.launchDate,'2026-10-02');C.transition(c,'Optimizing',workspace);
const meeting=(id,booked,scheduled,status,qualified)=>({id,leadId:l.id,prospect:'Test Co',booked,scheduled,time:'10 UTC',status,qualified,scriptId:'version1',notes:''});
c.meetings.push(meeting('m1','2026-10-10','2026-11-02','Held','Yes'),meeting('m2','2026-11-01','2026-11-03','Held','No'),meeting('m3','2026-11-02','2026-11-05','No-show','Pending'),meeting('m4','2026-11-04','2026-11-06','Cancelled','Pending'),meeting('m5','2026-11-04','2026-11-20','Scheduled','Pending'));
c.financials.push({month:'2026-11',fee:1500,cost:500,clientProfit:3000,notes:'synthetic'});
const x=C.stats(c,'2026-11','2026-11-10');
assert.equal(x.booked,4);assert.equal(x.held,2);assert.equal(x.qualified,1);assert.equal(x.noShow,1);assert.equal(x.pending,0);assert.equal(x.profit,1000);assert.equal(x.costPerHeld,250);assert.equal(x.clientReturn,1500);assert.equal(x.showRate,200/3);
assert.equal(C.stats(c,'2026-10','2026-11-10').booked,1);
assert.equal(C.stats(c,'2026-10','2026-11-10').finance,undefined);
assert.equal(C.consistency(c,'2026-12-15')[0].met,false);
C.validate(root);C.validate(JSON.parse(JSON.stringify(root)));
const bad=structuredClone(root);bad.campaigns[0].meetings[0].leadId='missing';assert.throws(()=>C.validate(bad),/missing lead/);
const duplicate=structuredClone(root);duplicate.campaigns.push(duplicate.campaigns[0]);assert.throws(()=>C.validate(duplicate),/Duplicate campaigns/);
const badStatus=structuredClone(root);badStatus.campaigns[0].meetings[0].status='No-show';assert.throws(()=>C.validate(badStatus),/Invalid campaign/);
const imported=C.normalizeLead({'Company Name':'Acme','First Name':'Test','Last Name':'Contact','Headcount':'15','Opted Out':'yes','Signal':'Hiring','Signal date':'2026-11-01'});
assert.equal(imported.status,'Opted out');assert.equal(imported.name,'Test Contact');assert.equal(imported.employees,15);
console.log('Campaign model tests passed: launch gate, fit and evidence, opt-out, deduplication, attendance cohorts, actual costs and ROI, backup validation.')
