'use strict'
// Cosmetic deterrent only. Browsers control their developer tools; authorization lives on the server.
document.addEventListener('contextmenu',e=>e.preventDefault(),true)
document.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase()
 if(k==='f12'||((e.ctrlKey||e.metaKey)&&(e.shiftKey||e.altKey)&&['i','j','c'].includes(k))||((e.ctrlKey||e.metaKey)&&k==='u')){
  e.preventDefault();e.stopPropagation()
 }
},true)
