// Página de quem assiste: recebe a posição criptografada, abre com a chave do link e desenha no mapa. Não grava nada.
(()=>{'use strict';
const $=id=>document.getElementById(id),base=document.querySelector('meta[name="aovivo"]').content;
const say=t=>{$('st').textContent=t};
const [room,k]=location.hash.slice(1).split('.');
if(!base||!/^[0-9a-f]{32}$/.test(room||'')||!k){say('Link inválido ou incompleto');return}
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const map=L.map('map',{attributionControl:false}).setView([-14.2,-51.9],4);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin'}).addTo(map);
const trail=L.polyline([],{color:'#38d6ff',weight:6}).addTo(map);
let key,ws,car=null,last=0,live=false,wait=1000,ping=0,started=0;
const fmt=s=>`${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const see=()=>{if(ws&&ws.readyState===1)ws.send(document.visibilityState==='visible'?'1':'0')};
async function show(d){
  let p;try{const b=bytes(d);p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))))}catch(e){say('Este link não abre a corrida');return}
  if(p.end){live=false;say(`Corrida encerrada em ${fmt(p.t||0)}`);return}
  if(p.s0!==started){started=p.s0;trail.setLatLngs([])}
  live=true;last=Date.now();$('hud').hidden=false;$('sp').textContent=Number.isFinite(p.v)?Math.round(p.v):'--';$('tm').textContent=fmt(p.t||0);
  if(Number.isFinite(p.a)){
    const ll=[p.a,p.o];trail.addLatLng(ll);
    if(!car){car=L.marker(ll,{icon:L.divIcon({className:'',html:'<div class="car"></div>',iconSize:[22,22],iconAnchor:[11,11]}),interactive:false}).addTo(map);map.setView(ll,16)}
    else{car.setLatLng(ll);if(!map.getBounds().pad(-.25).contains(ll))map.panTo(ll)}
  }
  say('Ao vivo');
}
function connect(){
  ws=new WebSocket(`${base}/r/${room}`,['garagem']);
  ws.onopen=()=>{wait=1000;see();clearInterval(ping);ping=setInterval(()=>{if(ws.readyState===1)ws.send('ping')},25000)};
  ws.onmessage=e=>{if(e.data==='pong')return;let m;try{m=JSON.parse(e.data)}catch(x){return}if(m.d)show(m.d);else if(m.off){if(live)say('Sinal perdido. Aguardando…');else if(!/encerrada/.test($('st').textContent))say('Aguardando a corrida começar');live=false}};
  ws.onclose=()=>{clearInterval(ping);say('Reconectando…');setTimeout(connect,wait);wait=Math.min(15000,wait*2)};
}
document.addEventListener('visibilitychange',see);
setInterval(()=>{if(live&&Date.now()-last>10000)say(`Sem sinal há ${Math.round((Date.now()-last)/1000)} s`)},2000);
crypto.subtle.importKey('raw',bytes(k),'AES-GCM',false,['decrypt']).then(x=>{key=x;connect()},()=>say('Link inválido'));
window.addEventListener('hashchange',()=>location.reload());
})();
