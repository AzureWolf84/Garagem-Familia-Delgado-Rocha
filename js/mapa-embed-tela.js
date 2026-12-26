// Dentro de um quadro, a tela cheia precisa ser a do navegador (roda depois do inicio-mapa.js).
(()=>{'use strict';
const card=document.getElementById('homeMapCard'),btn=document.getElementById('homeMapFull');
btn.addEventListener('click',()=>{
  if(card.classList.contains('cheio'))document.documentElement.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&card.classList.contains('cheio'))btn.click()});
})();
