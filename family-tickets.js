(() => {
  'use strict';
  const root = document.querySelector('[data-family-city]');
  if (!root) return;
  const HOST = 'https://slots.ministrynewyear.ru';
  const city = root.dataset.familyCity;
  const months = root.querySelector('.family-months');
  const list = root.querySelector('.family-grid');
  const adultSection = root.querySelector('.family-adult-days');
  const status = root.querySelector('.family-status'), retry = root.querySelector('.family-retry');
  const dialog = root.querySelector('dialog'), form = dialog.querySelector('form');
  const error = form.querySelector('[role=alert]'), cost = form.querySelector('.family-total');
  const detail = form.querySelector('.family-detail'), submit = form.querySelector('[type=submit]');
  const fields = form.elements;
  let slots = [], calendar = null, selected = null, loading = false, sending = false, attempt = '';
  let lastSnapshot = '';
  const rub = n => n.toLocaleString('ru-RU') + ' ₽';
  const monthFormat = new Intl.DateTimeFormat('ru-RU', { month:'long', year:'numeric', timeZone:'UTC' });
  const dateFormat = new Intl.DateTimeFormat('ru-RU', { day:'numeric', month:'long', timeZone:'UTC' });
  const plural = (n, one, few, many) => n%10===1 && n%100!==11 ? one :
    n%10>=2 && n%10<=4 && !(n%100>=12 && n%100<=14) ? few : many;
  function goal(name) {
    if (window.YM_ID && window.ym) window.ym(window.YM_ID,'reachGoal',name,{city});
  }
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function discounted(x) {
    return x.bezSkidki && (x.kidsLeft > 0 && x.bezSkidki.kid > x.kidPrice || x.adultsLeft > 0 && x.bezSkidki.adult > x.adultPrice);
  }
  function collectDays() {
    const days = new Map((calendar?.days || []).map(d => [d.date, {...d, family:[], adult:[]}]));
    for (const x of slots) {
      const d = days.get(x.date) || {date:x.date, total:null, groups:null, family:[], adult:[]};
      if (x.kidsLeft > 0) d.family.push(x);
      else if (x.adultsLeft > 0) d.adult.push(x);
      days.set(x.date,d);
    }
    return [...days.values()].sort((a,b) => a.date.localeCompare(b.date));
  }
  function monthCalendar(key, byDate) {
    const [year, month] = key.split('-').map(Number);
    const section = el('section',undefined,'family-month');
    const caption = el('div',undefined,'family-month-caption');
    const monthStart = new Date(Date.UTC(year,month-1,1));
    caption.append(el('h3',monthFormat.format(monthStart).replace(/\s*г\.$/,'')));
    const hasFamily = [...byDate.values()].some(d => d.date.startsWith(key) && d.family.length);
    section.dataset.month=key;
    section.classList.toggle('has-tickets',hasFamily);
    caption.append(el('p',hasFamily ? 'Есть детские места' : 'Нет детских мест','family-month-state'));
    section.append(caption);
    const grid = el('div',undefined,'family-month-grid');
    for (const w of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']) grid.append(el('span',w,'family-weekday'));
    for (let i=0; i<(monthStart.getUTCDay()+6)%7; i++) grid.append(el('span'));
    const lastDay=new Date(Date.UTC(year,month,0)).getUTCDate();
    for (let n=1; n<=lastDay; n++) {
      const date=key+'-'+String(n).padStart(2,'0');
      const day=byDate.get(date);
      const available=!!day?.family.length;
      const unavailable=month===12 || !!day;
      const state=available ? 'is-open' : unavailable ? 'is-full' : 'is-idle';
      const cell=el(available?'a':'span',String(n),'family-cell '+state);
      const label=[dateFormat.format(new Date(date+'T12:00:00Z')),available?'есть детские билеты':unavailable?'нет детских мест':'нет сеансов в расписании'];
      if (day?.groups) label.push('группами занято '+day.groups+' из '+day.total+' сеансов');
      if (available) {
        cell.href='#family-day-'+date;
        if (day.family.some(discounted)) label.push('есть акционный сеанс');
      }
      cell.title=label.join(', '); cell.setAttribute('aria-label',cell.title);
      grid.append(cell);
    }
    section.append(grid);
    return section;
  }
  function ticketPrice(count,price,old) {
    const block=el('div',undefined,count ? 'family-fare' : 'family-fare is-unavailable');
    if (count && old>price) block.append(el('del',rub(old)));
    block.append(el('strong',count ? rub(price) : '—'));
    block.append(el('small',count ? count+' '+plural(count,'место','места','мест') : 'мест нет'));
    return block;
  }
  function dayList(d, adult) {
    const times=adult ? d.adult : d.family;
    const section=el('section',undefined,'family-day-list');
    section.id='family-'+(adult?'adult-':'day-')+d.date;
    const head=el('div',undefined,'family-date-head');
    head.append(el('h4',times[0].dateText));
    if (d.groups>0) head.title='Группами занято '+d.groups+' из '+d.total+' сеансов';
    section.append(head);
    const labels=el('div',undefined,'family-time-row family-table-head');
    for (const text of ['Начало','Детский','Взрослый','']) labels.append(el('span',text));
    section.append(labels);
    for (const x of times) {
      const row=el('div',undefined,'family-time-row family-slot');
      row.dataset.slot=x.id;
      const time=el('div',undefined,'family-start'); time.append(el('strong',x.time));
      if (discounted(x)) {
        const badge=el('small',undefined,'family-discount');
        const symbol=el('span','🏷️ %','family-discount-symbol');
        symbol.setAttribute('aria-hidden','true');
        badge.append(symbol,el('span','Акция'));
        time.append(badge);
      }
      row.append(time,ticketPrice(x.kidsLeft,x.kidPrice,x.bezSkidki?.kid),ticketPrice(x.adultsLeft,x.adultPrice,x.bezSkidki?.adult));
      const buy=el('button',undefined,'zs-btn'); buy.type='button';
      buy.setAttribute('aria-label',(adult&&!x.adultOnlyOpen?'Купить билет для докупки взрослого':'Купить билет')+' на '+x.dateText+' в '+x.time);
      buy.append(el('span','Купить билет','zs-t'));
      buy.onclick=() => open(x); row.append(buy); section.append(row);
    }
    return section;
  }
  function render() {
    const days=collectDays();
    const available=days.filter(d=>d.family.length);
    const adults=days.filter(d=>d.adult.length);
    const today=calendar?.today || new Date().toISOString().slice(0,10);
    const monthKeys=new Set(days.map(d=>d.date.slice(0,7)));
    const year=Number(today.slice(0,4)), month=today.slice(5,7);
    if (month==='12' || month==='01') {
      const decemberYear=month==='12' ? year : year-1;
      monthKeys.add(decemberYear+'-12');
      monthKeys.add((decemberYear+1)+'-01');
    }
    const byDate=new Map(days.map(d=>[d.date,d]));
    months.replaceChildren(...[...monthKeys].sort().map(key=>monthCalendar(key,byDate)));
    months.hidden=!monthKeys.size;

    const holidays=available.length && available.every(d=>d.date.slice(5,7)==='01' && Number(d.date.slice(8))<=10);
    const intro=root.querySelector('.family-intro');
    intro.textContent=holidays ? 'Остались только январские каникулы.' : '';
    intro.hidden=!holidays;
    const count=available.reduce((total,d)=>total+d.family.length,0);
    root.querySelector('.family-offer-count').textContent=count ? count+' '+plural(count,'сеанс','сеанса','сеансов') : '';
    root.querySelector('.family-offer-head').hidden=!count;
    list.replaceChildren(...available.map(d=>dayList(d,false)));

    const groupDays=days.filter(d=>d.date.slice(5,7)!=='12' && d.total>0 && d.total===d.groups && !d.family.length);
    const note=root.querySelector('.family-group-days');
    note.textContent=groupDays.length ? 'Организованными группами заняты '+groupDays.map(d=>dateFormat.format(new Date(d.date+'T12:00:00Z'))).join(', ')+'.' : '';
    note.hidden=!groupDays.length;
    adultSection.hidden=!adults.length;
    adultSection.querySelector('.family-adult-list').replaceChildren(...adults.map(d=>dayList(d,true)));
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
    const standalone=!k && x.adultOnlyOpen;
    const topUp=!k && !standalone;
    let note='';
    if (topUp) note='Для докупки укажите телефон предыдущей покупки на этот сеанс. Касса учтёт уже купленные детские билеты и уточнит сумму до оплаты.';
    else if (standalone) note='Этот взрослый билет можно купить отдельно, без детского билета и предыдущего заказа.';
    else if (extra) note='Второй взрослый занимает место ещё одной семьи. Такой билет на этот сеанс стоит '+rub(second)+'.';
    else if (a>k) note='Для второго взрослого есть свободное взрослое место по обычной цене.';
    detail.textContent=note; detail.hidden=!note;
    const familyRate=second===x.kidPrice+x.adultPrice ? 'Цена складывается из детского и взрослого билетов и составляет '+rub(second)+'.' :
      'На выбранный сеанс для такого взрослого действует отдельная цена '+rub(second)+'.';
    form.querySelector('.family-pricing p').textContent='К каждому ребёнку один сопровождающий может пройти за '+rub(x.adultPrice)+'. Второй взрослый платит столько же, пока есть отдельные свободные взрослые места. Если он занимает место, куда могла бы прийти ещё одна семья с ребёнком, билет стоит дороже. '+familyRate;
    const capacity=Number.isInteger(x.kidsCap) && x.kidsCap>0 ? ' из '+x.kidsCap : '';
    const kidsStock=el('span',x.kidsLeft ? 'Детских мест: '+x.kidsLeft+capacity : 'Детских мест нет');
    const adultStock=el('span',x.adultsLeft ? 'взрослых: '+x.adultsLeft : 'взрослых мест нет');
    kidsStock.classList.toggle('is-unavailable',!x.kidsLeft);
    adultStock.classList.toggle('is-unavailable',!x.adultsLeft);
    dialog.querySelector('.family-inventory').replaceChildren(kidsStock,', ',adultStock,'.');
    form.querySelector('.family-kid-price').textContent=rub(x.kidPrice)+' за билет';
    form.querySelector('.family-adult-price').textContent=rub(x.adultPrice)+' за сопровождающего. Можно без взрослых.';
    const rows=[];
    for (const [label,num,price] of [['Детский',k,x.kidPrice],[standalone?'Взрослый':'Взрослый по обычной цене',a-extra,x.adultPrice],['Второй взрослый',extra,second]]) {
      if (!num) continue;
      const row=el('li'); row.append(el('span',label+' × '+num),el('b',rub(num*price))); rows.push(row);
    }
    form.querySelector('.family-breakdown').replaceChildren(...rows);
    const total=k*x.kidPrice+a*x.adultPrice+extra*(second-x.adultPrice);
    cost.textContent='Итого ' + rub(total); return total;
  }
  let checkedEmail='';
  function emailChanged() {
    const value=fields.email.value.trim();
    if (value!==checkedEmail) fields.emailOk.checked=false;
    form.querySelector('.family-email-value').textContent=value ? ' — '+value : '';
  }
  fields.email.addEventListener('input',emailChanged);
  fields.email.addEventListener('change',emailChanged);
  fields.emailOk.onchange=() => {
    if (fields.emailOk.checked && !fields.email.reportValidity()) fields.emailOk.checked=false;
    checkedEmail=fields.emailOk.checked ? fields.email.value.trim() : '';
    emailChanged();
  };
  function open(x) {
    emailChanged();
    form.querySelector('.family-pricing').open=false;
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
    dialog.querySelector('#family-time').textContent=x.dateText + ' · ' + x.time;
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
      const res=await fetch(HOST+'/api/public/sbor/seansy?calendar=1&city='+city,{cache:'no-store',signal:window.AbortSignal?.timeout?.(15000)});
      if (!res.ok) throw Error();
      const data=await res.json();
      const g=data.gorod;
      if (!g || g.code!==city || !g.vGorode || !g.ploshchadka) throw Error();
      const where=form.querySelector('.family-where'), venue=form.querySelector('.family-venue');
      if (where.textContent!==g.vGorode || venue.textContent!==g.ploshchadka) fields.gorodOk.checked=false;
      where.textContent=g.vGorode; venue.textContent=g.ploshchadka;
      const offer=form.querySelector('.family-offer-link');
      if (g.oferta && offer.href!==g.oferta) {fields.offerOk.checked=false;offer.href=g.oferta;}
      const rise=form.querySelector('.family-rise');
      rise.hidden=!data.povyshenie;rise.textContent=data.povyshenie ? data.povyshenie+'. Цена фиксируется при оформлении заказа.' : '';
      calendar=data.calendar || null;
      slots=(data.enabled ? data.seansy : [])
        .sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
      status.textContent=slots.some(x=>x.kidsLeft || x.adultsLeft) ? '' : 'Сейчас свободных сеансов нет. Свяжитесь с нами, и мы поможем подобрать дату.';
      status.classList.toggle('is-unavailable',!!status.textContent);
      retry.hidden=true;
      if (dialog.open && selected) {
        const updated=slots.find(x => x.id===selected.id);
        if (!updated || updated.kidsLeft < Number(fields.kids.value) || updated.adultsLeft < Number(fields.adults.value)) {
          dialog.close(); status.classList.add('is-unavailable'); status.textContent='На выбранное время уже не хватает мест. Выберите другой сеанс. Контакты сохранены в форме.';
        } else {
          const old=amount();selected=updated;
          quantities(fields.kids,updated.kidsLeft,Number(fields.kids.value)); quantities(fields.adults,updated.adultsLeft,Number(fields.adults.value));
          if (amount()!==old) error.textContent='Цена обновилась. Проверьте сумму перед продолжением.';
        }
      }
      const snapshot=JSON.stringify([slots,calendar]);
      if (snapshot!==lastSnapshot) { render(); lastSnapshot=snapshot; }
    } catch {
      status.classList.remove('is-unavailable');
      status.textContent='Не удалось загрузить расписание. Попробуйте ещё раз или откройте городскую кассу.';
      retry.hidden=false;
    } finally { loading=false; }
  }
  form.addEventListener('submit',async e => {
    e.preventDefault(); if (!selected || sending) return;
    emailChanged();
    if (!form.reportValidity()) return;
    const kids=Number(fields.kids.value), adults=Number(fields.adults.value);
    const phone=fields.phone.value.trim(), digits=phone.replace(/\D/g,'');
    if (!kids && !adults) { error.textContent='Выберите хотя бы один билет.';return; }
    if (!/^(?:7|8)\d{10}$|^9\d{9}$/.test(digits)) {error.textContent='Проверьте номер телефона.';fields.phone.focus();return;}
    sending=true; submit.disabled=true; error.textContent='Сохраняем заявку…';
    try {
      const page=new URL(location.pathname,location.origin);
      for (const [key,value] of new URLSearchParams(location.search)) if (key.startsWith('utm_')) page.searchParams.set(key,value.slice(0,100));
      const body={family:true,requestId:attempt,visit:'Индивидуальное',source:'Семейные билеты на сайте',city,slot:selected.id,
        kids,adults,total:amount(),name:fields.buyer.value.trim(),phone,email:fields.email.value.trim(),consent:fields.consent.checked,emailOk:fields.emailOk.checked,gorodOk:fields.gorodOk.checked,offerOk:fields.offerOk.checked,hp:fields.website.value,page:page.href};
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
