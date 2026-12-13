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
let nearby;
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
 nearby=links.map((_,i)=>{
  let {x,y}=center(i);
  return walls.filter(([a,b,u,v])=>a<=x+36&&u>=x-36&&b<=y+36&&v>=y-36);
 });
}
function blocked(x,y,r){
 return (nearby[Math.floor(y/72)*16+Math.floor(x/72)]||walls).some(([a,b,u,v])=>x>a-r&&x<u+r&&y>b-r&&y<v+r);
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
let held=false,match=null;
const touchInputs=[{x:0,y:0,fire:false,tap:false},{x:0,y:0,fire:false,tap:false}];
window.addEventListener("mouseup",e=>{if(e.button===0)held=false});
function tank(i,color,a){return {...center(i),color,a,dir:a,path:[],cd:0,boost:0,shield:0,rapid:0}}
function hud(){
 const localDuo=mode&&!match;
 $("secondTouch").hidden=!localDuo;
 $("touch").classList.toggle("local-duo",localDuo);
 $("left").textContent=score[0];$("right").textContent=score[1];
 for(let t of [p,q])$(t===p?"a":"b").innerHTML="<em></em>".repeat(5-shots.filter(s=>s.owner===t).length);
 $("tip").textContent=match?"房间 "+match.code+" · 你是"+(match.host?"绿色 P1":"红色 P2"):mode?"玩家 2 · 方向键移动，空格射击":"也可用方向键移动";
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
 window.releaseTouch?.();
 mode=dual;$("level").hidden=dual;score=[0,0];state="ready";keys={};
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
 let f=Math.min(1,dt*(t===q&&!mode?difficulty[level].speed:154)*(t.boost>0?1.6:1)/n);
 t.dir=Math.atan2(y,x);
 if(!blocked(t.x+x*f,t.y,20))t.x+=x*f;
 if(!blocked(t.x,t.y+y*f,20))t.y+=y*f;
}
function follow(t,dt){
 let d=t.path[0];if(!d)return;
 move(t,d.x-t.x,d.y-t.y,dt);
 if(dist(t,d)<.01)t.path.shift();
}
let level=1;
const difficulty=[
 {period:.43,speed:86,error:.43,delay:1.4},
 {period:.23,speed:113,error:.21,delay:.9},
 {period:.13,speed:139,error:.08,delay:.56},
 {period:.075,speed:154,error:.012,delay:.32}
];
function drive(t,x,y,dt){
 if(!x&&!y)return;
 t.a=Math.atan2(y,x);
 move(t,100*x,100*y,dt);
}
// Forecast with the same wall and bounce rules used by live shots.
function advance(s,dt,preview=false){
 s.life-=dt;
 if(s.life<=0)return false;
 const x=s.x+s.vx*dt,y=s.y+s.vy*dt;
 const hitX=blocked(x,s.y,9),hitY=blocked(hitX?s.x:x,y,9);
 if(hitX||hitY){
  if(!preview)burst(s,4,s.owner.color);
  if(s.bounce>=MAX_BOUNCES){s.life=0;return false}
  s.bounce++;
 }
 if(hitX)s.vx*=-1;else s.x=x;
 if(hitY)s.vy*=-1;else s.y=y;
 return true;
}
function predict(time){
 let d={x:p.x,y:p.y};
 for(let i=0;i<16;i++){
  let x=d.x+p.vx*time/16,y=d.y+p.vy*time/16;
  if(!blocked(x,d.y,20))d.x=x;
  if(!blocked(d.x,y,20))d.y=y;
 }
 return d;
}
function aim(){
 let target=p;
 if(level>=2){
  for(let i=0;i<4;i++)target=predict(Math.min(.85,dist(q,target)/320)*(level===3?1:.7));
 }
 if(clear(q,target,10))return angle(q,target);
 if(clear(q,p,10))return angle(q,p);
 if(level!==3||dist(q,p)>400)return null;
 // Search for a bank shot around cover, rejecting rebounds into ourselves.
 const future=Array.from({length:31},(_,i)=>predict(Math.min(.9,i*.05)));
 let best=null,limit=90;
 for(let i=0;i<96;i++){
  const a=i*Math.PI/48,s={x:q.x,y:q.y,vx:320*Math.cos(a),vy:320*Math.sin(a),life:2,bounce:0};
  for(let j=1;j<limit&&advance(s,1/60,true);j++){
   if(s.bounce>2||s.bounce&&dist(s,q)<22)break;
   if(dist(s,future[Math.round(j/3)])<15){best=a;limit=j;break}
  }
 }
 return best;
}
function dodge(){
 const tracks=[],steps=level===3?18:10;
 for(let shot of shots){
  if(dist(shot,q)>steps*20+40)continue;
  let s={...shot};
  for(let i=1;i<=steps;i++){
   if(!advance(s,.02,true)||!advance(s,.02,true))break;
   if(s.owner!==q||s.bounce)tracks.push({x:s.x,y:s.y,i});
  }
 }
 if(!tracks.length)return null;
 let best=Infinity,choice=null;
 const waypoint=q.path[0]||q;
 for(let k=-1;k<8;k++){
  let x=k<0?0:Math.cos(k*Math.PI/4),y=k<0?0:Math.sin(k*Math.PI/4);
  let d={x:q.x,y:q.y},risk=0;
  for(let i=1;i<=steps;i++){
   let step=difficulty[level].speed*.04*(q.boost>0?1.6:1);
   if(!blocked(d.x+x*step,d.y,20))d.x+=x*step;
   if(!blocked(d.x,d.y+y*step,20))d.y+=y*step;
   for(let s of tracks)if(s.i===i){
    let r=dist(s,d);
    if(r<25)risk+=1000/i;
    risk+=Math.max(0,40-r)/i;
   }
  }
  if(k===-1&&risk===0)return null;
  risk+=dist(d,waypoint)*.025;
  if(risk<best){best=risk;choice={x,y}}
 }
 return choice;
}
function bot(dt){
 const skill=difficulty[level];
 if((think-=dt)<=0){
  think=skill.period;
  const visible=clear(q,p,10);
  route(q,p);
  if(visible&&dist(q,p)<280)q.path=[];
  else if(level===3&&!visible){
   let budget=q.path.length+2,best=q.path;
   for(let item of items){
    if(item.delay>0||q[item.type]>1||dist(item,q)>245)continue;
    route(q,item);
    let path=q.path;
    const via={...item};route(via,p);
    let cost=path.length+via.path.length-(item.type==="shield"?2:0);
    if(cost<=budget){budget=cost;best=path}
   }
   q.path=best;
  }
  if(q.cd<=0){
   let a=aim();
   if(a!==null){
    q.a=a+(rand()-.5)*skill.error;fire(q);
    q.cd=q.rapid>0?Math.max(.12,skill.period):skill.delay;
   }
  }else if(visible)q.a=angle(q,p);
  q.evade=level>=2?dodge():null;
 }
 if(q.evade)move(q,q.evade.x*100,q.evade.y*100,dt);
 else follow(q,dt);
}
function update(dt){
 if(match&&!match.host)return;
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
 const ax=+!!keys.ArrowRight-!!keys.ArrowLeft,ay=+!!keys.ArrowDown-!!keys.ArrowUp;
 const x=+!!keys.KeyD-!!keys.KeyA,y=+!!keys.KeyS-!!(keys.KeyW||keys.KeyF);
 const oldX=p.x,oldY=p.y;
 const firstTouch=touchInputs[0],secondTouch=touchInputs[1];
 drive(p,firstTouch.x||x||((!mode||match)&&ax),firstTouch.y||y||((!mode||match)&&ay),dt);
 p.vx=(p.x-oldX)/dt;p.vy=(p.y-oldY)/dt;
 if(mouse)p.a=angle(p,mouse);
 if(held&&p.rapid>0)fire(p);
 if(firstTouch.fire||firstTouch.tap)fire(p);
 firstTouch.tap=false;
 if(match){
  const input=match.input;
  drive(q,input.x,input.y,dt);
  if(input.mouse)q.a=angle(q,input.mouse);
  if(input.held&&q.rapid>0)fire(q);
  if(input.touchFire||match.touchTap)fire(q);
  match.touchTap=false;
 }else if(mode){
  drive(q,secondTouch.x||ax,secondTouch.y||ay,dt);
  if(keys.Space||secondTouch.fire||secondTouch.tap)fire(q);
  secondTouch.tap=false;
 }else bot(dt);
 let count=shots.length;
 for(let s of shots){
  if(!advance(s,dt))continue;
  for(let t of [p,q]){
   if(t===s.owner&&!s.bounce)continue;
   if(dist(t,s)>20)continue;
   if(t.shield>0){
    t.shield=0;s.life=0;burst(t,18,powers.shield.color);beep(750);break;
   }
   burst(t,55,t.color);beep(140,.5);t.dead=true;
   let win=t===q?0:1,name=win?$("enemy").textContent:$("first").textContent;
   score[win]++;
   state="between";wait=1.35;
   document.querySelector("output").textContent=name+" +1";
   hud();return;
  }
 }
 shots=shots.filter(s=>s.life>0);
 if(count!==shots.length)hud();
}
function pause(){
 if(match&&!match.host)return;
 if(!["live","paused"].includes(state))return;
 window.releaseTouch?.();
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
 if(state==="between")return;
 if(e.button!==0)return;
 if(match&&!match.host){
  start();mouse=point(e);held=true;sendInput(true);return;
 }
 start();mouse=point(e);p.a=angle(p,mouse);
 held=true;fire(p);
};
window.onkeydown=e=>{
 if($("lobby").open)return;
 if(e.code==="Escape"&&!e.repeat)pause();
 if(e.target===$("level"))return;
 if(["KeyW","KeyA","KeyS","KeyD","KeyF","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)||(mode&&!match&&e.code==="Space")){
  if(state==="paused")return;
  document.activeElement?.blur();
  e.preventDefault();start();keys[e.code]=1;
  if(e.code==="Space"&&state==="live")fire(q);
 }
};
window.onkeyup=e=>delete keys[e.code];
window.onblur=()=>{keys={};held=false;if(!match&&state==="live")pause()};
$("level").onchange=()=>{level=$("level").selectedIndex;$("level").blur();reset(false)};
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
 if(match&&match.host)sendFrame(now);
 draw();requestAnimationFrame(frame);
}
reset(false);requestAnimationFrame(frame);
