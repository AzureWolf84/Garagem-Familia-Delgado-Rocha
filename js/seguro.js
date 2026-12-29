// Safe Branch: dirigir bem vale mais que chegar antes. Regras de pontuação, chefões e cópia dos dados.
// Carregado antes de app.js. Funções sem tela e sem rede.
window.GFSafe=(()=>{'use strict';
const CHAVE_ANTIGA='civicGarageData_v1',BANCO_ANTIGO='GaragemFamiliaArquivos';
const FOLGA=1.1,VENCE=850,PREMIO=2000,SEC=20; // alvo = recorde guardado + 10%; chegar depois não perde ponto
const NOMES=['Comandante Anil','Dona Cautela','Sentinela 5048','Mestre Compasso','Loba Serena','Capitão Horizonte','Dama do Farol','Vigia das Estrelas','Barão da Calmaria','Loba Boreal','Almirante Safira','Raposa Paciente','Guardião do Cruzeiro','Serpente Zen','Lobo da Alvorada'];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const rota=(a,b)=>norm(a)+' → '+norm(b);
const semExcesso=r=>!(Number(r.overSec)>0)&&!(Number(r.overMax)>0)&&(Number(r.limPct)||0)>=80;
const perfeito=r=>semExcesso(r)&&!(r.gpsKm!=null&&r.gpsKm<.5)&&!(Number(r.tol)>=1);

// Cópia para a área da Safe: garagem, pistas, rotas e ajustes ficam; do jogo, só o menor tempo sem excesso de cada
// trajeto e os PERFECT. Os dados antigos não são alterados.
function migrar(antigo){
  const d=JSON.parse(JSON.stringify(antigo)),runs=Array.isArray(d.timedRuns)?d.timedRuns:[],melhor=new Map();
  runs.forEach(r=>{if(!r||!semExcesso(r)||!(r.durationMs>0))return;const k=rota(r.from,r.to),m=melhor.get(k);if(!m||r.durationMs<m.durationMs)melhor.set(k,r)});
  const guarda=new Set(melhor.values());runs.forEach(r=>{if(r&&perfeito(r))guarda.add(r)});
  d.timedRuns=runs.filter(r=>guarda.has(r)).map(r=>{const x={...r};delete x.coins;delete x.chefe;delete x.score;return x});
  delete d.shop;delete d.champ;delete d.jogo;delete d.bosses;delete d.bossWins;delete d.bossRotas;
  d.safe={bosses:[...melhor.values()].sort((a,b)=>String(a.startAt).localeCompare(String(b.startAt))).slice(0,60)
    .map((r,i)=>({key:rota(r.from,r.to),from:r.from,to:r.to,ms:r.durationMs,km:r.gpsKm||null,carro:SEC+i%5,nome:NOMES[i%NOMES.length]+(i>=NOMES.length?' '+(1+Math.floor(i/NOMES.length)):''),vencido:null}))};
  return d;
}
function limpar(x){
  const b=x&&Array.isArray(x.bosses)?x.bosses:[];
  return {bosses:b.filter(c=>c&&typeof c.key==='string'&&c.ms>0).slice(0,100).map(c=>({...(c.ano>2000?{ano:Number(c.ano)}:{}),key:c.key,from:String(c.from),to:String(c.to),ms:Number(c.ms),km:Number(c.km)||null,
    carro:SEC+((Number(c.carro)-SEC)%5+5)%5||SEC,nome:String(c.nome||'Chefe').slice(0,40),vencido:typeof c.vencido==='string'?c.vencido:null}))};
}
const chefes=d=>(d.safe&&d.safe.bosses)||[];
const chefeDe=(d,from,to)=>{const l=chefes(d).filter(c=>c.key===rota(from,to));return l.find(c=>!c.vencido)||l[l.length-1]||null}; // chefes anuais acumulam: o ano mais antigo ainda não vencido
const carroLiberado=(d,i)=>chefes(d).some(c=>c.carro===i&&c.vencido);
const vencidos=d=>chefes(d).filter(c=>c.vencido).length;
function alvo(d,from,to){ // chefe: recorde + folga; sem chefe: mediana das últimas 5 corridas limpas + folga
  const c=chefeDe(d,from,to);if(c)return c.ms*FOLGA;
  const k=rota(from,to),v=(d.timedRuns||[]).filter(r=>rota(r.from,r.to)===k&&semExcesso(r)).sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt))).slice(0,5).map(r=>r.durationMs).sort((a,b)=>a-b);
  return v.length?v[Math.floor(v.length/2)]*FOLGA:null;
}
// 0 a 1000: suavidade 600 (cada arrancada ou freada brusca tira 100) e tempo 400 (só perde quem chega ANTES do alvo)
function pontuar(d,run,{limpo,bruscos}){
  if(!limpo)return {score:0,suave:0,tempo:0,alvo:null};
  const a=alvo(d,run.from,run.to),suave=Math.max(0,600-100*(bruscos||0));
  const tempo=!a||run.durationMs>=a?400:Math.max(0,Math.round(400-(a-run.durationMs)/a*2000));
  return {score:suave+tempo,suave,tempo,alvo:a};
}
function enfrentar(d,run,score){ // chefe vencido: mesmo trajeto, sem excesso e com pontos suficientes
  const c=chefeDe(d,run.from,run.to);if(!c)return null;
  const mesmo=!c.km||!run.gpsKm||Math.abs(run.gpsKm-c.km)<=Math.max(1,c.km*.15),ok=mesmo&&score>=VENCE,primeira=ok&&!c.vencido;
  if(primeira)c.vencido=run.startAt;
  return {chefe:c,ok,primeira,premio:primeira?PREMIO:0,motivo:ok?'':!mesmo?'o percurso não bate com o do chefe':score?`faltaram ${VENCE-score} pontos`:'corrida com excesso ou sem limite verificado'};
}
const moedas=(run,score)=>score>0?Math.round((run.gpsKm||0)*20)+Math.round(score/10):0;
return {CHAVE_ANTIGA,BANCO_ANTIGO,FOLGA,VENCE,migrar,limpar,chefes,chefeDe,carroLiberado,vencidos,alvo,pontuar,enfrentar,moedas,semExcesso,rota};
})();
