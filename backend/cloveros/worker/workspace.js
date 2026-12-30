const workspacePost=sameOriginPost
const wsBlank=()=>({clients:[],team:[],logs:[],deals:[],costs:[]})
function wsValidate(data){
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
async function workspaceApi(req,env,path){
 const person=await workspaceMember(req,env)
 if(!person)return fail('Sign in with an authorized CloverOS account.',403)
 if(!workspacePost(req))return fail('Open CloverOS directly.',403)
 if(!env.DB)return fail('Shared workspace is unavailable.',503)
 if(path==='state'){
  const record=await env.DB.prepare('SELECT data,revision,updated,updated_by FROM clover_workspace WHERE owner=?').bind(person.owner).first()
  return json({data:record?JSON.parse(record.data):wsBlank(),revision:record?.revision??0,updated:record?.updated??null,updatedBy:record?.updated_by??null,person:{role:person.role,name:person.name}})
 }
 if(path!=='save')return fail('Unknown action.',404)
 try{
  const raw=await req.text();if(raw.length>4000000)return fail('The workspace is too large to save.',413)
  const b=JSON.parse(raw)
  if(!Number.isSafeInteger(b.revision)||b.revision<0)return fail('Invalid workspace revision.')
  if(b.migration===true&&(person.role!=='owner'||b.revision!==0))return fail('Only the owner can migrate an empty workspace.',403)
  const data=wsValidate(b.data),encoded=JSON.stringify(data),now=new Date().toISOString()
  const statement=b.revision===0
   ?env.DB.prepare('INSERT INTO clover_workspace(owner,data,revision,updated,updated_by) VALUES (?,?,1,?,?) ON CONFLICT(owner) DO NOTHING RETURNING revision').bind(person.owner,encoded,now,person.name)
   :env.DB.prepare('UPDATE clover_workspace SET data=?,revision=revision+1,updated=?,updated_by=? WHERE owner=? AND revision=? RETURNING revision').bind(encoded,now,person.name,person.owner,b.revision)
  const result=await statement.first()
  if(!result)return fail('Someone else changed the workspace. Refresh and try again; no changes were overwritten.',409)
  return json({data,revision:result.revision,updated:now,updatedBy:person.name})
 }catch(e){return fail(e.message&&e instanceof SyntaxError?'Invalid JSON backup.':e.message?.startsWith('Invalid')||e.message?.startsWith('Unexpected')||e.message?.startsWith('Choose')||e.message?.includes('references')?e.message:'Could not save workspace. No change was confirmed.',400)}
}
