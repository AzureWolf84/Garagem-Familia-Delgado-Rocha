// Vista 3D da corrida: câmera atrás do carro, prédios em pé. O mapa Leaflet continua sendo o dono de tudo (carros, rotas,
// radares, linhas de cura); esta camada só desenha a mesma corrida em 3D. Ao fechar, cada desenho volta para o lugar.
(()=>{'use strict';
const PITCH=62,ZOOM_EXTRA=1;
// Volume dos carros: a mesma imagem empilhada em alturas diferentes (mais escura embaixo, a original no teto) vira um corpo com altura.
// A segunda pilha, só do meio do carro, levanta a cabine. Nos carros abertos (monoposto, kart, clássico) não há cabine.
const ABERTOS=/cars\/r(4|5|9)-/,px=(n,v)=>(n*v).toFixed(1)+'px';
function volume(box,href,w,h,traffic){
  const v=document.createElement('div');v.className='vol';v.style.width=w+'px';v.style.height=h+'px';
  const alto=w*.2,corpo=traffic?7:10,camada=(z,filtro,cabine)=>{const d=document.createElement('i');d.style.backgroundImage=`url(${href})`;d.style.transform=`translateZ(${z.toFixed(1)}px)`;if(filtro)d.style.filter=filtro;if(cabine)d.style.clipPath=cabine;v.appendChild(d)};
  camada(0,'brightness(0) blur(2px) opacity(.55)'); // sombra no chão
  for(let i=1;i<corpo;i++)camada(alto*i/corpo,`brightness(${(.28+.5*i/corpo).toFixed(2)}) saturate(1.25)`);
  camada(alto,'');
  if(!ABERTOS.test(href)){const c='inset(34% 23% 27% 23% round 16% / 12%)';camada(alto*1.25,'brightness(.7)',c);camada(alto*1.5,'brightness(.85)',c);camada(alto*1.75,'brightness(1.08)',c)}
  // faróis (só à noite, pelo CSS): facho no asfalto e lâmpadas na frente da carroceria; lanternas, freio e seta atrás.
  // "ponta" é o quanto o desenho fica para dentro da moldura, lido da posição da lanterna do desenho plano
  const lan=box.querySelector('.gc-tail'),ponta=lan?Math.max(0,72-(+lan.getAttribute('y')+3.6))/72*100:0;
  const luz=(cls,lado,z)=>{const e=document.createElement('b');e.className=cls+(lado?' '+lado:'');e.style.transform=`translateZ(${z.toFixed(1)}px)`;if(cls!=='facho')e.style[cls==='farol'?'top':'bottom']=ponta.toFixed(1)+'%';else e.style.bottom=(100-ponta-4).toFixed(1)+'%';v.appendChild(e)};
  luz('facho','',.5);
  for(const lado of ['l','r']){luz('farol',lado,alto*1.02);luz('lanterna',lado,alto*1.02);luz('seta',lado,alto*1.04)}
  box.appendChild(v);return v;
}
// prédios reais (Overture Maps: OpenStreetMap, Microsoft e Google), em blocos de cerca de 1 km dentro do app, em predios/.
// Só os blocos ao redor são baixados e ficam guardados no aparelho. Formato: altura, nº de cantos e deslocamentos em 1e-5 grau.
const PZ=15,PN=2**PZ,P_CACHE='garagem-vias-predios';
const pTile=(lat,lon)=>{const r=lat*Math.PI/180;return [Math.floor((lon+180)/360*PN),Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*PN)]};
function pDecode(txt,x,y){
  let i=0;const next=()=>{let s=0,r=0,b;do{b=txt.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5}while(b>=32&&i<txt.length);return r&1?~(r>>1):r>>1};
  const ox=Math.round((x/PN*360-180)*1e5),oy=Math.round(Math.atan(Math.sinh(Math.PI*(1-2*y/PN)))*180/Math.PI*1e5),f=[];
  while(i<txt.length){
    const h=next(),n=next(),ring=[];let px=ox,py=oy;for(let k=0;k<n;k++){px+=next();py+=next();ring.push([px/1e5,py/1e5])}
    ring.push(ring[0]);f.push({type:'Feature',properties:{h},geometry:{type:'Polygon',coordinates:[ring]}});
  }
  return f;
}
async function pFetch(k){
  const url=`predios/${k}.txt`;let cache=null;
  try{cache=await caches.open(P_CACHE);const hit=await cache.match(url);if(hit)return hit.text()}catch(e){}
  const r=await fetch(url);if(r.status===404)return '';if(!r.ok)throw new Error(r.status);
  if(cache)try{await cache.put(url,r.clone())}catch(e){}
  return r.text();
}
function start(L,lmap,{host,night,state,onReady,onFail}){
  const ml=window.maplibregl,el=document.createElement('div');el.className='ta-3d';host.after(el);
  ml.setWorkerUrl('js/vendor/maplibre-gl-csp-worker.js');
  let ready=false,dead=false,erros=0,raf=0,last=0,lastShapes=0,sig='',noite=!!night,cam=null,bearing=0;
  const marks=new Map();
  const c0=lmap.getCenter();
  let m;
  try{m=new ml.Map({container:el,style:window.GFMap.style(noite,true),center:[c0.lng,c0.lat],zoom:lmap.getZoom()+ZOOM_EXTRA-1,pitch:PITCH,maxPitch:70,interactive:false,attributionControl:false,fadeDuration:0,pixelRatio:Math.min(window.devicePixelRatio||1,2)})}
  catch(e){el.remove();onFail();return null}
  const fail=()=>{if(dead||ready)return;api.stop();onFail()};
  const slow=setTimeout(fail,45000); // em dados móveis a primeira carga (biblioteca e blocos) pode demorar
  m.on('error',()=>{if(!ready&&++erros>=3)setTimeout(fail,0)});
  const blocos=new Map(); // "x-y" -> número de prédios (ou -1 enquanto carrega)
  let lastBlocos=0;
  const cor=()=>({'fill-extrusion-color':['interpolate',['linear'],['get','h'],3,noite?'#182545':'#d9ccb8',10,noite?'#22335c':'#e8ddc9',25,noite?'#2c4274':'#f1e8da',60,noite?'#3a5496':'#fffaf0'],'fill-extrusion-height':['*',1.25,['get','h']],'fill-extrusion-opacity':.93,'fill-extrusion-vertical-gradient':true});
  const dropBloco=k=>{const id='p'+k;if(m.getLayer(id))m.removeLayer(id);if(m.getSource(id))m.removeSource(id);blocos.delete(k)};
  // onde há blocos nossos, os prédios do mapa de base saem de cena (senão ficariam dois no mesmo lugar)
  const base=()=>{if(m.getLayer('predio3d'))m.setLayoutProperty('predio3d','visibility',[...blocos.values()].some(n=>n>0)?'none':'visible')};
  function predios(){
    const c=m.getCenter(),b=m.getBearing()*Math.PI/180;
    // os blocos à volta e um passo à frente, para onde a câmera olha
    const want=new Set();for(const [la,lo] of [[c.lat,c.lng],[c.lat+Math.cos(b)*.008,c.lng+Math.sin(b)*.0087]]){const [x,y]=pTile(la,lo);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)want.add((x+i)+'-'+(y+j))}
    for(const k of [...blocos.keys()])if(!want.has(k)&&blocos.get(k)>=0)dropBloco(k);
    for(const k of want){
      if(blocos.has(k)||[...blocos.values()].filter(n=>n<0).length>=3)continue;
      blocos.set(k,-1);const [x,y]=k.split('-').map(Number);
      pFetch(k).then(txt=>{
        if(dead||!blocos.has(k))return;const f=txt?pDecode(txt,x,y):[],id='p'+k;
        if(f.length&&!m.getSource(id)){m.addSource(id,{type:'geojson',data:{type:'FeatureCollection',features:f},tolerance:.6});m.addLayer({id,type:'fill-extrusion',source:id,paint:cor()},m.getLayer('brilho')?'brilho':undefined)}
        blocos.set(k,f.length);base();
      }).catch(()=>{if(!dead)setTimeout(()=>{if(blocos.get(k)===-1)blocos.delete(k)},15000)});
    }
    base();
  }
  const layers=()=>{ // traçados por cima do mapa 3D
    if(m.getSource('jogo'))return;
    m.addSource('jogo',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    const cap={'line-cap':'round','line-join':'round'},g=['get','g'],line=(id,filter,paint,layout=cap)=>m.addLayer({id,type:'line',source:'jogo',filter,layout,paint});
    line('brilho',['==',g,'eg'],{'line-color':['get','c'],'line-width':28,'line-blur':14,'line-opacity':.75});
    line('linha',['any',['==',g,'eg'],['==',g,'l']],{'line-color':['get','c'],'line-width':['get','w'],'line-opacity':['get','o']});
    line('tracejada',['==',g,'d'],{'line-color':['get','c'],'line-width':['get','w'],'line-opacity':['get','o'],'line-dasharray':[1.6,1.2]},{'line-join':'round'});
    m.addLayer({id:'ponto',type:'circle',source:'jogo',filter:['==',g,'p'],paint:{'circle-color':['get','c'],'circle-radius':['get','w'],'circle-stroke-width':3,'circle-stroke-color':'#fff','circle-pitch-alignment':'map'}});
    sig='';
  };
  m.on('style.load',()=>{blocos.clear();lastBlocos=0;layers()});
  // só assume a tela quando o mapa 3D recebeu blocos de verdade: sem eles ficaria um vazio no lugar do mapa plano
  let bloco=false,carregado=false;
  const assumir=()=>{if(dead||ready||!bloco||!carregado)return;ready=true;clearTimeout(slow);layers();onReady();raf=requestAnimationFrame(frame)};
  m.on('sourcedata',e=>{if(e.tile&&e.sourceId==='v'&&e.tile.state==='loaded'){bloco=true;assumir()}});
  m.once('load',()=>{carregado=true;assumir()});
  function shapes(){
    const f=[];
    lmap.eachLayer(l=>{
      const o=l.options||{};
      if(l instanceof L.CircleMarker){const p=l.getLatLng();f.push({type:'Feature',properties:{g:'p',c:o.fillColor||o.color||'#fff',w:o.radius||6},geometry:{type:'Point',coordinates:[p.lng,p.lat]}})}
      else if(l instanceof L.Polyline&&!(l instanceof L.Polygon)){
        const ll=l.getLatLngs(),parts=ll.length&&Array.isArray(ll[0])?ll:[ll],eg=o.className==='eg';
        for(const s of parts)if(s.length>1)f.push({type:'Feature',properties:{g:eg?'eg':o.dashArray?'d':'l',c:o.color||'#38d6ff',w:(o.weight||3)*(eg?1:1.25),o:o.opacity==null?1:o.opacity},geometry:{type:'LineString',coordinates:s.map(p=>[p.lng,p.lat])}});
      }
    });
    const k=f.map(x=>{const c=x.geometry.coordinates,e=Array.isArray(c[0])?c[c.length-1]:c;return x.properties.g+x.properties.c+c.length+':'+e[0]+','+e[1]}).join('|');
    if(k!==sig&&m.getSource('jogo')){sig=k;m.getSource('jogo').setData({type:'FeatureCollection',features:f})}
  }
  // carrinhos, radares e brilhos: o próprio desenho muda de casa, e o app continua mexendo nele como antes
  function markers(){
    const seen=new Set();
    lmap.eachLayer(l=>{
      if(!(l instanceof L.Marker)||!l._icon)return;seen.add(l);const icon=l._icon;let r=marks.get(l);
      if(r&&r.icon!==icon){drop(l,r);r=null}
      if(!r){
        const w=document.createElement('div');w.className=`m3 ${icon.className.replace(/leaflet-\S+/g,'')}`;w.style.width=icon.style.width;w.style.height=icon.style.height;
        let nodes;
        if(icon.tagName==='IMG'){const i=document.createElement('img');i.src=icon.src;i.alt='';i.style.width=i.style.height='100%';w.appendChild(i);nodes=null}
        else{nodes=[...icon.childNodes];w.append(...nodes)}
        const flat=!!w.querySelector('.gh-car')||icon.tagName==='IMG';
        const mk=new ml.Marker({element:w,rotationAlignment:flat?'map':'viewport',pitchAlignment:flat?'map':'viewport'}).setLngLat([l.getLatLng().lng,l.getLatLng().lat]).addTo(m);
        marks.set(l,r={icon,nodes,mk,box:w,href:'',vol:null});
      }else{const p=l.getLatLng();r.mk.setLngLat([p.lng,p.lat])}
      lift(r);
    });
    for(const [l,r] of marks)if(!seen.has(l))drop(l,r);
  }
  // a pilha acompanha o desenho (troca de modelo ou cor) e o rumo que o app grava no .gh-car
  function lift(r){
    const car=r.box.querySelector('.gh-car'),svg=car&&car.querySelector('svg'),img=svg&&svg.querySelector(':scope>image:not(.gc-fire)');
    if(!img)return;const href=img.getAttribute('href'),sc=r.box.querySelector('.gh,.tf');
    if(r.href!==href){if(r.vol)r.vol.remove();r.href=href;r.vol=volume(r.box,href,+svg.getAttribute('width'),+svg.getAttribute('height'),!!r.box.querySelector('.tf'));r.turn=null}
    const turn=car.style.transform||'',scale=sc&&sc.classList.contains('me')?1.5:1.25;
    if(r.turn!==turn){r.turn=turn;r.vol.style.transform=`${turn} scale3d(${scale},${scale},${scale})`}
    r.vol.hidden=!!(sc&&sc.hidden);
  }
  function drop(l,r){if(r.vol)r.vol.remove();r.mk.remove();if(r.nodes)r.icon.append(...r.nodes);marks.delete(l)}
  function camera(dt){
    const s=state(),p=s.pos,k=1-Math.pow(.02,dt); // aproxima suavemente, igual em qualquer taxa de quadros
    let t;
    if(s.follow&&p){
      if(Number.isFinite(s.head))bearing=s.head;
      const slower=Math.min(1,Math.max(0,((s.speed||0)-40)/80)); // quanto mais rápido, mais longe a câmera
      t={lng:p[1],lat:p[0],z:lmap.getZoom()+ZOOM_EXTRA-.7*slower,b:bearing,pitch:PITCH,top:.42};
    }else{const c=lmap.getCenter();t={lng:c.lng,lat:c.lat,z:lmap.getZoom()-1,b:0,pitch:30,top:0}}
    if(!cam||Math.abs(cam.lng-t.lng)+Math.abs(cam.lat-t.lat)>.02)cam={...t};
    else{cam.lng+=(t.lng-cam.lng)*k;cam.lat+=(t.lat-cam.lat)*k;cam.z+=(t.z-cam.z)*k;cam.pitch+=(t.pitch-cam.pitch)*k;cam.top+=(t.top-cam.top)*k;cam.b+=((((t.b-cam.b)%360)+540)%360-180)*k}
    m.jumpTo({center:[cam.lng,cam.lat],zoom:cam.z,bearing:cam.b,pitch:cam.pitch,padding:{top:Math.round(el.clientHeight*cam.top),bottom:0,left:0,right:0}});
  }
  function frame(now){
    if(dead)return;raf=requestAnimationFrame(frame);
    if(document.hidden||now-last<30)return;const dt=Math.min(.5,(now-(last||now))/1000);last=now;
    markers();if(now-lastShapes>180){lastShapes=now;shapes()}camera(dt||.033);if(now-lastBlocos>700){lastBlocos=now;predios()}
  }
  const ro=new ResizeObserver(()=>{if(!dead)m.resize()});ro.observe(el);
  const api={
    setNight(n){n=!!n;if(n===noite||dead)return;noite=n;m.setStyle(window.GFMap.style(n,true),{diff:false})},
    get ready(){return ready},map:m,
    stop(){if(dead)return;dead=true;clearTimeout(slow);cancelAnimationFrame(raf);ro.disconnect();for(const [l,r] of marks)drop(l,r);try{m.remove()}catch(e){}el.remove()},
  };
  return api;
}
window.GF3D={start};
})();
