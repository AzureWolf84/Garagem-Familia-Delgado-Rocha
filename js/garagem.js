// Garagem: agenda de vencimentos (.ics), CNH, multas reais, alerta de consumo, "onde estacionei",
// arquivo compartilhado pelo celular e atalhos do ícone. Tudo fica no aparelho.
// Usa os globais de app.js (data, persist, openModal etc.) e precisa ser carregado depois dele.
// Carregado antes de app.js, que chama ligar() com o que o módulo usa (app.js é um bloco fechado).
window.GFGaragem={ligar(A){'use strict';
const {$,esc,uid,money,fmtDate,today,isoDate,ymOf,recurringDue,vehicleById,vehicleName,activeVehicle,activeVehicles,persist,notify,openModal,closeModal,askConfirm,refreshAll,download,fuelMetrics,setPage,openDocumentForm,openRecordForm,openTimeAttack,PAGE_RENDER}=A;
// os dados são trocados ao restaurar ou recarregar: sempre lê o objeto atual do app
const data=new Proxy({},{get:(_,k)=>A.data[k],set:(_,k,v)=>{A.data[k]=v;return true}});
const DIA=864e5;
const lista=k=>Array.isArray(data[k])?data[k]:(data[k]=[]);
const ehData=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const meioDia=s=>new Date(s+'T12:00:00');
const dias=s=>Math.round((meioDia(s)-meioDia(today()))/DIA);
const somaDias=(s,n)=>{const d=meioDia(s);d.setDate(d.getDate()+n);return isoDate(d)};
const cnhs=()=>lista('cnh').filter(c=>c&&typeof c.id==='string'&&ehData(c.validade));
const multas=()=>lista('multasReais').filter(m=>m&&typeof m.id==='string'&&ehData(m.data)&&GRAVIDADE[m.gravidade]);
// CTB, art. 258 (valores) e art. 259 (pontos)
const GRAVIDADE={leve:['Leve',88.38,3],media:['Média',130.16,4],grave:['Grave',195.23,5],gravissima:['Gravíssima',293.47,7]};
const SITUACAO={aberta:'Em aberto',recurso:'Em defesa ou recurso',paga:'Paga',cancelada:'Cancelada ou deferida'};
const prazoTexto=n=>n<0?`vencido há ${-n} dia(s)`:n===0?'vence hoje':n===1?'vence amanhã':`em ${n} dias`;
const classe=n=>n<0?'red':n<=30?'amber':'green';

// ---------- o que vence primeiro ----------
function vencimentos(){
  const out=[],ativo=id=>{const v=vehicleById(id);return !v||!v.archived};
  const poe=(id,data_,titulo,detalhe,pagina,extra)=>{if(ehData(data_))out.push({id,data:data_,titulo,detalhe:detalhe||'',pagina,...extra})};
  for(const d of data.documents||[])if(!d.supersededBy&&ativo(d.vehicleId))poe('doc-'+d.id,d.expiresOn,d.title||d.category||'Documento',`${d.category||'Documento'} · ${vehicleName(d.vehicleId)}`,'documents');
  for(const p of data.plannedServices||[])if(p.status!=='completed'&&ativo(p.vehicleId))poe('srv-'+p.id,p.nextDate,p.title||'Serviço planejado',vehicleName(p.vehicleId),'services');
  for(const m of data.maintenance||[])if(m.status==='planned'&&ativo(m.vehicleId))poe('man-'+m.id,m.nextDate||m.date,m.title||'Manutenção planejada',vehicleName(m.vehicleId),'maintenance');
  for(const r of data.recurring||[]){
    if(r.active===false||(r.endDate&&today()>r.endDate))continue;
    const agora=meioDia(today()),mes=r.lastPaidMonth===ymOf(agora)?new Date(agora.getFullYear(),agora.getMonth()+1,1):agora;
    poe('rec-'+r.id,recurringDue(r,mes),r.title||'Despesa fixa',`Despesa mensal${Number(r.amount)>0?' · '+money(r.amount):''}`,'expenses',{mensal:true,ate:r.endDate});
  }
  for(const c of cnhs())poe('cnh-'+c.id,c.validade,`CNH de ${c.nome||'condutor'}`,'Validade do exame (CTB, art. 147, § 2º)','documents');
  for(const m of multas()){
    if(m.situacao!=='aberta')continue;
    if(ehData(m.notificacao)&&!m.indicado)poe('ind-'+m.id,somaDias(m.notificacao,30),`Indicar condutor: ${m.descricao||'multa'}`,'30 dias da notificação da autuação (CTB, art. 257, § 7º)','documents');
    poe('mul-'+m.id,m.vencimento,`Pagar multa: ${m.descricao||GRAVIDADE[m.gravidade][0]}`,`${money(m.valor)} · com desconto ${money(valorComDesconto(m))}`,'documents');
  }
  return out.sort((a,b)=>a.data.localeCompare(b.data));
}

// ---------- agenda (.ics, RFC 5545) ----------
const icsTexto=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1');
function dobra(l){const enc=new TextEncoder();let out='',linha='';for(const ch of l){if(enc.encode(linha+ch).length>74){out+=linha+'\r\n ';linha=''}linha+=ch}return out+linha}
function ics(itens){
  const carimbo=new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),d=s=>s.replace(/-/g,'');
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Garagem//PT-BR','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  for(const v of itens){
    L.push('BEGIN:VEVENT',`UID:${v.id}-${d(v.data)}@garagem`,`DTSTAMP:${carimbo}`,`DTSTART;VALUE=DATE:${d(v.data)}`,`DTEND;VALUE=DATE:${d(somaDias(v.data,1))}`,`SUMMARY:${icsTexto(v.titulo)}`,`DESCRIPTION:${icsTexto(v.detalhe)}`);
    if(v.mensal)L.push('RRULE:FREQ=MONTHLY'+(ehData(v.ate)?';UNTIL='+d(v.ate):''));
    for(const antes of [7,1])L.push('BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${icsTexto(v.titulo)}`,`TRIGGER:-P${antes}D`,'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(dobra).join('\r\n')+'\r\n';
}
async function paraAgenda(itens){
  const futuros=itens.filter(v=>v.data>=today()||v.mensal);
  if(!futuros.length){notify('Não há vencimento futuro para colocar na agenda.');return}
  const nome=futuros.length===1?'vencimento.ics':'vencimentos-garagem.ics',texto=ics(futuros);
  try{const f=new File([texto],nome,{type:'text/calendar'});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]});return}}catch(e){if(e&&e.name==='AbortError')return}
  download(nome,texto,'text/calendar');notify('Arquivo de agenda baixado. Toque nele para importar na agenda.');
}

// ---------- CNH ----------
function pontos(c){
  const de=somaDias(today(),-365),dela=multas().filter(m=>m.condutor===c.id&&m.data>de&&m.situacao!=='cancelada');
  const soma=l=>l.reduce((t,m)=>t+GRAVIDADE[m.gravidade][2],0);
  const gravissimas=dela.filter(m=>m.gravidade==='gravissima').length;
  // CTB, art. 261, I (Lei 14.071/2020); quem exerce atividade remunerada (EAR) tem sempre 40
  const limite=c.ear?40:gravissimas>=2?20:gravissimas===1?30:40;
  return {confirmados:soma(dela.filter(m=>m.situacao==='paga')),emDiscussao:soma(dela.filter(m=>m.situacao!=='paga')),limite,gravissimas};
}
function formCnh(id){
  const c=cnhs().find(x=>x.id===id)||{};
  openModal(id?'Editar CNH':'Nova CNH',`<form id="cnhForm" data-id="${esc(c.id||'')}"><div class="formgrid"><div class="field full"><label for="c-nome">Condutor *</label><input id="c-nome" required maxlength="60" value="${esc(c.nome||'')}"></div><div class="field"><label for="c-cat">Categoria</label><input id="c-cat" maxlength="5" value="${esc(c.categoria||'B')}"></div><div class="field"><label for="c-val">Validade *</label><input id="c-val" type="date" required value="${esc(c.validade||'')}"></div><div class="field full"><label><input id="c-ear" type="checkbox" ${c.ear?'checked':''}> Exerce atividade remunerada (EAR)</label></div><div class="field full"><button class="btn primary" type="submit">Salvar</button></div></div></form>`);
}
function linhaCnh(c){
  const n=dias(c.validade),p=pontos(c),total_=p.confirmados+p.emDiscussao;
  const aviso=n<-30?'<small>Dirigir com a CNH vencida há mais de 30 dias é infração gravíssima (CTB, art. 162, V).</small>':'';
  return `<div class="setting-row"><div><strong>${esc(c.nome||'Condutor')} · categoria ${esc(c.categoria||'—')}</strong><small>Validade ${fmtDate(c.validade)} · ${prazoTexto(n)}</small><small>Pontos em 12 meses: ${p.confirmados} confirmados, ${p.emDiscussao} em discussão · limite ${p.limite}${c.ear?' (EAR)':''}</small>${aviso}</div><div><span class="pill ${total_>=p.limite?'red':total_>=p.limite*.7?'amber':'green'}">${total_}/${p.limite} pontos</span> <span class="pill ${classe(n)}">${n<0?'Vencida':n<=30?'Vence logo':'Vigente'}</span> <button class="btn small" data-g="cnh" data-id="${esc(c.id)}">Editar</button> <button class="btn small" data-g="cnh-x" data-id="${esc(c.id)}">Excluir</button></div></div>`;
}

// ---------- multas reais ----------
// CTB, art. 284: 80% até o vencimento; 60% para quem usa o SNE e não apresenta defesa nem recurso (§ 1º)
function valorComDesconto(m){const v=Number(m.valor)||0;return Math.round(v*(m.sne&&m.situacao!=='recurso'?60:80))/100}
function formMulta(id){
  const m=multas().find(x=>x.id===id)||{gravidade:'media',situacao:'aberta'};
  const op=(o,sel)=>o.map(([v,t])=>`<option value="${esc(v)}" ${sel===v?'selected':''}>${esc(t)}</option>`).join('');
  openModal(id?'Editar multa':'Nova multa',`<form id="multaForm" data-id="${esc(m.id||'')}"><div class="formgrid"><div class="field full"><label for="m-desc">Infração *</label><input id="m-desc" required maxlength="140" value="${esc(m.descricao||'')}"></div><div class="field"><label for="m-veic">Veículo</label><select id="m-veic">${op(data.vehicles.map(v=>[v.id,v.name]),m.vehicleId||activeVehicle()?.id)}</select></div><div class="field"><label for="m-cond">Quem dirigia</label><select id="m-cond">${op([['','Não informado'],...cnhs().map(c=>[c.id,c.nome||'Condutor'])],m.condutor||'')}</select></div><div class="field"><label for="m-data">Data da infração *</label><input id="m-data" type="date" required value="${esc(m.data||'')}"></div><div class="field"><label for="m-grav">Gravidade</label><select id="m-grav">${op(Object.entries(GRAVIDADE).map(([k,g])=>[k,`${g[0]} · ${g[2]} pontos`]),m.gravidade)}</select></div><div class="field"><label for="m-valor">Valor (R$) *</label><input id="m-valor" type="number" step="0.01" min="0" required value="${esc(m.valor??GRAVIDADE[m.gravidade][1])}"><small>Infrações com multiplicador (ex.: velocidade acima de 50%) têm valor maior: use o da notificação.</small></div><div class="field"><label for="m-notif">Notificação da autuação</label><input id="m-notif" type="date" value="${esc(m.notificacao||'')}"></div><div class="field"><label for="m-venc">Vencimento</label><input id="m-venc" type="date" value="${esc(m.vencimento||'')}"></div><div class="field"><label for="m-sit">Situação</label><select id="m-sit">${op(Object.entries(SITUACAO),m.situacao)}</select></div><div class="field full"><label><input id="m-ind" type="checkbox" ${m.indicado?'checked':''}> Condutor já indicado (ou não precisa)</label><label><input id="m-sne" type="checkbox" ${m.sne?'checked':''}> Aderi ao SNE (notificação eletrônica)</label></div><div class="field full"><button class="btn primary" type="submit">Salvar</button></div></div></form>`);
  const g=$('#m-grav');g.onchange=()=>{$('#m-valor').value=GRAVIDADE[g.value][1]};
}
function linhaMulta(m){
  const aberta=m.situacao==='aberta',prazo=aberta&&!m.indicado&&ehData(m.notificacao)?somaDias(m.notificacao,30):null;
  const info=[`${fmtDate(m.data)} · ${vehicleName(m.vehicleId)} · ${GRAVIDADE[m.gravidade][0]} · ${SITUACAO[m.situacao]||''}`];
  if(prazo)info.push(`Indicar condutor até ${fmtDate(prazo)} (${prazoTexto(dias(prazo))})`);
  if(aberta)info.push(`Até o vencimento${ehData(m.vencimento)?' em '+fmtDate(m.vencimento):''}: ${money(valorComDesconto(m))}${m.sne?' (SNE, sem defesa nem recurso)':' (80%; com SNE e sem recurso seria '+money(Math.round(Number(m.valor)*60)/100)+')'}`);
  return `<div class="setting-row"><div><strong>${esc(m.descricao||'Multa')} · ${money(m.valor)}</strong>${info.map(t=>`<small>${esc(t)}</small>`).join('')}</div><div><button class="btn small" data-g="multa" data-id="${esc(m.id)}">Editar</button> <button class="btn small" data-g="multa-x" data-id="${esc(m.id)}">Excluir</button></div></div>`;
}

// ---------- alerta de consumo ----------
const QUEDA=.12;
function alertaConsumo(vid){
  const l=fuelMetrics(vid).intervals;if(l.length<4)return null;
  const ult=l[l.length-1],ant=l.slice(-6,-1),media=ant.reduce((s,x)=>s+x.distance,0)/ant.reduce((s,x)=>s+x.liters,0);
  const queda=1-ult.consumption/media;
  return queda>=QUEDA?{queda,atual:ult.consumption,media}:null;
}
function textoAlerta(a){
  const n=x=>x.toLocaleString('pt-BR',{maximumFractionDigits:1});
  return `<strong>Consumo ${Math.round(a.queda*100)}% pior que o normal</strong> (${n(a.atual)} km/L contra média de ${n(a.media)} km/L). Confira, nesta ordem: calibragem dos pneus, filtro de ar, velas e cabos, óleo no grau correto, alinhamento e freio prendendo. Trânsito pesado, ar-condicionado, combustível adulterado ou tanque não completado também explicam uma queda isolada.`;
}

// ---------- onde estacionei ----------
function estacionou(fix){
  if(!fix||!Number.isFinite(fix.lat)||!Number.isFinite(fix.lon))return;
  data.estacionado={lat:Math.round(fix.lat*1e6)/1e6,lon:Math.round(fix.lon*1e6)/1e6,at:Date.now()};
  persist('Onde estacionei','Posição do fim do trajeto guardada');
}
function metros(a,b){const R=6371000,r=Math.PI/180,x=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
function rumo(a,b){const r=Math.PI/180,y=Math.sin((b.lon-a.lon)*r)*Math.cos(b.lat*r),x=Math.cos(a.lat*r)*Math.sin(b.lat*r)-Math.sin(a.lat*r)*Math.cos(b.lat*r)*Math.cos((b.lon-a.lon)*r);return ['norte','nordeste','leste','sudeste','sul','sudoeste','oeste','noroeste'][Math.round(((Math.atan2(y,x)/r+360)%360)/45)%8]}
function comPosicao(fn){
  if(!navigator.geolocation){notify('Este aparelho não informa a localização.');return}
  navigator.geolocation.getCurrentPosition(p=>fn({lat:p.coords.latitude,lon:p.coords.longitude}),()=>notify('Não foi possível obter a localização.'),{enableHighAccuracy:true,timeout:15000});
}

// ---------- cartões ----------
function cartao(pagina,id,titulo,antes){
  let el=document.getElementById(id);
  if(!el){
    const page=document.getElementById(pagina);if(!page)return null;
    const c=document.createElement('div');c.className='card';c.style.margin='18px 0';c.innerHTML=`<div class="cardhead"><h3>${titulo}</h3></div><div id="${id}"></div>`;
    let ref=antes&&page.querySelector(antes);while(ref&&ref.parentNode!==page)ref=ref.parentNode;page.insertBefore(c,ref||null);
    el=c.lastElementChild;
  }
  return el;
}
function renderInicio(){
  const venc=cartao('page-dashboard','gVence','O que vence primeiro','.home-map');
  if(venc){
    const todos=vencimentos(),l=todos.slice(0,6),atrasados=todos.filter(v=>dias(v.data)<0).length,mes=todos.filter(v=>{const n=dias(v.data);return n>=0&&n<=30}).length;
    venc.innerHTML=l.length?`<div class="notice gs-prazo"><strong>${esc(l[0].titulo)}: ${prazoTexto(dias(l[0].data))}</strong><small>${atrasados} vencido${atrasados===1?'':'s'} · ${mes} nos próximos 30 dias · ${todos.length} no total</small></div>`+l.map(v=>{const n=dias(v.data);return `<div class="setting-row"><div><strong>${esc(v.titulo)}</strong><small>${fmtDate(v.data)} · ${esc(v.detalhe)}</small></div><div><span class="pill ${classe(n)}">${prazoTexto(n)}</span> <button class="btn small" data-g="agenda-um" data-id="${esc(v.id)}">Pôr na agenda</button></div></div>`}).join('')+'<div class="setting-row"><div></div><button class="btn" data-g="agenda">Pôr todos na agenda</button></div>':'<div class="empty"><strong>Nada a vencer</strong>Cadastre documentos, serviços planejados, despesas fixas, CNH ou multas.</div>';
  }
  const v=activeVehicle(),a=v&&alertaConsumo(v.id),av=cartao('page-dashboard','gConsumo','Alerta de consumo','#upcomingServicesPanel');
  if(av){av.parentNode.style.display=a?'':'none';av.innerHTML=a?`<div class="notice">${textoAlerta(a)}</div>`:''}
  const p=data.estacionado,est=cartao('page-dashboard','gEstacionado','Onde estacionei','#upcomingServicesPanel');
  if(est){
    est.innerHTML=`<div class="setting-row"><div><strong>${p?'Carro guardado em '+new Date(p.at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'Nenhuma posição guardada'}</strong><small id="gDist">${p?'É salvo sozinho ao encerrar o cronômetro.':'Salve agora ou encerre um trajeto no cronômetro.'}</small></div><div>${p?'<button class="btn small" data-g="achar">Quão longe estou</button> <button class="btn small" data-g="abrir-mapa">Abrir no mapa</button> ':''}<button class="btn small" data-g="estacionar">Salvar onde estou</button></div></div>`;
  }
}
function renderDocs(){
  const alvo=cartao('page-documents','gCnh','CNH e multas');if(!alvo)return;
  const ms=[...multas()].sort((a,b)=>b.data.localeCompare(a.data));
  alvo.innerHTML=(cnhs().map(linhaCnh).join('')||'<div class="empty"><strong>Nenhuma CNH cadastrada</strong></div>')+(ms.length?ms.map(linhaMulta).join(''):'<div class="empty"><strong>Nenhuma multa cadastrada</strong></div>')+'<div class="setting-row"><div></div><div><button class="btn" data-g="cnh">Nova CNH</button> <button class="btn" data-g="multa">Nova multa</button></div></div>';
}
function renderConsumo(){
  const v=activeVehicle(),a=v&&alertaConsumo(v.id),el=$('#fuelConsumptionPanel');
  if(el&&a){const n=document.createElement('div');n.className='notice';n.innerHTML=textoAlerta(a);el.prepend(n)}
}

// ---------- arquivo vindo do "Compartilhar" do celular ----------
async function receber(){
  const c=await caches.open('garagem-compartilhado'),r=await c.match('./__compartilhado');if(!r)return;
  await c.delete('./__compartilhado');
  const nome=decodeURIComponent(r.headers.get('x-nome')||'documento'),blob=await r.blob();
  if(!activeVehicles().length){notify('Cadastre um veículo antes de guardar o documento.');return}
  setPage('documents');openDocumentForm();
  const campo=$('#d-file'),dt=new DataTransfer();dt.items.add(new File([blob],nome,{type:blob.type}));campo.files=dt.files;campo.dispatchEvent(new Event('change'));
  $('#d-title').value=nome.replace(/\.[a-z0-9]+$/i,'').slice(0,120);
}
// ---------- atalhos do ícone ----------
function atalho(nome){
  if(nome==='abastecer'){setPage('fuel');openRecordForm('fuel')}
  else if(nome==='cronometro')openTimeAttack();
  else if(nome==='odometro'){setPage('dashboard');const i=$('#dashboardOdometerKm');if(i){i.scrollIntoView({block:'center'});i.focus()}}
}
function chegada(){
  const q=new URLSearchParams(location.search),a=q.get('atalho'),c=q.get('compartilhado');
  if(!a&&!c)return;
  history.replaceState(null,'',location.pathname+location.hash);
  if(c)receber().catch(()=>notify('Não foi possível ler o arquivo compartilhado.'));
  else atalho(a);
}

// ---------- eventos ----------
function gravar(chave,registro,acao){
  const l=lista(chave),i=l.findIndex(x=>x.id===registro.id);if(i>=0)l[i]=registro;else l.push(registro);
  if(persist(acao,registro.nome||registro.descricao||'')){closeModal();refreshAll();notify('Salvo.')}
}
document.addEventListener('submit',e=>{
  const f=e.target;
  if(f.id==='cnhForm'){
    e.preventDefault();if(!ehData($('#c-val').value))return;
    gravar('cnh',{id:f.dataset.id||uid(),nome:$('#c-nome').value.trim(),categoria:$('#c-cat').value.trim().toUpperCase(),validade:$('#c-val').value,ear:$('#c-ear').checked},'CNH');
  }else if(f.id==='multaForm'){
    e.preventDefault();if(!ehData($('#m-data').value))return;
    gravar('multasReais',{id:f.dataset.id||uid(),descricao:$('#m-desc').value.trim(),vehicleId:$('#m-veic').value,condutor:$('#m-cond').value,data:$('#m-data').value,gravidade:$('#m-grav').value,valor:Math.max(0,Number($('#m-valor').value)||0),notificacao:$('#m-notif').value,vencimento:$('#m-venc').value,situacao:$('#m-sit').value,indicado:$('#m-ind').checked,sne:$('#m-sne').checked},'Multa');
  }
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-g]');if(!b)return;const {g,id}=b.dataset;
  if(g==='agenda')paraAgenda(vencimentos());
  else if(g==='agenda-um')paraAgenda(vencimentos().filter(v=>v.id===id));
  else if(g==='cnh')formCnh(id);
  else if(g==='multa')formMulta(id);
  else if(g==='cnh-x'||g==='multa-x'){
    const chave=g==='cnh-x'?'cnh':'multasReais';
    if(!await askConfirm('Excluir este registro? Essa ação não pode ser desfeita.'))return;
    data[chave]=lista(chave).filter(x=>x.id!==id);if(persist('Exclusão',chave))refreshAll();
  }
  else if(g==='estacionar')comPosicao(p=>{estacionou(p);refreshAll();notify('Posição guardada.')});
  else if(g==='achar'&&data.estacionado)comPosicao(p=>{const m=metros(p,data.estacionado),el=$('#gDist');if(el)el.textContent=m<30?'Você está ao lado do carro.':`O carro está a ${m<1000?Math.round(m)+' m':(m/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km'} em linha reta, a ${rumo(p,data.estacionado)}.`});
  else if(g==='abrir-mapa'&&data.estacionado)window.open(`https://www.google.com/maps/search/?api=1&query=${data.estacionado.lat},${data.estacionado.lon}`,'_blank','noopener');
});

const comDepois=(pagina,fn)=>{const antes=PAGE_RENDER[pagina];PAGE_RENDER[pagina]=()=>{antes();fn()}};
comDepois('dashboard',renderInicio);comDepois('documents',renderDocs);comDepois('fuel',renderConsumo);
Object.assign(window.GFGaragem,{vencimentos,ics,pontos,alertaConsumo,estacionou,valorComDesconto});
chegada();
}};
