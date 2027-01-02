// 4.62.0: replay completo. Repassa o que foi registrado na corrida (moedas, chaves, vozes, linha de cura, multa e os
// efeitos comprados), com música, câmera à escolha (2D ou 3D) e velocidade até a viagem inteira em 3 minutos.
window.GFReplay=(()=>{'use strict';
const MUSICAS=[['','Sem música'],['audio/tema-menu.mp3','Tema do menu'],['audio/tema-menu-2.mp3','Tema do menu 2'],['audio/tema-noite-1.mp3','Noite 1'],['audio/tema-noite-2.mp3','Noite 2'],['audio/tema-madrugada.mp3','Madrugada'],['audio/tema-chefe.mp3','Chefe'],['audio/tema-natal-dia.mp3','Natal'],['audio/tema-anonovo-dia.mp3','Ano Novo']];
const CAMS=[['seguir','🎥 Seguindo'],['geral','🗺️ Visão geral'],['livre','✋ Livre']],CAMS3D=['normal','atras','pista','alta','perseguicao','navegacao','cima','aerea'],NOMES3D={normal:'Normal',atras:'Atrás',pista:'Pista',alta:'Alta',perseguicao:'Perseguição',navegacao:'Navegação',cima:'De cima',aerea:'Aérea'};
let S=null;
const nota=(f,t0,d,ctx)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='square';o.frequency.value=f;g.gain.setValueAtTime(.12,ctx.currentTime+t0);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+t0+d);o.connect(g);g.connect(ctx.destination);o.start(ctx.currentTime+t0);o.stop(ctx.currentTime+t0+d)};
function som(){try{const c=S.ctx||(S.ctx=new(window.AudioContext||window.webkitAudioContext)());c.resume();nota(988,0,.09,c);nota(1319,.08,.3,c)}catch(e){}}
function fala(url){if(S.RP.rate>4)return;S.voz?.pause();S.voz=new Audio(url);S.voz.volume=.9;S.voz.play().catch(()=>{})} // acima de 4x as falas se atropelam: ficam só os avisos na tela
function aviso(t){const d=document.createElement('div');d.className='rp-toast';d.textContent=t;S.avisos.appendChild(d);while(S.avisos.children.length>3)S.avisos.firstChild.remove();setTimeout(()=>d.remove(),2600)}
function evento(e){
  const [,k,a,b]=e;
  if(k==='m'){aviso(`🪙 +${a}`);som()}
  else if(k==='c'){aviso('🔑 Chave encontrada!');som()}
  else if(k==='h')aviso('💚 Linha de cura');
  else if(k==='x')aviso(a?'⚠️ Advertência de velocidade':'🚨 Multa por velocidade');
  else if(k==='v')fala(`audio/${a}.mp3`);
  else if(k==='f'){if(Number.isFinite(e[4]))transito(e);else aviso(`🗣️ ${b||'Motorista ao lado'}`);if(a)fala(a)}
}
const icone=(RP,lat,lon,el,tam,ancora=[tam/2,tam/2],z=-900)=>window.L.marker([lat,lon],{icon:window.L.divIcon({className:'gh-icon',html:el,iconSize:[tam,tam],iconAnchor:ancora}),interactive:false,keyboard:false,zIndexOffset:z}).addTo(RP.map);
// moedas e chaves que ainda vão ser coletadas ficam no mapa e somem na coleta
function objetos(RP,t){
  const ate=t+Math.max(60,RP.rate*8);
  S.log.forEach((e,i)=>{
    const [quando,k]=e,p=k==='m'?[e[3],e[4]]:k==='c'?[e[2],e[3]]:null;if(!p||!Number.isFinite(p[0]))return;
    const ver=quando>t&&quando<=ate,mk=S.obj.get(i);
    if(ver&&!mk){const el=document.createElement('div');if(k==='m'){el.className=`coin c${Number(e[2])||5}`;el.innerHTML=`<b>${Number(e[2])||5}</b>`}else{el.className='chave-mapa';el.innerHTML='<i class="chave-anim"></i>'}S.obj.set(i,icone(RP,p[0],p[1],el,k==='m'?30:40))}
    else if(!ver&&mk){mk.remove();S.obj.delete(i)}
  });
}
// o carro que falou reaparece onde estava e segue adiante enquanto o balão está na tela
function transito(e){
  const [,,,nome,lat,lon,m,c]=e;if(!Number.isFinite(lat)||!S.deps.carro)return;const RP=S.RP,x=S.deps.carro(m,c),el=document.createElement('div');
  el.className='tf rp-tf';el.style.setProperty('--gc',x.cor);el.innerHTML=`<div class="gh-car">${x.svg}</div><b class="tf-say"></b>`;el.querySelector('.tf-say').textContent=nome||'';
  const rumo=(S.eu?.head||0)*Math.PI/180,mk=icone(RP,lat,lon,el,44,[-10,22],6000),t0=performance.now();el.querySelector('.gh-car').style.transform=`rotate(${S.eu?.head||0}deg)`;S.carros.add(mk);
  const anda=agora=>{if(!S||S.RP!==RP||!S.carros.has(mk))return;const d=(agora-t0)/1000;if(d>3.5){mk.remove();S.carros.delete(mk);return}const metros=d*14;mk.setLatLng([lat+Math.cos(rumo)*metros/111320,lon+Math.sin(rumo)*metros/(111320*Math.cos(lat*Math.PI/180))]);requestAnimationFrame(anda)};
  requestAnimationFrame(anda);
}
function montar(RP,deps){
  const run=RP.run,log=Array.isArray(run.log)?run.log:[],bar=RP.el.querySelector('.rp-bar'),box=RP.el.querySelector('.rp-mapbox');
  S={obj:new Map(),carros:new Set(),RP,deps,log,base:RP.base,i:0,t:0,cam:'seguir',v3:null,cam3:0,musica:null,voz:null,ctx:null};
  RP.el.querySelector('.rp-rates').insertAdjacentHTML('beforeend','<button type="button" class="btn small" data-rp-rate="tres" aria-pressed="false">Tudo em 3 min</button>');
  bar.insertAdjacentHTML('beforeend',`<div class="rp-row rp-extra"><button type="button" class="btn small" data-rpx="cam">${CAMS[0][1]}</button><button type="button" class="btn small" data-rpx="3d" aria-pressed="false">3D</button><button type="button" class="btn small" data-rpx="cam3" hidden>Ângulo: Normal</button><label>🎵 <select data-rpx-musica aria-label="Música do replay">${MUSICAS.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select></label><button type="button" class="btn small" data-rpx="minha">Minha música</button></div>`);
  if(!log.length)bar.insertAdjacentHTML('beforeend','<small>Esta corrida é anterior ao registro de eventos: aparecem o percurso, a velocidade e os efeitos do carro.</small>');
  box.insertAdjacentHTML('beforeend','<div class="rp-avisos" aria-live="off"></div><div class="rp-moedas" hidden></div>');
  S.avisos=box.querySelector('.rp-avisos');S.moedas=box.querySelector('.rp-moedas');
  bar.querySelector('[data-rp-rate="tres"]').addEventListener('click',ev=>{ev.stopPropagation();RP.rate=Math.max(1,RP.total/180);RP.el.querySelectorAll('[data-rp-rate]').forEach(x=>x.setAttribute('aria-pressed',x===ev.currentTarget))});
  bar.querySelector('.rp-extra').addEventListener('click',ev=>{
    const b=ev.target.closest('[data-rpx]');if(!b)return;const k=b.dataset.rpx;
    if(k==='cam')camera(CAMS[(CAMS.findIndex(x=>x[0]===S.cam)+1)%CAMS.length][0]);
    else if(k==='3d')alterna3d(b);
    else if(k==='cam3'){S.cam3=(S.cam3+1)%CAMS3D.length;b.textContent=`Ângulo: ${NOMES3D[CAMS3D[S.cam3]]}`;camera('seguir')}
    else if(k==='minha'){S.musica?.pause();bar.querySelector('[data-rpx-musica]').value='';deps.minhaMusica()}
  });
  bar.querySelector('[data-rpx-musica]').addEventListener('change',ev=>{S.musica?.pause();S.musica=null;if(ev.target.value){S.musica=new Audio(ev.target.value);S.musica.loop=true;S.musica.volume=.5;S.musica.play().catch(()=>{})}});
  RP.map.on('dragstart',()=>camera('livre'));
  RP.map.setView([RP.track[0][0],RP.track[0][1]],17,{animate:false}); // começa seguindo de perto
}
function camera(c){
  if(!S)return;S.cam=c;const RP=S.RP;RP.el.querySelector('[data-rpx="cam"]').textContent=CAMS.find(x=>x[0]===c)[1];
  if(c==='geral')RP.map.fitBounds(window.L.latLngBounds(RP.track.map(p=>[p[0],p[1]])),{padding:[30,30],maxZoom:17,animate:false});
  else if(c==='seguir'&&S.eu)RP.map.setView([S.eu.lat,S.eu.lon],Math.max(RP.map.getZoom(),16),{animate:false});
}
function alterna3d(b){
  const RP=S.RP;
  if(S.v3){S.v3.stop();S.v3=null;RP.em3d=false;S.base?.pause?.(false);RP.el.querySelector('.rp-mapbox').removeAttribute('data-view')}
  else if(window.GF3D&&window.maplibregl&&window.GFMap.temGL()){
    S.v3=window.GF3D.start(window.L,RP.map,{host:RP.el.querySelector('.rp-map'),night:S.deps.noite(),fps:60,neon:localStorage.getItem('garagemTaView')==='neon', // 4.65.0: com a vista Neon escolhida no cronômetro, o replay também abre em Neon
      painel:()=>({lim:S?.eu?.lim||0,tempo:RP.el.querySelector('.rp-time')?.textContent.split(' / ')[0]||''}),
      state:()=>({pos:S.eu?[S.eu.lat,S.eu.lon]:null,follow:S.cam==='seguir',geral:S.cam==='geral',head:S.eu?.head||0,speed:S.eu?.kmh||0,cam:CAMS3D[S.cam3],tex:true,fps:false,sinaisVer:0,sinais:()=>[],parado:!RP.playing,girado:false}),
      onLivre:()=>camera('livre'),onVolta:()=>camera('seguir'),
      onReady:()=>{if(!S)return;RP.el.querySelector('.rp-mapbox').dataset.view='3d';RP.em3d=true;S.base?.pause?.(true)},
      onFail:()=>{if(S){S.v3=null;S.deps.notify('A vista 3D não abriu neste aparelho.')}}});
  }else{S.deps.notify('Este aparelho não abre a vista 3D.');return}
  b.setAttribute('aria-pressed',String(!!S.v3));RP.el.querySelector('[data-rpx="cam3"]').hidden=!S.v3;
}
// chamado a cada quadro do replay, com a posição do seu carro
function quadro(RP,eu,carro){
  if(!S||S.RP!==RP)return;S.eu=eu;const t=RP.t,n=Math.floor(Date.now()/250),J=window.GFJogo,look=RP.run.look;
  if(look&&J?.veste){J.veste(carro,look,n);const q=look.rastro&&J.quadro(look.rastro,n);if(q?.cor&&RP.done.options.color!==q.cor)RP.done.setStyle({color:q.cor})}
  if(t<S.t||t-S.t>Math.max(3,RP.rate)){S.i=S.log.findIndex(e=>e[0]>t);if(S.i<0)S.i=S.log.length} // pulou na barra: não despeja os eventos do meio
  else while(S.i<S.log.length&&S.log[S.i][0]<=t){if(RP.playing)evento(S.log[S.i]);S.i++}
  S.t=t;objetos(RP,t);
  const m=S.log.reduce((s,e)=>e[1]==='m'&&e[0]<=t?s+e[2]:s,0);S.moedas.hidden=!S.log.length;S.moedas.textContent=`🪙 ${m}`;
  if(S.musica){if(RP.playing&&S.musica.paused&&t<RP.total)S.musica.play().catch(()=>{});else if(!RP.playing&&!S.musica.paused&&t>=RP.total)S.musica.pause()}
  if(S.cam==='seguir'&&!S.v3&&RP.playing){const p=RP.map.latLngToContainerPoint([eu.lat,eu.lon]),z=RP.map.getSize();if(Math.abs(p.x-z.x/2)>z.x*.15||Math.abs(p.y-z.y/2)>z.y*.15)RP.map.panTo([eu.lat,eu.lon],{animate:false})}
  else if(S.v3&&S.cam==='seguir'&&Date.now()-(S.panEm||0)>1000){S.panEm=Date.now();RP.map.panTo([eu.lat,eu.lon],{animate:false})} // 4.64.0: a câmera 3D segue o carro sozinha; mexer no mapa plano a cada quadro derrubava os quadros
}
function fechar(){if(!S)return;S.RP.em3d=false;S.musica?.pause();S.voz?.pause();try{S.v3?.stop();S.ctx?.close()}catch(e){}S=null}
return {montar,quadro,fechar};
})();
