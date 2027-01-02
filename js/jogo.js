// Jogo: missões do dia, medalhas, enfeites comprados com moedas, álbum de bairros, condução suave e torcida de quem assiste.
// Carregado antes de app.js, que chama ligar() com o que o módulo usa (app.js é um bloco fechado).
window.GFJogo={ligar(A){'use strict';
const {$,esc,persist,notify,refreshAll,today,isoDate,shop,shopCredit,barrado,isClean,haversine,PAGE_RENDER}=A;
const ta=A.ta;
// estado do jogo em data.jogo (vai no backup junto com o resto)
function jogo(){
  const d=A.data;let j=d.jogo;if(!j||typeof j!=='object')j=d.jogo={};
  const obj=k=>{if(!j[k]||typeof j[k]!=='object')j[k]={};return j[k]};
  obj('medalhas');obj('lugares');obj('usa');obj('missoes');obj('corridas');
  if(!Array.isArray(j.itens))j.itens=[];
  return j;
}
const num=n=>Number(n).toLocaleString('pt-BR');
const corridas=()=>Array.isArray(A.data.timedRuns)?A.data.timedRuns:[];
const validas=()=>corridas().filter(r=>Number(r.gpsKm)>=1); // menos de 1 km não conta para nada
const diaDe=r=>isoDate(new Date(r.endAt));

// ---------- condução suave (acelerômetro) ----------
// Aceleração que sobra depois de tirar a gravidade: f é o movimento filtrado (≈1,5 Hz, sem a vibração), g é a média lenta (≈5 s).
const BRUSCO=3,MINIMO_MS=400,PAUSA_MS=2000;
let S=null;
function movimento(e){
  const a=e.accelerationIncludingGravity;if(!S||!a||a.x===null)return;
  const t=performance.now(),v=[a.x,a.y,a.z];
  if(!S.f){S.f=v.slice();S.g=v.slice();S.t=t;return}
  const dt=Math.min(.2,(t-S.t)/1000);S.t=t;S.seg+=dt;
  const kf=dt/(.1+dt),kg=dt/(5+dt);let q=0;
  for(let i=0;i<3;i++){S.f[i]+=(v[i]-S.f[i])*kf;S.g[i]+=(v[i]-S.g[i])*kg;q+=(S.f[i]-S.g[i])**2}
  if(Math.sqrt(q)>BRUSCO){
    if(!S.ini)S.ini=t;
    if(t-S.ini>=MINIMO_MS&&t-S.ultimo>PAUSA_MS){S.eventos++;S.ultimo=t}
  }else S.ini=0;
}
function largada(){
  removeEventListener('devicemotion',movimento);
  S={eventos:0,seg:0,ini:0,ultimo:-1e9,f:null};addEventListener('devicemotion',movimento);
  torc={bonus:0,n:torc.n,ult:0,vezes:0};
}
// devolve {eventos, bonus, medido}: bônus só com o sensor cobrindo 60% do tempo e no máximo 1 freada/curva brusca a cada 5 km
function chegada(km,durMs){
  removeEventListener('devicemotion',movimento);
  const s=S;S=null;if(!s)return null;
  const medido=durMs>0&&s.seg*1000>=durMs*.6;
  return {eventos:s.eventos,medido,bonus:medido&&km>=1&&s.eventos<=Math.floor(km/5)?Math.min(50,Math.round(km*5)):0};
}

// ---------- missões do dia ----------
const MISSOES={
  limpo:['Conclua um trajeto sem passar do limite (limite conhecido em 80% dele)',30,l=>l.some(r=>isClean(r))],

  suave:['Conclua um trajeto com condução suave',30,l=>l.some(r=>jogo().corridas[r.id]?.suave)],
  cinco:['Some 5 km cronometrados hoje',20,l=>l.reduce((t,r)=>t+Number(r.gpsKm),0)>=5],
  dois:['Conclua 2 trajetos hoje',20,l=>l.length>=2],
  bairro:['Passe por um bairro novo',40,l=>l.some(r=>jogo().corridas[r.id]?.novos>0)]
};
function doDia(dia){ // três por dia, sempre as mesmas para a mesma data
  const k=Object.keys(MISSOES);let h=0;for(const c of dia)h=(h*31+c.charCodeAt(0))>>>0;
  const out=[];while(out.length<3){out.push(k.splice(h%k.length,1)[0]);h=(h*1103515245+12345)>>>0}
  return out;
}
function cumpreMissoes(dia,feitas){
  const j=jogo(),l=validas().filter(r=>diaDe(r)===dia),mesmo=j.missoes.dia===dia,pagas=mesmo?j.missoes.pagas:[],quando=mesmo&&j.missoes.quando&&typeof j.missoes.quando==='object'?j.missoes.quando:{},novas=[];
  for(const id of doDia(dia))if(!pagas.includes(id)&&MISSOES[id][2](l)){pagas.push(id);quando[id]=new Date().toISOString();shopCredit(MISSOES[id][1]);novas.push(`Missão cumprida: ${MISSOES[id][0]} (+${MISSOES[id][1]} moedas)`);feitas?.push({t:MISSOES[id][0],v:MISSOES[id][1]})}
  j.missoes={dia,pagas,quando};
  return novas;
}

// ---------- medalhas ----------
const seguidas=()=>{let melhor=0,n=0;for(const r of [...validas()].sort((a,b)=>String(a.startAt).localeCompare(String(b.startAt)))){n=isClean(r)?n+1:0;melhor=Math.max(melhor,n)}return melhor};
const MEDALHAS=[
  ['rodagem','Quilômetros rodados',[10,100,1000],()=>validas().reduce((t,r)=>t+Number(r.gpsKm),0),'km'],
  ['trajetos','Trajetos concluídos',[1,25,100],()=>validas().length,''],
  ['limpo','Trajetos limpos seguidos',[3,10,30],seguidas,''],
  ['suave','Trajetos com condução suave',[1,10,50],()=>Object.values(jogo().corridas).filter(c=>c.suave).length,''],
  ['bairros','Bairros no álbum',[5,30,100],()=>Object.values(jogo().lugares).filter(l=>l.t==='b').length,''],
  ['cidades','Cidades no álbum',[2,10,30],()=>Object.values(jogo().lugares).filter(l=>l.t==='c').length,''],
  ['garagem','Carros comprados',[1,5,15],()=>shop().carros.length,'']
];
const NIVEL=['','Bronze','Prata','Ouro'],CORES=['#8a93a3','#c57b3d','#b8c4d4','#f2b52e'];
const nivel=m=>{const v=m[3]();return m[2].filter(x=>v>=x).length};
const medalha=n=>`<svg class="gj-med" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M12 2h6l4 12h-6zM28 2h-6l-4 12h6z" fill="#2f6fd6"/><circle cx="20" cy="26" r="12" fill="${CORES[n]}" stroke="#0004" stroke-width="2"/><path d="M20 19l2 5h5l-4 3 1.6 5-4.6-3-4.6 3 1.6-5-4-3h5z" fill="${n?'#fff':'#0003'}"/></svg>`;
function novasMedalhas(ganhas){
  const j=jogo(),novas=[];if(!j.medalhasEm||typeof j.medalhasEm!=='object')j.medalhasEm={};
  for(const m of MEDALHAS){const n=nivel(m);if(n>(j.medalhas[m[0]]||0)){j.medalhas[m[0]]=n;j.medalhasEm[m[0]]=new Date().toISOString();novas.push(`Medalha de ${NIVEL[n].toLowerCase()}: ${m[1]}`);ganhas?.push({t:m[1],n})}}
  return novas;
}

// ---------- 4.64.0: conquista na tela, com música de vitória ----------
// fanfarra tocada no próprio aparelho (sem arquivo); a da medalha é mais longa
function fanfarra(medalha){
  if(!ta.sound||A.emLigacao?.())return;
  try{
    const c=new(window.AudioContext||window.webkitAudioContext)(),t0=c.currentTime+.05,mestre=c.createGain();mestre.gain.value=.22;mestre.connect(c.destination);
    const toca=(f,t,d,tipo='square',v=1)=>{const o=c.createOscillator(),g=c.createGain();o.type=tipo;o.frequency.value=f;g.gain.setValueAtTime(0,t0+t);g.gain.linearRampToValueAtTime(v,t0+t+.02);g.gain.setValueAtTime(v,t0+t+d*.7);g.gain.exponentialRampToValueAtTime(.001,t0+t+d);o.connect(g);g.connect(mestre);o.start(t0+t);o.stop(t0+t+d+.05)};
    const C5=523.3,E5=659.3,G5=784,C6=1046.5,D6=1174.7,E6=1318.5,G4=392,B4=493.9;
    const seq=medalha?[[G4,0,.14],[C5,.15,.14],[E5,.3,.14],[G5,.45,.3],[E5,.78,.14],[G5,.93,.5],[C6,1.5,.16],[C6,1.68,.16],[C6,1.86,.16],[D6,2.04,.3],[E6,2.38,1.1]]:[[C5,0,.12],[E5,.13,.12],[G5,.26,.12],[C6,.42,.32],[G5,.78,.14],[C6,.95,.9]];
    seq.forEach(([f,t,d])=>{toca(f,t,d);toca(f/2,t,d,'triangle',.6)});
    const fim=seq[seq.length-1];[C5,E5,G5].forEach(f=>toca(medalha?f*2:f,fim[1],fim[2],'triangle',.35)); // acorde final
    setTimeout(()=>c.close().catch(()=>{}),(fim[1]+fim[2]+.5)*1000);
  }catch(e){}
}
function celebra(missoes,medalhas){
  if(!missoes.length&&!medalhas.length)return;
  if(document.querySelector('.movendo'))return; // Safe: com o carro andando, nada de tela nem música (as linhas já ficam no resultado)
  document.querySelector('.gj-vitoria')?.remove();A.temaPara?.();
  const d=document.createElement('div');d.className='gj-vitoria';d.setAttribute('role','status');
  const bloco=(titulo,lista,item)=>lista.length?`<section><h3>${titulo}</h3><ul>${lista.map(item).join('')}</ul></section>`:'';
  d.innerHTML=`<div class="gj-vit-caixa"><div class="gj-vit-brilho" aria-hidden="true"></div><div class="gj-vit-trofeu" aria-hidden="true">${medalhas.length?'🏅':'🏆'}</div>
    ${bloco(missoes.length>1?'Missões cumpridas!':'Missão cumprida!',missoes,m=>`<li><span class="gj-vit-ok">✔</span><span>${esc(m.t)}</span><b>+${m.v} 🪙</b></li>`)}
    ${bloco(medalhas.length>1?'Novas medalhas!':'Nova medalha!',medalhas,m=>`<li>${medalha(m.n)}<span>${esc(m.t)}</span><b style="color:${CORES[m.n]}">${NIVEL[m.n]}</b></li>`)}
    <button type="button" class="btn primary">Continuar</button></div>`;
  document.body.appendChild(d);
  const fecha=()=>{clearTimeout(t);d.classList.add('sai');setTimeout(()=>d.remove(),350)},t=setTimeout(fecha,9000);
  d.addEventListener('click',fecha);
  fanfarra(medalhas.length>0);if(navigator.vibrate)navigator.vibrate([90,60,90,60,220]);
}

// ---------- álbum de bairros e cidades (só São Paulo) ----------
let lugares=null;
async function carregaLugares(){
  if(lugares)return lugares;
  const url='lugares/sp.json',c=await caches.open('garagem-vias-lugares');
  let r=await c.match(url);
  if(!r){r=await fetch(url);if(!r.ok)throw Error('lugares');await c.put(url,r.clone())}
  return lugares=await r.json();
}
function dentro(lat,lon,anel){let d=false;for(let i=0,j=anel.length-1;i<anel.length;j=i++){const [a,b]=anel[i],[x,y]=anel[j];if(a>lat!==x>lat&&lon<(y-b)*(lat-a)/(x-a)+b)d=!d}return d}
function ondeFica(L,lat,lon){
  const cidade=L.cidades.find(c=>c[1].some(a=>dentro(lat,lon,a)));
  let bairro=null,melhor=1200;const k=111320*Math.cos(lat*Math.PI/180);
  for(const b of L.bairros){if(Math.abs(b[0]-lat)>.012||Math.abs(b[1]-lon)>.013)continue;const d=Math.hypot((b[0]-lat)*111320,(b[1]-lon)*k);if(d<melhor){melhor=d;bairro=b[2]}}
  return {cidade:cidade&&cidade[0],bairro};
}
function anota(L,pontos,quando){
  const j=jogo(),novos=[];let ult=null;const vistos=new Set();
  const poe=(chave,t,n,c)=>{if(vistos.has(chave))return;vistos.add(chave);const l=j.lugares[chave];if(l)l.v++;else{j.lugares[chave]={t,n,c,d:quando,v:1};novos.push({t,n})}};
  for(const p of pontos){
    if(ult&&haversine({lat:ult[0],lon:ult[1]},{lat:p[0],lon:p[1]})<300)continue;ult=p;
    const o=ondeFica(L,p[0],p[1]);if(!o.cidade)continue;
    poe('c|'+o.cidade,'c',o.cidade,'');if(o.bairro)poe(`b|${o.cidade}|${o.bairro}`,'b',o.bairro,o.cidade);
  }
  return novos;
}

// ---------- fim de um trajeto salvo ----------
async function salvou(run,track,suave,bonusTorcida){
  const j=jogo(),linhas=[],reg=j.corridas[run.id]={};
  if(Number(run.gpsKm)>=1&&suave){
    if(suave.bonus){reg.suave=1;shopCredit(suave.bonus);linhas.push(`Condução suave (+${suave.bonus} moedas)`)}
    else if(!suave.medido)linhas.push('Condução suave não medida: o sensor de movimento não respondeu.');
    else linhas.push(`${suave.eventos} freada(s), arrancada(s) ou curva(s) brusca(s): sem bônus de condução suave.`);
  }
  if(bonusTorcida){shopCredit(bonusTorcida);linhas.push(`Bônus da torcida (+${bonusTorcida} moedas)`)}
  try{
    if(track&&track.length>1){
      const novos=anota(await carregaLugares(),track,diaDe(run));reg.novos=novos.filter(n=>n.t==='b').length;
      if(novos.length)linhas.push('Novo no álbum: '+novos.slice(0,6).map(n=>n.n).join(', ')+(novos.length>6?` e mais ${novos.length-6}`:''));
    }
  }catch(e){linhas.push('Álbum não atualizado: não foi possível carregar a lista de bairros.')}
  const feitas=[],ganhas=[];
  if(Number(run.gpsKm)>=1)linhas.push(...cumpreMissoes(diaDe(run),feitas));
  linhas.push(...novasMedalhas(ganhas));
  persist('Jogo',linhas.join(' · ').slice(0,300)||'Trajeto registrado');
  refreshAll();
  const corpo=$('#modalBody');
  if(linhas.length&&corpo&&$('#modalBack').classList.contains('open')){const d=document.createElement('div');d.className='notice info gj-res';d.innerHTML=linhas.map(l=>`<div class="${/^Missão cumprida|^Medalha de/.test(l)?'gj-res-ok':''}">${esc(l)}</div>`).join('');corpo.prepend(d)}
  celebra(feitas,ganhas);
  return linhas;
}

// ---------- enfeites ----------
const ITENS={
  neon:[['','Cor do carro',0],['#ff2d95','Rosa choque',200],['#8dff2a','Verde lima',200],['#00f0ff','Ciano',200],['#a64dff','Roxo',250],['#ffc400','Dourado',500],
    ['#ff1744|denso','Brasa densa',600],['#00e5ff|denso','Gelo denso',600],['#39ff14|pisca','Verde piscante',900],['#ff00e6|pisca','Magenta piscante',900],
    ['#ff1744|duplo','Sirene rubi',1400],['#2979ff|duplo','Raio safira',1400],['#ff2d95|arco','Arco-íris',2500],['#ffd600|supremo','Supernova',4000]],
  adesivo:[['','Nenhum',0],['estrela','Estrela',150],['raio','Raio',150],['coracao','Coração',150],['chama','Chama',250],['coroa','Coroa',400],
    ['n39','Número 39',150],['xxxix','XXXIX',200],['trevo','Trevo',200],['sol','Sol',200],['lua','Lua e estrela',200],['nota','Nota musical',200],['pata','Pata',200],
    ['alvo','Alvo',250],['diamante','Diamante',350],['olho','Olho',300],['caveira','Caveira',350],['asas','Asas',450],['quadriculada','Bandeira de chegada',400],['brasil','Brasil',400],['onda','Onda',250]],
  // 4.64.0: faixas pintadas no carro inteiro (recortadas no formato dele); combinam com o adesivo
  faixa:[['','Nenhuma',0],['central','Faixas de corrida',300],['branca','Faixas brancas',300],['lateral','Faixas laterais',350],['diagonal','Faixa diagonal',350],
    ['xadrez','Xadrez',450],['chamas','Chamas',600],['tigre','Tigre',600],['relampago','Relâmpago',500],['azure','Azure XXXIX',800],['arco','Arco-íris',900]],
  rastro:[['','Azul',0],['#ff4fa8','Rosa',200],['#3ddc5a','Verde',200],['#ff8a1f','Laranja',200],['#b65cff','Roxo',300],['#ffc400','Dourado',400],
    ['#00e5ff|brilho','Cometa de gelo',700],['#ff3d00|brilho','Cometa de fogo',700],['#76ff03|pisca','Pulso verde',1000],['#ff00e6|pisca','Pulso magenta',1000],
    ['#ff1744|duplo','Listra rubi',1500],['#ffd600|duplo','Listra de ouro',1500],['#ff2d95|arco','Arco-íris',2600],['#ffd600|supremo','Galáxia',4200]],
  farol:[['','De fábrica',0],['#00e5ff','Xenônio ciano',300],['#ff2d95','Rosa',300],['#39ff14','Verde',300],['#ffc400','Âmbar ouro',400],['#b65cff','Ultravioleta',500],
    ['#ffffff|forte','Farol de estádio',800],['#00b0ff|forte','Azul relâmpago',900],['#ff1744|pisca','Alerta rubi',1300],['#76ff03|duplo','Laser limão',1700],['#ff2d95|arco','Arco-íris',2800]]
};
const DESENHO={
  estrela:'<path d="M20 28l2.4 5.2 5.6.5-4.3 3.8 1.3 5.6-5-3-5 3 1.3-5.6-4.3-3.8 5.6-.5z" fill="#fff" stroke="#000" stroke-width=".8"/>',
  raio:'<path d="M23 27l-9 12h5l-3 10 10-13h-5z" fill="#ffd21f" stroke="#000" stroke-width=".8"/>',
  coracao:'<path d="M20 45c-9-6-9-13-4.5-13 2.5 0 4 1.6 4.5 3 .5-1.4 2-3 4.5-3C29 32 29 39 20 45z" fill="#ff2d55" stroke="#fff" stroke-width=".8"/>',
  chama:'<path d="M20 27c6 7 8 11 5 16-2 4-8 4-10 0-2-4 0-7 2-9 0 3 1 4 2 4-1-4 0-8 1-11z" fill="#ff7a1a" stroke="#ffd21f" stroke-width="1"/>',
  coroa:'<path d="M12 44l-1-13 6 6 3-9 3 9 6-6-1 13z" fill="#ffc400" stroke="#000" stroke-width=".8"/>',
  // 4.64.0: mais adesivos (no teto, também na vista 3D)
  n39:'<circle cx="20" cy="38" r="8.5" fill="#fff" stroke="#000" stroke-width="1"/><text x="20" y="41.6" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="10" fill="#111">39</text>',
  xxxix:'<rect x="9.5" y="33" width="21" height="9" rx="2" fill="#0b3a8c" stroke="#7fd3ff" stroke-width=".9"/><text x="20" y="40" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="6.4" fill="#fff">XXXIX</text>',
  trevo:'<g fill="#19c37d" stroke="#063" stroke-width=".7"><circle cx="20" cy="33.5" r="3.6"/><circle cx="16" cy="37.5" r="3.6"/><circle cx="24" cy="37.5" r="3.6"/><circle cx="20" cy="41.5" r="3.6"/></g><path d="M20 40l1.5 7" stroke="#063" stroke-width="1.2"/>',
  sol:'<g stroke="#ff8a1f" stroke-width="1.4"><path d="M20 28v4M20 44v4M10 38h4M26 38h4M13 31l2.8 2.8M24.2 42.2L27 45M13 45l2.8-2.8M24.2 33.8L27 31"/></g><circle cx="20" cy="38" r="5.2" fill="#ffd21f" stroke="#ff8a1f" stroke-width=".8"/>',
  lua:'<path d="M23 30a8 8 0 1 0 3 14 6.5 6.5 0 1 1-3-14z" fill="#f4f7fb" stroke="#1f3b7a" stroke-width=".8"/><path d="M27 33l.8 1.8 2 .2-1.5 1.3.5 2-1.8-1-1.8 1 .5-2-1.5-1.3 2-.2z" fill="#ffd21f"/>',
  nota:'<path d="M17 45a3 2.6 0 1 1-1-5 3 3 0 0 1 2 .7V29l8-2v12.5a3 2.6 0 1 1-2-2.4V31l-5 1.3V43z" fill="#111" stroke="#fff" stroke-width=".7"/>',
  pata:'<g fill="#2b323c" stroke="#fff" stroke-width=".6"><ellipse cx="20" cy="41" rx="5" ry="4"/><circle cx="14.5" cy="35.5" r="2"/><circle cx="18" cy="32.5" r="2"/><circle cx="22" cy="32.5" r="2"/><circle cx="25.5" cy="35.5" r="2"/></g>',
  alvo:'<circle cx="20" cy="38" r="9" fill="#fff" stroke="#000" stroke-width=".7"/><circle cx="20" cy="38" r="6.5" fill="#ff3b30"/><circle cx="20" cy="38" r="4" fill="#fff"/><circle cx="20" cy="38" r="1.8" fill="#ff3b30"/>',
  diamante:'<path d="M14 33h12l4 4-10 11-10-11z" fill="#5fe3ff" stroke="#0b5d8a" stroke-width=".8"/><path d="M14 33l3 4h6l3-4M10 37h20M17 37l3 11 3-11" fill="none" stroke="#0b5d8a" stroke-width=".6"/>',
  olho:'<path d="M9 38c5-7 17-7 22 0-5 7-17 7-22 0z" fill="#fff" stroke="#111" stroke-width=".9"/><circle cx="20" cy="38" r="4" fill="#1f7bff"/><circle cx="20" cy="38" r="1.9" fill="#111"/><circle cx="21.2" cy="36.8" r=".8" fill="#fff"/>',
  caveira:'<path d="M20 29c-5.5 0-8.5 3.5-8.5 8 0 3 1.6 4.6 3 5.2V46h11v-3.8c1.4-.6 3-2.2 3-5.2 0-4.5-3-8-8.5-8z" fill="#f4f7fb" stroke="#111" stroke-width=".8"/><circle cx="16.6" cy="37.5" r="2.2" fill="#111"/><circle cx="23.4" cy="37.5" r="2.2" fill="#111"/><path d="M20 40l-1.2 2h2.4zM17 46v-2M20 46v-2M23 46v-2" stroke="#111" stroke-width=".7"/>',
  asas:'<g fill="#f4f7fb" stroke="#1f3b7a" stroke-width=".7"><path d="M19 37c-3-4-8-5-12-4 2 1 3 2 3 3-2 0-3 1-4 2 2 0 4 .5 5 1.5-1 .5-2 1.5-2 2.5 3-1 7-2 10-5z"/><path d="M21 37c3-4 8-5 12-4-2 1-3 2-3 3 2 0 3 1 4 2-2 0-4 .5-5 1.5 1 .5 2 1.5 2 2.5-3-1-7-2-10-5z"/></g><circle cx="20" cy="37.5" r="2" fill="#ffd21f" stroke="#1f3b7a" stroke-width=".6"/>',
  quadriculada:'<g stroke="#111" stroke-width=".6"><path d="M12 30v18" stroke-width="1.2"/><rect x="12.5" y="30" width="15" height="10" fill="#fff"/></g><g fill="#111"><rect x="12.5" y="30" width="3" height="2.5"/><rect x="18.5" y="30" width="3" height="2.5"/><rect x="24.5" y="30" width="3" height="2.5"/><rect x="15.5" y="32.5" width="3" height="2.5"/><rect x="21.5" y="32.5" width="3" height="2.5"/><rect x="12.5" y="35" width="3" height="2.5"/><rect x="18.5" y="35" width="3" height="2.5"/><rect x="24.5" y="35" width="3" height="2.5"/><rect x="15.5" y="37.5" width="3" height="2.5"/><rect x="21.5" y="37.5" width="3" height="2.5"/></g>',
  brasil:'<rect x="10" y="32" width="20" height="13" fill="#19a34a" stroke="#fff" stroke-width=".6"/><path d="M20 33.5l8 5-8 5-8-5z" fill="#ffd21f"/><circle cx="20" cy="38.5" r="3.2" fill="#1f3b9a"/><path d="M17 38c2-.8 4-.8 6 .4" stroke="#fff" stroke-width=".5" fill="none"/>',
  onda:'<path d="M9 42c3 0 3-4 6-4s3 4 6 4 3-4 6-4 3 4 4 4v3H9z" fill="#1f7bff" stroke="#fff" stroke-width=".6"/><path d="M12 38c2-6 10-8 14-3-3-1-6 0-7 3" fill="none" stroke="#5fd0ff" stroke-width="1.4"/>'
};
// faixas: desenhadas sobre o carro inteiro (40×72) e recortadas no formato dele
const FAIXA={
  central:'<rect x="14.6" y="0" width="3.4" height="72" fill="#fff"/><rect x="22" y="0" width="3.4" height="72" fill="#fff"/><rect x="14.6" y="0" width="3.4" height="72" fill="none" stroke="#000" stroke-width=".4"/><rect x="22" y="0" width="3.4" height="72" fill="none" stroke="#000" stroke-width=".4"/>',
  branca:'<rect x="16" y="0" width="8" height="72" fill="#fff"/><rect x="19.2" y="0" width="1.6" height="72" fill="#1f7bff"/>',
  lateral:'<rect x="2" y="10" width="4" height="52" fill="#111"/><rect x="34" y="10" width="4" height="52" fill="#111"/><rect x="6" y="10" width="1.6" height="52" fill="#ffd21f"/><rect x="32.4" y="10" width="1.6" height="52" fill="#ffd21f"/>',
  diagonal:'<path d="M0 22L40 46v10L0 32z" fill="#fff"/><path d="M0 32L40 56v3L0 35z" fill="#ff3b30"/>',
  xadrez:'<g fill="#111">'+[...Array(10)].map((_,i)=>[...Array(3)].map((_,j)=>(i+j)%2?'':`<rect x="${i*4}" y="${32+j*4}" width="4" height="4"/>`).join('')).join('')+'</g><g fill="#fff">'+[...Array(10)].map((_,i)=>[...Array(3)].map((_,j)=>(i+j)%2?`<rect x="${i*4}" y="${32+j*4}" width="4" height="4"/>`:'').join('')).join('')+'</g>',
  chamas:'<path d="M0 0h40v14c-3 6-6 2-7 9-2-5-4-3-5 4-2-6-4-6-5 2-1-7-4-7-5 0-1-7-4-6-5-1-1 5-4 6-6 0-2 5-4 3-7-2z" fill="#ff7a1a"/><path d="M0 0h40v8c-3 4-5 1-6 6-2-3-4-2-5 3-2-4-3-4-4 1-1-5-3-5-4 0-1-5-3-4-4 0-1 3-3 3-4-1-2 3-4 2-6-2-2 3-4 2-7-1z" fill="#ffd21f"/>',
  tigre:'<g fill="#111"><path d="M0 8l12 3-12 4zM40 8l-12 3 12 4zM0 22l15 4-15 5zM40 22l-15 4 15 5zM0 38l11 3-11 4zM40 38l-11 3 11 4zM0 52l14 4-14 5zM40 52l-14 4 14 5z"/></g>',
  relampago:'<path d="M25 0l-11 30h7l-8 42 17-46h-8l9-26z" fill="#ffd21f" stroke="#111" stroke-width=".7"/>',
  azure:'<rect x="0" y="0" width="40" height="72" fill="#0b3a8c" opacity=".55"/><rect x="17" y="0" width="6" height="72" fill="#38d6ff"/><text x="20" y="66" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="6" fill="#fff">XXXIX</text>',
  arco:'<g opacity=".85"><rect x="10" y="0" width="3.4" height="72" fill="#ff1744"/><rect x="13.4" y="0" width="3.4" height="72" fill="#ff9100"/><rect x="16.8" y="0" width="3.4" height="72" fill="#ffea00"/><rect x="20.2" y="0" width="3.4" height="72" fill="#00e676"/><rect x="23.6" y="0" width="3.4" height="72" fill="#00b0ff"/><rect x="27" y="0" width="3.4" height="72" fill="#d500f9"/></g>'
};
let mascaraN=0;
const GRUPOS={neon:'Neon',rastro:'Rastro',farol:'Farol',adesivo:'Adesivo',faixa:'Faixa'};
const tem=(g,v)=>!v||jogo().itens.includes(g+':'+v);
const usando=g=>{const v=jogo().usa[g]||'';return tem(g,v)?v:''};
// 4.61.0: efeitos. O valor guardado é "cor" ou "cor|efeito". Um passo a cada 250 ms (no máximo 2 piscadas por segundo)
const ARCO=['#ff1744','#ff9100','#ffea00','#00e676','#00b0ff','#d500f9'];
const partes=v=>{const [cor,fx='']=String(v||'').split('|');return {cor,fx}};
function quadro(v,n){ // cor e força deste instante
  const {cor,fx}=partes(v),par=n%2===0;
  if(fx==='pisca')return {cor,a:par?1:.12,fx};
  if(fx==='duplo')return {cor:par?cor:'#ffffff',a:1,fx};
  if(fx==='arco'||fx==='supremo')return {cor:ARCO[n%ARCO.length],a:fx==='supremo'&&!par?.55:1,fx};
  return {cor,a:1,fx};
}
function veste(el,v,n){ // v: {neon,adesivo,farol}
  const svg=el.querySelector('.gh-car svg');
  if(v.neon){const q=quadro(v.neon,n),neon=el.querySelector('.gc-neon');el.style.setProperty('--gc',q.cor);el.style.setProperty('--gja',q.a);el.classList.add('gj-neon');el.classList.toggle('gj-denso',q.fx==='denso'||q.fx==='supremo');if(neon)neon.style.fillOpacity=q.a}
  else el.classList.remove('gj-neon','gj-denso');
  if(v.farol){const q=quadro(v.farol,n);el.style.setProperty('--farol',q.a<.5?'transparent':q.cor);el.classList.add('gj-farol');el.classList.toggle('gj-forte',q.fx==='forte'||q.fx==='arco')}
  else{el.style.removeProperty('--farol');el.classList.remove('gj-farol','gj-forte')}
  if(svg){const atual=svg.querySelector('.gj-ad');if((atual?.dataset.v||'')!==(v.adesivo||'')){atual?.remove();if(DESENHO[v.adesivo])svg.insertAdjacentHTML('beforeend',`<g class="gj-ad" data-v="${v.adesivo}">${DESENHO[v.adesivo]}</g>`)}}
  if(svg){const atual=svg.querySelector('.gj-fx'),img=svg.querySelector(':scope>image:not(.gc-fire)'),href=img?.getAttribute('href')||'',chave=(v.faixa||'')+'@'+href;
    if((atual?.dataset.k||'@'+href)!==chave){atual?.remove();
      if(FAIXA[v.faixa]&&img){const id='gjm'+(++mascaraN),box=['x','y','width','height'].map(a=>`${a}="${img.getAttribute(a)||0}"`).join(' ');
        img.insertAdjacentHTML('afterend',`<g class="gj-fx" data-v="${v.faixa}" data-k="${chave}"><mask id="${id}" style="mask-type:alpha"><image href="${href}" ${box} preserveAspectRatio="none"/></mask><g mask="url(#${id})">${FAIXA[v.faixa]}</g></g>`)}}}
}
const meus=()=>({neon:usando('neon'),adesivo:usando('adesivo'),farol:usando('farol'),faixa:usando('faixa')});
const passo=()=>document.querySelector('#timeAttack.movendo')?0:Math.floor(Date.now()/250);
const meus2=()=>({...meus(),rastro:usando('rastro')});
function vestir(el){if(el)veste(el,meus(),passo())}
const corRastro=()=>partes(usando('rastro')).cor||'#38d6ff';
let halo=null,haloEm=0;
function rastroPasso(n){
  const linha=A.ta.mapLine,v=usando('rastro'),{fx}=partes(v),brilha=['brilho','arco','supremo','pisca'].includes(fx);
  if(halo&&(!brilha||halo._dono!==linha)){halo.remove();halo=null}
  if(!linha||!v)return;
  const q=quadro(v,n),cor=fx==='pisca'&&q.a<.5?'#ffffff':q.cor;
  if(linha.options.color!==cor)linha.setStyle({color:cor,weight:fx?8:6});
  if(!brilha)return;
  if(!halo){halo=window.L.polyline(linha.getLatLngs(),{color:cor,weight:fx==='supremo'?24:18,opacity:.34,lineCap:'round',lineJoin:'round',interactive:false}).addTo(A.ta.map);halo._dono=linha;haloEm=0}
  if(halo.options.color!==cor)halo.setStyle({color:cor});
  if(Date.now()-haloEm>1000){halo.setLatLngs(linha.getLatLngs());haloEm=Date.now()}
}
// ---------- loja na garagem, com prévia antes de comprar ----------
let loja=null;
function abrirLoja(onde){
  if(loja||A.ta.state!=='idle')return;
  const d=document.createElement('div');d.className='gs gj-lj';d.setAttribute('role','dialog');d.setAttribute('aria-label','Enfeites do carro');
  const c=A.prefCar();
  d.innerHTML=`<header class="gs-topo"><strong>Enfeites</strong><span class="gs-saldo"></span><button type="button" class="btn small" data-lj="sair">Voltar</button></header>
  <div class="gj-lj-corpo"><div class="gj-palco"><div class="gj-rastro"></div><div class="gh me"><div class="gh-car">${A.carSvg(c,76,136)}</div></div><div class="gj-lj-pe"><b></b><button type="button" class="btn primary" data-lj="ok"></button></div></div><div class="gj-lista"></div></div>`;
  onde.appendChild(d);loja={el:d,g:'neon',v:usando('neon'),ver:meus()};loja.ver.rastro=usando('rastro');pintaLoja();
}
function pintaLoja(){
  if(!loja)return;const {el,g,v}=loja,item=ITENS[g].find(i=>i[0]===v)||ITENS[g][0],saldo=shop().saldo;
  el.querySelector('.gs-saldo').textContent=`${num(saldo)} moedas`;
  el.querySelector('.gj-lj-pe b').textContent=item[1];
  const b=el.querySelector('[data-lj="ok"]'),dono=tem(g,item[0]),emUso=usando(g)===item[0];
  b.textContent=emUso?'Em uso':dono?'Usar':saldo<item[2]?`Faltam ${num(item[2]-saldo)}`:`Comprar por ${num(item[2])}`;b.disabled=emUso||(!dono&&saldo<item[2]);
  el.querySelector('.gj-lista').innerHTML=Object.keys(GRUPOS).map(k=>[k,ITENS[k]]).map(([k,lista])=>`<h4>${GRUPOS[k]}</h4><div class="gj-loja">${lista.map(([x,n,preco])=>`<button type="button" class="btn small" data-lj="ver" data-g="${k}" data-v="${x}" aria-pressed="${k===g&&x===v}">${k==='adesivo'||k==='faixa'?'':`<i style="background:${partes(x).fx==='arco'||partes(x).fx==='supremo'?'conic-gradient(red,orange,yellow,lime,cyan,magenta,red)':partes(x).cor||'#888'}"></i>`} ${n}<small>${tem(k,x)?(usando(k)===x?'em uso':'seu'):num(preco)}</small></button>`).join('')}</div>`).join('');
  animaLoja();
}
function animaLoja(){
  if(!loja)return;const n=passo(),car=loja.el.querySelector('.gh');veste(car,loja.ver,n);
  const r=loja.el.querySelector('.gj-rastro'),q=quadro(loja.ver.rastro,n),cor=q.cor||'#38d6ff';
  r.style.background=q.fx==='pisca'&&q.a<.5?'#fff':cor;r.style.boxShadow=['brilho','arco','supremo','pisca'].includes(q.fx)?`0 0 22px 8px ${cor}`:'none';
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-lj]');if(!b||!loja)return;const k=b.dataset.lj;
  if(k==='sair'){loja.el.remove();loja=null}
  else if(k==='ver'){loja.g=b.dataset.g;loja.v=b.dataset.v;loja.ver[loja.g]=loja.v;const rolo=loja.el.querySelector('.gj-lista'),y=rolo.scrollTop;pintaLoja();rolo.scrollTop=y}
  else if(k==='ok'){compraOuUsa(loja.g,loja.v);const rolo=loja.el.querySelector('.gj-lista'),y=rolo.scrollTop;pintaLoja();rolo.scrollTop=y}
});
setInterval(()=>{
  if(document.hidden)return;const n=passo();
  if(loja){if(!loja.el.isConnected)loja=null;else animaLoja()}
  if(A.ta.meEl&&(usando('neon')||usando('farol')||usando('faixa')))veste(A.ta.meEl,meus(),n); // a faixa acompanha a troca de carro
  rastroPasso(n);
},250);
function compraOuUsa(g,v){
  const item=ITENS[g]?.find(i=>i[0]===v);if(!item)return;
  if(!tem(g,v)){
    if(barrado('Compra'))return;
    const s=shop();if(s.saldo<item[2]){notify(`Faltam ${num(item[2]-s.saldo)} moedas.`);return}
    s.saldo-=item[2];A.data.shop=s;jogo().itens.push(g+':'+v);
  }
  jogo().usa[g]=v;
  if(persist('Enfeite',`${GRUPOS[g]}: ${item[1]}`)){refreshAll();if(A.ta.meEl)vestir(A.ta.meEl);if(A.ta.mapLine&&g==='rastro')A.ta.mapLine.setStyle({color:corRastro(),weight:6})}
}

// ---------- torcida de quem assiste ----------
const TORCIDA={palmas:['👏','mandou palmas'],vai:['🚀','está torcendo por você'],bonus:['🪙','mandou um bônus']};
let torc={bonus:0,n:0,ult:0,vezes:0};
function torcida(p,nome){
  const t=TORCIDA[p&&p.t],agora=Date.now();
  if(!t||ta.state!=='running'||!Number.isFinite(p.n)||p.n<=torc.n||Math.abs(agora-p.n)>60000||agora-torc.ult<8000)return false;
  torc.n=p.n;torc.ult=agora;
  let texto=`${nome} ${t[1]}`;
  if(p.t==='bonus'){if(torc.vezes<3){torc.vezes++;torc.bonus+=10;texto+=': mais 10 moedas'}else texto+=' (limite de 3 por trajeto)'}
  const el=document.createElement('div');el.className='gj-torcida';el.setAttribute('role','status');el.textContent=`${t[0]} ${texto}`;document.body.appendChild(el);setTimeout(()=>el.remove(),5000);
  try{const V=window.speechSynthesis,v=V&&V.getVoices().find(v=>/^pt/i.test(v.lang)&&v.localService);if(v&&ta.sound&&!A.emLigacao()){const u=new SpeechSynthesisUtterance(texto);u.voice=v;u.lang=v.lang;V.speak(u)}}catch(e){}
  if(navigator.vibrate)navigator.vibrate(200);
  return true;
}
const bonusTorcida=()=>torc.bonus;

// ---------- cartões na página Viagens ----------
function cartao(id,titulo){
  let el=document.getElementById(id);
  if(!el){const page=document.getElementById('page-trips');if(!page)return null;const c=document.createElement('div');c.className='card';c.style.marginTop='18px';c.innerHTML=`<div class="cardhead"><h3>${titulo}</h3></div><div id="${id}"></div>`;page.appendChild(c);el=c.lastElementChild}
  return el;
}
function render(){
  const j=jogo(),hoje=today(),l=validas().filter(r=>diaDe(r)===hoje),pagas=j.missoes.dia===hoje?j.missoes.pagas:[];
  const mi=cartao('gjMissoes','Missões de hoje');
  const quando=j.missoes.dia===hoje&&j.missoes.quando||{},hora=iso=>iso?new Date(iso).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
  if(mi){const ids=doDia(hoje),n=ids.filter(id=>pagas.includes(id)).length;
    mi.innerHTML=`<div class="gj-placar${n===ids.length?' todas':''}">${n===ids.length?'🏆 Todas as missões de hoje cumpridas!':`${n} de ${ids.length} cumpridas hoje`}</div>`+ids.map(id=>{const [t,v]=MISSOES[id],ok=pagas.includes(id);return `<div class="setting-row gj-missao${ok?' feita':''}"><span class="gj-marca" aria-hidden="true">${ok?'✔':'○'}</span><div><strong>${esc(t)}</strong><small>${ok?`Cumprida${quando[id]?' às '+hora(quando[id]):''} · +${v} moedas recebidas`:`Vale ${v} moedas. Só contam trajetos de 1 km ou mais.`}</small></div><span class="pill ${ok?'green':''}">${ok?'✔ Cumprida':'Pendente'}</span></div>`}).join('')}
  const me=cartao('gjMedalhas','Medalhas');
  const em=j.medalhasEm||{},nova=id=>em[id]&&Date.now()-Date.parse(em[id])<86400000;
  if(me)me.innerHTML='<div class="gj-grade">'+MEDALHAS.map(m=>{const v=m[3](),n=nivel(m),prox=m[2][n];return `<div class="gj-item${n?' tem n'+n:''}${nova(m[0])?' nova':''}">${nova(m[0])?'<em class="gj-nova">NOVA</em>':''}${medalha(n)}<strong>${esc(m[1])}</strong><small>${n?'✔ '+NIVEL[n]+' · ':''}${prox?`${num(Math.floor(v))}/${num(prox)}${m[4]?' '+m[4]:''}`:'Completa'}</small></div>`}).join('')+'</div>';
  const al=cartao('gjAlbum','Álbum de bairros e cidades');
  if(al){
    const lug=Object.values(j.lugares),cids=lug.filter(x=>x.t==='c').sort((a,b)=>a.n.localeCompare(b.n,'pt-BR'));
    al.innerHTML=cids.length?cids.map(c=>{const bs=lug.filter(x=>x.t==='b'&&x.c===c.n).sort((a,b)=>a.n.localeCompare(b.n,'pt-BR'));return `<details class="gj-cidade"><summary><strong>${esc(c.n)}</strong> · ${bs.length} bairro(s)</summary><div class="gj-loja">${bs.map(b=>`<span class="pill" title="Desde ${esc(b.d)}">${esc(b.n)}</span>`).join('')}</div></details>`}).join(''):'<div class="empty"><strong>Álbum vazio</strong>Os bairros entram ao salvar um trajeto cronometrado. Por enquanto, só no estado de São Paulo.</div>';
  }
}
const antes=PAGE_RENDER.trips;PAGE_RENDER.trips=()=>{antes();render()};
Object.assign(window.GFJogo,{celebra,fanfarra,DESENHO,FAIXA,largada,chegada,salvou,vestir,corRastro,abrirLoja,veste,quadro,look:meus2,torcida,bonusTorcida,doDia,ondeFica,carregaLugares,compraOuUsa});
}};
