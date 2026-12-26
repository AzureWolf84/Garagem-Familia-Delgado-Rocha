// 4.19.0: diagnóstico dos sensores (etapa 1 da detecção de movimento). Grava acelerômetro, giroscópio e GPS enquanto a pessoa anda, corre ou
// está num veículo, para calibrar a detecção com dados deste aparelho. Tudo fica no celular; só sai se a pessoa exportar o arquivo.
(()=>{'use strict';
const $=q=>document.querySelector(q),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const TIPOS=[['parado','Parado'],['andando','Andando'],['correndo','Correndo'],['carro','Carro'],['moto','Moto'],['bicicleta','Bicicleta'],['eletrico','Patinete ou bike elétrica'],['onibus','Ônibus']];
const LUGARES=[['suporte','Suporte'],['bolso','Bolso'],['mao','Mão'],['mochila','Mochila'],['mesa','Mesa']];
const HZ=50,MINIMO=13,nome=(l,k)=>(l.find(x=>x[0]===k)||['','?'])[1];
// cadência dos passos por autocorrelação da força total: devolve passos por segundo, o quanto o movimento se repete (0 a 1) e a intensidade em m/s²
function analisa(mag,hz=HZ){
  const n=mag.length;if(n<hz*2.5)return {cad:0,rep:0,rms:0};
  const media=mag.reduce((a,b)=>a+b,0)/n,x=new Float64Array(n);let e=0;for(let i=0;i<n;i++)x[i]=mag[i]-media;
  // tira a vibração fina (motor, asfalto): média móvel de 3 leituras
  for(let i=n-2;i>0;i--)x[i]=(x[i-1]+x[i]+x[i+1])/3;for(let i=0;i<n;i++)e+=x[i]*x[i];const rms=Math.sqrt(e/n);if(rms<1e-6)return {cad:0,rep:0,rms:0};
  const a=Math.floor(hz/4),b=Math.min(n>>1,Math.ceil(hz/1.1)),r=[];for(let l=a-1;l<=b+1;l++){let s=0,p=0,q=0;for(let i=l;i<n;i++){s+=x[i]*x[i-l];p+=x[i]*x[i];q+=x[i-l]*x[i-l]}r[l]=s/Math.sqrt(p*q||1)}
  const dobro=l=>{let s=0,p=0,q=0;if(l>n*.6)return 0;for(let i=l;i<n;i++){s+=x[i]*x[i-l];p+=x[i]*x[i];q+=x[i-l]*x[i-l]}return s/Math.sqrt(p*q||1)};
  let max=0;for(let l=a;l<=b;l++)if(r[l]>=r[l-1]&&r[l]>=r[l+1]&&r[l]>max)max=r[l];if(!max)return {cad:0,rep:0,rms};
  // no bolso a passada (dois passos) repete melhor que o passo: vale o primeiro pico com pelo menos metade da altura do maior
  for(let l=a;l<=b;l++)if(r[l]>=r[l-1]&&r[l]>=r[l+1]&&r[l]>=max*.5){const d=(r[l-1]-r[l+1])/(2*(r[l-1]-2*r[l]+r[l+1])||1);return {cad:hz/(l+Math.max(-.5,Math.min(.5,d))),rep:Math.max(r[l],dobro(l*2)),rms}}
  return {cad:0,rep:max,rms};
}
// palpite provisório: os limites definitivos saem das gravações
function palpite({cad,rep,rms}){if(rms<.10)return 'parado';if(rep>.5&&rms>.7&&cad>=1.3&&cad<=3.8)return cad<2.35?'andando':'correndo';return 'sem passos'}
// ---- guarda no aparelho ----
const banco=(fn,modo='readonly')=>new Promise((ok,nao)=>{const o=indexedDB.open('GaragemSensores',1);o.onupgradeneeded=()=>o.result.createObjectStore('g',{keyPath:'id'});o.onerror=()=>nao(o.error);
  o.onsuccess=()=>{const db=o.result,t=db.transaction('g',modo),r=fn(t.objectStore('g'));t.oncomplete=()=>{db.close();ok(r&&r.result)};t.onerror=t.onabort=()=>{db.close();nao(t.error)}}});
// ---- gravação ----
let S=null,ctx=null,ouve=null,aoVivo=[],ultimo=0,escolha={tipo:'andando',lugar:'bolso',min:2};
function bipe(n){if(!ctx)return;const t=ctx.currentTime+.02;for(let i=0;i<n;i++){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=n>2?660:990;g.gain.setValueAtTime(.0001,t+i*.28);g.gain.exponentialRampToValueAtTime(.5,t+i*.28+.02);g.gain.exponentialRampToValueAtTime(.0001,t+i*.28+.2);o.connect(g).connect(ctx.destination);o.start(t+i*.28);o.stop(t+i*.28+.22)}}
function movimento(e){
  const a=e.accelerationIncludingGravity;if(!a||a.x===null)return;const t=performance.now();if(t-ultimo<MINIMO)return;ultimo=t; // aparelhos entregam de 50 a 60 por segundo; só corta o que passar de ~75
  aoVivo.push([t,Math.hypot(a.x,a.y,a.z)]);while(aoVivo.length>3&&t-aoVivo[0][0]>4000)aoVivo.shift();
  if(S&&S.fase==='gravando'){const r=e.rotationRate||{};S.t.push(Math.round(t-S.t0));S.a.push(...[a.x,a.y,a.z].map(v=>Math.round(v*100)));S.g.push(...[r.alpha,r.beta,r.gamma].map(v=>Math.round((v||0)*10)))}
}
function posicao(p){
  const c=p.coords;if(!S)return;S.vel=Number.isFinite(c.speed)?c.speed*3.6:null;if(S.fase!=='gravando')return;
  if(!S.o)S.o=[c.latitude,c.longitude]; // a origem não é gravada: só a distância até ela
  S.gps.push([Math.round(performance.now()-S.t0),Number.isFinite(c.speed)?Math.round(c.speed*100)/100:null,Math.round(c.accuracy),Math.round((c.longitude-S.o[1])*111320*Math.cos(S.o[0]*Math.PI/180)*10)/10,Math.round((c.latitude-S.o[0])*110540*10)/10,Number.isFinite(c.heading)?Math.round(c.heading):null]);
}
const LIBERA='No Chrome, abra este endereço, toque no ícone ao lado dele, em Permissões, e libere "Sensores de movimento".';
async function liga(){ // devolve a mensagem de erro, ou '' se o sensor respondeu
  if(!('DeviceMotionEvent' in window))return 'Este navegador não dá acesso ao acelerômetro.';
  if(typeof DeviceMotionEvent.requestPermission==='function')try{if(await DeviceMotionEvent.requestPermission()!=='granted')return 'Acesso ao movimento negado. '+LIBERA}catch(e){return 'Não foi possível pedir acesso ao movimento.'}
  if(!ouve){ouve=movimento;addEventListener('devicemotion',ouve)}aoVivo=[];const fim=performance.now()+1800;while(performance.now()<fim){if(aoVivo.length>3)return '';await new Promise(r=>setTimeout(r,100))}
  return 'O acelerômetro não respondeu. '+LIBERA;
}
function desliga(){if(ouve){removeEventListener('devicemotion',ouve);ouve=null}}
async function tela(on){try{if(on)S.luz=await navigator.wakeLock.request('screen');else if(S&&S.luz){await S.luz.release();S.luz=null}}catch(e){}}
const oculta=()=>{if(!S||S.fase!=='gravando')return;if(document.hidden)S.saiu=performance.now();else if(S.saiu){S.pausas.push([Math.round(S.saiu-S.t0),Math.round(performance.now()-S.t0)]);S.saiu=0;tela(true)}};
async function comeca(){
  try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();ctx.resume()}catch(e){}
  const b=$('#sensIr');b.disabled=true;const erro=await liga();b.disabled=false;if(erro){desliga();return aviso(erro)}
  aviso('');S={fase:'contando',...escolha,t:[],a:[],g:[],gps:[],pausas:[],saiu:0,o:null,vel:null,t0:0,luz:null,inicio:Date.now()};tela(true);
  if(navigator.geolocation)S.gpsId=navigator.geolocation.watchPosition(posicao,()=>{},{enableHighAccuracy:true,maximumAge:0});
  document.addEventListener('visibilitychange',oculta);S.fim=performance.now()+10000;S.rel=setInterval(ritmo,250);ritmo();$('#sens').classList.add('on');$('#sensRun').hidden=false;$('#sensParar').focus({preventScroll:true});
}
function ritmo(){
  if(!S)return;const t=performance.now(),n=$('#sensNum'),x=$('#sensTxt');
  if(S.fase==='contando'){const r=Math.ceil((S.fim-t)/1000);n.textContent=Math.max(0,r);x.textContent=`Ponha o celular no lugar: ${nome(LUGARES,S.lugar).toLowerCase()}. A gravação começa sozinha.`;
    if(t>=S.fim){S.fase='gravando';S.t0=performance.now();S.fim=S.t0+S.min*60000;bipe(2)}return}
  const r=Math.max(0,S.fim-t)/1000;n.textContent=`${Math.floor(r/60)}:${String(Math.floor(r%60)).padStart(2,'0')}`;
  const v=aoVivo,taxa=v.length>1?(v.length-1)*1000/(v[v.length-1][0]-v[0][0]):HZ,k=analisa(v.map(q=>q[1]),taxa),p=palpite(k);x.textContent=`${nome(TIPOS,S.tipo)} · sensor vê: ${p}${/andando|correndo/.test(p)?` (${Math.round(k.cad*60)} passos/min)`:''} · GPS ${S.vel===null?'--':Math.round(S.vel)} km/h`;
  if(t>=S.fim)termina();
}
async function termina(){
  if(!S)return;const s=S;clearInterval(s.rel);if(s.gpsId!==undefined)navigator.geolocation.clearWatch(s.gpsId);document.removeEventListener('visibilitychange',oculta);if(s.luz)try{await s.luz.release()}catch(e){}
  desliga();S=null;$('#sensRun').hidden=true;$('#sens').classList.remove('on');bipe(3);
  if(s.fase!=='gravando'||s.t.length<HZ*10){aviso(s.fase==='gravando'?'Gravação com menos de 10 segundos: descartada.':'');return}
  const dur=s.t[s.t.length-1]/1000,mag=[];for(let i=0;i<s.a.length;i+=3)mag.push(Math.hypot(s.a[i],s.a[i+1],s.a[i+2])/100);
  const hz=s.t.length/dur,c={};let cad=[],n=0;for(let i=0;i+hz*4<=mag.length;i+=Math.round(hz*2)){const k=analisa(mag.slice(i,i+Math.round(hz*4)),hz),p=palpite(k);c[p]=(c[p]||0)+1;n++;if(/andando|correndo/.test(p))cad.push(k.cad*60)}cad.sort((a,b)=>a-b);
  const reg={id:s.inicio,v:1,tipo:s.tipo,lugar:s.lugar,dur:Math.round(dur),hz:Math.round(hz*10)/10,t:s.t,a:s.a,g:s.g,gps:s.gps,pausas:s.pausas,resumo:{visto:Object.fromEntries(Object.entries(c).map(([k,v])=>[k,Math.round(v/n*100)])),passos:cad.length?Math.round(cad[cad.length>>1]):0,max:s.gps.some(g=>g[1]!==null)?Math.round(Math.max(0,...s.gps.map(g=>g[1]||0))*3.6):null}};
  try{await banco(o=>o.put(reg),'readwrite');aviso('Gravação salva neste aparelho.')}catch(e){aviso('Não foi possível salvar: '+(e&&e.message||'sem espaço'))}
  lista();
}
// ---- tela ----
const aviso=t=>{const e=$('#sensAviso');if(e){e.textContent=t;e.hidden=!t}};
const opcoes=(l,k,campo)=>l.map(([v,n])=>`<button type="button" data-sens-${campo}="${v}" aria-pressed="${String(v)===String(k)}">${n}</button>`).join('');
async function lista(){
  const el=$('#sensLista');if(!el)return;let g=[];try{g=await banco(o=>o.getAll())||[]}catch(e){}g.sort((a,b)=>b.id-a.id);$('#sensEnviar').disabled=$('#sensBaixar').disabled=!g.length;
  el.innerHTML=g.length?g.map(r=>{const v=Object.entries(r.resumo.visto).sort((a,b)=>b[1]-a[1])[0]||['?',0];return `<li><div><strong>${esc(nome(TIPOS,r.tipo))} · ${esc(nome(LUGARES,r.lugar).toLowerCase())}</strong><small>${Math.floor(r.dur/60)} min ${r.dur%60} s · ${Math.round(r.hz)} leituras/s · visto como ${esc(v[0])} em ${v[1]}%${r.resumo.passos?` · ${r.resumo.passos} passos/min`:''}${!r.gps.length?' · sem GPS':r.resumo.max===null?'':` · máx. ${r.resumo.max} km/h`}</small></div><button type="button" class="btn small" data-sens-apaga="${r.id}" aria-label="Apagar esta gravação">Apagar</button></li>`}).join(''):'<li class="muted">Nenhuma gravação ainda.</li>';
}
async function arquivo(){const g=await banco(o=>o.getAll());return new File([JSON.stringify({formato:'garagem-sensores',v:1,ordem:{a:'x,y,z em m/s² x100',g:'alpha,beta,gamma em °/s x10',gps:'[ms, m/s, precisão m, leste m, norte m, rumo]'},gravacoes:g})],`sensores-garagem-${new Date().toISOString().slice(0,10)}.txt`,{type:'text/plain'})}
async function baixa(){const f=await arquivo(),u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);aviso('Arquivo salvo em Downloads.')}
async function envia(){try{const f=await arquivo();if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Sensores da Garagem'});return}await baixa()}catch(e){if(e.name!=='AbortError')aviso('Não foi possível compartilhar. Use Baixar.')}}
function abre(){
  let d=$('#sens');if(!d){d=document.createElement('div');d.id='sens';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Diagnóstico dos sensores');document.body.appendChild(d);d.addEventListener('click',toque);
    let seg=0;const solta=()=>{clearTimeout(seg);seg=0;const b=$('#sensParar');if(b)b.classList.remove('seg')};
    d.addEventListener('pointerdown',e=>{const b=e.target.closest('#sensParar');if(!b)return;b.classList.add('seg');seg=setTimeout(()=>{solta();termina()},1500)});for(const t of ['pointerup','pointercancel','pointerleave'])d.addEventListener(t,solta);
    d.addEventListener('keydown',e=>{if(e.target.id==='sensParar'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();termina()}else if(e.key==='Escape'&&!S)fecha()})}
  d.innerHTML=`<div class="sens-box"><header><h2>Diagnóstico dos sensores</h2><button type="button" class="btn small" data-sens-fecha>Fechar</button></header>
    <p>Grave cada atividade por 2 minutos ou mais. O app usa essas gravações para aprender a diferença entre andar, correr e estar num veículo com o <strong>seu</strong> celular.</p>
    <h3>O que você vai fazer</h3><div class="sens-op">${opcoes(TIPOS,escolha.tipo,'tipo')}</div>
    <h3>Onde o celular vai ficar</h3><div class="sens-op">${opcoes(LUGARES,escolha.lugar,'lugar')}</div>
    <h3>Duração</h3><div class="sens-op">${opcoes([[2,'2 min'],[5,'5 min'],[10,'10 min']],escolha.min,'min')}</div>
    <p class="sens-seg">Em veículo: inicie parado. A gravação começa em 10 segundos e termina sozinha, com aviso sonoro; não toque no celular dirigindo. A tela precisa ficar acesa.</p>
    <button type="button" class="btn primary" id="sensIr">Iniciar gravação</button><p id="sensAviso" role="status" hidden></p>
    <h3>Gravações neste aparelho</h3><ul id="sensLista"></ul>
    <div class="sens-fim"><button type="button" class="btn primary" id="sensEnviar" disabled>Compartilhar arquivo</button><button type="button" class="btn" id="sensBaixar" disabled>Baixar</button></div>
    <p class="muted">Nada é enviado sozinho. O arquivo leva movimento, velocidade e distâncias a partir do ponto de partida, sem o endereço nem as coordenadas.</p></div>
    <div id="sensRun" hidden><b id="sensNum">10</b><p id="sensTxt"></p><button type="button" id="sensParar"><span>Segure para parar</span></button></div>`;
  d.hidden=false;d.querySelector('[data-sens-fecha]').focus({preventScroll:true});lista();
}
function fecha(){const d=$('#sens');if(d&&!S){d.hidden=true;const b=$('[data-sens-abre]');if(b)b.focus({preventScroll:true})}}
async function toque(e){
  const b=e.target.closest('button');if(!b)return;const k=b.dataset;
  for(const c of ['tipo','lugar','min']){const n='sens'+c[0].toUpperCase()+c.slice(1);if(k[n]!==undefined){escolha[c]=c==='min'?+k[n]:k[n];b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));return}}
  if(k.sensFecha!==undefined)fecha();else if(b.id==='sensIr')comeca();else if(b.id==='sensEnviar')envia();else if(b.id==='sensBaixar')baixa();
  else if(k.sensApaga){if(b.dataset.certo){await banco(o=>o.delete(+k.sensApaga),'readwrite');lista()}else{b.dataset.certo='1';b.textContent='Apagar mesmo?';setTimeout(()=>{if(b.isConnected){delete b.dataset.certo;b.textContent='Apagar'}},4000)}}
}
document.addEventListener('click',e=>{if(e.target.closest('[data-sens-abre]'))abre()});
// ---- durante o trajeto: o celular está imóvel? (4.22.0) ----
// Limite provisório e apertado de propósito: celular apoiado, sem vibração nem giro. Na mão, no bolso ou num veículo ele não vale,
// e o app segue só com o GPS, como antes. Os limites definitivos saem das gravações do diagnóstico.
const IMOVEL_RMS=.08,IMOVEL_GIRO=2.5,IMOVEL_MS=3000,V={ouve:null,q:[],agitado:0,ultimo:0};
function vigiaMov(e){
  const a=e.accelerationIncludingGravity;if(!a||a.x===null)return;const t=performance.now();if(t-V.ultimo<MINIMO)return;
  if(t-V.ultimo>1000){V.q=[];V.agitado=t} // o sensor parou um tempo: recomeça a contar
  V.ultimo=t;const r=e.rotationRate||{};V.q.push([t,Math.hypot(a.x,a.y,a.z),Math.hypot(r.alpha||0,r.beta||0,r.gamma||0)]);while(V.q.length&&t-V.q[0][0]>1500)V.q.shift();
  if(V.q.length<10)return;const n=V.q.length,m=V.q.reduce((s,x)=>s+x[1],0)/n,rms=Math.sqrt(V.q.reduce((s,x)=>s+(x[1]-m)**2,0)/n),giro=V.q.reduce((s,x)=>s+x[2],0)/n;
  if(rms>IMOVEL_RMS||giro>IMOVEL_GIRO)V.agitado=t;
}
// liga no toque de "Iniciar" (o navegador só pede a permissão a partir de um toque) e desliga no fim do trajeto
async function vigia(on){
  if(!on){if(V.ouve){removeEventListener('devicemotion',V.ouve);V.ouve=null}return}
  if(!('DeviceMotionEvent' in window)||V.ouve)return;
  if(typeof DeviceMotionEvent.requestPermission==='function')try{if(await DeviceMotionEvent.requestPermission()!=='granted')return}catch(e){return}
  V.q=[];V.ultimo=0;V.agitado=performance.now();V.ouve=vigiaMov;addEventListener('devicemotion',V.ouve);
}
// null: sem leitura do sensor; true: imóvel há pelo menos 3 s
const imovel=()=>{const t=performance.now();return !V.ouve||!V.ultimo||t-V.ultimo>1000?null:t-V.agitado>=IMOVEL_MS};
window.GFSensores={analisa,palpite,vigia,imovel,apagaTudo:()=>banco(o=>o.clear(),'readwrite').catch(()=>{})};
})();
