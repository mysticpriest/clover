import fs from 'node:fs'
const read=p=>fs.readFileSync(p,'utf8')
const ui=read('ui/index.html').replace('/* CRICKET_UI */',()=>read('ui/cricket.js')).replace('/* HUBSPOT_SYNC_UI */',()=>read('ui/hubspot-sync.js'))
let out=['worker/auth.js','worker/index.js','worker/hubspot-sync.js','worker/workspace.js','worker/cricket.js'].map(read).join('\n')
for(const [name,data] of Object.entries({html:ui,logo:read('ui/clover.svg'),loginHtml:read('ui/login.html'),changeHtml:read('ui/change.html'),loginCss:read('ui/login.css'),loginScript:read('ui/login.js'),inspectScript:read('ui/inspect.js')}))out+='\nconst '+name+'='+JSON.stringify(data)+';\n'
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/worker.mjs',out)

