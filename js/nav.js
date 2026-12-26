// 4.23.0: instruções de curva. Contas puras sobre o traçado da rota, sem internet: onde virar, para que lado e o que falar.
(()=>{'use strict';
const metros=(a,b)=>Math.hypot((b[0]-a[0])*110540,(b[1]-a[1])*111320*Math.cos(a[0]*Math.PI/180));
const rumo=(a,b)=>Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0])*180/Math.PI;
const giro=(a,b)=>((b-a+540)%360)-180; // positivo = direita
const OLHA=18,JUNTA=32;
// --- rotatórias. As ruas do app não as marcam: são reconhecidas pela forma, um anel pequeno e redondo de mão única, no sentido
// anti-horário. nó: {p:[lat,lon], e:[[vizinho,custo],...]} (só os sentidos permitidos)
const unico=(a,b)=>!b.e.some(x=>x[0]===a);
function formaDeAnel(anel){
  const k=Math.cos(anel[0].p[0]*Math.PI/180),q=anel.map(n=>[n.p[1]*111320*k,n.p[0]*110540]),n=q.length;let P=0,A=0;
  for(let i=0;i<n;i++){const a=q[i],b=q[(i+1)%n],c=q[(i+2)%n];P+=Math.hypot(b[0]-a[0],b[1]-a[1]);A+=a[0]*b[1]-b[0]*a[1];
    let d=Math.atan2(c[1]-b[1],c[0]-b[0])-Math.atan2(b[1]-a[1],b[0]-a[0]);d=Math.atan2(Math.sin(d),Math.cos(d));if(Math.abs(d)>1.2)return 0} // canto fechado: é quarteirão
  // anti-horário (área positiva) e compacto
  return P>=35&&P<=420&&A>0&&4*Math.PI*(A/2)/(P*P)>.82?P:0;
}
function circulo(s){
  let melhor=null,menor=1e9,passos=0;const pilha=[[s,[s],0]];
  while(pilha.length&&passos++<3000){const [n,cam,L]=pilha.pop();
    for(const [q] of n.e){if(!unico(n,q))continue;const l=L+metros(n.p,q.p);if(l>420)continue;
      if(q===s&&cam.length>3){const P=formaDeAnel(cam);if(P&&P<menor){menor=P;melhor=cam}}
      else if(!cam.includes(q)&&cam.length<60)pilha.push([q,[...cam,q],l])}}
  return melhor;
}
// nos[i]: o nó de cada ponto da rota. Devolve [{i0,i1,saida}]: onde entra, onde sai e o número da saída
function rotatorias(nos){
  const out=[];
  for(let i=1;i<nos.length-1;i++){
    const s=nos[i];if(!s||!s.e.some(([q])=>unico(s,q)))continue;const anel=circulo(s);if(!anel)continue;
    let j=i;while(j+1<nos.length&&anel.includes(nos[j+1])&&anel[(anel.indexOf(nos[j])+1)%anel.length]===nos[j+1])j++;
    if(j>=nos.length-1)break;
    // conta, a partir da entrada, cada ponto do anel com uma rua que deixa sair
    let saida=0;const a=anel.indexOf(nos[i]),b=anel.indexOf(nos[j]),voltas=(b-a+anel.length)%anel.length;
    for(let k=1;k<=voltas;k++){const n=anel[(a+k)%anel.length];if(n.e.some(([q])=>!anel.includes(q)))saida++}
    if(j>i&&saida>0)out.push({i0:i,i1:j,saida});
    i=j;
  }
  return out;
}
// linha: [[lat,lon],...]; info[i]: {grau: quantas ruas se encontram no ponto, nome: rua do trecho que sai dele}
function manobras(linha,info,rots){
  const n=linha.length;if(n<2)return [];const s=[0];for(let i=1;i<n;i++)s.push(s[i-1]+metros(linha[i-1],linha[i]));
  // ponto do traçado a uma distância do começo
  const em=d=>{d=Math.max(0,Math.min(s[n-1],d));let i=1;while(i<n-1&&s[i]<d)i++;const f=(d-s[i-1])/((s[i]-s[i-1])||1);return [linha[i-1][0]+(linha[i][0]-linha[i-1][0])*f,linha[i-1][1]+(linha[i][1]-linha[i-1][1])*f]};
  const angulo=(de,ate)=>giro(rumo(em(de-OLHA),em(de)),rumo(em(ate),em(ate+OLHA)));
  const nomeAntes=i=>{for(let k=i-1;k>=0;k--)if(info[k]&&info[k].nome)return info[k].nome;return ''};
  const nomeDepois=i=>{for(let k=i;k<n-1;k++)if(info[k]&&info[k].nome)return info[k].nome;return ''};
  const cand=[],rot=(rots||[]).map(r=>({...r,de:s[r.i0],ate:s[r.i1]}));
  for(let i=1;i<n-1;i++){
    if(rot.some(r=>s[i]>=r.de-28&&s[i]<=r.ate+28))continue; // dentro e nas bocas da rotatória quem fala é ela
    const d=angulo(s[i],s[i]),a=Math.abs(d),grau=(info[i]||{}).grau||2,a0=nomeAntes(i),a1=nomeDepois(i),mudou=!!a0&&!!a1&&a0!==a1;
    // só conta onde há escolha (cruzamento) ou onde a rua muda de nome: curva da própria rua não é instrução
    if(a>=28&&(grau>=3||mudou))cand.push(i);
  }
  // cantos seguidos (canteiro central, rotatória) viram uma instrução só, pelo giro total
  const out=[];
  for(let k=0;k<cand.length;){
    let j=k;while(j+1<cand.length&&s[cand[j+1]]-s[cand[j]]<=JUNTA)j++;
    const i0=cand[k],i1=cand[j],d=angulo(s[i0],s[i1]),a=Math.abs(d),meia=j>k&&a>=140;k=j+1;
    if(a<28)continue;
    const tipo=a>=150||meia?'ret':a<50?(d>0?'mdir':'mesq'):(d>0?'dir':'esq');
    out.push({s:s[i0],tipo,nome:nomeDepois(i1),p:linha[i0]});
  }
  for(const r of rot)out.push({s:r.de,tipo:'rot',saida:r.saida,nome:nomeDepois(r.i1),p:linha[r.i0]});
  out.sort((a,b)=>a.s-b.s);
  out.push({s:s[n-1],tipo:'fim',nome:'',p:linha[n-1]});
  return out;
}
const PERTO=[50,100,200,300,500];
const redondo=m=>PERTO.reduce((a,b)=>Math.abs(b-m)<Math.abs(a-m)?b:a);
// o que falar agora, se for a hora. m.avisou: já deu o aviso antecipado; m.agora: já mandou virar
function fala(m,dist,kmh){
  if(!m||dist<-8)return null;const id=m.tipo==='rot'?`rot${m.saida<=6?m.saida:0}`:m.tipo,v=Math.max(0,kmh||0)/3.6,longe=Math.max(150,Math.min(500,v*22)),perto=m.tipo==='fim'?40:Math.max(30,Math.min(90,v*4));
  if(dist<=perto){if(m.agora)return null;m.agora=m.avisou=true;return `${id}-ja`}
  if(dist<=longe+20&&dist>perto+25&&!m.avisou){m.avisou=true;return `${id}-${redondo(dist)}`}
  return null;
}
const TEXTO={dir:'Vire à direita',esq:'Vire à esquerda',mdir:'Mantenha à direita',mesq:'Mantenha à esquerda',ret:'Faça o retorno',rot:'Rotatória',fim:'Destino'};
const texto=m=>m.tipo==='rot'?`Rotatória: ${m.saida}ª saída`:TEXTO[m.tipo];
// desenho da seta, num quadro de 48×48
const SETA={dir:'M16 44V24a8 8 0 0 1 8-8h8V7l13 13-13 13v-9h-8v20z',esq:'M32 44V24a8 8 0 0 0-8-8h-8V7L3 20l13 13v-9h8v20z',mdir:'M18 44V28l12-14h-7V5h20v20h-9v-7l-8 10v16z',mesq:'M30 44V28L18 14h7V5H5v20h9v-7l8 10v16z',
  ret:'M29 44V20a5 5 0 0 0-10 0v9h8L15 43 3 29h8v-9a13 13 0 0 1 26 0v24z',fim:'M12 44V5h5v3h22l-6 10 6 10H17v16z',
  rot:'M21 45V35a15 15 0 1 1 6 0v10zM24 29a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'};
// a seta completa: na rotatória, o número da saída vai no meio do anel
const desenho=m=>`<path d="${SETA[m.tipo]}"/>`+(m.tipo==='rot'?`<text x="24" y="25" text-anchor="middle" font-size="15" font-weight="900">${m.saida}</text>`:'');
const rua=nome=>!nome?'':`${/^(rua|avenida|alameda|travessa|rodovia|estrada|praça|via|marginal)/i.test(nome)?'na ':/^(viaduto|acesso|túnel|elevado|largo|caminho)/i.test(nome)?'no ':''}${nome}`;
window.GFNav={manobras,fala,metros,rotatorias,circulo,texto,desenho,TEXTO,SETA,rua};
})();
