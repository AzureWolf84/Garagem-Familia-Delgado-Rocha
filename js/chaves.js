// 4.42.0: chaves dos carros secretos e selo Bom Condutor: tela de conquista, som e painel. Carregado antes de app.js (ele chama ligar()).
window.GFChaves={ligar(A){'use strict';
const {$,ta,CARS,esc,notas,espera=()=>0}=A;
// correndo, dentro da tela do cronômetro (que pode estar girada); parado, por cima de tudo, inclusive do formulário da chegada
const tela=()=>ta.state==='running'&&!$('#timeAttack').hidden?$('#taStage'):document.body;
let audio=null,buf=null,fecha=0;
// fanfarra com brilho (sintetizada no aparelho) e, por cima, a sua gravação
function som(){
  if(!ta.sound)return;
  const n=[];[1047,1319,1568,2093,2637,3136].forEach((f,i)=>n.push([f,i*.07,.5,.09,'sine']));
  [523,659,784,1047].forEach(f=>n.push([f,.46,1.6,.07,'triangle']));
  [4186,3520,4699,3951,5274].forEach((f,i)=>n.push([f,.9+i*.23,.3,.035,'sine']));
  notas(n);
  setTimeout(()=>{audio=audio||new Audio('audio/chave.mp3');audio.currentTime=0;audio.play().catch(()=>{})},650+espera()); // depois do "Perfect", para as duas vozes não se atropelarem
}
const chave=cls=>`<i class="chave-anim ${cls||''}" aria-hidden="true"></i>`;
function fechar(){clearTimeout(fecha);document.querySelectorAll('.chave-tela').forEach(e=>e.remove())}
// linhas: textos das chaves ganhas; liberados: índices de carros que acabaram de aparecer na garagem. Fecha sozinha: ninguém toca no celular dirigindo
function conquista(linhas,total,liberados){
  fechar();
  const d=document.createElement('div');d.className='chave-tela';d.setAttribute('role','alertdialog');d.setAttribute('aria-label','Chave conquistada');
  d.innerHTML=`<div class="chave-raios" aria-hidden="true"></div>${chave('grande')}<h2>${linhas.length>1?`${linhas.length} chaves conquistadas!`:'Chave conquistada!'}</h2>${linhas.map(l=>`<p>${esc(l)}</p>`).join('')}<p class="chave-total">${total} de 134</p>${liberados.map(i=>`<div class="chave-carro"><img src="cars/r${i}-0.webp" alt=""><strong>${esc(CARS[i][0])}<small>apareceu na garagem</small></strong></div>`).join('')}`;
  d.addEventListener('click',fechar);tela().appendChild(d);som();
  fecha=setTimeout(fechar,liberados.length?10000:6500);
}
// chave pega no mapa: só o som e um selo rápido, sem cobrir a pista
function pega(total){
  const t=document.createElement('div');t.className='chave-toast';t.innerHTML=`${chave()}<b>+1 chave · ${total} de 134</b>`;tela().appendChild(t);setTimeout(()=>t.remove(),3200);som();
}
// carro comprado: fanfarra de metais feita no aparelho (a garagem abre sem o cronômetro, por isso tem o próprio áudio)
let ac=null;
function fanfarra(){
  try{if(localStorage.getItem('garagemTaSound')==='0')return;ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();
    const t=ac.currentTime+.02;
    const nota=(f,d,dur,vol,onda)=>{const o=ac.createOscillator(),g=ac.createGain(),a=t+d;o.type=onda;o.frequency.value=f;g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(vol,a+.015);g.gain.setValueAtTime(vol,a+dur*.7);g.gain.exponentialRampToValueAtTime(.001,a+dur);o.connect(g).connect(ac.destination);o.start(a);o.stop(a+dur+.02)};
    // ta-ta-ta-TAAA, ta-TAAAAA
    [[392,0,.14],[392,.16,.14],[392,.32,.14],[523,.48,.55],[466,1.06,.16],[523,1.26,1.3]].forEach(([f,d,dur])=>{nota(f,d,dur,.07,'sawtooth');nota(f*1.26,d,dur,.045,'square');nota(f*1.5,d,dur,.045,'square');nota(f/2,d,dur,.08,'triangle')});
    [2093,2637,3136,4186].forEach((f,i)=>nota(f,1.3+i*.09,.6,.035,'sine'));
  }catch(e){}
}
function compra(nome,desenho,preco,saldo){
  fechar();
  const d=document.createElement('div');d.className='chave-tela compra-tela';d.setAttribute('role','alertdialog');d.setAttribute('aria-label','Carro novo');
  const confete=Array.from({length:36},(_,i)=>`<i style="--x:${(i*37)%100}%;--d:${(i%9)*.13}s;--t:${2.2+(i%5)*.3}s;--c:${['#ffd24a','#ff3b30','#1f7bff','#19c37d','#ff5fd2'][i%5]}"></i>`).join('');
  d.innerHTML=`<div class="chave-raios" aria-hidden="true"></div><div class="confete" aria-hidden="true">${confete}</div><h2>Carro novo!</h2><div class="compra-carro">${desenho}</div><p class="compra-nome">${esc(nome)}</p><p>Comprado por ${esc(preco)} moedas · Carteira: ${esc(saldo)}</p><p class="compra-toque">Toque para continuar</p>`;
  d.addEventListener('click',fechar);tela().appendChild(d);fanfarra();
  fecha=setTimeout(fechar,8000);
}
return {conquista,pega,fechar,compra};
}};
