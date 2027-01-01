const wsBlank=()=>({clients:[],team:[],logs:[],deals:[],costs:[]})
function validateManual(data){
 const fail=msg=>{throw new Error(msg)}
 const schema={
  team:{name:'text',pay:'money'},
  clients:{name:'text',fee:'money',target:'target',rep:'id'},
  logs:{date:'day',client:'id',rep:'id',hours:'hours',dials:'int',connections:'int',meetings:'int'},
  deals:{name:'text',value:'money',stage:'stage',date:'day',closed:'day',setter:'text',commission:'money'},
  costs:{name:'text',date:'month',amount:'money'}
 }
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
 const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)
 const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x
 const month=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x)
 const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e9
 const checks={text:x=>typeof x==='string'&&x.trim().length>0&&x.length<=500,id,day,month,money:num,int:x=>num(x)&&Number.isSafeInteger(x),target:x=>num(x)&&Number.isSafeInteger(x)&&x>=1,hours:x=>num(x)&&x>0&&x<=24,stage:x=>['Prospect','Discovery','Proposal','Won','Lost'].includes(x)}
 if(!obj(data)||Object.keys(data).length!==Object.keys(schema).length||Object.keys(data).some(k=>!Object.hasOwn(schema,k)))fail('Choose a valid CloverOS live workspace backup.')
 const ids={}
 const result=wsBlank()
 for(const [kind,fields] of Object.entries(schema)){
  if(!Array.isArray(data[kind])||data[kind].length>20000)fail('Invalid or oversized '+kind+' list.')
  ids[kind]=new Set()
  for(const row of data[kind]){
   if(!obj(row)||!id(row.id)||ids[kind].has(row.id))fail('Invalid or duplicate '+kind+' record ID.')
   if(Object.keys(row).some(k=>k!=='id'&&k!=='paid'&&!Object.hasOwn(fields,k)))fail('Unexpected '+kind+' field.')
   const clean={id:row.id};ids[kind].add(row.id)
   for(const [k,t] of Object.entries(fields)){if(!checks[t](row[k]))fail('Invalid '+kind+' '+k+'.');clean[k]=row[k]}
   if(kind==='deals'){if(row.paid!==undefined&&![false,true,'on'].includes(row.paid))fail('Invalid commission paid flag.');clean.paid=!!row.paid}
   if(kind==='logs'&&(row.connections>row.dials||row.meetings>row.connections))fail('Invalid activity counts.')
   result[kind].push(clean)
  }
 }
 for(const c of result.clients)if(c.rep!=='none'&&!ids.team.has(c.rep))fail('Client references a missing SDR.')
 for(const l of result.logs)if(!ids.team.has(l.rep)||!ids.clients.has(l.client))fail('Activity references a missing client or SDR.')
 return result
}


const $=s=>document.querySelector(s),icons=[
'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
'M4 21V4h11v17M15 9h5v12M2 21h20M8 8h3M8 12h3M8 16h3',
'M2 20v-2q0-5 7-5t7 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4q6 3 0 6M18 14q4 1 4 6',
'M2 12h5l3-9 4 18 3-9h5',
'M3 4h18v4H3zM6 11h12v4H6zM9 18h6v3H9z',
'M4 5h15v4H4a2 2 0 0 1 0-4M2 7v12q0 2 2 2h17V9M21 13h-6v4h6',
'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
'M12 5v14M5 12h14','M5 12h14m-6-6 6 6-6 6','M6 9l6 6 6-6','M9 6l6 6-6 6',
'M12 2v20M17 6q-2-2-6-2c-6 0-6 8 1 8s7 8 0 8q-4 0-6-3',
'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12l9-9',
'M4 6h16M4 12h16M4 18h16','M6 6l12 12M6 18 18 6','M4 8h16l-4-4M20 16H4l4 4',
'M6 2H3q-1 18 18 19v-5l-5-2-2 2q-5-2-6-6l2-2-2-6z']
const I=(i,w=18)=>'<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'
const brand='<div class="row brand"><img src="./clover.svg" alt="" width="36" height="36"><div>Clover<span>OS</span></div></div>'
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;'),num=n=>n.toLocaleString('en-US',{maximumFractionDigits:2}),money=n=>'$'+num(n),sum=(a,k)=>a.reduce((s,x)=>s+(+x[k]||0),0),iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,0),String(d.getDate()).padStart(2,0)].join('-'),today=iso(new Date()),uid=()=>CloverCampaign.uid()
const blank=()=>({clients:[],team:[],logs:[],deals:[],costs:[]})
function sample(){
let x=blank()
x.team=['Mila Petrova','Alex Stone','Sara Kim','Max Reed'].map((name,i)=>({id:'t'+i,name,pay:400}))
x.clients=['Orbit Media','Vertex Digital','Northstar Studio','Pulse Creative','Forma Agency'].map((name,i)=>({id:'c'+i,name,fee:[1800,1500,1600,1500,1500][i],target:10,rep:'t'+i%4}))
let days=[1,2,3,4,7,8,9,10,11,14,15,16,17,18,21]
x.clients.forEach((c,i)=>days.forEach((d,j)=>{
let dials=(i%4?105:51)+(i*7+j*13)%23
x.logs.push({id:uid(),date:'2026-12-'+String(d).padStart(2,'0'),client:c.id,rep:c.rep,hours:i%4?4:2,dials,connections:Math.round(dials*.12),meetings:+['101111011011101','010100101001010','111001101101010','101011010100101','001001000100010'][i][j]})
}))
x.costs=['Quo · 5 seats','Bitola office','Utilities estimate'].map((name,i)=>({name,amount:[100,60,15][i],id:uid(),date:'2026-12'}))
return x}
let demo=localStorage.getItem('clover-static-mode')==='demo',db,page=0,month,logs,clients,people,days,elapsed,asof,goal,met,riskOnly=false,timer
const key=()=>demo?'clover-demo1':'clover-live1'
function load(){try{db=JSON.parse(localStorage.getItem(key()))||(demo?sample():blank())}catch{db=blank();notify('Could not read browser records. Restore a backup.')};month=demo?'2026-12':today.slice(0,7);if(demo)save()}
function save(){try{localStorage.setItem(key(),JSON.stringify(db));return true}catch{notify('Browser storage is unavailable or full. Export a backup before leaving.');return false}}
function notify(msg){$('#toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',3000)}
const pages=['Overview','Clients','SDR team','Activity','Sales pipeline','Finances'],colors=['#00a36b','#f2ae35','#f27064'],statuses=['On track','Watch','At risk']
function calc(){
asof=demo?'2026-12-21':today
days=Array.from({length:new Date(+month.slice(0,4),+month.slice(5),0).getDate()},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))
elapsed=days.filter(d=>d<=asof).length
logs=db.logs.filter(x=>x.date.startsWith(month)&&x.date<=asof).sort((a,b)=>b.date.localeCompare(a.date))
let summary=(list,k)=>list.map(x=>{let a=logs.filter(l=>l[k]===x.id),n=sum(a,'meetings'),hours=sum(a,'hours'),forecast=elapsed?Math.round(n*days.length/elapsed):0
return {...x,n,hours,forecast,dials:sum(a,'dials'),connections:sum(a,'connections'),status:forecast>=x.target?0:forecast>=x.target*.8?1:2}})
clients=summary(db.clients,'client');people=summary(db.team,'rep');goal=sum(clients,'target');met=sum(logs,'meetings')}
function go(i,r=false){page=i;riskOnly=r;render();window.scrollTo(0,0)}
function render(){
calc()
$('aside').className=''
$('aside').innerHTML=brand+'<nav>'+pages.map((p,i)=>(i===0||i===4?'<div class=cap>'+(i?'BUSINESS':'WORKSPACE')+'</div>':'')+'<button class="'+(i===page?'active':'')+'" onclick="go('+i+')">'+I(i)+p+'</button>').join('')+'<div class=cap>CAMPAIGNS</div><button onclick="campaignPage()">'+I(12)+'Campaign Builder</button><div class=cap>INTEGRATIONS</div><button onclick="hubPage()"><span style="color:#f67847">'+I(4)+'</span>HubSpot</button><button onclick="cricketPage()">'+I(3)+'Cricket</button></nav><div class=mode><button onclick="workspace()">'+I(15)+(demo?'Demo workspace':'Local workspace')+'</button></div><div class=profile><span class=avatar>CB</span><div><b>CloverB2B</b><small>Local workspace</small><a style="color:#d6edcf;font-size:12px" href="/">Back to website</a></div></div>'
let date=new Date(month+'-01T12:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})
$('main').innerHTML='<div class="mobile between"><button onclick="document.querySelector(\'aside\').className=\'open\'">'+I(13)+'</button>'+brand.replace('class="row brand"','class="row brand" style="margin:0"')+'</div><header class=between><div><h1>'+pages[page]+'</h1><p>'+(demo?'Demo data · As of Dec 21, 2026':'CloverB2B · Local records on this browser')+'</p></div><div class=row><label class="btn date">'+I(6,16)+date+I(9,15)+'<input aria-label="Reporting month" type=month value="'+month+'" onclick="this.showPicker?.()" onchange="if(this.value){month=this.value;render()}"></label><button class=primary onclick="edit(\''+['logs','clients','team','logs','deals','costs'][page]+'\')">'+I(7,16)+['Log activity','Add client','Add SDR','Log activity','Add deal','Add expense'][page]+'</button></div></header>'+[overview,clientPage,teamPage,activity,pipeline,finance][page]()+'<div class=foot>Current contracts and salaries · Activity and expenses for '+date+'</div>'
if(page===0&&!demo&&!Object.values(db).some(v=>Array.isArray(v)&&v.length)){const box=document.createElement('section');box.className='card between';box.style.marginBottom='18px';box.innerHTML='<div><h2>Open your existing workspace</h2><p class=note>Restore a CloverOS backup to load your records and Cricket history in this browser.</p></div><button class=primary onclick="workspace()">Import backup</button>';$('main').querySelector('header').after(box)}
if(page<4)ckInline(['overview','clients','team','activity'][page])
}
function stat(i,title,value,sub,k){
let color=['#00966a','#397bea','#8955d5','#ed8a2b'][i],a=days.slice(0,elapsed).filter(d=>![0,6].includes(new Date(d+'T12:00').getDay())).slice(-12).map(d=>{let rows=logs.filter(x=>x.date===d);return k==='connections'?sum(rows,k)/(sum(rows,'dials')||1):sum(rows,k)})
return '<div class="card stat"><div class=row><span class=tile style="color:'+color+';background:'+color+'15">'+I([11,6,16,12][i],17)+'</span>'+title+'</div><strong>'+value+'</strong><small>'+sub+'</small>'+(k&&Math.max(...a)>0?'<svg class=spark viewBox="0 0 85 40"><polyline fill="none" stroke="'+color+'" stroke-width="2" stroke-linejoin="round" points="'+a.map((n,j)=>[j*83/(a.length-1||1),36-30*(n-Math.min(...a))/(Math.max(...a)-Math.min(...a)||1)].join(',')).join(' ')+'"/></svg>':'')+'</div>'}
function chart(){
let max=Math.max(10,Math.ceil(Math.max(goal,met)/10)*10),X=d=>32+494*d/days.length,Y=n=>190-n/max*178,points=[[32,190]],total=0
days.slice(0,elapsed).forEach((d,i)=>{total+=sum(logs.filter(x=>x.date===d),'meetings');points.push([X(i+1),Y(total),total])})
let path=points.map(([x,y])=>x+','+y).join(' L'),last=points.at(-1)
return '<svg class=chart viewBox="0 0 540 220" preserveAspectRatio="none"><defs><linearGradient id=fade x2="0" y2="1"><stop stop-color="#05ae72" stop-opacity=".24"/><stop offset="1" stop-color="#05ae72" stop-opacity=".015"/></linearGradient></defs>'+Array.from({length:6},(_,i)=>'<path d="M32 '+Y(max*i/5)+'H526" stroke="#e2e9e5" stroke-dasharray="3 3"/><text x="0" y="'+(Y(max*i/5)+4)+'" fill="#74827c" font-size="12">'+max*i/5+'</text>').join('')+[1,5,10,15,20,25,days.length].map(d=>'<text x="'+X(d)+'" text-anchor="middle" y="215" fill="#74827c" font-size="12">'+d+'</text>').join('')+'<path d="M32 190L526 '+Y(goal)+'" stroke="#a7b3ae" stroke-width="2" stroke-dasharray="6 5"/><path d="M'+path+' V190 H32Z" fill="url(#fade)"/><path d="M'+path+'" fill="none" stroke="#009861" stroke-width="3" stroke-linejoin="round"/>'+points.slice(1).map(([x,y,n],i)=>'<circle cx="'+x+'" cy="'+y+'" r="6" fill="transparent"><title>'+days[i]+' · '+n+' meetings</title></circle>').join('')+'<circle cx="'+last[0]+'" cy="'+last[1]+'" r="5" fill="#009861" stroke="white" stroke-width="2"/></svg>'}
const dot=(s,c)=>'<span class=dot style="--c:'+c+'">'+s+'</span>'
function overview(){
let counts=colors.map((c,i)=>clients.filter(x=>x.status===i).length),pct=0,gradient=counts.map((n,i)=>{let old=pct;pct+=100*n/(clients.length||1);return colors[i]+' '+old+'% '+pct+'%'}).join(',')
return '<div class=grid>'+stat(0,'Monthly revenue',money(sum(clients,'fee')),clients.length+' active clients')+stat(1,'Meetings booked',met+' <span style="color:#91a099;font-size:18px">/ '+goal+'</span>',(goal?Math.round(met/goal*100):0)+'% of goal','meetings')+stat(2,'Total dials',num(sum(logs,'dials')),num(sum(logs,'connections'))+' connects','dials')+stat(3,'Connect rate',(sum(logs,'dials')?(100*sum(logs,'connections')/sum(logs,'dials')).toFixed(1):0)+'%',people.length+' SDRs','connections')+'</div><div class=charts><div class=card><div class=between><h2>Meeting pace</h2><div class="row legend">'+dot('Booked','#009861')+'<span>┄ &nbsp;Target</span></div></div>'+chart()+'</div><div class=card><div class=between><h2>Client health</h2><button class=link onclick="explain()" aria-label="Forecast method">ⓘ</button></div><div class=donut style="background:'+(clients.length?'conic-gradient('+gradient+')':'#edf1ef')+'"><div><b>'+clients.length+'</b><span class=muted>Clients</span></div></div>'+counts.map((n,i)=>'<div class="between line">'+dot(statuses[i],colors[i])+'<b>'+n+'</b></div>').join('')+'</div></div>'+clientTable(true)}
function table(title,action,headers,rows){return '<section class="card table"><div class=between><h2>'+title+'</h2>'+action+'</div><div class=scroll><table><thead><tr>'+headers.split('|').map(h=>'<th>'+h+'</th>').join('')+'<th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="10" class=empty>No entries yet</td></tr>')+'</tbody></table></div></section>'}
function tr(cells,fn){return '<tr onclick="'+fn+'">'+cells.map(v=>'<td>'+v+'</td>').join('')+'<td><button class=link aria-label="Open details">'+I(10,16)+'</button></td></tr>'}
function by(k,id){return db[k].find(x=>x.id===id)||{name:'Unassigned'}}
function who(id){let x=by('team',id),i=db.team.indexOf(x);return '<span class=row><span class=avatar style="width:27px;height:27px;font-size:10px;background:'+(['#e5e3fd','#dcecfb','#fde6d8','#dcf2e2'][i%4]||'#eee')+';color:#35483f">'+esc(x.name.split(' ').map(s=>s[0]).join('').slice(0,2))+'</span>'+esc(x.name)+'</span>'}
function clientTable(home){
return table('Client fulfillment',home?'<button class=link onclick="go(1)">View all clients '+I(8,16)+'</button>':'<button onclick="go(1,!riskOnly)">'+(riskOnly?'Show all':'Below target')+'</button>','Client|Lead SDR|Meetings|Forecast|Monthly fee|Status',clients.map((x,i)=>riskOnly&&!x.status?'':tr(['<b class=row><span class="tile logo" style="background:'+['#191d24','#6361e9','#3282fc','#ee7742','#153d35'][i%5]+'">'+['◉','◢','✳','ϟ','◩'][i%5]+'</span>'+esc(x.name)+'</b>',who(x.rep),'<span class=row><span class=bar><i style="--c:'+colors[x.status]+';width:'+Math.min(100,x.n/x.target*100)+'%"></i></span>'+x.n+' / '+x.target+'</span>',x.forecast,money(x.fee),'<span class=badge style="--ink:'+['#007e50','#996000','#bc3e34'][x.status]+';--bg:'+['#def7ea','#fff3d6','#ffe9e7'][x.status]+'">'+dot(statuses[x.status],colors[x.status])+'</span>'],"detail('"+x.id+"')")).join(''))}
function clientPage(){return clientTable(false)+'<button onclick="explain()">How forecasts work</button>'}
function teamPage(){return table('SDR performance','','SDR|Hours|Dials|Connects|Meetings|Meetings / hr|Salary',people.map(x=>tr([who(x.id),num(x.hours),num(x.dials),x.connections,x.n,x.hours?(x.n/x.hours).toFixed(2):'—',money(x.pay)],"edit('team','"+x.id+"')")).join(''))}
function activity(){return table('Activity log','','Date|Client|SDR|Hours|Dials|Connects|Booked',logs.map(x=>tr([x.date,esc(by('clients',x.client).name),who(x.rep),x.hours,x.dials,x.connections,x.meetings],"edit('logs','"+x.id+"')")).join(''))}
function pipeline(){return table('All opportunities · '+money(sum(db.deals.filter(x=>!['Won','Lost'].includes(x.stage)),'value'))+' open','','Company|Monthly value|Stage|Next follow-up|Setter|Commission due',db.deals.map(x=>tr([esc(x.name),money(x.value),esc(x.stage),x.date,esc(x.setter),money(x.stage==='Won'&&!x.paid?x.commission:0)],"edit('deals','"+x.id+"')")).join(''))+'<p class=note>Winning a deal records the commission in the close month. Add a client when service begins. Mark commissions paid in the deal.</p>'}
function finance(){
let rev=sum(clients,'fee'),pay=sum(people,'pay'),costs=db.costs.filter(x=>x.date===month),won=db.deals.filter(x=>x.stage==='Won'&&x.closed?.startsWith(month)),cost=sum(costs,'amount')+sum(won,'commission')
return '<div class=grid>'+stat(0,'Monthly fees',money(rev),'Current contracts')+stat(1,'Payroll',money(pay),'Current salaries')+stat(2,'Other costs',money(cost),'Includes commissions')+stat(3,'Remaining',money(rev-pay-cost),'Before unlisted costs')+'</div><br>'+table('Expenses & commissions','','Description|Period|Amount',costs.map(x=>tr([esc(x.name),x.date,money(x.amount)],"edit('costs','"+x.id+"')")).join('')+won.map(x=>tr(['Setter · '+esc(x.name),x.closed,money(x.commission)],"edit('deals','"+x.id+"')")).join(''))+'<p class=note>Planning estimate only. Current salaries and fees apply across months. Enter overhead each month. Remaining excludes any unrecorded taxes, owner pay and other costs.</p>'}
const dialog=$('dialog')
function modal(title,content,submit){
dialog.innerHTML='<form><div class=between><h2>'+title+'</h2><button type=button class=link onclick="dialog.close()" aria-label=Close>'+I(14)+'</button></div>'+content+'</form>'
$('form').onsubmit=e=>{e.preventDefault();submit?.(Object.fromEntries(new FormData(e.target)))}
if(!dialog.open)dialog.showModal()}
function explain(){modal('How forecasts work','<p>Booked meetings ÷ calendar days elapsed × days in the month, rounded to the nearest meeting. Includes today. The dashed line shows steady progress toward the combined monthly target.</p><p>On track means the forecast meets the target. Watch means 80–99%. At risk means below 80%. Missing logs count as zero. Early forecasts are sensitive to small samples.</p>')}
function detail(id){
let x=clients.find(c=>c.id===id),left=Math.max(0,x.target-x.n)
modal(esc(x.name),'<div class=pair>'+stat(1,'Booked',x.n+' / '+x.target,left+' still needed')+stat(3,'Forecast',x.forecast,statuses[x.status])+'</div><p>'+num(x.dials)+' dials · '+x.connections+' connections · '+num(x.hours)+' calling hours</p><p>'+(!left?'Target reached.':x.n?'At the current booking rate, allow '+Math.ceil(left*x.hours/x.n)+' more calling hours to hit target.':'Log a booking to estimate remaining hours.')+' '+(days.length-elapsed)+' calendar days remaining.</p><div class=between><button type=button onclick="edit(\'clients\',\''+id+'\')">Edit client</button><button type=button class=primary onclick="edit(\'logs\',null,\''+id+'\')">Log activity</button></div>')}
function edit(k,id,client){
if(k==='logs'&&(!db.team.length||!db.clients.length)){let t=db.team.length?'clients':'team';return modal('Set up activity','<p>Add an SDR and a client before logging calls.</p><button type=button class=primary onclick="edit(\''+t+'\')">'+(t==='team'?'Add SDR':'Add client')+'</button>')}
let o=id?by(k,id):{},day=days.filter(d=>d<=asof).at(-1)||asof
let f=(key,title,type='text',v='',extra='')=>'<label>'+title+'<input name="'+key+'" type="'+type+'" value="'+esc(o[key]??v)+'" '+(type==='number'?'min="0" step="0.01" ':'')+extra+' required></label>'
let count=(key,title,v=0,min=0)=>'<label>'+title+'<input name="'+key+'" type=number min="'+min+'" value="'+(o[key]??v)+'" required></label>'
let pick=(key,title,arr,v)=>'<label>'+title+'<select name="'+key+'" required>'+arr.map(x=>'<option value="'+x.id+'" '+((o[key]??v)===x.id?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label>'
let pair=(a,b)=>'<div class=pair>'+a+b+'</div>',rep=pick('rep','SDR',db.team,by('clients',client||db.clients[0]?.id).rep)
let fields={
team:f('name','SDR name')+f('pay','Monthly salary ($)','number',400),
clients:f('name','Client name')+pair(f('fee','Monthly fee ($)','number',1500),count('target','Monthly target',10,1))+pick('rep','Lead SDR',[{id:'none',name:'Unassigned'},...db.team]),
logs:f('date','Activity date','date',day,'max="'+asof+'"')+pick('client','Client',db.clients,client)+rep+pair(f('hours','Calling hours','number',2,'max="24"'),count('dials','Dials'))+pair(count('connections','Connections'),count('meetings','Meetings booked')),
costs:f('name','Expense name')+pair(f('date','Month','month',month),f('amount','Amount ($)','number')),
deals:f('name','Company')+pair(f('value','Monthly fee ($)','number',1500),pick('stage','Stage',['Prospect','Discovery','Proposal','Won','Lost'].map(name=>({name,id:name}))))+pair(f('date','Next follow-up','date',day),f('closed','Close date if won','date',day))+pair(f('setter','Setter','text','Founder'),f('commission','Commission ($)','number',300))+'<label><input style="width:auto" type=checkbox name=paid '+(o.paid?'checked':'')+'> Commission paid</label>'}
modal((id?'Edit ':k==='logs'?'Log ':'Add ')+({logs:'activity',team:'SDR',clients:'client',costs:'expense',deals:'deal'})[k],fields[k]+'<small id=err class=danger></small><div class=between>'+(id?'<button class=danger type=button id=remove>Delete</button>':'<button type=button onclick="dialog.close()">Cancel</button>')+'<button class=primary>Save '+(id?'changes':k==='logs'?'activity':'entry')+'</button></div>',x=>{
for(let el of $('form').elements)if(el.type==='number')x[el.name]=el.valueAsNumber
if(x.name!==undefined&&!(x.name=x.name.trim()))return $('#err').textContent='Enter a name.'
if(k==='logs'&&(!x.hours||x.connections>x.dials||x.meetings>x.connections))return $('#err').textContent='Check hours and counts. Dials must cover connections and connections must cover bookings.'
x.id=id||uid()
if(id)Object.assign(o,x,{paid:x.paid||false});else db[k].push(x)
if(['costs','logs'].includes(k))month=x.date.slice(0,7)
finish('Saved')})
if(k==='logs')$('select[name=client]').onchange=e=>{let r=by('clients',e.target.value).rep;if(r!=='none')$('select[name=rep]').value=r}
if(id)$('#remove').onclick=async()=>{
if(['clients','team'].includes(k)){try{let m=await cbGet();if(m.campaigns.some(c=>k==='clients'?c.clientId===id:c.sdrId===id))return $('#err').textContent='This record is linked to a campaign. Preserve the historical record or reassign the SDR in Campaign Builder.'}catch(e){return $('#err').textContent='Could not check campaign links. Retry.'}}
if(k==='clients'&&db.logs.some(x=>x.client===id)||k==='team'&&[...db.logs,...db.clients].some(x=>x.rep===id))return $('#err').textContent='This record is still linked to activity or clients. Remove those links first.'
if(confirm('Delete this entry?')){db[k]=db[k].filter(x=>x.id!==id);finish('Deleted')}}
}
function finish(s){const ok=save();dialog.close();render();notify(ok?s:'Not saved. Export a backup to protect your changes.')}
function workspace(){
modal('Workspace','<p>'+(demo?'Demo records are fictional and remain separate from your real workspace.':'Live records are stored on this browser only. No account is required, no records are shared across browsers, and no secure server-side sign-in or roles are available in this static version.')+'</p><button type=button class=primary onclick="swap()">Switch to '+(demo?'local workspace':'demo')+'</button><button type=button onclick="backup()">Export '+(demo?'demo JSON':'complete workspace backup')+'</button>'+(!demo?'<label>Restore CloverOS backup<input type=file accept=".json,application/json" onchange="restore(this)"></label>':'')+'<p class=note>Do not store confidential records on a shared device. Export a backup before clearing browser data.</p>')}
function swap(){demo=!demo;localStorage.setItem('clover-static-mode',demo?'demo':'live');load();dialog.close();go(0)}
async function backup(){
 try{const data=demo?db:{schema:'cloveros.browser-backup',version:1,manual:db,cricket:await CloverLocal.get('cricket',CloverCricket.empty()),hubspot:await CloverLocal.get('hubspot',{deals:[],contacts:[]}),campaigns:await cbGet('campaign-builder')};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.download='CloverOS-'+(demo?'demo-':'')+today+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}catch(e){notify('Could not export backup: '+e.message)}
}
async function restore(input){
 try{
 if(!input.files[0]||input.files[0].size>20*1024*1024)throw Error('Choose a backup smaller than 20 MiB.')
 const d=JSON.parse(await input.files[0].text()),full=d?.schema==='cloveros.browser-backup'&&d.version===1
 const data=validateManual(full?d.manual:d)
 if(full){CloverCricket.validateBackup(d.cricket);validateHubBackup(d.hubspot);if(d.campaigns!==undefined)CB.validate(d.campaigns)}
 if(!confirm('Replace '+(full?'this browser’s manual records, Cricket analytics and HubSpot imports'+(d.campaigns!==undefined?' and campaigns':' (existing campaigns are preserved)'):'manual records only')+' with this backup?'))return
 if(full)await CloverLocal.replaceMany({cricket:d.cricket,hubspot:d.hubspot,...(d.campaigns!==undefined?{'campaign-builder':d.campaigns}:{})})
 db=data;finish('Backup restored')
 }catch(e){alert('Cannot restore backup: '+e.message)}
}
$('main').addEventListener('click',e=>{if(e.target.closest('.mobile'))return;$('aside').className=''})

/* Integrations are served by local JavaScript. */
load();render()
