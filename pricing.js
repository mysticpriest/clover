/* Clover campaign calculator. Pricing is defined in USD, not a payment flow. */
(() => {
  'use strict';
  const root = document.getElementById('campaign-calculator');
  if (!root) return;
  const find = id => document.getElementById(id);
  const slider = find('campaign-range');
  const custom = find('campaign-custom');
  const standardPanel = find('campaign-standard');
  const enterprisePanel = find('campaign-enterprise');
  const result = find('campaign-result');
  const amount = find('campaign-amount');
  const book = find('campaign-book');
  const copy = find('campaign-copy');
  const copyStatus = find('campaign-copy-status');
  const cells = [...root.querySelectorAll('.campaign-cell')];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const currency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  const whole = new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
  const RATE = 150, MIN = 10, MAX = 30;
  let mode = 'standard', displayed = MIN * RATE, frame = 0, animationToken = 0, adjustTimer = 0, copyToken = 0;
  cells.forEach((cell,index) => {
    cell.style.setProperty('--cell-order',String(index % 5));
    cell.addEventListener('animationend',()=>cell.classList.remove('is-new'));
  });
  function standardVolume(){return Math.min(MAX,Math.max(MIN,Math.round(Number(slider.value)) || MIN));}
  function enterpriseVolume(){
    const n = custom.valueAsNumber;
    return Number.isSafeInteger(n) && n > 0 && custom.validity.valid ? n : null;
  }
  function stopAnimation(){animationToken++;cancelAnimationFrame(frame);}
  function animatePrice(target, animate){
    stopAnimation();
    const from = displayed;
    if (!animate || motion.matches || from === target) {
      displayed = target; amount.textContent = currency.format(target); return;
    }
    const token = animationToken;
    const start = performance.now();
    const duration = 360;
    function tick(now){
      if (token !== animationToken || mode !== 'standard') return;
      const t = Math.min(1,(now-start)/duration);
      const eased = 1 - Math.pow(1-t,3);
      displayed = Math.round(from + (target-from)*eased);
      amount.textContent = currency.format(displayed);
      if(t<1)frame=requestAnimationFrame(tick);
      else {displayed=target;amount.textContent=currency.format(target);}
    }
    frame=requestAnimationFrame(tick);
  }
  function markCells(count,animate){
    cells.forEach((cell,i)=>{
      const filled=i<count, changed=filled!==cell.classList.contains('is-filled');
      cell.classList.toggle('is-filled',filled);
      if(changed){
        cell.classList.remove('is-new');
        if(filled && animate && !motion.matches)cell.classList.add('is-new');
      }
    });
  }
  function setPressed(selector,value,key){
    root.querySelectorAll(selector).forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset[key])===value)));
  }
  function setAvailable(valid){
    book.setAttribute('aria-disabled',String(!valid));
    if(valid){book.href='https://calendly.com/cloverb2b';book.removeAttribute('tabindex');}
    else{book.removeAttribute('href');book.setAttribute('tabindex','-1');}
    copy.disabled=!valid;
  }
  function update(animate=true, announce=true){
    copyToken++;copyStatus.textContent='';
    const n=standardVolume();
    const customN=enterpriseVolume();
    const standard=mode==='standard';
    const volume=standard?n:customN;
    root.style.setProperty('--campaign-fill',((n-MIN)/(MAX-MIN)*100)+'%');
    slider.setAttribute('aria-valuetext',n+' appointments, '+currency.format(n*RATE)+' USD');
    find('campaign-count').textContent=String(n);
    setPressed('[data-volume]',n,'volume');
    setPressed('[data-custom-volume]',customN,'customVolume');
    find('campaign-custom-error').hidden=customN!==null;
    if(customN===null)custom.setAttribute('aria-invalid','true');else custom.removeAttribute('aria-invalid');
    setAvailable(volume!==null);
    result.classList.toggle('is-enterprise',!standard);
    find('campaign-result-label').textContent=standard?'Standard campaign':'Enterprise campaign';
    find('campaign-price-caption').textContent=standard?'Monthly campaign price':'Tailored campaign pricing';
    find('campaign-price-detail').textContent=standard?'$150 per booked appointment · USD':'Custom quote based on scope and volume';
    find('campaign-target').textContent=standard?n+' / '+MAX:customN===null?'—':whole.format(customN)+' requested';
    find('campaign-volume-foot').textContent=volume===null?'Enter your appointment target':whole.format(volume)+' booked appointments';
    find('campaign-volume-limit').textContent=standard?'30 max.':'Custom volume';
    find('campaign-scope').textContent=volume===null?'Not selected':whole.format(volume)+' appointments';
    find('campaign-rate').textContent=standard?'Fixed rate':'Individually quoted';
    book.firstChild.textContent=standard?'Discuss this campaign ':'Request an enterprise quote ';
    if(standard){
      animatePrice(n*RATE,animate);
      markCells(n,animate);
    }else{
      stopAnimation();
      amount.textContent='Custom quote';
      // The 30-cell motif depicts a full 30-appointment block for enterprise;
      // the numeric target above always shows the actual custom volume.
      markCells(customN===null?0:Math.min(30,customN),animate);
    }
    const exact=standard?currency.format(n*RATE)+' USD for '+n+' booked appointments.':customN===null?'Enter a valid custom appointment target.':'Custom quote for '+whole.format(customN)+' booked appointments.';
    if(announce)find('campaign-price-accessible').textContent=exact;
    result.classList.add('is-adjusting');
    clearTimeout(adjustTimer);adjustTimer=setTimeout(()=>result.classList.remove('is-adjusting'),260);
  }
  function setMode(value){
    if(value!== 'standard' && value!=='enterprise')return;
    const changed=mode!==value;
    mode=value;
    standardPanel.hidden=mode!=='standard';
    enterprisePanel.hidden=mode!=='enterprise';
    root.querySelectorAll('input[name="campaign-mode"]').forEach(input=>input.checked=input.value===mode);
    if(changed){
      const panel=mode==='standard'?standardPanel:enterprisePanel;
      panel.classList.remove('campaign-panel-enter');
      if(!motion.matches){void panel.offsetWidth;panel.classList.add('campaign-panel-enter');}
    }
    update(false);
  }
  root.querySelectorAll('input[name="campaign-mode"]').forEach(input=>input.addEventListener('change',()=>{if(input.checked)setMode(input.value);}));
  slider.addEventListener('input',()=>update(true,false));
  slider.addEventListener('change',()=>update(true,true));
  root.querySelectorAll('[data-volume]').forEach(button=>button.addEventListener('click',()=>{slider.value=button.dataset.volume;update();}));
  root.querySelectorAll('[data-custom-volume]').forEach(button=>button.addEventListener('click',()=>{custom.value=button.dataset.customVolume;update();}));
  custom.addEventListener('input',()=>update(false,false));
  custom.addEventListener('change',()=>update(false,true));
  function shiftCustom(delta){
    const value=enterpriseVolume() || 1;
    custom.value=String(Math.max(1,Math.min(Number.MAX_SAFE_INTEGER,value+delta)));
    update();
  }
  find('campaign-minus').addEventListener('click',()=>shiftCustom(-5));
  find('campaign-plus').addEventListener('click',()=>shiftCustom(5));
  book.addEventListener('click',event=>{if(book.getAttribute('aria-disabled')==='true')event.preventDefault();});
  copy.addEventListener('click',async()=>{
    const volume=mode==='standard'?standardVolume():enterpriseVolume();
    if(volume===null)return;
    const standard=mode==='standard';
    const summary='Clover B2B — '+(standard?'Standard':'Enterprise')+' campaign\nBooked appointment target: '+whole.format(volume)+'\n'+(standard?'Monthly campaign price: '+currency.format(volume*RATE)+' USD ($150 per booked appointment)':'Pricing: Custom quote requested');
    const token=++copyToken;
    try{
      if(!navigator.clipboard || !navigator.clipboard.writeText)throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(summary);
      if(token===copyToken)copyStatus.textContent='Campaign summary copied. You can share it when booking.';
    }catch{
      if(token===copyToken)copyStatus.textContent='Could not copy automatically. Your selected campaign is shown above.';
    }
  });
  const motionChanged=()=>{if(motion.matches)update(false);};
  if(motion.addEventListener)motion.addEventListener('change',motionChanged);
  else if(motion.addListener)motion.addListener(motionChanged);
  setMode(root.querySelector('input[name="campaign-mode"]:checked').value);
})();
