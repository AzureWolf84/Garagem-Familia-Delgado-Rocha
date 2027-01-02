// Mapa vetorial (OpenFreeMap, dados © OpenStreetMap) com dois desenhos próprios: dia e noite. Usado pelo app e pela página de quem assiste.
// Se o mapa vetorial não abrir (sem WebGL, sem a biblioteca ou servidor fora), cai para a imagem comum do OpenStreetMap.
(()=>{'use strict';
// o celular desenha o mapa em menos pontos que os da tela: quase não se nota e aquece bem menos
const NITIDEZ=()=>Math.min(window.devicePixelRatio||1,1.25);
const SRC='https://tiles.openfreemap.org/planet',GLYPHS='https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const OSM='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const PAL={
 day:{bg:'#eee9dc',land:'#e6e0d0',grass:'#b9e09a',wood:'#8fcb80',sand:'#f6e3a6',water:'#58bdf2',waterLine:'#2f9fe0',school:'#f3e3c8',hosp:'#f8d6d6',
  bld:'#d9ccb8',bldTop:'#f1e8da',bldLine:'#b5a48a',shadow:'rgba(90,70,40,.28)',rail:'#8d8d95',path:'#c9b48d',
  casing:'#a79a83',motor:'#ff8c2b',primary:'#ffc43d',secondary:'#ffe57a',minor:'#ffffff',mark:'#ffffff',text:'#2b2f3a',halo:'#ffffff',place:'#161a24',waterText:'#08508a'},
 night:{bg:'#0a1020',land:'#0d1428',grass:'#0f2a25',wood:'#0c231f',sand:'#2a2618',water:'#06224a',waterLine:'#1a5aa8',school:'#171a33',hosp:'#24162b',
  bld:'#182545',bldTop:'#22335c',bldLine:'#3d5a99',shadow:'rgba(0,0,0,.55)',rail:'#46507a',path:'#2c3a5c',
  casing:'#04070f',motor:'#ff5fa8',primary:'#ffb02e',secondary:'#38d6ff',minor:'#3a4f7d',mark:'#dfe9ff',text:'#e8f2ff',halo:'#060b18',place:'#ffffff',waterText:'#6fb4ff'}};
// 4.65.0: Neon (artes do Azure Drive 3D): cidade azul-escura em blocos, ruas apagadas com borda ciano fraca, céu roxo no horizonte
// 4.66.0: quadras em azul e verde-azulado, água mais clara para o brilho da margem aparecer
const NEON={bg:'#081030',land:'#0d1a40',grass:'#0b3036',wood:'#0a282d',sand:'#141c3c',water:'#0b2d6e',waterLine:'#4aa8ff',school:'#0d1434',hosp:'#0d1434',
  bld:'#161e44',bldTop:'#222c60',bldLine:'#3a4fa0',shadow:'rgba(0,0,0,.6)',rail:'#2a3570',path:'#1a2452',
  casing:'#1d5fd6',motor:'#1a2350',primary:'#1a2350',secondary:'#18204a',minor:'#151c42',mark:'#6fb8ff',text:'#8fb4ff',halo:'#050a1c',place:'#b9d4ff',waterText:'#4f8fff'};
// Natal (neve, vias vermelhas e verdes) e Ano Novo (noite de festa, vias douradas)
const FESTA={
 natal:{day:{bg:'#f4f8fb',land:'#e9f0f6',grass:'#cfe8d8',wood:'#3f9d68',water:'#9fd4f5',waterLine:'#5fb0e0',bld:'#f0d9d9',bldTop:'#ffffff',bldLine:'#c8102e',casing:'#8f1023',motor:'#c8102e',primary:'#e3354b',secondary:'#1f8a50',minor:'#ffffff',place:'#0b4a2c'},
  night:{bg:'#071a2a',land:'#0b2233',grass:'#0f3a2a',wood:'#135236',bld:'#173a4a',bldTop:'#e8f1f8',bldLine:'#ffd23f',motor:'#ff3d55',primary:'#ffd23f',secondary:'#35d07f',minor:'#46617d',place:'#ffe58a'}},
 anonovo:{day:{bg:'#f7f1df',land:'#efe6cc',bld:'#e3d3a6',bldTop:'#fff6d8',bldLine:'#a98412',casing:'#5a4300',motor:'#7b3fd0',primary:'#e0a800',secondary:'#ffd23f',minor:'#ffffff',place:'#3a1f6b'},
  night:{bg:'#07061a',land:'#0c0a26',water:'#0a1450',bld:'#231a52',bldTop:'#35267a',bldLine:'#ffd23f',motor:'#ff5fa8',primary:'#ffd23f',secondary:'#8f6bff',minor:'#4a3f86',place:'#ffe58a'}}};
const CEU={natal:{day:{'sky-color':'#8fc4ee','horizon-color':'#ffffff','fog-color':'#f2f7fb'},night:{'sky-color':'#04142a','horizon-color':'#1f6b52','fog-color':'#0b2233'}},
 anonovo:{day:{'sky-color':'#6f7fe0','horizon-color':'#ffe9a8','fog-color':'#f7f1df'},night:{'sky-color':'#05031a','horizon-color':'#7a3fa8','fog-color':'#140f38'}}};
// enfeites nas ruas, desenhados na hora (parados: não gastam bateria)
function enfeite(nome){
  const cv=document.createElement('canvas');cv.width=cv.height=48;const g=cv.getContext('2d');
  const poli=(cor,...p)=>{g.fillStyle=cor;g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fill()};
  const disco=(cor,x,y,r)=>{g.fillStyle=cor;g.beginPath();g.arc(x,y,r,0,6.283);g.fill()};
  const risco=(cor,l,x1,y1,x2,y2)=>{g.strokeStyle=cor;g.lineWidth=l;g.lineCap='round';g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
  g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=3;
  if(nome==='festa-arvore'){poli('#6b4a2b',21,38,27,38,27,46,21,46);poli('#12874c',24,6,36,22,30,22,40,39,8,39,18,22,12,22);poli('#ffd23f',24,1,27,9,21,9);disco('#e3354b',20,30,3);disco('#ffd23f',29,34,3);disco('#7fd4ff',25,20,2.5)}
  else if(nome==='festa-presente'){poli('#d5102f',9,19,39,19,39,43,9,43);poli('#e3354b',7,14,41,14,41,22,7,22);poli('#ffd23f',21,14,27,14,27,43,21,43);disco('#ffd23f',18,10,5);disco('#ffd23f',30,10,5)}
  else if(nome==='festa-boneco'){disco('#ffffff',24,34,12);disco('#ffffff',24,18,8);poli('#22252e',17,11,31,11,31,13,17,13);poli('#22252e',19,3,29,3,29,11,19,11);disco('#222',21,17,1.4);disco('#222',27,17,1.4);poli('#ff8c2b',24,19,33,21,24,22);risco('#d5102f',4,17,25,31,25)}
  else if(nome==='festa-fogos'){const cores=['#ffd23f','#ff5fa8','#38d6ff'];for(let i=0;i<12;i++){const a=i/12*6.283;risco(cores[i%3],3,24+Math.cos(a)*7,24+Math.sin(a)*7,24+Math.cos(a)*21,24+Math.sin(a)*21)}disco('#fff',24,24,4)}
  else if(nome==='festa-taca'){poli('#ffd23f',12,8,28,8,24,26,16,26);risco('#e8f2ff',3,20,26,20,42);risco('#e8f2ff',3,13,43,27,43);disco('#fff2b0',34,10,3);disco('#fff2b0',38,19,2);disco('#fff2b0',31,3,2)}
  else{disco('#ff5fa8',17,17,11);disco('#38d6ff',32,21,10);risco('#8a8fa6',1.5,17,28,24,46);risco('#8a8fa6',1.5,32,31,24,46)}
  return g.getImageData(0,0,48,48);
}
const enfeitar=m=>m.on('styleimagemissing',e=>{if(/^festa-/.test(e.id)&&!m.hasImage(e.id))m.addImage(e.id,enfeite(e.id),{pixelRatio:1.5})});
const zw=(...s)=>['interpolate',['exponential',1.5],['zoom'],...s];
function style(night,d3,neon){
  const f=neon?null:window.GFFesta?.qual(),n=night||neon?'night':'day',c=neon?{...NEON}:{...PAL[n],...(f?FESTA[f][n]:null)},v='v';
  const L=(id,type,sl,o={})=>({id,type,source:v,'source-layer':sl,...o});
  const cls=(...x)=>['match',['get','class'],x,true,false];
  const ln={'line-cap':'round','line-join':'round'};
  const roads=[['menor',['minor','service'],c.minor,[11,.6,14,4,16,11,19,34]],['terciaria',['tertiary'],c.minor,[10,.8,14,6,16,14,19,42]],
    ['secundaria',['secondary'],c.secondary,[9,1,14,7,16,16,19,46]],['primaria',['primary','trunk'],c.primary,[8,1.2,14,8,16,18,19,52]],['rodovia',['motorway'],c.motor,[7,1.5,14,9,16,20,19,58]]];
  const wid=(s,extra)=>zw(...s.map((x,i)=>i%2?x+extra(s[i-1]):x));
  const layers=[{id:'fundo',type:'background',paint:{'background-color':c.bg}},
    L('terreno','fill','landuse',{filter:cls('residential','commercial','industrial','retail'),paint:{'fill-color':c.land}}),
    L('escola','fill','landuse',{filter:cls('school','university','college'),paint:{'fill-color':c.school}}),
    L('hospital','fill','landuse',{filter:cls('hospital'),paint:{'fill-color':c.hosp}}),
    L('grama','fill','landcover',{filter:cls('grass','farmland'),paint:{'fill-color':c.grass}}),
    L('mata','fill','landcover',{filter:cls('wood','wetland'),paint:{'fill-color':c.wood}}),
    L('areia','fill','landcover',{filter:cls('sand'),paint:{'fill-color':c.sand}}),
    L('parque','fill','park',{paint:{'fill-color':c.grass,'fill-opacity':.75}}),
    L('agua','fill','water',{paint:{'fill-color':c.water}}),
    ...(d3?[L('mar','fill','water',{filter:cls('ocean'),paint:{'fill-color':c.water}})]:[]),
    L('margem','line','water',{paint:{'line-color':c.waterLine,'line-width':1.4}}),
    L('rio','line','waterway',{layout:ln,paint:{'line-color':c.water,'line-width':zw(11,1,16,5)}}),
    L('sombra','fill','building',{minzoom:14,paint:{'fill-color':c.shadow,'fill-translate':[3,4]}}),
    L('predio','fill','building',{minzoom:14,paint:{'fill-color':c.bld,'fill-outline-color':c.bldLine}}),
    L('telhado','fill','building',{minzoom:15,paint:{'fill-color':c.bldTop,'fill-translate':[-1.5,-2],'fill-outline-color':c.bldLine}}),
    L('caminho','line','transportation',{minzoom:15,filter:cls('path','track'),paint:{'line-color':c.path,'line-width':1.5,'line-dasharray':[2,2]}}),
    L('trilho','line','transportation',{filter:cls('rail','transit'),paint:{'line-color':c.rail,'line-width':2,'line-dasharray':[4,2]}})];
  for(const [id,k,,w] of roads)layers.push(L(`borda-${id}`,'line','transportation',{filter:cls(...k),layout:ln,paint:{'line-color':c.casing,'line-width':wid(w,z=>z<12?.6:z<15?1.6:3.5)}}));
  if(night&&!neon)for(const [id,k,cor,w] of roads.slice(2))layers.push(L(`brilho-${id}`,'line','transportation',{filter:cls(...k),layout:ln,paint:{'line-color':cor,'line-opacity':.45,'line-blur':zw(10,4,16,14),'line-width':wid(w,z=>z<12?2:10)}}));
  for(const [id,k,cor,w] of roads)layers.push(L(`via-${id}`,'line','transportation',{filter:cls(...k),layout:ln,paint:{'line-color':cor,'line-width':zw(...w)}}));
  if(neon){ // 4.66.0: cidade Neon detalhada: luz quente dos postes nas ruas, viadutos e avenidas com fluxo de faróis, margem da água brilhando e pontos de interesse acesos
    const vias=['minor','tertiary','secondary','primary','trunk','motorway'],grandes=['motorway','trunk','primary'],ponte=['==',['get','brunnel'],'bridge'];
    layers.push(L('neon-agua-brilho','line','water',{paint:{'line-color':'#3f8cff','line-opacity':.55,'line-width':zw(11,1.5,16,10,19,26),'line-blur':zw(11,1.5,16,8,19,20)}}),
      L('neon-luz-ruas','line','transportation',{minzoom:13,filter:cls(...vias),layout:ln,paint:{'line-color':'#ffae45','line-opacity':.2,'line-width':zw(13,2,16,22,19,80),'line-blur':zw(13,2,16,16,19,56)}}),
      L('neon-viaduto','line','transportation',{filter:['all',ponte,cls(...vias)],layout:ln,paint:{'line-color':'#39c6ff','line-opacity':.55,'line-width':zw(11,2,16,26,19,80),'line-blur':zw(11,2,16,14,19,40)}}),
      L('neon-viaduto-borda','line','transportation',{minzoom:13,filter:['all',ponte,cls('minor','tertiary','secondary','primary')],layout:ln,paint:{'line-color':'#bff0ff','line-opacity':.8,'line-gap-width':zw(13,4,16,16,19,50),'line-width':zw(13,.6,16,1.6,19,3)}}),
      L('neon-fluxo-a','line','transportation',{minzoom:13,filter:cls(...grandes),paint:{'line-color':'#fff1cc','line-width':zw(13,1,16,3,19,9),'line-blur':zw(13,.5,16,1.2,19,3),'line-offset':zw(13,-1,16,-4,19,-14),'line-dasharray':[0,0,.6,3]}}),
      L('neon-fluxo-b','line','transportation',{minzoom:13,filter:cls(...grandes),paint:{'line-color':'#ff3550','line-width':zw(13,1,16,3,19,9),'line-blur':zw(13,.5,16,1.2,19,3),'line-offset':zw(13,1,16,4,19,14),'line-dasharray':[0,0,.6,3]}}));
    const poi=['<',['coalesce',['get','rank'],99],40],corPoi=['match',['get','class'],['restaurant','cafe','fast_food','bar','pub','ice_cream'],'#ff4fd8',['shop','grocery','clothing_store','convenience'],'#ffb347',['fuel'],'#2fffe0',['hospital','pharmacy'],'#ff5a6e',['school','college','university','library'],'#9a86ff','#38d6ff'];
    layers.push(L('neon-poi-halo','circle','poi',{minzoom:14.5,filter:poi,paint:{'circle-color':corPoi,'circle-radius':zw(14.5,4,17,14,19,34),'circle-blur':1,'circle-opacity':.75,'circle-pitch-alignment':'map'}}),
      L('neon-poi-miolo','circle','poi',{minzoom:14.5,filter:poi,paint:{'circle-color':'#ffffff','circle-radius':zw(14.5,1,17,3,19,7),'circle-opacity':.9,'circle-pitch-alignment':'map'}}));
  }
  layers.push(L('faixa','line','transportation',{minzoom:16,filter:cls('motorway','trunk','primary','secondary'),paint:{'line-color':night?c.mark:c.casing,'line-opacity':.65,'line-width':1.4,'line-dasharray':[6,6]}}));
  const txt=(size,font='Noto Sans Regular')=>({'text-field':['coalesce',['get','name:pt'],['get','name']],'text-font':[font],'text-size':size});
  const tp=(cor,w=1.8)=>({'text-color':cor,'text-halo-color':c.halo,'text-halo-width':w});
  layers.push(L('nome-agua','symbol','water_name',{layout:txt(13),paint:tp(c.waterText,1.2)}),
    L('nome-rua','symbol','transportation_name',{minzoom:13,layout:{...txt(zw(13,10,16,13,19,18),'Noto Sans Bold'),'symbol-placement':'line'},paint:tp(c.text,2)}),
    L('nome-bairro','symbol','place',{filter:cls('suburb','neighbourhood','village'),layout:{...txt(13,'Noto Sans Bold'),'text-transform':'uppercase','text-letter-spacing':.08},paint:{...tp(c.place),'text-opacity':.75}}),
    L('nome-cidade','symbol','place',{maxzoom:14,filter:cls('city','town'),layout:txt(16,'Noto Sans Bold'),paint:tp(c.place)}),
    L('ponto','symbol','poi',{minzoom:16.5,filter:cls('fuel','hospital','school','police','shop','restaurant','attraction'),layout:{...txt(11),'text-max-width':8},paint:{...tp(c.text,1.4),'text-opacity':.85}}));
  const out={version:8,glyphs:GLYPHS,sources:{v:{type:'vector',url:SRC}},layers};
  if(d3){ // prédios em pé (altura real quando o OpenStreetMap informa) e céu no horizonte
    const i=layers.findIndex(l=>l.id==='sombra');layers.splice(i,3);
    const alt=['interpolate',['linear'],['zoom'],14,0,15,['*',1.25,['max',['coalesce',['get','render_height'],7],6]]];
    const primeiroNome=layers.findIndex(l=>l.type==='symbol');
    layers.splice(primeiroNome,0,L('predio3d','fill-extrusion','building',{minzoom:14,paint:{'fill-extrusion-color':['interpolate',['linear'],['coalesce',['get','render_height'],7],0,c.bld,18,c.bldTop,60,night?'#3a5496':'#fffaf0'],'fill-extrusion-height':alt,'fill-extrusion-base':['coalesce',['get','render_min_height'],0],'fill-extrusion-opacity':.93,'fill-extrusion-vertical-gradient':true}}));
    if(neon)layers[layers.findIndex(l=>l.id==='predio3d')].paint['fill-extrusion-color']=['interpolate',['linear'],['coalesce',['get','render_height'],7],0,'#141b40',18,'#1e2858',60,'#2b3a80'];
    out.sky=neon?{'sky-color':'#050a26','horizon-color':'#7a56a8','fog-color':'#1a2058','sky-horizon-blend':.8,'horizon-fog-blend':.7,'fog-ground-blend':.42}:night?{'sky-color':'#050b22','horizon-color':'#3a2f7a','fog-color':'#0d1630','sky-horizon-blend':.6,'horizon-fog-blend':.6,'fog-ground-blend':.7}
      :{'sky-color':'#5db8ff','horizon-color':'#dff2ff','fog-color':'#f2eee2','sky-horizon-blend':.6,'horizon-fog-blend':.5,'fog-ground-blend':.75};
  }
  if(f){const icones=f==='natal'?['festa-arvore','festa-presente','festa-boneco']:['festa-fogos','festa-taca','festa-balao'];
    [['primary','trunk'],['secondary'],['tertiary','minor']].forEach((k,i)=>out.layers.push(L(`enfeite-${i}`,'symbol','transportation_name',{minzoom:15,filter:cls(...k),layout:{'symbol-placement':'line','symbol-spacing':[340,420,520][i],'icon-padding':45,'icon-image':['match',['%',['to-number',['id'],i],3],0,icones[0],1,icones[1],icones[2]],'icon-rotation-alignment':'viewport','icon-pitch-alignment':'viewport',...(d3?{'icon-allow-overlap':true,'symbol-spacing':[1000,1300,1700][i]}:{})}})));
    if(out.sky)Object.assign(out.sky,CEU[f][n])}
  return out;
}
// dia ou noite pela altura do sol no lugar (sem lugar ainda, pelo relógio)
function isNight(lat,lon,when=new Date()){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)){const h=when.getHours();return h<6||h>=18}
  const r=Math.PI/180,d=(when.getTime()/86400000)-10957.5,g=(357.529+.98560028*d)*r,q=280.459+.98564736*d,l=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*r,e=23.439*r;
  const dec=Math.asin(Math.sin(e)*Math.sin(l)),ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),ha=(((18.697374558+24.06570982441908*d)%24)*15+lon)*r-ra;
  return Math.sin(lat*r)*Math.sin(dec)+Math.cos(lat*r)*Math.cos(dec)*Math.cos(ha)<Math.sin(-2*r);
}
let webgl=null;
const temGL=()=>{if(webgl===null)try{webgl=!!document.createElement('canvas').getContext('webgl2')}catch(e){webgl=false}return webgl};
// põe o mapa de fundo em um mapa Leaflet. Devolve {setNight,vetorial}
function add(L,map,{night=false,onError,onLoad}={}){
  const el=map.getContainer(),raster=()=>{el.classList.remove('mv');const t=L.tileLayer(OSM,{maxZoom:19,updateWhenIdle:true,keepBuffer:1,referrerPolicy:'strict-origin-when-cross-origin'});if(onError)t.on('tileerror',onError);if(onLoad)t.on('tileload',onLoad);return t.addTo(map)};
  let noite=!!night,gl=null,plano=null,ok=false,erros=0;
  const api={pause(on){ // com a vista 3D aberta, o mapa plano por baixo não precisa ser desenhado
      if(on){if(gl){gl.remove();gl=null}}else if(!gl&&!plano&&vivo()){gl=L.maplibreGL({style:style(noite),interactive:false,attributionControl:false,pixelRatio:NITIDEZ(),fadeDuration:0}).addTo(map);enfeitar(gl.getMaplibreMap())}},setNight(n){n=!!n;if(n===noite)return;noite=n;el.classList.toggle('noite',n);if(gl&&!plano){const m=gl.getMaplibreMap();if(m)m.setStyle(style(n))}},get vetorial(){return !!gl&&!plano}};
  el.classList.toggle('noite',noite);map.options.maxZoom=19;
  const vivo=()=>!!map._mapPane&&el.isConnected; // o mapa pode ter sido fechado antes de a falha chegar
  const cair=()=>{if(plano||!vivo())return;if(gl){try{gl.remove()}catch(e){}gl=null}plano=raster()};
  const ml=window.maplibregl;
  if(!ml||!L.maplibreGL||!temGL()){cair();return api}
  try{
    ml.setWorkerUrl('js/vendor/maplibre-gl-csp-worker.js');
    el.classList.add('mv');gl=L.maplibreGL({style:style(noite),interactive:false,attributionControl:false,pixelRatio:NITIDEZ(),fadeDuration:0}).addTo(map);
    const m=gl.getMaplibreMap();enfeitar(m);
    m.on('error',()=>{if(onError)onError();if(!ok&&++erros>=2)setTimeout(cair,0)});
    m.on('sourcedata',e=>{if(e.tile&&!ok){ok=true}if(e.tile&&onLoad)onLoad()});
    setTimeout(()=>{if(!ok&&gl&&!(gl.getMaplibreMap()||{loaded:()=>false}).loaded())cair()},12000);
  }catch(e){cair()}
  return api;
}
window.GFMap={style,isNight,add,temGL,enfeitar};
})();
