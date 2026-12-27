// 4.42.0: chaves dos carros secretos e selo Bom Condutor: tela de conquista, som e painel. Carregado antes de app.js (ele chama ligar()).
window.GFChaves={ligar(A){'use strict';
const {$,ta,CARS,esc,notas}=A;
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
  setTimeout(()=>{audio=audio||new Audio('audio/chave.mp3');audio.currentTime=0;audio.play().catch(()=>{})},650);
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
return {conquista,pega,fechar};
}};
