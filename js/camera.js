// Câmera veicular (só no main): grava junto com o trajeto, com velocidade, limite e hora por cima. Sem som.
// O vídeo nunca sai do aparelho: vai para os downloads e os últimos trechos ficam também no app (botão "Vídeos").
(()=>{'use strict';
// 4.60.0: ligada de novo, com a imagem visível na tela.
const ATIVA=true;
const PREF='garagemCam',TRECHO=180000,GUARDAR=6,L=960,A=540,FPS=20,BANCO='GaragemVideos';
const $=s=>document.querySelector(s);
const aviso=t=>window.GFTrajeto?.aviso?.(t);
const ligada=()=>localStorage.getItem(PREF)==='1';
let cam=null,abrindo=false; // cam: {tras,frente,tela,rec,desenho,troca}

const video=s=>{const v=document.createElement('video');v.muted=true;v.playsInline=true;v.srcObject=s;v.play().catch(()=>{});return v};
const soltar=v=>{v?.srcObject?.getTracks().forEach(t=>t.stop())};
const pedir=lado=>navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:lado},width:{ideal:lado==='environment'?1280:640},frameRate:{ideal:FPS,max:24}}});
const viva=v=>{const t=v?.srcObject?.getVideoTracks()[0];return !!t&&t.readyState==='live'&&!t.muted};
const espera=ms=>new Promise(r=>setTimeout(r,ms));

// tenta as duas câmeras; no Android é comum a segunda derrubar a primeira: aí fica só a traseira, e o motorista é avisado
async function abrir(){
  const tras=video(await pedir('environment'));let frente=null;
  try{
    frente=video(await pedir('user'));await espera(1500);
    const a=tras.srcObject.getVideoTracks()[0],b=frente.srcObject.getVideoTracks()[0],mesma=a.getSettings().deviceId&&a.getSettings().deviceId===b.getSettings().deviceId;
    if(!viva(tras)||!viva(frente)||mesma)throw new Error('uma câmera por vez');
    return {tras,frente};
  }catch(e){
    soltar(frente);if(!viva(tras)){soltar(tras);await espera(400);return {tras:video(await pedir('environment')),frente:null}}
    return {tras,frente:null};
  }
}

function desenhar(){
  const {tras,frente,tela}=cam,c=tela.getContext('2d');
  c.fillStyle='#000';c.fillRect(0,0,L,A);
  const cobre=(v,x,y,w,h)=>{const vw=v.videoWidth,vh=v.videoHeight;if(!vw)return;const k=Math.max(w/vw,h/vh),sw=w/k,sh=h/k;c.drawImage(v,(vw-sw)/2,(vh-sh)/2,sw,sh,x,y,w,h)};
  cobre(tras,0,0,L,A);
  if(frente){c.fillStyle='#fff';c.fillRect(L-254,A-148,244,139);cobre(frente,L-252,A-146,240,135)}
  const d=window.GFTrajeto?.dados?.()||{};
  c.fillStyle='rgba(0,0,0,.55)';c.fillRect(0,0,L,44);c.fillStyle='#fff';c.font='600 24px sans-serif';c.textBaseline='middle';
  c.textAlign='left';c.fillText(new Date().toLocaleString('pt-BR'),14,23);
  c.textAlign='center';c.fillStyle=d.limite&&d.kmh>d.limite?'#ff5a4f':'#fff';c.fillText(`${Number.isFinite(d.kmh)?Math.round(d.kmh):'--'} km/h${d.limite?` · limite ${d.limite}`:''}`,L/2,23);
  c.fillStyle='#fff';c.textAlign='right';c.fillText(d.tempo||'',L-14,23);
}

const banco=()=>new Promise((ok,no)=>{const o=indexedDB.open(BANCO,1);o.onupgradeneeded=()=>o.result.createObjectStore('v',{keyPath:'id'});o.onsuccess=()=>ok(o.result);o.onerror=()=>no(o.error)});
const tx=async(modo,f)=>{const db=await banco();return new Promise((ok,no)=>{const t=db.transaction('v',modo),r=f(t.objectStore('v'));t.oncomplete=()=>{db.close();ok(r?.result)};t.onerror=()=>{db.close();no(t.error)}})};
const baixar=v=>{const u=URL.createObjectURL(v.blob),a=document.createElement('a');a.href=u;a.download=v.nome;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
async function guardar(blob){
  const d=new Date(),z=n=>String(n).padStart(2,'0');
  const v={id:d.getTime(),nome:`garagem-${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}-${z(d.getHours())}h${z(d.getMinutes())}m${z(d.getSeconds())}.${blob.type.includes('mp4')?'mp4':'webm'}`,blob};
  baixar(v);
  try{await tx('readwrite',s=>s.put(v));const ids=await tx('readonly',s=>s.getAllKeys());for(const id of ids.slice(0,Math.max(0,ids.length-GUARDAR)))await tx('readwrite',s=>s.delete(id))}
  catch(e){aviso('Sem espaço para guardar o vídeo no app. Confira os downloads.')}
}

function trecho(){ // um arquivo por trecho: nada se perde se o app fechar no meio de uma viagem longa
  const tipo=['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  const rec=new MediaRecorder(cam.tela.captureStream(FPS),{mimeType:tipo,videoBitsPerSecond:2500000}),partes=[];
  rec.ondataavailable=e=>{if(e.data.size)partes.push(e.data)};
  rec.onstop=()=>{if(partes.length)guardar(new Blob(partes,{type:rec.mimeType||tipo}))};
  rec.start(1000);cam.rec=rec;
}

async function gravar(){
  if(cam||abrindo||document.hidden)return;abrindo=true;
  try{
    const v=await abrir();
    if(!querGravar()){soltar(v.tras);soltar(v.frente);return}
    const tela=document.createElement('canvas');tela.width=L;tela.height=A;
    cam={...v,tela};desenhar();cam.desenho=setInterval(desenhar,1000/FPS);trecho();
    cam.troca=setInterval(()=>{const velho=cam.rec;trecho();velho.stop()},TRECHO);
    selo(v.frente?'GRAVANDO · 2 câmeras':'GRAVANDO');vista(v);
    if(!v.frente)aviso('Este celular não abre as duas câmeras juntas: gravando só a traseira.');
  }catch(e){
    aviso(e?.name==='NotAllowedError'?'Câmera sem permissão. Libere a câmera para este site nas configurações do Chrome.':'Não consegui abrir a câmera.');marcar(false);
  }finally{abrindo=false}
}
function parar(){
  if(!cam)return;clearInterval(cam.desenho);clearInterval(cam.troca);
  if(cam.rec.state!=='inactive')cam.rec.stop();
  soltar(cam.tras);soltar(cam.frente);cam=null;selo('');vista(null);
}

function vista(v){ // imagem ao vivo no canto, enquanto grava
  $('#camVista')?.remove();if(!v)return;const q=document.createElement('div');q.id='camVista';q.append(v.tras);if(v.frente)q.append(v.frente);
  $('#timeAttack').appendChild(q);for(const x of q.children)x.play().catch(()=>{});
}
function selo(t){let s=$('#camSelo');if(!t){s?.remove();return}if(!s){s=document.createElement('div');s.id='camSelo';$('#timeAttack').appendChild(s)}s.textContent=t}
const querGravar=()=>{const r=$('#timeAttack');return ligada()&&!r.hidden&&r.dataset.state==='running'};
const conferir=()=>{if(querGravar()&&!document.hidden)gravar();else parar()};

function marcar(on){localStorage.setItem(PREF,on?'1':'0');const b=$('#camToggle');if(b){b.setAttribute('aria-checked',on?'true':'false');b.classList.toggle('on',on)}}
// ao ligar (parado), mostra por alguns segundos o que as câmeras veem: serve para pedir a permissão e ajustar o suporte
async function mirar(){
  try{
    const v=await abrir(),q=document.createElement('div');q.id='camMira';q.append(v.tras);if(v.frente)q.append(v.frente);
    const p=document.createElement('p');p.textContent=v.frente?'As duas câmeras funcionam. A gravação começa junto com o trajeto.':'Este celular abre uma câmera por vez: será gravada a traseira.';q.append(p);
    $('#timeAttack').appendChild(q);
    const fim=()=>{clearTimeout(t);q.remove();soltar(v.tras);soltar(v.frente);conferir()},t=setTimeout(fim,7000);q.onclick=fim;
  }catch(e){marcar(false);aviso('Não consegui abrir a câmera. Confira a permissão de câmera deste site.')}
}

async function lista(){
  const d=document.createElement('dialog');d.id='camLista';
  const itens=(await tx('readonly',s=>s.getAll()).catch(()=>[]))||[];
  d.innerHTML='<h3>Vídeos gravados</h3><p>Cada trecho vai para os downloads do celular. Aqui ficam os 6 últimos (3 minutos cada).</p><ul></ul><button type="button" data-x>Fechar</button>';
  const ul=d.querySelector('ul');if(!itens.length)ul.innerHTML='<li>Nenhum vídeo ainda.</li>';
  for(const v of itens.reverse()){
    const li=document.createElement('li'),s=document.createElement('span'),b=document.createElement('button'),x=document.createElement('button');
    s.textContent=`${new Date(v.id).toLocaleString('pt-BR')} · ${(v.blob.size/1048576).toFixed(0)} MB`;b.type=x.type='button';b.textContent='Salvar';x.textContent='Apagar';
    b.onclick=()=>baixar(v);x.onclick=async()=>{await tx('readwrite',st=>st.delete(v.id));li.remove()};li.append(s,b,x);ul.append(li);
  }
  d.querySelector('[data-x]').onclick=()=>d.close();d.onclose=()=>d.remove();$('#timeAttack').appendChild(d);d.showModal();
}

document.addEventListener('DOMContentLoaded',()=>{
  const root=$('#timeAttack'),b=$('#camToggle');if(!root||!b)return;
  if(!ATIVA){
    b.hidden=true;localStorage.removeItem(PREF);
    const v=$('#camListaBtn');v.hidden=true;v.addEventListener('click',lista);
    tx('readonly',s=>s.count()).then(n=>{v.hidden=!n}).catch(()=>{});return;
  }
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){b.hidden=true;$('#camListaBtn').hidden=true;return}
  marcar(ligada());
  b.addEventListener('click',()=>{const on=!ligada();marcar(on);if(!on)parar();else if(root.dataset.state==='running')gravar();else mirar()});
  $('#camListaBtn').addEventListener('click',lista);
  new MutationObserver(conferir).observe(root,{attributes:true,attributeFilter:['data-state','hidden']});
  document.addEventListener('visibilitychange',conferir);
});
})();
