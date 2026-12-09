(() => {
  'use strict';
  const root = document.querySelector('[data-family-city]');
  if (!root) return;
  const HOST = 'https://slots.ministrynewyear.ru';
  const city = root.dataset.familyCity;
  const days = root.querySelector('.family-days'), grid = root.querySelector('.family-grid');
  const status = root.querySelector('.family-status'), retry = root.querySelector('.family-retry');
  const dialog = root.querySelector('dialog'), form = dialog.querySelector('form');
  const error = form.querySelector('[role=alert]'), cost = form.querySelector('.family-total');
  const detail = form.querySelector('.family-detail'), submit = form.querySelector('[type=submit]');
  const fields = form.elements;
  const adultSwitch = el('button', '', 'family-retry');
  adultSwitch.type = 'button'; adultSwitch.hidden = true;
  root.querySelector('.family-links').prepend(adultSwitch);
  let adultView = false;
  adultSwitch.onclick = () => { adultView = !adultView; day = ''; render(); root.scrollIntoView({block:'start'}); };
  let slots = [], day = '', selected = null, loading = false, sending = false, attempt = '';
  const rub = n => n.toLocaleString('ru-RU') + ' ₽';
  function goal(name) {
    if (window.YM_ID && window.ym) window.ym(window.YM_ID,'reachGoal',name,{city});
  }
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function btn(label) {
    const b = el('button',undefined,'zs-btn');
    b.type = 'button'; b.append(el('span',label,'zs-t')); return b;
  }
  function price(label, value, old) {
    const line = el('p'); line.append(label + ' ');
    if (old > value) line.append(el('del',rub(old)));
    line.append(el('strong',rub(value))); return line;
  }
  function discounted(x) {
    return x.bezSkidki && (x.kidsLeft > 0 && x.bezSkidki.kid > x.kidPrice || x.adultsLeft > 0 && x.bezSkidki.adult > x.adultPrice);
  }
  function render() {
    const adultSlots = slots.filter(x => !x.kidsLeft && x.adultsLeft);
    if (!adultSlots.length) adultView = false;
    const visible = adultView ? adultSlots : slots.filter(x => x.kidsLeft > 0);
    adultSwitch.hidden = !adultSlots.length;
    adultSwitch.textContent = adultView ? 'Вернуться к семейным сеансам' : 'Сеансы только со взрослыми местами';
    adultSwitch.setAttribute('aria-pressed',String(adultView));
    const dates = new Map(visible.map(x => [x.date,x.dateText]));
    if (!dates.has(day)) day = (visible.find(x => x.adultsLeft > 0) || visible[0])?.date || '';
    if (!visible.length && adultSlots.length) status.textContent = 'Детских мест пока нет. Можно проверить взрослые билеты или позвонить нам.';
    if (visible.length && status.textContent.startsWith('Детских мест')) status.textContent = '';
    days.replaceChildren(); grid.replaceChildren();
    for (const [date,label] of dates) {
      const b = el('button',label.split(',')[0]); b.type = 'button';
      const sale = visible.some(x => x.date === date && discounted(x));
      if (sale) b.append(el('span','Акция','family-day-sale'));
      b.setAttribute('aria-pressed',String(day === date)); b.setAttribute('aria-label',label + (sale ? ', есть акционные сеансы' : ''));
      b.addEventListener('click',() => { day=date; render(); days.querySelector('[aria-pressed=true]')?.focus({preventScroll:true}); });
      days.append(b);
    }
    for (const x of visible.filter(s => s.date === day)) {
      const card = el('article',undefined,'family-slot');
      card.append(el('p',x.dateText),el('h3',x.time));
      if (discounted(x)) card.append(el('p','Акционная цена','family-discount'));
      if (x.kidsLeft) card.append(price('Детский',x.kidPrice,x.bezSkidki?.kid));
      if (x.adultsLeft) card.append(price(x.kidsLeft ? 'Сопровождающий' : 'Взрослый',x.adultPrice,x.bezSkidki?.adult));
      card.append(el('p','Свободно детских мест: ' + x.kidsLeft + ' · взрослых: ' + x.adultsLeft,'family-left'));
      if (!x.kidsLeft && !x.adultOnlyOpen) card.append(el('p','Только докупка к ранее купленным детским билетам.'));
      const buy = btn(!x.kidsLeft && !x.adultOnlyOpen ? 'Докупить взрослый билет' : 'Купить билеты');
      buy.addEventListener('click',() => open(x)); card.append(buy); grid.append(card);
    }
  }
  function quantities(select,max,value) {
    select.replaceChildren();
    for (let n=0;n<=Math.min(15,max);n++) select.add(new Option(String(n),String(n)));
    select.value=String(Math.min(value,15,max));
  }
  function amount() {
    const k=Number(fields.kids.value), a=Number(fields.adults.value), x=selected;
    const past=!k && !x.adultOnlyOpen ? a : 0;
    const extra=Math.max(0, Math.max(0,x.kidsLeft-k-x.adultsLeft+a) - Math.max(0,x.kidsLeft-x.adultsLeft+past));
    const second=x.vtoroyPrice ?? (x.kidPrice+x.adultPrice);
    detail.textContent=extra ? 'Вторых взрослых по ' + rub(second) + ': ' + extra + '.' :
      (!k && !x.adultOnlyOpen ? 'Для докупки укажите телефон предыдущей покупки. Касса проверит стоимость.' : '');
    const total=k*x.kidPrice+a*x.adultPrice+extra*(second-x.adultPrice);
    cost.textContent='Итого ' + rub(total); return total;
  }
  function open(x) {
    selected=x;
    // Keep an identical retry on Back/reload attached to the original lead.
    const cacheKey='mnd-family-attempt-'+city+'-'+x.id;
    attempt=crypto.randomUUID();
    try {
      const earlier=JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
      if (earlier && earlier.until>Date.now()) attempt=earlier.id;
      else sessionStorage.setItem(cacheKey,JSON.stringify({id:attempt,until:Date.now()+900000}));
    } catch { /* Memory-only checkout still works with storage disabled. */ }
     error.textContent='';
    dialog.querySelector('h2').textContent=x.dateText + ' · ' + x.time;
    quantities(fields.kids,x.kidsLeft,Math.min(1,x.kidsLeft));
    quantities(fields.adults,x.adultsLeft,Math.min(1,x.adultsLeft));
    amount(); dialog.showModal(); goal('family_slot');
  }
  dialog.querySelector('.family-close').onclick=() => dialog.close();
  fields.kids.onchange=fields.adults.onchange=amount;
  async function load() {
    if (loading || sending) return;
    loading=true;
    try {
      const res=await fetch(HOST+'/api/public/sbor/seansy?city='+city,{cache:'no-store',signal:window.AbortSignal?.timeout?.(15000)});
      if (!res.ok) throw Error();
      const data=await res.json();
      const previousSlots=JSON.stringify(slots);
      slots=(data.enabled ? data.seansy : []).filter(x => x.kidsLeft>0 || x.adultsLeft>0)
        .sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
      status.textContent=slots.length ? '' : 'Сейчас свободных сеансов нет. Свяжитесь с нами, и мы поможем подобрать дату.';
      retry.hidden=true;
      if (dialog.open && selected) {
        const updated=slots.find(x => x.id===selected.id);
        if (!updated || updated.kidsLeft < Number(fields.kids.value) || updated.adultsLeft < Number(fields.adults.value)) {
          dialog.close(); status.textContent='На выбранное время уже не хватает мест. Выберите другой сеанс. Контакты сохранены в форме.';
        } else {
          const old=amount();selected=updated;
          quantities(fields.kids,updated.kidsLeft,Number(fields.kids.value)); quantities(fields.adults,updated.adultsLeft,Number(fields.adults.value));
          if (amount()!==old) error.textContent='Цена обновилась. Проверьте сумму перед продолжением.';
        }
      }
      if (previousSlots!==JSON.stringify(slots) || !days.childNodes.length) render();
    } catch {
      status.textContent='Не удалось загрузить расписание. Попробуйте ещё раз или откройте городскую кассу.';
      retry.hidden=false;
    } finally { loading=false; }
  }
  form.addEventListener('submit',async e => {
    e.preventDefault(); if (!selected || sending) return;
    const kids=Number(fields.kids.value), adults=Number(fields.adults.value);
    const phone=fields.phone.value.trim(), digits=phone.replace(/\D/g,'');
    if (!kids && !adults) { error.textContent='Выберите хотя бы один билет.';return; }
    if (!/^(?:7|8)\d{10}$|^9\d{9}$/.test(digits)) {error.textContent='Проверьте номер телефона.';fields.phone.focus();return;}
    sending=true; submit.disabled=true; error.textContent='Сохраняем заявку…';
    try {
      const page=new URL(location.pathname,location.origin);
      for (const [key,value] of new URLSearchParams(location.search)) if (key.startsWith('utm_')) page.searchParams.set(key,value.slice(0,100));
      const body={family:true,requestId:attempt,visit:'Индивидуальное',source:'Семейные билеты на сайте',city,slot:selected.id,
        kids,adults,total:amount(),name:fields.buyer.value.trim(),phone,email:fields.email.value.trim(),consent:fields.consent.checked,hp:fields.website.value,page:page.href};
      const res=await fetch(HOST+'/api/public/site-leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:window.AbortSignal?.timeout?.(45000)});
      const j=await res.json();
      if (!res.ok || !j.transfer) {
        if (res.status===409) { sending=false; await load(); }
        throw Error(j.error || 'Не удалось сохранить заявку. Попробуйте ещё раз.');
      }
      goal('family_lead'); goal('lead');
      if (window.VK_PIXEL) (window._tmr=window._tmr||[]).push({type:'reachGoal',id:window.VK_PIXEL,goal:'lead'});
      const next=el('form'); next.method='post'; next.action=HOST+'/api/public/sbor/perehod';
      const ticket=el('input'); ticket.type='hidden'; ticket.name='ticket'; ticket.value=j.transfer;
      next.append(ticket); document.body.append(next); goal('family_checkout'); next.submit();
    } catch (e) {
      error.textContent=e.name==='TypeError' || e.name==='TimeoutError' ? 'Связь прервалась. Попробуйте ещё раз.' : e.message;
      sending=false;submit.disabled=false;
    }
  });
  retry.onclick=load;
  window.addEventListener('pageshow',() => {sending=false;submit.disabled=false;if(dialog.open) error.textContent='';load();});
  document.addEventListener('visibilitychange',() => {if (!document.hidden) load();});
  setInterval(() => {if (!document.hidden) load();},60000);
  load();
})();
(() => {
  const block=document.getElementById('class-visit');
  if (!block) return;
  function showLinkedGroup() {
    const target=document.getElementById(location.hash.slice(1));
    if (target && block.contains(target)) {
      block.open=true; target.scrollIntoView({block:'start'});
    }
  }
  document.querySelectorAll('a[href="#class-visit"]').forEach(a => a.addEventListener('click',() => {block.open=true;}));
  window.addEventListener('hashchange',showLinkedGroup);
  if (location.hash) showLinkedGroup();
})();
