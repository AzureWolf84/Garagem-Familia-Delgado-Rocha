// Clima de festa por data do aparelho: Natal (24 a 26/12) e Ano Novo (31/12 a 02/01). Só visual e música; nenhum dado muda.
(()=>{'use strict';
const qual=(d=new Date())=>{const m=d.getMonth()+1,x=d.getDate();return m===12&&x>=24&&x<=26?'natal':(m===12&&x===31)||(m===1&&x<=2)?'anonovo':null};
const auge=(d=new Date())=>d.getMonth()===0&&d.getDate()===1;
const ano=(d=new Date())=>d.getMonth()===11?d.getFullYear()+1:d.getFullYear();
const frase=(d=new Date())=>qual(d)==='natal'?'Feliz Natal!':qual(d)==='anonovo'?(d.getMonth()===11?`Vem aí ${ano(d)}!`:`Feliz ${ano(d)}!`):'';
window.GFFesta={qual,auge,frase};
const root=document.documentElement;
const marca=()=>{const f=qual();if(f){root.dataset.festa=f;if(auge())root.dataset.auge='1';else delete root.dataset.auge}else{delete root.dataset.festa;delete root.dataset.auge}return f};
marca(); // antes da primeira pintura

const ARVORE='<svg viewBox="0 0 120 140"><path fill="#6b4a2b" d="M52 112h16v18H52z"/><path fill="#0f7a45" d="M60 14 92 58H76l26 34H82l24 26H14l24-26H18l26-34H28z"/><path fill="#ffd23f" d="m60 2 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z"/><g fill="#e3354b"><circle cx="50" cy="48" r="5"/><circle cx="72" cy="80" r="5"/><circle cx="40" cy="104" r="5"/></g><g fill="#ffd23f"><circle cx="70" cy="50" r="4"/><circle cx="46" cy="78" r="4"/><circle cx="86" cy="108" r="4"/></g><g fill="#7fd4ff"><circle cx="58" cy="66" r="4"/><circle cx="62" cy="100" r="4"/></g><g><circle cx="101" cy="98" r="14" fill="#fff"/><circle cx="101" cy="76" r="10" fill="#fff"/><path fill="#22252e" d="M90 66h22v3H90zM94 55h14v11H94z"/><circle cx="97" cy="75" r="1.8" fill="#222"/><circle cx="105" cy="75" r="1.8" fill="#222"/><path fill="#ff8c2b" d="m101 78 11 2-11 2z"/></g><g stroke="#fff" stroke-width="2"><path fill="#e3354b" d="M92 118h22v18H92z"/><path fill="#2b6fd6" d="M8 122h20v14H8z"/></g></svg>';
const FOGOS='<svg viewBox="0 0 160 140"><g stroke-width="4" stroke-linecap="round" fill="none"><path stroke="#ffd23f" d="M48 46V14M48 46l24-22M48 46h32M48 46l24 22M48 46v32M48 46 24 68M48 46H16M48 46 24 24"/><path stroke="#ff5fa8" d="M116 34V12M116 34l16-15M116 34h22M116 34l16 16M116 34v22M116 34l-16 16M116 34H94M116 34l-16-15"/><path stroke="#38d6ff" d="M108 92V70M108 92l15-15M108 92h22M108 92l15 15M108 92v22M108 92l-15 15M108 92H86M108 92 93 77"/></g><g transform="translate(22 82)"><path fill="#ffd23f" d="M0 0h22l-5 24H5zM32 0h22l-5 24H37z"/><path stroke="#e8f2ff" stroke-width="3" d="M11 24v24M2 49h18M43 24v24M34 49h18"/></g><g fill="#fff"><circle cx="48" cy="46" r="4"/><circle cx="116" cy="34" r="3"/><circle cx="108" cy="92" r="3"/></g></svg>';

const TRENO='<svg xmlns="http://www.w3.org/2000/svg" width="220" height="60" viewBox="0 0 220 60"><path fill="#c8102e" d="M14 20c2 18 12 24 30 24h24l6-14H44c-10 0-14-4-14-12z"/><path stroke="#ffd23f" stroke-width="3" fill="none" d="M8 46q4 9 16 9h52q8 0 10-7M28 44v11M60 44v11"/><circle cx="50" cy="20" r="8" fill="#ffe0c2"/><path fill="#fff" d="M42 22q8 14 16 0z"/><path fill="#c8102e" d="M42 16q8-16 20-4l-4 6z"/><circle cx="62" cy="12" r="3" fill="#fff"/><path fill="#8a5a2b" d="M20 8h18v14H20z"/><path stroke="#7a4a22" stroke-width="1.5" fill="none" d="M74 32h60"/><g fill="#8a5a2b"><path d="M112 26h30l8-12 8 3-6 7-4 0-6 12v16h-4V40h-18l-6 12h-4l5-16zM166 26h30l8-12 8 3-6 7h-4l-6 12v16h-4V40h-18l-6 12h-4l5-16z"/></g><g stroke="#8a5a2b" stroke-width="2" fill="none"><path d="m150 14-4-10m4 6 8-7M204 14l-4-10m4 6 8-7"/></g><circle cx="213" cy="18" r="3" fill="#ff3d55"/></svg>';
const treno=new Image();let voo=null,espera=3;
let cena=null,cv=null,ctx=null,raf=0,antes=0,parts=[],fogos=0,W=0,H=0,atual;
const calmo=matchMedia('(prefers-reduced-motion: reduce)');
const emCorrida=()=>document.querySelector('#timeAttack[data-state="running"]:not([hidden])');
const rnd=(a,b)=>a+Math.random()*(b-a),CORES=['#ffd23f','#ff5fa8','#38d6ff','#7dffb2','#fff'];
function semear(){
  parts=[];const f=atual;W=cv.width=innerWidth;H=cv.height=innerHeight;
  const n=f==='natal'?45:auge()?40:24;
  for(let i=0;i<n;i++)parts.push(f==='natal'?{x:rnd(0,W),y:rnd(0,H),r:rnd(1.2,3.2),v:rnd(18,44),d:rnd(0,6)}:{x:rnd(0,W),y:rnd(0,H),r:rnd(2,4),v:rnd(30,70),d:rnd(0,6),c:CORES[i%CORES.length]});
  if(auge())for(let i=0;i<7;i++)parts.push({balao:1,x:rnd(0,W),y:rnd(0,H),v:rnd(14,26),d:0,c:CORES[i%4]});
}
function estouro(){const x=rnd(.12,.88)*W,y=rnd(.08,.4)*H,c=CORES[Math.random()*CORES.length|0];for(let i=0;i<26;i++){const a=i/26*6.283,s=rnd(60,130);parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:1.3,c,fogo:true})}}
function passo(t){
  raf=requestAnimationFrame(passo);const dt=(t-antes)/1000;if(dt<1/20)return;antes=t; // 20 quadros bastam
  const parado=!emCorrida()&&!document.hidden;cv.hidden=!parado;if(!parado)return;
  const s=Math.min(dt,.1);ctx.clearRect(0,0,W,H);
  if(atual==='natal'){espera-=s;if(!voo&&espera<=0)voo={x:-240,y:rnd(.06,.3)*H};if(voo){voo.x+=110*s;ctx.drawImage(treno,voo.x,voo.y+Math.sin(voo.x/60)*8,200,55);if(voo.x>W){voo=null;espera=rnd(18,30)}}}
  if(atual==='anonovo'){fogos-=s;if(fogos<=0){estouro();fogos=auge()?rnd(.9,2):rnd(3,6)}}
  parts=parts.filter(p=>!p.fogo||(p.t-=s)>0);
  for(const p of parts){
    if(p.fogo){p.x+=p.vx*s;p.y+=p.vy*s;p.vy+=55*s;ctx.globalAlpha=Math.min(1,p.t);ctx.fillStyle=p.c;ctx.fillRect(p.x-1.5,p.y-1.5,3,3);continue}
    p.y+=p.v*s;p.d+=s;p.x+=Math.sin(p.d)*.5;if(p.y>H){p.y=-6;p.x=rnd(0,W)}
    ctx.globalAlpha=.8;
    if(p.balao){p.y-=p.v*s*2;if(p.y<-40){p.y=H+40;p.x=rnd(0,W)}ctx.fillStyle=p.c;ctx.beginPath();ctx.ellipse(p.x,p.y,11,14,0,0,6.283);ctx.fill();ctx.strokeStyle=p.c;ctx.beginPath();ctx.moveTo(p.x,p.y+14);ctx.quadraticCurveTo(p.x+6,p.y+24,p.x,p.y+34);ctx.stroke();continue}
    if(atual==='natal'){ctx.fillStyle='#fff';ctx.strokeStyle='rgba(90,140,200,.55)';ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);ctx.fill();ctx.stroke()}
    else{ctx.fillStyle=p.c;ctx.fillRect(p.x,p.y,p.r,p.r*1.8*Math.abs(Math.cos(p.d*2))+1)}
  }
  ctx.globalAlpha=1;
}
function faixa(){ // saudação com desenho, no alto da tela inicial
  const b=document.createElement('div');b.className='festa-faixa';b.innerHTML=`<div class="festa-arte">${atual==='natal'?ARVORE:FOGOS}</div><div><strong></strong><span></span></div>`;
  b.querySelector('strong').textContent=frase();b.querySelector('span').textContent=atual==='natal'?'Boas festas para a família Delgado Rocha.':auge()?'Ano novo, garagem nova. Bons caminhos!':'Boas festas e bons caminhos para a família.';
  return b;
}
function montar(){
  cancelAnimationFrame(raf);raf=0;document.querySelectorAll('.festa-luzes,.festa-neve,.festa-faixa').forEach(e=>e.remove());
  atual=marca();if(!atual)return;
  const luzes=document.createElement('div');luzes.className='festa-luzes';luzes.setAttribute('aria-hidden','true');document.body.appendChild(luzes);
  const inicio=document.getElementById('page-dashboard');if(inicio)inicio.prepend(faixa());
  if(calmo.matches)return;
  cv=document.createElement('canvas');cv.className='festa-neve';cv.setAttribute('aria-hidden','true');ctx=cv.getContext('2d');if(!ctx)return;document.body.appendChild(cv);
  treno.src='data:image/svg+xml,'+encodeURIComponent(TRENO);semear();fogos=auge()?.3:2;raf=requestAnimationFrame(passo);
}
let chave='';
const conferir=()=>{const k=`${qual()}|${auge()}`;if(k!==chave){chave=k;montar()}};
addEventListener('DOMContentLoaded',()=>{conferir();setInterval(conferir,60000)}); // a data pode virar com o app aberto
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.body)conferir()});
addEventListener('resize',()=>{if(raf&&atual)semear()});
})();
// 4.58.0, economia térmica: as animações contínuas continuam todas, mas quem move o relógio delas é o app, 10 vezes por
// segundo e todas juntas. Soltas, o navegador redesenhava a tela (e o mapa por baixo) 60 vezes ou mais por segundo.
const PASSO=100,presas=new Set();
setInterval(()=>{
  if(document.hidden||!document.getAnimations)return;
  for(const a of document.getAnimations())if(!presas.has(a)&&a.playState==='running'&&a.effect?.getTiming().iterations===Infinity){a.pause();presas.add(a)}
  const t=performance.now();
  for(const a of presas){const el=a.effect?.target;if(!el||!el.isConnected||a.playState==='idle'){presas.delete(a);continue}a.currentTime=t}
},PASSO);
