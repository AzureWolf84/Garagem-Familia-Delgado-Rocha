// 4.28.0: mapa na tela Início, só para olhar. Não inicia cronômetro, corrida nem gravação de trajeto.
(()=>{'use strict';
const card=document.getElementById('homeMapCard');if(!card)return;
const $=id=>document.getElementById(id),el=$('homeMap'),msg=$('homeMapMsg'),ta=$('timeAttack');
let map=null,base=null,v3=null,me=null,dot=null,busy=false,seen=false,wait3d=0,view={c:[-23.955,-46.333],z:14};
const full=()=>card.classList.contains('cheio'),night=()=>window.GFMap.isNight(...(me||view.c));
const say=t=>{msg.textContent=t||''};
const gestures=on=>{for(const k of ['dragging','touchZoom','doubleClickZoom','boxZoom','keyboard'])if(map&&map[k])map[k][on?'enable':'disable']()};
async function open(){
  if(map||busy)return;busy=true;
  try{
    await window.GFLoadMap();
    if(!seen||(ta&&!ta.hidden))return;
    const L=window.L;
    map=L.map(el,{zoomControl:false,attributionControl:false,scrollWheelZoom:false,zoomSnap:.5}).setView(view.c,view.z);
    base=window.GFMap.add(L,map,{night:night()});gestures(full());paintMe();
  }catch(e){say('Não foi possível carregar o mapa. Verifique a conexão.')}
  finally{busy=false}
}
// fora da tela o mapa é desmontado: poupa bateria e não disputa o 3D com o cronômetro
function close(){
  if(!map)return;const c=map.getCenter();view={c:[c.lat,c.lng],z:map.getZoom()};
  off3d();expand(false);map.remove();map=base=dot=null;
}
function paintMe(){
  if(!map||!me)return;
  if(dot)dot.setLatLng(me);else dot=window.L.circleMarker(me,{radius:8,color:'#fff',weight:3,fillColor:'#1673ff',fillOpacity:1}).addTo(map);
}
function locate(){
  if(!navigator.geolocation){say('Este navegador não informa a localização.');return}
  say('Buscando sua posição...');
  navigator.geolocation.getCurrentPosition(p=>{me=[p.coords.latitude,p.coords.longitude];say('');if(map){map.setView(me,16);paintMe()}},
    ()=>say('Localização não liberada ou indisponível.'),{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
}
function off3d(){clearTimeout(wait3d);const c=v3;v3=null;if(c)c.stop();delete card.dataset.view;if(base)base.pause(false);$('homeMap3d').textContent='3D'}
function toggle3d(){
  if(v3){off3d();return}
  if(!map||!window.GF3D||!window.maplibregl||!window.GFMap.temGL()){say('A vista 3D não está disponível agora.');return}
  say('Abrindo a vista 3D...');
  v3=window.GF3D.start(window.L,map,{host:el,night:night(),state:()=>{const c=map.getCenter();return {pos:me||[c.lat,c.lng],follow:false,head:0,speed:0}},
    onReady:()=>{clearTimeout(wait3d);card.dataset.view='3d';base.pause(true);say('')},onFail:()=>{v3=null;off3d();say('A vista 3D não abriu. Ficou o mapa plano.')}});
  $('homeMap3d').textContent='2D';
  wait3d=setTimeout(()=>{off3d();say('A vista 3D demorou demais. Ficou o mapa plano.')},25000);
}
function expand(on){
  if(on===full())return;
  card.classList.toggle('cheio',on);document.documentElement.classList.toggle('mapa-cheio',on);
  $('homeMapFull').textContent=on?'Fechar':'Tela cheia';gestures(on);
  if(map)setTimeout(()=>map&&map.invalidateSize(),60);
}
$('homeMapFull').addEventListener('click',()=>expand(!full()));
$('homeMapMe').addEventListener('click',locate);
$('homeMap3d').addEventListener('click',toggle3d);
$('homeMapIn').addEventListener('click',()=>map&&map.zoomIn());
$('homeMapOut').addEventListener('click',()=>map&&map.zoomOut());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&full())expand(false)});
const sync=()=>{if(seen&&(!ta||ta.hidden))open();else close()};
new IntersectionObserver(es=>{seen=es[es.length-1].isIntersecting||full();sync()}).observe(card);
if(ta)new MutationObserver(sync).observe(ta,{attributes:true,attributeFilter:['hidden']});
// posição só é lida sozinha quando a permissão já foi dada antes
navigator.permissions?.query({name:'geolocation'}).then(p=>{if(p.state==='granted')locate()}).catch(()=>{});
})();
