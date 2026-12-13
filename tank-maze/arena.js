"use strict";
const $=id=>document.getElementById(id), canvas=document.querySelector("canvas"), c=canvas.getContext("2d");
c.scale(2,2);
const rand=Math.random, dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const center=i=>({x:i%16*72+36,y:Math.floor(i/16)*72+36}), cell=p=>Math.floor(p.x/72)+16*Math.floor(p.y/72);
let walls,links,p,q,shots,items,sparks,score,mode=false,state,wait,think,keys={},sound=true,audio,mouse;
function beep(hz,d=.1){
 if(!sound||!audio)return;
 const o=audio.createOscillator(),g=audio.createGain();
 o.type="triangle";o.frequency.value=hz;o.frequency.exponentialRampToValueAtTime(hz*.3,audio.currentTime+d);
 g.gain.value=.13;g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+d);
 o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+d);
}
function maze(){
 walls=[[0,0,1152,0],[0,576,1152,576],[0,0,0,576],[1152,0,1152,576]];
 links=Array.from({length:128},()=>[]);
 let group=links.map((_,i)=>i),edges=[];
 for(let i of group){
  let x=i%16*72,y=Math.floor(i/16)*72;
  if(x<1080)edges.push([i,i+1,[x+72,y,x+72,y+72]]);
  if(y<504)edges.push([i,i+16,[x,y+72,x+72,y+72]]);
 }
 while(edges.length){
  let [a,b,w]=edges.splice(Math.floor(rand()*edges.length),1)[0];
  if(group[a]===group[b]&&rand()<.75)walls.push(w);
  else{
   links[a].push(b);links[b].push(a);
   group=group.map(v=>v===group[b]?group[a]:v);
  }
 }
}
function blocked(x,y,r){
 return walls.some(([a,b,u,v])=>x>a-r&&x<u+r&&y>b-r&&y<v+r);
}
function clear(a,b,r){
 let n=Math.ceil(dist(a,b)/6);
 for(let i=0;i<=n;i++)if(blocked(a.x+(b.x-a.x)*i/(n||1),a.y+(b.y-a.y)*i/(n||1),r))return false;
 return true;
}
function route(t,d){
 let start=cell(t),end=cell(d),queue=[start],prev={[start]:-1};
 for(let i of queue){
  if(i===end)break;
  for(let j of links[i])if(!(j in prev)){prev[j]=i;queue.push(j)}
 }
 let path=blocked(d.x,d.y,21)?[]:[{x:d.x,y:d.y}];
 for(let i=end;i!==-1;i=prev[i])path.unshift(center(i));
 while(path.length>1&&clear(t,path[1],21))path.shift();
 t.path=path;
}
const MAX_BOUNCES=6;
const powers={
 boost:{color:"#ffcf59",icon:"M2 -9L-6 2H-1L-3 9L6 -2H1Z"},
 shield:{color:"#57deff",icon:"M0 -9L8 -6V0Q8 5 0 10Q-8 5 -8 0V-6Z"},
 rapid:{color:"#e199ff",icon:"M-9 -7H-5L1 0L-5 7H-9L-3 0ZM0 -7H4L10 0L4 7H0L6 0Z"}
};
let held=false;
window.addEventListener("mouseup",e=>{if(e.button===0)held=false});
function tank(i,color,a){return {...center(i),color,a,dir:a,path:[],cd:0,boost:0,shield:0,rapid:0}}
function hud(){
 $("left").textContent=score[0];$("right").textContent=score[1];
 for(let t of [p,q])$(t===p?"a":"b").innerHTML="<em></em>".repeat(5-shots.filter(s=>s.owner===t).length);
 $("tip").textContent=mode?"玩家 2 · WASD 移动转向，空格射击":state==="ready"?"点击战场开始对战":"当心自己的反弹弹丸";
 $("bars").setAttribute("d",state==="paused"?"M7 5L18 12 7 19Z":"M8 5v14m8-14v14");
}
function round(){
 maze();p=tank(49,"#aff956",0);q=tank(78,"#ff7168",Math.PI);
 held=false;shots=[];sparks=[];items=[];think=.4;q.cd=1;
 const cells=[18,21,39,67,86,98];
 for(let type of Object.keys(powers)){
  const [i]=cells.splice(Math.floor(rand()*cells.length),1);
  for(let j of [i,127-i])items.push({...center(j),type,delay:0});
 }
 document.querySelector("output").textContent="";hud();
}
function reset(dual){
 mode=dual;score=[0,0];state="ready";keys={};
 $("solo").classList.toggle("active",!dual);$("duo").classList.toggle("active",dual);
 $("enemy").textContent=dual?"玩家 2":"电脑";round();q.cd=dual?0:1;
}
function burst(s,n,color){
 for(let i=0;i<n;i++)sparks.push({x:s.x,y:s.y,vx:rand()*320-160,vy:rand()*320-160,life:rand()*.35+.08,color});
}
function fire(t){
 if(t.cd>0||shots.filter(s=>s.owner===t).length>=5)return;
 t.cd=t.rapid>0?.12:.24;beep(370);
 shots.push({x:t.x,y:t.y,vx:Math.cos(t.a)*320,vy:Math.sin(t.a)*320,life:4,owner:t,bounce:0});hud();
}
function move(t,x,y,dt){
 let n=Math.hypot(x,y);if(!n)return;
 let f=Math.min(1,dt*(t===q&&!mode?103:154)*(t.boost>0?1.6:1)/n);
 t.dir=Math.atan2(y,x);
 if(!blocked(t.x+x*f,t.y,20))t.x+=x*f;
 if(!blocked(t.x,t.y+y*f,20))t.y+=y*f;
}
function follow(t,dt){
 let d=t.path[0];if(!d)return;
 move(t,d.x-t.x,d.y-t.y,dt);
 if(dist(t,d)<.01)t.path.shift();
}
function update(dt){
 if(state==="between"){
  if((wait-=dt)<=0){state="live";round();q.cd=mode?0:1}
  return;
 }
 if(state!=="live")return;
 for(let d of items)d.delay-=dt;
 for(let t of [p,q]){
  t.cd-=dt;
  for(let type in powers)t[type]=Math.max(0,t[type]-dt);
  for(let d of items){
   if(d.delay>0||dist(d,t)>28)continue;
   t[d.type]=5;d.delay=10;
   if(d.type==="rapid")t.cd=0;
   burst(d,12,powers[d.type].color);beep(1150,.25);
  }
 }
 follow(p,dt);
 if(mouse)p.a=angle(p,mouse);
 if(held&&p.rapid>0)fire(p);
 if(mode){
  let x=(keys.KeyD||0)-(keys.KeyA||0),y=(keys.KeyS||0)-(keys.KeyW||0);
  if(x||y){q.a=Math.atan2(y,x);move(q,x*100,y*100,dt)}
  if(keys.Space)fire(q);
 }else{
  if((think-=dt)<=0){
   think=.22;route(q,p);
   if(clear(q,p,10)){
    if(dist(q,p)<280)q.path=[];
    q.a=angle(q,p)+(rand()-.5)*.23;
    if(q.cd<=0){fire(q);q.cd=q.rapid>0?.2:.85+rand()*.6}
   }
  }
  follow(q,dt);
  if(q.path.length)q.a=q.dir;
 }
 let count=shots.length;
 for(let s of shots){
  s.life-=dt;
  if(s.life<=0)continue;
  const x=s.x+s.vx*dt,y=s.y+s.vy*dt;
  const hitX=blocked(x,s.y,9),hitY=blocked(hitX?s.x:x,y,9);
  // One impact even when both axes reflect at a corner.
  if(hitX||hitY){
   burst(s,4,s.owner.color);
   if(s.bounce>=MAX_BOUNCES){s.life=0;continue}
   s.bounce++;
  }
  if(hitX)s.vx*=-1;else s.x=x;
  if(hitY)s.vy*=-1;else s.y=y;
  for(let t of [p,q]){
   if(t===s.owner&&!s.bounce)continue;
   if(dist(t,s)>20)continue;
   if(t.shield>0){
    t.shield=0;s.life=0;burst(t,18,powers.shield.color);beep(750);break;
   }
   burst(t,55,t.color);beep(140,.5);t.dead=true;
   let win=t===q?0:1,name=win?$("enemy").textContent:"玩家 1";
   state=++score[win]>=5?"over":"between";wait=1.35;
   document.querySelector("output").textContent=name+(state==="over"?" 获胜！点击再战":" +1");
   hud();return;
  }
 }
 shots=shots.filter(s=>s.life>0);
 if(count!==shots.length)hud();
}
function pause(){
 if(!["live","paused"].includes(state))return;
 state=state==="live"?"paused":"live";
 document.querySelector("output").textContent=state==="paused"?"已暂停 · 点击继续":"";
 held=false;keys={};hud();
}
function start(){
 if(window.AudioContext)audio??=new AudioContext();
 if(state==="ready"){state="live";hud()}
}
function point(e){
 let r=canvas.getBoundingClientRect();
 return {x:(e.clientX-r.left)*1152/r.width,y:(e.clientY-r.top)*576/r.height};
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onmousemove=e=>mouse=point(e);
canvas.onmousedown=e=>{
 if(state==="paused")return pause();
 if(state==="over")return reset(mode);
 if(state==="between")return;
 start();mouse=point(e);p.a=angle(p,mouse);
 if(e.button===2)route(p,mouse);
 if(e.button===0){held=true;fire(p)}
};
window.onkeydown=e=>{
 if(e.code==="Escape"&&!e.repeat)pause();
 if(mode&&["KeyW","KeyA","KeyS","KeyD","Space"].includes(e.code)){
  e.preventDefault();start();keys[e.code]=1;
  if(e.code==="Space"&&state==="live")fire(q);
 }
};
window.onkeyup=e=>delete keys[e.code];
window.onblur=()=>{keys={};if(state==="live")pause()};
$("solo").onclick=()=>reset(false);$("duo").onclick=()=>reset(true);
$("reset").onclick=()=>reset(mode);$("pause").onclick=pause;
$("sound").onclick=()=>{
 sound=!sound;$("wave").setAttribute("d",sound?"M16 9q3 3 0 6m3-9q6 6 0 12":"M16 9l6 6m0-6-6 6");
};
function box(x,y,w,h,r,color){
 c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
}
function dot(x,y,r,color){
 c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function drawTank(t){
 if(t.dead)return;
 c.save();c.translate(t.x,t.y);
 let color=t.color,ink="#0a101b";
 c.shadowColor=color;c.shadowBlur=34;dot(0,0,19,color+"44");c.shadowBlur=0;
 let radius=23;
 for(let type in powers)if(t[type]>0){
  c.strokeStyle=powers[type].color;c.lineWidth=2.5;c.beginPath();
  c.arc(0,0,radius,-Math.PI/2,t[type]*Math.PI*2/5-Math.PI/2);c.stroke();radius+=4;
 }
 c.save();c.rotate(t.dir);
 box(-19,-17,38,34,6,ink);
 for(let y of [-15,9]){
  box(-17,y,34,6,2,color);
  for(let i=-13;i<17;i+=6)box(i,y,2,6,0,"#11182780");
 }
 box(-15,-8,30,16,3,color);c.restore();
 c.rotate(t.a);box(4,-5,24,10,2,ink);box(4,-3,22,6,1,color);
 dot(0,0,11,ink);dot(0,0,8,color);dot(-2,-2,4,"#ffffff70");
 c.restore();
 c.fillStyle=color;c.textAlign="center";c.font="bold 14px monospace";
 c.strokeStyle=ink;c.lineWidth=4;
 let label=t===p?"P1":mode?"P2":"CPU",y=t.y<41?t.y+36:t.y-26;
 c.strokeText(label,t.x,y);c.fillText(label,t.x,y);
}
function draw(){
 c.fillStyle="#171e2b";c.fillRect(0,0,1152,576);
 c.fillStyle="#30394a";
 for(let x=9;x<1152;x+=18)for(let y=9;y<576;y+=18)c.fillRect(x,y,2,2);
 for(let [offset,color] of [[4,"#0b101b"],[0,"#77869e"],[2,"#526078"]]){
  for(let [x,y,u,v] of walls)box(x-6,y-6+offset,u-x+12,v-y+12,4,color);
 }
 for(let {x,y,type,delay} of items){
  if(delay>0)continue;
  const {color,icon}=powers[type];
  c.save();c.translate(x,y);c.shadowColor=color;c.shadowBlur=20;
  box(-13,-13,26,26,6,color);c.shadowBlur=0;box(-11,-11,22,22,5,"#171e2b");
  c.fillStyle=color;c.fill(new Path2D(icon));c.restore();
 }
 if(p.path.length){
  c.save();c.strokeStyle=p.color;c.lineWidth=2;c.beginPath();c.moveTo(p.x,p.y);
  for(let d of p.path)c.lineTo(d.x,d.y);
  c.setLineDash([3,7]);c.stroke();c.restore();
  let d=p.path.at(-1);dot(d.x,d.y,7,p.color);dot(d.x,d.y,4,"#172132");
 }
 drawTank(p);drawTank(q);
 for(let s of shots){
  for(let i=4;i>0;i--)dot(s.x-s.vx*i*.012,s.y-s.vy*i*.012,5-i,s.owner.color+"88");
  dot(s.x,s.y,5,s.owner.color);dot(s.x,s.y,3,"white");
 }
 for(let s of sparks)box(s.x,s.y,5,5,1,s.color);
}
let last=performance.now();
function frame(now){
 let dt=Math.min(.05,(now-last)/1000);last=now;
 while(dt>0){
  let step=Math.min(dt,.008);dt-=step;update(step);
  if(state!=="paused")sparks=sparks.filter(s=>{s.x+=s.vx*step;s.y+=s.vy*step;return (s.life-=step)>0});
 }
 draw();requestAnimationFrame(frame);
}
reset(false);requestAnimationFrame(frame);
