import { CLASSES, COUNTRIES, VEHICLES, BOSSES } from './expansion.js';
const tg = window.Telegram?.WebApp;
tg?.ready(); tg?.expand();
tg?.setHeaderColor?.('#0a0c09'); tg?.setBackgroundColor?.('#0a0c09');

const $ = (s, root=document) => root.querySelector(s);
const screen=$('#screen'), hud=$('#hud'), tabs=$('#tabs'), overlay=$('#overlay'), toastEl=$('#toast');
let state=null, page='home', busy=false;
const gameWallet=()=>{try{return JSON.parse(localStorage.getItem('pepel_wallet')||'{"ash":250,"contribution":0,"bossHp":180000,"bossId":"warden"}')}catch{return {ash:250,contribution:0,bossHp:180000,bossId:'warden'}}};
let wallet=gameWallet(), selectedClass=1, vehicleFilter='Все';
function saveWallet(){localStorage.setItem('pepel_wallet',JSON.stringify(wallet));}

const api = async (path, body={}) => {
  const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Init-Data':tg?.initData||''},body:JSON.stringify(body)});
  const data=await res.json().catch(()=>({error:'Ошибка сервера'}));
  if(!res.ok) throw new Error(data.error||'Ошибка запроса');
  return data;
};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg,err=false){toastEl.textContent=msg;toastEl.className='toast show'+(err?' err':'');setTimeout(()=>toastEl.className='toast',2400)}
function button(label,action,cls=''){return `<button class="btn ${cls}" data-action="${action}">${label}</button>`}
function card(title,body,extra=''){return `<section class="card ${extra}"><div class="card-head"><h2>${title}</h2></div>${body}</section>`}
function stat(label,value){return `<div class="res"><b>${label}</b>&nbsp;${value}</div>`}
function renderHud(){
  hud.classList.remove('hidden');
  const p=state.player;
  hud.innerHTML=`<div class="hud-top"><div class="hud-sigil">ПЕ</div><div class="hud-name"><b>${esc(p.name)}</b><span>${esc(p.battalion)} · ${p.callsign}</span></div><div class="hud-lvl">УР. ${p.level}</div></div>
  <div class="res-row">${stat('🪙',p.coins)}${stat('⚙️',p.scrap)}${stat('🍖',p.rations)}${stat('⚡',p.energy)}</div>
  <div class="xpbar"><i style="width:${Math.min(100,p.xp/p.nextXp*100)}%"></i></div>`;
}
function renderTabs(){
 const items=[['home','⌂','ШТАБ'],['map','⌖','КАРТА'],['squad','♟','ОТРЯД'],['classes','✦','КЛАССЫ'],['tech','▣','ТЕХНИКА'],['world','◎','СТРАНЫ'],['raid','☠','БОССЫ'],['wallet','◈','ASH'],['base','▦','БАЗА']];
 tabs.classList.remove('hidden');
 tabs.innerHTML=items.map(([id,ico,name])=>`<button class="tab ${page===id?'active':''}" data-page="${id}"><span style="font-size:19px">${ico}</span>${name}</button>`).join('');
}
function render(){
 if(!state)return;
 renderHud();renderTabs();
 const p=state.player;
 if(page==='home'){
  screen.innerHTML=`<div class="section-title">СВОДКА КОМАНДОВАНИЯ</div>
  <div class="card hl"><div class="card-head"><h2>БАТАЛЬОНЫ ПУСТОШИ</h2><span class="tag amber">СИГНАЛ ЕСТЬ</span></div>
  <div class="title-big" style="font-size:32px;margin:12px 0">ПЕПЕЛ</div><div class="hero-noir"><img src="/assets/ash-2135-noir.png" alt="Руины мира 2135"><span>2135 / ПОСЛЕДНИЙ РУБЕЖ</span></div><p class="dim">Мир пал. Остались только те, кто умеет держать строй. Собирай отряд, возвращай сектора и поднимай базу из руин.</p>
  ${button('⟶ ВЫЙТИ НА ЗАДАНИЕ','map','primary')}</div>
  ${card('ГЛОБАЛЬНАЯ СВОДКА',`<div class="kv"><span>Боевые классы</span><b>39</b></div><div class="kv"><span>Единицы техники</span><b>196</b></div><div class="kv"><span>Игровые фракции</span><b>39</b></div><div class="kv"><span>Баланс ASH</span><b class="amber">${wallet.ash} ◈</b></div>`)}${card('ПОСЛЕДНИЕ СВЕДЕНИЯ',`<div class="kv"><span>Ранг командира</span><span class="amber">${p.level}</span></div><div class="kv"><span>Победы</span><span>${p.wins}</span></div><div class="kv"><span>Очищено секторов</span><span>${p.cleared.length}</span></div><div class="kv"><span>Состояние отряда</span><span class="green">ГОТОВ</span></div>`)}
  ${card('ПРИКАЗ ДНЯ',`<p class="dim">Зачисти сектор «Разбитая трасса». Награда: лом и пайки.</p>${button('ОТКРЫТЬ КАРТУ','map','ghost sm')}`)}`;
 } else if(page==='map'){
  screen.innerHTML=`<div class="section-title">КАРТА ПУСТОШИ</div><p class="small dim">Выбирай сектор для вылазки. Сложность растёт вместе с глубиной продвижения.</p>`+
  state.sectors.map(s=>`<div class="sector ${s.locked?'locked':''} ${s.cleared?'cleared':''}" data-sector="${s.id}"><div class="s-dang"><b>${s.danger}</b><span>РИСК</span></div><div class="s-body"><div class="s-name">${esc(s.name)} ${s.cleared?'<span class="tag green">ОЧИЩЕН</span>':s.locked?'<span class="tag">ЗАКРЫТ</span>':''}</div><div class="s-desc">${esc(s.description)}</div><div class="s-meta"><span>⚔ ${s.enemyPower} СИЛА ВРАГА</span><span>НАГРАДА ${s.rewardScrap}⚙</span></div></div></div>`).join('');
 } else if(page==='squad'){
  screen.innerHTML=`<div class="section-title">ЛИЧНЫЙ СОСТАВ</div>${card('БОЙЦЫ',state.squad.map(u=>`<div class="unit-row"><div class="u-avatar">${u.icon}</div><div class="u-main"><div class="u-name"><b>${esc(u.name)}</b><span class="tag amber">УР. ${u.level}</span></div><div class="u-sub"><span>❤️ ${u.hp}/${u.maxHp}</span><span>⚔ ${u.attack} АТК</span><span>🛡 ${u.defense} ЗАЩ</span></div><div class="bar"><i style="width:${u.hp/u.maxHp*100}%"></i></div></div></div>`).join(''))}
  ${card('КОМАНДИР',`<div class="kv"><span>Позывной</span><span>${esc(p.callsign)}</span></div><div class="kv"><span>Опыт</span><span>${p.xp}/${p.nextXp}</span></div><div class="kv"><span>Боевой рейтинг</span><span>${p.rating}</span></div>`)}`;
 } else if(page==='base'){
  screen.innerHTML=`<div class="section-title">УКРЕПЛЕНИЕ БАЗЫ</div>${state.modules.map(m=>`<div class="card"><div class="module"><div class="m-icon">${m.icon}</div><div class="m-body"><b>${esc(m.name)}</b><div class="small dim">${esc(m.description)}</div><div class="pips">${[1,2,3,4,5].map(n=>`<i class="${n<=m.level?'on':''}"></i>`).join('')}</div></div><div style="width:92px">${button(`УЛ. ${m.cost}⚙`,'upgrade:'+m.id,'sm')}</div></div></div>`).join('')}`;
 } else if(page==='classes'){
  screen.innerHTML=`<div class="section-title">39 БОЕВЫХ СПЕЦИАЛИЗАЦИЙ</div><p class="small dim">Выбери специализацию командира. Бонусы — игровые характеристики.</p>${card('ТВОЙ КЛАСС',`<div class="kv"><b>${CLASSES[selectedClass-1].name}</b><span class="tag amber">${CLASSES[selectedClass-1].role}</span></div><div class="kv"><span>Пассивный бонус</span><b>${CLASSES[selectedClass-1].bonus}</b></div>`)}<div class="catalog">${CLASSES.map(c=>`<button class="catalog-row ${selectedClass===c.id?'chosen':''}" data-class="${c.id}"><b>${String(c.id).padStart(2,'0')} · ${esc(c.name)}</b><span>${c.role} · ${c.bonus}</span><small>${c.unlock}</small></button>`).join('')}</div>`;
 } else if(page==='tech'){
  const list=vehicleFilter==='Все'?VEHICLES:VEHICLES.filter(v=>v.type===vehicleFilter);
  screen.innerHTML=`<div class="section-title">АРСЕНАЛ · 196 МАШИН</div><p class="small dim">Наземная, воздушная, морская и автономная техника.</p><div class="filter-row">${['Все',...new Set(VEHICLES.map(v=>v.type))].map(t=>`<button class="filter ${vehicleFilter===t?'active':''}" data-filter="${esc(t)}">${esc(t)}</button>`).join('')}</div><div class="catalog">${list.map(v=>`<div class="catalog-row"><b>#${String(v.id).padStart(3,'0')} · ${esc(v.name)}</b><span>Мощность ${v.power} · ${v.rarity}</span><small>Требуемый уровень ${v.level}</small></div>`).join('')}</div>`;
 } else if(page==='world'){
  screen.innerHTML=`<div class="section-title">КАРТА ФРАКЦИЙ · 39 СТРАН</div><p class="small dim">После перемирия государства разделили планету на зоны влияния.</p>${card('ГЕОПОЛИТИЧЕСКАЯ СВОДКА',COUNTRIES.map(c=>`<div class="kv"><span>${String(c.id).padStart(2,'0')} · ${esc(c.name)}</span><small>${esc(c.territory)} · ${esc(c.status)}</small></div>`).join(''))}`;
 } else if(page==='raid'){
  const boss=BOSSES.find(b=>b.id===wallet.bossId)||BOSSES[0];
  screen.innerHTML=`<div class="section-title">ОБЩИЙ РЕЙД · УГРОЗА МИРУ</div>${card('АКТИВНЫЙ БОСС',`<div class="title-big">${boss.name}</div><p class="dim">${boss.desc}</p><div class="kv"><span>${boss.kind}</span><b>УРОВЕНЬ Ω</b></div><div class="bar"><i style="width:${Math.max(0,wallet.bossHp/boss.hp*100)}%"></i></div><div class="kv"><span>Остаток прочности (локальный прототип)</span><b>${Math.max(0,wallet.bossHp).toLocaleString('ru-RU')} / ${boss.hp.toLocaleString('ru-RU')}</b></div><div class="kv"><span>Твой вклад</span><b>${wallet.contribution.toLocaleString('ru-RU')}</b></div>${button('НАНЕСТИ УДАР · 100 ЭНЕРГИИ','raid-hit','primary')}`)}${card('СЛЕДУЮЩИЕ УГРОЗЫ',BOSSES.map(b=>`<div class="kv"><span>${b.name}</span><span>${b.hp.toLocaleString('ru-RU')} HP</span></div>`).join(''))}<p class="small dim">Совместный рейд показан в деморежиме на этом устройстве. Для общего здоровья босса и синхронных атак игроков нужен подключённый сервер.</p>`;
 } else if(page==='wallet'){
  screen.innerHTML=`<div class="section-title">ЦИФРОВАЯ ЭКОНОМИКА</div>${card('КОШЕЛЁК КОМАНДИРА',`<div class="title-big">${wallet.ash.toLocaleString('ru-RU')} ◈ ASH</div><p class="dim">ASH — внутриигровая валюта ПЕПЕЛА. Не является реальной криптовалютой и не имеет денежной стоимости.</p><div class="kv"><span>Курс обмена</span><b>1 ASH = 1 жетон снабжения</b></div>${button('ПОЛУЧИТЬ ЕЖЕДНЕВНЫЙ ПАЁК · +50 ASH','daily-ash','primary')}`)}${card('КУДА ТРАТИТЬ',`<div class="kv"><span>Ремонт техники</span><b>120 ASH</b></div><div class="kv"><span>Контейнер с деталями</span><b>80 ASH</b></div><div class="kv"><span>Косметика командира</span><b>от 200 ASH</b></div>`)}`;
 } else if(page==='rating'){
  screen.innerHTML=`<div class="section-title">РЕЙТИНГ ВЫЖИВШИХ</div>${card('ТОП КОМАНДИРОВ',state.leaderboard.map((u,i)=>`<div class="kv"><span>${i+1}. ${esc(u.name)}</span><span class="amber">${u.rating} оч.</span></div>`).join('')||'<div class="empty">Пока нет записей</div>')}`;
 }
}
async function refresh(){state=await api('state');render()}
function modal(title,body){overlay.innerHTML=`<div class="modal"><div class="card-head"><h2>${title}</h2><button class="icon-btn" data-action="close">✕</button></div>${body}</div>`;overlay.classList.remove('hidden')}
async function act(action,extra={}){
 if(busy)return;busy=true;
 try{
  const result=await api('action',{action,...extra});
  state=result.state;
  if(result.battle) showBattle(result.battle);
  else {render();if(result.message)toast(result.message)}
 }catch(e){toast(e.message,true)}finally{busy=false}
}
function showBattle(b){
 const won=b.win;
 modal(won?'СЕКТОР ЗАЧИЩЕН':'ОТРЯД ОТСТУПИЛ',`<div class="result-title ${won?'win':'lose'}">${won?'ПОБЕДА':'ПОРАЖЕНИЕ'}</div><p class="center dim">${esc(b.report)}</p><div class="loot-line"><span>Опыт</span><b>+${b.xp}</b></div><div class="loot-line"><span>Лом</span><b>+${b.scrap}</b></div>${button('ВЕРНУТЬСЯ В ШТАБ','close','primary')}`);
}
screen.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');const pg=e.target.closest('[data-page]');const sec=e.target.closest('[data-sector]');
 if(pg){page=pg.dataset.page;render();return}
 const cl=e.target.closest('[data-class]');if(cl){selectedClass=Number(cl.dataset.class);render();return}
 const fl=e.target.closest('[data-filter]');if(fl){vehicleFilter=fl.dataset.filter;render();return}
 if(sec){if(sec.classList.contains('locked'))return toast('Сектор пока недоступен',true);const s=state.sectors.find(x=>x.id===sec.dataset.sector);modal(esc(s.name),`<p class="dim">${esc(s.description)}</p><div class="kv"><span>Угроза</span><span class="red">${s.danger}/5</span></div><div class="kv"><span>Сила противника</span><span>${s.enemyPower}</span></div>${button('НАЧАТЬ ЗАЧИСТКУ','battle:'+s.id,'primary')}`);return}
 if(b){const a=b.dataset.action;if(a==='close'){overlay.classList.add('hidden');return}
  if(a==='raid-hit'){if(wallet.bossHp<=0){toast('Босс уже повержен');return}if(state.player.energy<100){toast('Недостаточно энергии',true);return}wallet.bossHp=Math.max(0,wallet.bossHp-6500);wallet.contribution+=6500;state.player.energy=Math.max(0,state.player.energy-100);saveWallet();render();toast('Удар нанесён · вклад +6 500');return}
  if(a==='daily-ash'){wallet.ash+=50;saveWallet();render();toast('+50 ASH зачислено');return}if(a==='map'){page='map';render();return}if(a.startsWith('battle:')){overlay.classList.add('hidden');await act('battle',{sectorId:a.split(':')[1]});return}
  if(a.startsWith('upgrade:')){await act('upgrade',{moduleId:a.split(':')[1]});return}
  await act(a);
 }
});
tabs.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b){page=b.dataset.page;render()}});
(async()=>{
 try{
  const data=await api('state');
  if(data.needsProfile){
   hud.classList.add('hidden');tabs.classList.add('hidden');
   screen.innerHTML=`<div class="splash"><div class="title-sub">БАТАЛЬОНЫ ПУСТОШИ</div><div class="title-big">ПЕПЕЛ</div><div class="splash-quote">«Когда закончится топливо, останется только воля. Когда закончится воля — останется пепел».</div><div class="card"><h2>ПОЗЫВНОЙ КОМАНДИРА</h2><input class="fld" id="callsign" maxlength="18" placeholder="Например, ВОРОН"></div><div class="card"><h2>ВЫБЕРИ БАТАЛЬОН</h2><div class="bat-card sel" data-bat="Стальной легион"><div class="bat-top"><div class="bat-tag">01</div><div><div class="bat-name">СТАЛЬНОЙ ЛЕГИОН</div><div class="bat-motto">«Держим рубеж»</div></div></div><div class="bat-bonus">+10% к защите бойцов</div></div><div class="bat-card" data-bat="Пепельные волки"><div class="bat-top"><div class="bat-tag">02</div><div><div class="bat-name">ПЕПЕЛЬНЫЕ ВОЛКИ</div><div class="bat-motto">«Быстрее ветра»</div></div></div><div class="bat-bonus">+10% к атаке отряда</div></div><div class="bat-card" data-bat="Вольные стаи"><div class="bat-top"><div class="bat-tag">03</div><div><div class="bat-name">ВОЛЬНЫЕ СТАИ</div><div class="bat-motto">«Никому не служим»</div></div></div><div class="bat-bonus">+10% к добыче ресурсов</div></div></div>${button('СОЗДАТЬ КОМАНДИРА','create','primary')}</div>`;
   let battalion='Стальной легион';
   screen.addEventListener('click',async e=>{const b=e.target.closest('[data-bat]');if(b){battalion=b.dataset.bat;screen.querySelectorAll('.bat-card').forEach(x=>x.classList.toggle('sel',x===b));}
    const a=e.target.closest('[data-action="create"]');if(a){try{await api('create',{callsign:$('#callsign').value,battalion});await refresh()}catch(err){toast(err.message,true)}}});
  }else{state=data;render()}
 }catch(e){screen.innerHTML=`<div class="card"><h2>НЕТ СВЯЗИ С ШТАБОМ</h2><p class="dim">${esc(e.message)}</p><p class="small">Проверь адрес сервера и Telegram initData. Для локального теста см. README.</p></div>`}
})();
