(() => {
'use strict';
const root=document.getElementById('clover-chat');if(!root)return;
const get=id=>document.getElementById(id);
const launch=get('clover-chat-launch'),panel=get('clover-chat-panel'),messages=get('cc-messages'),form=get('cc-form'),input=get('cc-input'),send=get('cc-send'),mode=get('cc-mode'),disclaimer=get('cc-disclaimer');
const suggestions=[...root.querySelectorAll('[data-cc-question]')];
const endpoint=(()=>{try{const u=new URL(window.CLOVER_CHAT_CONFIG?.endpoint||'');return u.protocol==='https:'?u.href:'';}catch{return '';}})();
const links={pricing:{label:'View pricing',href:'#pricing'},fit:{label:'Check your fit',href:'#fit'},book:{label:'Book a strategy call',href:'https://calendly.com/cloverb2b'},how:{label:'How it works',href:'#how'},email:{label:'Email Clover (both contacts)',href:'mailto:shturevski@gmail.com,lucky@cloverb2b.online'}};
let history=[],busy=false,controller=null,generation=0;
const avatarSrc='./assets/images/steven-avatar.webp';
const teaser=get('cc-teaser');
const clock=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'});
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
function makeAvatar(){const img=document.createElement('img');img.className='cc-avatar';img.src=avatarSrc;img.width=30;img.height=30;img.alt='';img.decoding='async';return img;}
function makeRow(role){
 const row=document.createElement('div');row.className='cc-row cc-row-'+role;
 if(role==='assistant')row.append(makeAvatar());
 return row;
}
function append(role,text,actions=[]){
 const row=makeRow(role);
 const el=document.createElement('div');el.className='cc-message '+(role==='user'?'cc-user':role==='note'?'cc-note':'cc-assistant');
 const content=document.createElement('div');content.className='cc-message-text';content.textContent=text;el.append(content);
 if(actions.length){const actionRow=document.createElement('div');actionRow.className='cc-links';actions.forEach(key=>{const item=links[key];if(!item)return;const link=document.createElement('a');link.href=item.href;link.textContent=item.label;if(key==='book'){link.target='_blank';link.rel='noopener noreferrer';}else if(key!=='email')link.addEventListener('click',()=>toggle(false));actionRow.append(link);});el.append(actionRow);}
 if(role==='note')row.append(el);
 else {
  const wrap=document.createElement('div');wrap.className='cc-message-wrap';
  const meta=document.createElement('div');meta.className='cc-message-meta';
  const name=document.createElement('strong');name.textContent=role==='user'?'You':'Steven Bot';
  const time=document.createElement('time');const now=new Date();time.dateTime=now.toISOString();time.textContent=clock.format(now);
  meta.append(name,time);wrap.append(el,meta);row.append(wrap);
 }
 messages.append(row);messages.scrollTop=messages.scrollHeight;return row;
}
function typing(){
 const row=makeRow('assistant'),wrap=document.createElement('div'),bubble=document.createElement('div'),label=document.createElement('span');
 wrap.className='cc-message-wrap';bubble.className='cc-message cc-assistant cc-typing';bubble.setAttribute('aria-hidden','true');
 for(let i=0;i<3;i++)bubble.append(document.createElement('span'));
 label.className='cc-typing-label';label.textContent='Steven Bot is preparing a reply…';
 wrap.append(bubble,label);row.append(wrap);messages.append(row);messages.scrollTop=messages.scrollHeight;return row;
}
function welcome(){append('assistant','Hey! I’m Steven Bot, Clover’s automated assistant. How can I help you grow your agency?',[]);}
function toggle(open){panel.hidden=!open;launch.setAttribute('aria-expanded',String(open));launch.setAttribute('aria-label',open?'Close Steven Bot chat':'Open Steven Bot chat');teaser.hidden=open||teaser.dataset.seen==='true';teaser.setAttribute('aria-expanded',String(open));if(open){teaser.dataset.seen='true';messages.scrollTop=messages.scrollHeight;input.focus({preventScroll:true});}else launch.focus({preventScroll:true});}
function setBusy(value){busy=value;send.disabled=value;suggestions.forEach(b=>b.disabled=value);}
function guide(text){
 const q=text.toLowerCase();
 if(/price|pricing|cost|budget|\$|\bpay\b|\bhow much\b|\b\d+\s*(appointments|meetings)\b/.test(q)){
   const n=Number(q.match(/\b(\d+)\s*(?:appointments?|meetings?)\b/)?.[1]||0);
   if(n>=10&&n<=30)return [n+' appointments would cost '+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n*150)+' USD at our standard rate of $150 per booked appointment.',['pricing','book']];
   return ['Standard campaigns cost $150 per booked appointment: 10 appointments for $1,500 up to 30 for $4,500 USD. Custom volumes are quoted individually.',['pricing','book']];
 }
 if(/enterprise|custom|scale|more than 30/.test(q))return ['We offer individually quoted enterprise campaigns. Use the pricing calculator to choose a custom appointment volume, then discuss it with our team.',['pricing','book']];
 if(/guarantee|refund|no.show|cancel|contract|replacement/.test(q))return ['Specific guarantees, cancellation terms and meeting replacement policies need to be confirmed with the Clover team before launch.',['book']];
 if(/qualif|decision.maker|lead quality/.test(q))return ['We agree on qualification criteria before launching, including target businesses, decision-makers and relevant interest in your agency’s services.',['how','book']];
 if(/fit|marketing|seo|ppc|agency|agencies|industry|niche/.test(q))return ['Clover works exclusively with marketing agencies, including SEO, paid media, creative and social media agencies. Our qualification questionnaire helps us understand your needs.',['fit','book']];
 if(/how long|when|launch|start|onboard/.test(q))return ['Launch timing depends on onboarding, target-list preparation and script approval. We’ll discuss a realistic timeline during a strategy call.',['book']];
 if(/\b(email|e-mail|contact|support|book|schedule|human)\b|call me|talk/.test(q))return ['You can email our team at shturevski@gmail.com and lucky@cloverb2b.online, or book a free strategy call through Calendly.',['email','book','fit']];
 if(/linkedin/.test(q))return ['Our website describes fully managed cold calling campaigns. Ask the team about any additional outreach channels or requirements.',['book']];
 if(/how|work|service|cold call|outreach|script|report|calendar|team|appointment/.test(q))return ['We define your ideal client, build prospect lists and calling scripts, run cold calling campaigns, qualify interested prospects and book meetings in your calendar. We also provide weekly reporting and optimization.',['how','fit']];
 return ['I’m Steven Bot, an automated website guide. I can help with Clover’s services, pricing, qualification and booking. For anything more specific, email our team or book a strategy call.',['email','book','fit']];
}
async function ask(text){
 text=text.trim().slice(0,800);if(!text||busy)return;
 input.value='';input.style.height='';append('user',text);
 if(!endpoint){
  const token=++generation;setBusy(true);const pending=typing();
  const [answer,actions]=guide(text);
  window.setTimeout(()=>{if(token!==generation)return;pending.remove();append('assistant',answer,actions);setBusy(false);},reducedMotion.matches?0:Math.min(950,450+answer.length*2));
  return;
 }
 const token=++generation;setBusy(true);history.push({role:'user',content:text});
 const pending=typing();
 controller=new AbortController();const localController=controller;const timer=setTimeout(()=>localController.abort(),20000);
 try{
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history.slice(-7)}),signal:localController.signal,credentials:'omit',cache:'no-store'});
  if(!response.ok)throw Error('Unavailable');const data=await response.json();
  if(typeof data.reply!=='string'||!data.reply.trim())throw Error('Empty response');
  if(token!==generation)return;
  const answer=data.reply.trim().slice(0,2400);history.push({role:'assistant',content:answer});history=history.slice(-8);
  pending.remove();append('assistant',answer,['pricing','book']);
 }catch{
  if(token!==generation)return;
  pending.remove();append('note','AI is temporarily unavailable. Here is an answer from our website guide.');
  const [answer,actions]=guide(text);append('assistant',answer,actions);history.push({role:'assistant',content:answer});history=history.slice(-8);
 }finally{clearTimeout(timer);if(token===generation){controller=null;setBusy(false);}}
}
teaser.addEventListener('click',()=>toggle(true));launch.addEventListener('click',()=>toggle(panel.hidden));get('cc-close').addEventListener('click',()=>toggle(false));
root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){event.stopPropagation();toggle(false);}});
get('cc-reset').addEventListener('click',()=>{generation++;controller?.abort();controller=null;history=[];messages.replaceChildren();setBusy(false);welcome();input.value='';input.style.height='';input.focus();});
form.addEventListener('submit',event=>{event.preventDefault();ask(input.value);});
input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();ask(input.value);}});
input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,84)+'px';});
suggestions.forEach(b=>b.addEventListener('click',()=>ask(b.dataset.ccQuestion)));
if(endpoint){mode.textContent='Steven Bot · AI-powered assistant';disclaimer.textContent='AI assistant, not Steven personally. Messages go to our AI service and may contain errors. Do not share sensitive information.';}
welcome();
})();
