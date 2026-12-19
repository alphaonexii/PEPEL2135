import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const PORT=Number(process.env.PORT||3000);
const TOKEN=process.env.BOT_TOKEN||'';
const WEBAPP_URL=process.env.WEBAPP_URL||'';
const DEV=process.env.DEV_AUTH==='true';
const DB=path.join(ROOT,'data','players.json');
fs.mkdirSync(path.dirname(DB),{recursive:true});
if(!fs.existsSync(DB))fs.writeFileSync(DB,'{}');
const readDB=()=>JSON.parse(fs.readFileSync(DB,'utf8'));
const writeDB=x=>fs.writeFileSync(DB+'.tmp',JSON.stringify(x,null,2))||fs.renameSync(DB+'.tmp',DB);
const sectors=[
 {id:'road',name:'Разбитая трасса',description:'Брошенные машины и первые мародёры.',danger:1,enemyPower:24,rewardScrap:18,rewardCoins:12,xp:25},
 {id:'village',name:'Мёртвая деревня',description:'Тихие улицы. Слишком тихие.',danger:2,enemyPower:38,rewardScrap:26,rewardCoins:18,xp:40},
 {id:'factory',name:'Старый завод',description:'В цехах ещё можно найти детали.',danger:3,enemyPower:55,rewardScrap:38,rewardCoins:25,xp:60},
 {id:'station',name:'Станция «Север»',description:'Узел связи под контролем рейдеров.',danger:4,enemyPower:76,rewardScrap:52,rewardCoins:36,xp:85},
 {id:'bunker',name:'Бункер-17',description:'Последний закрытый объект старого мира.',danger:5,enemyPower:105,rewardScrap:80,rewardCoins:60,xp:130}
];
const modules=[
 {id:'workshop',name:'Мастерская',icon:'⚙️',description:'Улучшает снабжение и ремонт.',level:1,cost:30},
 {id:'infirmary',name:'Медблок',icon:'✚',description:'Повышает живучесть бойцов.',level:1,cost:35},
 {id:'radio',name:'Радиорубка',icon:'📡',description:'Расширяет разведывательную сеть.',level:1,cost:40}
];
const roster=[
 {id:'scout',name:'Следопыт',icon:'🧭',hp:42,maxHp:42,attack:12,defense:3,level:1},
 {id:'rifle',name:'Стрелок',icon:'🎯',hp:52,maxHp:52,attack:10,defense:5,level:1},
 {id:'medic',name:'Медик',icon:'✚',hp:46,maxHp:46,attack:7,defense:4,level:1}
];
function verify(initData){
 if(DEV)return {id:'dev-10001',first_name:'Тестовый игрок'};
 if(!TOKEN||!initData)throw Error('Не получены данные Telegram. Открой игру через кнопку бота.');
 const q=new URLSearchParams(initData),hash=q.get('hash');if(!hash)throw Error('Некорректная подпись Telegram');
 q.delete('hash');const check=[...q.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join('\n');
 const secret=crypto.createHmac('sha256','WebAppData').update(TOKEN).digest();
 const calc=crypto.createHmac('sha256',secret).update(check).digest('hex');
 if(!crypto.timingSafeEqual(Buffer.from(calc),Buffer.from(hash)))throw Error('Проверка Telegram не пройдена');
 const authDate=Number(q.get('auth_date')||0);if(Date.now()/1000-authDate>86400)throw Error('Сессия Telegram устарела. Перезапусти игру.');
 return JSON.parse(q.get('user')||'{}');
}
function newPlayer(user,callsign='Новичок',battalion='Стальной легион'){
 return {id:String(user.id),name:String(callsign).trim().slice(0,18)||'Новичок',callsign:'КОМАНДИР',battalion,level:1,xp:0,nextXp:100,coins:50,scrap:60,rations:20,energy:10,wins:0,rating:0,cleared:[],squad:roster.map(x=>({...x})),modules:modules.map(x=>({...x}))};
}
function pack(p,db){
 const cleared=p.cleared||[];
 return {player:p,sectors:sectors.map((s,i)=>({...s,cleared:cleared.includes(s.id),locked:i>0&&!cleared.includes(sectors[i-1].id)})),squad:p.squad,modules:p.modules,leaderboard:Object.values(db).filter(x=>x.created).sort((a,b)=>b.rating-a.rating).slice(0,20).map(x=>({name:x.name,rating:x.rating}))};
}
function battle(p,id){
 const s=sectors.find(x=>x.id===id);if(!s)throw Error('Сектор не найден');
 if(p.cleared.includes(id))throw Error('Этот сектор уже зачищен');
 const idx=sectors.indexOf(s);if(idx>0&&!p.cleared.includes(sectors[idx-1].id))throw Error('Сначала зачисти предыдущий сектор');
 if(p.energy<2)throw Error('Недостаточно энергии. Вернись позже.');
 p.energy-=2;
 const power=p.squad.reduce((n,u)=>n+u.attack+u.defense+u.hp/5,0);
 const chance=Math.max(.12,Math.min(.9,.52+(power-s.enemyPower)/110));
 const win=Math.random()<chance;
 if(win){p.cleared.push(id);p.wins++;p.rating+=s.xp;p.xp+=s.xp;p.scrap+=s.rewardScrap;p.coins+=s.rewardCoins;
  for(const u of p.squad)u.hp=Math.min(u.maxHp,u.hp+Math.floor(u.maxHp*.18));
  if(p.xp>=p.nextXp){p.xp-=p.nextXp;p.level++;p.nextXp=Math.floor(p.nextXp*1.45);p.coins+=25;}
 }else{for(const u of p.squad)u.hp=Math.max(8,u.hp-Math.floor(u.maxHp*.22));p.rations=Math.max(0,p.rations-2);}
 return {win,report:win?`Отряд удержал позиции и выполнил задачу в секторе «${s.name}».`:`Противник оказался сильнее. Отряд отступил, сохранив часть сил.`,xp:win?s.xp:Math.floor(s.xp*.2),scrap:win?s.rewardScrap:0};
}
async function telegram(method,body){
 if(!TOKEN)return null;
 const r=await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 const j=await r.json();if(!j.ok)throw Error(j.description||'Telegram API error');return j.result;
}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
 const send=(code,obj)=>{res.writeHead(code,{'content-type':'application/json; charset=utf-8','access-control-allow-origin':'null'});res.end(JSON.stringify(obj));};
 try{
  if(req.method==='GET'&&req.url==='/health')return send(200,{ok:true,game:'PEPEL'});
  if(req.method==='POST'&&req.url.startsWith('/api/')){
   let raw='';for await(const c of req)raw+=c;const body=raw?JSON.parse(raw):{};
   const user=verify(req.headers['x-telegram-init-data']||'');const db=readDB();let p=db[String(user.id)];
   const route=req.url.slice(5);
   if(route==='state'){if(!p)return send(200,{needsProfile:true});return send(200,pack(p,db));}
   if(route==='create'){if(!p){p=newPlayer(user,body.callsign,body.battalion);p.created=Date.now();db[p.id]=p;writeDB(db);}return send(200,pack(p,db));}
   if(!p)return send(400,{error:'Сначала создай командира'});
   let message='',result={};
   if(route==='action'){
    if(body.action==='battle'){result.battle=battle(p,body.sectorId);message=result.battle.win?'Сектор зачищен!':'Отряд отступил.';}
    else if(body.action==='upgrade'){
     const m=p.modules.find(x=>x.id===body.moduleId);if(!m)throw Error('Модуль не найден');if(m.level>=5)throw Error('Максимальный уровень');const cost=m.cost*m.level;
     if(p.scrap<cost)throw Error(`Нужно ${cost} единиц лома`);p.scrap-=cost;m.level++;message=`${m.name} улучшена до ${m.level} уровня`;
    }else throw Error('Неизвестная команда');
    db[p.id]=p;writeDB(db);return send(200,{...result,state:pack(p,db),message});
   }
   return send(404,{error:'Маршрут не найден'});
  }
  if(req.method==='GET'){
   let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname==='/')pathname='/index.html';
   const file=path.resolve(ROOT,'.'+pathname);if(!file.startsWith(ROOT))return send(403,{error:'Forbidden'});
   fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','x-content-type-options':'nosniff'});res.end(data);});return;
  }
  send(404,{error:'Not found'});
 }catch(e){send(400,{error:e.message||'Ошибка'});}
});
server.listen(PORT,()=>console.log(`ПЕПЕЛ server listening on :${PORT}`));

async function botLoop(offset=0){
 if(!TOKEN)return;
 try{
  const updates=await telegram('getUpdates',{offset,timeout:25,allowed_updates:['message']});
  for(const u of updates||[]){
   const msg=u.message;if(msg?.text?.startsWith('/start')){
    const text='☢️ <b>ПЕПЕЛ — Батальоны Пустоши</b>\n\nКомандир, штаб на связи. Открой игру, создай батальон и отправляйся зачищать сектора.';
    await telegram('sendMessage',{chat_id:msg.chat.id,text,parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'🎮 ОТКРЫТЬ ИГРУ',web_app:{url:WEBAPP_URL}}]]}});
   }
  }
  botLoop((updates?.at(-1)?.update_id||offset-1)+1);
 }catch(e){console.error('Bot polling:',e.message);setTimeout(()=>botLoop(offset),4000);}
}
botLoop();
