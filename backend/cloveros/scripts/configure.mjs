import fs from 'node:fs'
const id=process.env.CLOVEROS_DATABASE_ID
if(!id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('Set CLOVEROS_DATABASE_ID to the ID of a NEW company-owned D1 database. Never use Cricket’s database.')
const config=JSON.parse(fs.readFileSync('wrangler.example.jsonc','utf8'))
config.d1_databases[0].database_id=id
fs.writeFileSync('wrangler.jsonc',JSON.stringify(config,null,2)+'\n',{mode:0o600})
console.log('Configured the company-owned database and same-domain routes.')
