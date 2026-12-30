/* No HubSpot tokens are requested by the static version. Import authorized CSV or JSON exports. */
function hsParseCSV(text){
 const first=text.split(/\r?\n/,1)[0],separator=first.includes('\t')?'\t':first.includes(';')&&!first.includes(',')?';':','
 const rows=[];let field='',row=[],quoted=false
 const push=()=>{row.push(field);field=''}
 for(let i=0;i<text.length;i++){
  const c=text[i]
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else quoted=false}else field+=c;continue}
  if(c==='"'&&!field){quoted=true;continue}
  if(c===separator){push();continue}
  if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;push();if(row.some(x=>x.trim()))rows.push(row);row=[];continue}
  field+=c
 }
 if(quoted)throw Error('Unclosed quoted CSV field.')
 push();if(row.some(x=>x.trim()))rows.push(row)
 if(rows.length<1)throw Error('No CSV data.')
 const headers=rows.shift().map(x=>x.replace(/^\uFEFF/,'').trim())
 if(new Set(headers).size!==headers.length||headers.some(x=>!x))throw Error('CSV headers must be unique and nonempty.')
 if(rows.some(r=>r.length!==headers.length))throw Error('CSV rows do not match the header. Export fresh data from HubSpot.')
 return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])))
}
function hsNormalize(kind,source){
 const raw=Array.isArray(source)?source:source?.results??source?.[kind]
 if(!Array.isArray(raw)||raw.length>20000)throw Error('Choose up to 20,000 '+kind+' records from a HubSpot CSV or JSON export.')
 const n=s=>String(s??'').replace(/[^a-z0-9]/gi,'').toLowerCase(),clean=v=>typeof v==='string'||typeof v==='number'?String(v).slice(0,1000):''
 let result=[],ids=new Set()
 for(const [i,v] of raw.entries()){
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid HubSpot record.')
  const map=new Map(Object.entries({...v,...(v.properties||{})}).map(([k,val])=>[n(k),val]))
  const field=(...fields)=>{for(const k of fields){const val=clean(map.get(n(k)));if(val)return val}return ''}
  const id=field('id','record id','contact id','deal id')||String(i+1),name=kind==='contacts'?(field('name','full name')||[field('firstname','first name'),field('lastname','last name')].filter(Boolean).join(' ')||field('email')):field('name','dealname','deal name')
  if(!name)throw Error('Missing '+(kind==='contacts'?'contact':'deal')+' name on row '+(i+1)+'. Check that you chose the correct HubSpot export type.')
  if(ids.has(id))throw Error('Duplicate HubSpot record ID: '+id);ids.add(id)
  result.push(kind==='contacts'?{id,name,company:field('company','company name','associated company'),title:field('jobtitle','job title','title'),email:field('email'),phone:field('phone','phone number'),mobile:field('mobilephone','mobile phone number','mobile')}:{id,name,pipeline:field('pipeline'),stage:field('dealstage','deal stage','stage'),amount:field('amount','deal amount'),currency:field('currency','deal_currency_code','currency code'),close:field('closedate','close date','close')})
 }
 return result
}
function validateHubBackup(data){
 if(!data||typeof data!=='object'||!Array.isArray(data.contacts)||!Array.isArray(data.deals))throw Error('Invalid HubSpot backup.')
 for(const kind of ['contacts','deals']){const seen=new Set();if(data[kind].length>20000)throw Error('Too many HubSpot records.');for(const row of data[kind]){const keys=kind==='contacts'?['id','name','company','title','email','phone','mobile']:['id','name','pipeline','stage','amount','currency','close'];if(!row||Object.keys(row).length!==keys.length||keys.some(k=>typeof row[k]!=='string'||row[k].length>1000)||!row.id||!row.name||seen.has(row.id))throw Error('Invalid or duplicate HubSpot backup record.');seen.add(row.id)}}
}
let hsPageSeq=0
async function hubPage(){
 const ticket=++hsPageSeq;$('aside').className=''
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.textContent.trim()==='HubSpot'))
 $('main').innerHTML='<div class="mobile between"><button onclick="document.querySelector(\'aside\').className=\'open\'">'+I(13)+'</button>CloverOS</div><header class=between><div><h1>HubSpot</h1><p>Imported contacts and deals · Stored in this browser</p></div><button onclick="go(4)">Local pipeline</button></header><div class=stack id=hub></div>'
 const box=$('#hub'),current=()=>box.isConnected&&ticket===hsPageSeq
 let model;try{model=await CloverLocal.get('hubspot',{contacts:[],deals:[]})}catch(e){box.innerHTML='<div class=card role=alert>'+esc(e.message)+'</div>';return}
 let tab='deals',query='',page=0
 function draw(message='',error=false){
  if(!current())return
  const rows=model[tab].filter(v=>Object.values(v).some(x=>String(x).toLowerCase().includes(query.toLowerCase())))
  const cols=tab==='contacts'?['name','company','title','email','phone','mobile']:['name','pipeline','stage','amount','currency','close']
  box.innerHTML='<section class="card stack"><h2>Import from HubSpot</h2><p class=note>Export your contacts or deals from HubSpot as CSV, or use an exported JSON file. This static version does not connect to HubSpot or store API keys.</p><div class=pair><label>Import contacts<input id=hsContacts type=file accept=".csv,.json,text/csv,application/json"></label><label>Import deals<input id=hsDeals type=file accept=".csv,.json,text/csv,application/json"></label></div></section>'+(message?'<div class="card '+(error?'danger':'')+'" role=status>'+esc(message)+'</div>':'')+'<div class="card between" style="flex-wrap:wrap"><div class=row><button id=hsTabDeals class="'+(tab==='deals'?'active':'')+'">Deals · '+model.deals.length+'</button><button id=hsTabContacts class="'+(tab==='contacts'?'active':'')+'">Contacts · '+model.contacts.length+'</button></div><button id=hsClear class=danger>Clear '+tab+'</button></div><form id=hsSearch class="card row" style="flex-wrap:wrap"><input type=search aria-label="Search HubSpot records" placeholder="Search '+tab+'" value="'+esc(query)+'"><button class=primary>Search</button></form>'+table('HubSpot '+tab,'<span class=muted>'+rows.length+' matches</span>',tab==='contacts'?'Name|Company|Title|Email|Phone|Mobile':'Deal|Pipeline|Stage|Amount|Currency|Close date',rows.slice(page*100,page*100+100).map(v=>'<tr>'+cols.map(k=>'<td>'+esc(v[k]||'—')+'</td>').join('')+'<td></td></tr>').join(''))+'<div class=between><button id=hsPrev '+(page?'':'disabled')+'>Previous</button><small>Page '+(page+1)+' of '+Math.max(1,Math.ceil(rows.length/100))+'</small><button id=hsNext '+((page+1)*100<rows.length?'':'disabled')+'>Next</button></div>'
  const receive=async(kind,input)=>{
   try{const file=input.files[0];if(!file)return;if(file.size>20*1024*1024)throw Error('File too large. Split the export.')
    const text=await file.text(),source=file.name.toLowerCase().endsWith('.json')?JSON.parse(text):hsParseCSV(text),rows=hsNormalize(kind,source)
    if(!confirm('Replace '+kind+' in this browser with '+rows.length+' imported records?'))return
    await CloverLocal.update('hubspot',{contacts:[],deals:[]},d=>{d[kind]=rows})
    model=await CloverLocal.get('hubspot',{contacts:[],deals:[]});tab=kind;query='';page=0;draw(rows.length+' '+kind+' imported.')
   }catch(e){draw(e.message,true)}
  }
  $('#hsContacts').onchange=e=>receive('contacts',e.target);$('#hsDeals').onchange=e=>receive('deals',e.target)
  $('#hsTabDeals').onclick=()=>{tab='deals';query='';page=0;draw()};$('#hsTabContacts').onclick=()=>{tab='contacts';query='';page=0;draw()}
  $('#hsSearch').onsubmit=e=>{e.preventDefault();query=e.target.querySelector('input').value.trim();page=0;draw()}
  $('#hsNext').onclick=()=>{page++;draw()};$('#hsPrev').onclick=()=>{page--;draw()}
  $('#hsClear').onclick=async()=>{if(confirm('Clear imported '+tab+' in this browser?')){await CloverLocal.update('hubspot',{contacts:[],deals:[]},d=>{d[tab]=[]});model=await CloverLocal.get('hubspot',{contacts:[],deals:[]});page=0;query='';draw('Import cleared.')}}
 }
 draw()
}
