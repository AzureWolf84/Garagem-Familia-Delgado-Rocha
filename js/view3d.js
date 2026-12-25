// Vista 3D da corrida: câmera atrás do carro, prédios em pé. O mapa Leaflet continua sendo o dono de tudo (carros, rotas,
// radares, linhas de cura); esta camada só desenha a mesma corrida em 3D. Ao fechar, cada desenho volta para o lugar.
(()=>{'use strict';
const PITCH=62,ZOOM_EXTRA=1;
// câmeras à escolha: inclinação, aproximação em relação ao zoom do mapa plano e quanto o carro desce na tela
const CAMS={normal:{pitch:PITCH,z:0,top:.42},atras:{pitch:74,z:2.4,top:.5},pista:{pitch:79,z:3.4,top:.44},alta:{pitch:34,z:-.6,top:.2}};
// gestos do próprio mapa: arrastar, pinça (aproxima e gira) e dois dedos para inclinar
// --- texturas (4.14.0): fotos em tex/ (geradas no Figma); a versão da noite é escurecida aqui, com algumas janelas acesas
const FOTOS={},NOMES_TX=['casas','fachada','vidro','asfalto']; // a ordem das três primeiras é a da altura do prédio
function foto(n,pronta){
  let f=FOTOS[n];
  if(!f){f=FOTOS[n]=new Image();f.src=`tex/${n}.webp`}
  if(f.complete&&f.naturalWidth)return f;
  f.addEventListener('load',pronta,{once:true});return null;
}
const acaso=s=>()=>(s=(s*16807)%2147483647)/2147483647; // sempre o mesmo desenho
function desenho(img,noite,pinta){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,128,128);
  if(noite){x.globalCompositeOperation='multiply';x.fillStyle='#2b3a66';x.fillRect(0,0,128,128);x.globalCompositeOperation='source-over'}
  if(pinta)pinta(x);return x.getImageData(0,0,128,128)}
const fachada=(img,noite,i)=>desenho(img,noite,noite&&(x=>{const r=acaso(31+i);x.globalCompositeOperation='screen';
  for(let j=0;j<4;j++)for(let k=0;k<4;k++)if(r()<(i?.35:.2)){x.fillStyle=r()<.8?'rgba(255,200,90,.75)':'rgba(190,225,255,.6)';x.fillRect(k*32+7,j*32+8,18,16)}}));
const asfalto=(img,noite,meio)=>desenho(img,noite,x=>{x.fillStyle=noite?'#8894b0':'#e9e9e4';x.fillRect(0,6,128,5);x.fillRect(0,117,128,5);
  if(meio){x.fillStyle=meio;x.fillRect(16,61,64,6)}});
const porAltura=(prop,n)=>['step',['coalesce',['get',prop],7],`tx-${n}-0`,10,`tx-${n}-1`,25,`tx-${n}-2`];
const VIAS_TX=[['via-menor',''],['via-terciaria',''],['via-secundaria','m'],['via-primaria','m'],['via-rodovia','m']];
// carro visto de traseira, para a câmera Pista (desenho próprio, na cor escolhida)
const TRASEIRA='<svg viewBox="0 0 200 112" aria-hidden="true"><ellipse cx="100" cy="102" rx="96" ry="9" fill="#000" opacity=".35"/><g fill="#14161c"><rect x="10" y="62" width="36" height="40" rx="7"/><rect x="154" y="62" width="36" height="40" rx="7"/></g><path d="M52 40 68 12Q71 8 78 8h44q7 0 10 4l16 28z" fill="var(--gc)"/><path d="M62 40 74 18h52l12 22z" fill="#152033"/><path d="M70 36 78 22h16L84 36z" fill="#fff" opacity=".18"/><path d="M14 56Q18 40 40 38h120q22 2 26 18l2 28q0 8-10 8H22q-10 0-10-8z" fill="var(--gc)"/><path d="M14 72h172l1 12q0 8-10 8H23q-10 0-10-8z" fill="#000" opacity=".28"/><path d="M26 30h148l4 9H22z" fill="var(--gc)"/><path d="M26 30h148l4 9H22z" fill="#000" opacity=".25"/><g class="lz" fill="#e0242c"><rect x="24" y="52" width="48" height="14" rx="4"/><rect x="128" y="52" width="48" height="14" rx="4"/></g><g fill="#ffb3a0" opacity=".8"><rect x="28" y="55" width="12" height="4"/><rect x="160" y="55" width="12" height="4"/></g><rect x="80" y="54" width="40" height="17" rx="3" fill="#f4f6fa"/><rect x="84" y="59" width="32" height="6" fill="#39415a"/><g fill="#0b0c10"><rect x="48" y="82" width="22" height="9" rx="4"/><rect x="130" y="82" width="22" height="9" rx="4"/></g></svg>';
// largura das pistas em metros: o carro e a rua passam a usar a mesma régua
const LARGURA={menor:8,terciaria:11,secundaria:13,primaria:16,rodovia:22},CARRO_M=5.6,TRASEIRA_M=2.7;
const mpp=(lat,z)=>78271.517*Math.cos(lat*Math.PI/180)/2**z; // metros por pixel no centro
function ruasEmMetros(m){
  const lat=m.getCenter().lat,w=x=>['interpolate',['exponential',2],['zoom'],14,x/mpp(lat,14),22,x/mpp(lat,22)];
  for(const [id,x] of Object.entries(LARGURA)){
    if(m.getLayer('via-'+id))m.setPaintProperty('via-'+id,'line-width',w(x));
    if(m.getLayer('borda-'+id))m.setPaintProperty('borda-'+id,'line-width',w(x+1.6));
    if(m.getLayer('brilho-'+id))m.setPaintProperty('brilho-'+id,'line-width',w(x+3));
  }
}
// o ponto está escondido? Traça a linha da câmera até o carro e vê se algum prédio entra na frente
function tapado(cam,p,predios){
  const [cx,cy,alt]=cam,[x,y]=p,dx=x-cx,dy=y-cy,x0=Math.min(cx,x),x1=Math.max(cx,x),y0=Math.min(cy,y),y1=Math.max(cy,y);
  for(const b of predios){
    if(b.x1<x0||b.x0>x1||b.y1<y0||b.y0>y1)continue;
    const r=b.r;let ultimo=-1;
    for(let i=1;i<r.length;i++){
      const ax=r[i-1][0],ay=r[i-1][1],ex=r[i][0]-ax,ey=r[i][1]-ay,d=dx*ey-dy*ex;if(!d)continue;
      const t=((ax-cx)*ey-(ay-cy)*ex)/d,u=((ax-cx)*dy-(ay-cy)*dx)/d;
      if(u>=0&&u<=1&&t>0&&t<.985&&t>ultimo)ultimo=t; // o ponto mais baixo da linha dentro do prédio é a saída
    }
    if(ultimo>0&&alt+(1-alt)*ultimo<b.h)return true;
  }
  return false;
}
// Vistas de vários ângulos (4.14.0): um atlas vermelho por modelo, 3×3 quadros de 256 px, repintado no aparelho na cor escolhida.
// Ordem dos quadros: -135°, -90°, -45°, 0° (de trás), traseira baixa, 45°, 90°, 135°, 180° (de frente). Os números são [largura, altura] do carro.
const VISTAS={r0:[[241,189],[250,78],[237,166],[162,187],[192,123],[236,166],[249,78],[241,189],[171,215]],r1:[[235,182],[250,94],[236,153],[159,149],[191,144],[236,154],[249,94],[235,182],[180,196]],r2:[[239,212],[250,99],[239,189],[169,187],[204,135],[235,187],[250,100],[240,212],[175,201]],r3:[[242,163],[250,107],[241,156],[137,152],[173,163],[240,156],[249,107],[243,162],[138,166]],r4:[[240,155],[250,74],[240,147],[161,137],[161,99],[239,147],[250,74],[240,155],[148,153]],r5:[[250,166],[248,63],[243,130],[158,124],[137,124],[240,130],[249,63],[249,166],[146,143]],r6:[[242,192],[250,128],[238,171],[142,167],[142,167],[238,171],[249,128],[242,192],[180,191]],r7:[[240,112],[250,76],[243,108],[136,100],[138,91],[243,108],[250,76],[240,112],[158,113]],r8:[[245,175],[248,77],[250,150],[189,153],[238,111],[250,150],[248,77],[245,175],[158,196]]};
const QUADRO=256,ANGULO={'-135':0,'-90':1,'-45':2,0:3,45:5,90:6,135:7,180:8},TINTA=[null,[101,165,255],[255,225,101],[96,215,165],[254,175,100],[188,143,255],[249,251,254],[62,68,78]];
const atlas=new Map(); // "r0-3" -> canvas já pintado (null enquanto carrega)
function pintado(modelo,cor){
  const k=modelo+'-'+cor;if(atlas.has(k))return atlas.get(k);
  atlas.set(k,null);const img=new Image();
  img.onload=()=>{
    const c=document.createElement('canvas');c.width=c.height=QUADRO*3;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
    const t=TINTA[cor];
    if(t){const d=g.getImageData(0,0,c.width,c.height),p=d.data;
      // só a pintura vermelha muda: o branco do brilho fica, e o resto da cor vira a tinta escolhida
      for(let i=0;i<p.length;i+=4){const r=p[i],v=p[i+1],b=p[i+2],w=Math.min(v,b),q=r-w;if(!p[i+3]||q<18||q<r*.18||v-b>q*.3||b-v>q*.3)continue;for(let j=0;j<3;j++)p[i+j]=Math.min(255,w*.8+q*t[j]/240)}
      g.putImageData(d,0,0)}
    atlas.set(k,c);
  };
  img.onerror=()=>atlas.delete(k);img.src=`cars/v/${modelo}.webp`;
  return null;
}
// céu acima do horizonte (aparece nas câmeras baixas)
const ceu=n=>n?'linear-gradient(#030816,#0d1b3d 35%,#27406e 55%)':'linear-gradient(#5aa9ee,#a9d6fb 30%,#e4f2ff 55%)';
const GESTOS=['dragPan','touchZoomRotate','touchPitch'],NUNCA=['dragRotate','scrollZoom','boxZoom','keyboard','doubleClickZoom'];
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
  // reflexo dos postes: um brilho recortado no formato do próprio carro, logo acima do teto
  const brilho=document.createElement('b');brilho.className='reflexo';brilho.style.webkitMaskImage=brilho.style.maskImage=`url(${href})`;brilho.style.transform=`translateZ(${(alto*(ABERTOS.test(href)?1.04:1.8)).toFixed(1)}px)`;v.appendChild(brilho);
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
// --- postes de rua (só à noite): posições tiradas do traçado das ruas do próprio mapa, um a cada 34 m, alternando os lados
const PASSO=34,VIAS=['motorway','trunk','primary','secondary','tertiary','minor'];
const M_LAT=110540,mLon=lat=>111320*Math.cos(lat*Math.PI/180);
function postesDe(features,c,raio){
  const out=[],usados=new Set(),kx=mLon(c[1]),ky=M_LAT,cel=(x,y)=>Math.round(x/22)+','+Math.round(y/22);
  for(const f of features){
    if(!VIAS.includes(f.properties.class)||out.length>=170)continue;
    const g=f.geometry,linhas=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[],lado0=f.properties.class==='minor'?5:8;
    for(const l of linhas){
      let resta=PASSO/2,lado=1;
      for(let i=1;i<l.length;i++){
        const ax=(l[i-1][0]-c[0])*kx,ay=(l[i-1][1]-c[1])*ky,dx=(l[i][0]-c[0])*kx-ax,dy=(l[i][1]-c[1])*ky-ay,len=Math.hypot(dx,dy);
        let s=resta;
        for(;s<len&&out.length<170;s+=PASSO){
          const x=ax+dx*s/len,y=ay+dy*s/len,px=x-dy/len*lado0*lado,py=y+dx/len*lado0*lado,k=cel(px,py);lado=-lado;
          if(Math.hypot(x,y)>raio||usados.has(k))continue;usados.add(k);
          out.push({x:px,y:py,lon:c[0]+px/kx,lat:c[1]+py/ky});
        }
        resta=s-len;
      }
    }
  }
  return out;
}
const quadrado=(p,m,h,b,cor)=>{const dx=m/2/mLon(p.lat),dy=m/2/M_LAT;return {type:'Feature',properties:{h,b,cor},geometry:{type:'Polygon',coordinates:[[[p.lon-dx,p.lat-dy],[p.lon+dx,p.lat-dy],[p.lon+dx,p.lat+dy],[p.lon-dx,p.lat+dy],[p.lon-dx,p.lat-dy]]]}}};
function start(L,lmap,{host,night,state,onReady,onFail,onLivre,onVolta}){
  let postes=[],postesEm=null,lastPostes=0;
  const ml=window.maplibregl,el=document.createElement('div');el.className='ta-3d';el.style.background=ceu(!!night);host.after(el);
  ml.setWorkerUrl('js/vendor/maplibre-gl-csp-worker.js');
  let ready=false,dead=false,erros=0,raf=0,last=0,lastShapes=0,sig='',noite=!!night,cam=null,bearing=0;
  const marks=new Map();
  const c0=lmap.getCenter();
  let m;
  try{m=new ml.Map({container:el,style:window.GFMap.style(noite,true),center:[c0.lng,c0.lat],zoom:lmap.getZoom()+ZOOM_EXTRA-1,pitch:PITCH,maxPitch:82,interactive:true,attributionControl:false,fadeDuration:0,pixelRatio:Math.min(window.devicePixelRatio||1,2)})}
  catch(e){el.remove();onFail();return null}
  // toque livre (4.12.0): só com o carro parado. Enquanto há dedo na tela a câmera não mexe, senão ela interromperia o gesto
  let livre=false,tocando=false,solto=false,zPlano=lmap.getZoom();
  [...GESTOS,...NUNCA].forEach(h=>m[h].disable());
  const gestos=on=>{if(on===solto)return;solto=on;tocando=false;GESTOS.forEach(h=>m[h][on?'enable':'disable']())};
  for(const e of ['touchstart','mousedown'])el.addEventListener(e,()=>{if(solto)tocando=true},{capture:true,passive:true});
  const soltou=e=>{if(!e.touches||!e.touches.length)tocando=false};
  for(const e of ['touchend','touchcancel','mouseup'])window.addEventListener(e,soltou,{capture:true,passive:true});
  m.on('movestart',e=>{if(e.originalEvent&&solto&&!livre){livre=true;if(onLivre)onLivre()}});
  const fail=()=>{if(dead||ready)return;api.stop();onFail()};
  const slow=setTimeout(fail,45000); // em dados móveis a primeira carga (biblioteca e blocos) pode demorar
  m.on('error',()=>{if(!ready&&++erros>=3)setTimeout(fail,0)});
  const blocos=new Map(); // "x-y" -> número de prédios (ou -1 enquanto carrega)
  let lastBlocos=0;
  let baixa='',tex=false,vestido=null;
  const predioIds=()=>['predio3d',...[...blocos.keys()].map(k=>'p'+k)].filter(id=>m.getLayer(id));
  function vidro(){const c=state().cam,b=c==='atras'||c==='pista'?c:'';if(b===baixa)return;baixa=b;semPostes()}
  function semPostes(){if(m.getLayer('poste'))m.setLayoutProperty('poste','visibility',baixa==='pista'?'none':'visible')}
  // devolve falso enquanto alguma foto ainda não chegou; quando chegar, veste de novo
  function imagens(){
    const de=()=>{if(!dead&&tex&&ready)texturas()},f=NOMES_TX.map(n=>foto(n,de));if(f.includes(null))return false;
    const poe=(id,img)=>{if(m.hasImage(id))m.updateImage(id,img());else m.addImage(id,img(),{pixelRatio:2})};
    if(vestido===noite&&m.hasImage('tx-via'))return true;vestido=noite;
    for(let i=0;i<3;i++)for(const g of ['r','h'])poe(`tx-${g}-${i}`,()=>fachada(f[i],noite,i));
    poe('tx-via',()=>asfalto(f[3],noite,''));poe('tx-viam',()=>asfalto(f[3],noite,'#ffd24a'));
    return true;
  }
  // laje lisa em cima de cada prédio: a textura da fachada não vai para o telhado
  function laje(id){
    const l=m.getLayer(id),t='teto-'+id;
    if(!tex||!l){if(m.getLayer(t))m.removeLayer(t);return}
    const h=id==='predio3d'?['*',1.25,['max',['coalesce',['get','render_height'],7],6]]:['*',1.25,['get','h']];
    if(!m.getLayer(t))m.addLayer({id:t,type:'fill-extrusion',source:l.source,...(id==='predio3d'?{'source-layer':'building',minzoom:l.minzoom||14}:{}),paint:{'fill-extrusion-color':noite?'#222c48':'#b9b2a6','fill-extrusion-base':h,'fill-extrusion-height':['+',h,.6],'fill-extrusion-vertical-gradient':false}},m.getLayer('brilho')?'brilho':undefined);
    m.setLayoutProperty(t,'visibility',m.getLayoutProperty(id,'visibility')||'visible');
  }
  function texturas(){
    if(tex&&!imagens())return;
    for(const id of predioIds()){m.setPaintProperty(id,'fill-extrusion-pattern',tex?porAltura(id==='predio3d'?'render_height':'h',id==='predio3d'?'r':'h'):undefined);laje(id)}
    for(const [id,k] of VIAS_TX)if(m.getLayer(id))m.setPaintProperty(id,'line-pattern',tex?'tx-via'+k:undefined);
    if(m.getLayer('faixa'))m.setLayoutProperty('faixa','visibility',tex?'none':'visible');
  }
  function veste(){const t=state().tex===true;if(t===tex)return;tex=t;texturas()}
  const cor=()=>({'fill-extrusion-color':['interpolate',['linear'],['get','h'],3,noite?'#182545':'#d9ccb8',10,noite?'#22335c':'#e8ddc9',25,noite?'#2c4274':'#f1e8da',60,noite?'#3a5496':'#fffaf0'],'fill-extrusion-height':['*',1.25,['get','h']],'fill-extrusion-opacity':1,'fill-extrusion-vertical-gradient':true});
  let formas=new Map(),volta=[],voltaEm=0; // contornos com altura, em graus
  const contorno=(r,h)=>{let x0=r[0][0],x1=x0,y0=r[0][1],y1=y0;for(const [x,y] of r){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return {r,h,x0,x1,y0,y1}};
  // prédios perto da câmera, já em metros em torno do centro (refeito 2 vezes por segundo)
  function cerca(now){
    if(now-voltaEm<500)return volta;voltaEm=now;
    const c=m.getCenter(),kx=mLon(c.lat),ky=M_LAT,lim=420;
    let lista=[...formas.values()].flat();
    if(!lista.length&&m.getSource('v'))lista=m.querySourceFeatures('v',{sourceLayer:'building'}).filter(f=>f.geometry.type==='Polygon').map(f=>contorno(f.geometry.coordinates[0],Math.max(+f.properties.render_height||7,6)));
    volta={c:[c.lng,c.lat],kx,ky,l:[]};
    for(const b of lista){const x0=(b.x0-c.lng)*kx,x1=(b.x1-c.lng)*kx,y0=(b.y0-c.lat)*ky,y1=(b.y1-c.lat)*ky;
      if(x1<-lim||x0>lim||y1<-lim||y0>lim)continue;
      volta.l.push({x0,x1,y0,y1,h:b.h*1.25,r:b.r.map(([x,y])=>[(x-c.lng)*kx,(y-c.lat)*ky])})}
    return volta;
  }
  // tamanho real e visão: cada carro é escalado pela distância até a câmera, e some se um prédio estiver na frente
  function ajusta(now){
    const v=cerca(now);if(!v.c)return;
    const c=m.getCenter(),b=m.getBearing()*Math.PI/180,pi=m.getPitch()*Math.PI/180,d=1.5*el.clientHeight*mpp(c.lat,m.getZoom()); // distância da câmera ao centro
    const ox=(c.lng-v.c[0])*v.kx-Math.sin(b)*d*Math.sin(pi),oy=(c.lat-v.c[1])*v.ky-Math.cos(b)*d*Math.sin(pi),olho=[ox,oy,d*Math.cos(pi)];
    for(const r of marks.values()){
      if(!r.vol)continue;
      const ll=r.mk.getLngLat(),x=(ll.lng-v.c[0])*v.kx,y=(ll.lat-v.c[1])*v.ky,meu=!!r.box.querySelector('.gh.me');
      // pixels por metro no lugar do carro: mede 4 m atravessados em relação à câmera
      const a=m.project([ll.lng-Math.cos(b)*2/mLon(ll.lat),ll.lat+Math.sin(b)*2/M_LAT]),z=m.project([ll.lng+Math.cos(b)*2/mLon(ll.lat),ll.lat-Math.sin(b)*2/M_LAT]);
      const ppm=Math.hypot(z.x-a.x,z.y-a.y)/4,fundo=((x-ox)*Math.sin(b)+(y-oy)*Math.cos(b));
      const px=Math.max(meu?38:12,Math.min(ppm*CARRO_M,el.clientHeight*.3)),esc=px/(r.alt||50);
      if(!(Math.abs(esc-r.esc)<.01)){r.esc=esc;r.vol.style.transform=`${r.turn||''} scale3d(${esc},${esc},${esc})`}
      const some=!meu&&(fundo<=2||tapado(olho,[x,y],v.l));
      r.mk.getElement().style.display=some?'none':'';
      r.some=some;r.tam=px;vista(r,ll,meu,c.lat);
    }
  }
  // com a câmera inclinada, o carro que tem vistas vira um desenho em pé, escolhido pelo ângulo entre o rumo dele e o da câmera
  function vista(r,ll,meu){
    const id=(r.href||'').match(/cars\/([rt]\d)-(\d)/),dados=id&&VISTAS[id[1]],sc=r.box.querySelector('.gh,.tf'),pitch=m.getPitch();
    const folha=dados&&pitch>=50&&!r.some&&!r.vol.hidden&&!(sc&&sc.hidden)&&pintado(id[1],+id[2]);
    r.box.classList.toggle('com-vista',!!folha);
    if(!folha){if(r.pe)r.pe.hidden=true;return}
    if(!r.pe){r.pe=document.createElement('canvas');r.pe.className='ta-vista';r.pe.width=r.pe.height=QUADRO;el.appendChild(r.pe)}
    const rel=((((Number.isFinite(r.graus)?r.graus:0)-m.getBearing())%360)+540)%360-180;
    let ang=Math.round(rel/45)*45;if(ang===-180)ang=180;
    const q=ang===0&&pitch>=68?4:ANGULO[ang],chave=id[1]+id[2]+':'+q;
    if(r.pe.dataset.v!==chave){r.pe.dataset.v=chave;const g=r.pe.getContext('2d');g.clearRect(0,0,QUADRO,QUADRO);g.drawImage(folha,(q%3)*QUADRO,Math.floor(q/3)*QUADRO,QUADRO,QUADRO,0,0,QUADRO,QUADRO)}
    // largura na tela pela geometria: comprimento visto de lado, menos da metade disso visto de trás ou de frente
    const [w,h]=dados[q],a=ang*Math.PI/180,larg=r.tam*(Math.abs(Math.sin(a))+.48*Math.abs(Math.cos(a))),e=larg/w,p=m.project(ll);
    r.pe.hidden=false;r.pe.style.width=r.pe.style.height=(QUADRO*e).toFixed(1)+'px';
    r.pe.style.transform=`translate(${(p.x-QUADRO*e/2).toFixed(1)}px,${(p.y-QUADRO*e+h*e*.22).toFixed(1)}px)`;
    r.pe.style.zIndex=meu?2:1;
    r.pe.classList.toggle('freio',!!(sc&&sc.classList.contains('brake')));
  }
  const dropBloco=k=>{formas.delete(k);const id='p'+k;if(m.getLayer('teto-'+id))m.removeLayer('teto-'+id);if(m.getLayer(id))m.removeLayer(id);if(m.getSource(id))m.removeSource(id);blocos.delete(k)};
  // onde há blocos nossos, os prédios do mapa de base saem de cena (senão ficariam dois no mesmo lugar)
  const base=()=>{const v=[...blocos.values()].some(n=>n>0)?'none':'visible';for(const id of ['predio3d','teto-predio3d'])if(m.getLayer(id))m.setLayoutProperty(id,'visibility',v)};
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
        if(f.length&&!m.getSource(id)){m.addSource(id,{type:'geojson',data:{type:'FeatureCollection',features:f},tolerance:.6});m.addLayer({id,type:'fill-extrusion',source:id,paint:cor()},m.getLayer('brilho')?'brilho':undefined);if(tex&&m.hasImage('tx-h-0')){m.setPaintProperty(id,'fill-extrusion-pattern',porAltura('h','h'));laje(id)}}
        if(f.length)formas.set(k,f.map(x=>contorno(x.geometry.coordinates[0],x.properties.h)));voltaEm=0;
        blocos.set(k,f.length);base();
      }).catch(()=>{if(!dead)setTimeout(()=>{if(blocos.get(k)===-1)blocos.delete(k)},15000)});
    }
    base();
  }
  function luzDasRuas(){
    if(!noite||!m.getSource('postes'))return;
    const c=m.getCenter(),centro=[c.lng,c.lat];
    if(postesEm&&postes.length&&Math.hypot((c.lng-postesEm[0])*mLon(c.lat),(c.lat-postesEm[1])*M_LAT)<60)return;
    const vias=m.querySourceFeatures('v',{sourceLayer:'transportation'});if(!vias.length)return;
    postes=postesDe(vias,centro,330);postesEm=centro;
    const fc=f=>({type:'FeatureCollection',features:f});
    m.getSource('pocas').setData(fc(postes.map(p=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:[p.lon,p.lat]}}))));
    m.getSource('postes').setData(fc(postes.flatMap(p=>[quadrado(p,.45,8,0,'#3b4668'),quadrado(p,2,9,7.8,'#fff6c8')])));
  }
  function criaPostes(){
    const vazio={type:'FeatureCollection',features:[]};
    m.addSource('pocas',{type:'geojson',data:vazio});m.addSource('postes',{type:'geojson',data:vazio});
    const raio=r=>['interpolate',['exponential',2],['zoom'],14,r/8,17,r,19,r*4],antes=m.getLayer('predio3d')?'predio3d':undefined;
    // duas manchas no asfalto: o clarão largo e o miolo mais forte, deitados junto com a rua
    for(const [id,r,cor,op,blur] of [['clarao',40,'#ffb347',.62,1],['miolo',17,'#ffedb8',.85,.75]])m.addLayer({id,type:'circle',source:'pocas',paint:{'circle-radius':raio(r),'circle-color':cor,'circle-opacity':op,'circle-blur':blur,'circle-pitch-alignment':'map','circle-pitch-scale':'map'}},antes);
    m.addLayer({id:'poste',type:'fill-extrusion',source:'postes',paint:{'fill-extrusion-color':['get','cor'],'fill-extrusion-height':['get','h'],'fill-extrusion-base':['get','b'],'fill-extrusion-vertical-gradient':false}});semPostes();
    postes=[];postesEm=null;
  }
  // o reflexo no carro vem do poste mais perto: mais forte quanto mais perto, no lado da carroceria voltado para ele
  function reflete(r,l){
    if(!r.vol)return;
    let melhor=null,d2=26*26;
    if(noite&&postes.length&&postesEm){
      const p=l.getLatLng(),x=(p.lng-postesEm[0])*mLon(postesEm[1]),y=(p.lat-postesEm[1])*M_LAT;
      for(const s of postes){const q=(s.x-x)**2+(s.y-y)**2;if(q<d2){d2=q;melhor=[s.x-x,s.y-y]}}
    }
    if(!melhor){if(r.luz){r.luz=0;r.vol.style.setProperty('--luz','0')}return}
    const rumo=Number.isFinite(r.graus)?r.graus:0,rel=Math.atan2(melhor[0],melhor[1])-rumo*Math.PI/180;
    r.luz=1-Math.sqrt(d2)/26;
    r.vol.style.setProperty('--luz',Math.min(1,r.luz*1.5).toFixed(2));
    r.vol.style.setProperty('--lx',(50+Math.sin(rel)*38).toFixed(0)+'%');r.vol.style.setProperty('--ly',(50-Math.cos(rel)*38).toFixed(0)+'%');
  }
  const layers=()=>{ // traçados por cima do mapa 3D
    if(m.getSource('jogo'))return;
    if(noite)criaPostes();
    m.addSource('jogo',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    const cap={'line-cap':'round','line-join':'round'},g=['get','g'],line=(id,filter,paint,layout=cap)=>m.addLayer({id,type:'line',source:'jogo',filter,layout,paint});
    line('brilho',['==',g,'eg'],{'line-color':['get','c'],'line-width':28,'line-blur':14,'line-opacity':.75});
    line('linha',['any',['==',g,'eg'],['==',g,'l']],{'line-color':['get','c'],'line-width':['get','w'],'line-opacity':['get','o']});
    line('tracejada',['==',g,'d'],{'line-color':['get','c'],'line-width':['get','w'],'line-opacity':['get','o'],'line-dasharray':[1.6,1.2]},{'line-join':'round'});
    m.addLayer({id:'ponto',type:'circle',source:'jogo',filter:['==',g,'p'],paint:{'circle-color':['get','c'],'circle-radius':['get','w'],'circle-stroke-width':3,'circle-stroke-color':'#fff','circle-pitch-alignment':'map'}});
    sig='';
  };
  m.on('style.load',()=>{blocos.clear();lastBlocos=0;layers();ruasEmMetros(m);if(m.getLayer('predio3d'))m.setPaintProperty('predio3d','fill-extrusion-opacity',1);formas=new Map();tex=false;vestido=null}); // o estilo novo vem sem as texturas: veste de novo
  // só assume a tela quando o mapa 3D recebeu blocos de verdade: sem eles ficaria um vazio no lugar do mapa plano
  let bloco=false,carregado=false;
  const assumir=()=>{if(dead||ready||!bloco||!carregado)return;ready=true;clearTimeout(slow);layers();ruasEmMetros(m);if(m.getLayer('predio3d'))m.setPaintProperty('predio3d','fill-extrusion-opacity',1);onReady();raf=requestAnimationFrame(frame)};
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
      lift(r);reflete(r,l);
    });
    for(const [l,r] of marks)if(!seen.has(l))drop(l,r);
  }
  // a pilha acompanha o desenho (troca de modelo ou cor) e o rumo que o app grava no .gh-car
  function lift(r){
    const car=r.box.querySelector('.gh-car'),svg=car&&car.querySelector('svg'),img=svg&&svg.querySelector(':scope>image:not(.gc-fire)');
    if(!img)return;const href=img.getAttribute('href'),sc=r.box.querySelector('.gh,.tf');
    if(r.href!==href){if(r.vol)r.vol.remove();r.href=href;r.vol=volume(r.box,href,+svg.getAttribute('width'),+svg.getAttribute('height'),!!r.box.querySelector('.tf'));r.turn=null}
    const turn=car.style.transform||'';r.alt=+svg.getAttribute('height');
    if(r.turn!==turn){r.turn=turn;r.graus=parseFloat((turn.match(/rotate\((-?[\d.]+)deg/)||[])[1]);r.esc=0}
    r.vol.hidden=!!(sc&&sc.hidden);
  }
  function drop(l,r){if(r.pe)r.pe.remove();if(r.vol)r.vol.remove();r.mk.remove();if(r.nodes)r.icon.append(...r.nodes);marks.delete(l)}
  const tras=document.createElement('div');tras.className='ta-tras';tras.hidden=true;tras.innerHTML=TRASEIRA;
  tras.style.cssText='position:absolute;left:0;top:0;pointer-events:none;z-index:3';el.appendChild(tras);
  function traseira(){
    const s=state(),on=s.cam==='pista'&&s.follow&&!livre;let meu=null;
    for(const r of marks.values()){const g=r.box.querySelector('.gh.me');if(g)meu={r,g}}
    if(meu&&meu.r.box.classList.contains('com-vista'))meu=null;
    for(const r of marks.values())r.box.style.visibility=on&&meu&&r===meu.r?'hidden':'';
    tras.hidden=!(on&&meu&&!meu.g.hidden);if(tras.hidden)return;
    const ll=meu.r.mk.getLngLat(),p=m.project(ll),br=m.getBearing()*Math.PI/180,a=m.project([ll.lng-Math.cos(br)*2/mLon(ll.lat),ll.lat+Math.sin(br)*2/M_LAT]),z=m.project([ll.lng+Math.cos(br)*2/mLon(ll.lat),ll.lat-Math.sin(br)*2/M_LAT]);
    const w=Math.max(60,Math.min(Math.hypot(z.x-a.x,z.y-a.y)/4*TRASEIRA_M,el.clientHeight*.34));
    tras.style.width=w+'px';tras.firstChild.style.cssText='display:block;width:100%';
    tras.style.transform=`translate(${(p.x-w/2).toFixed(1)}px,${(p.y-w*.4).toFixed(1)}px)`;
    tras.style.setProperty('--gc',getComputedStyle(meu.g).getPropertyValue('--gc')||'#e33');
    tras.querySelector('.lz').style.filter=meu.g.classList.contains('brake')?'brightness(1.6) drop-shadow(0 0 7px #ff3030)':noite?'drop-shadow(0 0 5px #ff3030)':'';
  }
  function camera(dt){
    const s=state(),p=s.pos,k=1-Math.pow(.02,dt); // aproxima suavemente, igual em qualquer taxa de quadros
    gestos(!!s.parado);
    const z=lmap.getZoom(),dz=z-zPlano;zPlano=z;
    if(livre){
      if(!s.follow&&!s.geral&&s.parado){if(dz)m.easeTo({zoom:m.getZoom()+dz,duration:200});return} // os botões + e − continuam valendo
      livre=false;if(!s.follow&&!s.geral&&onVolta)onVolta(); // o carro andou: volta a seguir
      const c=m.getCenter();cam={lng:c.lng,lat:c.lat,z:m.getZoom(),b:m.getBearing(),pitch:m.getPitch(),top:m.getPadding().top/(el.clientHeight||1)};
    }
    if(tocando)return;
    let t;
    if(s.follow&&p){
      if(Number.isFinite(s.head))bearing=s.head;
      const slower=Math.min(1,Math.max(0,((s.speed||0)-40)/80)); // quanto mais rápido, mais longe a câmera
      const cm=CAMS[s.cam]||CAMS.normal;
      t={lng:p[1],lat:p[0],z:z+ZOOM_EXTRA+cm.z-.7*slower,b:bearing,pitch:cm.pitch,top:cm.top};
    }else{const c=lmap.getCenter();t={lng:c.lng,lat:c.lat,z:lmap.getZoom()-1,b:0,pitch:30,top:0}}
    if(!cam||Math.abs(cam.lng-t.lng)+Math.abs(cam.lat-t.lat)>.02)cam={...t};
    else{cam.lng+=(t.lng-cam.lng)*k;cam.lat+=(t.lat-cam.lat)*k;cam.z+=(t.z-cam.z)*k;cam.pitch+=(t.pitch-cam.pitch)*k;cam.top+=(t.top-cam.top)*k;cam.b+=((((t.b-cam.b)%360)+540)%360-180)*k}
    m.jumpTo({center:[cam.lng,cam.lat],zoom:cam.z,bearing:cam.b,pitch:cam.pitch,padding:{top:Math.round(el.clientHeight*cam.top),bottom:0,left:0,right:0}});
  }
  function frame(now){
    if(dead)return;raf=requestAnimationFrame(frame);
    if(document.hidden||now-last<30)return;const dt=Math.min(.5,(now-(last||now))/1000);last=now;
    markers();if(now-lastShapes>180){lastShapes=now;shapes();vidro();veste()}camera(dt||.033);ajusta(now);traseira();if(now-lastBlocos>700){lastBlocos=now;predios()}if(now-lastPostes>900){lastPostes=now;luzDasRuas()}
  }
  const ro=new ResizeObserver(()=>{if(!dead)m.resize()});ro.observe(el);
  const api={
    setNight(n){n=!!n;if(n===noite||dead)return;noite=n;el.style.background=ceu(n);m.setStyle(window.GFMap.style(n,true),{diff:false})},
    get ready(){return ready},map:m,
    stop(){if(dead)return;dead=true;clearTimeout(slow);cancelAnimationFrame(raf);ro.disconnect();for(const e of ['touchend','touchcancel','mouseup'])window.removeEventListener(e,soltou,{capture:true});for(const [l,r] of marks)drop(l,r);try{m.remove()}catch(e){}el.remove()},
  };
  return api;
}
window.GF3D={start};
})();
