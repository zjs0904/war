"use strict";
const canvas=document.querySelector("canvas"),g=canvas.getContext("2d"),shade=document.querySelector("#shade"),panel=shade.querySelector("section"),touch=document.querySelector("#touch");
const W=640,H=360,key="primal-islands-v1",keys=new Set();
const regions=[
 {name:"溪流河岸",x:168,y:225,ground:"#547a48",light:"#779655",mob:["青蛙","鱼","螃蟹"],boss:"巨钳蟹"},
 {name:"古木密林",x:289,y:150,ground:"#365a42",light:"#53764a",mob:["毒蜂","野猪","藤蛇"],boss:"古牙野猪"},
 {name:"霜牙雪岭",x:420,y:103,ground:"#6b8992",light:"#aabec2",mob:["雪兔","雪狼","冰甲兽"],boss:"霜牙狼王"},
 {name:"余烬火山",x:483,y:237,ground:"#66453d",light:"#90604e",mob:["火蜥","灰蝠","熔壳虫"],boss:"熔岩巨兽"}
];
const sling="星纹弹弓";
const weapons={枝棍:[15,24,38],骨刀:[23,20,34],石斧:[31,16,43],黑曜斧:[42,27,50],[sling]:[22,32,210]};
const nameOf=i=>regions[i].name,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const pick=a=>a[Math.floor(Math.random()*a.length)],clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
let data={cleared:[],coins:0,herbs:2,weapon:null,health:100,rooms:{}},saved=true;
try{const raw=JSON.parse(localStorage.getItem(key));if(raw&&Array.isArray(raw.cleared))data={...data,...raw}}catch{}
let room=null,player=null,effects=[],note="",noteTime=0,time=0,modal=false,last=performance.now(),saveIn=1;
let practiceSave=null,shots=[];
function save(){
 if(practiceSave)return;
 if(player)data.health=player.hp;
 try{localStorage.setItem(key,JSON.stringify(data));saved=true}catch{saved=false}
}
function tell(s){note=s;noteTime=2.35}
function dialog(title,body,buttons){
 modal=true;keys.clear();shade.hidden=false;panel.replaceChildren();
 for(const [tag,value] of [["h2",title],["p",body]]){
  const el=document.createElement(tag);el.textContent=value;panel.append(el);
 }
 for(const [label,action,disabled] of buttons){
  const button=document.createElement("button");button.textContent=label;button.disabled=!!disabled;button.onclick=action;panel.append(button);
 }
}
function close(){modal=false;shade.hidden=true}
function world(){
 if(practiceSave){data=practiceSave;practiceSave=null}else save();
 room=null;player=null;shots=[];effects=[];noteTime=0;keys.clear();touch.hidden=true;close();
}
function practice(){
 practiceSave=data;
 data={cleared:[],coins:0,herbs:3,weapon:null,health:100,rooms:{
  0:{id:0,wave:1,respawn:0,boss:false,done:false,
   enemies:[enemy(0,186,142,0),enemy(0,250,232,0),enemy(0,462,172,0)],
   items:[{kind:"weapon",name:sling,x:95,y:233}]}
 }};
 enter(0);tell("战斗训练 · E 拾取弹弓 · 不影响正式存档");
}
function enemy(type,x,y,rank,wave=1){
 const threat=Math.min(wave-1,8);
 const hp=Math.round(([30,36,51,185][type]+rank*11)*(1+threat*.15));
 return {type,x,y,hp,max:hp,cd:.55+Math.random()*.7,wind:0,stun:0,rank};
}
function spawnWave(id,wave,avoid){
 const slots=Array.from({length:15},(_,j)=>({
  x:72+j%5*122+Math.random()*21,
  y:83+Math.floor(j/5)*104+Math.random()*14
 }));
 if(avoid)slots.sort((a,b)=>dist(b,avoid)-dist(a,avoid));
 return slots.slice(0,Math.min(12,8+wave)).map(({x,y},j)=>enemy(j%3,x,y,id,wave));
}
function makeRoom(id){
 const enemies=spawnWave(id,1,{x:72,y:174});
 const items=[{kind:"weapon",name:"枝棍",x:99,y:180},{kind:"chest",x:195,y:71},{kind:"chest",x:525,y:290}];
 if(Math.random()<.12)items.push({kind:"chest",rare:true,x:551,y:85});
 if(Math.random()<.34)items.push({kind:"merchant",x:96,y:270,stock:[
  {kind:"herb",price:23},{kind:pick(["骨刀","石斧","黑曜斧"]),price:pick([48,55,67])}
 ]});
 return {id,enemies,items,wave:1,respawn:0,boss:false,done:false,position:null};
}
function enter(id){
 if(id&&!data.cleared.includes(0)){tell("击败巨钳蟹后解锁其他区域");return}
 room=data.rooms[id]??=makeRoom(id);
 room.wave??=1;
 room.respawn??=0;
 const at=data.health>0&&room.position?room.position:{x:72,y:174};
 player={...at,hp:data.health||100,dx:1,dy:0,cd:0,dash:0,dashCd:0,inv:data.health?0:2};
 effects=[];shots=[];keys.clear();close();touch.hidden=false;save();
 tell(room.done?"区域已通关 · 可以挑战后续波次":"击败所有怪物，挑战"+regions[id].boss);
}
function exit(){
 if(practiceSave){world();return}
 dialog("返回世界地图？","当前战斗进度已自动保存。",[["继续战斗",close],["返回地图",world]]);
}
function dropWeapon(name,x,y,dur){
 room.items.push({kind:"weapon",name,dur,x:clamp(x,38,599),y:clamp(y,64,309)});
}
function equip(name,dur){
 if(data.weapon)dropWeapon(data.weapon.name,player.x+18,player.y+6,data.weapon.dur);
 data.weapon={name,dur:dur||weapons[name][1]};tell("拾取「"+name+"」");
}
function interact(){
 const item=room.items.filter(i=>dist(i,player)<30).sort((a,b)=>dist(a,player)-dist(b,player))[0];
 if(!item){tell("靠近武器、宝箱或商人再按 E");return}
 if(item.kind==="merchant"){shop(item);return}
 room.items.splice(room.items.indexOf(item),1);
 if(item.kind==="weapon")equip(item.name,item.dur);
 if(item.kind==="chest"){
  const gold=(item.rare?32:9)+Math.floor(Math.random()*15);
  data.coins+=gold;
  if(item.rare){
   const prize=pick(["石斧","黑曜斧","黑曜斧",sling]);
   dropWeapon(prize,item.x,item.y);data.herbs+=2;tell("超稀有宝箱 · "+prize+" · +"+gold+" 贝币 · 草药×2");
  }
  else if(Math.random()<.52){dropWeapon(pick(["枝棍","骨刀","石斧"]),item.x,item.y);tell("宝箱 · +"+gold+" 贝币 · 掉落武器")}
  else{data.herbs++;tell("宝箱 · +"+gold+" 贝币 · 草药×1")}
 }
 save();
}
function shop(v){
 dialog("神秘商人","持有 "+data.coins+" 贝币，货物售完即止。",[
 ...v.stock.map(o=>[(o.kind==="herb"?"草药×2":o.kind)+" · "+o.price+" 贝币",()=>{
  data.coins-=o.price;v.stock.splice(v.stock.indexOf(o),1);
  if(o.kind==="herb")data.herbs+=2;else equip(o.kind);
  save();shop(v);
 },data.coins<o.price]),["离开",close]]);
}
function hit(kick){
 if(player.cd>0||player.dash>0)return;
 const weapon=data.weapon,stats=weapon&&weapons[weapon.name];
 if(!kick&&weapon?.name===sling){
  player.cd=.42;
  shots.push({x:player.x,y:player.y,dx:player.dx,dy:player.dy,left:stats[2],damage:stats[0]});
  wear(weapon);save();return;
 }
 const range=kick?39:stats?.[2]||32,damage=kick?11:stats?.[0]||9;
 player.cd=kick?.49:stats?.[0]>=30?.39:.25;
 const a=Math.atan2(player.dy,player.dx);
 effects.push({x:player.x,y:player.y,a,r:range,t:.18,kind:"slash",color:kick?"#bfeadc":"#ffdd91"});
 let landed=false;
 for(const e of room.enemies){
  const d=dist(player,e),dot=((e.x-player.x)*player.dx+(e.y-player.y)*player.dy)/(d||1);
  if(d>range+(e.type===3?13:7)||(d>13&&dot<(kick?.25:.46)))continue;
  landed=true;damageEnemy(e,damage);
  if(kick&&e.type!==3){e.wind=0;e.leap=null;e.stun=.54;e.cd=.35}
  else e.stun=Math.max(e.stun,.10);
  const push=kick?13:5;
  e.x=clamp(e.x+player.dx*push,27,615);e.y=clamp(e.y+player.dy*push,62,316);
 }
 if(landed&&weapon&&!kick)wear(weapon);
 room.enemies=room.enemies.filter(e=>e.hp>0);
 if(landed)save();
}
function wear(weapon){
 if(--weapon.dur<=0){data.weapon=null;tell(weapon.name+" 已耗尽耐久")}
}
function damageEnemy(e,damage){
 e.hp-=damage;e.flash=.12;
 effects.push({x:e.x,y:e.y-10,t:.52,kind:"number",text:damage,color:"#fff0a9"});
 if(e.hp>0)return;
 data.coins+=e.type===3?35:3+e.type;
 if(e.type!==3&&Math.random()<.22)dropWeapon(pick(["枝棍","骨刀","石斧"]),e.x,e.y);
}
function moveShots(dt){
 let landed=false;
 shots=shots.filter(shot=>{
  const length=Math.min(shot.left,410*dt);
  let target=null,nearest=Infinity;
  for(const e of room.enemies){
   if(e.hp<=0)continue;
   const along=clamp((e.x-shot.x)*shot.dx+(e.y-shot.y)*shot.dy,0,length);
   if(along<nearest&&Math.hypot(e.x-shot.x-along*shot.dx,e.y-shot.y-along*shot.dy)<(e.type===3?18:11)){
    nearest=along;target=e;
   }
  }
  if(target){damageEnemy(target,shot.damage);landed=true;return false}
  shot.x+=shot.dx*length;shot.y+=shot.dy*length;shot.left-=length;
  return shot.left>0&&shot.x>0&&shot.x<W&&shot.y>46&&shot.y<333;
 });
 if(landed){room.enemies=room.enemies.filter(e=>e.hp>0);save()}
}
function revive(){
 Object.assign(player,{hp:100,x:72,y:174,inv:2});room.position={x:72,y:174};
 for(const e of room.enemies){e.wind=0;e.leap=null;e.cd=1}shots=[];close();save();tell("已在入口复活");
}
function act(k){
 if(!room||modal||player.hp<=0)return;
 if(k==="escape")exit();
 if(k==="e")interact();
 if(k==="q"&&data.herbs&&player.hp<100){data.herbs--;player.hp=Math.min(100,player.hp+42);tell("使用草药 · 生命恢复");save()}
 if(k==="j"||k==="k")hit(k==="k");
 if(k===" "&&player.dashCd<=0){
  faceMovement();player.dash=.17;player.dashCd=.74;player.inv=.23;player.cd=0;
 }
}
function stream(y){return 323+Math.sin(y/48)*33}
function faceMovement(){
 const x=Number(keys.has("d")||keys.has("arrowright"))-Number(keys.has("a")||keys.has("arrowleft"));
 const y=Number(keys.has("s")||keys.has("arrowdown"))-Number(keys.has("w")||keys.has("arrowup"));
 if(!x&&!y)return false;
 if(!player.dash){const length=Math.hypot(x,y);player.dx=x/length;player.dy=y/length}
 return true;
}
function playerHit(damage){
 if(player.inv>0)return false;
 player.hp=Math.max(0,player.hp-damage);
 player.inv=.56;effects.push({x:player.x,y:player.y-10,t:.5,kind:"number",text:"−"+damage,color:"#ff776e"});
 if(player.hp>0)return false;
 save();dialog("倒下了","装备和进度已保留。",[["满血复活",revive],["回世界地图",world]]);
 return true;
}
function frogLeap(e,dt,threat){
 const leap=e.leap;
 leap.progress=Math.min(1,leap.progress+dt/.24);
 e.x=leap.x+(e.target.x-leap.x)*leap.progress;
 e.y=leap.y+(e.target.y-leap.y)*leap.progress;
 if(leap.progress<1)return false;
 e.leap=null;e.cd=1.05;
 return dist(e,player)<24&&playerHit(15+threat*2);
}
function step(dt){
 time+=dt;noteTime-=dt;
 if(!room||modal)return;
 for(const timer of ["cd","dash","dashCd","inv"])player[timer]=Math.max(0,player[timer]-dt);
 const moving=faceMovement();
 const water=room.id===0&&Math.abs(player.x-stream(player.y))<31,speed=player.dash?325:water?76:114;
 if(moving||player.dash){player.x=clamp(player.x+player.dx*speed*dt,25,615);player.y=clamp(player.y+player.dy*speed*dt,57,318)}
 room.position={x:player.x,y:player.y};
 if(keys.has("j"))hit(false);
 if(keys.has("k"))hit(true);
 moveShots(dt);
 const threat=Math.min(room.wave-1,8);
 for(const e of room.enemies){
  const d=dist(e,player),range=[29,36,34,62][e.type];
  e.cd-=dt;e.stun-=dt;e.flash=Math.max(0,(e.flash||0)-dt);
  const frog=room.id===0&&e.type===0;
  if(e.leap){if(frogLeap(e,dt,threat))return;continue}
  if(e.stun>0)continue;
  if(e.wind>0){
   e.wind-=dt;
   if(e.wind>0)continue;
   if(frog){e.leap={x:e.x,y:e.y,progress:0};continue}
   e.cd=Math.max(.4,(e.type===3?.87:.66)-threat*.035);
   if(dist(e.target,player)<range&&playerHit([14,17,23,38][e.type]+e.rank*3+threat*2))return;
  }else if(frog&&d<86&&e.cd<=0){
   e.wind=.53-threat*.017;
   e.target={x:player.x,y:clamp(player.y,62,316)};
  }else if(d<range*.9&&e.cd<=0){
   e.wind=[.43,.34,.60,.74][e.type]-threat*.017;
   e.target={x:e.x+(player.x-e.x)*.55,y:e.y+(player.y-e.y)*.55};
  }else if(d<157&&d>range*.6&&e.cd<=.35){
   const speed=[62,77,52,71][e.type]+e.rank*8+threat*3;
   e.x+=(player.x-e.x)/d*speed*dt;e.y+=(player.y-e.y)/d*speed*dt;
  }
 }
 if(!room.enemies.length)advanceWave(dt);
 for(const effect of effects)effect.t-=dt;
 effects=effects.filter(effect=>effect.t>0);
 if((saveIn-=dt)<=0){save();saveIn=1}
}
function advanceWave(dt){
 if(practiceSave){
  shots=[];
  dialog("训练完成","可以重新练习青蛙的扑击，也可以回地图开始正式战斗。",[["再练一轮",()=>{world();practice()}],["返回地图",world]]);
  return;
 }
 if(!room.boss){
  room.boss=true;
  const x=player.x<W/2?541:99;
  room.enemies.push(enemy(3,x,184,room.id,room.wave));
  tell(regions[room.id].boss+" 出现了！");save();return;
 }
 if(room.respawn===0){
  room.respawn=4;
  if(!room.done){
   room.done=true;if(!data.cleared.includes(room.id))data.cleared.push(room.id);
   dialog("区域通关",room.id===0?"密林、雪岭和火山已解锁。留在河岸可以继续挑战下一波。":"首领已击败，可以继续挑战下一波。",[["继续挑战",close],["返回世界地图",world]]);
  }
  save();return;
 }
 room.respawn=Math.max(0,room.respawn-dt);
 if(room.respawn>0)return;
 room.wave++;
 room.boss=false;
 room.enemies=spawnWave(room.id,room.wave,player);
 if(Math.random()<.12&&!room.items.some(item=>item.kind==="chest"&&item.rare)){
  room.items.push({kind:"chest",rare:true,x:551,y:85});
 }
 tell("第 "+room.wave+" 波 · 敌人变强了");save();
}

function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),w,h)}
function ellipse(x,y,rx,ry,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fill()}
function label(s,x,y,size=12,c="#fff0ce",align="left"){
 g.font="bold "+size+"px system-ui,Microsoft YaHei";g.textAlign=align;g.fillStyle=c;g.fillText(s,x,y);
}
function polygon(p,c){g.beginPath();g.moveTo(...p[0]);for(const v of p.slice(1))g.lineTo(...v);g.closePath();g.fillStyle=c;g.fill()}
function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function tree(x,y,c="#326153",s=1){
 ellipse(x,y+4,11*s,4*s,"#132c3265");
 rect(x-2*s,y-12*s,4*s,15*s,"#614638");
 polygon([[x-12*s,y-5*s],[x,y-30*s],[x+12*s,y-5*s]],"#213e41");
 polygon([[x-8*s,y-8*s],[x,y-27*s],[x+9*s,y-8*s]],c);
}
function rock(x,y,c,s=1){
 polygon([[x-9*s,y+3*s],[x-8*s,y-5*s],[x-2*s,y-10*s],[x+7*s,y-7*s],[x+11*s,y+1*s],[x+5*s,y+5*s]],"#34474f");
 polygon([[x-8*s,y-5*s],[x-2*s,y-10*s],[x+7*s,y-7*s],[x+5*s,y],[x-5*s,y]],c);
}
function worldView(){
 rect(0,0,W,H,"#173442");
 const r=seeded(19);
 for(let i=0;i<450;i++){
  const x=r()*640,y=r()*360;rect(x,y,8+r()*20,1,pickBlue(i));
 }
 const coast=[[81,235],[90,184],[131,163],[155,116],[206,96],[256,114],[297,92],[330,53],[400,58],[449,45],[487,62],[517,117],[508,154],[547,186],[555,234],[523,273],[487,289],[439,286],[411,264],[364,274],[317,251],[276,274],[227,261],[208,289],[150,285],[105,265]];
 polygon(coast.map(([x,y])=>[x,y+10]),"#234b55");
 polygon(coast,"#cfad70");
 polygon(coast.map(([x,y])=>[x*.963+12,y*.94+9]),"#66875d");
 polygon([[109,225],[150,167],[233,154],[251,205],[221,254],[150,270]],"#87a066");
 polygon([[202,146],[257,121],[316,105],[361,133],[354,194],[294,213],[233,187]],"#426c57");
 polygon([[325,107],[372,66],[450,57],[484,75],[501,129],[443,165],[364,145]],"#8ca6a4");
 polygon([[399,217],[463,176],[520,185],[541,228],[513,266],[454,270]],"#a06449");
 g.strokeStyle="#417d86";g.lineWidth=13;g.beginPath();g.moveTo(259,175);g.bezierCurveTo(190,144,209,244,107,240);g.stroke();
 g.strokeStyle="#73b8af";g.lineWidth=6;g.stroke();
 for(let i=0;i<115;i++){
  const x=100+r()*440,y=64+r()*209;
  if(!inside(x,y,coast)||regions.some(m=>dist(m,{x,y})<31))continue;
  const s=.45+r()*.39;
  if(x>370&&y<158||x>430&&y>180)rock(x,y,y<158?"#d1ded5":"#ce8957",s);
  else tree(x,y,x>225?"#517c58":"#779459",s);
 }
 g.strokeStyle="#f3d69d";g.lineWidth=1.5;g.setLineDash([4,6]);
 for(let i=1;i<4;i++){g.beginPath();g.moveTo(regions[0].x,regions[0].y);g.lineTo(regions[i].x,regions[i].y);g.stroke()}
 g.setLineDash([]);
 rect(0,0,640,51,"#10212aea");label("原始人大战",24,32,26);label("荒 野 群 岛",213,30,12,"#a9c4ad");
 label("区域通关  "+data.cleared.length+" / 4",617,30,12,"#ffd790","right");
 for(let i=0;i<4;i++){
  const m=regions[i], open=i===0||data.cleared.includes(0), active=data.rooms[i]&&!data.rooms[i].done;
  ellipse(m.x,m.y,15,15,open?"#ffda80":"#546268");ellipse(m.x,m.y,11,11,"#23333d");
  label(!open?"×":data.cleared.includes(i)?"✓":String(i+1),m.x,m.y+5,15,open?"#ffe6aa":"#bfc7bf","center");
  rect(m.x-43,m.y+18,86,26,"#15252eea");label(m.name,m.x,m.y+35,13,open?"#fff1ce":"#bac2be","center");
  if(active)label("继续探索",m.x,m.y-21,10,"#fff4b4","center");
 }
 rect(0,313,640,47,"#10212a");rect(21,322,598,1,"#4f6965");
 label("点击区域进入战场",24,345,12);
 rect(209,328,192,25,"#544073");label("战斗训练 · 试用星纹弹弓",305,345,12,"#ffe6ff","center");
 label("贝币 "+data.coins+"   ·   草药 "+data.herbs+"   ·   "+(saved?"本机自动存档":"存档不可用"),615,345,11,"#acc2b3","right");
}
function inside(x,y,p){
 let yes=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])yes=!yes;return yes;
}
const pickBlue=i=>["#234756","#2d5360","#1d3c4b"][i%3];
function terrain(){
 const m=regions[room.id],rng=seeded(127+room.id);
 rect(0,0,W,H,m.ground);
 for(let i=0;i<440;i++){
  const x=rng()*W,y=rng()*H;
  rect(x,y,3+rng()*8,1+i%3,i%4?m.light:"#243c3c42");
 }
 if(room.id===0){
  for(let y=43;y<333;y+=2){
   let x=stream(y);rect(x-45,y,90,2,"#cfb17a");rect(x-33,y,66,2,"#3a8999");rect(x-24,y,46,2,"#51a4ae");
   if(y%10===3)rect(x+Math.sin(y*.46+time*3)*23,y,8,1,"#a0d5c5");
  }
 }
 for(let i=0;i<55;i++){
  const x=18+rng()*604,y=51+rng()*274;
  if(room.id===0&&Math.abs(x-stream(y))<47)continue;
  if(y<65||y>311||x<33||x>599){
   if(room.id<2)tree(x,y,m.light,.65+rng()*.6);else rock(x,y,m.light,1+rng()*.6);
  }else if(i%3===0)rock(x,y,m.light,.52);else rect(x,y,2,5,m.light);
 }
}
function creature(e){
 const s=e.type===3?1.65:1,x=e.x;
 const frog=room.id===0&&e.type===0,jump=e.leap?Math.sin(e.leap.progress*Math.PI)*19:0;
 const y=e.y-jump+(frog&&e.wind>0?3:0);
 const colors=room.id===0?["#87c357","#74cceb","#f47c58","#ed6548"]:["#b2cb7b","#d9a783","#b4928c","#e68051"];
 const c=e.flash>0?"#fff4c5":colors[e.type];
 if(e.wind>0||e.leap){
  const rr=frog?24:[29,36,34,62][e.type];
  ellipse(e.target.x,e.target.y,rr,rr,"#fd624342");
  g.strokeStyle="#ff8065";g.lineWidth=1.5;g.beginPath();g.arc(e.target.x,e.target.y,rr,0,7);g.stroke();
 }
 ellipse(x,e.y+7,13*s,5*s,"#17292b80");
 if(e.type===1){
  polygon([[x-13,y],[x-22,y-8],[x-22,y+7]],"#446e8b");ellipse(x,y,14,8,c);ellipse(x+7,y-2,2,2,"#102b31");
 }else{
  if(e.type>=2){ellipse(x-14*s,y-5*s,5*s,6*s,c);ellipse(x+14*s,y-5*s,5*s,6*s,c)}
  ellipse(x,y,12*s,9*s,c);ellipse(x,y+3*s,8*s,4*s,"#e4bc8970");
  for(const side of [-1,1]){
   ellipse(x+side*6*s,y-7*s,4*s,4*s,c);
   ellipse(x+side*6*s,y-7*s,1.4*s,1.8*s,"#24252f");
  }
 }
 if(e.hp<e.max||e.wind>0||e.type===3){rect(x-13*s,y-19*s,26*s,3,"#27252a");rect(x-13*s,y-19*s,26*s*e.hp/e.max,3,"#ec8167")}
 if(e.type===3||dist(e,player)<76)label(e.type===3?regions[room.id].boss:regions[room.id].mob[e.type],x,y-23*s,10,"#fff1ce","center");
}
function warrior(){
 const {x,y,dx,dy}=player, skin=player.inv>0&&Math.floor(time*18)%2?"#fff7d7":"#efa971";
 if(player.dash>0)for(let i=1;i<=3;i++)ellipse(x-dx*i*9,y-dy*i*9-5,8,12,"#9ae7de55");
 ellipse(x,y+8,11,4,"#192c2c88");
 rect(x-6,y-2,4,11,skin);rect(x+3,y-2,4,11,skin);
 rect(x-8,y-10,16,13,"#d57b49");rect(x-8,y-4,16,3,"#633d33");
 ellipse(x,y-15,8,8,skin);rect(x-8,y-21,16,5,"#462d31");rect(x+Math.sign(dx)*3,y-15,2,2,"#352c2b");
 ellipse(x+dx*10,y+dy*7-5,4,4,skin);
 if(data.weapon?.name===sling)slingArt(x+dx*14,y+dy*12-6);
 else if(data.weapon){g.strokeStyle="#58332e";g.lineWidth=4;g.beginPath();g.moveTo(x+dx*8,y+dy*6-5);g.lineTo(x+dx*20+2,y+dy*17-8);g.stroke();ellipse(x+dx*20+2,y+dy*17-8,4,4,data.weapon.name==="黑曜斧"?"#ba86e4":"#ddd49c")}
}
function slingArt(x,y){
 ellipse(x,y,12,10,"#b06cf455");g.strokeStyle="#eabbff";g.lineWidth=3;
 g.beginPath();g.moveTo(x,y+7);g.lineTo(x,y);g.lineTo(x-6,y-7);
 g.moveTo(x,y);g.lineTo(x+6,y-7);g.stroke();
 rect(x-6,y-8,12,2,"#fff2c9");
}
function itemArt(o){
 const {x,y}=o;
 ellipse(x,y+6,11,4,"#182c2d80");
 if(o.kind==="chest"){
  if(o.rare)ellipse(x,y,22+Math.sin(time*4)*4,14,"#da93ff55");
  rect(x-11,y-7,22,14,"#342925");rect(x-10,y-7,20,7,o.rare?"#9960cf":"#bc823e");rect(x-9,y+1,18,5,o.rare?"#6a4192":"#815233");rect(x-3,y-2,6,6,"#ffe18c");
 }else if(o.kind==="merchant"){
  polygon([[x-13,y+7],[x-9,y-10],[x+8,y-10],[x+13,y+7]],"#594265");ellipse(x,y-14,8,8,"#b697c3");
  rect(x-9,y-14,18,5,"#342c4a");rect(x-4,y-13,2,2,"#ffd979");rect(x+3,y-13,2,2,"#ffd979");
 }else if(o.name===sling)slingArt(x,y);
 else{
  g.strokeStyle="#533329";g.lineWidth=5;g.beginPath();g.moveTo(x-8,y+5);g.lineTo(x+7,y-7);g.stroke();ellipse(x+7,y-7,5,4,o.name==="黑曜斧"?"#c785e6":"#eed8a3");
 }
 if(dist(o,player)<30)label("E  "+(o.kind==="weapon"?o.name:o.kind==="merchant"?"神秘商人":o.rare?"超稀有宝箱":"打开宝箱"),x,y-20,10,"#fffad0","center");
}
function battleView(){
 terrain();
 for(const o of room.items)itemArt(o);
 for(const e of room.enemies)creature(e);
 warrior();
 for(const shot of shots){
  g.strokeStyle="#d39aff";g.lineWidth=2;g.beginPath();g.moveTo(shot.x-shot.dx*12,shot.y-shot.dy*12);g.lineTo(shot.x,shot.y);g.stroke();
  ellipse(shot.x,shot.y,3,3,"#fff1d8");
 }
 for(const e of effects){
  if(e.kind==="number"){label(e.text,e.x,e.y-(.52-e.t)*24,12,e.color,"center");continue}
  g.lineWidth=4;g.strokeStyle=e.color;g.globalAlpha=e.t/.18;g.beginPath();g.arc(e.x,e.y,e.r,e.a-.7,e.a+.7);g.stroke();g.globalAlpha=1;
 }
 rect(0,0,640,47,"#14262af4");label(practiceSave?"河滩训练":nameOf(room.id),16,20,16);
 const progress=room.respawn>0?"刷新 "+Math.ceil(room.respawn)+" 秒":room.boss?regions[room.id].boss:"剩余 "+room.enemies.length+" 只";
 label(practiceSave?progress:"第 "+room.wave+" 波 · "+progress,16,36,10,"#edd292");
 rect(154,13,112,10,"#452c32");rect(154,13,112*player.hp/100,10,"#e47b66");
 label(Math.ceil(player.hp)+" / 100",210,38,10,"#ffe7bb","center");
 rect(426,13,84,5,"#243b40");rect(426,13,84*(1-player.dashCd/.74),5,"#7ed3be");
 label(player.dashCd>0?"闪避冷却":"闪避就绪",468,34,10,"#a3e1d5","center");
 const w=data.weapon;
 label(w?w.name+"  "+w.dur+"/"+weapons[w.name][1]:"赤手空拳",289,21,13,"#ffe1a0");
 label("贝币 "+data.coins+"   草药 "+data.herbs,289,37,10,"#bbd5bf");
 rect(540,10,85,26,"#574233");label("返回地图",582,28,12,"#ffe8b4","center");
 rect(0,333,640,27,"#14262a");
 label("WASD 移动   J 拳／武器   K 踢击   空格 闪避   E 互动   Q 草药",320,351,11,"#dbddbb","center");
}
function draw(){
 if(room)battleView();else worldView();
 if(noteTime>0&&note){rect(123,room?53:283,394,22,"#18252de8");label(note,320,room?68:298,11,"#ffe7ad","center")}
}
function frame(now){
 step(Math.min(.033,Math.max(0,(now-last)/1000)));last=now;draw();requestAnimationFrame(frame);
}
canvas.addEventListener("pointerdown",e=>{
 const b=canvas.getBoundingClientRect(),p={x:(e.clientX-b.left)*W/b.width,y:(e.clientY-b.top)*H/b.height};
 if(!room){
  if(p.x>=209&&p.x<=401&&p.y>=328&&p.y<=353){practice();return}
  const id=regions.findIndex(m=>Math.abs(p.x-m.x)<45&&p.y>m.y-21&&p.y<m.y+45);
  if(id>=0)enter(id);
 }else if(p.x>540&&p.y<47&&!modal)exit();
 else if(!modal&&e.pointerType==="mouse"){
  const a=Math.atan2(p.y-player.y,p.x-player.x);player.dx=Math.cos(a);player.dy=Math.sin(a);act("j");
 }
});
const commands=["w","a","s","d","arrowup","arrowleft","arrowdown","arrowright","j","k","e","q"," ","escape"];
window.addEventListener("keydown",e=>{
 const k=e.key.toLowerCase();if(!room||modal||!commands.includes(k))return;
 e.preventDefault();keys.add(k);if(!e.repeat)act(k);
});
window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
for(const b of touch.querySelectorAll("button")){
 const k=b.dataset.k;
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(k);act(k)};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(k);
}
window.addEventListener("blur",()=>keys.clear());
window.addEventListener("pagehide",save);
document.addEventListener("visibilitychange",()=>{if(document.hidden){keys.clear();save()}});
requestAnimationFrame(frame);
