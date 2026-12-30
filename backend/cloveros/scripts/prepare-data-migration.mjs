// Converts a PRIVATE, complete, validated snapshot from the old CloverOS DB into a
// one-time SQL import for the NEW EMPTY CloverOS database. Never imports credentials.
// Source should be frozen for edits before export and verified by the owner.
import fs from 'node:fs'
const input=JSON.parse(fs.readFileSync(0,'utf8'))
const schema={
 clover_workspace:['owner','data','revision','updated','updated_by'],
 cricket_office:['owner','office'],
 cricket_import:['owner','digest','office','exported','start_day','end_day','imported','totals','rows_count','shifts_count'],
 cricket_day:['owner','day','exported','digest','shifts_available','provisional'],
 cricket_activity:['owner','day','employee','campaign','metrics'],
 cricket_shift:['owner','day','employee','starts','seconds'],
 cricket_dimension:['owner','kind','source_id','metadata','exported','target_id'],
 cricket_catalog:['owner','kind','id','metadata']
}
if(!input||typeof input.sourceOwner!=='string'||!input.sourceOwner||!input.tables||Object.keys(input.tables).some(k=>!Object.hasOwn(schema,k)))throw Error('Provide a complete old workspace snapshot; credentials and unrelated tables are prohibited.')
const sqlValue=v=>{
 if(v===null)return 'NULL'
 if(typeof v==='number'&&Number.isFinite(v))return String(v)
 if(typeof v==='string'&&!v.includes('\0'))return "'"+v.replaceAll("'","''")+"'"
 throw Error('Unsupported database value.')
}
const output=[]
for(const [table,fields] of Object.entries(schema)){
 const rows=input.tables[table]
 if(!Array.isArray(rows))throw Error('Missing table: '+table)
 for(const row of rows){
  if(!row||Object.keys(row).length!==fields.length||fields.some(k=>!Object.hasOwn(row,k))||row.owner!==input.sourceOwner)throw Error('Invalid or mismatched source row: '+table)
  const values=fields.map(k=>sqlValue(k==='owner'?'cloverb2b':row[k]))
  output.push('INSERT INTO '+table+' ('+fields.join(',')+') VALUES ('+values.join(',')+');')
 }
}
const path=process.argv[2]
if(!path?.endsWith('.private.sql'))throw Error('Specify a private SQL output file.')
fs.writeFileSync(path,output.join('\n')+'\n',{mode:0o600,flag:'wx'})
console.log('Generated '+output.length+' INSERT-only rows. Load into an empty database. Reconnect HubSpot separately.')
