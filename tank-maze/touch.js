"use strict";
{
 const pointers=new Map();
 function refresh(player){
  const input=touchInputs[player];
  const pressed=new Set();
  for(const value of pointers.values()){
   if(value.player===player)pressed.add(value.key);
  }
  input.x=Number(pressed.has("right"))-Number(pressed.has("left"));
  input.y=Number(pressed.has("down"))-Number(pressed.has("up"));
  input.fire=pressed.has("fire");
 }

 window.releaseTouch=()=>{
  for(const {button} of pointers.values())button.classList.remove("pressed");
  pointers.clear();
  for(const input of touchInputs)Object.assign(input,{x:0,y:0,fire:false,tap:false});
 };
 window.addEventListener("blur",window.releaseTouch);
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden)window.releaseTouch();
 });

 function bind(button,player,key){
  button.addEventListener("pointerdown",event=>{
   if(event.button!==0||event.pointerType==="mouse")return;
   event.preventDefault();
   if(state==="paused"){
    if(!match||match.host)pause();
    else return;
   }
   start();
   if(player===0){mouse=null;held=false}
   button.setPointerCapture(event.pointerId);
   pointers.set(event.pointerId,{button,player,key});
   button.classList.add("pressed");
   if(key==="fire")touchInputs[player].tap=true;
   refresh(player);
   if(match&&!match.host)sendInput(false);
  });
  function release(event){
   if(!pointers.delete(event.pointerId))return;
   if(![...pointers.values()].some(value=>value.button===button))button.classList.remove("pressed");
   refresh(player);
   if(match&&!match.host)sendInput(false);
  }
  for(const type of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(type,release);
  button.addEventListener("contextmenu",event=>event.preventDefault());
 }
 for(let player=0;player<2;player++){
  for(const button of $("pad"+(player+1)).querySelectorAll("button")){
   bind(button,player,button.dataset.key);
  }
  bind($("fire"+(player+1)),player,"fire");
 }
}
