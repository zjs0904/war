"use strict";
const lobby=$("lobby"), message=$("notice"), banner=document.querySelector("output");
let room=null;
const tag="zjs0904-maze-v1-";
const randomID=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const nickname=(s,fallback)=>typeof s==="string"&&s.trim()?s.trim().slice(0,16):fallback;

function closeRoom(reason=""){
 const old=room;
 room=match=null;
 if(old){
  clearTimeout(old.timeout);clearInterval(old.timer);
  if(!reason&&old.playing&&old.conn.open){
   old.conn.send({leave:true});
   setTimeout(()=>old.peer.destroy(),300);
  }else old.peer.destroy();
 }
 $("waiting").hidden=true;$("setup").hidden=false;
 $("create").disabled=$("join").disabled=false;
 $("quit").textContent="关闭";message.textContent=reason;
 $("online").classList.remove("active");
 $("online").textContent="远程联机";
 $("first").textContent="玩家 1";
 for(const id of ["pause","reset","solo","duo"])$(id).disabled=false;
 if(old?.playing)reset(false);
 if(reason){if(!lobby.open)lobby.showModal()}
 else lobby.close();
}
$("online").onclick=()=>{
 if(match){closeRoom();return}
 if(state==="live")pause();
 keys={};held=false;lobby.showModal();
};
$("quit").onclick=()=>closeRoom();
lobby.oncancel=e=>{e.preventDefault();closeRoom()};
$("copyCode").onclick=async()=>{
 try{await navigator.clipboard.writeText($("roomCode").textContent);message.textContent="已复制，等待好友加入…"}
 catch{message.textContent="请选中上方房间码，手动复制。"}
};
$("create").onclick=()=>connectRoom(true);
$("join").onclick=()=>connectRoom(false);
$("code").onkeydown=e=>{if(e.key==="Enter")connectRoom(false)};
window.addEventListener("pagehide",()=>{if(room)closeRoom()});

function connectRoom(host){
 if(room)return;
 const code=host?String(100000+randomID()%900000):$("code").value.trim();
 if(!/^\d{6}$/.test(code)){message.textContent="请输入 6 位数字房间码。";return}
 if(!window.Peer||!window.RTCPeerConnection){message.textContent="当前浏览器无法使用 WebRTC，请更换浏览器或刷新。";return}
 const name=nickname($("nick").value,host?"玩家 1":"玩家 2");
 const peer=new Peer(host?tag+code:tag+"guest-"+randomID()+"-"+randomID(),{debug:0});
 const r=room={host,peer,name,code,input:{x:0,y:0},last:0};
 $("create").disabled=$("join").disabled=true;
 $("quit").textContent="取消连接";message.textContent="正在连接…";
 const fail=msg=>{if(room===r)closeRoom(msg)};
 function deadline(){
  clearTimeout(r.timeout);
  r.timeout=setTimeout(()=>fail("连接超时，请检查网络或换一个网络重试。"),25000);
 }
 deadline();
 peer.on("error",e=>{
  if(r.playing&&e.type==="network")return;
  fail(({"peer-unavailable":"未找到房间，请核对房间码。","unavailable-id":"房间码已被使用，请重新创建。"})[e.type]||"无法连接联机服务，请稍后重试。");
 });
 peer.on("disconnected",()=>{if(!r.playing)fail("联机服务已断开，请重试。")});
 peer.on("open",()=>{
  if(room!==r)return;
  if(host){
   clearTimeout(r.timeout);
   $("roomCode").textContent=code;
   $("setup").hidden=true;$("waiting").hidden=false;
   message.textContent="把房间码发给好友，等待加入…";
   $("quit").textContent="解散房间";
  }else attach(peer.connect(tag+code,{serialization:"json",reliable:true}));
 });
 peer.on("connection",conn=>{
  if(room!==r||!host||r.conn){
   conn.on("open",()=>{
    conn.send({busy:true});
    setTimeout(()=>conn.close(),500);
   });return;
  }
  attach(conn);
 });
 function attach(conn){
  deadline();r.conn=conn;
  conn.on("close",()=>fail("对方已离开或网络断开，请重新连接。"));
  conn.on("error",()=>fail("对战连接中断，请重新连接。"));
  conn.on("open",()=>conn.send({hello:name}));
  conn.on("data",d=>{
   if(room!==r||!d||typeof d!=="object")return;
   if(d.busy)return fail("房间已满，请换一个房间。");
   if(d.leave)return fail("对方已退出房间，可重新创建或加入。");
   if(!r.playing){
    if(typeof d.hello!=="string")return;
    clearTimeout(r.timeout);
    r.playing=true;match=r;
    const other=nickname(d.hello,"对手");
    reset(true);state="live";mouse=null;
    $("first").textContent=host?name:other;
    $("enemy").textContent=host?other:name;
    $("duo").classList.remove("active");
    $("online").classList.add("active");$("online").textContent="退出联机";
    $("solo").disabled=$("duo").disabled=$("reset").disabled=true;
    $("pause").disabled=!host;
    lobby.close();hud();
    r.received=performance.now();
    r.timer=setInterval(()=>{
     if(performance.now()-r.received>15000)return fail("对方长时间无响应，请重新连接。");
     if(!host)sendInput(false);
    },33);
    return;
   }
   r.received=performance.now();
   if(host)receiveInput(d);
   else if(d.frame){
    try{receiveFrame(d)}catch{fail("对战数据异常，请重新连接。")}
   }
  });
 }
}

function sendInput(click){
 const touch=touchInputs[0];
 const x=touch.x||(+!!keys.KeyD-!!keys.KeyA)||(+!!keys.ArrowRight-!!keys.ArrowLeft);
 const y=touch.y||(+!!keys.KeyS-!!(keys.KeyW||keys.KeyF))||(+!!keys.ArrowDown-!!keys.ArrowUp);
 if(match.conn.open){
  match.conn.send({x,y,mouse,held,click,touchFire:touch.fire,touchTap:touch.tap});
  touch.tap=false;
 }
}
function receiveInput(d){
 if(![-1,0,1].includes(d.x)||![-1,0,1].includes(d.y))return;
 if(d.mouse&&(!Number.isFinite(d.mouse.x)||!Number.isFinite(d.mouse.y)))return;
 match.input=d;
 if(state==="live"&&d.touchTap===true)match.touchTap=true;
 if(state==="live"&&d.click&&d.mouse){q.a=angle(q,d.mouse);fire(q)}
}

// Only the host resolves hits, power-ups, score and round changes.
function sendFrame(now){
 const r=match;
 if(!r.conn.open||now-r.last<30||r.conn.dataChannel?.bufferedAmount>64000)return;
 r.last=now;
 if(now-r.received>500)r.input={x:0,y:0};
 const data={frame:true,state,score,p,q,items,text:banner.textContent,
  shots:shots.map(s=>[s.x,s.y,s.owner===p?0:1,s.vx,s.vy])};
 if(r.map!==walls){data.walls=walls;r.map=walls}
 r.conn.send(data);
}
function receiveFrame(d){
 if(!Array.isArray(d.shots)||d.shots.length>10||!Array.isArray(d.items)||d.items.length>6)return;
 if(d.walls){
  if(!Array.isArray(d.walls)||d.walls.length>260||d.walls.some(w=>!Array.isArray(w)||w.length!==4||!w.every(Number.isFinite)))throw Error();
  walls=d.walls;sparks=[];
 }
 if(d.items.some(v=>!Object.hasOwn(powers,v.type)))throw Error();
 for(const t of [d.p,d.q]){
  if(![t.x,t.y,t.a,t.dir,t.boost,t.shield,t.rapid].every(Number.isFinite))throw Error();
 }
 const hit=state==="live"&&d.state==="between";
 if(d.shots.length>shots.length)beep(370);
 p=d.p;q=d.q;items=d.items;score=d.score;state=d.state;
 if(hit){const dead=p.dead?p:q;burst(dead,55,dead.color);beep(140,.5)}
 shots=d.shots.map(([x,y,id,vx,vy])=>({x,y,owner:id?q:p,vx,vy}));
 const text=String(d.text).slice(0,40);
 if(banner.textContent!==text)banner.textContent=text;
 const status=[state,...score,shots.length,shots.filter(s=>s.owner===p).length].join("/");
 if(match.status!==status){match.status=status;hud()}
}
