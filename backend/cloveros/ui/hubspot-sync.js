// HubSpot's server-owned mirror. Never store a private key or imported payroll in browser storage.
const hsSyncLabels={deals:'Deals',contacts:'Contacts',companies:'Companies',owners:'CRM owners',payments:'Commerce payments',employees:'Employee records',payroll:'Payroll records'};
async function hsSyncCall(action,body={}){
 const r=await fetch('/cloveros/api/hubspot/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Clover':'1'},body:JSON.stringify(body),cache:'no-store'});
 const d=await r.json();if(!r.ok)throw Error(d.error||'HubSpot sync unavailable.');return d
}
function hsSyncAmount(v){
 if(!v)return 'Not available';
 if(!v.byCurrency.length)return v.incomplete?'Missing amount/date/currency':'No recorded amounts';
 return v.byCurrency.map(x=>esc(x.currency)+' '+num(x.amount)).join(' · ')
}
function hsSyncSource(d,k){return d.sources.find(x=>x.kind===k)}
function hsSyncStamp(s){return s?.lastSuccessful?'Last complete sync: '+new Date(s.lastSuccessful).toLocaleString():'No complete sync yet'}
function hsSyncFresh(s){return s?.available?(s.status==='error'?' · Latest refresh failed':s.status==='in_progress'?' · Refresh in progress':s.status==='stale'?' · Stale; check scheduler':''):' · Not available'}
function hsSyncCards(d,section){
 const revenue=hsSyncSource(d,'deals'),payroll=hsSyncSource(d,'payroll'),owners=hsSyncSource(d,'owners'),employees=hsSyncSource(d,'employees');
 const card=(label,value,s,extra='')=>'<div class="card stat"><div class="row"><span class="tile" style="color:#cf5925;background:#fff0e9">'+I(4,17)+'</span>'+esc(label)+'</div><strong style="font-size:19px;overflow-wrap:anywhere">'+value+'</strong><small>'+esc(hsSyncStamp(s)+hsSyncFresh(s))+'</small>'+(extra?'<small>'+esc(extra)+'</small>':'')+'</div>';
 let html='';
 if(['overview','finance','pipeline'].includes(section)){
  html+=card('HubSpot closed-won deal value',hsSyncAmount(d.revenue),revenue,'Selected month · not cash receipts or recurring revenue'+(d.revenue?.incomplete?' · '+d.revenue.incomplete+' incomplete records':'')+(d.unknownDealOutcomes?' · '+d.unknownDealOutcomes+' unknown deal outcomes':''));
  if(section!=='pipeline')html+=card('HubSpot successful payment value',hsSyncAmount(d.payments),hsSyncSource(d,'payments'),'Gross currently succeeded payments by initiation month; not bank settlement or net revenue'+(d.payments?.incomplete?' · '+d.payments.incomplete+' incomplete records':''));
  if(section!=='pipeline')html+=card('HubSpot recorded payroll',hsSyncAmount(d.payroll),payroll,payroll?.configured?'Selected month · mapped source records'+(d.payroll?.incomplete?' · '+d.payroll.incomplete+' incomplete records':''):'Configure a payroll object if it exists in HubSpot');
 }
 if(['overview','team'].includes(section)){
  html+=card('HubSpot CRM owners',owners?.available?num(owners.count):'—',owners,'CRM accounts, not confirmed employees');
  html+=card('HubSpot employee records',employees?.available?num(employees.count):'—',employees,employees?.configured?'Explicit employee object mapping':'No employee object configured');
 }
 if(section==='clients')for(const k of ['companies','contacts']){const s=hsSyncSource(d,k);html+=card('HubSpot '+hsSyncLabels[k].toLowerCase(),s?.available?num(s.count):'—',s)}
 return html
}
async function hsInline(section){
 if(demo)return;
 const main=$('main');if(!main)return;
 const host=document.createElement('section');host.className='stack';host.style.marginTop='18px';host.setAttribute('aria-label','HubSpot synchronized analytics');main.append(host);
 try{
  const d=await hsSyncCall('sync-status',{month});if(!host.isConnected)return;
  host.innerHTML='<div class="card between" style="flex-wrap:wrap"><div><h2>HubSpot synchronized data</h2><small>'+esc(d.month)+' UTC · separate from CloverOS manual records and Cricket</small></div><button type=button onclick="hubPage()">Manage synchronization</button></div><div class=grid>'+hsSyncCards(d,section)+'</div>';
 }catch(e){if(host.isConnected)host.innerHTML='<div class="card between"><div><h2>HubSpot synchronization</h2><small>'+esc(e.message)+'</small></div><button type=button onclick="hubPage()">Open HubSpot</button></div>'}
}
function hsConfigForm(config){
 const input=(label,key,value,placeholder='',required=false)=>'<label>'+esc(label)+'<input name="'+key+'" value="'+esc(value??'')+'" placeholder="'+esc(placeholder)+'" maxlength="128" '+(required?'required':'')+'></label>';
 const optional=(k,fields)=>{const x=config[k]||{};return '<fieldset class=stack style="border:1px solid #dbe5de;border-radius:12px;padding:14px"><legend>'+esc(hsSyncLabels[k])+'</legend><p class=note>Leave object ID empty if this data is not kept in HubSpot.</p>'+input('HubSpot custom object type ID',k+'-objectType',x.objectType,'2-123456')+fields.map(([key,label])=>input(label,k+'-'+key,x[key],key==='status'?'Optional internal field':'Internal property name')).join('')+'</fieldset>'};
 return '<details class="card"><summary><b>Configure employee, payroll and currency mappings</b></summary><p class=note>CRM owners are not automatically payroll employees. Map only real custom HubSpot records. No salaries will be inferred. Use a confirmed default deal currency only if your HubSpot account records deals in one currency.</p><form id=hsMapping class=stack>'+input('Default deal currency (optional)','dealCurrency',config.dealCurrency,'USD')+optional('employees',[['name','Employee name property'],['status','Employment status property (optional)']])+optional('payroll',[['employee','Employee reference property'],['amount','Payroll amount property'],['date','Payroll date property'],['currency','Currency property']])+'<button class=primary type=submit>Save mappings</button></form></details>'
}
function hsSyncPanel(host){
 if(!host)return;
 let request=0,view=null,offset=0;
 const alert=(s,error=false)=>{const e=host.querySelector('#hsSyncAlert');if(e){e.textContent=s;e.className=error?'note danger':'note'}};
 async function load(message=''){
  const token=++request;host.innerHTML='<section class=card role=status>Loading HubSpot synchronization…</section>';
  try{
   const d=await hsSyncCall('sync-status',{month:month||new Date().toISOString().slice(0,7)});if(token!==request||!host.isConnected)return;
   host.innerHTML='<section class="card stack"><div class=between style="flex-wrap:wrap"><div><h2>Automatic HubSpot synchronization</h2><p class=note>Server-side, one-way sync. Each source is checked every 35 minutes; large datasets may take several cycles. A partial or failed fetch never replaces the last complete mirror.</p></div><button id=hsSyncReload type=button>Refresh status</button></div><div id=hsSyncAlert role=status class=note>'+esc(message)+'</div><div class=scroll><table><thead><tr><th>Source</th><th>Status</th><th>Records</th><th>Last complete sync</th><th>Action</th></tr></thead><tbody>'+d.sources.map(s=>'<tr><td>'+esc(hsSyncLabels[s.kind])+'</td><td>'+esc(s.status.replaceAll('_',' '))+(s.error?'<small class=note style="display:block">'+esc(s.error)+'</small>':'')+'</td><td>'+esc(s.count??'—')+'</td><td>'+esc(s.lastSuccessful?new Date(s.lastSuccessful).toLocaleString():'—')+'</td><td>'+(s.configured?'<button type=button data-hs-sync="'+s.kind+'">Sync now</button>':'')+(s.available&&(s.kind!=='payroll'||person?.role==='owner')?' <button type=button data-hs-view="'+s.kind+'">View records</button>':'')+'</td></tr>').join('')+'</tbody></table></div></section><div class=grid>'+hsSyncCards(d,'overview')+'</div>'+(d.config?hsConfigForm(d.config):'')+'<div id=hsSyncRecords></div>';
   host.querySelector('#hsSyncReload').onclick=()=>load();
   for(const btn of host.querySelectorAll('[data-hs-sync]'))btn.onclick=async()=>{
    const kind=btn.dataset.hsSync;for(const b of host.querySelectorAll('button'))b.disabled=true;alert('Synchronizing '+hsSyncLabels[kind]+'…');
    try{const s=await hsSyncCall('sync-now',{kind});if(!host.isConnected)return;await load(s.error||hsSyncLabels[kind]+': '+s.status.replaceAll('_',' '))}catch(e){if(host.isConnected)await load(e.message)}
   };
   for(const btn of host.querySelectorAll('[data-hs-view]'))btn.onclick=()=>{view=btn.dataset.hsView;offset=0;records()};
   const form=host.querySelector('#hsMapping');if(form)form.onsubmit=async e=>{
    e.preventDefault();const f=Object.fromEntries(new FormData(form));const config={dealCurrency:f.dealCurrency.trim().toUpperCase()||null};
    for(const [k,keys] of Object.entries({employees:['name','status'],payroll:['employee','amount','date','currency']})){const objectType=f[k+'-objectType'].trim();config[k]=objectType?{objectType,...Object.fromEntries(keys.map(key=>[key,f[k+'-'+key].trim()]).filter(([key,v])=>key!=='status'||v))}:null}
    const submit=form.querySelector('button');submit.disabled=true;
    try{await hsSyncCall('sync-config',config);await load('Mappings saved. The next scheduled sync will load real source records.')}catch(e){if(host.isConnected){alert(e.message,true);submit.disabled=false}}
   };
   if(view)await records()
  }catch(e){if(token===request&&host.isConnected)host.innerHTML='<section class=card><h2>Automatic sync</h2><p class=note>'+esc(e.message)+'</p><button id=hsSyncRetry type=button>Refresh status</button></section>',host.querySelector('#hsSyncRetry')?.addEventListener('click',()=>load())}
 }
 async function records(){
  const h=host.querySelector('#hsSyncRecords'),kind=view,at=offset;if(!h||!kind)return;h.textContent='Loading records…';
  try{const r=await hsSyncCall('sync-records',{kind,offset:at});if(!h.isConnected||kind!==view||at!==offset)return;
   const keys={deals:['name','pipeline','stage','outcome','amount','currency','close'],contacts:['name','company','title','email','phone'],companies:['name','domain','industry'],owners:['name'],payments:['date','amount','currency','status'],employees:['name','status'],payroll:['employee','date','amount','currency']}[kind];
   h.innerHTML='<section class=card><div class=between><h2>'+esc(hsSyncLabels[kind])+'</h2><button id=hsCloseRecords type=button>Close</button></div><p class=note>Synced records · '+esc(r.count??0)+' total</p><div class=scroll><table><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+r.records.map(row=>'<tr>'+keys.map(k=>'<td>'+esc(row[k]??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><div class=between><button id=hsPrev type=button '+(at===0?'disabled':'')+'>Previous</button><small>'+esc(at+1)+'–'+esc(at+r.records.length)+'</small><button id=hsNext type=button '+(r.next===null?'disabled':'')+'>Next</button></div></section>';
   h.querySelector('#hsCloseRecords').onclick=()=>{view=null;h.replaceChildren()};h.querySelector('#hsPrev').onclick=()=>{offset=Math.max(0,at-50);records()};h.querySelector('#hsNext').onclick=()=>{if(r.next!==null){offset=r.next;records()}};
  }catch(e){if(h.isConnected)h.textContent=e.message}
 }
 load()
}
