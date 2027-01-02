// Vista 3D da corrida: câmera atrás do carro, prédios em pé. O mapa Leaflet continua sendo o dono de tudo (carros, rotas,
// radares, linhas de cura); esta camada só desenha a mesma corrida em 3D. Ao fechar, cada desenho volta para o lugar.
(()=>{'use strict';
const PITCH=62,ZOOM_EXTRA=1;
// câmeras à escolha: inclinação, aproximação em relação ao zoom do mapa plano e quanto o carro desce na tela
const CAMS={normal:{pitch:PITCH,z:0,top:.42},atras:{pitch:74,z:2.4,top:.5},pista:{pitch:79,z:3.4,top:.44},alta:{pitch:34,z:-.6,top:.2},
  // 4.65.0: câmeras das artes do Azure Drive 3D
  perseguicao:{pitch:81,z:2.9,top:.6}, // baixa, atrás do carro, olhando a avenida e o horizonte
  navegacao:{pitch:66,z:1.9,top:.52}, // alta e próxima, em perspectiva entre os prédios
  cima:{pitch:40,z:2.8,top:.38}, // de cima, inclinada, logo atrás do carro
  aerea:{pitch:56,z:-1.8,top:.3}}; // visão aérea ampla da cidade com a rota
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
// 4.66.0: fachadas da cidade Neon, desenhadas na hora (sem fotos): azul-marinho com janelas acesas em amarelo quente e branco
// 0 casas, 1 prédios, 2 escritórios, 3 arranha-céus de vidro; duas versões de cada para a rua não ficar repetida
function fachadaNeon(tipo,v){
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d',{willReadFrequently:true}),r=acaso(101+tipo*7+v*3);
  const [base,col,lin,aceso]=[['#15143a',3,2,.32],['#171844',4,5,.44],['#1a1b4e',6,8,.56],['#18205e',8,10,.7]][tipo]; // 4.66.3: blocos azul-arroxeados, luz mais suave
  x.fillStyle=base;x.fillRect(0,0,128,128);
  if(tipo===3){const g=x.createLinearGradient(0,0,128,0);g.addColorStop(0,'rgba(80,140,255,.16)');g.addColorStop(.5,'rgba(120,200,255,.05)');g.addColorStop(1,'rgba(80,140,255,.16)');x.fillStyle=g;x.fillRect(0,0,128,128)}
  const w=128/col,h=128/lin,mx=tipo===3?w*.08:w*.22,my=tipo===3?h*.14:h*.26;
  for(let j=0;j<lin;j++){const faixa=tipo>=2&&r()<.18;for(let k=0;k<col;k++){
    const on=faixa||r()<aceso+(v?.06:-.04),px=k*w+mx,py=j*h+my,pw=w-2*mx,ph=h-2*my;
    if(!on){x.fillStyle=tipo===3?'#1c2c66':'#0d1430';x.fillRect(px,py,pw,ph);continue}
    const q=r(),cor=tipo===3?(q<.55?'#e8f6ff':q<.85?'#ffd58a':'#9fd8ff'):(q<.78?'#ffc766':q<.93?'#fff0c8':'#bfe3ff');
    x.shadowColor=cor;x.shadowBlur=tipo===3?3:4;x.fillStyle=cor;x.globalAlpha=.72+.28*r();x.fillRect(px,py,pw,ph);x.globalAlpha=1;x.shadowBlur=0}}
  if(tipo>=1){x.fillStyle='rgba(120,170,255,.18)';for(let k=1;k<col;k++)x.fillRect(k*w-.5,0,1,128)}
  return x.getImageData(0,0,128,128);
}
function reflexoNeon(t=0){ // água da cidade Neon: reflexos das luzes em riscos quentes, azuis e magenta
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d',{willReadFrequently:true}),r=acaso(77);
  x.fillStyle='#0b2d6e';x.fillRect(0,0,128,128);
  for(let i=0;i<46;i++){const q=r(),cor=q<.55?'255,196,110':q<.85?'120,210,255':'255,90,210',y=r()*128,x0=r()*128,w=4+r()*16,a=(.18+.5*r())*(.65+.35*Math.sin(t*2+i));
    x.fillStyle=`rgba(${cor},${a.toFixed(2)})`;x.fillRect((x0+t*6*(i%2?1:-1)+256)%128,y,w,1.4)}
  return x.getImageData(0,0,128,128);
}
const porNeon=prop=>{const h=['coalesce',['get',prop],7];return ['concat','nx-',['step',h,'0',10,'1',25,'2',60,'3'],'-',['to-string',['%',['floor',['*',h,3.7]],2]]]};
const VIAS_TX=[['via-menor',''],['via-terciaria',''],['via-secundaria','m'],['via-primaria','m'],['via-rodovia','m']];
// carro visto de traseira, para a câmera Pista (desenho próprio, na cor escolhida)
const TRASEIRA='<svg viewBox="0 0 200 112" aria-hidden="true"><ellipse cx="100" cy="102" rx="96" ry="9" fill="#000" opacity=".35"/><g fill="#14161c"><rect x="10" y="62" width="36" height="40" rx="7"/><rect x="154" y="62" width="36" height="40" rx="7"/></g><path d="M52 40 68 12Q71 8 78 8h44q7 0 10 4l16 28z" fill="var(--gc)"/><path d="M62 40 74 18h52l12 22z" fill="#152033"/><path d="M70 36 78 22h16L84 36z" fill="#fff" opacity=".18"/><path d="M14 56Q18 40 40 38h120q22 2 26 18l2 28q0 8-10 8H22q-10 0-10-8z" fill="var(--gc)"/><path d="M14 72h172l1 12q0 8-10 8H23q-10 0-10-8z" fill="#000" opacity=".28"/><path d="M26 30h148l4 9H22z" fill="var(--gc)"/><path d="M26 30h148l4 9H22z" fill="#000" opacity=".25"/><g class="lz" fill="#e0242c"><rect x="24" y="52" width="48" height="14" rx="4"/><rect x="128" y="52" width="48" height="14" rx="4"/></g><g fill="#ffb3a0" opacity=".8"><rect x="28" y="55" width="12" height="4"/><rect x="160" y="55" width="12" height="4"/></g><rect x="80" y="54" width="40" height="17" rx="3" fill="#f4f6fa"/><rect x="84" y="59" width="32" height="6" fill="#39415a"/><g fill="#0b0c10"><rect x="48" y="82" width="22" height="9" rx="4"/><rect x="130" y="82" width="22" height="9" rx="4"/></g></svg>';
// largura das pistas em metros: o carro e a rua passam a usar a mesma régua
const LARGURA={menor:8,terciaria:11,secundaria:13,primaria:16,rodovia:22},CARRO_M=5.6,TRASEIRA_M=2.7;
const mpp=(lat,z)=>78271.517*Math.cos(lat*Math.PI/180)/2**z; // metros por pixel no centro
function ruasEmMetros(m){
  const lat=m.getCenter().lat,w=x=>['interpolate',['exponential',2],['zoom'],14,x/mpp(lat,14),22,x/mpp(lat,22)];
  for(const [id,x] of Object.entries(LARGURA)){
    const lw=extra=>id!=='menor'?w(x+extra):['interpolate',['exponential',2],['zoom'],...[14,22].flatMap(z=>[z,['match',['get','class'],'service',(4+extra)/mpp(lat,z),(x+extra)/mpp(lat,z)]])];
    if(m.getLayer('via-'+id))m.setPaintProperty('via-'+id,'line-width',lw(0));
    if(m.getLayer('borda-'+id))m.setPaintProperty('borda-'+id,'line-width',lw(1.6));
    if(m.getLayer('brilho-'+id))m.setPaintProperty('brilho-'+id,'line-width',w(x+3));
  }
  // Neon: faróis e lanternas em metros, um de cada lado do meio da avenida
  for(const [id,lado] of [['neon-fluxo-a',-1],['neon-fluxo-b',1]])if(m.getLayer(id)){m.setPaintProperty(id,'line-offset',w(3.2*lado));m.setPaintProperty(id,'line-width',w(1.2))}
}
// 4.16.1: prédio não invade a rua. A largura desenhada da rua é estimada e alguns contornos passam por cima dela:
// cada canto que cai dentro da faixa é recuado para o lado em que o prédio está. Quem tem o miolo na pista sai.
const MEIA={motorway:12,trunk:9.2,primary:9.2,secondary:7.7,tertiary:6.7,minor:5.2},CEL_R=30;
const ASFALTO={motorway:11,trunk:8,primary:8,secondary:6.5,tertiary:5.5,minor:4,service:2}; // meia largura desenhada
// carro que o GPS (ou o traçado) pôs na calçada volta para o asfalto, pelo mesmo lado. Só conta rua no rumo dele.
// devolve o deslocamento em metros [leste, norte]; [0,0] se já está na pista ou longe de qualquer rua
// 4.31.0: o seu carro devagar e a mais de 6 m do asfalto está num estacionamento ou pátio: fica onde o GPS diz
const encaixe=(d,meu,vel)=>meu&&!(vel>=15)&&Math.hypot(d[0],d[1])>6?[0,0]:d;
function naRua(ruas,lng,lat,graus,largura){
  if(!ruas||!ruas.n||!Number.isFinite(graus))return [0,0];
  const x=lng*ruas.kx,y=lat*M_LAT,hx=Math.sin(graus*Math.PI/180),hy=Math.cos(graus*Math.PI/180),ci=Math.floor(x/CEL_R),cj=Math.floor(y/CEL_R);
  let melhor=null,sobra=1e9;
  for(let i=ci-1;i<=ci+1;i++)for(let j=cj-1;j<=cj+1;j++)for(const [ax,ay,bx,by,,meia] of ruas.g.get(chaveR(i,j))||[]){
    const dx=bx-ax,dy=by-ay,q=dx*dx+dy*dy;if(!q||Math.abs(hx*dx+hy*dy)/Math.sqrt(q)<.77)continue; // até 40 graus
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/q)),ex=x-ax-dx*t,ey=y-ay-dy*t,d=Math.hypot(ex,ey),max=Math.max(0,meia-largura/2),fora=d-max;
    if(fora<=0)return [0,0]; // já está numa pista
    if(d<=meia+14&&fora<sobra){sobra=fora;melhor=[-ex/d*fora,-ey/d*fora]}
  }
  return melhor||[0,0];
}
// 4.16.6: o rastro do fantasma assenta na mesma rua que o carro dele. Mesma regra de naRua; o rumo de cada ponto sai de um
// trecho de uns 24 m, para o ruído do GPS não fazer o rastro ziguezaguear. cache: ponto já resolvido não é recalculado.
function rastroNaRua(ruas,pts,cache){ // pts: [[lng,lat],...]
  if(!ruas||!ruas.n)return pts;
  const n=pts.length,dist=(a,b)=>Math.hypot((b[0]-a[0])*ruas.kx,(b[1]-a[1])*M_LAT);let ex=0,ny=0;
  return pts.map((c,i)=>{
    let j=i,k=i;while(j>0&&dist(pts[j],c)<12)j--;while(k<n-1&&dist(c,pts[k])<12)k++;
    if(dist(pts[j],pts[k])>=6){
      const g=Math.round(Math.atan2((pts[k][0]-pts[j][0])*ruas.kx,(pts[k][1]-pts[j][1])*M_LAT)*180/Math.PI),id=c[0]+','+c[1]+','+g;
      let d=cache&&cache.get(id);if(!d){d=naRua(ruas,c[0],c[1],g,3);if(cache)cache.set(id,d)}
      [ex,ny]=d;
    } // parado não tem rumo: fica com o deslocamento do ponto anterior
    return [c[0]+ex/mLon(c[1]),c[1]+ny/M_LAT];
  });
}
const chaveR=(x,y)=>x*1e7+y; // número no lugar de texto: bem menos memória
function indiceRuas(vias,perto,raio=800){
  const g=new Map(),visto=new Set(),lat0=perto?perto[1]:vias.length?vias[0].geometry.coordinates.flat(3)[1]:0,kx=mLon(lat0),ox=perto?perto[0]*kx:0,oy=perto?perto[1]*M_LAT:0;
  for(const f of vias){
    const cl=f.properties.class,asfalto=ASFALTO[cl],meia=MEIA[cl]||0;if(!asfalto||f.properties.brunnel==='tunnel')continue;
    const q=f.geometry,ls=q.type==='LineString'?[q.coordinates]:q.type==='MultiLineString'?q.coordinates:[];
    for(const l of ls)for(let i=1;i<l.length;i++){
      const ax=l[i-1][0]*kx,ay=l[i-1][1]*M_LAT,bx=l[i][0]*kx,by=l[i][1]*M_LAT;
      if(perto&&(Math.min(ax,bx)>ox+raio||Math.max(ax,bx)<ox-raio||Math.min(ay,by)>oy+raio||Math.max(ay,by)<oy-raio))continue;
      const k=`${ax|0},${ay|0},${bx|0},${by|0}`;if(visto.has(k))continue;visto.add(k);
      const s=[ax,ay,bx,by,meia,asfalto];
      for(let x=Math.floor((Math.min(ax,bx)-asfalto-4)/CEL_R);x<=Math.floor((Math.max(ax,bx)+asfalto+4)/CEL_R);x++)for(let y=Math.floor((Math.min(ay,by)-asfalto-4)/CEL_R);y<=Math.floor((Math.max(ay,by)+asfalto+4)/CEL_R);y++){const c=chaveR(x,y);(g.get(c)||g.set(c,[]).get(c)).push(s)}
    }
  }
  return {g,kx,n:visto.size};
}
function recuaPredios(feitos,ruas){
  if(!ruas||!ruas.n)return feitos;
  const {g,kx}=ruas,saida=[],perto=(x,y)=>g.get(chaveR(Math.floor(x/CEL_R),Math.floor(y/CEL_R)));
  for(const f of feitos){
    const anel=f.geometry.coordinates[0],pts=anel.slice(0,-1).map(c=>[c[0]*kx,c[1]*M_LAT]),n=pts.length;
    const cx=pts.reduce((a,p)=>a+p[0],0)/n,cy=pts.reduce((a,p)=>a+p[1],0)/n;
    const noMeio=(perto(cx,cy)||[]).some(([ax,ay,bx,by,m])=>{const dx=bx-ax,dy=by-ay,q=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((cx-ax)*dx+(cy-ay)*dy)/q));return Math.hypot(cx-ax-dx*t,cy-ay-dy*t)<m*.6});
    if(noMeio)continue;
    let mexeu=false;
    for(const p of pts)for(let volta=0;volta<2;volta++){
      for(const [ax,ay,bx,by,m] of perto(p[0],p[1])||[]){
        if(!m)continue; // rua de serviço não recua prédio
        const dx=bx-ax,dy=by-ay,q=dx*dx+dy*dy;if(!q)continue;
        const t=((p[0]-ax)*dx+(p[1]-ay)*dy)/q,tc=Math.max(0,Math.min(1,t)),px=ax+dx*tc,py=ay+dy*tc,d=Math.hypot(p[0]-px,p[1]-py);
        const lado=Math.sign((cx-ax)*dy-(cy-ay)*dx)||1,meu=Math.sign((p[0]-ax)*dy-(p[1]-ay)*dx);
        if(t>=0&&t<=1){ // ao lado do trecho: recua pela perpendicular, para o lado do miolo
          if(d>=m-.05&&(meu===lado||d>m*2))continue;
          const L=Math.sqrt(q);p[0]=px+dy/L*lado*m;p[1]=py-dx/L*lado*m;mexeu=true;
        }else if(d<m-.05&&d>0){p[0]=px+(p[0]-px)/d*m;p[1]=py+(p[1]-py)/d*m;mexeu=true}
      }
    }
    if(!mexeu){saida.push(f);continue}
    let area=0;for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n];area+=(a[0]-cx)*(b[1]-cy)-(b[0]-cx)*(a[1]-cy)}
    if(Math.abs(area)/2<12)continue; // sobrou só uma lasca
    const novo=pts.map(p=>[p[0]/kx,p[1]/M_LAT]);novo.push(novo[0]);
    saida.push({type:'Feature',properties:f.properties,geometry:{type:'Polygon',coordinates:[novo]}});
  }
  return saida;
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
// Vistas de vários ângulos (4.14.0): um atlas vermelho por modelo, 3×3 quadros (384 px nos corredores, 256 px no trânsito), repintado no aparelho na cor escolhida.
// Ordem dos quadros: -135°, -90°, -45°, 0° (de trás), traseira baixa, 45°, 90°, 135°, 180° (de frente). Os números são [largura, altura] do carro.
const VISTAS={r0:[[364,285],[378,118],[358,252],[245,283],[291,186],[357,252],[377,118],[364,285],[258,325]],r1:[[355,275],[378,142],[357,232],[240,225],[289,218],[358,233],[377,142],[355,275],[273,297]],r2:[[361,320],[378,150],[361,285],[255,282],[309,204],[355,282],[378,151],[363,321],[264,304]],r3:[[367,246],[378,162],[365,235],[207,229],[261,247],[364,235],[377,161],[368,245],[209,251]],r4:[[363,234],[378,111],[363,222],[244,206],[244,149],[362,222],[378,111],[363,234],[224,232]],r5:[[378,252],[375,94],[368,196],[239,188],[207,187],[363,196],[376,94],[376,252],[221,216]],r6:[[367,291],[378,194],[359,258],[215,252],[215,252],[359,258],[377,194],[367,291],[273,288]],r7:[[362,169],[378,115],[368,163],[206,151],[208,137],[368,163],[378,115],[362,169],[240,171]],r8:[[370,264],[375,116],[378,227],[286,231],[361,167],[378,227],[375,116],[370,265],[240,297]],r9:[[374,271],[378,167],[335,211],[293,190],[296,178],[335,211],[378,167],[374,271],[291,284]],t0:[[236,166],[250,100],[232,152],[131,133],[118,100],[232,151],[249,100],[236,166],[146,161]],t1:[[242,145],[250,79],[238,118],[152,116],[149,104],[238,118],[250,79],[242,145],[143,134]],t2:[[233,144],[249,108],[216,139],[135,122],[128,113],[216,139],[250,107],[233,144],[136,123]],t3:[[248,177],[250,99],[239,154],[116,164],[129,191],[240,155],[250,99],[248,177],[127,184]],t4:[[243,172],[250,109],[232,138],[132,137],[130,130],[232,138],[250,109],[243,172],[140,176]],t5:[[237,158],[250,101],[224,140],[104,139],[135,138],[224,140],[249,101],[235,158],[113,148]],t6:[[244,205],[250,109],[245,172],[144,180],[162,159],[245,172],[250,109],[244,205],[141,200]],t7:[[241,169],[250,100],[230,153],[177,166],[183,166],[230,153],[250,100],[241,169],[158,172]],t8:[[226,131],[250,89],[229,126],[137,120],[152,115],[229,126],[250,89],[222,130],[147,121]],t9:[[248,209],[250,128],[239,180],[124,179],[153,187],[239,181],[250,128],[248,209],[137,205]],r10:[[372,259],[378,146],[325,206],[348,238],[348,238],[325,206],[371,145],[359,259],[324,276]],r11:[[368,249],[378,156],[315,199],[338,242],[338,242],[315,199],[366,143],[357,258],[312,282]],r12:[[368,253],[378,166],[303,199],[331,239],[331,239],[303,199],[364,149],[355,259],[289,277]],r13:[[373,257],[377,131],[362,192],[355,218],[355,218],[362,192],[378,137],[371,259],[348,297]],r14:[[339,236],[378,154],[333,193],[243,193],[243,193],[333,193],[330,139],[339,236],[267,222]],r15:[[326,248],[378,154],[351,208],[253,213],[253,213],[351,208],[334,133],[326,248],[299,248]],r16:[[328,256],[378,152],[330,191],[240,182],[240,182],[330,191],[342,134],[328,256],[238,235]],r17:[[345,258],[378,154],[347,204],[250,220],[250,220],[347,204],[339,131],[345,258],[283,227]],r18:[[338,236],[378,145],[319,188],[243,190],[243,190],[319,188],[324,117],[338,236],[251,214]],r19:[[333,247],[378,160],[335,184],[251,193],[251,193],[335,184],[334,136],[333,247],[273,212]],r20:[[378,295],[352,175],[358,207],[332,263],[332,263],[358,207],[358,161],[368,298],[337,293]],r21:[[342,230],[378,152],[321,169],[341,177],[341,177],[321,169],[352,153],[342,221],[351,229]],r22:[[326,246],[378,153],[298,189],[298,189],[298,189],[298,189],[378,153],[253,176],[211,273]],r23:[[345,197],[378,104],[294,177],[319,206],[319,206],[294,177],[376,103],[345,197],[241,311]],r24:[[336,252],[378,160],[325,193],[238,183],[238,183],[325,193],[340,138],[336,252],[263,222]]};
const ANGULO={'-135':0,'-90':1,'-45':2,0:3,45:5,90:6,135:7,180:8};
const atlas=new Map(); // "r0-3" -> canvas já pintado (null enquanto carrega)
function pintado(modelo,cor){
  const k=modelo+'-'+cor;if(atlas.has(k)){const v=atlas.get(k);atlas.delete(k);atlas.set(k,v);return v}
  // cada folha pintada ocupa 2 MB (trânsito) ou 5 MB (corredores): ficam as 24 usadas por último
  while(atlas.size>=24)atlas.delete(atlas.keys().next().value);
  atlas.set(k,null);const img=new Image();
  img.onload=()=>{
    const c=document.createElement('canvas');c.width=c.height=img.naturalWidth;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
    window.GFCars.repintar(g,c.width,c.height,cor);
    atlas.set(k,c);
  };
  img.onerror=()=>atlas.delete(k);img.src=`cars/v/${modelo}.webp`;
  return null;
}
// resolução do mapa: começa abaixo da máxima do aparelho e se ajusta sozinha conforme os quadros que o aparelho entrega
// 4.32.0: câmeras rentes ao chão (atrás e pista) pintam muito mais pixels: teto menor nelas
// economia térmica: 30 quadros por segundo e resolução do desenho limitada; os efeitos dos carros não são reduzidos
const QUADRO=1000/30;
const PR0=()=>Math.min(window.devicePixelRatio||1,1.25),PRMIN=1;
// decide a cada janela de medida: baixa depressa quando falta quadro, devolve devagar quando sobra
function ajustePr(media,pr,teto,nivel,hd,bons){
  if(pr>teto)return {pr:teto,nivel,bons:0};
  if(media>.0185&&(pr>PRMIN||nivel>0)){ // menos de 54 quadros: primeiro sai cenário, alternando com a resolução
    if(nivel===2||nivel===1&&pr<=PRMIN+.25)return {pr,nivel:nivel-1,bons:0};
    return {pr:Math.max(PRMIN,pr-(media>.025?.5:.25)),nivel,bons:0};
  }
  if(media<.0172&&(pr<teto||hd&&nivel<1)){ // folga por 8 janelas seguidas: devolve, na ordem contrária
    if(++bons<8)return {pr,nivel,bons};
    return pr<teto?{pr:Math.min(teto,pr+.25),nivel,bons:0}:{pr,nivel:nivel+1,bons:0};
  }
  return {pr,nivel,bons:0};
}
// céu acima do horizonte (aparece nas câmeras baixas)
const ceuNeon='linear-gradient(#060b26,#111a48 30%,#3a3577 52%,#6a4f96 62%)';
const ceu=n=>n?'linear-gradient(#030816,#0d1b3d 35%,#27406e 55%)':'linear-gradient(#5aa9ee,#a9d6fb 30%,#e4f2ff 55%)';
const GESTOS=['dragPan','touchZoomRotate','touchPitch','dragRotate'],NUNCA=['scrollZoom','boxZoom','keyboard','doubleClickZoom'];
// Volume dos carros: a mesma imagem empilhada em alturas diferentes (mais escura embaixo, a original no teto) vira um corpo com altura.
// A segunda pilha, só do meio do carro, levanta a cabine. Nos carros abertos (monoposto, kart, clássico) não há cabine.
const ABERTOS=/cars\/r(4|5|9)-/,px=(n,v)=>(n*v).toFixed(1)+'px';
// 4.64.0: adesivo no teto e faixa pintada na carroceria também no 3D (o desenho plano continua vindo de js/jogo.js)
const svgUrl=corpo=>`url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 72" preserveAspectRatio="none">${corpo}</svg>`)}")`;
function enfeita3d(r,svg,href){
  const ad=svg.querySelector('.gj-ad'),fx=svg.querySelector('.gj-fx'),k=(ad?.dataset.v||'')+'|'+(fx?.dataset.v||'')+'|'+href;
  if(!r.vol||r.vol.dataset.enfeite===k)return;r.vol.dataset.enfeite=k;
  r.vol.querySelectorAll('.e3').forEach(e=>e.remove());if(!ad&&!fx)return;
  const alto=(+svg.getAttribute('width'))*.2,aberto=ABERTOS.test(href),cabine='inset(34% 23% 27% 23% round 16% / 12%)';
  const camada=(z,img,recorte)=>{const d=document.createElement('i');d.className='e3';d.style.backgroundImage=img;d.style.transform=`translateZ(${z.toFixed(1)}px)`;d.style.webkitMaskImage=d.style.maskImage=`url(${href})`;d.style.webkitMaskSize=d.style.maskSize='100% 100%';if(recorte)d.style.clipPath=recorte;r.vol.appendChild(d)};
  if(fx){const img=svgUrl(fx.querySelector('g[mask]')?.innerHTML||'');camada(alto+.3,img);if(!aberto)camada(alto*1.75+.3,img,cabine)}
  if(ad){const d=document.createElement('i');d.className='e3 e3-ad';d.style.backgroundImage=svgUrl(ad.innerHTML);d.style.transform=`translateZ(${(alto*(aberto?1.03:1.78)).toFixed(1)}px)`;r.vol.appendChild(d)}
}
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
  v.insertAdjacentHTML('beforeend',window.GFCars.BST);box.appendChild(v);return v;
}
// prédios reais (Overture Maps: OpenStreetMap, Microsoft e Google), em blocos de cerca de 1 km dentro do app, em predios/.
// Só os blocos ao redor são baixados e ficam guardados no aparelho. Formato: altura, nº de cantos e deslocamentos em 1e-5 grau.
const OVAL=[...Array(14).keys()].map(i=>[Math.cos(i*Math.PI/7),Math.sin(i*Math.PI/7)]);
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
// 4.16.0: vias elevadas. O mapa diz onde a rodovia passa por cima (viaduto); a altura e o comprimento das subidas são estimados.
// Só rodovia e via expressa: pontezinhas de canal na cidade são planas na vida real.
const ELEV={alto:5.5,rampa:110,passo:2.5,raio:600,largura:{motorway:11.6,trunk:11}}; // cada pista do viaduto é uma via própria: larga demais, uma cobria a outra
const E_PONTE=['all',['==',['get','brunnel'],'bridge'],['match',['get','class'],['motorway','trunk'],true,false]];
function viasElevadas(m,neon){
  let origem=null,feito=0,kx=1,pecas=[],tuneis=[],grade=new Map(),noite=false,trilhas=[],vez=0;
  const CEL=25,chave=(x,y)=>Math.floor(x/CEL)+','+Math.floor(y/CEL);
  const geo=(x,y)=>[origem[0]+x/kx,origem[1]+y/M_LAT];
  // trecho da peça entre "de" e "ate" metros para o lado, da base ao topo. As pontas seguem o ângulo da junta (q.a e q.b),
  // para a curva não abrir fresta nem um bloco passar por cima do outro
  const fatia=(q,de,ate,base,topo,cor)=>{const h=q.len/2+.03,reto=[q.uy,-q.ux],p=(sinal,n,l)=>geo(q.x+q.ux*h*sinal+(n||reto)[0]*l,q.y+q.uy*h*sinal+(n||reto)[1]*l); // sem junta (o rastro): pontas retas
    return {type:'Feature',properties:{b:+base.toFixed(2),t:+topo.toFixed(2),cor},geometry:{type:'Polygon',coordinates:[[p(-1,q.a,de),p(1,q.b,de),p(1,q.b,ate),p(-1,q.a,ate),p(-1,q.a,de)]]}}};
  // cada bloco do mapa traz uma sobra além da própria borda: recortando na borda, os pedaços de blocos vizinhos se encontram sem repetir
  function recorta(f,l){
    if(f._z===undefined)return [l];const n=2**f._z,lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
    const x0=f._x/n*360-180,x1=(f._x+1)/n*360-180,y0=lat(f._y+1),y1=lat(f._y),partes=[];let atual=null;
    for(let i=1;i<l.length;i++){
      const [ax,ay]=l[i-1],dx=l[i][0]-ax,dy=l[i][1]-ay;let t0=0,t1=1,fora=false;
      for(const [p,q] of [[-dx,ax-x0],[dx,x1-ax],[-dy,ay-y0],[dy,y1-ay]]){if(!p){if(q<0){fora=true;break}continue}const t=q/p;if(p<0){if(t>t0)t0=t}else if(t<t1)t1=t}
      if(fora||t0>=t1){atual=null;continue}
      const de=[ax+dx*t0,ay+dy*t0],ate=[ax+dx*t1,ay+dy*t1];if(!atual||t0>0){atual=[de];partes.push(atual)}atual.push(ate);if(t1<1)atual=null;
    }
    return partes;
  }
  const FONTES=neon?['elev','elev-vidro','elev-trilha']:['elev','elev-trilha']; // 4.66.2: no Neon o tabuleiro e as muretas são de vidro (camada translúcida própria)
  function camadas(){
    for(const id of FONTES){
      if(!m.getSource(id))m.addSource(id,{type:'geojson',data:{type:'FeatureCollection',features:[]},tolerance:0,maxzoom:18});
      if(!m.getLayer(id))m.addLayer({id,type:'fill-extrusion',source:id,paint:{'fill-extrusion-color':['get','cor'],'fill-extrusion-base':['get','b'],'fill-extrusion-height':['get','t'],'fill-extrusion-vertical-gradient':false,...(id==='elev-vidro'?{'fill-extrusion-opacity':.4}:{})}},m.getLayer('brilho')?'brilho':undefined);
    }
    // o traço plano do viaduto sai do chão, para a rua de baixo aparecer inteira
    for(const id of ['borda-rodovia','via-rodovia','brilho-rodovia','borda-primaria','via-primaria','brilho-primaria','faixa','neon-fluxo-a','neon-fluxo-b']){
      if(!m.getLayer(id))continue;const f=m.getFilter(id);if(JSON.stringify(f).includes('brunnel'))continue;
      m.setFilter(id,['all',f,['!',E_PONTE]]);
    }
  }
  function levanta(){
    let feats=m.querySourceFeatures('v',{sourceLayer:'transportation',filter:['match',['get','class'],['motorway','trunk'],true,false]});
    let Z=0;for(const f of feats)if(f._z>Z)Z=f._z;feats=feats.filter(f=>f._z===undefined||f._z===Z); // blocos de longe repetem a via, mais tortos
    tuneis=[];
    for(const f of m.querySourceFeatures('v',{sourceLayer:'transportation',filter:['all',['==',['get','brunnel'],'tunnel'],['match',['get','class'],['motorway','trunk','primary','secondary','tertiary','minor','service'],true,false]]})){
      const g=f.geometry,ls=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
      for(const l of ls)for(let i=1;i<l.length;i++)tuneis.push([(l[i-1][0]-origem[0])*kx,(l[i-1][1]-origem[1])*M_LAT,(l[i][0]-origem[0])*kx,(l[i][1]-origem[1])*M_LAT]);
    }
    // rede: pontos a menos de 1,5 m são o mesmo ponto; cada trecho liga dois pontos
    const nos=[],casa=new Map(),arestas=new Map();
    const no=(x,y)=>{const i=Math.round(x/1.5),j=Math.round(y/1.5);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const k of casa.get((i+a)+','+(j+b))||[])if(Math.hypot(nos[k].x-x,nos[k].y-y)<1.5)return k;
      const k=nos.push({x,y,d:1e9,v:[]})-1,c=i+','+j;(casa.get(c)||casa.set(c,[]).get(c)).push(k);return k};
    for(const f of feats){
      if(f.properties.brunnel==='tunnel')continue;
      const g=f.geometry,ls=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[],ponte=f.properties.brunnel==='bridge';
      const larg=+f.properties.ramp===1?7:ELEV.largura[f.properties.class],mao=f.properties.class==='motorway'||f.properties.oneway!=null&&+f.properties.oneway!==0;
      for(const linha of ls)for(const l of recorta(f,linha))for(let i=1;i<l.length;i++){
        const ax=(l[i-1][0]-origem[0])*kx,ay=(l[i-1][1]-origem[1])*M_LAT,bx=(l[i][0]-origem[0])*kx,by=(l[i][1]-origem[1])*M_LAT;
        if(Math.min(Math.abs(ax),Math.abs(bx))>ELEV.raio||Math.min(Math.abs(ay),Math.abs(by))>ELEV.raio)continue;
        const a=no(ax,ay),b=no(bx,by);if(a===b)continue;const k=a<b?a+'_'+b:b+'_'+a,velha=arestas.get(k);
        if(velha){velha.ponte=velha.ponte||ponte;continue}
        const e={a,b,len:Math.hypot(nos[b].x-nos[a].x,nos[b].y-nos[a].y),ponte,larg,mao};arestas.set(k,e);nos[a].v.push(e);nos[b].v.push(e);
      }
    }
    // distância de cada ponto até o viaduto, andando pela própria via: a altura desce por igual, sem degraus
    const fila=[];for(const e of arestas.values())if(e.ponte)for(const k of [e.a,e.b])if(nos[k].d){nos[k].d=0;fila.push(k)}
    while(fila.length){const k=fila.shift();for(const e of nos[k].v){const o=e.a===k?e.b:e.a,d=nos[k].d+e.len;if(d<nos[o].d-.01&&d<ELEV.rampa){nos[o].d=d;fila.push(o)}}}
    const suave=t=>t*t*(3-2*t),alt=d=>d<ELEV.rampa?ELEV.alto*suave(1-d/ELEV.rampa):0;
    // lado direito de um trecho, na direção a -> b, e a junta com o trecho vizinho que continua mais reto
    const rumo=(e,de)=>{const p=nos[de],q=nos[e.a===de?e.b:e.a];return [(q.x-p.x)/e.len,(q.y-p.y)/e.len]};
    const junta=(e,k)=>{const [ix,iy]=rumo(e,e.a===k?e.b:e.a); // direção de quem chega neste ponto por este trecho
      let melhor=null,c=.5;for(const o of nos[k].v){if(o===e)continue;const [ox,oy]=rumo(o,k),dot=ix*ox+iy*oy;if(dot>c){c=dot;melhor=[ox,oy]}}
      const seg=[(nos[e.b].x-nos[e.a].x)/e.len,(nos[e.b].y-nos[e.a].y)/e.len],n=[seg[1],-seg[0]];if(!melhor)return n;
      const s2=e.b===k?melhor:[-melhor[0],-melhor[1]],n2=[s2[1],-s2[0]];let mx=n[0]+n2[0],my=n[1]+n2[1];const L=Math.hypot(mx,my);if(L<.5)return n;mx/=L;my/=L;const esc=1/Math.max(.6,mx*n[0]+my*n[1]);return [mx*esc,my*esc]};
    pecas=[];grade=new Map();
    for(const e of arestas.values()){
      const p=nos[e.a],q=nos[e.b],ux=(q.x-p.x)/e.len,uy=(q.y-p.y)/e.len,n=Math.ceil(e.len/ELEV.passo),len=e.len/n,ja=junta(e,e.a),jb=junta(e,e.b),reto=[uy,-ux];
      for(let k=0;k<n;k++){
        const s=len*(k+.5),h=e.ponte?ELEV.alto:alt(Math.min(p.d+s,q.d+e.len-s));if(h<.2)continue;
        const x=p.x+ux*s,y=p.y+uy*s,pc={x,y,len,ux,uy,h,ponte:e.ponte,larg:e.larg,mao:e.mao,i:Math.floor((x*ux+y*uy)/8),a:k?reto:ja,b:k<n-1?reto:jb,e};pecas.push(pc);
        const c=chave(x,y);(grade.get(c)||grade.set(c,[]).get(c)).push(pc);
      }
    }
  }
  // a beirada desta peça cai dentro de outra pista na mesma altura? então não leva mureta nem linha ali
  function invade(q,l){
    const x=q.x+q.uy*l,y=q.y-q.ux*l,i=Math.floor(x/CEL),j=Math.floor(y/CEL);
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const o of grade.get(a+','+b)||[]){
      if(o.e===q.e||Math.abs(o.h-q.h)>1.2||Math.abs(q.ux*o.ux+q.uy*o.uy)<.8)continue;
      const dx=x-o.x,dy=y-o.y;if(Math.abs(dx*o.ux+dy*o.uy)<=o.len/2+.1&&Math.abs(dx*o.uy-dy*o.ux)<o.larg/2-.7)return true;
    }
    return false;
  }
  // Neon: estrada de vidro suspensa. Tabuleiro e muretas translúcidos azulados, bordas e corrimãos em linhas de luz ciano,
  // pilares finos e brilhantes; as rampas também sobem em vidro (sem o aterro gramado)
  function desenhaVidro(){
    const luz=[],vidro=[],pilar=(q,l,h)=>fatia({...q,len:.7,a:null,b:null,x:q.x,y:q.y},l-.35,l+.35,0,h,'#35c8ff');
    for(const q of pecas){
      const w=q.larg/2,h=Math.max(.35,q.h),base=h-.35,ao=q.x*q.ux+q.y*q.uy;
      vidro.push(fatia(q,-w,w,base,h,'#4aa6ff'));
      if(h>1.2&&((ao%26)+26)%26<q.len){luz.push(pilar(q,-w*.55,base),pilar(q,w*.55,base))}
      for(const lado of [-1,1]){const l=lado*w;
        luz.push(fatia(q,lado<0?-w:w-.22,lado<0?-w+.22:w,base-.05,h+.03,'#2fd8ff')); // borda do tabuleiro acesa
        if(invade(q,l))continue;
        if(h>1){vidro.push(fatia(q,lado<0?-w-.05:w-.2,lado<0?-w+.2:w+.05,h,h+1,'#8fd8ff'));luz.push(fatia(q,lado<0?-w-.08:w-.24,lado<0?-w+.24:w+.08,h+.95,h+1.08,'#7ff3ff'))}}
      if(q.i%2===0){if(q.mao&&w>4)luz.push(fatia(q,-w/3-.1,-w/3+.1,h,h+.03,'#c9f6ff'),fatia(q,w/3-.1,w/3+.1,h,h+.03,'#c9f6ff'));else luz.push(fatia(q,-.12,.12,h,h+.03,'#c9f6ff'))}
      vidro.push(fatia(q,-w-1.2,w+1.2,0,.03,'#1a5cff')); // clarão azul no chão, embaixo da pista
    }
    m.getSource('elev').setData({type:'FeatureCollection',features:luz});
    if(m.getSource('elev-vidro'))m.getSource('elev-vidro').setData({type:'FeatureCollection',features:vidro});
  }
  function desenha(){
    if(neon){desenhaVidro();return}
    const c=noite?{asfalto:'#242a3b',talude:'#1b3124',talude2:'#17291e',sombra:'#04060c',mureta:'#4a5c8a',borda:'#c9d6ff',meio:'#d9b23c',baixo:'#161c2c'}:{asfalto:'#5f6166',talude:'#6f9a52',talude2:'#5f8a45',sombra:'#3c3b38',mureta:'#c9c4b8',borda:'#f4f4ee',meio:'#f2c230',baixo:'#8d8a84'};
    const f=[];
    for(const q of pecas){
      const w=q.larg/2,h=q.h;
      if(q.ponte){f.push(fatia(q,-w-1,w+1,0,.04,c.sombra),fatia(q,-w,w,h-.35,h,c.asfalto),fatia(q,-w,-w+.6,h-1.2,h-.35,c.baixo),fatia(q,w-.6,w,h-1.2,h-.35,c.baixo))}
      else{ // talude gramado em patamares, como o aterro de verdade, e a pista por cima
        const topo=Math.max(.05,h-.5);
        f.push(fatia(q,-w-2.2,w+2.2,0,topo*.34,c.talude),fatia(q,-w-1.4,w+1.4,topo*.34,topo*.67,c.talude2),fatia(q,-w-.7,w+.7,topo*.67,topo,c.talude),fatia(q,-w,w,topo,h,c.asfalto));
      }
      for(const lado of [-1,1]){if(invade(q,lado*w))continue;
        if(h>1)f.push(fatia(q,lado<0?-w-.1:w-.4,lado<0?-w+.4:w+.1,h,h+1,c.mureta));
        f.push(fatia(q,lado<0?-w+.8:w-1.1,lado<0?-w+1.1:w-.8,h,h+.03,c.borda))}
      // mão única: duas divisórias brancas, como no chão; mão dupla: eixo amarelo
      if(q.i%2===0){if(q.mao&&w>4)f.push(fatia(q,-w/3-.12,-w/3+.12,h,h+.03,c.borda),fatia(q,w/3-.12,w/3+.12,h,h+.03,c.borda));else f.push(fatia(q,-.15,.15,h,h+.03,q.mao?c.borda:c.meio))}
    }
    m.getSource('elev').setData({type:'FeatureCollection',features:f});
  }
  // altura da pista num ponto, só para quem anda no mesmo sentido dela (a rua que passa por baixo fica no chão)
  function altura(lng,lat,graus){
    if(!origem||!pecas.length)return 0;
    const x=(lng-origem[0])*kx,y=(lat-origem[1])*M_LAT,rad=Number.isFinite(graus)?graus*Math.PI/180:null;
    let h=0,perto=1e9;const i=Math.floor(x/CEL),j=Math.floor(y/CEL);
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const q of grade.get(a+','+b)||[]){
      const dx=x-q.x,dy=y-q.y,ao=Math.abs(dx*q.ux+dy*q.uy),lado=Math.abs(dx*q.uy-dy*q.ux);
      if(ao>q.len/2+1.5||lado>q.larg/2+3||lado>=perto)continue;
      if(rad!==null&&Math.abs(Math.sin(rad)*q.ux+Math.cos(rad)*q.uy)<.75)continue;
      perto=lado;h=q.h;
    }
    return h;
  }
  // dentro de um túnel: em cima de um trecho em túnel e no mesmo sentido dele
  function tunel(lng,lat,graus){
    if(!origem||!tuneis.length)return false;
    const x=(lng-origem[0])*kx,y=(lat-origem[1])*M_LAT,rad=Number.isFinite(graus)?graus*Math.PI/180:null;
    return tuneis.some(([ax,ay,bx,by])=>{const dx=bx-ax,dy=by-ay,n=dx*dx+dy*dy;if(!n)return false;const t=((x-ax)*dx+(y-ay)*dy)/n;
      if(t<0||t>1||Math.hypot(x-ax-dx*t,y-ay-dy*t)>8)return false;return rad===null||Math.abs(Math.sin(rad)*dx+Math.cos(rad)*dy)/Math.sqrt(n)>.75});
  }
  // a pista elevada (ou o aterro) está entre a câmera e o ponto? vale o ângulo de onde se olha
  function tapa(lng,lat,z,olhoLng,olhoLat,olhoZ){
    if(neon||!origem||!pecas.length)return false; // Neon: a pista é de vidro, o carro embaixo continua à vista
    const x=(lng-origem[0])*kx,y=(lat-origem[1])*M_LAT,ex=(olhoLng-origem[0])*kx-x,ey=(olhoLat-origem[1])*M_LAT-y,ez=olhoZ-z,dist=Math.hypot(ex,ey);
    const passo=Math.min(1.5,.5*dist/Math.max(.1,ez)); // no máximo meio metro de altura por passo: não salta a laje
    for(let d=.3;d<Math.min(dist,220);d+=passo){
      const t=d/dist,px=x+ex*t,py=y+ey*t,pz=z+ez*t;if(pz>ELEV.alto+1.1)return false;
      const i=Math.floor(px/CEL),j=Math.floor(py/CEL);
      for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const q of grade.get(a+','+b)||[]){
        const dx=px-q.x,dy=py-q.y;if(Math.abs(dx*q.ux+dy*q.uy)>q.len/2+.4||Math.abs(dx*q.uy-dy*q.ux)>q.larg/2)continue;
        if(pz<q.h-.05&&pz>(q.ponte?q.h-1.2:0))return true;
      }
    }
    return false;
  }
  // trilha da corrida e linhas de cura: repetidas em cima da pista, senão ficariam escondidas debaixo dela
  function pinta(){
    const f=[];
    if(origem&&pecas.length)for(const t of trilhas){
      const cs=t.geometry.coordinates,w=t.properties.g==='eg'?2:.7;
      for(let i=1;i<cs.length;i++){
        const ax=(cs[i-1][0]-origem[0])*kx,ay=(cs[i-1][1]-origem[1])*M_LAT,bx=(cs[i][0]-origem[0])*kx,by=(cs[i][1]-origem[1])*M_LAT,len=Math.hypot(bx-ax,by-ay);
        if(len<.3||Math.min(ax,bx)>ELEV.raio||Math.max(ax,bx)<-ELEV.raio||Math.min(ay,by)>ELEV.raio||Math.max(ay,by)<-ELEV.raio)continue;
        const n=Math.ceil(len/ELEV.passo),ux=(bx-ax)/len,uy=(by-ay)/len,graus=Math.atan2(ux,uy)*180/Math.PI;
        for(let k=0;k<n;k++){
          const x=ax+ux*len/n*(k+.5),y=ay+uy*len/n*(k+.5),g=geo(x,y),h=altura(g[0],g[1],graus);
          if(h){const q=fatia({x,y,len:len/n,ux,uy},-w,w,h+.04,h+.1,t.properties.c);if(t.properties.g==='eg')q.properties.eg=1;f.push(q)}
        }
      }
    }
    m.getSource('elev-trilha').setData({type:'FeatureCollection',features:f});
  }
  return {
    altura,tunel,tapa,
    trilha(lista){trilhas=lista;if(m.getSource('elev-trilha'))pinta()},
    // refaz quando a câmera se afasta, quando muda dia/noite e enquanto os blocos do mapa ainda estão chegando
    atualiza(agoraNoite){
      if(!m.getSource('v'))return;
      const ct=m.getCenter(),longe=!origem||Math.hypot((ct.lng-origem[0])*kx,(ct.lat-origem[1])*M_LAT)>200,novo=!m.getSource('elev');
      if(!longe&&!novo&&agoraNoite===noite&&!(vez<6&&Date.now()-feito>1500))return;
      if(longe){origem=[ct.lng,ct.lat];kx=mLon(ct.lat);vez=0}
      noite=agoraNoite;feito=Date.now();vez++;camadas();levanta();desenha();pinta();
    },
    zera(){origem=null;pecas=[];tuneis=[];grade=new Map();trilhas=[]},
    get total(){return pecas.length}
  };
}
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
function start(L,lmap,{host,night,state,onReady,onFail,onLivre,onVolta,fps,neon,painel}){
  // 4.64.0: o replay pede 60 quadros (carro andando liso); a corrida ao vivo continua a 30 por causa do aquecimento
  const quadro=1000/(fps===60?60:30),continuo=fps===60,escala=quadro/(1000/60);
  let postes=[],postesEm=null,lastPostes=0;
  const ml=window.maplibregl,el=document.createElement('div');el.className='ta-3d'+(neon?' neon':'');el.style.background=neon?ceuNeon:ceu(!!night);host.after(el);if(neon)night=true; // Neon: sempre noite, faróis e lanternas acesos
  ml.setWorkerUrl('js/vendor/maplibre-gl-csp-worker.js');
  let subiuEm=-1e9,firme=false,pr=PR0(),soma=0,quadros=0,desenhos=0,medeEm=0,bons=0,movendo=false,oclusaoEm=0,fxEm=0,fxSujo=true,medidor=null,lastCarros=0,proximo=0,ampl=1;
  let ready=false,dead=false,erros=0,raf=0,last=0,lastShapes=0,sig='',noite=!!night,cam=null,bearing=0;
  const marks=new Map();
  const c0=lmap.getCenter();
  let m;
  try{m=new ml.Map({container:el,style:window.GFMap.style(noite,true,neon),center:[c0.lng,c0.lat],zoom:lmap.getZoom()+ZOOM_EXTRA-1,pitch:PITCH,maxPitch:82,interactive:true,attributionControl:false,centerClampedToGround:false,fadeDuration:0,pixelRatio:PR0()})}
  catch(e){el.remove();onFail();return null}
  window.GFMap.enfeitar?.(m);
  // câmera livre (4.61.0): arrastar, girar e aproximar a qualquer momento; só o botão centralizar volta ao carro. Enquanto há dedo na tela a câmera não mexe, senão ela interromperia o gesto
  let euEm=null;
  let livre=false,tocando=false,solto=false,zPlano=lmap.getZoom();
  [...GESTOS,...NUNCA].forEach(h=>m[h].disable());
  const gestos=on=>{if(on===solto)return;solto=on;tocando=false;GESTOS.forEach(h=>m[h][on?'enable':'disable']())};
  for(const e of ['touchstart','mousedown'])el.addEventListener(e,()=>{if(solto)tocando=true},{capture:true,passive:true});
  const soltou=e=>{if(!e.touches||!e.touches.length)tocando=false};
  for(const e of ['touchend','touchcancel','mouseup'])window.addEventListener(e,soltou,{capture:true,passive:true});
  m.on('movestart',e=>{if(e.originalEvent&&solto&&!livre){livre=true;if(onLivre)onLivre()}});
  const fail=()=>{if(dead||ready)return;api.stop();onFail()};
  const slow=setTimeout(fail,45000); // em dados móveis a primeira carga (biblioteca e blocos) pode demorar
  m.on('sourcedata',e=>{if(e.sourceId==='v'&&e.tile)ruasNovas=true});
  m.on('error',()=>{if(!ready&&++erros>=3)setTimeout(fail,0)});
  const blocos=new Map(); // "x-y" -> número de prédios (ou -1 enquanto carrega)
  let lastBlocos=0;
  let baixa='',tex=false,vestido=null;
  // 4.18.0: cidade em alta definição (js/cidade.js). Sem WebGL2 ou se os programas não compilarem, fica o desenho de antes
  const cid=window.GFCidade&&window.earcut?window.GFCidade.cria(m,{noite,asfalto:ASFALTO,postes:c=>postesDe(m.querySourceFeatures('v',{sourceLayer:'transportation'}),c,450)}):null;
  const PLANAS=['menor','terciaria','secundaria','primaria','rodovia'].flatMap(k=>['borda-'+k,'via-'+k]).concat('rota','rota-borda','faixa','caminho','fundo','terreno','escola','hospital','grama','mata','areia','parque','agua','mar','margem','sombra-predio3d','clarao','miolo','cura-borda','cura-miolo','cura-setas');
  let hdOn=false,sinaisVer=-1,vivoEm=0; // parado, a animação (água, moedas, cura) corre a 10 ou 20 quadros por segundo para poupar bateria
  function poeCidade(){
    if(!cid||m.getLayer('hd-cidade'))return;m.addLayer(cid.camadas[0],['brilho'].find(x=>m.getLayer(x)));hdOn=false;for(let i=0;i<3;i++)if(m.getLayer('enfeite-'+i))m.moveLayer('enfeite-'+i); // os enfeites de festa ficam por cima da cidadecid.aoFicarPronto(()=>{if(!dead)vesteHD()});
  }
  function vesteHD(){ // liga a cidade nova e esconde o que ela substitui (e o contrário)
    if(!cid||!ready)return;const q=tex&&cid.pronto&&cid.vivo;if(q!==hdOn){hdOn=q;cid.liga(q);ruasNovas=true;sig='';el.classList.toggle('hd',q)}
    const v=(id,on)=>{if(m.getLayer(id)&&(m.getLayoutProperty(id,'visibility')||'visible')!==(on?'visible':'none'))m.setLayoutProperty(id,'visibility',on?'visible':'none')};
    for(const id of PLANAS)v(id,id==='faixa'?!q&&!tex:!q);
    for(const k of blocos.keys()){v('p'+k,!q);v('teto-p'+k,!q)}
    semPostes();
  }
  const predioIds=()=>['predio3d',...[...blocos.keys()].map(k=>'p'+k)].filter(id=>m.getLayer(id));
  function vidro(){const c=state().cam,b=c==='atras'||c==='pista'?c:c==='perseguicao'?'atras':'';if(b===baixa)return;baixa=b;semPostes()}
  function semPostes(){if(m.getLayer('poste'))m.setLayoutProperty('poste','visibility',baixa==='pista'||hdOn?'none':'visible')}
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
    if(!(tex||neon)||!l){if(m.getLayer(t))m.removeLayer(t);return}
    const h=id==='predio3d'?['*',1.25,['max',['coalesce',['get','render_height'],7],6]]:['*',1.25,['get','h']];
    if(!m.getLayer(t))m.addLayer({id:t,type:'fill-extrusion',source:l.source,...(id==='predio3d'?{'source-layer':'building',minzoom:l.minzoom||14}:{}),paint:{'fill-extrusion-color':neon?'#10173a':noite?'#222c48':'#b9b2a6','fill-extrusion-base':h,'fill-extrusion-height':['+',h,.6],'fill-extrusion-vertical-gradient':false}},m.getLayer('brilho')?'brilho':undefined);
    m.setLayoutProperty(t,'visibility',m.getLayoutProperty(id,'visibility')||'visible');
  }
  function texturas(){
    if(tex&&!imagens())return;
    for(const id of predioIds()){m.setPaintProperty(id,'fill-extrusion-pattern',tex?porAltura(id==='predio3d'?'render_height':'h',id==='predio3d'?'r':'h'):undefined);laje(id)}
    for(const [id,k] of VIAS_TX)if(m.getLayer(id))m.setPaintProperty(id,'line-pattern',tex?'tx-via'+k:undefined);
    if(m.getLayer('faixa'))m.setLayoutProperty('faixa','visibility',tex?'none':'visible');
    vesteHD();
  }
  function veste(){if(neon){vesteNeon();return}const t=state().tex===true;if(t===tex)return;tex=t;texturas()}
  // Neon: cada prédio ganha fachada com janelas acesas (as imagens são feitas uma vez por estilo)
  let nvFeitos=new Set();
  function vesteNeon(){
    if(!ready)return;
    if(!m.hasImage('nx-0-0'))for(let t=0;t<4;t++)for(let v=0;v<2;v++)m.addImage(`nx-${t}-${v}`,fachadaNeon(t,v),{pixelRatio:2});
    if(m.getLayer('agua')&&!m.hasImage('nx-reflexo')){m.addImage('nx-reflexo',reflexoNeon(0),{pixelRatio:2});m.setPaintProperty('agua','fill-pattern','nx-reflexo')}
    for(const id of predioIds())if(!nvFeitos.has(id)){nvFeitos.add(id);m.setPaintProperty(id,'fill-extrusion-pattern',porNeon(id==='predio3d'?'render_height':'h'));m.setPaintProperty(id,'fill-extrusion-vertical-gradient',false);laje(id)}
  }
  const cor=()=>({'fill-extrusion-color':neon?['interpolate',['linear'],['get','h'],3,'#141b40',10,'#19214b',25,'#1f295a',60,'#2b3a80']:['interpolate',['linear'],['get','h'],3,noite?'#182545':'#d9ccb8',10,noite?'#22335c':'#e8ddc9',25,noite?'#2c4274':'#f1e8da',60,noite?'#3a5496':'#fffaf0'],'fill-extrusion-height':['*',1.25,['get','h']],'fill-extrusion-opacity':1,'fill-extrusion-vertical-gradient':true});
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
  const sc0=r=>!!r.sc&&(r.sc.classList.contains('gh')||r.sc.classList.contains('tf')); // carros
  const porMetro=(ll,b)=>{const a=m.project([ll.lng-Math.cos(b)*2/mLon(ll.lat),ll.lat+Math.sin(b)*2/M_LAT]),z=m.project([ll.lng+Math.cos(b)*2/mLon(ll.lat),ll.lat-Math.sin(b)*2/M_LAT]);return Math.hypot(z.x-a.x,z.y-a.y)/4};
  // o mapa projeta no plano da altura da câmera: o que está acima ou abaixo dele é deslocado na tela
  function sobe(r,ll,ppm,pi,alvo){
    r.h=Math.abs((r.h||0)-alvo)<.05?alvo:(r.h||0)+(alvo-(r.h||0))*.35;
    const rel=r.h-(cam&&cam.visto||0);let dx=0,dy=0;
    if(Math.abs(rel)>.02&&ppm>0){const g=m.project(ll),cx=el.clientWidth/2,cy=el.clientHeight/2+m.getPadding().top/2,prof=1.5*el.clientHeight/ppm,k=prof/Math.max(prof*.4,prof-rel*Math.cos(pi));
      dx=cx+(g.x-cx)*k-g.x;dy=cy+(g.y-cy-ppm*rel*Math.sin(pi))*k-g.y}
    if(Math.abs(dx-(r.dx||0))>.3||Math.abs(dy-(r.dy||0))>.3){r.dx=dx;r.dy=dy;r.mk.setOffset([dx,dy])}
  }
  const escondido=(h,ll,graus,olho,v)=>elev.tunel(ll.lng,ll.lat,graus)||elev.tapa(ll.lng,ll.lat,h+.9,v.c[0]+olho[0]/v.kx,v.c[1]+olho[1]/v.ky,olho[2]);
  // na rampa o carro visto de lado inclina junto com a pista
  function rampa(r,ll,ppm,pi,b){
    if(!Number.isFinite(r.graus))return 0;
    const a=r.graus*Math.PI/180,dx=Math.sin(a)*3/mLon(ll.lat),dy=Math.cos(a)*3/M_LAT,frente={lng:ll.lng+dx,lat:ll.lat+dy},tras={lng:ll.lng-dx,lat:ll.lat-dy};
    const hf=elev.altura(frente.lng,frente.lat,r.graus),ht=elev.altura(tras.lng,tras.lat,r.graus);if(Math.abs(hf-ht)<.08)return 0;
    const pf=m.project(frente),pt=m.project(tras),sobeY=h=>-ppm*h*Math.sin(pi);
    const chato=Math.atan2(pf.y-pt.y,pf.x-pt.x),real=Math.atan2(pf.y+sobeY(hf)-pt.y-sobeY(ht),pf.x-pt.x);
    let d=Math.atan2(Math.sin(real-chato),Math.cos(real-chato))*Math.abs(Math.sin(a-b)); // de frente ou de traseira não se vê inclinação
    return Math.max(-.17,Math.min(.17,d));
  }
  function ajusta(now,oclusao){
    const v=cerca(now);if(!v.c)return;
    const c=m.getCenter(),b=m.getBearing()*Math.PI/180,pi=m.getPitch()*Math.PI/180,d=1.5*el.clientHeight*mpp(c.lat,m.getZoom()); // distância da câmera ao centro
    const ox=(c.lng-v.c[0])*v.kx-Math.sin(b)*d*Math.sin(pi),oy=(c.lat-v.c[1])*v.ky-Math.cos(b)*d*Math.sin(pi),olho=[ox,oy,d*Math.cos(pi)+(cam&&cam.visto||0)];
    const fator=Math.max(.25,Math.min(1.2,2**(m.getZoom()-18))).toFixed(2);
    // o seu carro nunca fica menor que 38 px; os outros ganham a mesma ampliação, para todos continuarem na mesma proporção
    // com a câmera inclinada, o que está atrás dela ou a mais de 450 m não é desenhado: a projeção jogava carros e placas no céu
    const baixa=m.getPitch()>=50,kx=mLon(c.lat),longe=(r,q)=>{const x=(q.lng-c.lng)*kx,y=(q.lat-c.lat)*M_LAT,fora=baixa&&(Math.hypot(x,y)>450||x*Math.sin(b)+y*Math.cos(b)+d*Math.sin(pi)<=4);if(fora!==!!r.fora){r.fora=fora;r.box.classList.toggle('longe',fora);if(r.pe&&fora)r.pe.hidden=true;if(r.fala&&fora)r.fala.hidden=true}return fora};
    for(const r of [...marks.values()].sort((a,b)=>(b.meu?1:0)-(a.meu?1:0))){
      if(longe(r,r.mk.getLngLat()))continue;
      if(!r.vol){
        if(r.cura&&r.k!==fator){r.k=fator;r.cura.style.scale=fator}
        const q=r.mk.getLngLat(),alt=cam&&cam.visto||0,moeda=r.moeda,graus=moeda?+moeda.dataset.g:NaN,chao=r.cura||moeda?elev.altura(q.lng,q.lat,graus):0;
        if(moeda||chao||alt||r.dy){
          const ppm=porMetro(q,b);sobe(r,q,ppm,pi,chao);
          if(moeda){const k=(Math.max(22,Math.min(ppm*4.2,56))/30).toFixed(2);if(k!==r.k){r.k=k;moeda.style.scale=k}r.raioHd=Math.max(1.5,Math.min(9,Math.max(17,Math.min(ppm*2.2,34))/ppm));
            if(oclusao){const x=(q.lng-v.c[0])*v.kx,y=(q.lat-v.c[1])*v.ky,some=((x-ox)*Math.sin(b)+(y-oy)*Math.cos(b))<=2||tapado(olho,[x,y],v.l)||escondido(r.h||0,q,graus,olho,v);
              if(some!==r.some){r.some=some;r.mk.getElement().style.display=some?'none':''}}}
        }
        continue}
      const ll=r.mk.getLngLat(),x=(ll.lng-v.c[0])*v.kx,y=(ll.lat-v.c[1])*v.ky,meu=r.meu;
      // pixels por metro no lugar do carro: mede 4 m atravessados em relação à câmera
      const ppm=porMetro(ll,b),fundo=((x-ox)*Math.sin(b)+(y-oy)*Math.cos(b));
      if(meu&&ppm>0)ampl=Math.max(1,Math.min(3,38/(ppm*CARRO_M)));
      r.larg=2.4*Math.min(ampl,1.6); // largura que o desenho ocupa na rua
      const px=Math.max(meu?38:12,Math.min(ppm*CARRO_M*ampl,el.clientHeight*.3)),esc=px/(r.alt||50);
      if(!(Math.abs(esc-r.esc)<.005)){r.esc=esc;r.vol.style.transform=`${r.turn||''} scale3d(${esc},${esc},${esc})`;r.box.style.setProperty('--k',esc.toFixed(3))}
      r.ppm=ppm;r.tam=px;
      const carro=sc0(r);
      sobe(r,ll,ppm,pi,carro?elev.altura(ll.lng,ll.lat,r.graus):0);
      r.tomba=carro?rampa(r,ll,ppm,pi,b):0;
      if(oclusao){ // some o que está atrás de prédio, debaixo de viaduto ou dentro de túnel, conforme o lugar da câmera
        const some=!meu&&(fundo<=2||tapado(olho,[x,y],v.l))||escondido(r.h||0,ll,r.graus,olho,v);
        // o seu carro não some de todo: fica apagado, para você não se perder
        if(meu){const fosco=some;if(fosco!==!!r.fosco){r.fosco=fosco;r.mk.setOpacity(fosco?'.3':'1','.3');if(r.pe)r.pe.style.opacity=fosco?'.3':''}}
        else if(some!==r.some){r.some=some;r.mk.getElement().style.display=some?'none':''}
      }
      vista(r,ll,meu);fala(r,ll);
    }
  }
  // o balão do trânsito fica em pé, de frente para quem olha: preso ao carro ele deitava no chão e não dava para ler
  function fala(r,ll){
    const b=r.sc&&r.sc.querySelector('.tf-say'),p=b&&!b.hidden&&!r.some&&!r.fora?m.project(ll):null,W=el.clientWidth;
    if(!p||p.x<0||p.x>W||p.y<0||p.y>el.clientHeight){if(r.fala)r.fala.hidden=true;return}
    if(!r.fala){r.fala=document.createElement('div');el.appendChild(r.fala)}
    const cl='ta-fala'+(b.classList.contains('angry')?' angry':'');
    if(r.fala.className!==cl||r.fala.dataset.t!==b.textContent){r.fala.className=cl;r.fala.dataset.t=b.textContent;r.fala.replaceChildren(...[...b.childNodes].map(n=>n.cloneNode(true)))}
    r.fala.hidden=false;
    const w=r.fala.offsetWidth,h=r.fala.offsetHeight,x=Math.max(4,Math.min(W-w-4,p.x+(r.dx||0)-w/2)),y=Math.max(4,p.y+(r.dy||0)-(r.tam||40)*.7-h);
    r.fala.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  // com a câmera inclinada, o carro que tem vistas vira um desenho em pé, escolhido pelo ângulo entre o rumo dele e o da câmera
  function vista(r,ll,meu){
    const id=r.id,dados=id&&VISTAS[id[1]],sc=r.sc,pitch=m.getPitch();
    const folha=dados&&pitch>=50&&!r.some&&!r.fora&&!r.vol.hidden&&!(sc&&sc.hidden)&&pintado(id[1],+id[2]);
    r.box.classList.toggle('com-vista',!!folha);
    if(!folha){if(r.pe)r.pe.hidden=true;if(r.fogo)r.fogo.hidden=true;return}
    if(!r.pe){r.pe=document.createElement('canvas');r.pe.className='ta-vista';el.appendChild(r.pe)}
    const Q=folha.width/3;
    const rel=((((Number.isFinite(r.graus)?r.graus:0)-m.getBearing())%360)+540)%360-180;
    let ang=Math.round(rel/45)*45;if(ang===-180)ang=180;
    const q=ang===0&&pitch>=68?4:ANGULO[ang],chave=id[1]+id[2]+':'+q;
    if(r.pe.dataset.v!==chave){r.pe.dataset.v=chave;r.pe.width=r.pe.height=Q;r.pe.getContext('2d').drawImage(folha,(q%3)*Q,Math.floor(q/3)*Q,Q,Q,0,0,Q,Q)}
    // largura na tela pela geometria: comprimento visto de lado, menos da metade disso visto de trás ou de frente
    const [w,h]=dados[q],a=ang*Math.PI/180,larg=r.tam*(Math.abs(Math.sin(a))+.48*Math.abs(Math.cos(a))),e=larg/w,p=m.project(ll);
    r.pe.hidden=false;r.pe.style.width=r.pe.style.height=(Q*e).toFixed(1)+'px';
    r.pe.style.transform=`translate(${(p.x+(r.dx||0)-Q*e/2).toFixed(1)}px,${(p.y+(r.dy||0)-Q*e+h*e*.22).toFixed(1)}px) rotate(${(r.tomba||0).toFixed(3)}rad)`;
    r.pe.style.zIndex=meu?2:1;
    r.pe.classList.toggle('freio',!!(sc&&sc.classList.contains('brake')));
    r.pe.classList.toggle('secreto',+id[1].slice(1)>=window.GFCars.SEC);
    fogoVista(r,id,q,w,h,Q,e,sc);
  }
  // 4.42.0: de traseira, uma chama em cada escapamento, só na arrancada e no impulso
  function fogoVista(r,id,q,w,h,Q,e,sc){
    const aceso=(q===3||q===4)&&sc&&(sc.classList.contains('boost')||sc.classList.contains('arranca'))&&id[1][0]==='r';
    if(!aceso){if(r.fogo)r.fogo.hidden=true;return}
    const m_=+id[1].slice(1),[pos,alt]=window.GFCars.escapes(m_);
    if(!r.fogo){r.fogo=document.createElement('div');r.fogo.className='ta-fogo';el.appendChild(r.fogo)}
    if(r.fogo.dataset.m!==id[1]+q){r.fogo.dataset.m=id[1]+q;const lg=(pos.length<2?.26:pos.length<4?.19:.11)*w/Q*100;
      r.fogo.innerHTML=pos.map(p=>`<i style="left:${(50+p*w/2/Q*100).toFixed(1)}%;top:${(100-alt*h/Q*100).toFixed(1)}%;width:${lg.toFixed(1)}%"></i>`).join('')}
    r.fogo.hidden=false;r.fogo.style.width=r.fogo.style.height=r.pe.style.width;r.fogo.style.transform=r.pe.style.transform;r.fogo.style.zIndex=r.pe.style.zIndex;
  }
  // camada de luz e sombra entre o mapa e os carros, desenhada no chão em perspectiva (no lugar dos filtros pesados do CSS)
  const elev=viasElevadas(m,neon);
  let fx=null;
  function efeitos(now){
    if(!fx){fx=document.createElement('canvas');fx.className='ta-fx';m.getCanvas().after(fx)}
    const d=Math.min(window.devicePixelRatio||1,1.5),W=Math.round(el.clientWidth*d),H=Math.round(el.clientHeight*d);
    if(fx.width!==W||fx.height!==H){fx.width=W;fx.height=H}
    const g=fx.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,el.clientWidth,el.clientHeight);
    const pisca=(now%800)<400,treme=.85+.15*Math.sin(now/37)+.1*Math.sin(now/11);let anima=false;
    // onde a câmera está: um carro rente a ela (ou atrás) projeta a luz invertida, e ela cobria a tela inteira
    const c0=m.getCenter(),bx=m.getBearing()*Math.PI/180,recuo=1.5*el.clientHeight*mpp(c0.lat,m.getZoom())*Math.sin(m.getPitch()*Math.PI/180),kx0=mLon(c0.lat),baixa=m.getPitch()>=50;
    for(const r of marks.values()){
      if(!r.vol||r.vol.hidden||r.some||!r.tam||!(r.ppm>0))continue;
      const sc=r.sc;if(sc&&sc.hidden)continue;
      const cls=sc?sc.classList:null,carro=!!cls&&(cls.contains('gh')||cls.contains('tf')),transito=!!cls&&cls.contains('tf');if(!carro)continue;
      const ll=r.mk.getLngLat(),L=r.tam/r.ppm,a=(Number.isFinite(r.graus)?r.graus:0)*Math.PI/180,sa=Math.sin(a),ca=Math.cos(a),kx=mLon(ll.lat);
      // ponto no chão: f metros-de-carro à frente, l para a direita
      const P=(f,l)=>{const q=m.project([ll.lng+(f*sa+l*ca)*L/kx,ll.lat+(f*ca-l*sa)*L/M_LAT]);q.x+=r.dx||0;q.y+=r.dy||0;return q};
      const c1=P(0,0),teto=r.tam*5,fora=Math.max(r.tam*2,60);
      if(baixa&&(ll.lng-c0.lng)*kx0*Math.sin(bx)+(ll.lat-c0.lat)*M_LAT*Math.cos(bx)+recuo<Math.max(9,L*3+3))continue;
      if(c1.x<-fora||c1.y<-fora||c1.x>el.clientWidth+fora||c1.y>el.clientHeight+fora)continue;
      const poli=(pts,cor)=>{const q=pts.map(([f,l])=>P(f,l));if(q.some(v=>Math.hypot(v.x-c1.x,v.y-c1.y)>teto))return;g.beginPath();q.forEach((v,i)=>i?g.lineTo(v.x,v.y):g.moveTo(v.x,v.y));g.closePath();g.fillStyle=cor;g.fill()};
      const oval=(f,l,rf,rl,cor)=>poli(OVAL.map(([c,s])=>[f+c*rf,l+s*rl]),cor);
      const halo=(f,l,raio,rgb,forca)=>{const c=P(f,l),b=P(f,l+raio),px=Math.max(2,Math.min(r.tam*.6,Math.hypot(b.x-c.x,b.y-c.y))),gr=g.createRadialGradient(c.x,c.y,0,c.x,c.y,px);gr.addColorStop(0,`rgba(${rgb},${forca})`);gr.addColorStop(1,`rgba(${rgb},0)`);g.fillStyle=gr;g.fillRect(c.x-px,c.y-px,px*2,px*2)};
      g.globalCompositeOperation='source-over';
      const sd=noite?0:.12; // de dia a sombra cai para um lado, como o sol; à noite fica embaixo
      oval(-sd,sd,.62,.34,'rgba(0,0,0,.2)');oval(-sd*.6,sd*.6,.52,.26,'rgba(0,0,0,.28)');
      g.globalCompositeOperation='lighter';
      const freio=cls.contains('brake'),feito=cls.contains('done'),fogo=!feito&&!transito&&(cls.contains('boost')||cls.contains('arranca')); // como no desenho de cima: só na arrancada e no impulso
      if(!transito){const loja=sc.classList.contains('gj-neon'),cor=loja?sc.style.getPropertyValue('--gc'):r.gc||(r.gc=getComputedStyle(sc).getPropertyValue('--gc').trim()||'#38d6ff'),amp=sc.classList.contains('gj-denso')?1.6:1;const c=P(0,0),q=P(0,.6),px=Math.max(3,Math.min(r.tam*1.1,Math.hypot(q.x-c.x,q.y-c.y)*1.25))*amp,gr=g.createRadialGradient(c.x,c.y,0,c.x,c.y,px),hex=/^#[0-9a-f]{6}$/i.test(cor);
        gr.addColorStop(0,cor);gr.addColorStop(.45,hex?cor+'99':cor);gr.addColorStop(1,hex?cor+'00':'rgba(0,0,0,0)');g.save();g.translate(c.x,c.y);g.scale(1,Math.max(.45,Math.cos(m.getPitch()*Math.PI/180)));g.translate(-c.x,-c.y);
        g.globalAlpha=loja?.8*(+sc.style.getPropertyValue('--gja')||1):noite?.5:.28;g.fillStyle=gr;g.fillRect(c.x-px,c.y-px,px*2,px*2);g.restore()}
      const farol=!transito&&sc.classList.contains('gj-farol')&&sc.style.getPropertyValue('--farol');
      if((noite||farol)&&!feito&&farol!=='transparent'){
        // 4.66.3: no Neon os faróis jogam um cone branco-azulado forte e comprido (nos outros carros, proporcional)
        const forte=farol&&sc.classList.contains('gj-forte'),fim=neon?(transito?2.8:forte?5.2:4.4):transito?1.9:forte?4:2.9,forca=neon?(transito?.42:.85):transito?.2:farol?.65:.4,fc=neon?'205,235,255':'255,240,180';
        for(const l of [-.16,.16]){const a0=P(.45,l),a1=P(fim,l*3.4),gr=g.createLinearGradient(a0.x,a0.y,a1.x,a1.y);gr.addColorStop(0,farol?farol+'b0':`rgba(${fc},${forca})`);gr.addColorStop(1,farol?farol+'00':`rgba(${fc},0)`);
          poli([[.45,l-.07],[fim,l*3.4-.55],[fim+.18,l*3.4],[fim,l*3.4+.55],[.45,l+.07]],gr);halo(.48,l,.16,'255,250,215',.9)}
      }
      if(neon){ // lanterna em barra vermelha contínua com brilho forte e o reflexo magenta espalhando pela pista atrás do carro
        const k=transito?.6:1,fim=-.5-(transito?1.6:2.8),a0=P(-.5,0),a1=P(fim,0),gr=g.createLinearGradient(a0.x,a0.y,a1.x,a1.y);
        gr.addColorStop(0,`rgba(255,40,170,${(.8*k).toFixed(2)})`);gr.addColorStop(.45,`rgba(215,40,255,${(.38*k).toFixed(2)})`);gr.addColorStop(1,'rgba(150,40,255,0)');
        poli([[-.48,-.36],[fim,-.75],[fim-.2,0],[fim,.75],[-.48,.36]],gr);
        for(const l of [-.2,0,.2])halo(-.5,l,freio?.5:.34,'255,45,90',(freio?1:.85)*k);
      }else if(noite||freio)for(const l of [-.17,.17])halo(-.5,l,freio?.42:.2,'255,40,30',freio?.95:.6);
      for(const [lado,l] of [['turn-l',-.24],['turn-r',.24]])if(cls.contains(lado)){anima=true;if(pisca){halo(.42,l,.22,'255,176,0',.95);halo(-.46,l,.22,'255,176,0',.95)}}
      if(fogo){anima=true;const pos=window.GFCars.escapes(r.id?+r.id[1].slice(1):0)[0],meia=pos.length<2?.09:pos.length<3?.07:pos.length<4?.055:.04,c=.34*treme; // uma chama por escapamento
        for(const p of pos){const l=p*.22;poli([[-.5,l-meia],[-.5-c,l],[-.5,l+meia]],'rgba(255,110,20,.85)');poli([[-.5,l-meia/2],[-.5-c*.6,l],[-.5,l+meia/2]],'rgba(255,235,150,.95)')}halo(-.62,0,.36,'255,130,30',.45)}
      g.globalCompositeOperation='source-over';
    }
    return anima;
  }
  // sombra no chão: a planta do prédio deslocada para o lado oposto da luz, em metros (cresce junto com o zoom).
  // Uma camada só, do mapa base: uma por bloco de prédios cortava os quadros por segundo pela metade
  function sombra(id){
    const l=m.getLayer(id),t='sombra-'+id;if(!l||m.getLayer(t))return; // fica ligada também onde os blocos substituem o prédio do mapa base
    const desl=z=>['literal',[-(2**(z-14))*.9,(2**(z-14))*.7].map(v=>noite?-v:v)];
    m.addLayer({id:t,type:'fill',source:l.source,...(id==='predio3d'?{'source-layer':'building',minzoom:14}:{}),paint:{'fill-color':'#000','fill-opacity':noite?.38:.22,'fill-translate':['interpolate',['exponential',2],['zoom'],14,desl(14),20,desl(20)],'fill-translate-anchor':'map'}},predioIds()[0]);
  }
  const luzDoCeu=()=>m.setLight(neon?{anchor:'map',position:[1.2,300,50],color:'#c4b6ff',intensity:.3}:noite?{anchor:'map',position:[1.4,300,40],color:'#9db2ff',intensity:.42}:{anchor:'map',position:[1.3,135,35],color:'#fff2dc',intensity:.5});
  let ruas=null,ruasNovas=true,ruasEm=0,ruasAqui=null; // índice das ruas para recuar os prédios, refeito só quando chegam blocos do mapa
  const crus=new Map(); // bloco -> prédios já ajustados e com quantas ruas foram conferidos
  const fcol=f=>({type:'FeatureCollection',features:f});
  function ajustaBloco(k){
    const c=crus.get(k);if(!c)return c;
    let x0=180,x1=-180,y0=90,y1=-90;for(const f of c.f){const [x,y]=f.geometry.coordinates[0][0];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    let n=0;if(ruas&&ruas.n)for(let i=Math.floor(x0*ruas.kx/CEL_R);i<=Math.floor(x1*ruas.kx/CEL_R);i++)for(let j=Math.floor(y0*M_LAT/CEL_R);j<=Math.floor(y1*M_LAT/CEL_R);j++)n+=(ruas.g.get(chaveR(i,j))||[]).length;
    if(!n||n===c.n)return null; // nada a conferir neste bloco
    c.n=n;const r=recuaPredios(c.f,ruas);if(r.length===c.f.length&&r.every((x,i)=>x===c.f[i]))return null;
    if(cid)cid.bloco(k,r);c.f=r;formas.set(k,r.map(x=>contorno(x.geometry.coordinates[0],x.properties.h)));voltaEm=0;return r;
  }
  function arrumaRuas(now){
    const c0=m.getCenter(),andei=ruasAqui?Math.hypot((c0.lng-ruasAqui[0])*mLon(c0.lat),(c0.lat-ruasAqui[1])*M_LAT):1e9;
    if(cid){const s=state();if(s.sinaisVer!==sinaisVer){sinaisVer=s.sinaisVer;cid.sinais(s.sinais?s.sinais():[]);ruasNovas=true}cid.mar(temMar)}
    if((andei>200||ruasNovas)&&now-ruasEm>3000){ruasNovas=false;ruasEm=now;ruasAqui=[c0.lng,c0.lat];ruas=indiceRuas(m.querySourceFeatures('v',{sourceLayer:'transportation',filter:['match',['get','class'],Object.keys(ASFALTO),true,false]}),ruasAqui);for(const c of crus.values())c.ver=true;if(cid&&tex)cid.refaz(ruas,ruasAqui)}
    for(const [k,c] of crus){if(!c.ver)continue;c.ver=false;const r=ajustaBloco(k),src=m.getSource('p'+k);if(r&&src){src.setData(fcol(r));break}} // um bloco por vez, sem engasgo
  }
  const dropBloco=k=>{if(cid)cid.bloco(k,null);crus.delete(k);formas.delete(k);const id='p'+k;if(m.getLayer('teto-'+id))m.removeLayer('teto-'+id);if(m.getLayer(id))m.removeLayer(id);if(m.getSource(id))m.removeSource(id);nvFeitos.delete(id);blocos.delete(k)};
  // onde há blocos nossos, os prédios do mapa de base saem de cena (senão ficariam dois no mesmo lugar)
  const base=()=>{const v=[...blocos.values()].some(n=>n>0)?'none':'visible';for(const id of ['predio3d','teto-predio3d'])if(m.getLayer(id))m.setLayoutProperty(id,'visibility',v)};
  function predios(){
    const c=m.getCenter(),b=m.getBearing()*Math.PI/180;
    // só o que a câmera alcança: um leque para a frente (4.16.1). Atrás dela ninguém vê, e cada bloco custa memória e processamento
    const want=new Set(),kx=mLon(c.lat);
    for(const d of [-150,0,300,600,900,1200])for(const l of [-1,0,1]){const w=l*(200+Math.max(0,d)*.8),[x,y]=pTile(c.lat+(Math.cos(b)*d-Math.sin(b)*w)/M_LAT,c.lng+(Math.sin(b)*d+Math.cos(b)*w)/kx);want.add(x+'-'+y)}
    // numa curva os blocos de antes ficam mais um pouco, para não recarregar à toa
    for(const k of want){const n=blocos.get(k);if(n!==undefined){blocos.delete(k);blocos.set(k,n)}}
    for(const k of [...blocos.keys()]){if(blocos.size<=10)break;if(!want.has(k)&&blocos.get(k)>=0)dropBloco(k)}
    for(const k of want){
      if(blocos.has(k)||[...blocos.values()].filter(n=>n<0).length>=3)continue;
      blocos.set(k,-1);const [x,y]=k.split('-').map(Number);
      pFetch(k).then(txt=>{
        if(dead||!blocos.has(k))return;const f=txt?pDecode(txt,x,y):[],id='p'+k;
        let pronto=f;if(f.length){formas.set(k,f.map(x=>contorno(x.geometry.coordinates[0],x.properties.h)));crus.set(k,{f,n:0});pronto=ajustaBloco(k)||f;if(cid&&pronto===f)cid.bloco(k,f)}
        if(f.length&&!m.getSource(id)){m.addSource(id,{type:'geojson',data:fcol(pronto),tolerance:.6,maxzoom:16});m.addLayer({id,type:'fill-extrusion',source:id,paint:cor()},m.getLayer('brilho')?'brilho':undefined);if(tex&&m.hasImage('tx-h-0')){m.setPaintProperty(id,'fill-extrusion-pattern',porAltura('h','h'));laje(id)}if(hdOn)for(const x of [id,'teto-'+id])if(m.getLayer(x))m.setLayoutProperty(x,'visibility','none')}
        voltaEm=0;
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
  // 4.16.1: mar animado. Um desenho de ondas repetido, redesenhado 5 vezes por segundo e só quando há mar na tela
  let mar=null,marEm=0,marVisto=0,temMar=false;
  function ondas(t){
    const n=64,c=mar||(mar=Object.assign(document.createElement('canvas'),{width:n,height:n})),g=c.getContext('2d',{willReadFrequently:true});
    g.fillStyle=noite?'#0d2547':'#5bbdf0';g.fillRect(0,0,n,n);g.lineWidth=2.5;g.lineCap='round';
    for(const [y0,cor,vel,amp] of [[8,noite?'#1d4a7a':'#9fdcff',1,3],[24,noite?'#163a66':'#7fcdf7',-1.4,2.5],[40,noite?'#2a5f94':'#ffffff',.8,3],[56,noite?'#163a66':'#7fcdf7',-1,2]]){
      g.strokeStyle=cor;g.beginPath();for(let x=0;x<=n;x+=4){const y=y0+Math.sin((x/n)*4*Math.PI+t*vel*2.2)*amp+Math.sin(t*.9+y0)*2;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke();
    }
    return g.getImageData(0,0,n,n);
  }
  let reflexoEm=0;
  function anima(now){
    if(!ready||hdOn||now-marEm<200||!m.getLayer('mar'))return;marEm=now;
    if(now-marVisto>1500){marVisto=now;temMar=m.queryRenderedFeatures({layers:['mar']}).length>0}
    if(neon){if(!m.hasImage('nx-reflexo'))return;if(m.getPaintProperty('mar','fill-pattern')!=='nx-reflexo')m.setPaintProperty('mar','fill-pattern','nx-reflexo');if(temMar||now-reflexoEm>1200){reflexoEm=now;m.updateImage('nx-reflexo',reflexoNeon(now/1000))}return}
    if(!m.hasImage('onda')){m.addImage('onda',ondas(0),{pixelRatio:1});m.setPaintProperty('mar','fill-pattern','onda');return}
    if(temMar)m.updateImage('onda',ondas(now/1000));
  }
  const CURA={'cura-borda':['#ffffff','#00c853'],'cura-miolo':['#00e676','#eaffd0'],'cura-setas':['#eaffd0','#00a844']};
  let temCura=false,piscaFase=-1;
  function pisca(now){ // 2,5 trocas por segundo: chama atenção sem passar do limite seguro de 3 piscadas por segundo
    const fase=temCura?Math.floor(now/400)%2:0;if(fase===piscaFase||!m.getLayer('cura-miolo'))return;piscaFase=fase;
    for(const [id,c] of Object.entries(CURA))m.setPaintProperty(id,'line-color',c[fase]);
    if(m.getLayer('elev-trilha'))m.setPaintProperty('elev-trilha','fill-extrusion-color',fase?['case',['==',['get','eg'],1],'#eaffd0',['get','cor']]:['get','cor']);
  }
  const layers=()=>{ // traçados por cima do mapa 3D
    if(m.getSource('jogo'))return;
    if(noite)criaPostes(); // 4.66.0: no Neon também, as ruas têm as poças de luz quente dos postes
    m.addSource('jogo',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    const cap={'line-cap':'round','line-join':'round'},g=['get','g'],larg=(v,min=1.5)=>['interpolate',['exponential',2],['zoom'],14,['max',min,['*',v,.16]],18,['*',v,1],21,['*',v,2.4]],line=(id,filter,paint,layout=cap)=>m.addLayer({id,type:'line',source:'jogo',filter,layout,paint});
    line('brilho',['==',g,'eg'],{'line-color':['get','c'],'line-width':larg(70,8),'line-blur':larg(30,4),'line-opacity':.75});
    line('linha',['==',g,'l'],{'line-color':['get','c'],'line-width':larg(['get','w']),'line-opacity':['get','o']});
    // linha de cura: borda, miolo e tracejado que trocam de cor (pisca sem sumir)
    for(const [id,w,extra] of [['cura-borda',46],['cura-miolo',32],['cura-setas',11,{'line-dasharray':[1,1]}]])line(id,['==',g,'eg'],{'line-width':larg(w,2),'line-color':CURA[id][0],'line-color-transition':{duration:0},...extra},extra?{'line-join':'round'}:cap);
    piscaFase=-1;
    // rota traçada, no mapa simples (com a cidade em alta definição quem desenha é a faixa com setas)
    line('rota-borda',['==',g,'r'],{'line-color':'#fff','line-width':larg(62,9)});line('rota',['==',g,'r'],{'line-color':['get','c'],'line-width':larg(44,6)});
    line('tracejada',['==',g,'d'],{'line-color':['get','c'],'line-width':larg(['get','w']),'line-opacity':['get','o'],'line-dasharray':[1.6,1.2]},{'line-join':'round'});
    m.addLayer({id:'ponto',type:'circle',source:'jogo',filter:['==',g,'p'],paint:{'circle-color':['get','c'],'circle-radius':['get','w'],'circle-stroke-width':3,'circle-stroke-color':'#fff','circle-pitch-alignment':'map'}});
    if(neon){ // rota como faixa ciano brilhante: halo largo desfocado por baixo e miolo claro
      // azul neon das artes: brilho azul largo, faixa azul elétrica e um fio claro no meio
      line('rota-halo',['==',g,'r'],{'line-color':'#1f6bff','line-width':larg(150,20),'line-blur':larg(75,12),'line-opacity':.6});m.moveLayer('rota-halo','rota-borda');
      m.setPaintProperty('rota-borda','line-color','#1aa3ff');m.setPaintProperty('rota-borda','line-width',larg(70,10));m.setPaintProperty('rota-borda','line-blur',larg(14,3));
      m.setPaintProperty('rota','line-color','#27d4ff');m.setPaintProperty('rota','line-width',larg(40,6));
      line('rota-fio',['==',g,'r'],{'line-color':'#dff8ff','line-width':larg(9,1.5),'line-blur':larg(3,.5),'line-opacity':.9});
    }
    sig='';
  };
  m.on('render',()=>desenhos++);
  m.on('style.load',()=>{if(cid)cid.zera();hdOn=false;elev.zera();sig='';blocos.clear();crus.clear();lastBlocos=0;layers();ruasEmMetros(m);luzDoCeu();if(m.getLayer('predio3d')){m.setPaintProperty('predio3d','fill-extrusion-opacity',1);sombra('predio3d')};poeCidade();formas=new Map();tex=false;vestido=null;nvFeitos=new Set()}); // o estilo novo vem sem as texturas: veste de novo
  // só assume a tela quando o mapa 3D recebeu blocos de verdade: sem eles ficaria um vazio no lugar do mapa plano
  let bloco=false,carregado=false;
  const assumir=()=>{if(dead||ready||!bloco||!carregado)return;ready=true;clearTimeout(slow);layers();ruasEmMetros(m);luzDoCeu();if(m.getLayer('predio3d')){m.setPaintProperty('predio3d','fill-extrusion-opacity',1);sombra('predio3d')};poeCidade();onReady();raf=requestAnimationFrame(frame)};
  m.on('sourcedata',e=>{if(e.tile&&e.sourceId==='v'&&e.tile.state==='loaded'){bloco=true;assumir()}});
  m.once('load',()=>{carregado=true;assumir()});
  const assentados=new Map();let assentadosDe=null;
  function shapes(){
    const f=[];
    if(assentadosDe!==ruas||assentados.size>30000){assentados.clear();assentadosDe=ruas}
    lmap.eachLayer(l=>{
      const o=l.options||{};
      if(l instanceof L.CircleMarker){const p=l.getLatLng();f.push({type:'Feature',properties:{g:'p',c:o.fillColor||o.color||'#fff',w:o.radius||6},geometry:{type:'Point',coordinates:[p.lng,p.lat]}})}
      else if(l instanceof L.Polyline&&!(l instanceof L.Polygon)&&/nav-/.test(o.className||'')){ // rota traçada: faixa própria no 3D
        if(/nav-rota/.test(o.className)){const c=l.getLatLngs().map(p=>[p.lng,p.lat]);if(c.length>1)f.push({type:'Feature',properties:{g:'r',c:o.color},geometry:{type:'LineString',coordinates:c}})}
      }
      else if(l instanceof L.Polyline&&!(l instanceof L.Polygon)&&o.className!=='eg-seta'){
        const ll=l.getLatLngs(),parts=ll.length&&Array.isArray(ll[0])?ll:[ll],eg=o.className==='eg',rival=o.pane==='rastro'; // 4.16.4: rastro dos rivais fino no 3D
        for(const s of parts)if(s.length>1)f.push({type:'Feature',properties:{g:eg?'eg':o.dashArray?'d':'l',c:o.color||'#38d6ff',w:rival?4:(o.weight||3)*(eg?1:1.25),o:rival?.6:o.opacity==null?1:o.opacity},geometry:{type:'LineString',coordinates:rival?rastroNaRua(ruas,s.map(p=>[p.lng,p.lat]),assentados):s.map(p=>[p.lng,p.lat])}});
      }
    });
    const k=f.map(x=>{const c=x.geometry.coordinates,e=Array.isArray(c[0])?c[c.length-1]:c;return x.properties.g+x.properties.c+(x.properties.w||'')+c.length+':'+e[0]+','+e[1]}).join('|');
    temCura=f.some(x=>x.properties.g==='eg');
    if(k!==sig&&m.getSource('jogo')){sig=k;if(neon)neonPinos(f.filter(x=>x.properties.g==='r').map(x=>x.geometry.coordinates));if(cid){cid.cura(f.filter(x=>x.properties.g==='eg').map(x=>x.geometry.coordinates));cid.rota(f.filter(x=>x.properties.g==='r').map(x=>x.geometry.coordinates))}m.getSource('jogo').setData({type:'FeatureCollection',features:f});elev.trilha(f.filter(x=>x.geometry.type==='LineString'&&x.properties.g!=='d'&&x.properties.g!=='r'))}
  }
  // carrinhos, radares e brilhos: o próprio desenho muda de casa, e o app continua mexendo nele como antes
  function markers(now,detalhes){
    const seen=new Set(),moedasHd=[];let andou=false,meu=null;
    lmap.eachLayer(l=>{
      if(!(l instanceof L.Marker)||!l._icon)return;seen.add(l);const icon=l._icon;let r=marks.get(l),novo=false;
      if(r&&r.icon!==icon){drop(l,r);r=null}
      const p=l.getLatLng();
      if(!r){
        const w=document.createElement('div');w.className=`m3 ${icon.className.replace(/leaflet-\S+/g,'')}`;w.style.width=icon.style.width;w.style.height=icon.style.height;
        let nodes,cura=null;
        if(icon.tagName==='IMG'){const i=document.createElement('img');i.src=icon.src;i.alt='';i.style.width=i.style.height='100%';w.appendChild(i);nodes=null;if(w.classList.contains('eg-fx'))cura=i}
        else{nodes=[...icon.childNodes];w.append(...nodes)}
        const flat=!!w.querySelector('.gh-car')||icon.tagName==='IMG';
        const mk=new ml.Marker({element:w,rotationAlignment:flat?'map':'viewport',pitchAlignment:flat?'map':'viewport',subpixelPositioning:true}).setLngLat([p.lng,p.lat]).addTo(m);
        marks.set(l,r={icon,nodes,mk,box:w,cura,href:'',vol:null,sc:null,alvo:[p.lat,p.lng],de:[p.lat,p.lng],t0:now,dur:0,em:now});novo=true;andou=true;
      }else if(p.lat!==r.alvo[0]||p.lng!==r.alvo[1]){
        // leitura nova: parte de onde o carro está desenhado e chega lá no tempo que as leituras levam para vir
        const q=r.mk.getLngLat(),salto=Math.hypot((p.lat-q.lat)*M_LAT,(p.lng-q.lng)*mLon(p.lat))>150;
        r.de=salto?[p.lat,p.lng]:[q.lat,q.lng];r.dur=continuo?0:Math.max(100,Math.min(1200,now-r.em));r.t0=r.em=now;r.alvo=[p.lat,p.lng]; // no replay a posição chega a cada quadro: vai direto, sem atraso
      }
      if(r.t0){const k=r.dur?Math.min(1,(now-r.t0)/r.dur):1;r.pos=[r.de[1]+(r.alvo[1]-r.de[1])*k,r.de[0]+(r.alvo[0]-r.de[0])*k];if(!r.vol)r.mk.setLngLat(r.pos);andou=true;if(k>=1)r.t0=0}
      if(r.vol){ // carros: desenhados sempre sobre o asfalto, corrigindo aos poucos para não pular
        const c=r.pos||[r.alvo[1],r.alvo[0]],[ex,ny]=encaixe(naRua(ruas,c[0],c[1],r.graus,(r.larg||2.4)),r.meu,r.meu?state().speed:NaN),a=r.des||(r.des=[ex,ny]);
        a[0]+=(ex-a[0])*.15;a[1]+=(ny-a[1])*.15;
        const lng=c[0]+a[0]/mLon(c[1]),lat=c[1]+a[1]/M_LAT,q=r.mk.getLngLat();
        if(Math.abs(q.lng-lng)>2e-7||Math.abs(q.lat-lat)>2e-7){r.mk.setLngLat([lng,lat]);andou=true}
      }
      if(novo||detalhes){lift(r);reflete(r,l)}
      if(r.meu)meu=r;
      if(hdOn&&r.moeda){const q=r.mk.getLngLat();if(r.some!==true&&!r.fora)moedasHd.push({lng:q.lng,lat:q.lat,v:+r.moeda.textContent||10,raio:r.raioHd||1.8,h:r.h||0,f:(q.lng*1e4%3+3)%3})}
    });
    if(cid)cid.moedas(moedasHd);
    for(const [l,r] of marks)if(!seen.has(l))drop(l,r);
    return {andou,meu};
  }
  // a pilha acompanha o desenho (troca de modelo ou cor) e o rumo que o app grava no .gh-car
  function lift(r){
    const car=r.box.querySelector('.gh-car'),svg=car&&car.querySelector('svg'),img=svg&&svg.querySelector(':scope>image:not(.gc-fire)');
    r.moeda=r.box.querySelector('.coin');
    if(!img)return;const href=img.getAttribute('href'),sc=r.box.querySelector('.gh,.tf');
    r.sc=sc;r.meu=!!sc&&sc.classList.contains('me');r.gc=null;if(r.vol)r.vol.classList.toggle('eu',r.meu);
    if(r.href!==href){if(r.vol)r.vol.remove();r.href=href;r.id=href.match(/cars\/([rt]\d+)-(\d)/);r.vol=volume(r.box,href,+svg.getAttribute('width'),+svg.getAttribute('height'),!!r.box.querySelector('.tf'));r.vol.classList.toggle('eu',!!r.meu);r.turn=null}
    enfeita3d(r,svg,href);
    const turn=car.style.transform||'';r.alt=+svg.getAttribute('height');
    if(r.turn!==turn){r.turn=turn;r.graus=parseFloat((turn.match(/rotate\((-?[\d.]+)deg/)||[])[1]);r.esc=0}
    r.vol.hidden=!!(sc&&sc.hidden);
  }
  function drop(l,r){if(hdOn&&r.moeda&&euEm){const q=r.mk.getLngLat();if(Math.hypot((q.lng-euEm.lng)*mLon(q.lat),(q.lat-euEm.lat)*M_LAT)<40)cid.estoura({lng:q.lng,lat:q.lat,v:+r.moeda.textContent||10,raio:r.raioHd||1.8,h:r.h||0})}if(r.pe)r.pe.remove();if(r.fogo)r.fogo.remove();if(r.fala)r.fala.remove();if(r.vol)r.vol.remove();r.mk.remove();if(r.nodes)r.icon.append(...r.nodes);marks.delete(l)}
  const tras=document.createElement('div');tras.className='ta-tras';tras.hidden=true;tras.innerHTML=TRASEIRA;
  tras.style.cssText='position:absolute;left:0;top:0;pointer-events:none;z-index:3';el.appendChild(tras);
  tras.insertAdjacentHTML('afterbegin',window.GFCars.BST+window.GFCars.BST);
  function traseira(){
    const s=state(),on=s.cam==='pista'&&s.follow&&!livre&&!vis.giro&&m.getPitch()>=70;let meu=null; // 4.16.4: só de perto do chão
    for(const r of marks.values()){const g=r.box.querySelector('.gh.me');if(g)meu={r,g}}
    if(meu&&(meu.r.fora||meu.r.box.classList.contains('com-vista')))meu=null;
    for(const r of marks.values())r.box.style.visibility=on&&meu&&r===meu.r?'hidden':'';
    tras.hidden=!(on&&meu&&!meu.g.hidden);if(tras.hidden)return;
    const ll=meu.r.mk.getLngLat(),p=m.project(ll),br=m.getBearing()*Math.PI/180,a=m.project([ll.lng-Math.cos(br)*2/mLon(ll.lat),ll.lat+Math.sin(br)*2/M_LAT]),z=m.project([ll.lng+Math.cos(br)*2/mLon(ll.lat),ll.lat-Math.sin(br)*2/M_LAT]);
    const w=Math.max(60,Math.min(Math.hypot(z.x-a.x,z.y-a.y)/4*TRASEIRA_M,el.clientHeight*.34));
    tras.style.width=w+'px';tras.firstChild.style.cssText='display:block;width:100%';
    tras.style.transform=`translate(${(p.x+(meu.r.dx||0)-w/2).toFixed(1)}px,${(p.y+(meu.r.dy||0)-w*.4).toFixed(1)}px)`;
    tras.classList.toggle('boost',meu.g.classList.contains('boost'));tras.style.setProperty('--bc',meu.g.style.getPropertyValue('--bc'));
    tras.style.setProperty('--gc',getComputedStyle(meu.g).getPropertyValue('--gc')||'#e33');
    tras.querySelector('.lz').style.filter=meu.g.classList.contains('brake')?'brightness(1.6) drop-shadow(0 0 7px #ff3030)':noite?'drop-shadow(0 0 5px #ff3030)':'';
  }
  // 4.16.2: Atrás e Pista voam a poucos metros do chão. Com prédio na frente: parado, a câmera gira até um ângulo livre
  // (o rumo do GPS parado não vale muito); andando, ou se nenhum ângulo serve, sobe. Só volta a descer após 1,5 s livre
  let vis={quando:0,pitch:0,giro:0,folga:0,alvo:0};
  const GIROS=[0,30,-30,60,-60,90,-90,120,-120,150,-150,180];
  function desimpede(t,parado){
    const agora=performance.now();if(agora-vis.quando<150&&vis.alvo===t.pitch)return vis;
    const v=cerca(agora),novo=vis.alvo!==t.pitch;vis.quando=agora;vis.alvo=t.pitch;if(!v.c){vis.pitch=t.pitch;vis.giro=0;return vis}
    const x=(t.lng-v.c[0])*v.kx,y=(t.lat-v.c[1])*v.ky,d=1.5*el.clientHeight*mpp(t.lat,t.z);
    const livreDe=(giro,p,soCarro)=>{const br=(t.b+giro)*Math.PI/180,s=Math.sin(br),c=Math.cos(br),pi=p*Math.PI/180,olho=[x-s*d*Math.sin(pi),y-c*d*Math.sin(pi),d*Math.cos(pi)];
      // o carro, os dois lados dele e 15 m à frente; bem de cima, basta o carro aparecer
      const pontos=p>55&&!soCarro?[[x,y],[x+c*2.5,y-s*2.5],[x-c*2.5,y+s*2.5],[x+s*15,y+c*15]]:[[x,y]];
      return !pontos.some(q=>tapado(olho,q,v.l))};
    if(parado){if(vis.alvo===t.pitch&&vis.pitch===t.pitch&&livreDe(vis.giro,t.pitch,vis.giro!==0))return vis;const g=GIROS.find(g=>livreDe(g,t.pitch))??GIROS.find(g=>livreDe(g,t.pitch,true));if(g!==undefined){ // sem ângulo com folga, basta o carro
      vis.giro=g;vis.pitch=t.pitch;vis.folga=agora;return vis}}
    vis.giro=0;let p=t.pitch;while(p>6&&!livreDe(0,p))p-=6;
    if(novo||p<=vis.pitch){vis.pitch=p;vis.folga=agora}else if(agora-vis.folga>1500)vis.pitch=p;
    return vis;
  }
  function camera(dt,meu){
    const s=state(),q=meu&&meu.mk.getLngLat(),p=s.follow&&q?[q.lat,q.lng]:s.pos,k=1-Math.pow(.02,dt); // aproxima suavemente, igual em qualquer taxa de quadros
    gestos(!s.girado);
    const z=lmap.getZoom(),dz=z-zPlano;zPlano=z;
    if(livre){
      if(!s.follow&&!s.geral){if(dz)m.easeTo({zoom:m.getZoom()+dz,duration:200});return} // passeio livre; os botões + e − continuam valendo
      livre=false;const c=m.getCenter();cam={lng:c.lng,lat:c.lat,z:m.getZoom(),b:m.getBearing(),pitch:m.getPitch(),top:m.getPadding().top/(el.clientHeight||1)};
    }
    if(tocando){movendo=true;return}
    let t;
    if(s.follow&&p){
      if(Number.isFinite(s.head))bearing=s.head;
      const slower=Math.min(1,Math.max(0,((s.speed||0)-40)/80)); // quanto mais rápido, mais longe a câmera
      const cm=CAMS[s.cam]||CAMS.normal;
      t={lng:p[1],lat:p[0],z:z+ZOOM_EXTRA+cm.z-.7*slower,b:bearing,pitch:cm.pitch,top:cm.top};
      if(cm.pitch>PITCH){const v=desimpede(t,!(s.speed>=8));t.pitch=v.pitch;t.b+=v.giro}else vis.giro=0; // câmeras baixas não ficam atrás de prédio
    }else{const c=lmap.getCenter();t={lng:c.lng,lat:c.lat,z:lmap.getZoom()-1,b:0,pitch:30,top:0}}
    if(!cam||Math.abs(cam.lng-t.lng)+Math.abs(cam.lat-t.lat)>.02)cam={...t};
    else{cam.lng+=(t.lng-cam.lng)*k;cam.lat+=(t.lat-cam.lat)*k;cam.z+=(t.z-cam.z)*k;cam.pitch+=(t.pitch-cam.pitch)*k;cam.top+=(t.top-cam.top)*k;cam.b+=((((t.b-cam.b)%360)+540)%360-180)*k}
    const top=Math.round(el.clientHeight*cam.top),a=m.getCenter();
    // em cima do viaduto a câmera sobe junto: o ponto para onde ela olha passa a ter a altura do carro
    const alto=s.follow&&meu?meu.h||0:0;cam.alt=Math.abs((cam.alt||0)-alto)<.03?alto:(cam.alt||0)+(alto-(cam.alt||0))*k;
    movendo=Math.abs(a.lng-cam.lng)>3e-7||Math.abs(a.lat-cam.lat)>3e-7||Math.abs(m.getZoom()-cam.z)>.003||Math.abs(((m.getBearing()-cam.b)%360+540)%360-180)>.06||Math.abs(m.getPitch()-cam.pitch)>.06||Math.abs(m.getPadding().top-top)>0||Math.abs((cam.visto||0)-cam.alt)>.02;
    if(movendo){cam.visto=cam.alt;m.jumpTo({elevation:cam.alt,center:[cam.lng,cam.lat],zoom:cam.z,bearing:cam.b,pitch:cam.pitch,padding:{top,bottom:0,left:0,right:0}})}
  }
  function ritmo(now,dt){
    if(movendo){soma+=dt;quadros++}
    if(now-medeEm<900)return;
    const s=state();
    if(s.fps){
      if(!medidor){medidor=document.createElement('div');medidor.className='ta-fps';el.appendChild(medidor)}
      medidor.textContent=`${movendo?Math.round(quadros/Math.max(.001,soma)):'parado'}${movendo?' fps':''} · ${Math.round(desenhos*1000/(now-medeEm))} desenhos/s · ${pr}x${hdOn?' · cenário '+cid.nivel:''}`;
    }else if(medidor){medidor.remove();medidor=null}
    if(quadros>6&&soma>.4){
      const nv=hdOn?cid.nivel:0,r=ajustePr(soma/quadros/escala,pr,PR0(s.cam),nv,hdOn,bons);
      // 4.64.0: cada troca de resolução redesenha a tela inteira (pisca). Subiu e logo teve de baixar: fica na menor até o fim
      const sobe=r.pr>pr||(hdOn&&r.nivel>nv),desce=r.pr<pr||(hdOn&&r.nivel<nv);
      if(desce&&now-subiuEm<30000)firme=true;
      if(sobe&&firme){bons=0}
      else{if(sobe)subiuEm=now;if(r.pr!==pr){pr=r.pr;m.setPixelRatio(pr)}if(hdOn&&r.nivel!==nv)cid.nivel=r.nivel;bons=r.bons}
    }
    soma=quadros=desenhos=0;medeEm=now;
  }
  function frame(now){
    if(dead)return;raf=requestAnimationFrame(frame);
    if(document.hidden||now<proximo-3)return;proximo=Math.max(proximo+quadro,now); // em média, em tela de qualquer frequência
    const dt=Math.min(.25,(now-(last||now))/1000);last=now;
    const detalhes=now-lastCarros>100;if(detalhes)lastCarros=now;
    const {andou,meu}=markers(now,detalhes);
    if(now-lastShapes>180){lastShapes=now;elev.atualiza(noite);shapes();vidro();veste()}
    camera(dt||.016,meu);if(!hdOn)pisca(now);if(hdOn&&!movendo&&now-vivoEm>48){const p=cid.vivas;if(p&&now-vivoEm>=p-3){vivoEm=now;m.triggerRepaint()}}anima(now);euEm=meu?meu.mk.getLngLat():null;
    const oclusao=now-oclusaoEm>120&&(movendo||andou||detalhes);if(oclusao)oclusaoEm=now;
    if(movendo||andou||detalhes){ajusta(now,oclusao);traseira()}
    if(movendo||andou||fxSujo||now-fxEm>66){fxEm=now;fxSujo=!!efeitos(now)}
    ritmo(now,dt);
    if(now-lastBlocos>700){lastBlocos=now;predios();arrumaRuas(now)}if(now-lastPostes>900){lastPostes=now;luzDasRuas()}
    if(neon&&now-neonEm>250){neonEm=now;neonHud();neonPerto();estrelas()}if(neon)fluxoNeon(now);
  }
  // ---------- 4.65.0: Neon (artes do Azure Drive 3D) ----------
  let neonEm=0,pinos=[];const hud=neon?document.createElement('div'):null;
  // céu estrelado por cima do horizonte roxo: aparece com a câmera baixa, some quando ela olha de cima
  const ceuEstrelas=neon?document.createElement('div'):null;
  if(ceuEstrelas){ceuEstrelas.className='neon-estrelas';ceuEstrelas.setAttribute('aria-hidden','true');el.appendChild(ceuEstrelas)}
  function estrelas(){const p=m.getPitch(),f=Math.max(0,Math.min(1,(p-58)/24));ceuEstrelas.style.height=(f*36).toFixed(1)+'%';ceuEstrelas.hidden=f<=0}
  // fluxo de faróis (brancos) e lanternas (vermelhas) nas avenidas e viadutos
  let fluxoEm=0,fluxoT=0;
  function fluxoNeon(now){if(now-fluxoEm<110||!m.getLayer('neon-fluxo-a'))return;fluxoEm=now;fluxoT=(fluxoT+1)%7;const t=fluxoT*.5;
    m.setPaintProperty('neon-fluxo-a','line-dasharray',[0,t,.6,3-t]);m.setPaintProperty('neon-fluxo-b','line-dasharray',[0,3-t,.6,t])}
  if(hud){
    const arco=(lado)=>`<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="nhg-${lado}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset=".55" stop-color="#2f8bff"/><stop offset="1" stop-color="#2fffe0"/></linearGradient></defs><circle class="nh-base" cx="50" cy="50" r="44"/><circle class="nh-valor" cx="50" cy="50" r="44" stroke="url(#nhg-${lado})"/><circle class="nh-brilho" cx="50" cy="50" r="44" stroke="url(#nhg-${lado})"/></svg>`;
    hud.className='neon-hud';hud.setAttribute('aria-hidden','true');
    hud.innerHTML=`<div class="nh-topo"><span class="nh-dist"><svg viewBox="0 0 24 24"><path d="M12 22s7-7.2 7-12.5A7 7 0 0 0 5 9.5C5 14.8 12 22 12 22z"/><circle cx="12" cy="9.5" r="2.6"/></svg><span></span></span><span class="nh-tempo"><svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 3h5"/></svg><span></span></span></div><div class="nh-bussola"><i class="nh-n">N</i></div><div class="nh-manobra" hidden><svg viewBox="0 0 48 48" class="nh-seta"></svg><div><b></b><small></small></div></div><div class="nh-arco esq">${arco('e')}<b class="nh-vel">0</b><small>km/h</small></div><div class="nh-arco dir">${arco('d')}<b class="nh-lim">--</b><small>limite</small></div>`;
    el.appendChild(hud);
  }
  const C_ARCO=2*Math.PI*44,VISIVEL=.36;
  function poeArco(q,frac,lado){ // arco de 36% do círculo, aberto para dentro da tela
    const v=q.querySelector('.nh-valor'),b=q.querySelector('.nh-base'),g=q.querySelector('.nh-brilho'),tot=C_ARCO*VISIVEL,ini=lado==='e'?180-VISIVEL*180:-VISIVEL*180;
    for(const c of [b,v,g])c.style.transform=`rotate(${ini}deg)`;
    b.style.strokeDasharray=`${tot} ${C_ARCO}`;const f=Math.max(0,Math.min(1,frac));
    const arcoV=`${(tot*f).toFixed(1)} ${C_ARCO}`;v.style.strokeDasharray=arcoV;g.style.strokeDasharray=arcoV;
    if(lado==='d'){v.style.strokeDashoffset=g.style.strokeDashoffset=`${-(tot*(1-f)).toFixed(1)}`} // o da direita enche de baixo para cima
  }
  function neonHud(){
    const s=state(),p=painel?painel():{},kmh=Number.isFinite(s.speed)?Math.round(s.speed):0,lim=p.lim||0;
    hud.querySelector('.nh-vel').textContent=kmh;poeArco(hud.querySelector('.nh-arco.esq'),kmh/(lim?Math.max(lim*1.25,60):160),'e');
    hud.querySelector('.nh-lim').textContent=lim||'--';poeArco(hud.querySelector('.nh-arco.dir'),lim?Math.min(1,kmh/lim):0,'d');
    hud.classList.toggle('acima',!!lim&&kmh>lim);
    hud.querySelector('.nh-bussola').style.transform=`rotate(${(-m.getBearing()).toFixed(1)}deg)`;
    const di=hud.querySelector('.nh-dist'),te=hud.querySelector('.nh-tempo');di.hidden=!p.dist;te.hidden=!p.tempo;di.lastChild.textContent=p.dist||'';te.lastChild.textContent=p.tempo||'';
    const mb=hud.querySelector('.nh-manobra');mb.hidden=!p.seta;
    if(p.seta){const sv=mb.querySelector('svg');if(sv.dataset.k!==p.seta){sv.dataset.k=p.seta;sv.innerHTML=p.seta}mb.querySelector('b').textContent=p.falta||'';mb.querySelector('small').textContent=p.rua||''}
  }
  function neonPinos(linhas){ // marcadores ciano ao longo da rota, a cada 280 m
    for(const q of pinos)q.mk.remove();pinos=[];
    for(const l of linhas){let acum=0;for(let i=1;i<l.length&&pinos.length<80;i++){const [x0,y0]=l[i-1],[x1,y1]=l[i],d=Math.hypot((x1-x0)*mLon(y0),(y1-y0)*M_LAT);
      let falta=280-acum;while(d>=falta&&pinos.length<80){const t=falta/d,ll=[x0+(x1-x0)*t,y0+(y1-y0)*t],e=document.createElement('div');e.className='neon-pino';e.innerHTML='<i>↑</i>';
        pinos.push({ll,mk:new ml.Marker({element:e,anchor:'bottom',rotationAlignment:'viewport',pitchAlignment:'viewport'}).setLngLat(ll)});falta+=280}
      acum=(acum+d)%280}}
    neonPerto();
  }
  function neonPerto(){ // só os próximos (até 1,6 km do carro) ficam no mapa
    const c=euEm||m.getCenter();
    for(const q of pinos){const d=Math.hypot((q.ll[0]-c.lng)*mLon(c.lat),(q.ll[1]-c.lat)*M_LAT),ver=d<1600&&d>25;if(ver&&!q.on){q.mk.addTo(m);q.on=true}else if(!ver&&q.on){q.mk.remove();q.on=false}}
  }
  const ro=new ResizeObserver(()=>{if(!dead)m.resize()});ro.observe(el);
  const api={
    setNight(n){n=!!n||!!neon;if(n===noite||dead)return;noite=n;if(cid)cid.noite(n);el.style.background=neon?ceuNeon:ceu(n);m.setStyle(window.GFMap.style(n,true,neon),{diff:false})},
    get ready(){return ready},map:m,carro:()=>euEm,
    arrasta(dx,dy,dz){livre=true;m.panBy([-dx,-dy],{duration:0});if(dz)m.setZoom(m.getZoom()+dz)},
    get cidade(){return cid},stop(){if(dead)return;dead=true;if(cid)cid.para();clearTimeout(slow);cancelAnimationFrame(raf);ro.disconnect();for(const e of ['touchend','touchcancel','mouseup'])window.removeEventListener(e,soltou,{capture:true});for(const [l,r] of marks)drop(l,r);try{m.remove()}catch(e){}el.remove()},
  };
  return api;
}
window.GF3D={start};
})();
