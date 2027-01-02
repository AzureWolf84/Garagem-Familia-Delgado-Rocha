// Voz da ligação (4.11.6): passa pelo canal de mensagens do Supabase, sem gravação, cifrada com uma chave feita só para aquela ligação
// (troca de chaves ECDH), então quem apenas tem o link não ouve. Qualidade de telefone: 8 mil amostras por segundo, 1 byte cada, pacotes de 0,2 s.
window.GFVoz=(()=>{'use strict';
const TAXA=8000,BLOCO=1600,CURVA={name:'ECDH',namedCurve:'P-256'};
const b64=u=>{let s='';for(let i=0;i<u.length;i+=4096)s+=String.fromCharCode(...u.subarray(i,i+4096));return btoa(s)};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const aperta=x=>{x=Math.max(-1,Math.min(1,x));return (x<0?128:0)|Math.round(Math.log1p(255*Math.abs(x))/Math.log(256)*127)};
const solta=b=>(b&128?-1:1)*(Math.pow(256,(b&127)/127)-1)/255;
async function par(){ // par de chaves desta ligação: só a parte pública sai do aparelho
  const k=await crypto.subtle.generateKey(CURVA,false,['deriveKey']);
  return {pub:b64(new Uint8Array(await crypto.subtle.exportKey('raw',k.publicKey))),
    chave:async outra=>crypto.subtle.deriveKey({name:'ECDH',public:await crypto.subtle.importKey('raw',bytes(outra),CURVA,false,[])},k.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])};
}
// eu/outro: quem fala ('carro' ou 'casa'); eco: abaixa o próprio microfone enquanto o outro fala pelo alto-falante
async function abrir({ctx,mic,chave,id,eu,outro,eco,enviar,ouvir}){
  await ctx.audioWorklet.addModule('js/voz-capta.js?v=SAFE-4.64.1');
  const fonte=ctx.createMediaStreamSource(mic),no=new AudioWorkletNode(ctx,'gf-capta'),mudo=ctx.createGain(),marca=q=>new TextEncoder().encode(`${id}:${q}`);
  mudo.gain.value=0;fonte.connect(no);no.connect(mudo);mudo.connect(ctx.destination);
  // 4.60.0: reforço do volume com compressor, para a voz baixa subir sem estourar
  const volume=ctx.createGain(),limite=ctx.createDynamicsCompressor();volume.gain.value=3;
  limite.threshold.value=-12;limite.ratio.value=12;limite.attack.value=.003;limite.release.value=.25;volume.connect(limite);limite.connect(ctx.destination);
  const passo=ctx.sampleRate/TAXA,bloco=new Uint8Array(BLOCO),v={n:0,energia:0};
  let n=0,soma=0,qtd=0,prox=passo,seq=0,visto=0,fim=0,abafa=0,vivo=true,saida=Promise.resolve(),entrada=Promise.resolve();
  const manda=(amostras,num)=>saida=saida.then(async()=>{
    const claro=new Uint8Array(4+BLOCO),iv=crypto.getRandomValues(new Uint8Array(12));new DataView(claro.buffer).setUint32(0,num);claro.set(amostras,4);
    const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:marca(eu)},chave,claro)),out=new Uint8Array(12+ct.length);
    out.set(iv);out.set(ct,12);if(vivo)enviar(b64(out))}).catch(()=>{});
  no.port.onmessage=e=>{const g=ctx.currentTime<abafa?.4:1;
    for(const x of e.data){soma+=x;qtd++;if(--prox<=0){prox+=passo;bloco[n++]=aperta(soma/qtd*g);soma=qtd=0;if(n===BLOCO){manda(bloco.slice(),++seq);n=0}}}};
  const toca=claro=>{
    const num=new DataView(claro.buffer).getUint32(0);if(num<=visto)return;visto=num;v.n++;ouvir();
    const buf=ctx.createBuffer(1,claro.length-4,TAXA),d=buf.getChannelData(0);let q=0;
    for(let i=0;i<d.length;i++){d[i]=solta(claro[i+4]);q+=d[i]*d[i]}
    const rms=Math.sqrt(q/d.length),t=ctx.currentTime;v.energia+=rms;
    if(fim<t+.02)fim=t+.15;else if(fim>t+1.2)return; // fila grande demais: descarta para o atraso não crescer
    const s=ctx.createBufferSource();s.buffer=buf;s.connect(volume);s.start(fim);fim+=buf.duration;
    if(eco&&rms>.04)abafa=fim+.15;
  };
  v.receber=d=>{entrada=entrada.then(async()=>{const b=bytes(String(d));
    const claro=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:marca(outro)},chave,b.slice(12)));if(vivo)toca(claro)}).catch(()=>{})};
  v.fechar=()=>{vivo=false;no.port.onmessage=null;fonte.disconnect();no.disconnect();ctx.close().catch(()=>{})};
  return v;
}
return {par,abrir};
})();
