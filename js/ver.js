// Página de quem assiste: recebe a posição criptografada, confere a assinatura, abre com a chave do link e desenha no mapa. Não grava nada.
(()=>{'use strict';
const $=id=>document.getElementById(id),base=document.querySelector('meta[name="aovivo"]').content;
const say=t=>{$('st').textContent=t};
const [room,k,pk]=location.hash.slice(1).split('.');
if(!base||!/^[0-9a-f]{32}$/.test(room||'')||!k||!pk){say('Link inválido ou incompleto');return}
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const map=L.map('map',{attributionControl:false}).setView([-14.2,-51.9],4);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin'}).addTo(map);
const trail=L.polyline([],{color:'#38d6ff',weight:6}).addTo(map);
const topic=`realtime:garagem-${room}`,me=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16)).join('');
let key,verify,ws,car=null,last=0,lastN=0,live=false,wait=1000,beat=0,eye=0,started=0,ref=1,joined=false;
const fmt=s=>`${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const push=(t,event,payload)=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify({topic:t,event,payload,ref:String(++ref)}))};
const see=()=>{if(joined)push(topic,'broadcast',{type:'broadcast',event:'eye',payload:{id:me,v:document.visibilityState==='visible'?1:0}})};
// o carrinho de quem dirige: mesmo modelo e cor; gira com o rumo, anda, fumega e acende o freio
const {COLORS,CARS,art}=window.GFCars,idx=(x,n)=>Number.isInteger(x)&&x>=0&&x<n?x:0;
let carEl=null,look='',speed=0,brake=0;
function drawCar(p){
  if(!carEl)return;const m=idx(p.m,CARS.length),c=idx(p.c,COLORS.length),box=carEl.firstChild;
  if(look!==`${m}.${c}`){look=`${m}.${c}`;carEl.style.setProperty('--gc',COLORS[c][1]);box.innerHTML=`<svg viewBox="0 0 40 72" width="34" height="61" aria-hidden="true">${art(m)}</svg>`}
  if(Number.isFinite(p.h))box.style.transform=`rotate(${p.h}deg)`;
  const v=Number.isFinite(p.v)?p.v:0;if(v<speed-4){clearTimeout(brake);carEl.classList.add('brake');brake=setTimeout(()=>carEl.classList.remove('brake'),900)}speed=v;carEl.classList.toggle('run',v>=3);
}
async function show(m){
  let p;try{const b=bytes(m.d);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},verify,bytes(m.s),b))return;
    p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))))}catch(e){return}
  if(!(p.n>lastN))return;lastN=p.n; // mensagem repetida ou antiga
  if(p.end){live=false;if(carEl)carEl.classList.remove('run','brake');say(`Corrida encerrada em ${fmt(p.t||0)}`);return}
  if(p.s0!==started){started=p.s0;trail.setLatLngs([])}
  live=true;last=Date.now();$('hud').hidden=false;$('sp').textContent=Number.isFinite(p.v)?Math.round(p.v):'--';$('tm').textContent=fmt(p.t||0);
  if(Number.isFinite(p.a)&&Number.isFinite(p.o)){
    const ll=[p.a,p.o];trail.addLatLng(ll);
    if(!car){carEl=document.createElement('div');carEl.className='gh';carEl.innerHTML='<div class="gh-car"></div>';
      car=L.marker(ll,{icon:L.divIcon({className:'',html:carEl,iconSize:[60,60],iconAnchor:[30,30]}),interactive:false,keyboard:false}).addTo(map);map.setView(ll,16)}
    else{car.setLatLng(ll);if(!map.getBounds().pad(-.25).contains(ll))map.panTo(ll)}
  }
  drawCar(p);say('Ao vivo');
}
function connect(){
  ws=new WebSocket(base);joined=false;
  ws.onopen=()=>{push(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},private:false}});clearInterval(beat);beat=setInterval(()=>push('phoenix','heartbeat',{}),25000)};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}
    if(m.topic!==topic)return;
    if(m.event==='phx_reply'&&m.payload.status==='ok'&&!joined){joined=true;wait=1000;see();clearInterval(eye);eye=setInterval(see,5000);if(!live&&!lastN)say('Aguardando a corrida começar')}
    else if(m.event==='phx_error'||m.event==='phx_close')ws.close();
    else if(m.event==='broadcast'&&m.payload.event==='pos')show(m.payload.payload||{});
  };
  ws.onclose=()=>{joined=false;clearInterval(beat);clearInterval(eye);say('Reconectando…');setTimeout(connect,wait);wait=Math.min(15000,wait*2)};
}
document.addEventListener('visibilitychange',see);
setInterval(()=>{if(live&&Date.now()-last>8000)say(`Sem sinal há ${Math.round((Date.now()-last)/1000)} s`)},2000);
Promise.all([crypto.subtle.importKey('raw',bytes(k),'AES-GCM',false,['decrypt']),crypto.subtle.importKey('raw',bytes(pk),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])])
  .then(([a,b])=>{key=a;verify=b;connect()},()=>say('Link inválido'));
window.addEventListener('hashchange',()=>location.reload());
})();
