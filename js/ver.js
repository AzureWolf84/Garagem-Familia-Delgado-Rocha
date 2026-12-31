// Página de quem assiste: recebe a posição criptografada, confere a assinatura, abre com a chave do link e desenha no mapa. Não grava nada.
(()=>{'use strict';
const $=id=>document.getElementById(id),wsBase=document.querySelector('meta[name="aovivo"]').content;
const say=t=>{$('st').textContent=t};
const [room,k,pk]=location.hash.slice(1).split('.');
if(!wsBase||!/^[0-9a-f]{32}$/.test(room||'')||!k||!pk){say('Link inválido ou incompleto');return}
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const map=L.map('map',{attributionControl:false}).setView([-14.2,-51.9],4);
// dia ou noite pela posição de quem dirige (sem ela, pelo relógio): à noite o mapa escurece e o carro acende os faróis
let spot=[];const night=()=>window.GFMap.isNight(spot[0],spot[1]),base=window.GFMap.add(L,map,{night:night()});
let v3=null,failed3=false,head=NaN,kmh=0;
const light=()=>{const n=night();base.setNight(n);if(v3)v3.setNight(n);document.body.dataset.light=n?'night':'day'};light();setInterval(light,30000);
// vista 3D atrás do carro de quem dirige (padrão); sem suporte ou sem os blocos do mapa, fica o plano
const want3d=()=>{try{return localStorage.getItem('garagemVerVista')!=='2d'}catch(e){return true}};
function view3d(){
  const box=$('mapbox'),b=$('vista');
  const off=()=>{const c=v3;v3=null;if(c)c.stop();delete box.dataset.view;base.pause(false)};
  b.textContent=want3d()&&!failed3?'2D':'3D';
  if(!want3d()||failed3||!window.GF3D||!window.maplibregl||!window.GFMap.temGL()){if(v3)off();return}
  if(v3)return;
  v3=window.GF3D.start(L,map,{host:$('map'),night:night(),state:()=>({pos:car?spot:null,follow:!!car,head,speed:kmh}),
    onReady:()=>{box.dataset.view='3d';base.pause(true)},onFail:()=>{v3=null;failed3=true;b.textContent='3D';setTimeout(()=>{failed3=false;view3d()},60000)}});
}
$('vista').addEventListener('click',()=>{try{localStorage.setItem('garagemVerVista',v3?'2d':'3d')}catch(e){}failed3=false;view3d()});
const trail=L.polyline([],{color:'#38d6ff',weight:6}).addTo(map);
const topic=`realtime:garagem-${room}`,me=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16)).join('');
let key,verify,ws,car=null,last=0,lastN=0,live=false,wait=1000,beat=0,eye=0,started=0,ref=1,joined=false;
const fmt=s=>`${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const push=(t,event,payload)=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify({topic:t,event,payload,ref:String(++ref)}))};
const see=()=>{if(joined)push(topic,'broadcast',{type:'broadcast',event:'eye',payload:{id:me,v:document.visibilityState==='visible'?1:0}})};
// o carrinho de quem dirige: mesmo modelo e cor; gira com o rumo, anda, fumega e acende o freio
const {COLORS,CARS,color,art}=window.GFCars,idx=(x,n)=>Number.isInteger(x)&&x>=0&&x<n?x:0;
let carEl=null,look='',speed=0,brake=0;
function drawCar(p){
  if(!carEl)return;const m=idx(p.m,CARS.length),c=idx(p.c,COLORS.length),box=carEl.firstChild;
  if(look!==`${m}.${c}`){look=`${m}.${c}`;carEl.style.setProperty('--gc',color({m,c}));box.innerHTML=`<svg viewBox="0 0 40 72" width="40" height="72" aria-hidden="true">${art(m,c)}</svg>`}
  if(Number.isFinite(p.h))box.style.transform=`rotate(${p.h}deg)`;
  const v=Number.isFinite(p.v)?p.v:0;if(v<speed-4){clearTimeout(brake);carEl.classList.add('brake');brake=setTimeout(()=>carEl.classList.remove('brake'),900)}speed=v;window.GFCars.boost(carEl,v,window.GFCars.boostCor(m));carEl.classList.toggle('run',v>=3);
}
async function show(m){
  let p;try{const b=bytes(m.d);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},verify,bytes(m.s),b))return;
    p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))))}catch(e){return}
  if(!(p.n>lastN))return;lastN=p.n; // mensagem repetida ou antiga
  if(p.end){live=false;canCall=false;semLigar='A corrida terminou';if(cs)hang('race');callUi();if(carEl)carEl.classList.remove('run','brake');say(`Corrida encerrada em ${fmt(p.t||0)}`);return}
  if(p.s0!==started){started=p.s0;trail.setLatLngs([])}
  live=true;last=Date.now();$('hud').hidden=false;$('sp').textContent=Number.isFinite(p.v)?Math.round(p.v):'--';$('tm').textContent=fmt(p.t||0);
  if(Number.isFinite(p.a)&&Number.isFinite(p.o)){
    const ll=[p.a,p.o];trail.addLatLng(ll);const primeira=!spot.length;spot=ll;if(primeira)light();
    if(!car){carEl=document.createElement('div');carEl.className='gh';carEl.innerHTML='<div class="gh-car"></div>';
      car=L.marker(ll,{icon:L.divIcon({className:'',html:carEl,iconSize:[60,60],iconAnchor:[30,30]}),interactive:false,keyboard:false}).addTo(map);map.setView(ll,16)}
    else{car.setLatLng(ll);if(!map.getBounds().pad(-.25).contains(ll))map.panTo(ll)}
  }
  if(!p.l)semLigar='Quem dirige não ativou as ligações (botão Ao vivo, com o carro parado)';
  drawCar(p);if(Number.isFinite(p.h))head=p.h;kmh=Number.isFinite(p.v)?p.v:0;say('Ao vivo');canCall=!!p.l;callUi();
}
function connect(){
  ws=new WebSocket(wsBase);joined=false;
  ws.onopen=()=>{push(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},private:false}});clearInterval(beat);beat=setInterval(()=>push('phoenix','heartbeat',{}),25000)};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}
    if(m.topic!==topic)return;
    if(m.event==='phx_reply'&&m.payload.status==='ok'&&!joined){joined=true;wait=1000;see();clearInterval(eye);eye=setInterval(see,5000);if(!live&&!lastN)say('Aguardando a corrida começar')}
    else if(m.event==='phx_error'||m.event==='phx_close')ws.close();
    else if(m.event==='broadcast'&&m.payload.event==='pos')show(m.payload.payload||{});
    else if(m.event==='broadcast'&&m.payload.event==='call')onCall(m.payload.payload||{});
    else if(m.event==='broadcast'&&m.payload.event==='voz'){if(voz)voz.receber((m.payload.payload||{}).d)}
  };
  ws.onclose=()=>{joined=false;clearInterval(beat);clearInterval(eye);say('Reconectando…');setTimeout(connect,wait);wait=Math.min(15000,wait*2)};
}
// --- ligação: o microfone fica desligado até a pessoa apertar Ligar. A voz passa pelo canal do Supabase (js/voz.js), sem gravação
const hex=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(b=>b.toString(16).padStart(2,'0')).join('');
// o botão fica sempre à vista; apagado, diz por que ainda não dá para ligar
let canCall=false,semLigar='Dá para ligar quando a corrida começar',cs='',cid='',voz=null,actx=null,par=null,mic=null,ringT=0,endT=0,lostT=0,since=0,note='',noteT=0,rang=false;
const tell=t=>{note=t;clearTimeout(noteT);noteT=setTimeout(()=>{note='';callUi()},7000);callUi()};
function callUi(){
  const b=$('call'),s=$('callst');b.hidden=false;b.disabled=!canCall&&!cs;b.classList.toggle('on',!!cs);
  const n=Math.floor((Date.now()-since)/1000);
  b.textContent=!cs?'Ligar':cs==='talk'?`Encerrar ligação · ${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`:'Cancelar ligação';
  s.textContent=note||(cs==='talk'?'Microfone ligado':cs==='join'?'Conectando…':cs==='ring'?(rang?'Tocando no carro…':'Chamando…'):canCall?'Microfone desligado':semLigar);
}
async function cast(k,o={}){
  const iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify({k,id:cid,...o})))),out=new Uint8Array(12+ct.length);
  out.set(iv);out.set(ct,12);push(topic,'broadcast',{type:'broadcast',event:'call',payload:{d:btoa(String.fromCharCode(...out)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}});
}
// torcida: uma a cada 9 s (o carro aceita no máximo uma a cada 8)
async function torcer(t){
  if(!joined||!key||!live)return;
  const iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify({t,n:Date.now()})))),out=new Uint8Array(12+ct.length);
  out.set(iv);out.set(ct,12);push(topic,'broadcast',{type:'broadcast',event:'torcida',payload:{d:btoa(String.fromCharCode(...out)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}});
  torcendo=Date.now();torcidaUi();setTimeout(torcidaUi,9100);
}
let torcendo=0;
function torcidaUi(){for(const b of document.querySelectorAll('#torcida button'))b.disabled=!live||Date.now()-torcendo<9000}
document.getElementById('torcida').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(b)torcer(b.dataset.t).catch(()=>{})});
setInterval(torcidaUi,2000);
async function dial(){
  if(cs||!canCall)return;const id=cid=hex(12);cs='ring';rang=false;note='';callUi();const mine=()=>cid===id&&!!cs;
  // o áudio tem de nascer dentro do toque no botão, senão o celular não deixa tocar
  try{if(!navigator.mediaDevices||!window.AudioWorkletNode)throw 0;actx=new(window.AudioContext||window.webkitAudioContext)();actx.resume().catch(()=>{})}
  catch(e){clean();tell('Este navegador não faz ligação. Atualize o navegador');return}
  try{
    const m=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    if(!mine()){m.getTracks().forEach(t=>t.stop());return}mic=m;
  }catch(e){if(mine()){clean();tell('Libere o microfone para ligar')}return}
  try{
    const k=await GFVoz.par();if(!mine())return;par=k;const ring=()=>cast('ring',{pub:k.pub});
    ring();ringT=setInterval(ring,3000);endT=setTimeout(()=>hang('miss'),35000);
  }catch(e){if(mine())hang('net')}
}
// atendeu: abre a voz; a ligação só vale como conectada quando o som do outro lado chega
async function join(outra){
  const id=cid,mine=()=>cid===id&&!!cs;cs='join';clearInterval(ringT);clearTimeout(endT);endT=setTimeout(()=>hang('net'),20000);callUi();
  try{
    const chave=await par.chave(outra);if(!mine())return;
    const v=await GFVoz.abrir({ctx:actx,mic,chave,id,eu:'casa',outro:'carro',eco:false,
      enviar:d=>push(topic,'broadcast',{type:'broadcast',event:'voz',payload:{d}}),
      ouvir:()=>{if(!mine())return;clearTimeout(lostT);lostT=setTimeout(()=>hang('net'),8000);if(cs==='join'){clearTimeout(endT);cs='talk';since=Date.now();callUi()}}});
    if(!mine()){v.fechar();return}voz=v;
  }catch(e){if(mine())hang('net')}
}
function clean(){
  clearInterval(ringT);clearTimeout(endT);clearTimeout(lostT);if(voz)voz.fechar();else if(actx)actx.close().catch(()=>{});if(mic)mic.getTracks().forEach(t=>t.stop());
  voz=actx=par=mic=null;cs='';callUi();
}
const WHY={miss:'Não atendeu',net:'A ligação não conectou. Confira a internet',no:'Ligação encerrada',peer:'Ligação encerrada',end:'Ligação encerrada',race:'A corrida terminou',busy:'Já está em outra ligação',off:'Quem dirige não está recebendo ligações',mic:'O microfone do carro não está liberado'};
function hang(why,remote){if(!cs)return;if(!remote)cast('end',{why});const talked=cs==='talk';clean();tell(why==='net'&&talked?'A ligação caiu':WHY[why]||WHY.end)}
async function onCall(m){
  if(!cs)return;let p;try{const b=bytes(m.d);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},verify,bytes(m.s),b))return; // só vale o que quem dirige assinou
    p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12))))}catch(e){return}
  if(!cs||p.id!==cid)return;
  if(p.k==='ringing'){rang=true;callUi()}
  else if(p.k==='end')hang(p.why,true);
  else if(p.k==='answer'&&cs==='ring'&&par&&typeof p.pub==='string')join(p.pub);
}
$('call').addEventListener('click',()=>{if(cs)hang('no');else dial()});
setInterval(()=>{if(cs)callUi()},500);
let acordada=null; // 4.60.0: com a tela apagada o navegador corta o microfone e a conexão
async function manterTela(){try{if(cs&&!document.hidden&&(!acordada||acordada.released))acordada=await navigator.wakeLock?.request('screen');else if(!cs&&acordada){await acordada.release();acordada=null}}catch(e){}}
setInterval(manterTela,2000);
callUi();
document.addEventListener('visibilitychange',see);
setInterval(()=>{if(live&&Date.now()-last>8000)say(`Sem sinal há ${Math.round((Date.now()-last)/1000)} s`)},2000);
view3d(); // depois de o mapa e o carro estarem declarados
Promise.all([crypto.subtle.importKey('raw',bytes(k),'AES-GCM',false,['encrypt','decrypt']),crypto.subtle.importKey('raw',bytes(pk),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])])
  .then(([a,b])=>{key=a;verify=b;connect()},()=>say('Link inválido'));
window.addEventListener('hashchange',()=>location.reload());
})();
