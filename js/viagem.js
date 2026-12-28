// Viagem: narrador com falas gravadas, resumo falado, comandos de voz, postos e oficinas, janela da rota (Google Maps/Waze)
// e trânsito da TomTom. Carregado antes de app.js, que chama ligar() com o que o módulo usa (app.js é um bloco fechado).
window.GFViagem={ligar(A){'use strict';
const {$,esc,notify,barrado,say,VOICES,VO,navSet,rtGraph,rtRota,rtTrechos,rtNaRua,rtKm,rtM,rtList,addrFind,myPosition,routeRuns,routeSummary,fmtDur,PAGE_RENDER,emLigacao}=A;
const ta=A.ta,NAV=A.NAV;
const pref=(k,v)=>v===undefined?localStorage.getItem(k):localStorage.setItem(k,v);
const narrador=()=>pref('garagemNarr')!=='0';

// ---------- fala com a voz do aparelho (texto que muda a cada corrida) ----------
function fala(texto,tentativas=16){
  if(!ta.sound||emLigacao())return;
  if(VO.until>Date.now()&&tentativas>0){setTimeout(()=>fala(texto,tentativas-1),500);return}
  const S=window.speechSynthesis,v=S&&S.getVoices().find(v=>/^pt/i.test(v.lang)&&v.localService);if(!v)return;
  const u=new SpeechSynthesisUtterance(texto);u.voice=v;u.lang=v.lang;u.rate=1.05;S.speak(u);
}

// ---------- narrador (falas gravadas) ----------
const NARR=['valendo','km5','km10','moedas50','moedas100','tolerancia','limpo','parado','recorde'];
for(const n of NARR)VOICES['narr_'+n]=['narr/'+n];
let N=null;
const narra=k=>narrador()&&say('narr_'+k,1.2);
function passo(){
  if(ta.state!=='running'){N=null;return}
  const agora=Date.now();
  if(!N)N={t0:agora,feitas:new Set(),over:0,limpoDesde:agora,paradoDesde:0,andou:false,paradoFalou:0};
  const uma=(k,cond)=>{if(cond&&!N.feitas.has(k)&&narra(k))N.feitas.add(k)};
  const km=(ta.gps&&ta.gps.meters||0)/1000,v=ta.speed;
  uma('valendo',agora-N.t0>3000&&agora-N.t0<20000);
  uma('km5',km>=5&&km<9);uma('km10',km>=10);
  uma('moedas50',ta.coins>=50&&ta.coins<100);uma('moedas100',ta.coins>=100);
  uma('tolerancia',ta.tol>=.5&&ta.tol<.75);
  if(ta.overSec>N.over){N.over=ta.overSec;N.limpoDesde=agora}
  uma('limpo',agora-N.limpoDesde>=300000&&km>=2);
  if(v>15){N.andou=true;N.paradoDesde=0}
  else if(v<3&&N.andou){if(!N.paradoDesde)N.paradoDesde=agora;else if(agora-N.paradoDesde>90000&&agora-N.paradoFalou>600000&&narra('parado'))N.paradoFalou=agora}
}
setInterval(passo,1000);

// ---------- resumo falado ----------
function duracao(ms){const s=Math.round(ms/1000),h=Math.floor(s/3600),m=Math.floor(s/60)%60;return [h&&`${h} hora${h>1?'s':''}`,m&&`${m} minuto${m>1?'s':''}`,!h&&`${s%60} segundos`].filter(Boolean).join(' e ')}
function encerrou(p){
  const km=p.gpsKm?` ${String(p.gpsKm).replace('.',',')} quilômetros.`:'';
  const texto=`Trajeto de ${duracao(p.durationMs)}.${km}`;
  setTimeout(()=>fala(texto),1500);return texto;
}
function salvou(run){return ''; // Safe: sem anúncio de recorde de tempo
  const outros=routeRuns(run.from,run.to).filter(r=>r.id!==run.id),s=outros.length&&routeSummary(outros);
  if(!s)return '';
  const d=run.durationMs-s.best.durationMs;
  if(d<0){if(!narra('recorde'))fala('Novo recorde!');return 'recorde'}
  const texto=`${duracao(d)} acima do recorde.`;fala(texto);return texto;
}

// ---------- rota até um ponto ----------
const posicao=async()=>ta.lastFix&&Date.now()-(ta.speedAt||0)<15000?[ta.lastFix.lat,ta.lastFix.lon]:await myPosition();
let calculando=false;
async function rotaAte(to,nome,rua){
  if(calculando)return false;if(ta.state==='idle'&&barrado('Rota'))return false;calculando=true;
  try{
    const from=await posicao();if(!from)throw new Error('Sem a sua posição.');
    const g=await rtGraph([from,to],90);if(!rtTrechos(g,from).length)throw new Error('Não há rua gravada perto de você.');
    const path=rtRota(g,from,rua?rtNaRua(g,to,rua):to,ta.speed>=8?ta.head:NaN);if(!path||path.length<2)throw new Error('Não achei caminho até lá.');
    const line=[from,...path];navSet({id:'voz'+Date.now(),name:nome.slice(0,30),addr:nome.slice(0,80),km:Math.round(rtKm(line)*10)/10,line});
    return true;
  }catch(e){notify(e.message||'Não foi possível calcular a rota.');return false}
  finally{calculando=false}
}

// ---------- postos, oficinas e borracharias ----------
const TIPOS={p:['Postos','⛽','#e8590c'],o:['Oficinas','🔧','#1c7ed6'],b:['Borracharias','🛞','#2b8a3e']};
let POI=null;
async function carregaPostos(){
  if(POI)return POI;
  const url='postos/sp.json',c=await caches.open('garagem-vias-postos');let r=await c.match(url);
  if(!r){r=await fetch(url);if(!r.ok)throw Error('postos');await c.put(url,r.clone())}
  return POI=await r.json();
}
const perto=(t,aqui,n)=>POI[t].map(x=>({nome:x[2],p:[x[0],x[1]],m:(x[0]-aqui[0])**2+(x[1]-aqui[1])**2})).sort((a,b)=>a.m-b.m).slice(0,n).map(x=>({...x,m:rtM(aqui,x.p)}));
let camada=null;
function desenhaPostos(){
  if(camada){camada.remove();camada=null}
  if(!ta.map||!POI||pref('garagemPostos')!=='1'||ta.map.getZoom()<13)return;
  const L=window.L,b=ta.map.getBounds().pad(.1);camada=L.layerGroup().addTo(ta.map);
  for(const t in TIPOS){let n=0;for(const x of POI[t]){
    if(x[0]<b.getSouth()||x[0]>b.getNorth()||x[1]<b.getWest()||x[1]>b.getEast())continue;
    const el=document.createElement('div');el.className='gv-poi';el.style.background=TIPOS[t][2];el.textContent=TIPOS[t][1];el.title=x[2];
    L.marker([x[0],x[1]],{icon:L.divIcon({className:'gh-icon',html:el,iconSize:[26,26],iconAnchor:[13,13]}),keyboard:false,zIndexOffset:-500}).bindPopup(esc(x[2])).addTo(camada);
    if(++n>=25)break;
  }}
}
let mapaLigado=null,ultimoDesenho='';
setInterval(()=>{ // o mapa do cronômetro é recriado: confere e redesenha quando a vista muda
  if(!ta.map||pref('garagemPostos')!=='1'){ultimoDesenho='';if(camada&&pref('garagemPostos')!=='1'){camada.remove();camada=null}return}
  if(!POI){carregaPostos().catch(()=>{});return}
  const c=ta.map.getCenter(),k=`${ta.map.getZoom()|0}|${c.lat.toFixed(3)}|${c.lng.toFixed(3)}`;
  if(mapaLigado!==ta.map||k!==ultimoDesenho){mapaLigado=ta.map;ultimoDesenho=k;desenhaPostos()}
},2000);
let proximos=[];
async function folhaPostos(){
  const b=$('#taBoardSheet');
  b.innerHTML='<div class="sheet mu-sheet"><h2>Postos e oficinas</h2><p class="lp-note">Lista gravada no aparelho (Overture Maps, estado de São Paulo, dez/2026): confirme se o lugar ainda funciona.</p><div data-gv-lista>Carregando…</div><div class="actions"><button type="button" class="btn" data-gv="camada"></button> <button type="button" class="btn" data-board-close>Fechar</button></div></div>';
  b.classList.add('open');
  const bt=b.querySelector('[data-gv="camada"]'),rotulo=()=>bt.textContent=pref('garagemPostos')==='1'?'Esconder do mapa':'Mostrar no mapa';rotulo();bt.addEventListener('click',()=>{pref('garagemPostos',pref('garagemPostos')==='1'?'0':'1');rotulo();ultimoDesenho=''});
  const el=b.querySelector('[data-gv-lista]');
  try{
    await carregaPostos();const aqui=await posicao();if(!aqui){el.textContent='Libere a localização para ver os mais próximos.';return}
    proximos=[];
    el.innerHTML=Object.keys(TIPOS).map(t=>`<h3>${TIPOS[t][1]} ${TIPOS[t][0]}</h3><ul class="rt-list">${perto(t,aqui,4).map(x=>{const i=proximos.push(x)-1;return `<li><div><b>${esc(x.nome)}</b><small>a ${x.m<1000?Math.round(x.m)+' m':(x.m/1000).toFixed(1).replace('.',',')+' km'} em linha reta</small></div><button type="button" class="btn small primary" data-gv="ir" data-i="${i}">Rota</button></li>`}).join('')}</ul>`).join('');
  }catch(e){el.textContent='Não foi possível abrir a lista. Conecte à internet uma vez para gravá-la.'}
}

// ---------- trânsito (TomTom), com a chave do próprio usuário ----------
const chave=()=>(pref('garagemTomTom')||'').trim();
let trafego=null,linhas=null,linhasMapa=null,ultimaRota=null,ultimaVez=0;
async function consultaTransito(r){
  const k=chave();if(!k||!r)return null;
  const passo_=Math.max(1,Math.ceil(r.line.length/600)),pts=r.line.filter((_,i)=>i%passo_===0||i===r.line.length-1);
  const ll=p=>`${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  const res=await fetch(`https://api.tomtom.com/routing/1/calculateRoute/${ll(pts[0])}:${ll(pts[pts.length-1])}/json?key=${encodeURIComponent(k)}&traffic=true&travelMode=car&sectionType=traffic&computeTravelTimeFor=all`,
    {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({supportingPoints:pts.map(p=>({latitude:p[0],longitude:p[1]}))}),credentials:'omit',referrerPolicy:'no-referrer'});
  if(res.status===401||res.status===403)throw new Error('A TomTom recusou a chave.');
  if(!res.ok)throw new Error('A TomTom não respondeu ('+res.status+').');
  const j=await res.json(),rota=j.routes&&j.routes[0];if(!rota)throw new Error('A TomTom não devolveu a rota.');
  const todos=(rota.legs||[]).flatMap(l=>l.points||[]).map(p=>[p.latitude,p.longitude]);
  return {min:Math.round(rota.summary.travelTimeInSeconds/60),atraso:Math.round((rota.summary.trafficDelayInSeconds||0)/60),
    trechos:(rota.sections||[]).filter(s=>s.sectionType==='TRAFFIC').map(s=>({tipo:s.simpleCategory,linha:todos.slice(s.startPointIndex,s.endPointIndex+1)}))};
}
const textoTransito=t=>`Com o trânsito de agora: ${t.min} min${t.atraso>0?` (${t.atraso} min de atraso)`:', sem atraso'}`;
function desenhaTransito(){
  if(linhas){linhas.remove();linhas=null}
  if(!ta.map||!trafego||!NAV.r)return;const L=window.L;linhas=L.layerGroup().addTo(ta.map);linhasMapa=ta.map;
  for(const s of trafego.trechos)if(s.linha.length>1)L.polyline(s.linha,{color:s.tipo==='ROAD_CLOSURE'?'#111':'#e03131',weight:7,opacity:.9,interactive:false,renderer:ta.map.egSvg||(ta.map.egSvg=L.svg())}).addTo(linhas);
}
async function atualizaTransito(forca){
  const r=NAV.r;
  if(!r){if(trafego){trafego=null;desenhaTransito()}ultimaRota=null;return}
  if(!chave()||document.hidden)return;
  // automático: a cada 3 min na mesma rota, e no máximo uma vez por minuto quando ela é recalculada (poupa a cota gratuita)
  if(!forca&&Date.now()-ultimaVez<(r===ultimaRota?180000:60000)){if(ta.map!==linhasMapa)desenhaTransito();return}
  ultimaRota=r;ultimaVez=Date.now();
  try{const t=await consultaTransito(r);if(NAV.r!==r)return;trafego=t;desenhaTransito();const el=document.querySelector('[data-gv-transito]');if(el)el.textContent=textoTransito(t)}
  catch(e){const el=document.querySelector('[data-gv-transito]');if(el)el.textContent=e.message||'Sem trânsito agora.'}
}
setInterval(()=>atualizaTransito(false),5000);

// ---------- janela da rota: Google Maps embutido e botões para Waze e Google Maps ----------
function janelaRota(r){
  document.querySelector('.gv-rota')?.remove();
  if(!r||!r.line||r.line.length<2)return;
  const a=r.line[0],z=r.line[r.line.length-1],p=x=>`${x[0].toFixed(5)},${x[1].toFixed(5)}`;
  const d=document.createElement('div');d.className='gv-rota';d.setAttribute('role','dialog');d.setAttribute('aria-label','Rota no mapa');
  d.innerHTML=`<div class="gv-caixa"><h2>${esc(r.name||'Rota')}</h2>${navigator.onLine?`<iframe title="Trajeto no Google Maps" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups" src="https://maps.google.com/maps?saddr=${p(a)}&daddr=${p(z)}&output=embed&hl=pt-BR"></iframe><small>O Google pode sugerir um caminho diferente do traçado do app.</small>`:'<p>Sem internet: o mapa do Google não abre agora. O traçado continua no mapa do app.</p>'}<p data-gv-transito>${chave()?'Consultando o trânsito…':''}</p><div class="gv-botoes"><a class="btn primary" target="_blank" rel="noopener noreferrer" href="https://waze.com/ul?ll=${p(z)}&navigate=yes">Abrir no Waze</a><a class="btn primary" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${p(z)}&travelmode=driving">Abrir no Google Maps</a><button type="button" class="btn" data-gv="fechar">Fechar</button></div></div>`;
  (document.querySelector('.ta-stage')||document.body).appendChild(d); // dentro da tela do cronômetro, para girar junto com ela
  atualizaTransito(true);
}

// ---------- comandos de voz ----------
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let rec=null,espera=2000,naoAntes=0,religa=0;
const limpa=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
// devolve o que foi entendido; a palavra "garagem" no começo evita que conversa ou música disparem um comando
async function comando(frase){
  const t=limpa(frase),m=t.match(/(?:^| )garagem (.+)$/);if(!m)return '';
  const c=m[1];let x;
  if((x=c.match(/^(?:navegar|navega|ir|vamos|rota)(?: para| pra| ate)?(?: o| a)? (.+)$/))){
    const alvo=x[1];
    if(/^posto/.test(alvo))return comando('garagem posto');
    const salva=rtList().find(r=>limpa(r.name)===alvo)||rtList().find(r=>limpa(r.name).includes(alvo));
    if(salva){const ok=await rotaAte(salva.line[salva.line.length-1],salva.name);if(ok)fala(`Rota para ${salva.name}.`);return ok?'rota salva':'falhou'}
    const hit=(await addrFind(alvo,await posicao()).catch(()=>[]))[0];
    if(!hit){fala('Não achei esse destino.');return 'nada'}
    const ok=await rotaAte(hit.to,hit.name,hit.rua);if(ok)fala(`Rota para ${hit.name}.`);return ok?'rota endereço':'falhou';
  }
  if((x=c.match(/^(?:posto|oficina|borracharia)/))){
    const tipo={posto:'p',oficina:'o',borracharia:'b'}[x[0]];
    try{await carregaPostos();const aqui=await posicao(),alvo=aqui&&perto(tipo,aqui,1)[0];if(!alvo)throw 0;const ok=await rotaAte(alvo.p,alvo.nome);if(ok)fala(`Rota para ${alvo.nome}.`);return ok?x[0]:'falhou'}
    catch(e){fala('Não consegui a lista de lugares.');return 'falhou'}
  }
  if(/^cancel\w* (?:a )?rota/.test(c)){navSet(null);fala('Rota cancelada.');return 'cancelar'}
  if(/quanto falta/.test(c)){fala(NAV.r?`Faltam ${(NAV.left/1000).toFixed(1).replace('.',',')} quilômetros.`:'Não há rota.');return 'falta'}
  if(/velocidade/.test(c)){fala(Number.isFinite(ta.speed)?`${Math.round(ta.speed)} quilômetros por hora.`:'Sem sinal de velocidade.');return 'velocidade'}
  if(/que horas|horas sao/.test(c)){const d=new Date();fala(`São ${d.getHours()} e ${d.getMinutes()}.`);return 'horas'}
  if(/moedas/.test(c)){fala(`${Math.floor(ta.coins||0)} moedas nesta corrida.`);return 'moedas'}
  if(/parar? de (?:ouvir|escutar)/.test(c)){pref('garagemVoz','0');escuta(false);fala('Parei de ouvir.');return 'parar'}
  fala('Não entendi.');return 'não entendi';
}
function escuta(ligar){
  if(!ligar){const r=rec;rec=null;if(r){r.onend=null;try{r.abort()}catch(e){}}botaoVoz();return}
  if(rec||!SR)return;
  clearTimeout(religa);
  const r=rec=new SR();r.lang='pt-BR';r.continuous=true;r.interimResults=false;
  r.onresult=e=>{espera=2000;for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)comando(e.results[i][0].transcript).catch(()=>{})};
  r.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){pref('garagemVoz','0');escuta(false);notify('Libere o microfone para usar os comandos de voz.')}
    else if(e.error!=='no-speech'&&e.error!=='aborted'){naoAntes=Date.now()+espera;espera=Math.min(60000,espera*2)}}; // silêncio não é falha
  r.onend=()=>{if(rec!==r)return;rec=null;botaoVoz();clearTimeout(religa);religa=setTimeout(vigiaVoz,300)};
  try{r.start()}catch(e){rec=null}
  botaoVoz();
}
// escuta só durante a corrida, e nunca durante uma ligação (o microfone é da ligação)
function vigiaVoz(){const quer=pref('garagemVoz')==='1'&&ta.state==='running'&&!emLigacao()&&!document.hidden&&navigator.onLine;if(quer&&!rec&&Date.now()>=naoAntes)escuta(true);else if(!quer&&rec)escuta(false);botaoVoz()}
setInterval(vigiaVoz,2000);

// ---------- botões no cronômetro e ajustes ----------
function botaoVoz(){const b=$('#gvVoz small');if(b){const t=pref('garagemVoz')!=='1'?'desligado':!navigator.onLine?'sem internet':rec?'ouvindo':'na corrida';if(b.textContent!==t)b.textContent=t}}
const rotas=$('#taRouteBtn');
if(rotas){
  const cria=(id,icone,nome)=>{const b=document.createElement('button');b.type='button';b.className='ta-switch plain';b.id=id;b.innerHTML=`<span aria-hidden="true">${icone}</span><span>${nome} <small></small></span>`;rotas.after(b);return b};
  if(SR)cria('gvVoz','🎙️','Voz').addEventListener('click',()=>{const liga=pref('garagemVoz')!=='1';pref('garagemVoz',liga?'1':'0');if(liga){notify('Durante a corrida, diga "garagem" e o comando. Ex.: "garagem, navegar para casa".');escuta(true)}else escuta(false);botaoVoz()});
  cria('gvPostos','⛽','Postos').addEventListener('click',folhaPostos);
  botaoVoz();
}
function renderAjustes(){
  const page=document.getElementById('page-settings');if(!page||document.getElementById('gvAjustes'))return;
  const c=document.createElement('div');c.className='card';c.style.marginTop='18px';
  c.innerHTML=`<div class="cardhead"><h3>Narrador e trânsito</h3></div><div id="gvAjustes"><div class="field"><label><input type="checkbox" id="gvNarr" ${narrador()?'checked':''}> Narrador durante a corrida</label></div><div class="field"><label for="gvChave">Chave da TomTom (trânsito na rota)</label><input id="gvChave" type="password" autocomplete="off" value="${esc(chave())}"><small>Crie uma conta gratuita em developer.tomtom.com, copie a "API key" e cole aqui. Ela fica só neste aparelho e não entra no backup. Com a chave salva, o traçado da rota é enviado à TomTom.</small></div><button type="button" class="btn primary" data-gv="chave">Salvar chave</button></div>`;
  page.appendChild(c);
}
const antes=PAGE_RENDER.settings;PAGE_RENDER.settings=()=>{antes();renderAjustes()};
document.addEventListener('change',e=>{if(e.target.id==='gvNarr')pref('garagemNarr',e.target.checked?'1':'0')});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-gv]');if(!b)return;
  if(b.dataset.gv==='fechar')b.closest('.gv-rota').remove();
  else if(b.dataset.gv==='chave'){pref('garagemTomTom',$('#gvChave').value.trim());ultimaRota=null;notify(chave()?'Chave salva neste aparelho.':'Chave removida.')}
  else if(b.dataset.gv==='ir'){const x=proximos[Number(b.dataset.i)];$('#taBoardSheet').classList.remove('open');if(x&&await rotaAte(x.p,x.nome))janelaRota(NAV.r)}
});
Object.assign(window.GFViagem,{comando,janelaRota,encerrou,salvou,passo,consultaTransito,carregaPostos,rotaAte,atualizaTransito});
}};
