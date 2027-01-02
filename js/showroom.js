// 4.41.0: garagem (pátio com todos os carros e visão de vários ângulos), posição dos botões do cronômetro e
// retrospectiva do mês em imagem. Carregado antes de app.js, que chama ligar() (app.js é um bloco fechado).
window.GFShow={ligar(A){'use strict';
const {$,esc,notify,CARS,EXO,KART,CAR_COLORS,carColor,carSvg,PRECO,REVENDA,carLivre,shopBuy,shop,prefCar,escolherCarro,money,isoDate,ymOf,PAGE_RENDER,visivel,temSelo,openFines,SEC,chaves}=A;
const ta=A.ta,moedas=n=>Math.round(n).toLocaleString('pt-BR');
const tela=()=>$('#timeAttack').hidden?document.body:$('#taStage');
// com a tela do cronômetro girada por CSS, o arrasto na tela precisa virar arrasto "de dentro" dela
function local(el,dx,dy){const s=el.closest('.ta-stage');if(s&&s.classList.contains('ta-rot-cw'))return [dy,-dx];if(s&&s.classList.contains('ta-rot-ccw'))return [-dy,dx];return [dx,dy]}

// ---------- garagem ----------
const ATLAS=new Set([...Array(25).keys()]); // modelos com as vistas de todos os ângulos (cars/v/r*.webp)
const GIRO=[0,1,2,3,5,6,7,8],TRASEIRA_BAIXA=4; // quadros do atlas em ordem de giro; o 4 é a traseira vista de baixo
const imagem=(m,c)=>`cars/r${m}-${m>=EXO?0:c}.webp`;
let patio=null,sel=null;
function vaga(m){
  const livre=carLivre(m),cor=prefCar().c;
  return `<button type="button" class="gs-vaga${m===sel?' sel':''}" data-gs="vaga" data-m="${m}" style="--gc:${carColor({m,c:cor})}"><img src="${imagem(m,cor)}" alt="" loading="lazy" draggable="false"><span>${esc(CARS[m][0])}</span><em>${m===prefCar().m?'em uso':livre?(m>=SEC&&!temSelo()?'🔒 sem selo':'na garagem'):'🔒 '+moedas(PRECO(m))}</em></button>`;
}
function ordem(){return CARS.map((_,i)=>i).filter(i=>visivel(i)).sort((a,b)=>PRECO(a)-PRECO(b))}
function pintaPatio(){
  if(!patio)return;const n=ordem().filter(i=>carLivre(i)).length;
  patio.querySelector('.gs-saldo').textContent=`${n} de ${ordem().length} carros · ${moedas(shop().saldo)} moedas`;
  const k=chaves(),tem=temSelo();
  patio.querySelector('.gs-chaves').innerHTML=`<button type="button" class="btn small" data-gs="selo">${tem?'✅ Bom Condutor':'⛔ Selo perdido'}</button><i class="chave-anim" aria-hidden="true"></i><b>${k.total} de 134 chaves</b><span>campeonatos ${k.camp}/4 · mapa ${k.mapa}/50 · pistas ${k.corrida}/30 · viagens ${k.viagem}/25 · rotas ${k.rota}/25</span>`;
  const sec=ordem().filter(i=>i>=SEC);patio.querySelectorAll('.gs-secretos').forEach(e=>e.hidden=!sec.length);patio.querySelector('[data-gs-ala="s"]').innerHTML=sec.map(vaga).join('');
  patio.querySelector('[data-gs-ala="c"]').innerHTML=ordem().filter(i=>i<EXO).map(vaga).join('');
  patio.querySelector('[data-gs-ala="e"]').innerHTML=ordem().filter(i=>i>=EXO&&i<SEC).map(vaga).join('');
  patio.querySelector('.gs-nome').textContent=CARS[sel][0];
}
function abrirPatio(){
  if(patio||(ta.state!=='idle'))return;sel=prefCar().m;
  const d=patio=document.createElement('div');d.className='gs';d.setAttribute('role','dialog');d.setAttribute('aria-label','Garagem');
  d.innerHTML=`<header class="gs-topo"><strong>Garagem</strong><span class="gs-saldo"></span><button type="button" class="btn small primary" data-gs="enfeites">✨ Enfeites</button><button type="button" class="btn small" data-gs="sair">Sair</button></header>
<div class="gs-rolo"><div class="gs-parede" aria-hidden="true"><div class="gs-luzes"><i></i><i></i><i></i></div><div class="gs-letreiro">DELGADO ROCHA<small>garagem da família</small></div><div class="gs-ferramentas">🔧 🔩 🪛 🧰 ⛽ 🪜</div><div class="gs-pneus"><i></i><i></i><i></i></div><div class="gs-porta"></div><div class="gs-elevador"><i></i><i></i></div></div>
<div class="gs-piso"><div class="gs-chaves"></div><h3 class="gs-secretos">Secretos</h3><div class="gs-ala gs-secretos" data-gs-ala="s"></div><h3>Clássicos</h3><div class="gs-ala" data-gs-ala="c"></div><div class="gs-faixa" aria-hidden="true"></div><h3>Exóticos</h3><div class="gs-ala" data-gs-ala="e"></div></div></div>
<footer class="gs-barra"><b class="gs-nome"></b><button type="button" class="btn primary" data-gs="detalhes">Ver detalhes do veículo</button></footer>`;
  tela().appendChild(d);pintaPatio();
}
function fecharPatio(){if(patio){patio.remove();patio=null}}

// ---------- detalhes: o carro em todos os ângulos ----------
let det=null;
const folhas=new Map();
function folha(m,c){ // atlas pintado na cor escolhida
  const k=m+'-'+c;if(!folhas.has(k))folhas.set(k,new Promise((ok,erro)=>{const img=new Image();img.onload=()=>{const cv=document.createElement('canvas');cv.width=cv.height=img.naturalWidth;const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);window.GFCars.repintar(g,cv.width,cv.height,c);ok(cv)};img.onerror=()=>{folhas.delete(k);erro(new Error('atlas'))};img.src=`cars/v/r${m}.webp`}));
  return folhas.get(k);
}
async function desenhaCarro(){
  if(!det||!ATLAS.has(det.m))return;const d=det,cv=d.el.querySelector('canvas'),g=cv.getContext('2d'); // exóticos ainda não têm vistas
  const q=d.baixa?TRASEIRA_BAIXA:GIRO[d.i];
  try{const f=await folha(d.m,d.c);if(det!==d)return;const Q=f.width/3;g.clearRect(0,0,cv.width,cv.height);g.drawImage(f,(q%3)*Q,Math.floor(q/3)*Q,Q,Q,0,0,cv.width,cv.height);cv.dataset.q=q}
  catch(e){d.el.querySelector('.gs-aviso').textContent='Não foi possível abrir as vistas deste carro.'}
}
function gira(n){if(!det)return;det.baixa=false;det.i=(det.i+n+GIRO.length)%GIRO.length;desenhaCarro()}
function ficha(){
  const d=det,m=d.m,livre=carLivre(m),emUso=prefCar().m===m&&(m>=EXO||prefCar().c===d.c);
  d.el.querySelector('.gs-ficha').innerHTML=`<dl><div><dt>Linha</dt><dd>${m>=SEC?'Secreto':m>=EXO?'Exótico':'Clássico'}</dd></div><div><dt>Situação</dt><dd>${m===KART?'Sempre liberado':livre?'Na sua garagem':'Bloqueado'}</dd></div><div><dt>Preço</dt><dd>${m===KART?'—':moedas(PRECO(m))+' moedas'}</dd></div><div><dt>Revenda</dt><dd>${m===KART||m>=SEC?'Não se vende':moedas(REVENDA(m))+' moedas'}</dd></div></dl>
${m<EXO?`<div class="gs-cores" role="group" aria-label="Cor">${CAR_COLORS.map((c,i)=>`<button type="button" data-gs="cor" data-c="${i}" aria-label="${c[0]}" aria-pressed="${i===d.c}" style="background:${c[1]}"></button>`).join('')}</div>`:''}
<button type="button" class="btn primary" data-gs="${livre?'usar':'comprar'}" ${emUso||(m>=SEC&&!temSelo())?'disabled':''}>${m>=SEC&&!temSelo()?'Bloqueado: sem o selo Bom Condutor':emUso?'Em uso':livre?'Usar este carro':'Comprar por '+moedas(PRECO(m))}</button>`;
}
function abrirDetalhes(m){
  fecharDetalhes();
  const d=document.createElement('div');d.className='gs gs-det';d.setAttribute('role','dialog');d.setAttribute('aria-label','Detalhes do veículo');
  const tem=ATLAS.has(m);
  d.innerHTML=`<header class="gs-topo"><strong>${esc(CARS[m][0])}</strong><button type="button" class="btn small" data-gs="voltar">Voltar</button></header>
<div class="gs-corpo"><div class="gs-palco"><div class="gs-mesa"><div class="gs-prato" aria-hidden="true"></div>${tem?'<canvas width="384" height="384" aria-label="Carro em vários ângulos: arraste para girar"></canvas>':`<img class="gs-cima" src="${imagem(m,0)}" alt="${esc(CARS[m][0])} visto de cima">`}</div>
${tem?'<div class="gs-giro"><button type="button" class="btn" data-gs="esq" aria-label="Girar para a esquerda">◀</button><button type="button" class="btn" data-gs="baixa">Traseira</button><button type="button" class="btn" data-gs="dir" aria-label="Girar para a direita">▶</button></div>':''}<p class="gs-aviso">${tem?'Arraste o carro para girar.':'Por enquanto só a vista de cima: os outros ângulos deste modelo ainda não foram desenhados.'}</p></div><div class="gs-ficha"></div></div>`;
  tela().appendChild(d);det={el:d,m,c:prefCar().c,i:0,baixa:false};
  const cv=d.querySelector('canvas');
  if(cv){let x0=null;
    cv.addEventListener('pointerdown',e=>{x0=[e.clientX,e.clientY];cv.setPointerCapture?.(e.pointerId)});
    cv.addEventListener('pointermove',e=>{if(!x0)return;const [dx]=local(cv,e.clientX-x0[0],e.clientY-x0[1]);if(Math.abs(dx)>38){gira(dx>0?1:-1);x0=[e.clientX,e.clientY]}});
    cv.addEventListener('pointerup',()=>x0=null);cv.addEventListener('pointercancel',()=>x0=null);
  }
  ficha();desenhaCarro();
}
function fecharDetalhes(){if(det){det.el.remove();det=null}}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-gs]');if(!b)return;const k=b.dataset.gs;
  if(k==='abrir')abrirPatio();
  else if(k==='enfeites')window.GFJogo?.abrirLoja?.(tela());
  else if(k==='sair'){fecharDetalhes();fecharPatio()}
  else if(k==='selo'){if($('#timeAttack').hidden)notify('Abra o cronômetro para ver o selo e as multas.');else{fecharDetalhes();fecharPatio();openFines()}}
  else if(k==='vaga'){sel=Number(b.dataset.m);patio.querySelectorAll('.gs-vaga').forEach(x=>x.classList.toggle('sel',x===b));patio.querySelector('.gs-nome').textContent=CARS[sel][0]}
  else if(k==='detalhes')abrirDetalhes(sel);
  else if(k==='voltar'){fecharDetalhes();pintaPatio()}
  else if(k==='esq')gira(-1);else if(k==='dir')gira(1);
  else if(k==='baixa'&&det){det.baixa=!det.baixa;desenhaCarro()}
  else if(k==='cor'&&det){det.c=Number(b.dataset.c);ficha();desenhaCarro()}
  else if(k==='usar'&&det){escolherCarro({m:det.m,c:det.c});ficha();notify(`${CARS[det.m][0]} é o seu carro agora.`)}
  else if(k==='comprar'&&det){const d=det;shopBuy(d.m,()=>{escolherCarro({m:d.m,c:d.c});if(det===d)ficha()})}
});

// ---------- posição dos botões do cronômetro ----------
const MOVEIS=['.ta-actions','.ta-zoom','#taRecenter','#ta3dBtn','#taTexBtn','#taCompass','#taGauge','#taTime','#taRadarMark','#taClose','#taRotate','#camVista','.ta-plate','.ta-music']; // 4.64.0: a imagem da câmera também se move
const POS='garagemBotoes';
const lerPos=()=>{try{const p=JSON.parse(localStorage.getItem(POS));return p&&typeof p==='object'?p:{}}catch(e){return {}}};
const palco=()=>document.querySelector('.ta-stage');
// 4.64.1: a tela da corrida tem posições próprias (hc/vc), separadas das do menu (h/v)
const naCorrida=()=>document.querySelector('#timeAttack')?.dataset.state==='running';
const leiaute=()=>(palco().classList.contains('ta-land')?'h':'v')+(naCorrida()?'c':'');
let editando=false,arrasto=null;
function aplicar(){
  const s=palco();if(!s||!s.offsetWidth)return;const p=lerPos()[leiaute()]||{};
  for(const q of MOVEIS){const el=s.querySelector(q);if(!el)continue;const f=p[q],t=f?`${Math.round(f[0]*s.offsetWidth)}px ${Math.round(f[1]*s.offsetHeight)}px`:'';if(el.style.translate!==t)el.style.translate=t}
}
setInterval(()=>{if(!arrasto)aplicar()},600);
function alvo(e){const s=palco();for(const q of MOVEIS){const el=s.querySelector(q);if(el&&el.contains(e.target))return [q,el]}return null}
// só o toque em um botão móvel (ou o arrasto em andamento) é segurado: ligação, avisos e o resto do app seguem funcionando
function segura(e){
  const a=alvo(e),meu=arrasto&&e.pointerId===arrasto.id;
  if(!a&&!meu)return;
  e.preventDefault();e.stopPropagation();
  if(e.type==='pointerdown'&&a){const s=palco(),[q,el]=a,f=(lerPos()[leiaute()]||{})[q]||[0,0];arrasto={q,el,x:e.clientX,y:e.clientY,bx:f[0]*s.offsetWidth,by:f[1]*s.offsetHeight,id:e.pointerId}}
  else if(e.type==='pointermove'&&meu){const s=palco(),a_=arrasto,[dx,dy]=local(a_.el,e.clientX-a_.x,e.clientY-a_.y);
    a_.el.style.translate=`${a_.bx+dx}px ${a_.by+dy}px`;
    const r=a_.el.getBoundingClientRect(),c=s.getBoundingClientRect(); // não deixa o botão sair da tela
    const fx=r.left<c.left?c.left-r.left:r.right>c.right?c.right-r.right:0,fy=r.top<c.top?c.top-r.top:r.bottom>c.bottom?c.bottom-r.bottom:0,[ax,ay]=local(a_.el,fx,fy);
    a_.novo=[(a_.bx+dx+ax)/s.offsetWidth,(a_.by+dy+ay)/s.offsetHeight];a_.el.style.translate=`${a_.bx+dx+ax}px ${a_.by+dy+ay}px`}
  else if((e.type==='pointerup'||e.type==='pointercancel')&&meu){if(arrasto.novo){const t=lerPos(),l=leiaute();t[l]={...t[l],[arrasto.q]:arrasto.novo};localStorage.setItem(POS,JSON.stringify(t))}arrasto=null}
}
const EVENTOS=['pointerdown','pointermove','pointerup','pointercancel','click','touchstart','mousedown','dblclick'];
let vigia=0;
// prévia da tela da corrida com o carro parado: o desenho é o da corrida, mas nada do trajeto começa
let previa=null;
function prevCorrida(liga){
  const r=$('#timeAttack');if(!r)return;
  if(liga&&!previa){
    previa={start:$('#taStart')?.hidden,stop:$('#taStop')?.hidden,opts:$('#taOptions')?.hidden};
    r.dataset.previa='1';r.dataset.state='running';
    if($('#taStart'))$('#taStart').hidden=true;if($('#taStop'))$('#taStop').hidden=false;if($('#taOptions'))$('#taOptions').hidden=true;
  }else if(!liga&&previa){
    delete r.dataset.previa;r.dataset.state=ta.state;
    if(ta.state==='idle'){if($('#taStart'))$('#taStart').hidden=previa.start;if($('#taStop'))$('#taStop').hidden=previa.stop;if($('#taOptions'))$('#taOptions').hidden=previa.opts}
    previa=null;
  }
  window.GFCam?.molde?.(!!previa); // o quadro da câmera só existe na corrida
  aplicar();
}
function editar(liga){
  const s=palco();if(liga===editando)return;editando=liga;arrasto=null;
  s.classList.toggle('gs-editando',liga);s.querySelector('.gs-edicao')?.remove();
  if(!liga)prevCorrida(false);
  // os ouvintes só existem durante a edição: fora dela não atrasam a rolagem nem seguram toques
  for(const t of EVENTOS)window[liga?'addEventListener':'removeEventListener'](t,segura,{capture:true,passive:false});
  clearInterval(vigia);
  if(!liga)return;
  vigia=setInterval(()=>{if($('#timeAttack').hidden||ta.state!=='idle')editar(false)},300); // fechou o cronômetro ou largou: acaba a edição
  const d=document.createElement('div');d.className='gs-edicao';
  d.innerHTML='<span class="gs-modo" role="group" aria-label="Qual tela"><button type="button" class="btn small" data-tela="menu" aria-pressed="false">Menu</button><button type="button" class="btn small" data-tela="corrida" aria-pressed="true">Corrida</button></span><span>Arraste os botões para onde quiser</span>'+(window.GFCam?'<span class="gs-cam">Câmera <button type="button" class="btn small" data-cam="-" aria-label="Diminuir a imagem da câmera">−</button><b></b><button type="button" class="btn small" data-cam="+" aria-label="Aumentar a imagem da câmera">+</button></span>':'')+'<button type="button" class="btn small primary" data-ed="ok">Pronto</button><button type="button" class="btn small" data-ed="padrao">Padrão</button>';
  const ok=d.querySelector('[data-ed="ok"]'),padrao=d.querySelector('[data-ed="padrao"]');
  const tela=t=>{prevCorrida(t==='corrida');d.querySelectorAll('[data-tela]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tela===t)));const c=d.querySelector('.gs-cam');if(c)c.hidden=t!=='corrida'};
  d.querySelectorAll('[data-tela]').forEach(b=>b.addEventListener('click',()=>tela(b.dataset.tela)));
  const pct=()=>{const b=d.querySelector('.gs-cam b');if(b)b.textContent=Math.round(window.GFCam.tamanho()*100)+'%'};
  d.querySelectorAll('[data-cam]').forEach(b=>b.addEventListener('click',()=>{window.GFCam.muda(b.dataset.cam==='+'?.1:-.1);pct()}));pct();
  ok.addEventListener('click',()=>editar(false));
  padrao.addEventListener('click',()=>{const t=lerPos();delete t[leiaute()];localStorage.setItem(POS,JSON.stringify(t));window.GFCam?.padrao?.();pct();aplicar()});
  s.appendChild(d);tela('corrida'); // abre na tela da corrida, a que mais precisa de ajuste
}

// ---------- retrospectiva do mês ----------
const nomeMes=ym=>new Date(ym+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
const soma=(l,f)=>l.reduce((s,x)=>s+(Number(f(x))||0),0);
function resumo(ym){
  const d=A.data,no=l=>(l||[]).filter(r=>String(r.date||'').startsWith(ym));
  const abast=no(d.fuel),manut=no(d.maintenance).filter(m=>m.status!=='planned'),desp=no(d.expenses);
  // km: por veículo, do último hodômetro antes do mês (ou o primeiro do mês) até o maior do mês
  const leituras=[...(d.odometers||[]),...(d.fuel||[]),...(d.maintenance||[]).filter(m=>m.status!=='planned')].filter(r=>Number(r.odometer)>0&&r.date&&r.vehicleId);
  let km=0;for(const v of new Set(leituras.map(r=>r.vehicleId))){const l=leituras.filter(r=>r.vehicleId===v),mes=l.filter(r=>r.date.startsWith(ym)).map(r=>Number(r.odometer));if(!mes.length)continue;const antes=l.filter(r=>r.date<ym).map(r=>Number(r.odometer));km+=Math.max(0,Math.max(...mes)-(antes.length?Math.max(...antes):Math.min(...mes)))}
  const corridas=(d.timedRuns||[]).filter(r=>r.startAt&&ymOf(new Date(r.startAt))===ym);
  return {ym,km,combustivel:soma(abast,r=>r.cost),litros:soma(abast,r=>r.liters),manutencao:soma(manut,r=>r.cost),outras:soma(desp,r=>r.cost),
    corridas:corridas.length,kmCorridas:soma(corridas,r=>r.gpsKm),tempo:soma(corridas,r=>r.durationMs),moedas:soma(corridas,r=>r.coins),limpas:corridas.filter(r=>!r.overSec).length};
}
const mesPadrao=()=>{const d=new Date();if(d.getDate()<=5)d.setDate(0);return ymOf(d)};
async function desenhaRetro(ym){
  const r=resumo(ym),c=document.createElement('canvas');c.width=1080;c.height=1350;const g=c.getContext('2d');
  const f=g.createLinearGradient(0,0,0,1350);f.addColorStop(0,'#0b1b33');f.addColorStop(1,'#1d0f3a');g.fillStyle=f;g.fillRect(0,0,1080,1350);
  const txt=(t,x,y,px,cor='#fff',peso=700,larg=940)=>{g.fillStyle=cor;g.font=`${peso} ${px}px system-ui,sans-serif`;g.fillText(t,x,y,larg)};
  g.textAlign='center';txt(String(A.data.settings.appName||'Garagem').toUpperCase(),540,100,36,'#8fb8ff');txt(nomeMes(ym).replace(/^./,x=>x.toUpperCase()),540,190,70);
  const carro=prefCar();await new Promise(ok=>{const img=new Image();img.onload=()=>{g.drawImage(img,420,215,240,432);ok()};img.onerror=ok;img.src=imagem(carro.m,carro.c)});
  const h=Math.floor(r.tempo/3600000),min=Math.round(r.tempo/60000)%60,num=n=>Math.round(n).toLocaleString('pt-BR');
  const blocos=[['Rodados',num(r.km||r.kmCorridas)+' km'],['Combustível',money(r.combustivel)],['Litros',r.litros.toLocaleString('pt-BR',{maximumFractionDigits:1})+' L'],['Manutenção e outras',money(r.manutencao+r.outras)],['Trajetos cronometrados',String(r.corridas)],['Tempo ao volante',h?`${h} h ${min} min`:`${min} min`],['Moedas ganhas',num(r.moedas)],['Trajetos sem excesso',String(r.limpas)]];
  g.textAlign='left';
  blocos.forEach(([n,v],i)=>{const x=60+(i%2)*495,y=680+Math.floor(i/2)*150;g.fillStyle='rgba(255,255,255,.08)';g.beginPath();g.roundRect(x,y,465,130,22);g.fill();txt(n,x+28,y+44,28,'#a9b8d6',600,410);txt(v,x+28,y+104,50,'#fff',800,410)});
  g.textAlign='center';txt(`Total gasto no mês: ${money(r.combustivel+r.manutencao+r.outras)}`,540,1310,40,'#ffd21f',800);
  return new Promise(ok=>c.toBlob(ok,'image/png'));
}
let retro=null;
async function abrirRetro(ym){
  const ms=[...Array(12)].map((_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);return ymOf(d)});
  const b=retro||(retro=document.createElement('div'));b.className='gs gs-retro';b.setAttribute('role','dialog');b.setAttribute('aria-label','Retrospectiva do mês');
  b.innerHTML=`<header class="gs-topo"><strong>Retrospectiva</strong><select aria-label="Mês">${ms.map(m=>`<option value="${m}"${m===ym?' selected':''}>${nomeMes(m)}</option>`).join('')}</select><button type="button" class="btn small" data-r="sair">Fechar</button></header><div class="gs-previa">Montando…</div><footer class="gs-barra"><button type="button" class="btn primary" data-r="enviar" disabled>Enviar ou salvar</button></footer>`;
  if(!b.isConnected)document.body.appendChild(b);
  b.querySelector('select').addEventListener('change',e=>abrirRetro(e.target.value));
  b.querySelector('[data-r="sair"]').addEventListener('click',()=>{URL.revokeObjectURL(b.url);b.remove();retro=null});
  const blob=await desenhaRetro(ym);if(retro!==b||b.querySelector('select').value!==ym)return;
  URL.revokeObjectURL(b.url);b.url=URL.createObjectURL(blob);
  b.querySelector('.gs-previa').innerHTML=`<img alt="Retrospectiva de ${nomeMes(ym)}" src="${b.url}">`;
  const env=b.querySelector('[data-r="enviar"]');env.disabled=false;
  env.addEventListener('click',async()=>{
    const arq=new File([blob],`retrospectiva-${ym}.png`,{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[arq]})){try{await navigator.share({files:[arq]})}catch(e){}return}
    A.download(arq.name,blob,'image/png');
  });
}

// ---------- entradas ----------
function renderInicio(){
  if(document.getElementById('gsInicio'))return;const page=document.getElementById('page-dashboard');if(!page)return;
  const c=document.createElement('div');c.className='card';c.id='gsInicio';c.style.margin='18px 0';
  c.innerHTML='<div class="cardhead"><h3>Minha garagem</h3></div><div class="gs-entradas"><button type="button" class="btn primary" data-gs="abrir">Entrar na garagem</button><button type="button" class="btn" data-gs="retro">Retrospectiva do mês</button></div>';
  page.appendChild(c);
  c.querySelector('[data-gs="retro"]').addEventListener('click',()=>abrirRetro(mesPadrao()));
}
const antes=PAGE_RENDER.dashboard;PAGE_RENDER.dashboard=()=>{antes();renderInicio()};
const rotas=$('#taRouteBtn');
if(rotas){
  const cria=(id,icone,nome,f)=>{const b=document.createElement('button');b.type='button';b.className='ta-switch plain';b.id=id;b.innerHTML=`<span aria-hidden="true">${icone}</span><span>${nome}</span>`;rotas.after(b);b.addEventListener('click',f)};
  cria('gsBotoes','✥','Mover botões',()=>editar(true));
  cria('gsAbrir','🏠','Garagem',abrirPatio);
}
Object.assign(window.GFShow,{abrirPatio,abrirDetalhes,abrirRetro,resumo,editar,aplicar});
}};
