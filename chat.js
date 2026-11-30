(() => {
'use strict';
const root=document.getElementById('clover-chat');if(!root)return;
const get=id=>document.getElementById(id);
const launch=get('clover-chat-launch'),panel=get('clover-chat-panel'),messages=get('cc-messages'),form=get('cc-form'),input=get('cc-input'),send=get('cc-send'),mode=get('cc-mode'),disclaimer=get('cc-disclaimer');
const suggestions=[...root.querySelectorAll('[data-cc-question]')];
const endpoint=(()=>{try{const u=new URL(window.CLOVER_CHAT_CONFIG?.endpoint||'');return u.protocol==='https:'?u.href:'';}catch{return '';}})();
const links={pricing:{label:'View pricing',href:'#pricing'},fit:{label:'Check your fit',href:'#fit'},book:{label:'Book a strategy call',href:'https://calendly.com/cloverb2b'},how:{label:'How it works',href:'#how'}};
let history=[],busy=false,controller=null,generation=0;
function append(role,text,actions=[]){
 const el=document.createElement('div');el.className='cc-message '+(role==='user'?'cc-user':role==='note'?'cc-note':'cc-assistant');el.textContent=text;
 if(actions.length){const row=document.createElement('div');row.className='cc-links';actions.forEach(key=>{const item=links[key];if(!item)return;const a=document.createElement('a');a.href=item.href;a.textContent=item.label;if(key==='book'){a.target='_blank';a.rel='noopener noreferrer';}else a.addEventListener('click',()=>toggle(false));row.append(a);});el.append(row);}
 messages.append(el);messages.scrollTop=messages.scrollHeight;return el;
}
function welcome(){append('assistant','Hi! I’m the Clover assistant. Ask me about our appointment-setting campaigns, pricing, or whether we might be a good fit.');}
function toggle(open){panel.hidden=!open;launch.setAttribute('aria-expanded',String(open));if(open){messages.scrollTop=messages.scrollHeight;input.focus({preventScroll:true});}else launch.focus({preventScroll:true});}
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
 if(/book|contact|call me|talk|human|schedule/.test(q))return ['You can book a free strategy call with our team through Calendly, or complete the qualification questionnaire first.',['book','fit']];
 if(/linkedin/.test(q))return ['Our website describes fully managed cold calling campaigns. Ask the team about any additional outreach channels or requirements.',['book']];
 if(/how|work|service|cold call|outreach|script|report|calendar|team|appointment/.test(q))return ['We define your ideal client, build prospect lists and calling scripts, run cold calling campaigns, qualify interested prospects and book meetings in your calendar. We also provide weekly reporting and optimization.',['how','fit']];
 return ['I’m currently a website guide, so I can help with Clover’s services, pricing, qualification and booking. For anything more specific, our team can help on a strategy call.',['book','fit']];
}
async function ask(text){
 text=text.trim().slice(0,800);if(!text||busy)return;
 input.value='';input.style.height='';append('user',text);
 if(!endpoint){const [answer,actions]=guide(text);append('assistant',answer,actions);return;}
 const token=++generation;setBusy(true);history.push({role:'user',content:text});
 const pending=append('note','Preparing a reply…');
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
launch.addEventListener('click',()=>toggle(panel.hidden));get('cc-close').addEventListener('click',()=>toggle(false));
root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){event.stopPropagation();toggle(false);}});
get('cc-reset').addEventListener('click',()=>{generation++;controller?.abort();controller=null;history=[];messages.replaceChildren();setBusy(false);welcome();input.value='';input.style.height='';input.focus();});
form.addEventListener('submit',event=>{event.preventDefault();ask(input.value);});
input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();ask(input.value);}});
input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,84)+'px';});
suggestions.forEach(b=>b.addEventListener('click',()=>ask(b.dataset.ccQuestion)));
if(endpoint){mode.textContent='AI-powered assistant';disclaimer.textContent='AI can make mistakes. Messages are sent to our AI service. Do not share sensitive information.';}
welcome();
})();
