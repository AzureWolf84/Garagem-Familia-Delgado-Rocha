// 4.18.0: cidade em alta definição no mapa 3D. Chão, ruas, fachadas, árvores e placas desenhados em WebGL dentro do próprio mapa.
// Por que não usar os padrões do mapa: eles não têm versões reduzidas para longe (cintilam no horizonte) e mudam de tamanho com o zoom.
// Aqui tudo tem medida real em metros, poucas chamadas de desenho e malhas prontas na placa de vídeo, refeitas só quando o carro muda de região.
(()=>{'use strict';
const M_LAT=110540,mLon=lat=>111320*Math.cos(lat*Math.PI/180),LADO=512,CAMADAS=10,ALTO=1.25;
// camadas de tex/cidade.webp: 0 asfalto, 1 calçada, 2 grama, 3 terra, 4 tijolo, 5 casas, 6 concreto, 7 apartamentos, 8 vidro, 9 água
// fachadas: [camada, largura em metros, andares, colunas de janelas]
const FACH={casa:[5,16,2,6],conc:[6,11,2,4],apto:[7,10,4,3],vidro:[8,9,4,6]},ANDAR=3.1*ALTO;
// folha de tex/mobilia.webp (4×4): largura e altura de cada desenho em metros
const MOB={arvore:[0,6.2,6],palmeira:[1,6.6,7.6],poste:[2,7.6,7.6],semaforo:[3,4.6,4.6],pare:[4,2.9,2.9]},VEL={30:5,40:6,50:7,60:8,70:9,80:10,90:11,100:12,110:13,120:14,20:15};
const CLASSES={motorway:1,trunk:1,primary:1,secondary:1,tertiary:1,minor:1,service:1};
const sorte=(x,y)=>{const s=Math.sin(x*12.9898+y*78.233)*43758.5453;return s-Math.floor(s)};
const cortar=(...a)=>(window.earcut.default||window.earcut)(...a);
const linhas=g=>g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
const CAB=`#version 300 es
precision highp float;precision highp sampler2DArray;`;
const NEBLINA=`uniform vec3 uCam;uniform vec3 uNeb;uniform vec2 uDist;uniform float uNoite;
vec3 longe(vec3 c,vec3 p){float d=distance(p,uCam);return mix(c,uNeb,smoothstep(uDist.x,uDist.y,d)*.85);}`;
const VS_CHAO=CAB+`layout(location=0) in vec2 p;layout(location=1) in vec4 a;uniform mat4 uM;uniform float uBase;out vec3 vP;out vec4 vA;
void main(){vP=vec3(p,uBase);vA=a;gl_Position=uM*vec4(p,uBase,1.);}`;
// a = [distância ao eixo, distância ao longo, meia largura, tipo]. Tipos: 0-4 textura de chão; 10+ pintura: 10 sem eixo, 11 amarela dupla, 12 amarela tracejada,
// 13+n branca tracejada com n faixas no mesmo sentido; 30 faixa de pedestres; 31 sombra de árvore; 32 luz de poste; 33 espuma na margem
const FS_CHAO=CAB+`in vec3 vP;in vec4 vA;uniform sampler2DArray uT;uniform vec2 uFase;out vec4 o;${NEBLINA}
void main(){int t=int(vA.w+.5);vec2 w=vP.xy+uFase;float esc=t==0?4.:t==1?2.4:t==4?3.:6.;vec3 c=texture(uT,vec3(w/esc,float(t))).rgb;
  c*=.96+.07*sin(w.x*.113+sin(w.y*.071)*2.)*sin(w.y*.127+1.7); // variação larga: esconde a repetição
  if(t==0)c*=1.12;else if(t==1&&vA.z==0.)c*=vec3(.90,.88,.83);
  c=mix(c,c*vec3(.27,.33,.55),uNoite);o=vec4(longe(c,vP),1.);}`;
const FS_TINTA=CAB+`in vec3 vP;in vec4 vA;uniform sampler2DArray uT;uniform vec2 uFase;uniform float uHora;out vec4 o;${NEBLINA}
float traco(float x,float c,float w){float f=fwidth(x);return (1.-smoothstep(w*.5-f*.5,w*.5+f,abs(x-c)))*clamp(w*2.4/max(f,1e-4),0.,1.);}
void main(){
  int t=int(vA.w+.5);vec2 w=vP.xy+uFase;float u=vA.x,v=vA.y,m=vA.z,al=0.;vec3 br=vec3(.93),am=vec3(.98,.76,.10),c=br;
  if(t==31){float r=length(vec2(u,v));o=vec4(0.,0.,0.,smoothstep(1.,.25,r)*.42*(1.-uNoite*.5));return;}
  if(t==32){float r=length(vec2(u,v)),k=smoothstep(1.,0.,r);k=k*k*uNoite;o=vec4(longe(vec3(1.,.70,.32),vP)*k*.95,0.);return;}
  if(t==33){float o1=sin(v*.55+uHora*.9)*.5+sin(v*.21-uHora*.6)*.5,b=u-.5-o1*.16;al=smoothstep(.30,.0,abs(b))*(.55+.45*texture(uT,vec3(vec2(v,u*6.)/5.+uHora*.02,9.)).g)*(1.-u*.35);c=mix(vec3(.96,.99,1.),vec3(.45,.58,.80),uNoite);c=longe(c,vP);o=vec4(c*al,al);return;}
  if(t<30){
    float som=smoothstep(m-.9,m,abs(u))*.35;c=vec3(.05);al=som; // sarjeta
    if(m>3.5){float e=traco(abs(u),m-.4,.2);c=mix(c,br,e);al=max(al,e);}
    if(t==11){float d=max(traco(u,-.2,.18),traco(u,.2,.18));c=mix(c,am,d);al=max(al,d);}
    if(t==12){float d=traco(u,0.,.22)*step(fract(v/6.),.55);c=mix(c,am,d);al=max(al,d);}
    if(t>13){float n=float(t-13),lg=2.*m/n,k=fract((u+m)/lg),x=min(k,1.-k)*lg,borda=step(lg*.5,m-abs(u)),d=traco(x,0.,.22)*step(fract(v/8.),.55)*borda;c=mix(c,br,d);al=max(al,d);}
  }else{float f=fwidth(u),k=abs(fract(u/1.1)-.5)*1.1;al=smoothstep(.29+f,.29-f,k)*smoothstep(m,m-.05,abs(v));al=mix(al,.52,smoothstep(.2,.6,f));}
  float g=texture(uT,vec3(w/4.,0.)).g;al*=(.90+.18*smoothstep(.12,.34,g))*.96; // tinta gasta pelo asfalto
  c=mix(c,c*vec3(.27,.33,.55),uNoite)*(1.+uNoite*.5);c=longe(c,vP);o=vec4(c*al,al);
}`;
// água: a mesma textura em duas escalas e direções; o desenho do encontro delas dá as ondas, e a inclinação dá o brilho do sol ou da lua
const FS_AGUA=CAB+`in vec3 vP;in vec4 vA;uniform sampler2DArray uT;uniform vec2 uFase;uniform float uHora;uniform vec3 uSol;out vec4 o;${NEBLINA}
void main(){vec2 w=vP.xy+uFase;float d=distance(vP,uCam);
  vec2 torce=vec2(sin(w.y*.16+uHora*.7),cos(w.x*.14-uHora*.6))*.05;
  vec3 a=texture(uT,vec3(w/12.+torce+uHora*vec2(.016,.010),9.)).rgb,b=texture(uT,vec3(w.yx/18.5-torce+uHora*vec2(-.011,.014),9.)).rgb;
  float onda=dot(a+b,vec3(.17)),mar=.5+.5*sin(w.x*.021+w.y*.017+uHora*.35);
  vec3 c=mix(a,b,.5);c=c*c*1.25+c*.28;c=mix(c,vec3(.02,.36,.55),.22+.10*mar);
  vec3 V=normalize(uCam-vP);float fres=pow(1.-clamp(V.z,0.,1.),4.);
  vec3 N=normalize(vec3((a.gb-b.gb)*1.5,1.)),H=normalize(V+normalize(vec3(uSol.xy,.75)));float brilho=pow(max(dot(N,H),0.),90.)*smoothstep(.30,.62,onda);
  c=mix(c,vec3(.62,.84,.97),fres*.55);c+=vec3(1.,.97,.86)*(brilho*1.3+smoothstep(.70,.95,onda)*.35);
  if(uNoite>.5){c*=vec3(.15,.27,.50);c+=vec3(.62,.76,1.)*(brilho*.95+smoothstep(.55,.92,onda)*.20);}
  o=vec4(longe(c,vP),1.);}`;
const VS_PRED=CAB+`layout(location=0) in vec3 p;layout(location=1) in vec4 a;layout(location=2) in vec2 n;uniform mat4 uM;out vec3 vP;out vec2 vUV;flat out vec2 vK;out float vL;uniform vec3 uSol;uniform float uNoite;
void main(){vP=p;vUV=a.xy;vK=a.zw;vL=n.x==0.&&n.y==0.?1.:.62+.42*max(0.,dot(n,uSol.xy))+.10*n.y;gl_Position=uM*vec4(p,1.);}`;
const FS_PRED=CAB+`in vec3 vP;in vec2 vUV;flat in vec2 vK;in float vL;uniform sampler2DArray uT;uniform vec4 uGrade[4];out vec4 o;${NEBLINA}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  int t=int(vK.x+.5);vec3 c=texture(uT,vec3(vUV,float(t))).rgb;
  if(t<5){c=t==1?vec3(dot(c,vec3(.33)))*vec3(1.02,.97,.90):c*1.05;c*=.9+.2*vK.y;}
  else{
    vec3 tom=mix(vec3(1.),vec3(.80+.35*fract(vK.y*7.),.82+.3*fract(vK.y*13.),.80+.35*fract(vK.y*29.)),t==8?.55:.45);if(t==8)c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,.72);c*=tom*1.08;
  }
  float d=distance(vP,uCam);c*=vL;if(t>=5)c*=.72+.28*smoothstep(0.,5.,vP.z);
  if(uNoite>.5){
    c*=vec3(.24,.29,.48);
    if(t>=5){vec4 g=uGrade[t-5];vec2 q=vUV*g.xy,k=floor(q),f=fract(q);float r=h(k+floor(vK.y*997.));
      float jan=step(.16,f.x)*step(f.x,.84)*step(.22,f.y)*step(f.y,.80),perto=1.-smoothstep(.35,.9,max(fwidth(q.x),fwidth(q.y)));
      vec3 luz=r>.93?vec3(.72,.86,1.):vec3(1.,.78,.38);float on=step(.72,r);
      c+=luz*mix(.10,jan*on*(.55+.5*fract(r*31.)),perto);}
  }
  o=vec4(longe(c,vP),1.);
}`;
const VS_SOMBRA=CAB+`layout(location=0) in vec3 p;uniform mat4 uM;uniform vec3 uSol;void main(){gl_Position=uM*vec4(p.xy-uSol.xy*p.z*.62,0.,1.);}`;
const FS_SOMBRA=CAB+`out vec4 o;uniform float uNoite;void main(){o=vec4(0.,0.,.02,mix(.36,.22,uNoite));}`;
// moeda: disco de verdade, com espessura. a = [lado, altura, profundidade] do disco unitário; b = [u, v, parte] (0 face, 1 borda)
const VS_MOEDA=CAB+`layout(location=0) in vec3 p;layout(location=1) in vec3 a;uniform mat4 uM;uniform vec4 uPos;uniform vec3 uGiro;uniform vec2 uDir;out vec2 vUV;out vec3 vN;out vec2 vK;
void main(){float c=cos(uGiro.x),s=sin(uGiro.x);vec3 q=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);vec3 n=a.z>.5?vec3(p.x*c,p.y,-p.x*s):vec3(sign(p.z)*s,0.,sign(p.z)*c);
  float ct=cos(uGiro.y),st=sin(uGiro.y);q=vec3(q.x,q.y*ct-q.z*st,q.y*st+q.z*ct);n=vec3(n.x,n.y*ct-n.z*st,n.y*st+n.z*ct); // deita para a câmera
  vec2 tras=vec2(uDir.y,-uDir.x);vec3 g=vec3(uPos.xy+(uDir*q.x+tras*q.z)*uPos.w,uPos.z+q.y*uPos.w);
  vUV=a.xy;vN=n;vK=vec2(a.z,p.y);gl_Position=uM*vec4(g,1.);}`;
const FS_MOEDA=CAB+`in vec2 vUV;in vec3 vN;in vec2 vK;uniform sampler2D uT;uniform vec3 uCor;uniform float uCel;uniform float uHora;out vec4 o;
void main(){vec3 n=normalize(vN);float luz=.62+.5*max(0.,dot(n,normalize(vec3(-.35,.55,.75))));vec3 c;
  if(vK.x>.5){c=uCor*(.45+.55*luz)*(.75+.25*step(.5,fract(vUV.x*36.)));}
  else{vec2 q=(vUV-.5)*.985+.5;c=texture(uT,vec2((q.x+uCel)/6.,q.y)).rgb*luz*1.12;
    float f=vUV.x+vUV.y*.6-fract(uHora*.42)*4.2+1.;c+=vec3(1.,.98,.9)*smoothstep(.16,.0,abs(f))*.55;} // reflexo que atravessa a face
  float r=pow(max(0.,dot(n,normalize(vec3(.25,.35,.9)))),24.);o=vec4(c+r*.30,1.);}`;
// brilhos no espaço: facho da moeda, anel no chão, faíscas, emblemas da cura. a = [u, v]
const VS_LUZ=CAB+`layout(location=0) in vec3 p;layout(location=1) in vec4 a;layout(location=2) in vec4 c;uniform mat4 uM;out vec2 vUV;out vec4 vC;out float vT;void main(){vUV=a.xy;vT=a.z;vC=c;gl_Position=uM*vec4(p,1.);}`;
const FS_LUZ=CAB+`in vec2 vUV;in vec4 vC;in float vT;uniform sampler2D uT;uniform float uHora;out vec4 o;
void main(){int t=int(vT+.5);vec2 q=vUV*2.-1.;float a=0.;
  if(t==0){float x=abs(q.x);a=smoothstep(1.,.0,x)*smoothstep(1.,.1,vUV.y)*(.65+.35*sin(vUV.y*9.-uHora*7.));a+=smoothstep(.22,.0,x)*smoothstep(1.,.2,vUV.y)*.5;}
  else if(t==1){float r=length(q);a=smoothstep(.10,.0,abs(r-.86))+smoothstep(.86,.2,r)*.28*step(r,.86);}
  else if(t==2){float r=length(q);a=smoothstep(1.,.0,r);a*=a;a+=smoothstep(.10,.0,min(abs(q.x),abs(q.y)))*smoothstep(1.,.2,r)*.8;}
  else{vec4 e=texture(uT,vec2((vUV.x+5.)/6.,vUV.y));o=vec4(e.rgb*vC.a,e.a*vC.a);return;}
  a=clamp(a,0.,1.)*vC.a;o=vec4(mix(vC.rgb,vec3(1.),a*a*.55)*a,a*.72);}`;
// linha de cura: faixa de energia com setas correndo no sentido da rua. a = [lado -1..1, metros ao longo, comprimento]
const VS_CURA=CAB+`layout(location=0) in vec2 p;layout(location=1) in vec3 a;layout(location=2) in vec2 n;uniform mat4 uM;uniform vec3 uCam;out vec3 vA;out vec2 vP;void main(){vA=a;vec2 q=p+n*a.x*clamp(distance(vec3(p,0.),uCam)/75.,1.,3.6);vP=q;gl_Position=uM*vec4(q,.12,1.);}`;
const FS_CURA=CAB+`in vec3 vA;in vec2 vP;uniform float uHora;uniform float uNoite;uniform float uTom;out vec4 o;
void main(){float u=vA.x,s=vA.y,x=abs(u),ponta=smoothstep(0.,4.,s)*smoothstep(0.,4.,vA.z-s),f=max(fwidth(u),1e-3);
  float k=fract((s-x*2.6-uHora*9.)/7.),seta=smoothstep(.0,.06,k)*smoothstep(.40,.34,k)*smoothstep(.70+f,.70-f,x);
  float borda=smoothstep(.13+f,.0,abs(x-.80)),halo=smoothstep(1.,.80,x),pulso=.5+.5*sin(uHora*5.);
  float veia=.5+.5*sin(s*.9-uHora*6.+sin(u*7.+uHora*2.)*1.6),energia=halo*(.50+.22*veia+.12*pulso);
  vec3 c=mix(vec3(.0,.55,.24),vec3(.10,.95,.46),veia*.7+pulso*.2);if(uTom>.5){c=mix(vec3(.36,.05,.90),vec3(.55,.20,1.),veia*.5);}float a=uTom>.5?halo*.93:energia*.86;
  c=mix(c,uTom>.5?vec3(1.):vec3(.93,1.,.95),max(seta,borda*(.72+.28*pulso)));a=max(a,max(seta*.96,borda));a*=smoothstep(1.,.92,x)*ponta;
  c*=mix(.95,1.12,uNoite);o=vec4(c*a,a*.95);}`;
const VS_MOB=CAB+`layout(location=0) in vec3 p;layout(location=1) in vec4 a;uniform mat4 uM;uniform vec2 uDir;uniform vec3 uCam;uniform vec2 uAlc;out vec2 vUV;out vec3 vP;out float vD;
void main(){ // a = [lado, altura, u, v]; o desenho gira em torno do pé para ficar de frente para a câmera
  float d=distance(p.xy,uCam.xy),k=1.-smoothstep(uAlc.x*.85,uAlc.x,d);if(p.z>0.5)k=1.-smoothstep(uAlc.y*.85,uAlc.y,d);
  vec3 q=vec3(p.xy+uDir*a.x*k,a.y*k);vP=q;vUV=a.zw;vD=d;gl_Position=k<=0.?vec4(2.,2.,2.,1.):uM*vec4(q,1.);}`;
const FS_MOB=CAB+`in vec2 vUV;in vec3 vP;in float vD;uniform sampler2D uT;out vec4 o;${NEBLINA}
void main(){vec4 c=texture(uT,vUV);float corte=.45;if(vD<16.)corte=mix(1.01,.45,smoothstep(7.,16.,vD));if(c.a<corte)discard;
  vec3 k=c.rgb/max(c.a,.01);float brilho=smoothstep(.62,.95,max(k.r,max(k.g,k.b)));k=mix(k,k*mix(vec3(.26,.32,.50),vec3(1.),brilho*.75),uNoite);o=vec4(longe(k,vP),1.);}`;

const IMG={};
const foto=n=>IMG[n]||(IMG[n]=new Promise((ok,nao)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>{delete IMG[n];nao(new Error(n))};i.src=`tex/${n}.webp`}));

function cria(m,{noite,asfalto,postes=()=>[]}){
  let gl=null,prog=null,texT=null,texM=null,texC=null,morto=false,on=false,pronto=false,nivel=2,cam={x:0,y:0,z:300},feito=null;
  const malha={},blocos=new Map(); // blocos: "x-y" -> {vao,...}
  let sinais=[],mar=false,pedido=null;
  // ---- placa de vídeo ----
  const compila=(v,f,un)=>{const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h);gl.deleteShader(h)}
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const u={};for(const n of un)u[n]=gl.getUniformLocation(p,n);return {p,u}};
  const NEB=['uM','uCam','uNeb','uDist','uNoite','uT','uSol','uFase','uBase','uHora','uTom'];
  function monta(g){
    gl=g;prog={chao:compila(VS_CHAO,FS_CHAO,NEB),tinta:compila(VS_CHAO,FS_TINTA,NEB),agua:compila(VS_CHAO,FS_AGUA,NEB),pred:compila(VS_PRED,FS_PRED,[...NEB,'uGrade']),som:compila(VS_SOMBRA,FS_SOMBRA,NEB),mob:compila(VS_MOB,FS_MOB,[...NEB,'uDir','uAlc']),
      moeda:compila(VS_MOEDA,FS_MOEDA,[...NEB,'uPos','uGiro','uDir','uCor','uCel']),luz:compila(VS_LUZ,FS_LUZ,NEB),cura:compila(VS_CURA,FS_CURA,NEB)};
    const ani=gl.getExtension('EXT_texture_filter_anisotropic'),filtro=t=>{gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);if(ani)gl.texParameterf(t,ani.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(2,gl.getParameter(ani.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))};
    Promise.all([foto('cidade'),foto('mobilia'),foto('moedas')]).then(([a,b,d])=>{
      if(morto||gl!==g||g.isContextLost())return;
      const antes=[g.getParameter(g.TEXTURE_BINDING_2D),g.getParameter(g.ACTIVE_TEXTURE),g.getParameter(g.UNPACK_FLIP_Y_WEBGL),g.getParameter(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL)];
      const c=document.createElement('canvas');c.width=c.height=LADO;const x=c.getContext('2d',{willReadFrequently:true});
      g.activeTexture(g.TEXTURE0);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      texT=g.createTexture();g.bindTexture(g.TEXTURE_2D_ARRAY,texT);g.texStorage3D(g.TEXTURE_2D_ARRAY,10,g.RGBA8,LADO,LADO,CAMADAS);
      for(let i=0;i<CAMADAS;i++){x.drawImage(a,0,-i*LADO);g.texSubImage3D(g.TEXTURE_2D_ARRAY,0,0,0,i,LADO,LADO,1,g.RGBA,g.UNSIGNED_BYTE,x.getImageData(0,0,LADO,LADO).data)}
      filtro(g.TEXTURE_2D_ARRAY);g.generateMipmap(g.TEXTURE_2D_ARRAY);g.bindTexture(g.TEXTURE_2D_ARRAY,null);
      texM=g.createTexture();g.bindTexture(g.TEXTURE_2D,texM);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,b);filtro(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.generateMipmap(g.TEXTURE_2D);
      texC=g.createTexture();g.bindTexture(g.TEXTURE_2D,texC);g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,d);filtro(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.generateMipmap(g.TEXTURE_2D);
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,antes[2]);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,antes[3]);g.bindTexture(g.TEXTURE_2D,antes[0]);g.activeTexture(antes[1]);
      pronto=true;if(pedido)pedido();m.triggerRepaint();
    }).catch(()=>{});
  }
  const formato={chao:[[0,2,0],[1,4,8]],pred:[[0,3,0],[1,4,12],[2,2,28]],mob:[[0,3,0],[1,4,12]],moeda:[[0,3,0],[1,3,12]],luz:[[0,3,0],[1,4,12],[2,4,28]],cura:[[0,2,0],[1,3,8],[2,2,20]]},passo={chao:24,pred:36,mob:28,moeda:24,luz:44,cura:28};
  function sobe(velha,tipo,v,idx,origem){
    solta(velha);if(!gl||!idx.length)return null;const vao=gl.createVertexArray(),b=gl.createBuffer(),e=gl.createBuffer(),antes=gl.getParameter(gl.VERTEX_ARRAY_BINDING),ab=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
    for(const [l,n,o] of formato[tipo]){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,passo[tipo],o)}
    gl.bindVertexArray(antes);gl.bindBuffer(gl.ARRAY_BUFFER,ab);return {vao,b,e,n:idx.length,o:origem};
  }
  const solta=x=>{if(x&&gl){gl.deleteVertexArray(x.vao);gl.deleteBuffer(x.b);gl.deleteBuffer(x.e)}};
  // matriz do mapa (mercator) -> metros em torno da origem da malha, em precisão dupla
  function matriz(M,[lng,lat]){
    const s=Math.sin(lat*Math.PI/180),ox=(lng+180)/360,oy=.5-Math.log((1+s)/(1-s))/(4*Math.PI),sx=1/(360*mLon(lat)),sy=-1/(360*M_LAT*Math.cos(lat*Math.PI/180)),sz=1/(40075016.7*Math.cos(lat*Math.PI/180)),r=new Float32Array(16);
    for(let i=0;i<4;i++){r[i]=M[i]*sx;r[4+i]=M[4+i]*sy;r[8+i]=M[8+i]*sz;r[12+i]=M[i]*ox+M[4+i]*oy+M[12+i]}return r;
  }
  const camDe=o=>[(cam.lng-o[0])*mLon(o[1]),(cam.lat-o[1])*M_LAT,cam.z];
  function usa(p,M,o){
    const {u}=p,kx=111320*Math.cos(-24*Math.PI/180);gl.useProgram(p.p);gl.uniform3f(u.uSol,noite?-.5:.62,noite?.4:-.62,.5);gl.uniform2f(u.uFase,((o[0]+180)*kx)%444,((o[1]+90)*M_LAT)%444);gl.uniform1f(u.uBase,0);gl.uniform1f(u.uHora,(performance.now()/1000)%3600);gl.uniformMatrix4fv(u.uM,false,matriz(M,o));gl.uniform3fv(u.uCam,camDe(o));gl.uniform1f(u.uNoite,noite?1:0);gl.uniform3fv(u.uNeb,noite?[.045,.08,.18]:[.90,.94,.97]);gl.uniform2f(u.uDist,Math.max(500,cam.z*2.2),Math.max(2200,cam.z*6));gl.uniform1i(u.uT,0);
  }
  function mede(){const t=m.transform;try{const l=t.getCameraLngLat();cam={lng:l.lng,lat:l.lat,z:t.getCameraAltitude()}}catch(e){const c=m.getCenter();cam={lng:c.lng,lat:c.lat,z:200}}}
  const matDe=a=>a&&a.defaultProjectionData?a.defaultProjectionData.mainMatrix:a;
  const pinta=x=>{if(!x)return;gl.bindVertexArray(x.vao);gl.drawElements(gl.TRIANGLES,x.n,gl.UNSIGNED_INT,0)};
  const mistura=v=>{if(v){gl.enable(gl.BLEND);gl.depthMask(false)}else{gl.disable(gl.BLEND);gl.depthMask(true)}};
  // Tudo de frente para trás com teste de profundidade: prédios, asfalto, calçada, água, grama, chão. Cada ponto da tela é pintado uma vez só.
  function cidade(a){
    if(!on||!pronto)return;const M=matDe(a);mede();
    gl.disable(gl.CULL_FACE);gl.disable(gl.STENCIL_TEST);gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.enable(gl.DEPTH_TEST);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.activeTexture(gl.TEXTURE0);
    mistura(false);gl.depthFunc(gl.LESS);gl.bindTexture(gl.TEXTURE_2D_ARRAY,texT);
    let grade=false;for(const x of blocos.values()){if(!x)continue;usa(prog.pred,M,x.o);if(!grade){grade=true;gl.uniform4fv(prog.pred.u.uGrade,[5,6,7,8].flatMap(k=>{const f=Object.values(FACH).find(q=>q[0]===k);return [f[3],f[2],0,0]}))}pinta(x)}
    if(malha.base){
      const chao=(x,p=prog.chao)=>{if(x){usa(p,M,x.o);pinta(x)}};gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,4);chao(malha.asf);gl.polygonOffset(2,8);chao(malha.cal);
      gl.polygonOffset(3,12);chao(malha.agua,prog.agua);
      gl.polygonOffset(4,16);chao(malha.solo);gl.polygonOffset(5,20);if(malha.base){usa(prog.chao,M,malha.base.o);gl.uniform1f(prog.chao.u.uBase,-.4);pinta(malha.base);gl.uniform1f(prog.chao.u.uBase,0)} // o fundo vai um pouco abaixo: de ângulo rasante, um quadrado deste tamanho passava na frente das ruas
      mistura(true);gl.polygonOffset(0,0);chao(malha.tinta,prog.tinta);
      if(nivel>1){ // sombra: o próprio prédio achatado no chão; a profundidade garante que cada ponto escurece uma vez só
        gl.enable(gl.BLEND);gl.depthMask(true);gl.polygonOffset(-1,-6);for(const x of blocos.values())if(x&&Math.hypot(...camDe(x.o).slice(0,2))<1500){usa(prog.som,M,x.o);pinta(x)}}
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    gl.depthFunc(gl.LEQUAL);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);const b=m.getBearing()*Math.PI/180,dir=[Math.cos(b),-Math.sin(b)];
    if(malha.mob&&nivel>0){mistura(false);usa(prog.mob,M,malha.mob.o);gl.uniform2fv(prog.mob.u.uDir,dir);gl.uniform2f(prog.mob.u.uAlc,nivel>1?420:170,nivel>1?420:260);gl.bindTexture(gl.TEXTURE_2D,texM);pinta(malha.mob)}
    jogo(M,dir);
    gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,null);gl.depthMask(true);
  }
  // ---- moedas e linha de cura ----
  let moedas=[],disco=null,festa=[];const VAL={1:[0,[.80,.47,.24]],5:[1,[.74,.80,.88]],10:[2,[1,.76,.16]],25:[3,[.12,.86,.42]],50:[4,[.68,.30,.95]]};
  const LUZ={1:[1,.62,.30],5:[.66,.84,1],10:[1,.82,.15],25:[.15,1,.50],50:[.82,.40,1]};
  function fazDisco(){const s=new Saco(),N=40,E=.13;for(const z of [E,-E]){const c=s.n;s.v.push(0,0,z,.5,.5,0);s.n++;for(let i=0;i<=N;i++){const t=i/N*2*Math.PI,x=Math.cos(t),y=Math.sin(t);s.v.push(x,y,z,.5+x*.5*(z>0?1:-1),.5-y*.5,0);s.n++;if(i)s.i.push(c,c+i,c+i+1)}}
    for(let i=0;i<N;i++){const p=(k,z)=>{const t=k/N*2*Math.PI;return [Math.cos(t),Math.sin(t),z,k/N,z>0?1:0,1]};s.quad(p(i,-E),p(i+1,-E),p(i+1,E),p(i,E))}return s.fecha(null,'moeda',null)}
  function jogo(M,dir){
    const t=performance.now()/1000;festa=festa.filter(f=>t-f.t<.9);if(!moedas.length&&!malha.cura&&!malha.rota&&!festa.length)return;
    const o=malha.base?malha.base.o:[cam.lng,cam.lat],kx=mLon(o[1]),mx=(lng,lat)=>[(lng-o[0])*kx,(lat-o[1])*M_LAT],L=new Saco(),tras=[dir[1],-dir[0]];
    const placa=(x,y,z,w,h,tipo,c)=>{const v=(l,k)=>[x+dir[0]*w*l,y+dir[1]*w*l,z+h*k,l*.5+.5,tipo===3||tipo===2?1-k:k,tipo,0,...c];L.quad(v(-1,0),v(1,0),v(1,1),v(-1,1))};
    const chao=(x,y,z,r,tipo,c)=>{const v=(a,b)=>[x+a*r,y+b*r,z,a*.5+.5,b*.5+.5,tipo,0,...c];L.quad(v(-1,-1),v(1,-1),v(1,1),v(-1,1))};
    mistura(true);
    if(malha.rota){usa(prog.cura,M,malha.rota.o);gl.uniform1f(prog.cura.u.uTom,1);pinta(malha.rota);gl.uniform1f(prog.cura.u.uTom,0)}
    if(malha.cura){usa(prog.cura,M,malha.cura.o);pinta(malha.cura);
      for(const [lng,lat,i] of malha.cura.emb){const [x,y]=mx(lng,lat),d=Math.hypot(x-(cam.lng-o[0])*kx,y-(cam.lat-o[1])*M_LAT);if(d>500)continue;const k=Math.max(1.5,Math.min(5,d/48)),z=1.1+Math.sin(t*2.6+i)*.35;
        chao(x,y,.2,k*1.5*(1+.12*Math.sin(t*5+i)),1,[.2,1,.55,.85]);placa(x,y,z,k*(1+.06*Math.sin(t*5+i)),k*2,3,[1,1,1,1]);
        for(let q=0;q<4;q++){const f=(t*.55+q/4+i*.37)%1,g=q*1.9+i;placa(x+Math.cos(g)*k*1.3,y+Math.sin(g)*k*1.3,.4+f*k*3.2,k*.16*(1-f*.5),k*.32*(1-f*.5),2,[.55,1,.72,1-f])}}}
    const ms=moedas.map(c=>{const [x,y]=mx(c.lng,c.lat);return {...c,x,y,r:c.raio,z:(c.h||0)+c.raio*(1.45+.16*Math.sin(t*2.4+c.f))}});
    for(const c of ms){const l=LUZ[c.v]||LUZ[10],p=(t*.9+c.f)%1;chao(c.x,c.y,(c.h||0)+.15,c.r*(1.1+p*1.5),1,[...l,(1-p)*.95]);chao(c.x,c.y,(c.h||0)+.14,c.r*1.15,1,[...l,.8]);placa(c.x-tras[0]*c.r*.4,c.y-tras[1]*c.r*.4,(c.h||0),c.r*.62,c.r*(c.v>=25?8.5:6.2),0,[...l,.62])}
    if(ms.length){mistura(false);if(!disco)disco=fazDisco();usa(prog.moeda,M,o);const u=prog.moeda.u;gl.uniform2fv(u.uDir,dir);gl.bindTexture(gl.TEXTURE_2D,texC);const inc=m.getPitch()*Math.PI/180;
      for(const c of ms){const [cel,cor]=VAL[c.v]||VAL[10],q=(t+c.f)%3.2; // quase sempre de frente, para o número ser lido; a cada 3 s dá uma volta inteira
        const g=q<2.3?Math.sin(q*2.73)*.42:((q-2.3)/.9)**2*(3-2*(q-2.3)/.9)*2*Math.PI;gl.uniform4f(u.uPos,c.x,c.y,c.z,c.r);gl.uniform3f(u.uGiro,g,-(Math.PI/2-inc)*.62,0);gl.uniform3fv(u.uCor,cor);gl.uniform1f(u.uCel,cel);pinta(disco)}
      mistura(true)}
    for(const c of ms)for(let q=0;q<(c.v>=25?6:3);q++){const f=(t*.8+q*.31+c.f)%1,g=q*2.1+c.f+t*.7,l=LUZ[c.v]||LUZ[10];placa(c.x+Math.cos(g)*c.r*1.25,c.y+Math.sin(g)*c.r*1.25,c.z-c.r+f*c.r*2.4,c.r*.2*(1-f),c.r*.4*(1-f),2,[...l,1-f*.6])}
    for(const f of festa){const k=(t-f.t)/.9,[x,y]=mx(f.lng,f.lat),l=LUZ[f.v]||LUZ[10];chao(x,y,f.h+.2,f.raio*(1+k*4.5),1,[...l,1-k]);for(let q=0;q<14;q++){const g=q*.449*2,v=1+q%3*.5;placa(x+Math.cos(g)*f.raio*k*3*v,y+Math.sin(g)*f.raio*k*3*v,f.h+f.raio*(1.3+(k*4-k*k*4.2)*v),f.raio*.26*(1-k),f.raio*.52*(1-k),2,[...l,1-k])}}
    if(L.n){malha.luz=L.fecha(malha.luz,'luz',o);usa(prog.luz,M,o);gl.bindTexture(gl.TEXTURE_2D,texC);pinta(malha.luz)}
  }
  const vazio=()=>{solta(disco);disco=null;for(const k in malha){solta(malha[k]);malha[k]=null}for(const [k,x] of blocos){solta(x);blocos.set(k,null)}};
  const camada=(id,desenha,d3)=>({id,type:'custom',renderingMode:d3?'3d':'2d',
    onAdd(_,g){if(gl!==g||!prog){pronto=false;feito=null;try{monta(g)}catch(e){prog=null;console.warn('cidade',e.message)}}},render(g,a){if(prog)desenha(a)},onRemove(){}});
  // ---- malhas ----
  class Saco{constructor(){this.v=[];this.i=[];this.n=0}
    quad(a,b,c,d){this.v.push(...a,...b,...c,...d);const n=this.n;this.i.push(n,n+1,n+2,n,n+2,n+3);this.n+=4}
    tri(a,b,c){this.v.push(...a,...b,...c);const n=this.n;this.i.push(n,n+1,n+2);this.n+=3}
    poli(anel,buracos,vert){const f=[],h=[];for(const p of anel)f.push(p[0],p[1]);for(const r of buracos){h.push(f.length/2);for(const p of r)f.push(p[0],p[1])}
      const t=cortar(f,h.length?h:null),n=this.n;for(let k=0;k<f.length;k+=2)this.v.push(...vert(f[k],f[k+1]));for(const k of t)this.i.push(n+k);this.n+=f.length/2;return {f,t}}
    fecha(velha,tipo,o){return sobe(velha,tipo,new Float32Array(this.v),new Uint32Array(this.i),o)}}
  function* solo(o,L){ // chão geral, gramados, praias
    const s=new Saco(),ag=new Saco(),ba=new Saco(),R=2600,H=20000,kx=mLon(o[1]),z=[0,0,0,1],parques=[],esp=[];
    ba.quad([-H,-H,...z],[H,-H,...z],[H,H,...z],[-H,H,...z]);
    for(const [sl,tipoDe] of [['water',()=>9],['landcover',p=>p.class==='sand'?3:/grass|farmland|wood|wetland/.test(p.class)?2:-1],['park',()=>2]])for(const f of m.querySourceFeatures('v',{sourceLayer:sl})){
      const t=tipoDe(f.properties);if(t<0||(t===9&&f.properties.brunnel==='tunnel'))continue;const g=f.geometry,ps=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
      yield;for(const p of ps){const an=p.map(r=>r.slice(0,-1).map(c=>[(c[0]-o[0])*kx,(c[1]-o[1])*M_LAT]));if(!an[0]||an[0].length<3)continue;
        let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const q of an[0]){if(q[0]<x0)x0=q[0];if(q[0]>x1)x1=q[0];if(q[1]<y0)y0=q[1];if(q[1]>y1)y1=q[1]}if(x0>R||x1<-R||y0>R||y1<-R)continue;
        const r=(t===9?ag:s).poli(an[0],an.slice(1),(x,y)=>[x,y,0,0,0,t]);if(t===2)parques.push([r,f.properties.class==='wood']);
        // margem: tudo menos o corte reto entre blocos do mapa
        if(t===9)for(const q of an){let ac=0;for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);if(l<.5)continue;if((Math.abs(dx)<.05||Math.abs(dy)<.05)&&l>3||Math.min(Math.hypot(...a),Math.hypot(...b))>900){ac+=l;continue}
          esp.push([a,b,-dy/l,dx/l,ac,ac+l]);ac+=l}}}
    }
    L.novo.solo=s.fecha(null,'chao',o);L.novo.agua=ag.fecha(null,'chao',o);L.novo.base=ba.fecha(null,'chao',o);L.parques=parques;L.esp=esp;
  }
  function maisFinas(f){
    let Z=0;for(const x of f)if(x._z>Z)Z=x._z;const tem=new Set();for(const x of f)if(x._z===Z)tem.add(x._x+'/'+x._y);
    return f.filter(x=>{if(x._z===undefined||x._z===Z)return true;const l=linhas(x.geometry)[0];if(!l)return false;const [lng,lat]=l[l.length>>1],s=Math.sin(lat*Math.PI/180),n=2**Z;
      return !tem.has(Math.floor((lng+180)/360*n)+'/'+Math.floor((.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n))});
  }
  // meia largura de cada via no desenho. O mapa guarda cada pista de mão única como uma via própria: com a largura de mão dupla,
  // as pistas paralelas de uma via expressa se montavam umas sobre as outras, cada uma pintando as suas faixas
  const MAO_UNICA={motorway:5.6,trunk:5.2,primary:4.8,secondary:4.2,tertiary:3.8,minor:3.2},ORDEM={motorway:0,trunk:1,primary:2,secondary:3,tertiary:4,minor:5,service:6};
  const umaMao=f=>f.properties.class==='motorway'||f.properties.oneway!=null&&+f.properties.oneway!==0;
  const meiaDe=f=>{const cl=f.properties.class;if(!asfalto[cl])return 0;if(+f.properties.ramp===1)return Math.min(3,asfalto[cl]);return umaMao(f)&&MAO_UNICA[cl]||asfalto[cl]};
  function* vias(o,ruas,L){
    const kx=mLon(o[1]),fx=o[0]*ruas.kx,fy=o[1]*M_LAT,cel=30,chave=(x,y)=>x*1e7+y,R=1000,cal=new Saco(),asf=new Saco(),tin=new Saco(),visto=new Set();
    const vias=maisFinas(m.querySourceFeatures('v',{sourceLayer:'transportation'})).sort((a,b)=>(ORDEM[a.properties.class]??9)-(ORDEM[b.properties.class]??9)||(+a.properties.ramp||0)-(+b.properties.ramp||0));L.lados=[];
    // onde já há pintura: a via paralela que passa por cima dela (pista repetida, alça que se junta) não pinta de novo
    const pintado=new Map(),GR=25;
    const coberto=(x,y,ux,uy,h,dono)=>{const i=Math.floor(x/GR),j=Math.floor(y/GR);for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const s of pintado.get(a*1e5+b)||[]){
      if(s.dono===dono||Math.abs(ux*s.ux+uy*s.uy)<.9)continue;const dx=x-s.x,dy=y-s.y;if(Math.abs(dx*s.ux+dy*s.uy)<=s.meio&&Math.abs(dx*s.uy-dy*s.ux)<(h+s.h)*.8)return true}return false};
    const anota=(x,y,ux,uy,h,meio,dono)=>{const k=Math.floor(x/GR)*1e5+Math.floor(y/GR);(pintado.get(k)||pintado.set(k,[]).get(k)).push({x,y,ux,uy,h,meio,dono})};
    const fita=(s,p,w,t)=>{ // faixa contínua com juntas preenchidas
      for(let i=1;i<p.length;i++){const [ax,ay]=p[i-1],[bx,by]=p[i],l=Math.hypot(bx-ax,by-ay);if(l<.05)continue;const nx=-(by-ay)/l*w,ny=(bx-ax)/l*w,k=(x,y,u)=>[x,y,u,0,w,t];
        s.quad(k(ax+nx,ay+ny,-w),k(ax-nx,ay-ny,w),k(bx-nx,by-ny,w),k(bx+nx,by+ny,-w));
        const pontas=i===1?[[ax,ay,-1]]:[];pontas.push([bx,by,1]);
        for(const [x,y,d] of pontas){const ux=(bx-ax)/l*w*d,uy=(by-ay)/l*w*d;let q=[x+nx,y+ny];for(const a of [Math.PI/4,Math.PI/2,Math.PI*.75,Math.PI]){const e=[x+nx*Math.cos(a)+ux*Math.sin(a),y+ny*Math.cos(a)+uy*Math.sin(a)];s.tri(k(x,y,0),k(q[0],q[1],0),k(e[0],e[1],0));q=e}}}};
    yield;let conta=0;
    for(const f of vias){
      if(!(++conta%6))yield;const cl=f.properties.class,h=meiaDe(f),br=f.properties.brunnel;if(br==='tunnel'||(br==='bridge'&&(cl==='motorway'||cl==='trunk')))continue; // viaduto é erguido à parte
      const pe=!CLASSES[cl]&&/^(path|track|pedestrian)$/.test(cl);if(!h&&!pe)continue;
      for(const l of linhas(f.geometry)){
        const p=l.map(c=>[(c[0]-o[0])*kx,(c[1]-o[1])*M_LAT]);if(!p.some(q=>Math.abs(q[0])<R&&Math.abs(q[1])<R))continue;
        const a=p[0],b=p[p.length-1],id=`${cl}${Math.round(a[0])},${Math.round(a[1])},${Math.round(b[0])},${Math.round(b[1])},${p.length}`;if(visto.has(id))continue;visto.add(id);
        if(pe){fita(cal,p,cl==='pedestrian'?2.5:1.1,cl==='track'?3:4);continue}
        if(cl!=='service'&&cl!=='motorway')fita(cal,p,h+1.7,1);
        fita(asf,p,h,0);
        if(cl==='service'||!p.some(q=>Math.abs(q[0])<650&&Math.abs(q[1])<650))continue;
        // pintura: some nos cruzamentos
        const faixas=Math.max(1,Math.round(2*h/3.4)),t=umaMao(f)?13+Math.min(6,faixas):cl==='minor'||cl==='tertiary'?12:11;
        let s0=0;
        for(let i=1;i<p.length;i++){
          const [ax,ay]=p[i-1],[bx,by]=p[i],dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);if(len<.5)continue;const vaos=[],ux=dx/len,uy=dy/len,ja=new Set();
          for(let q=0;q<=len+cel/2;q+=cel/2){const X=fx+ax+ux*Math.min(q,len),Y=fy+ay+uy*Math.min(q,len);
            for(const r of ruas.g.get(chave(Math.floor(X/cel),Math.floor(Y/cel)))||[]){
              if(ja.has(r)||r[5]<=2)continue;ja.add(r);const cx=r[0]-fx-ax,cy=r[1]-fy-ay,ex=r[2]-r[0],ey=r[3]-r[1],el=Math.hypot(ex,ey);if(!el)continue;
              const cr=(ux*ey-uy*ex)/el;if(Math.abs(cr)<.34)continue;const den=ux*ey-uy*ex,d=(cx*ey-cy*ex)/den,e=(cx*uy-cy*ux)/den;if(e*el<-3||(e-1)*el>3)continue;
              const g=(Math.min(r[5],5.6)+1.2)/Math.abs(cr);if(d>-g&&d<len+g)vaos.push([d-g,d+g])}}
          vaos.sort((a,b)=>a[0]-b[0]);let x=0;const livre=[];for(const [a,b] of vaos){if(a>x)livre.push([x,Math.min(a,len)]);x=Math.max(x,b)}if(x<len)livre.push([x,len]);
          const nx=-uy*h,ny=ux*h,k=(d,l)=>[ax+ux*d+nx*l,ay+uy*d+ny*l,-l*h,s0+d,h,t];
          for(const [a,b] of livre){if(b-a<.8)continue;L.lados.push([ax+ux*a,ay+uy*a,ux,uy,b-a,h,cl]);
            const n=Math.ceil((b-a)/9),passo=(b-a)/n;for(let j=0;j<n;j++){const de=a+passo*j,ate=de+passo,mx=ax+ux*(de+ate)/2,my=ay+uy*(de+ate)/2;
              if(coberto(mx,my,ux,uy,h,conta))continue;tin.quad(k(de,1),k(de,-1),k(ate,-1),k(ate,1));anota(mx,my,ux,uy,h,passo/2+.5,conta)}}
          s0+=len;
        }
      }
    }
    // faixas de pedestres registradas no OpenStreetMap, atravessadas na rua mais próxima
    for(const q of sinais){if(q.k!=='f')continue;const r=naVia(q,ruas,o);if(!r)continue;const w=r.h-.3,k=(d,l)=>[r.x+r.ux*d-r.uy*l,r.y+r.uy*d+r.ux*l,l,d,1.7,30];tin.quad(k(-1.8,w),k(-1.8,-w),k(1.8,-w),k(1.8,w))}
    for(const [a,b,nx,ny,c,d] of L.esp){const W=3.2,k=(p,l,v)=>[p[0]+nx*l*W,p[1]+ny*l*W,l*.5+.5,v,0,33];tin.quad(k(a,-1,c),k(a,1,c),k(b,1,d),k(b,-1,d))}
    L.tinta=tin;L.cal=cal;L.asf=asf;
  }
  function naVia(q,ruas,o){ // rua mais próxima de um ponto do OpenStreetMap: posição no eixo, direção e meia largura
    const X=q.lon*ruas.kx,Y=q.lat*M_LAT;let m2=12,r=null;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const s of ruas.g.get((Math.floor(X/30)+i)*1e7+Math.floor(Y/30)+j)||[]){
      if(s[5]<=2)continue;const dx=s[2]-s[0],dy=s[3]-s[1],l2=dx*dx+dy*dy;if(!l2)continue;const t=Math.max(0,Math.min(1,((X-s[0])*dx+(Y-s[1])*dy)/l2)),x=s[0]+dx*t,y=s[1]+dy*t,d=Math.hypot(X-x,Y-y);
      if(d<m2){m2=d;const l=Math.sqrt(l2);r={x:x-o[0]*ruas.kx,y:y-o[1]*M_LAT,ux:dx/l,uy:dy/l,h:s[5]}}}
    return r;
  }
  function* mobilia(o,ruas,L){
    const s=new Saco(),sombra=L.tinta,C=.25,naRua=(x,y,f)=>{const X=x+o[0]*ruas.kx,Y=y+o[1]*M_LAT;for(const r of ruas.g.get(Math.floor(X/30)*1e7+Math.floor(Y/30))||[]){const dx=r[2]-r[0],dy=r[3]-r[1],l2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((X-r[0])*dx+(Y-r[1])*dy)/l2));if(Math.hypot(X-r[0]-dx*t,Y-r[1]-dy*t)<r[5]+f)return true}return false};
    const ocup=new Set(),cabe=(x,y,e)=>{const k=Math.round(x/e)+','+Math.round(y/e)+','+e;if(ocup.has(k))return false;ocup.add(k);return true};
    const poe=(x,y,[i,w,h],esc,real,raio)=>{const u=(i%4)*C,v=Math.floor(i/4)*C,e=.004,z=real?1:0;w*=esc/2;h*=esc;
      s.quad([x,y,z,-w,0,u+e,v+C-e],[x,y,z,w,0,u+C-e,v+C-e],[x,y,z,w,h,u+C-e,v+e],[x,y,z,-w,h,u+e,v+e]);
      if(raio){const k=(a,b)=>[x+a*raio+raio*.35,y+b*raio-raio*.35,a,b,0,31];sombra.quad(k(-1,-1),k(1,-1),k(1,1),k(-1,1))}};
    // só onde o OpenStreetMap registra
    for(const q of sinais){if(q.k==='f')continue;const r=naVia(q,ruas,o),d=r?r.h+.7:0,x=r?r.x+r.uy*d:(q.lon-o[0])*mLon(o[1]),y=r?r.y-r.ux*d:(q.lat-o[1])*M_LAT;
      if(Math.hypot(x,y)>700||!cabe(x,y,4))continue;const d2=q.k==='s'?MOB.semaforo:q.k==='p'?MOB.pare:VEL[q.v]!=null?[VEL[q.v],2.9,2.9]:null;if(d2)poe(x,y,d2,1,true,.5)}
    // decoração: árvores, palmeiras e postes nas calçadas
    let n=0;const praia=mar?.7:.22;
    for(const p of postes(o)){if(!cabe(p.x,p.y,9))continue;poe(p.x,p.y,MOB.poste,1,false,0);const k=(a,b)=>[p.x+a*17,p.y+b*17,a,b,0,32];sombra.quad(k(-1,-1),k(1,-1),k(1,1),k(-1,1))}yield;
    let conta=0;
    for(const [ax,ay,ux,uy,len,h,cl] of L.lados){if(!(++conta%20))yield;if(cl==='motorway')continue;
      for(let d=6;d<len-5;d+=13){for(const l of [1,-1]){const x=ax+ux*d-uy*l*(h+.95),y=ay+uy*d+ux*l*(h+.95);if(n>1500||Math.hypot(x,y)>480)continue;const r=sorte(Math.round(x+o[0]*1e5),Math.round(y+o[1]*1e5));
        if(r>.50||!cabe(x,y,9)||naRua(x,y,.5))continue;n++;
        if(sorte(r*91,7)<praia)poe(x,y,MOB.palmeira,.85+r*.5,false,1.7);else poe(x,y,MOB.arvore,.72+r*.55,false,2.3)}}}
    for(const [{f,t},mata] of L.parques){yield;for(let i=0;i<t.length&&n<2200;i+=3){
      const a=[f[t[i]*2],f[t[i]*2+1]],b=[f[t[i+1]*2],f[t[i+1]*2+1]],c=[f[t[i+2]*2],f[t[i+2]*2+1]],area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2,q=Math.min(400,area/(mata?90:420)),nq=Math.floor(q)+(sorte(a[0],b[1])<q%1?1:0);
      for(let k=0;k<nq;k++){let u=sorte(a[0]+k*3.1,c[1]),v=sorte(b[0]-k*1.7,a[1]);if(u+v>1){u=1-u;v=1-v}const x=a[0]+(b[0]-a[0])*u+(c[0]-a[0])*v,y=a[1]+(b[1]-a[1])*u+(c[1]-a[1])*v;if(Math.hypot(x,y)>480||!cabe(x,y,5)||naRua(x,y,1.5))continue;n++;poe(x,y,sorte(x,y)<praia*.5?MOB.palmeira:MOB.arvore,.8+u*.5,false,2.4)}}}
    L.novo.mob=s.fecha(null,'mob',o);L.n=n;
  }
  function bloco(k,feitos){ // prédios de um bloco: paredes com fachada e telhado
    if(!feitos||!feitos.length){solta(blocos.get(k));blocos.delete(k);return}
    if(!prog){blocos.set(k,null);return}
    const c0=feitos[0].geometry.coordinates[0][0],o=[c0[0],c0[1]],kx=mLon(o[1]),nv=feitos.reduce((a,f)=>a+f.geometry.coordinates[0].length-1,0),v=new Float32Array(nv*5*9),ix=[];let p=0,n=0;
    const vert=(x,y,z,u,w,t,r,nx,ny)=>{v[p++]=x;v[p++]=y;v[p++]=z;v[p++]=u;v[p++]=w;v[p++]=t;v[p++]=r;v[p++]=nx;v[p++]=ny;n++};
    for(const f of feitos){
      const an=f.geometry.coordinates[0],q=[];for(let i=0;i<an.length-1;i++)q.push([(an[i][0]-o[0])*kx,(an[i][1]-o[1])*M_LAT]);if(q.length<3)continue;
      const h=f.properties.h,z=h*ALTO,r=sorte(Math.round(an[0][0]*1e5),Math.round(an[0][1]*1e5));let area=0;for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length];area+=a[0]*b[1]-b[0]*a[1]}
      const tipo=h<9?'casa':h<16?(r<.7?'conc':'apto'):h<36?(r<.5?'apto':r<.85?'conc':'vidro'):r<.45?'vidro':'apto',[t,larg,and,col]=FACH[tipo],sg=area>0?1:-1;
      // casas: a parede mostra uma fileira inteira (com o beiral); prédios: número inteiro de andares
      const v0=tipo==='casa'?(r<.5?.5:0):0,v1=tipo==='casa'?v0+(h<6?.5:1):Math.max(1,Math.round(z/ANDAR))/and;let u0=Math.floor(r*5)/col;
      for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);if(l<.05)continue;
        const u1=u0+Math.max(1,Math.round(l/larg*col))/col,nx=dy/l*sg,ny=-dx/l*sg,b0=n;
        // na foto a base fica embaixo (v cresce para baixo)
        vert(a[0],a[1],0,u0,-v0,t,r,nx,ny);vert(b[0],b[1],0,u1,-v0,t,r,nx,ny);vert(b[0],b[1],z,u1,-v1,t,r,nx,ny);vert(a[0],a[1],z,u0,-v1,t,r,nx,ny);ix.push(b0,b0+1,b0+2,b0,b0+2,b0+3);u0=u1%4}
      const b0=n,te=tipo==='casa'?(r<.8?4:1):1,es=te===4?.28:.3;for(const [x,y] of q)vert(x,y,z,x*es,y*es,te,r,0,0);for(const k of cortar(q.flat()))ix.push(b0+k);
    }
    const x=sobe(blocos.get(k),'pred',v.subarray(0,p),new Uint32Array(ix),o);blocos.set(k,x);if(on)m.triggerRepaint();
  }
  let fila=null;
  return {
    camadas:[camada('hd-cidade',cidade,true)],
    get pronto(){return pronto},get ligado(){return on},get nivel(){return nivel},get vivo(){return !!prog},
    set nivel(n){n=Math.max(0,Math.min(2,n));if(n!==nivel){nivel=n;m.triggerRepaint()}},
    liga(v){on=!!v&&!!prog;m.triggerRepaint();return on},aoFicarPronto(f){pedido=f;if(pronto)f()},
    noite(n){noite=n},sinais(l){sinais=l||[]},mar(v){mar=v},
    moedas(l){moedas=l},estoura(c){festa.push({...c,h:c.h||0,t:performance.now()/1000})},get vivas(){ // de quanto em quanto tempo redesenhar com o carro parado (ms): moeda, cura ou festa por perto, 50; só água, 100; nada, 0
      if(!on)return 0;if(festa.length)return 50;const c=m.getCenter(),k=mLon(c.lat),perto=q=>Math.hypot((q[0]-c.lng)*k,(q[1]-c.lat)*M_LAT)<180;
      return moedas.some(q=>perto([q.lng,q.lat]))||malha.cura&&malha.cura.emb.some(perto)?50:malha.agua?100:0},
    rota(linhas){ // o traçado escolhido: faixa violeta com setas correndo no sentido do destino
      if(!prog)return;if(!linhas.length){solta(malha.rota);malha.rota=null;return}
      const o=linhas[0][0].slice(0,2),kx=mLon(o[1]),s=new Saco(),W=2.4;
      for(const l of linhas){const p=l.map(c=>[(c[0]-o[0])*kx,(c[1]-o[1])*M_LAT]),n=p.length,ac=[0];for(let i=1;i<n;i++)ac.push(ac[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const tot=ac[n-1];
        const lado=p.map((_,i)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(n-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [-(b[1]-a[1])/d*W,(b[0]-a[0])/d*W]});
        for(let i=1;i<n;i++){const v=(j,u)=>[p[j][0],p[j][1],u,ac[j],tot,lado[j][0],lado[j][1]];s.quad(v(i-1,-1),v(i-1,1),v(i,1),v(i,-1))}}
      malha.rota=s.fecha(malha.rota,'cura',o);
    },
    cura(linhas){ // linhas: [[lng,lat],...] já assentadas na rua
      if(!prog)return;if(!linhas.length){solta(malha.cura);malha.cura=null;return}
      const o=linhas[0][0].slice(0,2),kx=mLon(o[1]),s=new Saco(),W=2.7,emb=[];
      for(const l of linhas){const p=l.map(c=>[(c[0]-o[0])*kx,(c[1]-o[1])*M_LAT]),n=p.length,ac=[0];for(let i=1;i<n;i++)ac.push(ac[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const tot=ac[n-1];let prox=18;
        const lado=p.map((_,i)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(n-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [-(b[1]-a[1])/d*W,(b[0]-a[0])/d*W]});
        for(let i=1;i<n;i++){const v=(j,u)=>[p[j][0],p[j][1],u,ac[j],tot,lado[j][0],lado[j][1]];s.quad(v(i-1,-1),v(i-1,1),v(i,1),v(i,-1));if(ac[i]>=prox&&tot-ac[i]>6){emb.push([l[i][0],l[i][1],emb.length]);prox=ac[i]+42}}}
      malha.cura=s.fecha(malha.cura,'cura',o);if(malha.cura)malha.cura.emb=emb;
    },bloco,temBloco:k=>!!blocos.get(k),
    zera(){solta(disco);disco=null;for(const k in malha){solta(malha[k]);malha[k]=null}for(const x of blocos.values())solta(x);blocos.clear();if(gl&&!gl.isContextLost()){for(const k in prog||{})gl.deleteProgram(prog[k].p);gl.deleteTexture(texT);gl.deleteTexture(texM);gl.deleteTexture(texC)}prog=texT=texM=texC=null;pronto=false;feito=null;clearTimeout(fila);fila=null},
    // refaz o chão em etapas, uma por quadro ocioso, para não prender o movimento
    refaz(ruas,centro){
      if(!prog||!ruas||!ruas.n)return;if(fila){this.prox=[ruas,centro];return}const o=[centro[0],centro[1]],L={};
      const obra=(function*(){L.novo={};yield* solo(o,L);yield;yield* vias(o,ruas,L);yield;yield* mobilia(o,ruas,L);yield;L.novo.cal=L.cal.fecha(null,'chao',o);L.novo.asf=L.asf.fecha(null,'chao',o);yield;L.novo.tinta=L.tinta.fecha(null,'chao',o);for(const k in L.novo){solta(malha[k]);malha[k]=L.novo[k]}m.triggerRepaint()})();
      let pior=0,total=0;const roda=()=>{if(morto||!prog){fila=null;return}const a=performance.now();let fim;do fim=obra.next().done;while(!fim&&performance.now()-a<4);const t=performance.now()-a;pior=Math.max(pior,t);total+=t;
        if(fim){fila=null;this.tempos=[+pior.toFixed(1),+total.toFixed(1)];this.arvores=L.n;const p=this.prox;if(p){this.prox=null;this.refaz(...p)}}else fila=setTimeout(roda,12)};fila=setTimeout(roda,0);
    },
    para(){morto=true;clearTimeout(fila);if(gl&&!gl.isContextLost()){vazio();for(const k in prog||{})gl.deleteProgram(prog[k].p);gl.deleteTexture(texT);gl.deleteTexture(texM);gl.deleteTexture(texC)}},
  };
}
window.GFCidade={cria};
})();
