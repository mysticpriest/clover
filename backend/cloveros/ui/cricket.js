const CK_LABELS={events:'Events',outbound_calls:'Outbound calls',inbound_calls:'Inbound calls',connected_calls:'Connected calls',call_seconds:'Documented call seconds',timed_calls:'Timed calls',email_attempts:'Email attempts',email_bounces:'Email bounces',emails_sent:'Emails sent',email_replies:'Email replies',message_attempts:'Message attempts',message_delivery_failures:'Message delivery failures',messages_sent:'Messages sent',message_replies:'Message replies',qualified_outcomes:'Qualified outcomes',meeting_outcomes:'Meeting outcomes',opt_outs:'Opt-outs',conversations:'Conversations',positive_calls:'Positive calls',call_meetings:'Call meetings (subset)',callbacks:'Callbacks',voicemails:'Voicemails',verified_outbound_calls:'Verified outbound calls (subset)'}
const ckTypes=['employees','clients','campaigns'],ckToday=()=>new Date().toISOString().slice(0,10)
const ckFmt=x=>x===null||x===undefined?'Unavailable':num(x)
const ckRate=(a,b)=>b?(100*a/b).toFixed(1)+'%':'Unavailable'
const ckRow=values=>'<tr>'+values.map(v=>'<td>'+esc(v??'—')+'</td>').join('')+'<td></td></tr>'
const ckTable=(title,fields,rows,action='')=>table(title,action,fields,rows.map(ckRow).join(''))
const ckMessage=(msg,err=false)=>'<div class="card '+(err?'danger':'')+'" role="'+(err?'alert':'status')+'">'+esc(msg)+'</div>'
async function ckCall(action,body={}){
 let res=await fetch('/cloveros/api/cricket/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Clover':'1'},body:JSON.stringify(body)})
 let data;try{data=await res.json()}catch{throw Error('Could not read the server response. Check your sign-in and retry.')}
 if(!res.ok)throw Error(data.error||'Request failed. Retry.')
 return data
}
function ckTotals(m){return '<div class=grid>'+stat(0,'Outbound calls',num(m.outbound_calls),num(m.verified_outbound_calls)+' verified (included)')+stat(1,'Conversations',num(m.conversations),ckRate(m.conversations,m.outbound_calls)+' of outbound calls')+stat(2,'Meeting outcomes',num(m.meeting_outcomes),'Documented dispositions')+stat(3,'Call meetings',num(m.call_meetings),ckRate(m.call_meetings,m.conversations)+' of conversations')+'</div>'}
function ckEmployeeTable(r){
 const make=(title,rows)=>ckTable(title,'Employee|Outbound|Conversations|Call → conversation|Meeting outcomes|Call meeting / conversation|Closed shift hours|Calls / shift hour',rows.map(e=>[e.label,num(e.metrics.outbound_calls),num(e.metrics.conversations),ckRate(e.metrics.conversations,e.metrics.outbound_calls),num(e.metrics.meeting_outcomes),ckRate(e.metrics.call_meetings,e.metrics.conversations),e.hours===null?'Unavailable'+(e.knownHours!==null?' ('+num(e.knownHours)+' known)':''):num(e.hours),ckFmt(e.productivity)]))
 return make('Employee performance · ranked by meeting outcomes',r.employees.filter(e=>e.mapped))+make('Unmapped / unassigned employees',r.employees.filter(e=>!e.mapped))
}
function ckFulfill(r,k){
 let rows=[...r[k]].sort((a,b)=>Number(b.mapped)-Number(a.mapped))
 return ckTable(k==='clients'?'Client fulfillment indicators':'Campaign performance','Name|Mapping|Outbound|Conversations|Meeting outcomes|Clover target (monthly)|Outcome progress|Outcome forecast',rows.map(e=>[e.label,e.mapped?'Mapped':'Unmapped / unassigned',num(e.metrics.outbound_calls),num(e.metrics.conversations),num(e.metrics.meeting_outcomes),e.target==null?'—':num(e.target),e.progress==null?'—':num(e.progress)+'%',ckFmt(e.forecast)]))+'<p class=note>Meeting outcomes are documented dispositions across channels. Compare them with your Clover monthly targets as a delivery indicator only. Actual booked, attended and qualified appointments remain separate. Forecast uses finalized days only and requires uninterrupted monthly coverage through yesterday (or the end of a historical month).</p>'
}
function ckTrend(r,grain='day'){
 let g=new Map()
 for(const d of r.trend){
  let key=d.day
  if(grain==='week'){let t=new Date(key+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7);key=t.toISOString().slice(0,10)}
  if(grain==='month')key=key.slice(0,7)
  let v=g.get(key);if(!v){v={m:Object.fromEntries(Object.keys(CK_LABELS).map(k=>[k,0])),n:0,days:0,p:false};g.set(key,v)}
  v.days++;if(d.covered){v.n++;for(const k of Object.keys(v.m))v.m[k]+=d.metrics[k];v.p||=d.provisional}
 }
 return ckTable('Activity trends','UTC period|Coverage|Outbound calls|Conversations|Meeting outcomes|Call → conversation|Call meeting / conversation',[...g].map(([k,v])=>[k,v.n+'/'+v.days+(v.p?' · Provisional':''),v.n?num(v.m.outbound_calls):'Unavailable',v.n?num(v.m.conversations):'Unavailable',v.n?num(v.m.meeting_outcomes):'Unavailable',ckRate(v.m.conversations,v.m.outbound_calls),ckRate(v.m.call_meetings,v.m.conversations)]))
}
function ckReportHtml(r,section='all',grain='day'){
 if(!r.covered)return ckMessage('No Cricket snapshots for this UTC period. Import analytics in Cricket → Import analytics.')
 let text='<div class="card between" style="flex-wrap:wrap"><div><h2>Cricket analytics</h2><small>'+esc(r.from)+' to '+esc(r.to)+' UTC · '+r.covered+'/'+r.days+' days covered · '+r.shiftDays+' days with shift tracking</small></div><button onclick="cricketPage()">Open Cricket</button></div>'
 if(r.provisional.length)text+=ckMessage('Provisional dates: '+r.provisional.join(', ')+'. Re-export after shifts close.')
 if(!r.shiftComplete)text+=ckMessage('Completed shift hours are unavailable for the full range. Known hours are shown where shift data was tracked.')
 if(section==='all'||section==='overview')text+=ckTotals(r.totals)
 if(section==='all'||section==='overview'||section==='team')text+=ckEmployeeTable(r)
 if(section==='all'||section==='overview'||section==='clients')text+=ckFulfill(r,'clients')+ckFulfill(r,'campaigns')
 if(section==='all'||section==='activity')text+=ckTrend(r,grain)
 if(section==='all')text+='<details class=card><summary>All activity metrics</summary><div class=grid style="margin-top:16px">'+Object.entries(CK_LABELS).map(([k,l])=>'<div><small>'+esc(l)+'</small><b>'+num(r.totals[k])+'</b></div>').join('')+'</div></details>'
 return text
}
async function ckInline(section){
 const box=document.createElement('section');box.className='stack';box.style.marginTop='20px';$('main').append(box)
 if(demo){box.innerHTML='<div class="card between"><div><h2>Cricket analytics</h2><small>Real imports are separate from the demo.</small></div><button onclick="cricketPage()">Open Cricket</button></div>';return}
 const from=month+'-01',last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10),to=last<ckToday()?last:ckToday()
 if(from>to)return
 try{let r=await ckCall('report',{from,to});if(box.isConnected)box.innerHTML=ckReportHtml(r,section)}catch(e){if(box.isConnected)box.innerHTML=ckMessage(e.message,true)}
}
let ckPageSeq=0
async function cricketPage(){
 const ticket=++ckPageSeq
 $('aside').className=''
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.textContent.trim()==='Cricket'))
 $('main').innerHTML='<div class="mobile between"><button onclick="document.querySelector(\'aside\').className=\'open\'">'+I(13)+'</button>CloverOS</div><header class=between><div><h1>Cricket</h1><p>Independent analytics imports · UTC · Read-only source</p></div></header><div id=ckMain class=stack></div>'
 let box=$('#ckMain'),state=null,preview=null,snapshot=null,extra=[],tab='import',grain='day',report=null
 const current=()=>box.isConnected&&ticket===ckPageSeq
 const real=()=>{try{return JSON.parse(localStorage.getItem('clover-live1'))||blank()}catch{return blank()}}
 const localCatalog=()=>{
 const b=real()
 return [...(b.team||[]).map(v=>({kind:'employees',id:v.id,name:v.name})),...(b.clients||[]).map(v=>({kind:'clients',id:v.id,name:v.name,target:v.target})),...extra]
 }
 const catalog=()=>{let m=new Map((state?.catalog||[]).map(v=>[JSON.stringify([v.kind,v.id]),v]));for(const v of localCatalog())m.set(JSON.stringify([v.kind,v.id]),v);return [...m.values()]}
 let selection=new Map(),bound=false
 const key=v=>JSON.stringify([v.kind,v.id])
 const combined=()=>{let m=new Map(state.dimensions.map(v=>[key(v),v]));for(const v of preview?.dimensions||[])m.set(key(v),v);return [...m.values()]}
 const selected=v=>selection.has(key(v))?selection.get(key(v)):state.dimensions.find(d=>key(d)===key(v))?.target??null
 const loadState=async()=>{state=await ckCall('status');if(current())draw()}
 const tabs=()=>'<div class="card row" style="flex-wrap:wrap">'+['Import','Reports','Mappings','History'].map(t=>'<button data-cktab="'+t.toLowerCase()+'" class="'+(tab===t.toLowerCase()?'active':'')+'">'+t+'</button>').join('')+'</div>'
 const history=()=>ckTable('Import history','Imported (UTC)|Source export (UTC)|Office|Start|End|Activity rows|Shift rows|Outbound|Meeting outcomes',(state.history||[]).map(h=>[h.imported,h.exported,h.office,h.start_day,h.end_day,h.rows_count,h.shifts_count,num(h.totals.outbound_calls),num(h.totals.meeting_outcomes)]))
 function mappingUi(list){
 const c=catalog()
 let result='<section class="card stack"><h2>Mapping directory</h2><p class=note>Choose existing CloverOS employees and clients. Unmapped identities stay separate. The list includes your real workspace records and previously registered records. Demo clients and SDRs are excluded. Create campaign records here with explicit client and optional target.</p><form id=ckCampaign class=stack><div class=pair><label>New Clover campaign<input name=name required maxlength=300 placeholder="Campaign name"></label><label>Clover client<select name=client><option value="">Unassigned</option>'+c.filter(v=>v.kind==='clients').map(v=>'<option value="'+esc(v.id)+'">'+esc(v.name)+'</option>').join('')+'</select></label></div><div class=between><label>Optional monthly target<input name=target type=number min=0 step=1></label><button type=submit>Create Clover campaign</button></div></form></section>'
 const all=[...list];for(const k of ckTypes){
 const rows=all.filter(v=>v.kind===k)
 result+= '<section class="card stack"><h2>'+k[0].toUpperCase()+k.slice(1)+' · '+rows.length+'</h2>'+(rows.length?rows.map(v=>'<div class=between style="align-items:flex-start;flex-wrap:wrap;border-top:1px solid var(--b);padding-top:12px"><div style="min-width:180px;flex:1"><b>'+esc(v.name)+'</b><small>'+esc(v.id)+(k==='campaigns'?' · Source target '+(v.monthly_target??'—')+(v.client_id===null?' · No source client':''):'')+'</small></div><label style="min-width:180px;flex:1">CloverOS record<select data-map="'+esc(key(v))+'" '+(k==='employees'&&v.id==='unassigned'?'disabled':'')+'><option value="">Leave unmapped</option>'+c.filter(w=>w.kind===k).map(w=>'<option value="'+esc(w.id)+'" '+(selected(v)===w.id?'selected':'')+'>'+esc(w.name)+(k==='campaigns'?' · '+esc(c.find(x=>x.kind==='clients'&&x.id===w.client_id)?.name||'Unassigned'):'')+'</option>').join('')+'</select></label></div>').join(''):'<p class=note>No identities in this group.</p>')+'</section>'
 }
 return result
 }
 function draw(message='',error=false){
 if(!current())return
 box.innerHTML='<div id=ckAlert></div><div class="card between" style="flex-wrap:wrap"><div><b>'+esc(state.office||'No office connected')+'</b><small>Last successful import · '+esc(state.history[0]?.imported||'Never')+'</small></div></div>'+tabs()+'<div id=ckBody class=stack></div>'
 if(message)$('#ckAlert').innerHTML=ckMessage(message,error)
 let body=$('#ckBody')
 if(tab==='history')body.innerHTML=history()
 if(tab==='import'){
 body.innerHTML='<section class="card stack"><h2>Import analytics</h2><label id=ckDrop style="display:grid;place-items:center;gap:10px;padding:32px;border:2px dashed #b5c9bc;border-radius:12px;background:#f8fbf8;cursor:pointer"><b>Drop Cricket JSON here or choose a file</b><small>Complete UTC snapshots · up to 31 days · 4 MiB request limit</small><input id=ckFile type=file accept=".json,application/json" style="max-width:360px;margin:0"></label><p class=note>Export from Cricket’s CRM dashboard. No connection, credentials, or CRM contact data is shared.</p></section>'
 if(preview){
 body.innerHTML+='<section class="card stack"><h2>Validated snapshot preview</h2><p>'+esc(preview.sourceOffice)+' · '+esc(preview.days[0])+' to '+esc(preview.days.at(-1))+' UTC</p><small>Exported '+esc(preview.exported)+' · '+preview.activityRows+' activity rows · '+preview.shiftRows+' shift rows · '+preview.overlap.length+' previously imported days</small>'+ckTotals(preview.totals)+'<details><summary>All exported totals</summary>'+Object.entries(preview.totals).map(([k,n])=>'<div class=between><span>'+esc(CK_LABELS[k])+'</span><b>'+num(n)+'</b></div>').join('')+'</details><p class=note>Shift data '+(preview.coverage.shift_data_available?'available (closed only)':'unavailable')+' · '+(preview.coverage.current_day_provisional?'Current UTC day provisional':'Historical days')+'</p>'+(preview.duplicate?ckMessage('Already imported. No duplicate will be added.'):preview.stale.length?ckMessage('Stale overlap on '+preview.stale.join(', ')+'. Export a newer snapshot.',true):ckMessage('Confirming replaces all Cricket facts in this range, including empty dates. Manual and HubSpot records stay unchanged.'))+'</section>'
 if(!preview.duplicate&&!preview.stale.length){
 const list=combined()
 body.innerHTML+=mappingUi(list)+'<section class="card stack"><p class=note id=ckUnmapped></p>'+(!state.office?'<label><input type=checkbox id=ckBind style="width:auto" '+(bound?'checked':'')+'> Bind this CloverOS workspace to Cricket office '+esc(preview.sourceOffice)+'</label>':'')+'<button class=primary id=ckCommit>Confirm import</button></section>'
 }
 }
 }
 if(tab==='mappings')body.innerHTML=state.office?mappingUi(state.dimensions)+'<button id=ckSave class=primary>Save mappings</button>':ckMessage('Import your first snapshot to configure mappings.')
 if(tab==='reports'){
 let a=report?.from||ckToday().slice(0,7)+'-01',b=report?.to||ckToday()
 body.innerHTML='<form id=ckReport class="card row" style="flex-wrap:wrap;align-items:flex-end"><label>From UTC<input name=from type=date required value="'+esc(a)+'" max="'+ckToday()+'"></label><label>To UTC<input name=to type=date required value="'+esc(b)+'" max="'+ckToday()+'"></label><label>Group trends<select name=grain>'+['day','week','month'].map(v=>'<option '+(grain===v?'selected':'')+' value="'+v+'">'+v+'</option>').join('')+'</select></label><button class=primary>Run report</button></form><div id=ckResults class=stack>'+(report?ckReportHtml(report,'all',grain):'<p class=note>Select a period up to 366 days, then run the report.</p>')+'</div>'
 }
 for(const b of box.querySelectorAll('[data-cktab]'))b.onclick=()=>{tab=b.dataset.cktab;selection.clear();draw()}
 if($('#ckFile')){
 const f=$('#ckFile'),drop=$('#ckDrop')
 const receive=async file=>{
 if(!file)return
 preview=null;snapshot=null;selection.clear();bound=false
 try{if(file.size>3.9*1024*1024)throw Error('File too large. Split the export into smaller ranges.');snapshot=JSON.parse(await file.text());$('#ckAlert').innerHTML=ckMessage('Validating snapshot on the server…');preview=await ckCall('preview',{snapshot});draw('Snapshot validated. Review mappings and conflicts before confirming.')}
 catch(e){preview=null;snapshot=null;draw(e instanceof SyntaxError?'Invalid JSON. Download the original export from Cricket.':e.message,true)}
 }
 f.onchange=()=>receive(f.files[0]);drop.ondragover=e=>{e.preventDefault();drop.style.background='#e0f4e6'};drop.ondragleave=()=>drop.style.background='';drop.ondrop=e=>{e.preventDefault();drop.style.background='';receive(e.dataTransfer.files[0])}
 }
 const mappingList=tab==='mappings'?state.dimensions:combined()
 const updateCount=()=>{if($('#ckUnmapped'))$('#ckUnmapped').textContent=mappingList.filter(v=>!selected(v)).length+' source identities remain unmapped, including unassigned identities. Their activity stays visible separately.'}
 for(const s of box.querySelectorAll('[data-map]'))s.onchange=()=>{selection.set(s.dataset.map,s.value||null);updateCount()}
 updateCount()
 if($('#ckBind'))$('#ckBind').onchange=e=>bound=e.target.checked
 if($('#ckCampaign'))$('#ckCampaign').onsubmit=e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));extra.push({kind:'campaigns',id:crypto.randomUUID(),name:f.name.trim(),client_id:f.client||null,target:f.target===''?null:Number(f.target)});draw('Campaign added to the mapping directory. Save mappings or confirm the import to persist it.')}
 const mappings=()=>mappingList.map(v=>({kind:v.kind,id:v.id,target:selected(v)}))
 const action=async(name,body)=>{
 try{const b=await ckCall(name,body);preview=null;snapshot=null;selection.clear();extra=[];await loadState();tab=name==='commit'?'history':'mappings';draw(b.duplicate?'Already imported. No records changed.':name==='commit'?'Import complete. Reports now use the new snapshot.':'Mappings saved.')}
 catch(e){if(current()){$('#ckAlert').innerHTML=ckMessage(e.message,true);window.scrollTo(0,0)}}
 }
 if($('#ckCommit'))$('#ckCommit').onclick=()=>{if(!state.office&&!$('#ckBind')?.checked){$('#ckAlert').innerHTML=ckMessage('Confirm the office binding first.',true);return}$('#ckCommit').disabled=true;action('commit',{snapshot,digest:preview.digest,bindOffice:state.office||preview.sourceOffice,mappings:mappings(),catalog:localCatalog()}).finally(()=>{if($('#ckCommit'))$('#ckCommit').disabled=false})}
 if($('#ckSave'))$('#ckSave').onclick=()=>action('map',{mappings:mappings(),catalog:localCatalog()})
 if($('#ckReport'))$('#ckReport').onsubmit=async e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));grain=f.grain;$('#ckResults').innerHTML=ckMessage('Calculating report…');try{report=await ckCall('report',{from:f.from,to:f.to});if(current()&&tab==='reports')draw()}catch(e){if(current())$('#ckResults').innerHTML=ckMessage(e.message,true)}}
 }
 try{box.innerHTML=ckMessage('Loading Cricket integration…');await loadState()}catch(e){if(current())box.innerHTML=ckMessage(e.message,true)}
}
