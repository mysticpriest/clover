'use strict'
const form=document.getElementById('auth-form'),error=document.getElementById('error')
function show(message){error.hidden=!message;error.textContent=message||''}
async function send(action,body){
 const r=await fetch('/cloveros/api/auth/'+action,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Clover':'1'},body:JSON.stringify(body)})
 const d=await r.json()
 if(!r.ok)throw Error(d.error||'Unable to sign in.')
 if(!['/cloveros','/cloveros/change-password','/login/'].includes(d.redirect))throw Error('Unexpected response.')
 location.assign(d.redirect)
}
form.addEventListener('submit',async e=>{
 e.preventDefault();show('')
 const b=Object.fromEntries(new FormData(form))
 if(form.dataset.action==='change-password'&&b.newPassword!==b.confirm){show('New passwords must match.');return}
 delete b.confirm
 const submit=form.querySelector('button[type=submit]')
 submit.disabled=true;const label=submit.textContent;submit.textContent='Please wait…'
 try{await send(form.dataset.action,b)}catch(e){show(e.message);submit.disabled=false;submit.textContent=label}
})
document.querySelector('.toggle-password')?.addEventListener('click',e=>{
 const p=document.getElementById('password'),visible=p.type==='password'
 p.type=visible?'text':'password';e.currentTarget.textContent=visible?'Hide':'Show';e.currentTarget.setAttribute('aria-label',visible?'Hide password':'Show password')
})
document.getElementById('logout')?.addEventListener('click',async()=>{try{await send('logout',{})}catch(e){show(e.message)}})
