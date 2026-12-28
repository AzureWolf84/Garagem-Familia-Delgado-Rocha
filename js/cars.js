// Carrinhos vistos de cima: usados pelo app (js/app.js) e pela página de quem assiste (js/ver.js).
(()=>{'use strict';
const CAR_COLORS=[['Vermelho','#ff3b30'],['Azul','#1f7bff'],['Amarelo','#ffd21f'],['Verde','#19c37d'],['Laranja','#ff8a1f'],['Roxo','#9a5cff'],['Branco','#f4f7fb'],['Preto','#2b323c']];
// Imagens em cars/ (geradas pelo dono do app e recoloridas nas 8 cores), vistas de cima, 240×432 (proporção 40×72).
// r = corredores (motorista e fantasmas); t = veículos de passeio (trânsito). As animações são desenhadas por cima.
// 4.17.0: do 10 em diante são os exóticos: pintura única (a cor escolhida não muda nada), cada um com a sua cor de destaque.
const EXO=10,CARS=['Esportivo','Hatch','Sedã','Picape','Clássico','Monoposto','Rali','Muscle','Protótipo','Kart'].map(n=>[n])
  .concat([['HUD Cyber','#1f9bff'],['Cavalo de Fogo','#ff7a1a'],['Lobo do Gelo','#5fd0ff'],['Rei da Estrada','#ffc93a'],['Galáxia Speed','#b04dff'],['Turbo Power','#ff3030'],['Dragão Azul','#22d3ee'],['Blindado Elite','#3d8bff'],['Sunset Racing','#ff3dbb'],['Energia Suprema','#5cff2a']])
  // 4.42.0: do 20 em diante, os secretos (só aparecem depois da chave)
  .concat([['Falcão Azul','#3a6bff'],['Raposa Dourada','#ffd21f'],['Constelação 5048','#35d6e8'],['Cobra RMX','#6a7bff'],['Lupus Celestis','#ffb52e']]);
const SEC=20;
// escapamentos de cada carro, olhando a traseira: posição de -1 (roda esquerda) a 1 (direita) e altura (fração da altura do carro)
const P6=[-.7,-.56,-.08,.08,.56,.7],ESC=[[[-.08,.08],.1],[[-.62,.62],.13],[[-.47,.47],.09],[[.55],.14],[[.3],.3],[[0],.16],[[.5],.14],[[-.5,.5],.08],[[-.06,.06],.09],[[.35],.2],
  [[0],.14],[P6,.14],[P6,.14],[[-.08,.08],.12],[[-.05,.05],.11],[[-.42,0,.42],.24],[[0],.2],[[-.55,.55],.12],[[0],.14],[[0],.2],
  [[-.66,0,.66],.22],[[-.14,.14],.18],[[-.3,.3],.2],[[-.4,.4],.22],[[-.55,.55],.3]];
const escapes=m=>ESC[m]||ESC[0],fogoLarg=n=>n<2?14:n<3?11:n<4?10:7;
const color=c=>c.m>=EXO&&CARS[c.m]?CARS[c.m][1]:CAR_COLORS[c.c][1];
// altura de cada desenho dentro da moldura, para alinhar faróis, lanternas e fogo
const LEN={r:[72,72,71.6,72,72,72,72,72,72,60.2,72,72,72,72,72,72,72,72,72,72,72,72,72,72,72],t:[55.7,62.2,64.3,65.3,65.3,69.6,68.3,61.4,62.8,66.5]};
let uid=0;
const ok=(x,n)=>Number.isInteger(x)&&x>=0&&x<n?x:0;
function art(m,c,kind='r'){
  m=ok(m,LEN[kind].length);c=kind==='r'&&m>=EXO?0:ok(c,CAR_COLORS.length);
  const h=LEN[kind][m],top=36-h/2,end=36+h/2,src=`cars/${kind}${m}-${c}.webp`,img=`<image href="${src}" x="0" y="0" width="40" height="72"/>`;
  const smoke=`<g class="gc-smoke"><circle cx="13" cy="${end+8}" r="2.6"/><circle cx="27" cy="${end+8}" r="2.6"/></g>`;
  const lights=`<rect class="gc-tail" x="9" y="${end-3.6}" width="6" height="2.4" rx="1"/><rect class="gc-tail" x="25" y="${end-3.6}" width="6" height="2.4" rx="1"/><circle class="gc-blink l" cx="7" cy="${top+6}" r="2.6"/><circle class="gc-blink l" cx="7" cy="${end-4}" r="2.6"/><circle class="gc-blink r" cx="33" cy="${top+6}" r="2.6"/><circle class="gc-blink r" cx="33" cy="${end-4}" r="2.6"/>`;
  const beam=`<g class="gc-beam"><path d="M11 ${top+6}L-12 ${top-44}Q4 ${top-50} 19 ${top-44}zM29 ${top+6}L21 ${top-44}Q36 ${top-50} 52 ${top-44}z"/></g>`;
  if(kind==='t')return `${beam}<ellipse class="gc-shadow" cx="21.5" cy="38" rx="15" ry="${h/2}"/>${smoke}${img}${lights}`;
  const id=`gcm${++uid}`,pos=escapes(m)[0],lg=fogoLarg(pos.length),fogo=pos.map(p=>`<image class="gc-fire" href="fx/fogo.png" x="${+(20+p*17-lg/2).toFixed(1)}" y="${end-5}" width="${lg}" height="${lg*2}"/>`).join('');
  return `<ellipse class="gc-neon" cx="20" cy="36" rx="22" ry="${h/2+4}"/>${beam}${smoke}${fogo}<ellipse class="gc-shadow" cx="21.5" cy="38" rx="15" ry="${h/2-2}"/>${img}<mask id="${id}" style="mask-type:alpha">${img}</mask><g mask="url(#${id})"><g class="gc-sweep"><path d="M-6 0h9L-7 14h-9z"/><path d="M6 0h3L-1 14h-3z"/></g></g>${lights}`;
}
// 4.29.0: boost. A partir de 80 km/h o carrinho solta um jato de plasma, como alerta de velocidade alta (vale em qualquer via).
// Desliga abaixo de 76, para não piscar. Os clássicos usam branco e ciano; cada exótico, a própria cor. Textura própria (fx/boost.png e raio.png)
const BOOST=80,BST='<span class="bst" aria-hidden="true"><i class="g"></i><i class="n"></i><i class="r"></i><i class="o"></i></span>';
const boostCor=m=>m>=EXO&&CARS[m]?CARS[m][1]:'#4de8ff';
function boost(gh,kmh,cor){kmh=NaN; // Safe: sem efeito que premie velocidade
  const on=Number.isFinite(kmh)&&kmh>=(gh.classList.contains('boost')?BOOST-4:BOOST);gh.classList.toggle('boost',on);if(!on)return false;
  const car=gh.querySelector('.gh-car');if(car&&!car.querySelector('.bst'))car.insertAdjacentHTML('beforeend',BST);
  gh.style.setProperty('--bc',cor);const caixa=gh.closest('.m3');if(caixa)caixa.style.setProperty('--bc',cor);
  return true;
}
// repinta um atlas vermelho na cor escolhida (vistas 3D e garagem): só a pintura vermelha muda, o branco do brilho fica
const TINTA=[null,[101,165,255],[255,225,101],[96,215,165],[254,175,100],[188,143,255],[249,251,254],[62,68,78]];
function repintar(g,w,h,cor){
  const t=TINTA[cor];if(!t)return;const d=g.getImageData(0,0,w,h),p=d.data;
  for(let i=0;i<p.length;i+=4){const r=p[i],v=p[i+1],b=p[i+2],m=Math.min(v,b),q=r-m;if(!p[i+3]||q<18||q<r*.18||v-b>q*.3||b-v>q*.3)continue;for(let j=0;j<3;j++)p[i+j]=Math.min(255,m*.8+q*t[j]/240)}
  g.putImageData(d,0,0);
}
window.GFCars={COLORS:CAR_COLORS,CARS,EXO,SEC,escapes,color,art,boost,boostCor,BST,repintar};
})();
