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
  function dayCell(date, number, d) {
    const available = !!d?.family.length, adult = !!d?.adult.length;
    const full = d?.total > 0 && d.groups === d.total;
    const kind = available ? 'open' : adult ? 'adult' : full ? 'group' : d ? 'closed' : 'outside';
    const node = el(available || adult ? 'a' : 'span', undefined, 'family-cell is-'+kind);
    const label = [dateFormat.format(new Date(date+'T12:00:00Z'))];
    if (available || adult) {
      node.href = '#family-'+(available ? 'day-' : 'adult-')+date;
      if (adult && !available) node.onclick=() => {adultSection.open=true;};
      label.push(available ? 'Семейных сеансов с детскими местами '+d.family.length : 'Остались только взрослые места');
    } else label.push(full ? 'Все сеансы заняты организованными группами' :
      d ? 'Семейных билетов в продаже нет' : calendar && date<calendar.today ? 'Дата прошла' : 'Нет данных о сеансах');
    node.append(el('span',String(number),'family-cell-number'));
    if (available && d.family.some(discounted)) {
      node.classList.add('has-sale');
      label.push('Есть акционный сеанс');
    }
    if (d && d.total !== null) {
      node.append(el('small',d.groups+'/'+d.total,'family-cell-count'));
      label.push('Группами занято '+d.groups+' из '+d.total+' сеансов');
    }
    node.title=label.join('. '); node.setAttribute('aria-label',node.title);
    return node;
  }
  function monthBlock(key, data) {
    const [year, month] = key.split('-').map(Number);
    const first = new Date(Date.UTC(year,month-1,1));
    const section = el('section',undefined,'family-month');
    const heading = el('h4',monthFormat.format(first).replace(/\s*г\.$/,''));
    section.append(heading);
    const cells = el('div',undefined,'family-month-grid');
    for (const w of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']) cells.append(el('span',w,'family-weekday'));
    for (let i=0;i<(first.getUTCDay()+6)%7;i++) cells.append(el('span'));
    const numberOfDays = new Date(Date.UTC(year,month,0)).getUTCDate();
    for (let n=1;n<=numberOfDays;n++) {
      const date=key+'-'+String(n).padStart(2,'0');
      cells.append(dayCell(date,n,data.get(date)));
    }
    section.append(cells); return section;
  }
  function ticketPrice(count,price,old) {
    const block=el('div',undefined,'family-fare');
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
    if (d.groups>0) head.append(el('small','Группами занято '+d.groups+' из '+d.total+' сеансов'));
    section.append(head);
    const labels=el('div',undefined,'family-time-row family-table-head');
    for (const text of ['Начало','Детский','Взрослый','']) labels.append(el('span',text));
    section.append(labels);
    for (const x of times) {
      const row=el('div',undefined,'family-time-row family-slot');
      row.dataset.slot=x.id;
      const time=el('div',undefined,'family-start'); time.append(el('strong',x.time));
      if (discounted(x)) time.append(el('small','Акция','family-discount'));
      row.append(time,ticketPrice(x.kidsLeft,x.kidPrice,x.bezSkidki?.kid),ticketPrice(x.adultsLeft,x.adultPrice,x.bezSkidki?.adult));
      const buy=el('button',undefined,'zs-btn'); buy.type='button';
      buy.setAttribute('aria-label',(adult&&!x.adultOnlyOpen?'Докупить взрослый билет':'Купить билеты')+' на '+x.dateText+' в '+x.time);
      buy.append(el('span',adult && !x.adultOnlyOpen?'Докупить':'Купить','zs-t'));
      buy.onclick=() => open(x); row.append(buy); section.append(row);
    }
    return section;
  }
  function render() {
    const days=collectDays(), byDate=new Map(days.map(d=>[d.date,d]));
    const available=days.filter(d=>d.family.length), adults=days.filter(d=>d.adult.length);
    const count=available.reduce((sum,d)=>sum+d.family.length,0);
    const keys=[...new Set(days.map(d=>d.date.slice(0,7)))];
    months.replaceChildren(...keys.map(k=>monthBlock(k,byDate)));
    root.querySelector('.family-calendar-warning').hidden=!!calendar;
    root.querySelector('.family-calendar-note').hidden=!calendar;
    root.querySelector('.family-sale-key').hidden=!slots.some(x=>x.kidsLeft && discounted(x));
    const jump=root.querySelector('.family-jump');
    jump.hidden=!count;
    jump.textContent='Все сеансы с детскими местами ('+count+') ↓';
    root.querySelector('.family-overview').hidden=!days.length;
    root.querySelector('.family-offer-count').textContent=count ?
      count+' '+plural(count,'сеанс','сеанса','сеансов')+' на '+available.length+' '+plural(available.length,'дату','даты','дат') : 'Детских мест пока нет';
    const intro=root.querySelector('.family-intro');
    const today=calendar?.today || new Date().toISOString().slice(0,10);
    const janYear=Number(today.slice(0,4))+1;
    const holidays=today.slice(5,7)==='12' && available.length && available.every(d=>d.date.startsWith(janYear+'-01-') && Number(d.date.slice(8))<=10);
    intro.textContent=holidays ? 'В декабре мест нет. Остались только январские каникулы.' :
      count ? 'Выберите удобный сеанс для вашей семьи.' : 'Сейчас детских билетов в продаже нет.';
    intro.hidden=false;
    list.replaceChildren(...available.map(d=>dayList(d,false)));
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
      const res=await fetch(HOST+'/api/public/sbor/seansy?calendar=1&city='+city,{cache:'no-store',signal:window.AbortSignal?.timeout?.(15000)});
      if (!res.ok) throw Error();
      const data=await res.json();
      calendar=data.calendar || null;
      slots=(data.enabled ? data.seansy : [])
        .sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
      status.textContent=slots.some(x=>x.kidsLeft || x.adultsLeft) ? '' : 'Сейчас свободных сеансов нет. Свяжитесь с нами, и мы поможем подобрать дату.';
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
      const snapshot=JSON.stringify([slots,calendar]);
      if (snapshot!==lastSnapshot) { render(); lastSnapshot=snapshot; }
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
