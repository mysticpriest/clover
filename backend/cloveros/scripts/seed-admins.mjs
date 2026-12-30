// Accept a private stdin JSON array: [{email,name,role,password}, ...]. Do not log passwords.
// One owner and two administrators; all initial credentials must rotate before data access.
import {scryptSync,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
const accounts=JSON.parse(readFileSync(0,'utf8'))
if(!Array.isArray(accounts)||accounts.length!==3||accounts.filter(x=>x.role==='owner').length!==1||accounts.filter(x=>x.role==='admin').length!==2)throw Error('Provide one owner and two admin accounts.')
const quote=v=>"'"+String(v).replaceAll("'","''")+"'"
const output=[],seen=new Set()
for(const {email:raw,name,role,password} of accounts){
 const email=String(raw).toLowerCase().trim()
 if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@clover\.com$/.test(email)||seen.has(email)||typeof name!=='string'||!name.trim()||name.length>100||typeof password!=='string'||password.length<12||password.length>256)throw Error('Invalid admin configuration.')
 seen.add(email)
 const salt=randomBytes(16),key=scryptSync(password,salt,32,{N:16384,r:8,p:5,maxmem:32*1024*1024})
 const hash='scrypt-v1$'+salt.toString('base64url')+'$'+key.toString('base64url')
 output.push('INSERT INTO clover_users(email,name,role,password_hash,must_rotate) VALUES('+[email,name,role,hash].map(quote).join(',')+',1) ON CONFLICT(email) DO NOTHING;')
}
const path=process.argv[2]
if(!path?.endsWith('.private.sql'))throw Error('Specify an ignored .private.sql output file.')
writeFileSync(path,output.join('\n')+'\n',{mode:0o600,flag:'wx'})
console.log('Private admin seed prepared; no plaintext passwords stored.')
