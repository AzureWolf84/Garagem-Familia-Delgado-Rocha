(async () => {
'use strict';
const KEY='garagemSafeData_v1',SAFE=window.GFSafe;
// Safe: na primeira abertura, copia os dados antigos para a área própria. A área antiga só é lida.
let falhaMigracao=false;
try{if(!localStorage.getItem(KEY)){const a=localStorage.getItem(SAFE.CHAVE_ANTIGA);if(a){const d=JSON.parse(a);if(d&&d.schemaVersion===1&&Array.isArray(d.vehicles))localStorage.setItem(KEY,JSON.stringify(SAFE.migrar(d)))}}}catch(e){falhaMigracao=true}
// ===== v1.4: lembrete de odômetro, despesas recorrentes e custo do veículo =====
const ODOMETER_STALE_DAYS=7;
const isoDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const ymOf=d=>isoDate(d).slice(0,7);
function recurringDue(rec,monthRef){
  const y=monthRef.getFullYear(), m=monthRef.getMonth();
  const last=new Date(y,m+1,0).getDate();
  const day=Math.min(Math.max(1,Math.trunc(Number(rec.dueDay))||1),last);
  return isoDate(new Date(y,m,day));
}
function recurringStatus(rec,ref=new Date()){
  if(rec.active===false)return {state:'inactive',label:'Inativa'};
  const t=isoDate(ref), cur=ymOf(ref);
  if(rec.endDate&&t>rec.endDate)return {state:'ended',label:'Encerrada'};
  if(rec.startDate&&t<rec.startDate)return {state:'future',label:`Inicia em ${fmtDate(rec.startDate)}`};
  if(rec.lastPaidMonth===cur){
    const next=new Date(ref.getFullYear(),ref.getMonth()+1,1);
    return {state:'paid',label:`Pago neste mês · próximo vencimento ${fmtDate(recurringDue(rec,next))}`};
  }
  const due=recurringDue(rec,ref);
  if(t>due)return {state:'overdue',label:`Vencido em ${fmtDate(due)}`};
  if(t===due)return {state:'open',label:'Vence hoje'};
  return {state:'open',label:`Vence em ${fmtDate(due)}`};
}
function payRecurring(id){
  const rec=(data.recurring||[]).find(x=>x.id===id);
  if(!rec)return;
  const ref=new Date(), cur=ymOf(ref), iso=ref.toISOString();
  if(rec.lastPaidMonth===cur){notify('Este pagamento já foi registrado neste mês.');return}
  data.expenses.push({id:uid(),vehicleId:rec.vehicleId,title:rec.title,category:rec.category,date:isoDate(ref),cost:Number(rec.amount)||0,odometer:'',notes:'Gerada automaticamente a partir de despesa recorrente.',recurringId:rec.id,createdAt:iso,updatedAt:iso});
  rec.lastPaidMonth=cur;
  if(!persist('Despesa recorrente paga',rec.title)){refreshAll();return}
  refreshAll();
  notify('Pagamento registrado em Despesas.');
}
function openRecurringForm(id=null){
  const r=id?(data.recurring||[]).find(x=>x.id===id):{};
  if(id&&!r)return;
  const vehicles=data.vehicles.filter(v=>!v.archived);
  if(!vehicles.length){notify('Cadastre um veículo antes de criar uma despesa recorrente.');return}
  const current=r.vehicleId||activeVehicle()?.id;
  openModal(`${id?'Editar':'Nova'} despesa recorrente`,`<form id="recurringForm"><div class="formgrid">
    <div class="field full form-section"><strong>Descrição</strong></div><div class="field full"><label for="rc-title">Descrição *</label><input id="rc-title" required maxlength="120" value="${esc(r.title||'')}"></div>
    <div class="field"><label for="rc-vehicle">Veículo *</label><select id="rc-vehicle">${vehicles.map(v=>`<option value="${esc(v.id)}" ${current===v.id?'selected':''}>${esc(v.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="rc-category">Categoria *</label><select id="rc-category">${data.settings.categories.map(c=>`<option ${r.category===c?'selected':''} value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>
    <div class="field full form-section"><strong>Valor e vencimento</strong></div><div class="field"><label for="rc-amount">Valor (R$) *</label><input id="rc-amount" type="text" inputmode="decimal" data-decimal="1" min="0" step="0.01" required value="${esc(r.amount??'')}"></div>
    <div class="field"><label for="rc-day">Dia do vencimento *</label><input id="rc-day" type="number" min="1" max="31" required value="${esc(r.dueDay??'')}"><small>Em meses mais curtos, o vencimento cai no último dia do mês.</small></div>
    <div class="field full form-section"><strong>Período de cobrança</strong></div><div class="field"><label for="rc-start">Início *</label><input id="rc-start" type="date" required value="${esc(r.startDate||today())}"></div>
    <div class="field"><label for="rc-end">Encerrar em (opcional)</label><input id="rc-end" type="date" value="${esc(r.endDate||'')}"></div>
    <div class="field"><label for="rc-active">Situação</label><select id="rc-active"><option value="yes" ${r.active!==false?'selected':''}>Ativa</option><option value="no" ${r.active===false?'selected':''}>Inativa</option></select></div>
  </div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Salvar</button></div></form>`);
  $('#cancelForm').onclick=closeModal;
  $('#recurringForm').onsubmit=e=>{e.preventDefault();saveRecurring(id)};
}
function saveRecurring(id){
  const g=s=>document.querySelector(s);
  const rec={title:g('#rc-title').value.trim(),vehicleId:g('#rc-vehicle').value,category:g('#rc-category').value,amount:Number(g('#rc-amount').value),dueDay:Math.trunc(Number(g('#rc-day').value)),startDate:g('#rc-start').value,endDate:g('#rc-end').value,active:g('#rc-active').value==='yes'};
  if(!rec.title){notify('Informe a descrição.');return}
  if(!Number.isFinite(rec.amount)||rec.amount<0){notify('Valor inválido.');return}
  if(!(rec.dueDay>=1&&rec.dueDay<=31)){notify('O dia do vencimento deve estar entre 1 e 31.');return}
  if(!rec.startDate){notify('Informe a data de início.');return}
  if(rec.endDate&&rec.endDate<rec.startDate){notify('A data de encerramento é anterior ao início.');return}
  data.recurring=data.recurring||[];
  const now=new Date().toISOString();
  if(id){
    const r=data.recurring.find(x=>x.id===id);
    if(!r)return;
    Object.assign(r,rec,{updatedAt:now});
  }else{
    data.recurring.push({id:uid(),...rec,lastPaidMonth:'',createdAt:now,updatedAt:now});
  }
  closeModal();
  if(!persist(id?'Despesa recorrente alterada':'Despesa recorrente criada',rec.title)){refreshAll();return}
  refreshAll();
  notify('Despesa recorrente salva.');
}
async function deleteRecurring(id){
  const r=(data.recurring||[]).find(x=>x.id===id);
  if(!r)return;
  if(!await askConfirm(`Excluir a despesa recorrente "${r.title}"? Os pagamentos já registrados em Despesas são mantidos.`))return;
  data.recurring=data.recurring.filter(x=>x.id!==id);
  if(!persist('Despesa recorrente excluída',r.title)){refreshAll();return}
  refreshAll();
  notify('Despesa recorrente excluída.');
}
function renderRecurring(){
  const el=$('#recurringList');
  if(!el)return;
  const rows=[...(data.recurring||[])].sort((a,b)=>String(a.title).localeCompare(String(b.title))).map(r=>{
    const s=recurringStatus(r);
    const pay=(s.state==='open'||s.state==='overdue')?`<button class="btn small primary" data-recurring-pay="${esc(r.id)}">Registrar pagamento</button>`:'';
    return `<tr><td><strong>${esc(r.title)}</strong><br><small class="muted">${esc(vehicleName(r.vehicleId))} · ${esc(r.category)}</small></td><td>${money(r.amount)}</td><td>${esc(s.label)}</td><td><div class="record-actions">${pay}<button class="btn small" data-recurring-edit="${esc(r.id)}">Editar</button><button class="btn small danger" data-recurring-del="${esc(r.id)}">Excluir</button></div></td></tr>`;
  });
  el.innerHTML=tableOrEmpty(rows,['Despesa / veículo','Valor','Situação','Ações'],'Nenhuma despesa recorrente','Cadastre IPVA, seguro, parcelas ou outras despesas fixas para acompanhar os vencimentos.');
}
// Quilometragens reais do veículo (leituras de odômetro e registros com quilometragem), sem planejamentos
function readingsOf(v){
  const out=[];
  for(const arr of [data.odometers,data.maintenance,data.fuel,data.expenses])
    for(const r of arr||[]){
      if(r.vehicleId!==v.id||r.status==='planned')continue;
      const km=Number(r.km??r.odometer);
      if(!(km>0))continue;
      out.push({km,ts:recordTimestampMs(r)});
    }
  // saída e chegada das viagens (cronômetro ou registro manual) também são leituras do odômetro
  for(const r of data.readings||[])if(r.vehicleId===v.id&&Number(r.km)>0)out.push({km:Number(r.km),ts:Date.parse(r.at||r.date+'T12:00:00')});
  return out;
}
function lastReadingTs(v){
  let best=NaN;
  for(const x of readingsOf(v))if(Number.isFinite(x.ts)&&(!(best>=x.ts)))best=x.ts;
  if(!Number.isFinite(best)&&Number(v.initialOdometer)>0){const t=Date.parse(v.createdAt);if(Number.isFinite(t))best=t}
  return best;
}
function renderOdometerStale(v){
  const el=$('#odometerStaleNotice');
  if(!el)return;
  if(!v){el.style.display='none';el.textContent='';return}
  const ts=lastReadingTs(v);
  let msg='';
  if(!Number.isFinite(ts))msg=`Nenhuma quilometragem registrada para ${v.name}. Registre o odômetro para ativar o controle por quilômetro.`;
  else{
    const days=Math.floor((Date.now()-ts)/864e5);
    if(days>=ODOMETER_STALE_DAYS)msg=`A última quilometragem de ${v.name} foi registrada há ${days} dias (${fmtDate(isoDate(new Date(ts)))}). Atualize o odômetro.`;
  }
  el.style.display=msg?'block':'none';
  el.textContent=msg;
}
function vehicleCostSummary(v,now=new Date()){
  const sum=a=>a.reduce((s,r)=>s+(Number(r.cost)||0),0);
  const mine=arr=>(arr||[]).filter(r=>r.vehicleId===v.id);
  const all=[...mine(data.maintenance).filter(r=>r.status!=='planned'),...mine(data.fuel),...mine(data.expenses)];
  const total=sum(all);
  const sold=v.archived&&v.saleInfo?v.saleInfo:null;
  const saleValue=sold?Number(sold.value)||0:0;
  const dates=all.map(r=>r.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')).sort();
  const first=dates[0]||null;
  const readings=readingsOf(v);
  const last=currentOdometer(v.id);
  const initial=Number(v.initialOdometer)||0;
  const km=(initial>0&&last>initial)?last-initial:null;
  const end=sold?new Date(sold.date+'T12:00:00'):now;
  const years=first?(end-new Date(first+'T12:00:00'))/(365.25*864e5):null;
  const enoughHistory=years!==null&&years>=1/12;
  return {total,saleValue,netCost:total-saleValue,count:all.length,km,costPerKm:km?total/km:null,costPerYear:enoughHistory?total/years:null,first,endDate:sold?sold.date:null};
}
function renderVehicleCost(v){
  const el=$('#vehicleCostPanel');
  if(!el)return;
  if(!v){el.innerHTML='<p class="muted">Selecione um veículo para ver o custo.</p>';return}
  const s=vehicleCostSummary(v);
  const unit=data.settings.distanceUnit;
  const row=(l,val)=>`<div class="setting-row"><div><strong>${l}</strong></div><div>${val}</div></div>`;
  el.innerHTML=[
    row('Custo total registrado',money(s.total)),
    row('Quilometragem rodada desde o cadastro',s.km!==null?`${s.km.toLocaleString('pt-BR')} ${unit}`:'Indisponível (informe a quilometragem inicial e registre leituras)'),
    row('Custo por quilômetro',s.costPerKm!==null?`${money(s.costPerKm)} / ${unit}`:'Indisponível'),
    row('Custo médio por ano',s.costPerYear!==null?money(s.costPerYear):'Indisponível (menos de 1 mês de histórico)'),
    row('Registros considerados',String(s.count))
  ].join('')+'<p class="muted" style="margin-top:10px">Inclui manutenções realizadas, abastecimentos e despesas, inclusive recorrentes pagas. Planejamentos não entram no total.</p>';
}
function renderV14Panels(){
  applyListFilters();
  renderBackupReminder();
  renderTrips();
  renderGuideCard();
  renderVehicleIntervals();renderSaleReportCard();applyCollapsedCards();
  renderPartHistory();
  renderUpcomingServices();
  renderFuelPriceChart();
  renderChecklist();
  renderFuelConsumption();
  const en=$('#emptyStateNotice');
  if(en){const empty=!(data.vehicles||[]).length;en.style.display=empty?'block':'none';en.textContent=empty?'Primeiros passos: 1) cadastre o veículo em Veículos; 2) registre a quilometragem atual; 3) lance a última troca de óleo em Manutenção, marcando as peças trocadas. Se já usava o app em outro endereço ou aparelho, importe o backup em Backup e dados.':''}
  renderFuelKindSummary();
  const v=activeVehicle();
  renderOdometerStale(v);
  renderRecurring();
  renderVehicleCost(v);
}
function installBackgroundOptions(){
  for(const [mode,key,K] of [['light','bgLightDataUrl','Light'],['dark','bgDarkDataUrl','Dark']]){
    const label=mode==='light'?'claro':'escuro';
    const input=document.getElementById('bg'+K+'Input');
    const remove=document.getElementById('bg'+K+'Remove');
    if(input)input.addEventListener('change',async e=>{
      const f=e.target.files&&e.target.files[0];
      e.target.value='';
      if(!f)return;
      try{
        const url=await compressImageFile(f,900*1024);
        if(!/^data:image\/(jpeg|png|webp);base64,/.test(url))throw new Error('formato não suportado.');
        data.settings[key]=url;
        applyTheme();
        if(!persist('Imagem de fundo definida','Tema '+label)){refreshAll();return}
        refreshAll();
        notify('Imagem de fundo salva para o tema '+label+'.');
      }catch(err){notify('Não foi possível usar esta imagem: '+err.message)}
    });
    if(remove)remove.addEventListener('click',()=>{
      if(!data.settings[key])return;
      delete data.settings[key];
      delete data.settings[key.replace('DataUrl','BlobId')];
      applyTheme();
      if(persist('Imagem de fundo removida','Tema '+label))notify('Imagem de fundo removida do tema '+label+'.');
      else refreshAll();
    });
  }
}
function installV14Events(){
  document.addEventListener('click',e=>{
    if(e.target.closest('#newRecurring')){openRecurringForm();return}
    const p=e.target.closest('[data-recurring-pay]');if(p){payRecurring(p.dataset.recurringPay);return}
    const ed=e.target.closest('[data-recurring-edit]');if(ed){openRecurringForm(ed.dataset.recurringEdit);return}
    const dl=e.target.closest('[data-recurring-del]');if(dl){deleteRecurring(dl.dataset.recurringDel);return}
    const sv=e.target.closest('[data-sell-vehicle]');if(sv){openSaleForm(sv.dataset.sellVehicle);return}
  });
}

// ===== v1.5: venda ou baixa de veículo e comparação por tipo de combustível =====
const FUEL_KINDS=['Gasolina','Etanol','Diesel','GNV','Outro'];
const SALE_LABELS={sold:'venda',transferred:'transferência',written_off:'baixa'};
function fuelKindField(r){
  const cur=r.fuelKind||'';
  return `<div class="field"><label for="f-kind">Combustível</label><select id="f-kind" name="fuelKind"><option value="">Não informado</option>${FUEL_KINDS.map(k=>`<option value="${esc(k)}" ${cur===k?'selected':''}>${esc(k)}</option>`).join('')}</select><small>Registre o combustível realmente colocado no tanque. Em carro flex, registre cada abastecimento separadamente.</small></div>`;
}
function openSaleForm(id){
  const v=vehicleById(id);
  if(!v||v.archived)return;
  openModal(`Venda ou baixa: ${v.name}`,`<form id="saleForm"><div class="formgrid">
    <div class="field full form-section"><strong>Tipo de saída</strong></div><div class="field full"><label for="s-type">Tipo *</label><select id="s-type"><option value="sold">Venda</option><option value="transferred">Transferência (sem valor)</option><option value="written_off">Baixa (perda total, sinistro ou desmanche)</option></select></div>
    <div class="field"><label for="s-date">Data *</label><input id="s-date" type="date" required value="${today()}"></div>
    <div class="field full form-section"><strong>Valor e observação</strong></div><div class="field"><label for="s-value">Valor recebido (R$)</label><input id="s-value" type="text" inputmode="decimal" data-decimal="1" min="0" step="0.01" value="0"><small>Só a venda registra valor recebido.</small></div>
    <div class="field full"><label for="s-notes">Observação</label><input id="s-notes" maxlength="200" placeholder="Ex.: comprador, motivo ou número do boletim"></div>
  </div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn danger">Confirmar</button></div></form>`);
  $('#cancelForm').onclick=closeModal;
  $('#saleForm').onsubmit=e=>{e.preventDefault();saveSale(id)};
}
async function saveSale(id){
  const v=vehicleById(id);
  if(!v||v.archived){closeModal();return}
  const type=document.querySelector('#s-type').value;
  const date=document.querySelector('#s-date').value;
  const value=Number(document.querySelector('#s-value').value)||0;
  const notes=document.querySelector('#s-notes').value.trim();
  if(!date){notify('Informe a data.');return}
  if(!(value>=0)){notify('Valor inválido.');return}
  if(type!=='sold'&&value>0){notify('Só a venda registra valor recebido. Para transferência ou baixa, use 0.');return}
  const label=SALE_LABELS[type]||'saída';
  if(!await askConfirm(`Confirmar ${label} de "${v.name}" em ${fmtDate(date)}? O veículo sairá da lista ativa e todo o histórico será preservado.`))return;
  v.archived=true;
  v.saleInfo={type,date,value,notes,recordedAt:new Date().toISOString()};
  if(v.isPrimary){v.isPrimary=false;const next=activeVehicles().find(x=>x.id!==id);if(next)next.isPrimary=true}
  closeModal();
  if(!persist('Veículo vendido ou baixado',`${v.name}: ${label}`)){refreshAll();return}
  refreshAll();
  notify('Registro salvo; histórico preservado.');
}
function saleLine(v){
  const s=v.saleInfo;
  const sum=vehicleCostSummary(v);
  const unit=data.settings.distanceUnit;
  const head={sold:'Vendido',transferred:'Transferido',written_off:'Baixado'}[s.type]||'Saiu da garagem';
  const price=s.type==='sold'?` por ${money(s.value)}`:'';
  const perKm=sum.costPerKm!==null?` · ${money(sum.costPerKm)}/${unit}`:'';
  return `<small class="vehicle-count">${head} em ${fmtDate(s.date)}${price} · custo total ${money(sum.total)} · custo líquido ${money(sum.netCost)}${perKm}</small>`;
}
function fuelKindSummary(vehicleId){
  const kindOf=r=>r.fuelKind||'Não informado';
  const entries=[...data.fuel].filter(r=>r.vehicleId===vehicleId&&r.date).sort((a,b)=>(a.odometer?Number(a.odometer):Infinity)-(b.odometer?Number(b.odometer):Infinity)||a.date.localeCompare(b.date));
  const valid=entries.filter(r=>Number(r.odometer)>0&&Number(r.liters)>0);
  const full=valid.filter(r=>r.fullTank);
  const by={};
  const bucket=k=>by[k]||(by[k]={fills:0,liters:0,cost:0,distance:0,intLiters:0,intCost:0,intervals:0});
  for(const r of valid){const x=bucket(kindOf(r));x.fills++;x.liters+=Number(r.liters);x.cost+=Number(r.cost)||0}
  for(let i=1;i<full.length;i++){
    const prev=full[i-1],cur=full[i];
    const distance=Number(cur.odometer)-Number(prev.odometer);
    const between=valid.filter(r=>Number(r.odometer)>Number(prev.odometer)&&Number(r.odometer)<=Number(cur.odometer));
    const liters=between.reduce((s,r)=>s+Number(r.liters),0);
    const cost=between.reduce((s,r)=>s+(Number(r.cost)||0),0);
    const burned=new Set(valid.filter(r=>Number(r.odometer)>=Number(prev.odometer)&&Number(r.odometer)<Number(cur.odometer)).map(kindOf)); // o que se repõe agora foi queimado antes
    if(distance>0&&liters>0){const x=bucket(burned.size===1?[...burned][0]:'Misto');x.distance+=distance;x.intLiters+=liters;x.intCost+=burned.size===1&&Number(prev.cost)>0?liters*Number(prev.cost)/Number(prev.liters):cost;x.intervals++}
  }
  return Object.entries(by).map(([kind,x])=>({kind,...x,
    avgPrice:x.liters>0?x.cost/x.liters:null,
    kmPerL:x.intLiters>0?x.distance/x.intLiters:null,
    costPerKm:x.distance>0?x.intCost/x.distance:null})).sort((p,q)=>p.kind.localeCompare(q.kind));
}
function renderFuelKindSummary(){
  const el=$('#fuelKindSummary');
  if(!el)return;
  const v=activeVehicle();
  if(!v){el.innerHTML='';return}
  const unit=data.settings.distanceUnit;
  const rows=fuelKindSummary(v.id);
  if(!rows.length){el.innerHTML='<p class="muted">Registre abastecimentos com litros e quilometragem para comparar.</p>';return}
  const tbl=tableOrEmpty(rows.map(r=>`<tr><td><strong>${esc(r.kind)}</strong></td><td>${r.fills}</td><td>${Number(r.liters).toLocaleString('pt-BR',{maximumFractionDigits:1})} L</td><td>${r.avgPrice!==null?money(r.avgPrice)+'/L':'—'}</td><td>${r.kmPerL!==null?r.kmPerL.toLocaleString('pt-BR',{maximumFractionDigits:2})+' '+unit+'/L':'—'}</td><td>${r.costPerKm!==null?money(r.costPerKm)+'/'+unit:'—'}</td></tr>`),['Combustível','Abastecimentos','Litros','Preço médio','Consumo','Custo por km'],'Sem dados','');
  const priced=rows.filter(r=>r.costPerKm!==null&&r.costPerKm>0);
  let verdict='<p class="muted">Para comparar combustíveis, registre pelo menos dois trechos entre tanques cheios de tipos diferentes.</p>';
  if(priced.length>=2){
    const sorted=[...priced].sort((p,q)=>p.costPerKm-q.costPerKm);
    const best=sorted[0],worst=sorted[sorted.length-1];
    const pct=(worst.costPerKm/best.costPerKm-1)*100;
    verdict=`<p><strong>Melhor custo por ${unit} no seu uso: ${esc(best.kind)}.</strong> ${esc(worst.kind)} custa ${pct.toLocaleString('pt-BR',{maximumFractionDigits:0})}% a mais por ${unit}. Base: ${best.intervals} trecho(s) para ${esc(best.kind)} e ${worst.intervals} para ${esc(worst.kind)}.${best.intervals<2||worst.intervals<2?' Amostra pequena: com menos de 2 trechos por tipo, a diferença pode mudar com o uso.':''}</p>`;
  }
  el.innerHTML=tbl+verdict+'<p class="muted" style="margin-top:8px">Cada trecho entre dois tanques cheios é atribuído ao combustível do abastecimento que fecha o trecho. Se o tanque misturar tipos, a comparação perde precisão.</p>';
}

function dataUrlToObjectUrl(dataUrl){
  const [head,b64]=dataUrl.split(',');
  const mime=(head.match(/^data:([^;]+)/)||[])[1]||'application/octet-stream';
  const bin=atob(b64);const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes],{type:mime}));
}
function monthlyVariationRows(months,monthly){
  return months.map(m=>{
    const [y,mo]=m.split('-').map(Number);
    const prev=(()=>{const d=new Date(y,mo-2,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})();
    const cur=monthly[m]||0;
    if(!(prev in monthly))return `<tr><td>${esc(m)}</td><td>${money(cur)}</td><td>—</td></tr>`;
    const base=monthly[prev];
    const diff=cur-base;
    const pct=base>0?` (${diff>=0?'+':''}${(diff/base*100).toLocaleString('pt-BR',{maximumFractionDigits:1})}%)`:'';
    return `<tr><td>${esc(m)}</td><td>${money(cur)}</td><td>${diff>0?'+':''}${money(diff)}${pct}</td></tr>`;
  }).join('');
}
// ===== v1.6: itens essenciais, revisão por peça e combustível pelos odômetros =====
const SERVICE_PARTS=[
  {key:'oil',label:'Óleo e filtro de óleo',km:10000,months:12,ref:'Referência genérica Honda (10.000 km ou 12 meses; uso severo: 5.000 km ou 6 meses). Confirme no manual do seu ano/modelo'},
  {key:'air',label:'Filtro de ar',km:20000,months:null,ref:'Referência de manual de outra geração (Civic 2014): confirme no manual do seu ano/modelo'},
  {key:'fuelFilter',label:'Filtro de combustível',km:10000,months:null,ref:'Referência de manual de outra geração (Civic 2014): confirme no manual do seu ano/modelo'},
  {key:'plugs',label:'Velas de ignição (irídio)',km:60000,months:null,ref:'Referência de manual de outra geração (Civic 2014): confirme no manual do seu ano/modelo'},
  {key:'belt',label:'Correia dentada',km:null,months:null,ref:'Intervalo não confirmado: informe em Configurações, conforme o manual do seu carro'},
  {key:'tires',label:'Pneus (rodízio ou troca)',km:null,months:null,ref:'Sem intervalo de referência: defina no cadastro do veículo'},
  {key:'brakes',label:'Pastilhas e discos de freio',km:null,months:null,ref:'Sem intervalo de referência: defina no cadastro do veículo'},
  {key:'alignment',label:'Alinhamento e balanceamento',km:null,months:null,ref:'Sem intervalo de referência: defina no cadastro do veículo'}
];
function partInterval(p,vehicleId){const o=((vehicleById(vehicleId)||{}).intervals||{})[p.key];if(o&&(o.km||o.months))return {km:Number(o.km)||null,months:Number(o.months)||null};if(p.key==='belt')return {km:null,months:null};return {km:p.km,months:p.months}}
function addMonthsIso(iso,m){const [y,mo,d]=iso.split('-').map(Number);return isoDate(new Date(y,mo-1+m,d,12))}
function applyPartSchedules(rec,editId=null){
  if(!Array.isArray(rec.parts)||!rec.parts.length)return;
  const isNewer=m=>{const d=String(m.date||'').localeCompare(String(rec.date||''));return d>0||(d===0&&Number(m.odometer||0)>Number(rec.odometer||0))};
  data.plannedServices=data.plannedServices||[];
  for(const key of rec.parts){
    const p=SERVICE_PARTS.find(x=>x.key===key);
    if(!p)continue;
    // Editar uma troca antiga não pode sobrescrever a revisão calculada a partir de uma troca mais recente
    if((data.maintenance||[]).some(m=>m.id!==editId&&m.vehicleId===rec.vehicleId&&m.status!=='planned'&&Array.isArray(m.parts)&&m.parts.includes(key)&&isNewer(m)))continue;
    data.plannedServices=data.plannedServices.filter(x=>!(x.autoPart===key&&x.vehicleId===rec.vehicleId));
    const iv=partInterval(p,rec.vehicleId);
    const odo=Number(rec.odometer)||0;
    const nextOdometer=iv.km&&odo>0?odo+iv.km:'';
    const nextDate=iv.months&&rec.date?addMonthsIso(rec.date,iv.months):'';
    if(!nextOdometer&&!nextDate)continue;
    const now=new Date().toISOString();
    data.plannedServices.push({id:uid(),vehicleId:rec.vehicleId,title:'Revisão: '+p.label,status:'pending',priority:'normal',nextDate,nextOdometer,autoPart:key,shop:'',createdAt:now,updatedAt:now});
  }
}
function checklistOf(vehicleId){return (data.checklist||[]).filter(x=>x.vehicleId===vehicleId)}
function addChecklistItem(){
  const inp=document.getElementById('checkNew');
  const name=(inp&&inp.value||'').trim();
  if(!name){notify('Digite o nome do item.');return}
  const v=activeVehicle();
  if(!v){notify('Selecione um veículo ativo.');return}
  data.checklist=data.checklist||[];
  if(data.checklist.some(x=>x.vehicleId===v.id&&x.name.toLowerCase()===name.toLowerCase())){notify('Este item já está na lista.');return}
  data.checklist.push({id:uid(),vehicleId:v.id,name:name.slice(0,120),checked:false,createdAt:new Date().toISOString()});
  if(!persist('Item essencial adicionado',name)){refreshAll();return}
  refreshAll();
}
function toggleChecklist(id){
  const it=(data.checklist||[]).find(x=>x.id===id);
  if(!it)return;
  it.checked=!it.checked;
  if(!persist('Item essencial atualizado',it.name)){refreshAll();return}
  refreshAll();
}
async function removeChecklist(id){
  const it=(data.checklist||[]).find(x=>x.id===id);
  if(!it)return;
  if(!await askConfirm(`Remover "${it.name}" da lista?`))return;
  data.checklist=data.checklist.filter(x=>x.id!==id);
  if(!persist('Item essencial removido',it.name)){refreshAll();return}
  refreshAll();
}
function renderChecklist(){
  const el=$('#checklistPanel');
  if(!el)return;
  const v=activeVehicle();
  if(!v){el.innerHTML='<p class="muted">Selecione um veículo ativo para montar a lista.</p>';return}
  const items=checklistOf(v.id);
  const ok=items.filter(x=>x.checked).length;
  el.innerHTML='<div class="record-actions" style="margin-bottom:10px"><input id="checkNew" maxlength="120" placeholder="Ex.: triângulo, macaco, chave de roda" style="flex:1;min-width:0"><button class="btn small primary" id="checkAdd" type="button">Adicionar</button></div>'
    +(items.length
      ?`<p class="muted">${ok} de ${items.length} itens conferidos</p>`+items.map(x=>`<div class="setting-row"><label style="display:flex;gap:10px;align-items:center;min-width:0;cursor:pointer"><input type="checkbox" data-check-toggle="${esc(x.id)}" ${x.checked?'checked':''}><span style="${x.checked?'text-decoration:line-through;opacity:.75':''}">${esc(x.name)}</span></label><button class="btn small danger" data-check-del="${esc(x.id)}" type="button">Remover</button></div>`).join('')
      :'<p class="muted">Nenhum item cadastrado. Adicione o que você considera essencial no carro.</p>');
}
function fuelConsumption(vehicleId){
  const fills=data.fuel.filter(r=>r.vehicleId===vehicleId&&Number(r.odometer)>0).sort((a,b)=>Number(a.odometer)-Number(b.odometer));
  const full=fills.filter(r=>r.fullTank===true&&Number(r.liters)>0);
  const rows=[];
  let realL=0,realD=0;
  for(let i=1;i<full.length;i++){
    const a=full[i-1],b=full[i];
    const d=Number(b.odometer)-Number(a.odometer);
    if(d<=0)continue;
    const L=fills.filter(r=>Number(r.odometer)>Number(a.odometer)&&Number(r.odometer)<=Number(b.odometer)).reduce((s,r)=>s+(Number(r.liters)||0),0);
    if(!(L>0))continue;
    rows.push({from:a.date,to:b.date,km:d,liters:L,kind:'real'});
    realL+=L;realD+=d;
  }
  const base=realD>0&&realL>0?realD/realL:null;
  const lastKm=odometerSeries(vehicleId).reduce((m,x)=>Math.max(m,x.km),0);
  if(full.length){
    const last=full[full.length-1];
    const d=lastKm-Number(last.odometer);
    if(d>0)rows.push({from:last.date,to:'última leitura',km:d,liters:base?d/base:null,kind:base?'estimado':'sem base'});
  }
  const estL=rows.filter(r=>r.kind==='estimado').reduce((s,r)=>s+r.liters,0);
  return {rows,realL,estL,base,hasFull:full.length>0,lastKm};
}
function renderFuelConsumption(){
  const el=$('#fuelConsumptionPanel');
  if(!el)return;
  const v=activeVehicle();
  if(!v){el.innerHTML='';return}
  const c=fuelConsumption(v.id);
  if(!c.hasFull){el.innerHTML='<p class="muted">Marque abastecimentos como tanque cheio e informe os litros. Com dois tanques cheios registrados, o app calcula o consumo real e estima o combustível gasto nas leituras seguintes.</p>';return}
  const unit=data.settings.distanceUnit;
  const fmtL=n=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1})+' L';
  const summary=`<div class="setting-row"><div><strong>Litros reais (abastecimentos)</strong><small>Entre tanques cheios</small></div><div>${fmtL(c.realL)}</div></div>`
    +`<div class="setting-row"><div><strong>Litros estimados (trecho em aberto)</strong><small>Do último tanque cheio até a última leitura</small></div><div>${fmtL(c.estL)}</div></div>`
    +`<div class="setting-row"><div><strong>Consumo médio real</strong><small>Base usada na estimativa</small></div><div>${c.base?c.base.toLocaleString('pt-BR',{maximumFractionDigits:2})+' '+unit+'/L':'—'}</div></div>`;
  const tbl=tableOrEmpty(c.rows.map(r=>`<tr><td>${esc(fmtDate(r.from))} → ${esc(r.to==='última leitura'?r.to:fmtDate(r.to))}</td><td>${Number(r.km).toLocaleString('pt-BR')} ${unit}</td><td>${r.liters==null?'—':fmtL(r.liters)}</td><td>${r.kind==='real'?'Real':r.kind==='estimado'?'Estimativa':'Sem base'}</td></tr>`),['Período','Distância','Litros','Origem'],'Sem trechos','');
  el.innerHTML=summary+tbl;
}
function installSettingsEvents(){
  document.addEventListener('click',e=>{if(e.target.closest('#confirmOilBtn')){const v=activeVehicle();if(!v)return;v.intervals=v.intervals||{};v.intervals.oil={km:10000,months:12,confirmed:true};scheduleOilChange(v);if(!persist('Troca de óleo confirmada',v.name)){refreshAll();return}refreshAll();notify('Troca de óleo confirmada: 10.000 km / 12 meses.')}});
}
function installV16Events(){
  document.addEventListener('click',e=>{
    if(e.target.closest('#checkAdd')){addChecklistItem();return}
    const del=e.target.closest('[data-check-del]');
    if(del){removeChecklist(del.dataset.checkDel);return}
  });
  document.addEventListener('change',e=>{
    const t=e.target.closest&&e.target.closest('[data-check-toggle]');
    if(t){toggleChecklist(t.dataset.checkToggle);return}
  });
}
// ===== v1.7: litros calculados a partir do preço do litro e do valor total =====
// 3.2.0: aceita 1.234,56 / 1234,56 / 1234.56 / 1,234.56. Ponto sozinho com 1 ocorrência continua sendo decimal (ex.: 5.899/L).
function parseDecStr(v){
  let s=String(v==null?'':v).trim().replace(/^R\$/i,'').replace(/\s/g,'');
  if(s==='')return '';
  const nc=(s.match(/,/g)||[]).length,nd=(s.match(/\./g)||[]).length;
  if(nc&&nd){
    const dec=s.lastIndexOf(',')>s.lastIndexOf('.')?',':'.',th=dec===','?'.':',';
    const parts=s.split(dec);if(parts.length!==2)return null;
    const intRe=th==='.'?/^\d{1,3}(\.\d{3})+$/:/^\d{1,3}(,\d{3})+$/;
    if(!intRe.test(parts[0]))return null;
    s=parts[0].split(th).join('')+'.'+parts[1];
  }else if(nc){if(nc>1)return null;s=s.replace(',','.')}
  else if(nd>1){if(!/^\d{1,3}(\.\d{3})+$/.test(s))return null;s=s.split('.').join('')}
  return /^\d+(\.\d+)?$/.test(s)?s:null;
}
function parseDec(v){const r=parseDecStr(v);return r===null||r===''?NaN:Number(r)}
// ===== 3.4.0: cronômetro de trajeto ("time attack" como referência) =====
// O tempo é calculado pela hora de largada (Date.now), não por um contador: não atrasa com a tela apagada.
// Por escolha do usuário, o trajeto em andamento NÃO é salvo se o app for fechado (fica só na memória).
const TA_ORIENT_KEY='garagemTaOrientation';
const ta={state:'idle',startAt:0,endAt:0,timer:null,wake:null,watch:null,gps:null,pending:null,hold:null,orient:'portrait',locked:false,startKm:null,vehicleId:null,useMap:false,map:null,mapLine:null,mapOutline:null,mapMe:null,mapCenter:null,mapFixed:false,follow:true,speed:NaN,speedAt:0,maxSpeed:0,avgSpeed:0,lastFixForSpeed:null,limitOnline:false,limit:{manual:null,auto:null,status:''},sound:true,beeps:0,ghosts:[],ghostsOn:true,ghostRoute:null,lastFix:null,overSec:0,overMax:0};
const fmtDur=ms=>{const s=Math.max(0,Math.round(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return `${h}:${String(m).padStart(2,'0')}:${String(x).padStart(2,'0')}`};
const fmtDiff=ms=>{const s=Math.round(Math.abs(ms)/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;const body=h?`${h}:${String(m).padStart(2,'0')}:${String(x).padStart(2,'0')}`:`${m}:${String(x).padStart(2,'0')}`;return (ms<0?'−':'+')+body};
const fmtClock=ts=>new Date(ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
const fmtKm=km=>Number(km).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
const placeNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const runDate=r=>isoDate(new Date(r.startAt));
// --- recordes: os 10 melhores tempos de cada trajeto, com nome; os 3 primeiros com percurso gravado viram fantasmas ---
const TOP_N=10,PLAYER_KEY='garagemTaPlayer';
// 4.0.0: barra de tolerância. Gasta (km/h acima do limite) × segundos e não recarrega: +3 km/h esvazia em 3 min, +10 km/h em 54 s (no limite estimado, o dobro do tempo)
const TOL_BUDGET=540,TOL_EST=.5; // 4.27.0: 25% mais rápida, a pedido do dono (3 km/h acima = 3 min). Limite estimado pelo CTB gasta a metade
// 4.9.4: o limite não tem tolerância. Passou do limite (pelo número que o velocímetro mostra, já arredondado), a barra começa a gastar.
const overAt=lim=>lim+.5;
// Safe: com o carro andando a tela fica só com velocidade, limite e rota. Largada e parada sem toque.
let emMovimento=false,paradoDesde=0,vigiaId=null,vigiaN=0,vigiaT0=0,vigiaAnt=null;
const CHEGOU_M=60,CHEGOU_MS=8000,PARADO_MS=300000,BRUSCO_GPS=3; // m, ms, ms, m/s²
function movimentoUi(v){
  const era=emMovimento;emMovimento=ta.state==='running'&&(Number.isFinite(v)?v>8||emMovimento&&v>0:emMovimento);
  const r=$('#timeAttack');if(r)r.classList.toggle('movendo',emMovimento);
  if(emMovimento&&!era){$$('#timeAttack .sheet-back.open').forEach(e=>e.classList.remove('open'));document.querySelector('.gj-lj [data-lj="sair"]')?.click()}
}
function destinoAtual(){
  const pi=ta.pistaId&&pistaById(ta.pistaId);if(pi){const t=runTrack(pi);return t.length?ptOf(t[t.length-1]):null}
  const l=NAV.r&&NAV.r.line;return l&&l.length?ptOf(l[l.length-1]):null;
}
function paradaAutomatica(){
  const v=Number.isFinite(ta.speed)?ta.speed:ta.antV?ta.antV.v:NaN,agora=Date.now(),g=ta.gps; // GPS calado com o carro parado não zera a espera
  if(!Number.isFinite(v)||v>3||!g||g.meters<200||!ta.lastFix){paradoDesde=0;return}
  paradoDesde=paradoDesde||agora;
  const d=destinoAtual(),chegou=d&&haversine(ta.lastFix,d)<=CHEGOU_M;
  if(chegou&&agora-paradoDesde>=CHEGOU_MS||!d&&agora-paradoDesde>=PARADO_MS){const t=paradoDesde;paradoDesde=0;stopTa(t)}
}
// com a tela do cronômetro aberta e parada: três leituras seguidas a 10 km/h ou mais dão a largada
function vigiaLargada(ligar){
  const G=navigator.geolocation;
  if(!ligar){if(vigiaId!==null&&G){try{G.clearWatch(vigiaId)}catch(e){}}vigiaId=null;vigiaN=0;vigiaAnt=null;return}
  if(!G||!G.watchPosition||vigiaId!==null)return;
  try{vigiaId=G.watchPosition(p=>{
    const c=p.coords,fix={lat:c.latitude,lon:c.longitude,ts:p.timestamp||Date.now()},a=vigiaAnt;vigiaAnt=fix;
    if(ta.state!=='idle'||$('#timeAttack').hidden||document.hidden||!(c.accuracy<=30)||document.querySelector('.modalback.open,#timeAttack .sheet-back.open,#pistaScreen:not([hidden])')){vigiaN=0;return}
    let kmh=Number.isFinite(c.speed)&&c.speed>=0?c.speed*3.6:a&&fix.ts>a.ts?haversine(a,fix)/(fix.ts-a.ts)*3600:0;
    if(kmh>=10&&kmh<260){if(!vigiaN++)vigiaT0=Date.now();if(vigiaN>=3&&activeVehicle()){const t0=vigiaT0;vigiaLargada(false);startTa();ta.startAt=t0;updateTaView()}}else vigiaN=0;
  },()=>{},{enableHighAccuracy:true,maximumAge:1000})}catch(e){vigiaId=null}
}
// campeonatos: cada um abre quando o anterior termina; o Bronze, quando uma pista tem 10 fantasmas
const CUPS=[{id:'bronze',name:'Bronze',n:3},{id:'prata',name:'Prata',n:4},{id:'ouro',name:'Ouro',n:5},{id:'platina',name:'Platina',n:10}];
const CUP_PTS=[10,8,7,6,5],CUP_PEN=2,CUP_GHOSTS=10,CAR_KEY='garagemTaCar';
const {COLORS:CAR_COLORS,CARS,EXO,SEC,color:carColor,art:carArt}=window.GFCars; // desenhos em js/cars.js, os mesmos da página de quem assiste
function cleanPlayer(x){return [...String(x||'').replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim().toUpperCase()].slice(0,10).join('').trim()}
const byTime=(a,b)=>a.durationMs-b.durationMs||String(a.startAt).localeCompare(String(b.startAt)); // empate: vale quem fez primeiro
// ordem do ranking: tempo acima do limite conta +2 s (só na ordem). Assim, com até 2 s de diferença, quem respeitou o limite fica na frente, e a ordem nunca fica circular.
// Os segundos são arredondados como aparecem na tela.
const LIMIT_EDGE=2,secsOf=r=>Math.round(r.durationMs/1000),rankKey=r=>secsOf(r)+(isOver(r)?LIMIT_EDGE:0);
const pontosDe=r=>Number.isFinite(r.score)?r.score:-1;
const byRank=(a,b)=>pontosDe(b)-pontosDe(a)||isOver(a)-isOver(b)||byTime(a,b); // Safe: vale quem dirigiu melhor
function rankable(k){ // um registro por nome: vale o tempo mais recente; tempos sem nome não são agrupados
  const rs=timedRuns().filter(r=>routeKey(r.from,r.to)===k),last=new Map();
  rs.forEach(r=>{if(!r.player)return;const n=placeNorm(r.player),c=last.get(n);if(!c||String(r.startAt)>=String(c.startAt))last.set(n,r)});
  return rs.filter(r=>!r.player||last.get(placeNorm(r.player))===r);
}
const topRuns=k=>rankable(k).sort(byRank).slice(0,TOP_N);
const ghostRuns=k=>topRuns(k).filter(isGhostable);
function knownPlayers(){const n=new Map();[...timedRuns()].sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt))).forEach(r=>{if(r.player&&!n.has(r.player))n.set(r.player,1)});return [...n.keys()].slice(0,8)}
function boardHtml(k,o={}){
  const top=topRuns(k),gh=ghostRuns(k).map(r=>r.id),tie=['ouro','prata','bronze'],pi=pistaOf(k);
  const rows=top.map((r,i)=>`<li class="hs-row ${tie[i]||''}${isOver(r)?' over':isClean(r)?' clean':''}${r.id===o.hl?' hl':''}"><span class="hs-pos">${i+1}º</span><span class="hs-who"><b class="${r.player?'':'anon'}">${esc(r.player||'SEM NOME')}</b>${chefeTitulo(r.player)?'<em class="hs-titulo">⚔ Mata-chefe</em>':''}<small>${Number.isFinite(r.score)?r.score+' pts':'recorde preservado'} · ${fmtDate(runDate(r))} · ${esc(vehicleName(r.vehicleId))}</small></span><span class="hs-marks">${gh.includes(r.id)?`<svg class="ic" role="img" aria-label="Fantasma"><use href="#i-ghost"/></svg>`:''}${o.edit&&pi&&isGhostable(r)?`<button type="button" class="hs-chefe${chefeDe(pi.id)?.run.id===r.id?' on':''}" data-run-chefe="${esc(r.id)}" data-chefe-pista="${esc(pi.id)}" aria-label="Marcar ${i+1}º como chefe">⚔</button>`:''}</span><span class="hs-time">${fmtDur(r.durationMs)}</span>${o.edit?`<button type="button" class="hs-edit" data-run-name="${esc(r.id)}" aria-label="${r.player?'Mudar':'Colocar'} nome do ${i+1}º lugar">✎</button>`:''}${overBadge(r)}${!isOver(r)&&top.slice(i+1).some(x=>isOver(x)&&secsOf(x)<=secsOf(r))?'<em class="hs-flag up">▲ À frente de tempo acima do limite (diferença de até 2 s)</em>':''}${offPath(pi,r)?'<em class="hs-flag nd">Percurso diferente do desenho da pista</em>':''}</li>`);
  if(o.fill)for(let i=top.length;i<TOP_N;i++)rows.push(`<li class="hs-row vaga"><span class="hs-pos">${i+1}º</span><span class="hs-who"><b>---</b></span><span class="hs-marks"></span><span class="hs-time">-:--:--</span></li>`);
  const c=top.filter(isClean).length,v=top.filter(isOver).length;
  return `<div class="hs"><div class="hs-title">Top 10 ${pi?'· '+esc(pi.name):'do trajeto'}</div>${top.length?`<div class="hs-sum"><span class="ok">★ ${c} dentro do limite</span><span class="bad">✖ ${v} acima</span>${top.length-c-v?`<span>${top.length-c-v} sem verificação</span>`:''}</div>`:''}<ol class="hs-list">${rows.join('')}</ol><p class="hs-note">${gh.length>=0?'Ordem por pontos de regularidade; o tempo é só informação.':'Sem percurso gravado, por isso não há fantasma.'} Cada nome aparece uma vez, com o tempo mais recente. Fica em vermelho quem passou do limite. Respeitar o limite da via é responsabilidade do condutor.</p></div>`;
}
function nameForm(r){
  let last='';try{last=cleanPlayer(localStorage.getItem(PLAYER_KEY))}catch(e){}
  const names=knownPlayers();
  return `<form class="hs-form" id="hsForm"><label for="hsName">Seu nome no Top 10</label><div class="hs-entry"><input id="hsName" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" placeholder="NOME" value="${esc(r.player||last)}"><button type="submit" class="btn primary">Gravar</button></div>${names.length?`<div class="hs-names">${names.map(n=>`<button type="button" class="btn small" data-hs-pick="${esc(n)}">${esc(n)}</button>`).join('')}</div>`:''}</form>`;
}
function wireNameForm(id,done){
  const f=$('#hsForm');if(!f)return;
  f.addEventListener('click',e=>{const b=e.target.closest('[data-hs-pick]');if(b)$('#hsName').value=b.dataset.hsPick});
  f.addEventListener('submit',e=>{e.preventDefault();
    const n=cleanPlayer($('#hsName').value);if(!n){notify('Digite um nome de até 10 letras.');$('#hsName').focus();return}
    const r=timedRuns().find(x=>x.id===id);if(!r){notify('Este tempo não existe mais.');return}
    const k=routeKey(r.from,r.to),others=timedRuns().filter(x=>x!==r&&x.player&&routeKey(x.from,x.to)===k&&placeNorm(x.player)===placeNorm(n));
    const hadCup=cupOpen('bronze');r.player=n;if(saveQuiet()===false)return;
    const newer=others.some(x=>String(x.startAt)>String(r.startAt)),msg=!others.length?'Nome gravado.':newer?`${n} já tem um tempo mais recente; o ranking mostra o mais recente.`:`Tempo de ${n} atualizado no ranking.`;
    try{localStorage.setItem(PLAYER_KEY,n)}catch(x){}
    renderTimedRuns();done(n,!hadCup&&cupOpen('bronze')?'Campeonato Bronze desbloqueado! Abra em Viagens.':msg);
  });
}
function openNameEdit(id){
  const r=timedRuns().find(x=>x.id===id);if(!r)return;
  openModal('Nome no Top 10',`<p class="muted">${esc(r.from)} → ${esc(r.to)} · ${fmtDur(r.durationMs)} · ${fmtDate(runDate(r))}</p>${nameForm(r)}`);
  wireNameForm(id,(n,msg)=>{closeModal();notify(msg)});
  setTimeout(()=>{const i=$('#hsName');i&&i.select()},60);
}
function openBoard(k){const b=$('#taBoardSheet');b.innerHTML=`<div class="sheet mu-sheet"><h2>Recordes</h2>${(()=>{const r=topRuns(k)[0];return r?`<p class="lp-note">${esc(r.from)} → ${esc(r.to)}</p>`:''})()}${boardHtml(k,{fill:true})}<div class="lp-actions"><button type="button" class="btn primary" data-board-close>Fechar</button></div></div>`;b.classList.add('open');b.querySelector('[data-board-close]').focus({preventScroll:true})}
const routeKey=(from,to)=>placeNorm(from)+' → '+placeNorm(to);
function timedRuns(){return Array.isArray(data.timedRuns)?data.timedRuns:[]}
// --- 3.10.0: pistas = trajetos gravados com nome. Os tempos continuam agrupados por origem e destino; a pista guarda o desenho. ---
const pistas=()=>Array.isArray(data.tracks)?data.tracks:[];
const pistaById=id=>pistas().find(t=>t.id===id);
const pistaOf=k=>pistas().find(t=>routeKey(t.from,t.to)===k);
function cleanTrackName(x){return [...String(x||'').replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim()].slice(0,24).join('').trim()}
function sanitizeTracks(list){
  const seen=new Set();
  return (Array.isArray(list)?list:[]).slice(0,50).map(t=>{
    if(!t||typeof t!=='object')return null;const name=cleanTrackName(t.name),from=String(t.from||'').slice(0,80),to=String(t.to||'').slice(0,80),k=routeKey(from,to);
    if(!name||!from||!to||seen.has(k)||typeof t.trk!=='string'||decTrack(t.trk).length<2)return null;seen.add(k);
    return {id:String(t.id||uid()).slice(0,60),name,from,to,trk:t.trk,km:Math.max(0,Number(t.km)||0),createdAt:String(t.createdAt||'').slice(0,30)};
  }).filter(Boolean);
}
const ptOf=x=>({lat:x[0],lon:x[1]});
function pathKm(tr){let m=0;for(let i=1;i<tr.length;i++)m+=haversine(ptOf(tr[i-1]),ptOf(tr[i]));return Math.round(m/10)/100}
function sampleLine(tr,n=40){ // n pontos igualmente espaçados ao longo do traçado
  const acc=[0];for(let i=1;i<tr.length;i++)acc.push(acc[i-1]+haversine(ptOf(tr[i-1]),ptOf(tr[i])));
  const out=[];let i=1;
  for(let k=0;k<n;k++){const d=acc[acc.length-1]*k/(n-1);while(i<tr.length-1&&acc[i]<d)i++;const a=tr[i-1],b=tr[i],f=Math.max(0,Math.min(1,(d-acc[i-1])/((acc[i]-acc[i-1])||1)));out.push({lat:a[0]+f*(b[0]-a[0]),lon:a[1]+f*(b[1]-a[1])})}
  return out;
}
const sameWay=(a,b)=>{const q=sampleLine(a);return q.filter(x=>distToTrack(b,x).d<=90).length>=q.length*.85};
const matchCache=new Map();
function matchesPista(pi,tr){ // mesma largada, mesma chegada e mesmo caminho (nos dois sentidos, para atalho não passar)
  const pt=runTrack(pi);if(!tr||tr.length<2||pt.length<2)return false;
  return haversine(ptOf(tr[0]),ptOf(pt[0]))<=200&&haversine(ptOf(tr[tr.length-1]),ptOf(pt[pt.length-1]))<=200&&sameWay(tr,pt)&&sameWay(pt,tr);
}
function offPath(pi,r){
  if(!pi||!r.trk)return false;const k=pi.id+pi.trk.length+r.id+r.trk.length;
  if(!matchCache.has(k))matchCache.set(k,!matchesPista(pi,runTrack(r)));return matchCache.get(k);
}
function shapeSvg(tr){ // desenho do traçado da pista
  const k=Math.cos(tr[0][0]*Math.PI/180),xs=tr.map(p=>p[1]*k),ys=tr.map(p=>-p[0]),x0=Math.min(...xs),y0=Math.min(...ys),sx=Math.max(...xs)-x0||1e-6,sy=Math.max(...ys)-y0||1e-6,sc=Math.min(104/sx,64/sy),ox=(120-sx*sc)/2,oy=(80-sy*sc)/2;
  const P=i=>(ox+(xs[i]-x0)*sc).toFixed(1)+','+(oy+(ys[i]-y0)*sc).toFixed(1),[ax,ay]=P(0).split(','),[bx,by]=P(tr.length-1).split(',');
  return `<svg class="pista-shape" viewBox="0 0 120 80" aria-hidden="true"><polyline points="${tr.map((_,i)=>P(i)).join(' ')}"/><circle class="go" cx="${ax}" cy="${ay}" r="4.5"/><circle class="end" cx="${bx}" cy="${by}" r="4.5"/></svg>`;
}
function pistaStats(pi){
  const k=routeKey(pi.from,pi.to),rs=timedRuns().filter(r=>routeKey(r.from,r.to)===k),best=topRuns(k)[0];
  return {k,n:rs.length,best,clean:rs.filter(isClean).length,over:rs.filter(isOver).length};
}
function pistaCard(pi,picker){
  const st=pistaStats(pi),b=st.best;
  const info=b?`1º lugar ${fmtDur(b.durationMs)}${b.player?' · '+esc(b.player):''}${isOver(b)?' <b class="over-txt">✖ acima do limite</b>':isClean(b)?` <b class="clean-txt">★ dentro ${wasFast(b)?'da tolerância':'do limite'}</b>`:''}`:'Sem tempos';
  const acts=picker?`<button type="button" class="btn small primary" data-pista-arm="${esc(pi.id)}">${ta.pistaId===pi.id?'Selecionada':'Correr'}</button>`
    :`<button type="button" class="btn small primary" data-pista-run="${esc(pi.id)}">Correr</button><button type="button" class="btn small" data-pista-top="${esc(pi.id)}">Top 10</button><button type="button" class="btn small" data-pista-name="${esc(pi.id)}">Renomear</button><button type="button" class="btn small danger" data-pista-del="${esc(pi.id)}">Excluir</button>`;
  return `<div class="pista" data-pista="${esc(pi.id)}">${shapeSvg(runTrack(pi))}<div class="pista-info"><strong>${esc(pi.name)}</strong><small>${esc(pi.from)} → ${esc(pi.to)}${pi.km?` · ${fmtKm(pi.km)} km`:''}</small><small>${info}</small><small>${st.n} tempo(s) · ${st.clean} dentro do limite · ${st.over} acima</small></div><div class="pista-actions">${acts}</div></div>`;
}
function renderPistas(){
  const el=$('#pistasPanel');if(!el)return;
  el.innerHTML=pistas().length?pistas().map(x=>pistaCard(x)).join(''):'<p class="muted">Nenhuma pista. Grave um trajeto com o percurso e toque em “Salvar como pista”, no resultado ou no histórico abaixo.</p>';
}
function openPistaForm({id,runId}){
  const r=runId?timedRuns().find(x=>x.id===runId):null;let pi=id?pistaById(id):r?pistaOf(routeKey(r.from,r.to)):null;
  if(!pi&&!(r&&r.trk))return;
  const back=$('.ta-result')&&$('#modalBack').classList.contains('open')?ta.lastResult:null,leave=()=>back?showTaResult(...back):closeModal();
  openModal(pi?'Renomear pista':'Salvar como pista',`<form id="pistaForm"><p class="muted">${esc(pi?pi.from:r.from)} → ${esc(pi?pi.to:r.to)}</p><div class="formgrid"><div class="field full"><label for="pistaName">Nome da pista *</label><input id="pistaName" maxlength="24" autocomplete="off" required placeholder="Ex.: Serra de casa" value="${esc(pi?pi.name:cleanTrackName(r.from+' – '+r.to))}"></div></div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Salvar pista</button></div></form>`);
  $('#cancelForm').onclick=leave;
  $('#pistaForm').onsubmit=e=>{e.preventDefault();const name=cleanTrackName($('#pistaName').value);if(!name){notify('Dê um nome à pista.');return}
    if(pi)pi.name=name;else{if(pistas().length>=50){notify('Limite de 50 pistas. Exclua uma antes.');return}data.tracks=pistas().concat({id:uid(),name,from:r.from,to:r.to,trk:r.trk,km:pathKm(runTrack(r)),createdAt:new Date().toISOString()})}
    if(!persist('Pista salva',name)){refreshAll();return}
    refreshAll();renderTimedRuns();leave();notify('Pista salva.');
  };
}
async function deletePista(id){
  const pi=pistaById(id);if(!pi)return;
  if(!await askConfirm(`Excluir a pista “${pi.name}”? Os tempos e o ranking continuam no histórico.`))return;
  data.tracks=pistas().filter(x=>x.id!==id);if(ta.pistaId===id)ta.pistaId=null;
  if(chefeDe(id)){const l={...chefes()};delete l[id];data.bosses=l}
  if(!persist('Pista excluída',pi.name)){refreshAll();return}
  refreshAll();renderTimedRuns();
}
function openPistaBoard(id){const pi=pistaById(id);if(!pi)return;const b=chefeDe(id);openModal(pi.name,`<p class="muted">${esc(pi.from)} → ${esc(pi.to)}</p><p class="muted">${b?`⚔ Chefe: <b>${esc(b.name)}</b> · ${fmtDur(b.run.durationMs)}${topRuns(routeKey(pi.from,pi.to)).some(r=>r.id===b.run.id)?'':` <button type="button" class="btn small" data-run-chefe="${esc(b.run.id)}" data-chefe-pista="${esc(id)}">Remover ou editar</button>`}`:'Toque em ⚔ num tempo para torná-lo o chefe desta pista.'}</p>${boardHtml(routeKey(pi.from,pi.to),{edit:true})}`)}
// --- 4.2.0: tela de seleção de pistas sobre a arte 1600×900 (fundo e molduras em pistas/); só os dados são escritos por cima ---
const PS={i:0,n:0};
const PS_SLOTS=[ // posições medidas na arte: moldura, nome, faixa, traçado, textos e botão
  {img:'c1',card:[76,176,522,528],name:[333,242],rib:[316,295],map:[108,330,221,191],info:[398,348,170],go:[152,566,363,76]},
  {img:'c2',card:[596,186,488,498],name:[828,244],rib:[826,297],map:[621,333,198,187],info:[885,350,176],go:[672,568,332,70]},
  {img:'c3',card:[1078,186,478,498],name:[1312,244],rib:[1310,297],map:[1103,333,196,187],info:[1366,350,158],go:[1155,568,331,70]}];
const psBox=(x,y,w,h)=>`left:${x}px;top:${y}px${w?`;width:${w}px`:''}${h?`;height:${h}px`:''}`;
// "Reverso": existe outra pista, salva antes, com a saída e a chegada trocadas
const isReverse=(pi,all)=>all.slice(0,all.indexOf(pi)).some(o=>placeNorm(o.from)===placeNorm(pi.to)&&placeNorm(o.to)===placeNorm(pi.from));
function psMap(tr,w,h){
  const k=Math.cos(tr[0][0]*Math.PI/180),xs=tr.map(p=>p[1]*k),ys=tr.map(p=>-p[0]),x0=Math.min(...xs),y0=Math.min(...ys),sx=Math.max(...xs)-x0||1e-9,sy=Math.max(...ys)-y0||1e-9,sc=Math.min((w-44)/sx,(h-56)/sy),ox=(w-sx*sc)/2,oy=(h-sy*sc)/2;
  const P=i=>[(ox+(xs[i]-x0)*sc).toFixed(1),(oy+(ys[i]-y0)*sc).toFixed(1)],[ax,ay]=P(0),[bx,by]=P(tr.length-1);
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${tr.map((_,i)=>P(i).join(',')).join(' ')}"/><circle class="go" cx="${ax}" cy="${ay}" r="10"/><circle class="end" cx="${bx}" cy="${by}" r="10"/></svg>`;
}
function psCard(pi,slot,all){
  const L=PS_SLOTS[slot],st=pistaStats(pi),b=st.best,words=pi.name.trim().split(/\s+/),last=words.length>1?words.pop():'';
  const best=b?`<i>1º lugar ${fmtDur(b.durationMs)}${b.player?' –':''}</i>${b.player?`<i>${esc(b.player)}</i>`:''}`:'<i>Sem tempos</i>';
  return `<div class="ps-card" data-pista="${esc(pi.id)}" data-ps-front="${slot}" style="transform-origin:${L.card[0]+L.card[2]/2}px ${L.card[1]+L.card[3]/2}px"><img src="pistas/${L.img}.webp" alt="" style="${psBox(...L.card)}">
  <div class="ps-name ps-fit" style="${psBox(L.name[0]-190,L.name[1]-32,380)}"><span>${esc(words.join(' '))}${last?` <em>${esc(last)}</em>`:''}</span></div>
  <div class="ps-rib" style="${psBox(L.rib[0]-130,L.rib[1]-21,260)}">${isReverse(pi,all)?'Reverso':'Completa'}</div>
  <div class="ps-map" style="${psBox(...L.map)}">${psMap(runTrack(pi),L.map[2],L.map[3])}</div>
  <div class="ps-txt ps-fit" style="${psBox(L.info[0],L.info[1],L.info[2])}"><i>${esc(pi.from)} –</i><i>${esc(pi.to)}${pi.km?` - ${fmtKm(pi.km)} km`:''}</i></div>
  <div class="ps-txt ps-fit${b&&isOver(b)?' over':''}" style="${psBox(L.info[0],L.info[1]+70,L.info[2])}">${best}</div>
  <div class="ps-txt ps-fit" style="${psBox(L.info[0],L.info[1]+136,L.info[2])}"><i>${st.n} tempo(s) :</i><i>${st.clean} dentro do limite -</i><i>${st.over} acima</i></div>
  <button type="button" class="ps-hit" data-pista-arm="${esc(pi.id)}" aria-label="Correr em ${esc(pi.name)}" style="${psBox(...L.go)}"></button></div>`;
}
function renderPistaScreen(){
  const all=pistas(),n=all.length,el=$('#psCards');PS.n=n;PS.i=((PS.i%n)+n)%n;
  el.innerHTML=Array.from({length:Math.min(3,n)},(_,k)=>psCard(all[(PS.i+k)%n],k,all)).join('');
  $('#psNone').hidden=!pistaById(ta.pistaId); // 4.16.7: desmarca a pista escolhida (e, com ela, os fantasmas)
  const dots=Math.min(n,12),gap=42,x0=825-(dots-1)*gap/2;
  $('#psDots').innerHTML=Array.from({length:dots},(_,k)=>`<i class="${k===PS.i%dots?'on':''}" style="${psBox(x0+k*gap-13,697)}"></i>`).join('');
  // texto longo é condensado na largura, como a letra da arte; nada é cortado
  $$('#psCards .ps-fit').forEach(d=>{const items=d.querySelector('i')?[...d.querySelectorAll('i')]:[d.firstElementChild];items.forEach(x=>{const w=x.offsetWidth,max=d.clientWidth-4;if(w>max)x.style.transform=`scaleX(${(max/w).toFixed(3)})`})});
}
function fitPistaScreen(){ // a arte é horizontal: com o aparelho em pé, a tela inteira gira para ocupar o espaço
  const r=$('#pistaScreen');if(r.hidden)return;const W=r.clientWidth,H=r.clientHeight,turn=H>W,long=turn?H:W,short=turn?W:H;
  // ocupa a tela toda: corta no máximo 25 px da arte em cima e embaixo (título e botões ficam) e estica o fundo até 30%
  let sx,sy;
  if(long/short>16/9){sy=Math.min(short/850,long/1600);sx=Math.min(long/1600,sy*1.3)}else{sx=long/1600;sy=Math.min(short/900,sx*1.25)}
  const st=$('#psStage');st.style.transform=`translate(-50%,-50%) ${turn?'rotate(90deg) ':''}scale(${sx},${sy})`;
  st.style.setProperty('--ux',(Math.min(sx,sy)/sx).toFixed(4));st.style.setProperty('--uy',(Math.min(sx,sy)/sy).toFixed(4)); // os cartões não deformam
}
function closePistaScreen(){const r=$('#pistaScreen');if(r)r.hidden=true}
function openPistaPicker(){
  if(ta.state!=='idle'||!pistas().length||barrado('Pistas'))return;const r=$('#pistaScreen');
  PS.i=Math.max(0,pistas().findIndex(x=>x.id===ta.pistaId));r.hidden=false;renderPistaScreen();fitPistaScreen();r.querySelector('.ps-close').focus({preventScroll:true});
}
function installPistaScreen(){
  const r=$('#pistaScreen');
  r.addEventListener('click',e=>{const q=a=>e.target.closest('['+a+']');let x;
    if(q('data-ps-close'))closePistaScreen();else if(x=q('data-pista-arm'))armPista(x.dataset.pistaArm);
    else if(q('data-ps-none'))armPista(null);
    else if(x=q('data-ps-step')){if(PS.n>1){PS.i+=Number(x.dataset.psStep);renderPistaScreen()}}
    else if(x=q('data-ps-front')){const k=Number(x.dataset.psFront);if(k){PS.i+=k;renderPistaScreen()}}});
  addEventListener('resize',fitPistaScreen);if(window.ResizeObserver)new ResizeObserver(fitPistaScreen).observe(r); // no giro do aparelho o tamanho final pode chegar depois do 'resize'
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!r.hidden){e.stopPropagation();closePistaScreen()}},true);
}
const startDistance=pi=>{const t=runTrack(pi);return ta.lastFix&&t.length?haversine(ta.lastFix,ptOf(t[0])):null};
const fmtDist=m=>m>=1000?(m/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km':Math.round(m)+' m';
function armPista(id){
  if(id&&barrado('Pistas'))return;
  ta.pistaId=pistaById(id)?id:null;ta.boss=false;if(ta.pistaId)ta.bossRota=null;$('#taBoardSheet').classList.remove('open');closePistaScreen();
  chefeSorteio();
  setGhosts(null,[]);evalGhosts(ta.lastFix);
  drawPista();renderGhostInfo();if(ta.pistaId)idlePosition();
}
function drawPista(){ // traçado da pista escolhida no mapa ao vivo, por baixo do seu rastro
  const L=window.L,pi=ta.pistaId&&pistaById(ta.pistaId),cur=ta.pistaLayer;
  if(cur&&(!pi||cur.id!==pi.id||cur.map!==ta.map)){try{cur.g.remove()}catch(e){}ta.pistaLayer=null}
  if(!pi||!ta.map||!L||ta.pistaLayer)return;
  if(!ta.map.getPane('pista'))ta.map.createPane('pista').style.zIndex=350;
  const pts=runTrack(pi).map(x=>[x[0],x[1]]),o={pane:'pista',interactive:false},dot=(at,c)=>L.circleMarker(at,{...o,radius:7,color:'#fff',weight:3,fillColor:c,fillOpacity:1});
  ta.pistaLayer={id:pi.id,map:ta.map,g:L.layerGroup([L.polyline(pts,{...o,color:'#ffd24a',weight:11,opacity:.55}),dot(pts[0],'#12b76a'),dot(pts[pts.length-1],'#111827')]).addTo(ta.map)};
}
function routeRuns(from,to,excludeId=null){const k=routeKey(from,to);return timedRuns().filter(r=>r.id!==excludeId&&routeKey(r.from,r.to)===k)}
function routeSummary(runs){if(!runs.length)return null;const best=runs.reduce((a,b)=>b.durationMs<a.durationMs?b:a);const avg=runs.reduce((s,r)=>s+r.durationMs,0)/runs.length;return {best,avg,count:runs.length}}
function knownPlaces(){const seen=new Map();[...timedRuns()].sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt))).forEach(r=>[r.from,r.to].forEach(p=>{const k=placeNorm(p);if(k&&!seen.has(k))seen.set(k,p)}));return [...seen.values()].slice(0,40)}

// --- distância pelo GPS (fica no aparelho; nada é enviado) ---
function haversine(a,b){const R=6371000,r=x=>x*Math.PI/180;const dLat=r(b.lat-a.lat),dLon=r(b.lon-a.lon);const h=Math.sin(dLat/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(h))}
function gpsReset(){ta.gps={status:'off',meters:0,anchor:null,lastTs:0,acc:null,fixes:0,gapMs:0,gaps:0,error:'',raw:[]}}
// 4.22.0: celular imóvel, carro imóvel. Dentro de casa o GPS passeia dezenas de metros e inventa velocidade; o acelerômetro desempata.
// Só trava com o sensor quieto, e solta na hora em que ele mexe. Se mesmo quieto o GPS se afastar de modo consistente, o GPS vence.
function seImovel(g,fix,c){
  const S=window.GFSensores;if(!S||S.imovel()!==true){g.preso=null;g.fuga=[];return [fix,c]}
  if(!g.preso){g.preso=g.anchor||fix;g.fuga=[]}
  const P=g.preso,d=haversine(P,fix),f=g.fuga,ult=f[f.length-1];
  // 4.31.0: com GPS bom (pátio, estacionamento, céu aberto) bastam três leituras a mais de ~20 m, mesmo manobrando em círculo
  const bom=fix.acc<=12;
  if(d<(bom?Math.max(18,fix.acc*2.5):Math.max(60,fix.acc*3))||!bom&&ult&&d<=ult)f.length=0;else f.push(d);
  if(f.length>=3){g.preso=null;g.fuga=[];return [fix,c]}
  return [{...fix,lat:P.lat,lon:P.lon,head:NaN},{speed:0,heading:null,accuracy:c.accuracy}];
}
function gpsOnPos(p){
  const g=ta.gps;if(!g||ta.state!=='running')return;
  let c=p.coords,fix={lat:c.latitude,lon:c.longitude,acc:c.accuracy,ts:p.timestamp||Date.now(),head:Number.isFinite(c.heading)&&c.speed>2?c.heading:NaN};
  g.acc=c.accuracy;g.status='on';
  if(!(c.accuracy<=50)){g.status='weak';updateTaView();return}           // precisão ruim: ignora o ponto
  [fix,c]=seImovel(g,fix,c);
  g.fixes++;taMapFix(fix);if(!ta.map)navFix(fix);limitOnFix(fix);speedOnFix(fix,c);radarOnFix(fix);if(Date.now()-(ta.ghostEval||0)>4000){ta.ghostEval=Date.now();evalGhosts(fix)}
  if(!g.anchor){g.anchor=fix;g.lastTs=fix.ts;const p0=[fix.lat,fix.lon,Math.max(0,(fix.ts-ta.startAt)/1000),(currentLimit()||{}).value||0,0];g.raw.push(p0);taMapTrackPoint(p0);updateTaView();return}
  const dt=(fix.ts-g.lastTs)/1000;
  if(dt>60){g.gapMs+=dt*1000;g.gaps++}                                   // tela apagada/app em segundo plano
  g.lastTs=fix.ts;
  const d=haversine(g.anchor,fix),dtA=(fix.ts-g.anchor.ts)/1000;
  if(dtA>0&&d/dtA>70){g.rejects=(g.rejects||0)+1;if(g.rejects>=3){g.anchor=fix;g.rejects=0}updateTaView();return} // salto impossível (>250 km/h): descarta o ponto; após 3 seguidos, recomeça do ponto atual
  g.rejects=0;
  if(d>=Math.max(10,(g.anchor.acc+fix.acc)/2*.5)){g.meters+=d;g.anchor=fix;const pn=[fix.lat,fix.lon,Math.max(0,(fix.ts-ta.startAt)/1000),(currentLimit()||{}).value||ta.overLim||0,Math.round(ta.overPeak||0)];if(pn[4])pn[3]=ta.overLim;ta.overPeak=0;g.raw.push(pn);taMapTrackPoint(pn)} // filtra a "dança" do GPS parado
  updateTaView();
}
function gpsOnErr(e){const g=ta.gps;if(!g)return;g.status=e&&e.code===1?'denied':'error';g.error=e&&e.code===1?'permissão negada':e&&e.code===3?'sem sinal':'indisponível';updateTaView()}
function gpsStart(){gpsReset();NAV.dito=false;for(const m of NAV.man||[])m.avisou=m.agora=false;if(window.GFSensores)GFSensores.vigia(true);if(!('geolocation' in navigator)){ta.gps.status='error';ta.gps.error='não suportado';return}ta.gps.status='wait';try{ta.watch=navigator.geolocation.watchPosition(gpsOnPos,gpsOnErr,{enableHighAccuracy:true,maximumAge:0,timeout:30000})}catch(e){gpsOnErr(e)}}
function gpsStop(){if(window.GFSensores)GFSensores.vigia(false);if(ta.watch!==null&&navigator.geolocation){try{navigator.geolocation.clearWatch(ta.watch)}catch(e){}}ta.watch=null}

// --- trilha gravada (3.5.0): simplificação e desenho local, sem internet (opção A) ---
function sanitizeTimedRuns(a){
  return (Array.isArray(a)?a:[]).filter(r=>r&&typeof r==='object'&&typeof r.id==='string'&&typeof r.from==='string'&&typeof r.to==='string'&&Number.isFinite(Number(r.durationMs))&&Number(r.durationMs)>=0&&Number.isFinite(Date.parse(r.startAt))&&Number.isFinite(Date.parse(r.endAt))).map(r=>{
    r.durationMs=Number(r.durationMs);
    // 3.8.0: a trilha passa a ser guardada compactada em r.trk; a versão antiga (lista em r.track) é convertida
    if(Array.isArray(r.track)&&r.track.length&&!r.trk)r.trk=encTrack(r.track.slice(0,2000).filter(p=>Array.isArray(p)&&Number.isFinite(Number(p[0]))&&Number.isFinite(Number(p[1]))&&Math.abs(Number(p[0]))<=90&&Math.abs(Number(p[1]))<=180).map(p=>[Number(p[0]),Number(p[1]),Math.max(0,Number(p[2])||0),0]));
    delete r.track;r.trk=decTrack(r.trk).length>1?r.trk:'';
    r.overSec=Math.max(0,Number(r.overSec)||0);r.overMax=Math.max(0,Number(r.overMax)||0);r.limPct=Math.max(0,Math.min(100,Number(r.limPct)||0));if(Number.isFinite(r.tol))r.tol=Math.max(0,Math.min(1,r.tol));else delete r.tol;r.player=cleanPlayer(r.player);if(r.chefe!==true)delete r.chefe;if(r.car&&typeof r.car==='object')r.car=carOk(r.car);else delete r.car;if(Number.isFinite(r.coins))r.coins=Math.max(0,Math.floor(r.coins));else delete r.coins;if(Number.isFinite(r.score))r.score=Math.max(0,Math.min(1000,Math.round(r.score)));else delete r.score;r.prof=r.prof&&typeof r.prof==='object'?{road:Math.max(0,Math.min(1,Number(r.prof.road)||0)),stopS:Math.max(0,Number(r.prof.stopS)||0)}:null;
    return r;
  });
}
function trackSvg(track,o={}){
  const pts=(Array.isArray(track)?track:[]).filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]));
  if(pts.length<2)return '';
  const W=o.w||340,H=o.h||230,padX=26,padT=36,padB=40;
  const lat0=pts.reduce((s,p)=>s+p[0],0)/pts.length,kx=Math.cos(lat0*Math.PI/180);
  const xs=pts.map(p=>p[1]*kx),ys=pts.map(p=>-p[0]);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const spanX=maxX-minX||1e-6,spanY=maxY-minY||1e-6;
  const sc=Math.min((W-2*padX)/spanX,(H-padT-padB)/spanY),ox=(W-spanX*sc)/2,oy=padT+(H-padT-padB-spanY*sc)/2;
  const X=i=>ox+(xs[i]-minX)*sc,Y=i=>oy+(ys[i]-minY)*sc;
  const mpp=111320/sc;                       // metros por unidade de desenho
  const sp=[];for(let i=1;i<pts.length;i++){const dt=pts[i][2]-pts[i-1][2];const d=haversine({lat:pts[i-1][0],lon:pts[i-1][1]},{lat:pts[i][0],lon:pts[i][1]});sp.push(dt>0?Math.min(d/dt*3.6,250):NaN)}
  const val=sp.filter(Number.isFinite).sort((a,b)=>a-b);
  const lo=val.length?val[Math.floor(val.length*.05)]:0,hi=val.length?val[Math.max(0,Math.ceil(val.length*.95)-1)]:0;
  const col=v=>(!Number.isFinite(v)||hi-lo<3)?'hsl(210,85%,55%)':`hsl(${Math.round(215-Math.max(0,Math.min(1,(v-lo)/(hi-lo)))*85)},85%,48%)`;
  const poly=pts.map((p,i)=>X(i).toFixed(1)+','+Y(i).toFixed(1)).join(' ');
  const segs=sp.map((v,i)=>`<line x1="${X(i).toFixed(1)}" y1="${Y(i).toFixed(1)}" x2="${X(i+1).toFixed(1)}" y2="${Y(i+1).toFixed(1)}" stroke="${col(v)}" stroke-width="4.5" stroke-linecap="round"/>`).join('');
  const ln=(i,c,w)=>`<line x1="${X(i-1).toFixed(1)}" y1="${Y(i-1).toFixed(1)}" x2="${X(i).toFixed(1)}" y2="${Y(i).toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const ov=o.over?pts.map((p,i)=>i&&p[4]?i:0).filter(Boolean):[];
  const overSvg=ov.length?ov.map(i=>ln(i,'#111',11)).join('')+ov.map(i=>ln(i,OVER_RED,6.5)).join('')+overStretches(pts).slice(0,20).map((c,i)=>{const k=Math.floor((c.a+c.b+1)/2);return `<g class="over-dot"><circle cx="${X(k).toFixed(1)}" cy="${Y(k).toFixed(1)}" r="8.5"/><text x="${X(k).toFixed(1)}" y="${(Y(k)+3.8).toFixed(1)}">${i+1}</text></g>`}).join(''):'';
  const steps=[20,50,100,200,500,1000,2000,5000,10000,20000,50000,100000];
  let bar=steps.find(s=>s/mpp>=44&&s/mpp<=120)||steps.find(s=>s/mpp>=44)||steps[steps.length-1];
  const bw=bar/mpp,barLabel=bar>=1000?(bar/1000)+' km':bar+' m';
  const grid=[1,2,3].map(k=>`<line class="trk-grid" x1="${(W*k/4).toFixed(0)}" y1="0" x2="${(W*k/4).toFixed(0)}" y2="${H}"/>`).join('')+[1,2].map(k=>`<line class="trk-grid" x1="0" y1="${(H*k/3).toFixed(0)}" x2="${W}" y2="${(H*k/3).toFixed(0)}"/>`).join('');
  const n=pts.length-1;
  const svg=`<svg class="track-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trilha do trajeto${o.from?' de '+esc(o.from)+' para '+esc(o.to):''}, ${pts.length} pontos"><rect class="trk-bg" width="${W}" height="${H}" rx="14"/>${grid}<polyline points="${poly}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>${segs}${overSvg}<circle cx="${X(0).toFixed(1)}" cy="${Y(0).toFixed(1)}" r="7.5" fill="#12b76a" stroke="#fff" stroke-width="2.5"/><circle cx="${X(n).toFixed(1)}" cy="${Y(n).toFixed(1)}" r="7.5" fill="#111827" stroke="#fff" stroke-width="2.5"/><g class="trk-text"><line x1="14" y1="${H-14}" x2="${(14+bw).toFixed(1)}" y2="${H-14}" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><text x="14" y="${H-20}" font-size="12">${barLabel}</text><text x="${W-14}" y="22" font-size="12" font-weight="800" text-anchor="end">N ↑</text></g></svg>`;
  const legend=`<figcaption class="track-legend"><span><i class="dot go"></i>${esc(o.from||'Saída')}</span><span><i class="dot end"></i>${esc(o.to||'Chegada')}</span>${hi-lo>=3?`<span class="speedbar"><small>${Math.round(lo)}</small><i></i><small>${Math.round(hi)} km/h</small></span>`:''}${ov.length?'<span class="over-key"><i></i>acima do limite</span>':''}</figcaption>`;
  return `<figure class="track-fig">${svg}${legend}</figure>`;
}

// --- mapa ao vivo (opção B): LIGA SÓ SE O USUÁRIO ACEITAR, ANTES DE INICIAR. Usa internet (mapa do OpenFreeMap, com dados do OpenStreetMap; os servidores veem a região exibida). ---
const TILE_URL='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TA_MAP={loading:null,tileErr:0,startMk:null};
function loadLeaflet(){
  if(window.L&&window.L.map)return Promise.resolve();
  if(TA_MAP.loading)return TA_MAP.loading;
  TA_MAP.loading=new Promise((res,rej)=>{
    const l=document.createElement('link');l.rel='stylesheet';l.href='css/vendor/leaflet.css?v=1.9.4';document.head.appendChild(l);
    const s=document.createElement('script');s.src='js/vendor/leaflet.js?v=1.9.4';
    s.onload=()=>window.L&&window.L.map?loadVector().then(res):rej(new Error('Leaflet ausente'));s.onerror=()=>rej(new Error('falha ao carregar'));document.head.appendChild(s);
  }).catch(e=>{TA_MAP.loading=null;throw e});
  return TA_MAP.loading;
}
// 4.28.0: rota pedida pelo Azure Den (mesmo endereço, mesmo armazenamento). Abre o cronômetro, traça a rota e já inicia.
const DEN_ROTA='garagem.rotaPendente';
async function denRota(){
  return; // Safe: rota pedida pelo Azure Den fica para o app principal
  if(document.visibilityState!=='visible')return;
  let q;try{const raw=localStorage.getItem(DEN_ROTA);if(!raw)return;localStorage.removeItem(DEN_ROTA);q=JSON.parse(raw)}catch(e){return}
  if(!q||!(Date.now()-q.at<120000))return; // pedido velho não dispara corrida
  if(ta.state!=='idle'){notify('Já há um trajeto no cronômetro. Termine antes de iniciar outra rota.');showTa();return}
  openTimeAttack();
  if($('#timeAttack').hidden)return;
  const vivo=()=>ta.state==='idle'&&!$('#timeAttack').hidden;
  try{
    ta.useMap=true;taMapApplyUi();await taMapOn();
    let r=q.id&&rtList().find(x=>x.id===q.id);
    if(!r){
      if(!Array.isArray(q.to)||!q.to.every(Number.isFinite))throw new Error('A rota pedida não existe mais.');
      notify('Traçando a rota…');
      const from=await myPosition();if(!from)throw new Error('Sem a sua posição. Libere a localização.');
      const g=await rtGraph([from,q.to],90),path=rtRota(g,from,q.to,NaN);
      if(!path||path.length<2)throw new Error('Não achei caminho até essa rua.');
      r={id:uid(),name:String(q.name||'Destino').slice(0,30),addr:'',km:Math.round(rtKm(path)*10)/10,line:path,at:new Date().toISOString()};
    }
    if(!vivo())return;
    navSet(r);startTa();
  }catch(e){notify((e&&e.message||'Não foi possível traçar a rota.')+' A corrida não foi iniciada.')}
}
addEventListener('storage',e=>{if(e.key===DEN_ROTA&&e.newValue)denRota()});
document.addEventListener('visibilitychange',()=>denRota());
window.GFLoadMap=loadLeaflet; // usado pelo mapa da tela Início
// mapa vetorial: se a biblioteca não carregar, GFMap usa a imagem comum
function loadVector(){
  const css=document.createElement('link');css.rel='stylesheet';css.href='css/vendor/maplibre-gl.css?v=5.24.2';document.head.appendChild(css);
  const js=src=>new Promise(r=>{const s=document.createElement('script');s.src=src;s.onload=s.onerror=()=>r();document.head.appendChild(s)});
  return js('js/vendor/maplibre-gl-csp.js?v=5.24.2').then(()=>window.maplibregl?js('js/vendor/leaflet-maplibre-gl.js?v=0.1.4'):null);
}
// vista do mapa da corrida: 3D de jogo (padrão) ou plano. O 3D só assume depois de carregar; se não abrir, fica o plano
const V3={ctl:null,retryAt:0};
// toque: troca a câmera; segurar 1 s: mostra ou esconde o medidor de quadros do 3D
const fpsPref=()=>{try{return localStorage.getItem('garagemTaFps')==='1'}catch(e){return false}};
function camBtnBind(b){
  let t=0,longo=false;const solta=()=>clearTimeout(t);
  b.addEventListener('pointerdown',()=>{longo=false;t=setTimeout(()=>{longo=true;setPref2('garagemTaFps',fpsPref()?'0':'1')},900)});
  for(const e of ['pointerup','pointercancel','pointerleave'])b.addEventListener(e,solta);
  b.addEventListener('contextmenu',e=>e.preventDefault());
  b.addEventListener('click',()=>{if(!longo)cycleCam()});
}
const viewPref=()=>{try{const v=localStorage.getItem('garagemTaView');return v==='2d'||v==='neon'?v:'3d'}catch(e){return '3d'}}; // 4.65.0: 3D, Neon ou 2D
function view3dOff(){
  const c=V3.ctl;V3.ctl=null;if(c)c.stop();
  const root=$('#timeAttack');if(root){delete root.dataset.view;delete root.dataset.neon}if(TA_MAP.base&&ta.map)TA_MAP.base.pause(false);view3dUi();
}
function view3dApply(){
  if(!ta.map||viewPref()==='2d'||Date.now()<V3.retryAt||!window.GF3D||!window.maplibregl||!window.GFMap.temGL()){if(V3.ctl)view3dOff();else view3dUi();return}
  const neon=viewPref()==='neon';
  if(V3.ctl&&V3.neon===neon){view3dUi();return}
  if(V3.ctl)view3dOff(); // troca entre 3D e Neon: abre de novo com o outro desenho
  V3.neon=neon;
  V3.ctl=window.GF3D.start(window.L,ta.map,{host:$('#taMap'),night:nightNow(),neon,painel:neonPainel,
    state:()=>{const me=ta.mapMe&&ta.meEl&&!ta.meEl.hidden?ta.mapMe.getLatLng():null;return {pos:me?[me.lat,me.lng]:ta.mapCenter,follow:ta.follow&&!ta.overview,geral:ta.overview,head:ta.head,speed:ta.speed,cam:camPref(),tex:texPref(),fps:fpsPref(),sinaisVer:ROAD.sigVer,sinais:roadSigns,parado:!(Number.isFinite(ta.speed)&&ta.speed>=8),girado:$('#timeAttack').classList.contains('ta-map-rot')}},
    // toque no mapa 3D (só parado): a câmera fica onde você deixar até o alvo ser tocado ou o carro andar
    onLivre:()=>{setOverview(false,true);ta.follow=false;$('#taRecenter').hidden=false},
    onVolta:()=>{ta.follow=true;$('#taRecenter').hidden=true;if(ta.map&&ta.mapCenter)ta.map.setView(ta.mapCenter,Math.max(ta.map.getZoom(),16),{animate:false})},
    onReady:()=>{$('#timeAttack').dataset.view='3d';if(V3.neon)$('#timeAttack').dataset.neon='1';if(TA_MAP.base)TA_MAP.base.pause(true);view3dUi()},
    onFail:()=>{V3.ctl=null;V3.retryAt=Date.now()+60000;view3dUi();notify('A vista 3D ainda não abriu (internet lenta ou aparelho sem suporte): mapa plano por enquanto, vou tentar de novo.')}});
  view3dUi();
}
// SAFE-4.65.0: painel da vista Neon (limite, distância e tempo que faltam, próxima curva). Sem rota, o relógio e os km do trajeto só aparecem parado
function neonPainel(){
  const lim=currentLimit()?.value||0,o={lim};
  if(NAV.r&&NAV.state!=='arrived'){
    o.dist=NAV.left>=1000?`${fmtKm(Math.round(NAV.left/100)/10)} km`:`${Math.round(NAV.left/10)*10} m`;
    const kmh=ta.state==='running'&&ta.avgSpeed>10?ta.avgSpeed:35,min=Math.max(1,Math.round(NAV.left/1000/kmh*60));o.tempo=min>=60?`${Math.floor(min/60)} h ${min%60} min`:`${min} min`;
    const px=navProxima();if(px&&window.GFNav){o.seta=window.GFNav.desenho(px.m);o.falta=px.dist>=1000?`${fmtKm(Math.round(px.dist/100)/10)} km`:`${Math.max(0,Math.round(px.dist/10)*10)} m`;o.rua=px.m.nome||window.GFNav.texto(px.m)||''}
  }else if(ta.state!=='idle'&&!$('#timeAttack').classList.contains('movendo')){o.tempo=$('#taTime')?.textContent||'';const km=ta.gps&&ta.gps.meters?ta.gps.meters/1000:0;if(km)o.dist=`${fmtKm(Math.round(km*10)/10)} km`}
  return o;
}
// câmeras do 3D: o botão alterna e a escolha fica guardada no aparelho (4.65.0: mais 4, das artes do Azure Drive 3D)
const CAMERAS=[['normal','Normal'],['atras','Atrás'],['pista','Pista'],['alta','Alta'],['perseguicao','Perseguição'],['navegacao','Navegação'],['cima','De cima'],['aerea','Aérea']];
const texPref=()=>{try{return localStorage.getItem('garagemTaTex')!=='0'}catch(e){return true}};
function texUi(){const b=$('#taTexBtn');if(b){b.setAttribute('aria-pressed',String(texPref()));b.querySelector('span').textContent=texPref()?'Textura':'Liso'}}
const camPref=()=>{try{const c=localStorage.getItem('garagemTaCam');return CAMERAS.some(x=>x[0]===c)?c:'normal'}catch(e){return 'normal'}};
function camUi(){const b=$('#taCamBtn');if(b)b.querySelector('span').textContent=CAMERAS.find(x=>x[0]===camPref())[1]}
function cycleCam(){const i=CAMERAS.findIndex(x=>x[0]===camPref());setPref2('garagemTaCam',CAMERAS[(i+1)%CAMERAS.length][0]);camUi();setOverview(false);ta.follow=true;$('#taRecenter').hidden=true;if(ta.map&&ta.mapCenter)ta.map.setView(ta.mapCenter,Math.max(ta.map.getZoom(),16),{animate:false})}
function view3dUi(){
  camUi();texUi();
  const v=viewPref(),on=v!=='2d'&&Date.now()>=V3.retryAt,nome=on?(v==='neon'?'Neon':'3D'):'2D',prox=!on?'3D':v==='3d'?'Neon':'2D',b=$('#taViewBtn');if(b)b.querySelector('small').textContent=nome;
  const r=$('#ta3dBtn');if(r){r.textContent=prox;r.setAttribute('aria-label',prox==='2D'?'Ver o mapa plano':prox==='Neon'?'Ver em Neon':'Ver em 3D');r.hidden=!ta.map}
}
// 3D → Neon → 2D → 3D
function cycleView(){const v=viewPref(),falhou=v!=='2d'&&!V3.ctl&&Date.now()<V3.retryAt;setPref2('garagemTaView',falhou?v:v==='3d'?'neon':v==='neon'?'2d':'3d');V3.retryAt=0;view3dApply();if(thTrocou()&&!document.hidden)thMenu()} // troca a música do menu na hora (Neon tem a dela)
// dia e noite: automático pela posição do sol, ou fixo pela escolha. À noite o mapa escurece e os carros acendem os faróis
const LIGHTS=[['auto','Auto'],['day','Dia'],['night','Noite']];
const lightPref=()=>{let v;try{v=localStorage.getItem('garagemTaLight')}catch(e){}return LIGHTS.some(x=>x[0]===v)?v:'auto'};
function nightNow(){const v=lightPref();if(v!=='auto')return v==='night';const p=ta.mapCenter||(ta.lastFix?[ta.lastFix.lat,ta.lastFix.lon]:[]);return window.GFMap.isNight(p[0],p[1])}
function applyLight(){
  const n=nightNow(),root=$('#timeAttack');if(!root)return;
  if(root.dataset.light!==(n?'night':'day'))root.dataset.light=n?'night':'day';
  if(TA_MAP.base)TA_MAP.base.setNight(n);if(V3.ctl)V3.ctl.setNight(n);
  const b=$('#taLightBtn');if(b)b.querySelector('small').textContent=LIGHTS.find(x=>x[0]===lightPref())[1];
}
function cycleLight(){const i=LIGHTS.findIndex(x=>x[0]===lightPref());setPref2('garagemTaLight',LIGHTS[(i+1)%LIGHTS.length][0]);applyLight()}
const setPref2=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
// 3.7.0: verificação de atualização do mapa. O OpenStreetMap informa (cabeçalho Last-Modified) quando desenhou a área;
// o app mostra essa data e avisa quando ela mudou desde a última vez que você viu a mesma área. Respeita o cache do navegador
// (que revalida sozinho quando a cópia vence), como pede a política de uso dos servidores do OpenStreetMap.
const MAP_SEEN_KEY='garagemMapSeen';
function tileXY(lat,lon,z){const n=2**z,r=lat*Math.PI/180;return [Math.floor((lon+180)/360*n),Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n)]}
async function checkMapFreshness(){
  if(!ta.map)return;
  const c=ta.map.getCenter(),z=16,[x,y]=tileXY(c.lat,c.lng,z),key=`${z}/${x}/${y}`;
  if(TA_MAP.freshKey===key&&Date.now()-(TA_MAP.freshAt||0)<600000)return;
  TA_MAP.freshKey=key;TA_MAP.freshAt=Date.now();
  try{
    const r=await fetch(`https://tile.openstreetmap.org/${key}.png`,{credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin'});
    const lm=Date.parse(r.headers.get('last-modified')||'');if(!r.ok||!Number.isFinite(lm))return;
    let seen={};try{seen=JSON.parse(localStorage.getItem(MAP_SEEN_KEY)||'{}')||{}}catch(e){}
    const area=`14/${x>>2}/${y>>2}`,prev=Number(seen[area])||0,isNew=prev>0&&lm>prev;
    delete seen[area];seen[area]=Math.max(lm,prev);
    const ks=Object.keys(seen);if(ks.length>300)ks.slice(0,ks.length-300).forEach(k=>delete seen[k]);
    try{localStorage.setItem(MAP_SEEN_KEY,JSON.stringify(seen))}catch(e){}
    TA_MAP.fresh={lm,isNew,prev};updateMapFresh();
  }catch(e){}
}
function updateMapFresh(){
  const el=$('#taMapFresh');if(!el)return;const f=TA_MAP.fresh;
  el.textContent=f?` · área atualizada em ${new Date(f.lm).toLocaleDateString('pt-BR')}${f.isNew?' (nova versão)':''}`:'';
  el.classList.toggle('is-new',!!(f&&f.isNew));
  if(f&&f.isNew&&!TA_MAP.freshNotified){TA_MAP.freshNotified=true;notify('O mapa desta área foi atualizado pelo OpenStreetMap desde a sua última passagem.')}
}
// --- trânsito de enfeite (4.9.0): carrinhos sem relação com a corrida, sem rastro, sobre as ruas já carregadas no aparelho ---
// cada carrinho é um personagem caricato. pass: você o ultrapassa; passed: ele passa você; angry: você o passa acima do limite
// cada fala é [texto na língua, tradução para o balão]
const TF_CHARS=[
  {lang:'pt-BR',flag:'🇧🇷',
    pass:[['Ô Antelmo, meu consagrado! Vai tirar o pai da forca?',''],['Eita, Antelmo! Deixou o feijão no fogo?','']],
    passed:[['Licença aí, Antelmo! Tô indo pro churrasco!',''],['Falou, Antelmo! É nóis!','']],
    angry:[['Ô Antelmo! Tá doido, sô? Tira o pé!',''],['Aí não, Antelmo! Depois a multa chega e chora!','']]},
  {lang:'en-GB',flag:'🇬🇧',
    pass:[['Oh, jolly good overtake, Antelmo!','Que ultrapassagem esplêndida, Antelmo!'],['In a hurry for tea, Antelmo?','Com pressa para o chá, Antelmo?']],
    passed:[['Pardon me, Antelmo. Terribly sorry!','Com licença, Antelmo. Mil desculpas!'],['Cheerio, Antelmo!','Até logo, Antelmo!']],
    angry:[['Excuse me! That is rather too fast, Antelmo!','Com licença! Está um tanto rápido demais, Antelmo!'],['Good heavens, Antelmo! Slow down!','Céus, Antelmo! Devagar!']]},
  {lang:'de-DE',flag:'🇩🇪',
    pass:[['Sehr effizient, Antelmo!','Muito eficiente, Antelmo!'],['Sie sind drei Sekunden zu früh, Antelmo!','Antelmo, você está três segundos adiantado!']],
    passed:[['Pünktlich wie immer. Tschüss, Antelmo!','Pontual como sempre. Tchau, Antelmo!'],['Achtung, Antelmo! Ich komme!','Atenção, Antelmo! Lá vou eu!']],
    angry:[['Halt, Antelmo! Das ist verboten!','Pare, Antelmo! Isso é proibido!'],['Die Regeln, Antelmo! Langsamer!','As regras, Antelmo! Mais devagar!']]},
  {lang:'fr-FR',flag:'🇫🇷',
    pass:[['Oh là là, Antelmo! Quelle élégance!','Uau, Antelmo! Que elegância!'],['Vous êtes pressé, Antelmo? Et le fromage?','Com pressa, Antelmo? E o queijo?']],
    passed:[['Pardon, Antelmo! Ma baguette refroidit!','Desculpe, Antelmo! Minha baguete está esfriando!'],['Au revoir, mon cher Antelmo!','Até mais, meu caro Antelmo!']],
    angry:[['Mon Dieu, Antelmo! Trop vite!','Meu Deus, Antelmo! Rápido demais!'],['C’est un scandale, Antelmo! Ralentissez!','É um escândalo, Antelmo! Devagar!']]},
  {lang:'ja-JP',flag:'🇯🇵',
    pass:[['すごいですね、Antelmoさん！','Que incrível, Antelmo-san!'],['お先にどうぞ、Antelmoさん。','Pode ir na frente, Antelmo-san.']],
    passed:[['すみません、Antelmoさん！失礼します！','Desculpe, Antelmo-san! Com sua licença!'],['がんばって、Antelmoさん！','Força, Antelmo-san!']],
    angry:[['危ないですよ、Antelmoさん！','Isso é perigoso, Antelmo-san!'],['スピードを落としてください！','Por favor, reduza a velocidade!']]},
  {lang:'pt-PT',flag:'🇵🇹',
    pass:[['Ó Antelmo, ultrapassou-me, ora pois!',''],['Vai com os azeites, ó Antelmo?','']],
    passed:[['Com licença, ó Antelmo, que o pastel de nata não espera!',''],['Adeusinho, Antelmo! Vemo-nos na rotunda!','']],
    angry:[['Ó pá, Antelmo! Abrande lá, que isto não é o autódromo!',''],['Ai Jesus, Antelmo! Olhe o radar!','']]},
  {id:'vovo',lang:'pt-BR',flag:'👴',
    pass:[['Uai, Antelmo! No meu tempo ninguém corria desse jeito, não.',''],['Êta, Antelmo! Passou que nem assombração!','']],passed:[['Dá licença, Antelmo, que o pão de queijo tá esfriando!',''],['Inté, Antelmo! Vou devagarinho e sempre!','']],angry:[['Trem doido, Antelmo! Freia esse negócio!',''],['Cê tá pensando que é quem, Antelmo? O piloto?','']]},
  {id:'tia',lang:'pt-BR',flag:'👵',
    pass:[['Menino, Antelmo! Vai com Deus, mas vai devagar!',''],['Nossa Senhora, Antelmo, que pressa é essa?','']],passed:[['Tchauzinho, Antelmo! Depois me liga!',''],['Olha a tia passando, Antelmo! Segura a marmita!','']],angry:[['Antelmo! Eu vou contar tudo pra tua mãe!',''],['Ai, meu coração! Tira o pé, criatura!','']]},
  {id:'caminhao',lang:'pt-BR',flag:'🚚',
    pass:[['Aí sim, Antelmo! Voou baixo, hein, chefia!',''],['Passa, passa, Antelmo, que a carga é pesada!','']],passed:[['Abre o olho, Antelmo, que o bruto chegou!',''],['Fui, Antelmo! Santos me espera!','']],angry:[['Ô loco, Antelmo! Isso aqui não é pista de avião!',''],['Segura a onda, Antelmo! Quer levar meu retrovisor?','']]},
  {id:'surfista',lang:'pt-BR',flag:'🏄',
    pass:[['Caraca, Antelmo! Passou voando, irado!',''],['Suave, Antelmo? Qual é a pressa, parceiro?','']],passed:[['Valeu, Antelmo! A onda tá boa, fui!',''],['Na moral, Antelmo, te vejo na praia!','']],angry:[['Ih, Antelmo! Vai com calma, maluco!',''],['Pô, Antelmo! Assim a vibe vai embora!','']]},
  {id:'italiano',lang:'it-IT',flag:'🇮🇹',
    pass:[['Mamma mia, Antelmo! Che sorpasso!','Nossa, Antelmo! Que ultrapassagem!'],['Dove vai, Antelmo? A mangiare la pizza?','Aonde vai, Antelmo? Comer pizza?']],passed:[['Ciao, Antelmo! La nonna mi aspetta!','Tchau, Antelmo! A vovó me espera!'],['Permesso, Antelmo! Arrivo!','Licença, Antelmo! Estou chegando!']],angry:[['Ma che fai, Antelmo? Piano, piano!','O que é isso, Antelmo? Devagar!'],['Basta, Antelmo! Sei matto?','Chega, Antelmo! Está louco?']]},
  {id:'argentino',lang:'es-AR',flag:'🇦🇷',
    pass:[['¡Golazo de Antelmo! ¡Qué maniobra!','Golaço de Antelmo! Que manobra!'],['¡Che, Antelmo! ¿Adónde vas tan apurado?','Ei, Antelmo! Aonde vai com tanta pressa?']],passed:[['¡Permiso, Antelmo! ¡Que se enfría el asado!','Licença, Antelmo! O churrasco esfria!'],['¡Chau, Antelmo! ¡Nos vemos!','Tchau, Antelmo! Até mais!']],angry:[['¡Pará, Antelmo! ¡Estás loco!','Para, Antelmo! Está louco!'],['¡Tarjeta roja para Antelmo! ¡Más despacio!','Cartão vermelho! Mais devagar!']]},
  {id:'gaucho',lang:'pt-BR',flag:'🧉',
    pass:[['Bah, Antelmo! Mas que barbaridade de ultrapassagem, tchê!',''],['Capaz, Antelmo! Vai buscar erva pro chimarrão?','']],passed:[['Licença, Antelmo, que o churrasco não espera, tchê!',''],['Até mais ver, Antelmo! Me fui!','']],angry:[['Bah, Antelmo! Segura esse cavalo, vivente!',''],['Ô Antelmo, devagar, que tu não é o Ayrton, tchê!','']]},
  {id:'nordestina',lang:'pt-BR',flag:'🌵',
    pass:[['Oxente, Antelmo! Que carreira é essa, meu fi?',''],['Eita, Antelmo, passou igual um foguete de São João!','']],passed:[['Arreda, Antelmo, que o cuscuz tá esperando!',''],['Xêro, Antelmo! Vou me picar!','']],angry:[['Vixe Maria, Antelmo! Tira o pé, cabra!',''],['Ôxe, Antelmo! Tu quer é voar, é?','']]},
  {id:'locutor',lang:'pt-BR',flag:'🎙️',
    pass:[['Olha o Antelmo! Passou! Que jogada sensacional!',''],['Haja coração! Antelmo assume a ponta!','']],passed:[['Lá vem ele pela direita! Segura essa, Antelmo!',''],['E o Antelmo ficou pra trás, minha gente!','']],angry:[['É falta! Antelmo acima do limite!',''],['Cartão amarelo pra você, Antelmo! Reduz!','']]},
  {id:'pamonha',lang:'pt-BR',flag:'🌽',
    pass:[['Olha a pamonha, Antelmo! Passou tão rápido que nem provou!',''],['Pamonha quentinha, Antelmo! Volta aqui!','']],passed:[['Olha o carro da pamonha passando, Antelmo!',''],['É o puro creme do milho, Antelmo! Tchau!','']],angry:[['Devagar, Antelmo! Vai derrubar minhas pamonhas!',''],['Antelmo, respeita o limite, que o milho é sensível!','']]},
  {id:'coach',lang:'pt-BR',flag:'💪',
    pass:[['Isso, Antelmo! Ultrapasse os seus limites! Menos o da via!',''],['Você é um vencedor, Antelmo!','']],passed:[['Enquanto você descansa, Antelmo, eu acelero!',''],['Foco, Antelmo! Te vejo no topo!','']],angry:[['Antelmo, pressa não é produtividade!',''],['Respira, Antelmo! Reduz e mentaliza a multa!','']]},
  {id:'influencer',lang:'pt-BR',flag:'🤳',
    pass:[['Gente, o Antelmo me ultrapassou ao vivo!',''],['Antelmo, arrasou! Vai pro meu story!','']],passed:[['Beijo, Antelmo! Segue lá o meu canal!',''],['Partiu, Antelmo! Deixa o like!','']],angry:[['Antelmo, isso vai dar ruim! Vou ter que filmar!',''],['Socorro, Antelmo! Reduz, que eu borrei o batom!','']]}
],TF_GAP=12000;
const TF={cars:[],timer:0,last:0,said:0,bag:{},ahead:0,back:false,next:0},TF_N=8,TF_NEAR=90,TF_FAR=700,TF_GONE=1000;
const tfDist=(a,b,c,d)=>Math.hypot((c-a)*110540,(d-b)*111320*Math.cos(a*Math.PI/180));
function tfWays(lat,lon){ // só o que já está na memória: não pede nada à internet
  const [x,y]=tileXY(lat,lon,ROAD_Z),seen=new Set(),out=[];
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const w of roadsAt((x+i)+'/'+(y+j))||[])if(!seen.has(w)){seen.add(w);out.push(w)}
  return out;
}
function tfSeg(c){const g=c.w.g,a=c.i*2,b=(c.i+c.dir)*2;return {la:g[a],lo:g[a+1],lb:g[b],ob:g[b+1],m:tfDist(g[a],g[a+1],g[b],g[b+1])}}
function tfUse(c,w,i,dir){ // coloca o carrinho no ponto i da rua w
  const n=w.g.length/2;if(i+dir<0||i+dir>=n)dir=-dir;
  c.w=w;c.i=i;c.dir=dir;c.m=0;c.v=(roadLimit(w).value||40)/3.6*(.55+Math.random()*.4);
}
function tfTurn(c){ // fim da rua: segue por uma rua ligada; sem saída em mão dupla, volta
  const g=c.w.g,la=g[c.i*2],lo=g[c.i*2+1],opts=[];
  for(const w of tfWays(la,lo)){
    if(w===c.w)continue;const n=w.g.length/2;
    for(let i=0;i<n;i++)if(tfDist(la,lo,w.g[i*2],w.g[i*2+1])<6){if(i<n-1)opts.push([w,i,1]);if(i>0&&w.t.oneway!=='yes')opts.push([w,i,-1]);break}
  }
  c.was=Math.atan2((lo-g[(c.i-c.dir)*2+1])*Math.cos(la*Math.PI/180),la-g[(c.i-c.dir)*2]);
  if(opts.length){ // na maioria das vezes segue o mais reto, para ficar na mesma avenida
    const k=Math.cos(la*Math.PI/180),p=(c.i-c.dir)*2,ax=(lo-g[p+1])*k,ay=la-g[p];
    const straight=([w,i,d])=>{const j=(i+d)*2,bx=(w.g[j+1]-w.g[i*2+1])*k,by=w.g[j]-w.g[i*2];return (ax*bx+ay*by)/(Math.hypot(ax,ay)*Math.hypot(bx,by)||1)};
    tfUse(c,...(Math.random()<.85?opts.reduce((a,b)=>straight(b)>straight(a)?b:a):opts[Math.random()*opts.length|0]));
  }
  else if(c.w.t.oneway!=='yes')tfUse(c,c.w,c.i,-c.dir);
  else return false;
  return true;
}
function tfAdvance(c,left){ // anda "left" metros pela rua; devolve a posição, ou null num beco sem saída
  let s=tfSeg(c),hops=0;
  while(c.m+left>=s.m){left-=s.m-c.m;c.i+=c.dir;c.m=0;
    if(c.i+c.dir<0||c.i+c.dir>=c.w.g.length/2){if(++hops>4||!tfTurn(c))return null}
    s=tfSeg(c)}
  c.m+=left;const f=s.m?c.m/s.m:0;return [s.la+(s.lb-s.la)*f,s.lo+(s.ob-s.lo)*f,s];
}
// cada um na sua faixa: à direita do próprio sentido; quem vem de trás para ultrapassar passa pela esquerda (CTB, art. 29, IX)
function tfFaixa(c,lat,lon,dir){const o=c.passa?-2.6:2.6;return [lat-Math.sin(dir)*o/110540,lon+Math.cos(dir)*o/(111320*Math.cos(lat*Math.PI/180))]}
// não atravessa o carrinho da frente: perto dele, na mesma faixa e sentido, anda no ritmo dele
function tfPasso(c){if(!c.ll)return c.v;let v=c.v;const k=Math.cos(c.ll[0]*Math.PI/180),sn=Math.sin(c.rumo),cs=Math.cos(c.rumo);
  for(const o of TF.cars){if(o===c||!o.ll||!o.passa!==!c.passa||Math.cos(o.rumo-c.rumo)<.5)continue;
    const y=(o.ll[0]-c.ll[0])*110540,x=(o.ll[1]-c.ll[1])*111320*k,frente=x*sn+y*cs,lado=Math.abs(x*cs-y*sn);
    if(frente>=0&&frente<12&&lado<3&&(frente>.5||TF.cars.indexOf(o)<TF.cars.indexOf(c)))v=Math.min(v,o.v*(frente<8?.5:1))}
  return v}
function tfMake(w,i,dir){
  const c={who:TF_CHARS[TF.next++%TF_CHARS.length]},look={m:Math.random()*10|0,c:Math.random()*CAR_COLORS.length|0};
  tfUse(c,w,i,dir);
  const el=document.createElement('div');el.className='tf';el.style.setProperty('--gc',CAR_COLORS[look.c][1]);el.innerHTML=`<div class="gh-car">${tfSvg(look,26,47)}</div><b class="tf-say" hidden></b>`;
  c.el=el;c.mk=window.L.marker([c.w.g[c.i*2],c.w.g[c.i*2+1]],{icon:window.L.divIcon({className:'gh-icon',html:el,iconSize:[44,44],iconAnchor:[22,22]}),interactive:false,keyboard:false,zIndexOffset:-2000}).addTo(ta.map);
  return c;
}
function tfNearCar(ways,at,behind){ // na sua rua: um mais lento à frente (você alcança) ou um mais rápido atrás (ele passa)
  const w=nearestRoad(ways,{lat:at[0],lon:at[1]},ta.head);if(!w)return null;
  let best=0,bd=1e9;for(let i=0;i<w.g.length/2;i++){const d=tfDist(at[0],at[1],w.g[i*2],w.g[i*2+1]);if(d<bd){bd=d;best=i}}
  const n=w.g.length/2,j=best<n-1?best+1:best-1,k=Math.cos(at[0]*Math.PI/180),h=ta.head*Math.PI/180;
  let dir=j-best;if((w.g[j*2]-w.g[best*2])*Math.cos(h)+(w.g[j*2+1]-w.g[best*2+1])*k*Math.sin(h)<0)dir=-dir;
  if(behind)dir=-dir;else if(w.t.oneway==='yes')dir=1;
  const c=tfMake(w,best,dir);let p=tfAdvance(c,behind?40+Math.random()*50:60+Math.random()*90);
  if(!p){c.mk.remove();return null}
  if(behind){const m=tfSeg(c).m;c.i+=c.dir;c.dir=-c.dir;c.m=m-c.m;c.passa=true} // dá meia-volta: agora vem na sua direção de viagem
  c.v=(behind?Math.max(25,ta.speed*(1.35+Math.random()*.3)):Math.max(8,ta.speed*(.4+Math.random()*.2)))/3.6;
  c.mk.setLatLng([p[0],p[1]]);return c;
}
function tfPass(c,at,lat,lon){ // compara o lado em que o carrinho está: à sua frente ou atrás, na mesma rua
  if(ta.state!=='running'||!Number.isFinite(ta.head)||!Number.isFinite(ta.speed))return;
  const k=Math.cos(at[0]*Math.PI/180),dy=(lat-at[0])*110540,dx=(lon-at[1])*111320*k,h=ta.head*Math.PI/180;
  const along=dx*Math.sin(h)+dy*Math.cos(h),side=Math.abs(dx*Math.cos(h)-dy*Math.sin(h));
  if(side>30||Math.abs(along)>120){if(side>60)c.pos=0;return}
  const pos=along>8?1:along<-8?-1:0,was=c.pos;if(!pos)return;c.pos=pos;
  if(!was||was===pos||c.spoke)return;
  if(pos<0){if(ta.speed<10)return;const lim=currentLimit();tfSpeak(c,lim&&ta.speed>lim.value+1?'angry':'pass')}
  else tfSpeak(c,'passed');
}
// as falas vêm gravadas no app (audio/tf), geradas com vozes abertas: não dependem das vozes instaladas no celular
const TFV={buf:new Map(),stop:null};
const tfClip=(lang,kind,i)=>`audio/tf/${lang}-${kind}-${i+1}.mp3`;
// 4.55.0: gravações da família. Raras (8% das falas, no mínimo 5 minutos entre elas) e em volume menor: "calma" dentro do limite, "brava" acima dele
const TF_FAM={calma:[['Caren',1],['Caleb',1],['Antelmo',1]],brava:[['Antelmo',1],['Antelmo',2],['Caleb',1],['Caren',1]]};
function tfHush(){if(TFV.stop){try{TFV.stop()}catch(e){}}TFV.stop=null}
async function tfPlay(url,vol=1){
  tfHush();
  try{
    if(taAudio){
      let b=TFV.buf.get(url);
      if(!b){const r=await fetch(url);if(!r.ok)throw new Error(r.status);b=await taAudio.decodeAudioData(await r.arrayBuffer());TFV.buf.set(url,b)}
      const src=taAudio.createBufferSource();src.buffer=b;const gn=taAudio.createGain();gn.gain.value=vol;src.connect(gn).connect(taAudio.destination);TFV.stop=()=>src.stop();src.start();
    }else{const x=new Audio(url);x.volume=vol;TFV.stop=()=>x.pause();await x.play()}
  }catch(e){}
}
function tfSpeak(c,kind){ // uma fala por carrinho; não abaixa a música nem atropela outra voz
  const now=Date.now();if(now-TF.said<(kind==='angry'?6000:TF_GAP)||VO.until>now)return;TF.said=now;c.spoke=true;
  if(ta.sound&&Math.random()<.08&&now-(TF.fam||0)>300000){TF.fam=now;const grupo=kind==='angry'?'brava':'calma';let fb=TF.bag[grupo];if(!fb||!fb.length)fb=TF.bag[grupo]=TF_FAM[grupo].map((x,i)=>i).sort(()=>Math.random()-.5);
    const [nome,n]=TF_FAM[grupo][fb.pop()],bl=c.el.querySelector('.tf-say');bl.textContent=`🔊 ${nome}`;bl.classList.toggle('angry',kind==='angry');bl.hidden=false;setTimeout(()=>{bl.hidden=true},4500);
    rlog('f',`audio/tf/fam-${nome.toLowerCase()}-${grupo}-${n}.mp3`,nome);tfPlay(`audio/tf/fam-${nome.toLowerCase()}-${grupo}-${n}.mp3`,.5);return}
  const who=c.who,key=who.id||who.lang,id=key+kind;let bag=TF.bag[id];if(!bag||!bag.length)bag=TF.bag[id]=who[kind].map((x,i)=>i).sort(()=>Math.random()-.5);
  const i=bag.pop(),[text,pt]=who[kind][i],b=c.el.querySelector('.tf-say');b.textContent=`${who.flag} ${text}`;
  if(pt){const t=document.createElement('i');t.textContent=pt;b.appendChild(t)}
  b.classList.toggle('angry',kind==='angry');b.hidden=false;setTimeout(()=>{b.hidden=true},4500);
  rlog('f',tfClip(key,kind,i),`${who.flag} ${pt||text}`);
  if(ta.sound)tfPlay(tfClip(key,kind,i));
}
function tfSpawn(ways,at){
  for(let k=0;k<12;k++){
    const w=ways[Math.random()*ways.length|0],i=Math.random()*(w.g.length/2)|0,d=tfDist(at[0],at[1],w.g[i*2],w.g[i*2+1]);
    if(d<TF_NEAR||d>TF_FAR)continue;
    return tfMake(w,i,w.t.oneway==='yes'||Math.random()<.5?1:-1);
  }
}
function tfClear(){TF.cars.forEach(c=>c.mk.remove());TF.cars=[]}
// 4.10.0: linhas de cura, sempre sobre ruas de carro. Aparecem ao acaso no mapa (na sua rua ou em ruas vizinhas) e devolvem barra de tolerância a quem passa por cima
// dentro do limite. Quanto maior o traçado, mais devolve. Barra vazia não volta. Na contramão de rua de mão única não vale.
const EG={list:[],next:0,seen:0,MAX:3,MAXSEC:20};
// 4.16.1: só cura quem está em cima do traçado e no rumo dele. Folga de lado = erro do GPS (10 a 15 m); nas pontas, 3 m
function egSobre(pts,pos,folga,head){
  const kx=111320*Math.cos(pos[0]*Math.PI/180),ky=110540;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],ax=(a[1]-pos[1])*kx,ay=(a[0]-pos[0])*ky,dx=(b[1]-a[1])*kx,dy=(b[0]-a[0])*ky,q=dx*dx+dy*dy;if(!q)continue;
    const t=-(ax*dx+ay*dy)/q,len=Math.sqrt(q);
    if((i===1&&t<-3/len)||(i===pts.length-1&&t>1+3/len))continue;
    const tc=Math.max(0,Math.min(1,t));if(Math.hypot(ax+dx*tc,ay+dy*tc)>folga)continue;
    if(Number.isFinite(head)){
      if(b[2]!==null&&b[2]!==undefined){if(angDiff(b[2]*180/Math.PI,head)>45)continue} // mão única
      else{const d=angDiff((Math.atan2(dx,dy)*180/Math.PI+360)%360,head);if(d>45&&d<135)continue} // cruzando não vale
    }
    return true;
  }
  return false;
}
// onde o carro está na tela: no 3D ele desliza até a leitura do GPS, e é por essa posição que você se guia
function egPos(){const c=V3.ctl,p=c&&c.ready&&c.carro();if(p)return [p.lat,p.lng];const f=ta.lastFix;return f?[f.lat,f.lon]:ta.mapCenter}
const egDrop=e=>{e.line.remove();if(e.seta)e.seta.remove();(e.fx||[]).forEach(m=>m.remove())};
const somBarraCheia=()=>{if(ta.sound)coNotas([[988,0,.1,.06,'triangle'],[988,.13,.1,.06,'triangle'],[1480,.26,.45,.07,'sine']])};
function egAura(on){document.querySelectorAll('.gh.me').forEach(e=>e.classList.toggle('curando',on))}
function egClear(){egAura(false);EG.list.forEach(egDrop);EG.list=[];EG.next=0;cureSet(false,true)}
function egMake(ways,at){
  const here=nearestRoad(ways,{lat:at[0],lon:at[1]},ta.head),off=!here||Math.random()<.4,v=Math.max(20,ta.speed)/3.6,len=v*(3+Math.random()*17); // travessia de 3 a 20 s na velocidade de agora
  for(let t=0;t<25;t++){
    let w=here,i=0,dir=1,skip=0;
    if(off){w=ways[Math.random()*ways.length|0];if(w===here)continue;i=Math.random()*(w.g.length/2)|0;const d=tfDist(at[0],at[1],w.g[i*2],w.g[i*2+1]);if(d<60||d>350)continue;dir=Math.random()<.5?1:-1}
    else{let bd=1e9;for(let k=0;k<w.g.length/2;k++){const d=tfDist(at[0],at[1],w.g[k*2],w.g[k*2+1]);if(d<bd){bd=d;i=k}}
      const n=w.g.length/2,j=i<n-1?i+1:i-1,c=Math.cos(at[0]*Math.PI/180),h=ta.head*Math.PI/180;
      dir=j-i;if((w.g[j*2]-w.g[i*2])*Math.cos(h)+(w.g[j*2+1]-w.g[i*2+1])*c*Math.sin(h)<0)dir=-dir;skip=60+Math.random()*240}
    const c={};tfUse(c,w,i,dir);
    const pts=[];let p=tfAdvance(c,skip),prev=null;
    for(let m=0;p&&m<=len;m+=3){
      if(prev&&prev.w===c.w&&prev.dir!==c.dir)break; // rua sem saída: a linha termina ali, não volta por cima de si
      prev={w:c.w,dir:c.dir};
      pts.push([p[0],p[1],c.w.t.oneway==='yes'?Math.atan2((p[2].ob-p[2].lo)*c.dir*Math.cos(p[0]*Math.PI/180),(p[2].lb-p[2].la)*c.dir):null]);p=tfAdvance(c,3)} // passo de 3 m: acompanha as curvas sem cortar esquina por cima de casas
    if((pts.length-1)*3<v*3)continue; // menos de 3 s (rua sem saída): tenta outro lugar
    const real=(pts.length-1)*3,value=.1+.2*Math.min(1,Math.max(0,(real/v-3)/17));
    const line=window.L.polyline(pts.map(x=>[x[0],x[1]]),{renderer:ta.map.egSvg||(ta.map.egSvg=window.L.svg()),className:'eg',color:'#39ff88',weight:22,opacity:.95,interactive:false}).addTo(ta.map);
    const seta=window.L.polyline(pts.map(x=>[x[0],x[1]]),{renderer:ta.map.egSvg,className:'eg-seta',color:'#fff',weight:6,opacity:1,interactive:false}).addTo(ta.map);
    const fx=[];for(let k=6;k<pts.length-3;k+=15)fx.push(window.L.marker([pts[k][0],pts[k][1]],{icon:window.L.icon({iconUrl:'fx/cura-linha.png',iconSize:[30,30],className:'eg-fx'}),interactive:false,keyboard:false,zIndexOffset:-2500}).addTo(ta.map)); // a cada 45 m
    curePreload();return {pts,len:real,value,left:value,used:0,line,seta,fx,born:Date.now()};
  }
}
function egTick(dt,at){
  if(ta.state!=='running'||!at||(ta.tol||0)>=1||multaAberta()){if(EG.list.length)egClear();return}
  const now=Date.now(),kmh=Number.isFinite(ta.speed)?ta.speed:0;
  EG.list=EG.list.filter(e=>{const keep=e.left>0&&now-e.born<90000&&tfDist(at[0],at[1],e.pts[0][0],e.pts[0][1])<700;if(!keep)egDrop(e);return keep});
  if(!EG.next)EG.next=now+6000+Math.random()*10000;
  if(now>=EG.next&&EG.list.length<EG.MAX&&kmh>=15&&Number.isFinite(ta.head)){
    const ways=tfWays(at[0],at[1]),e=ways.length&&egMake(ways,at);
    if(e){EG.list.push(e);EG.next=now+20000+Math.random()*40000}else EG.next=now+3000;
  }
  const lim=currentLimit(),ok=!lim||Math.round(kmh)<=lim.value;let on=false;
  let cheia=false;
  const pos=egPos(),folga=Math.max(10,Math.min(15,(ta.lastFix&&ta.lastFix.acc)||10));
  if(kmh>=5)for(const e of EG.list){ // 4.30.0: o efeito vale também com a barra cheia (só não há o que recuperar)
    if(e.left<=0||!egSobre(e.pts,pos,folga,ta.head))continue;
    if(!ok){if(!e.avisado){e.avisado=true;notify('Linha de cura: volte ao limite para recuperar a barra.')}break}
    if((ta.tol||0)<1e-6){cheia=true;EG.seen=0;if(!e.cheia){e.cheia=true;somBarraCheia()}break}
    if(!e.used)rlog('h');
    const gain=Math.min(e.left,ta.tol||0,e.value*kmh/3.6*dt/e.len);e.left-=gain;e.used+=dt;if(e.used>=EG.MAXSEC)e.left=0;
    ta.tol=Math.max(0,(ta.tol||0)-gain);if(ta.tol<1e-6)ta.tol=0;on=true;updateGauge();break;
  }
  if(on)EG.seen=now;
  const vivo=on||now-EG.seen<600; // 0,6 s de folga para uma oscilação do GPS não picotar o áudio
  cureSet(vivo);egAura(vivo||cheia);
  $('#taGauge').classList.toggle('charge',on);
}
// 4.16.0: Coin Attack, ligado em toda corrida. Moedas aparecem em ruas ao redor e são coletadas ao passar, sem toque.
// Só com a barra de tolerância ativa; acima do limite o saldo perde 1 por segundo até voltar.
const CO={list:[],next:0,MAX:8,RAIO:18,VALORES:[[1,.5],[5,.25],[10,.13],[25,.08],[50,.04]],ant:null,fim:false,seg:0};
function coValor(){if(multaAberta())return 1;let x=Math.random();for(const [v,p] of CO.VALORES){if((x-=p)<0)return v}return 1}
const coSaldo=()=>Math.floor(ta.coins||0);
function coHud(classe){
  let h=$('#taCoins');
  if(!h){const st=$('#timeAttack .ta-stage');if(!st)return;h=document.createElement('div');h.id='taCoins';h.setAttribute('aria-live','off');h.innerHTML='<i></i><b>0</b><em></em>';st.appendChild(h)}
  h.querySelector('b').textContent=coSaldo();h.classList.toggle('fim',(ta.tol||0)>=1);
  if(classe){h.classList.remove('ganhou','perdeu');void h.offsetWidth;h.classList.add(classe)}
}
function coGanho(v){const e=$('#taCoins em');if(e)e.textContent=`+${v}`;coHud('ganhou')}
// sons sintetizados na hora: tocam por cima da música, sem abaixá-la
function coNotas(notas){ // [frequência, início, duração, volume, onda, frequência final]
  if(!ta.sound)return;taAudioUnlock();if(!taAudio)return;
  const t=taAudio.currentTime+.01;
  for(const [f,d,dur,vol,onda,fim] of notas){
    const o=taAudio.createOscillator(),g=taAudio.createGain(),a=t+d;o.type=onda;o.frequency.setValueAtTime(f,a);if(fim)o.frequency.exponentialRampToValueAtTime(fim,a+dur);
    g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(vol,a+.006);g.gain.exponentialRampToValueAtTime(.001,a+dur);o.connect(g).connect(taAudio.destination);o.start(a);o.stop(a+dur+.02);
  }
}
// pegou: tilintar de moeda subindo; as de 25 e 50 ganham uma cascata
// 4.62.0: o que acontece na corrida fica registrado para o replay (js/replay.js)
function rlog(...e){if(ta.state!=='running')return;const l=ta.log||(ta.log=[]);if(l.length<400)l.push([Math.round((Date.now()-ta.startAt)/100)/10,...e])}
function coSom(v){
  const n=[[988,0,.09,.3,'square'],[1319,.08,.34,.3,'square'],[2637,.08,.28,.12,'sine']];
  if(v>=25)n.push([1568,.2,.14,.24,'square'],[1976,.29,.14,.24,'square'],[2637,.38,.45,.24,'square'],[3951,.38,.4,.1,'sine']);
  coNotas(n);
}
// perdeu: duas quedas graves, bem diferentes do bipe de excesso
function coSomPerde(){coNotas([[660,0,.14,.3,'sawtooth',330],[440,.13,.3,.3,'sawtooth',147]])}
const coDrop=c=>c.mk.remove();
function coClear(){CO.list.forEach(coDrop);CO.list=[];CO.next=0;CO.ant=null}
function coMake(ways,at){
  const here=nearestRoad(ways,{lat:at[0],lon:at[1]},ta.head);
  for(let t=0;t<20;t++){
    let w,i,dir,pula;
    if(here&&Number.isFinite(ta.head)&&Math.random()<.4){ // à frente, na sua rua
      w=here;let bd=1e9;i=0;for(let k=0;k<w.g.length/2;k++){const d=tfDist(at[0],at[1],w.g[k*2],w.g[k*2+1]);if(d<bd){bd=d;i=k}}
      const n=w.g.length/2,j=i<n-1?i+1:i-1,c=Math.cos(at[0]*Math.PI/180),h=ta.head*Math.PI/180;
      dir=j-i;if((w.g[j*2]-w.g[i*2])*Math.cos(h)+(w.g[j*2+1]-w.g[i*2+1])*c*Math.sin(h)<0)dir=-dir;pula=80+Math.random()*320;
    }else{w=ways[Math.random()*ways.length|0];i=Math.random()*(w.g.length/2)|0;dir=w.t.oneway==='yes'||Math.random()<.5?1:-1;pula=Math.random()*60}
    const c={};tfUse(c,w,i,dir);const p=tfAdvance(c,pula);if(!p)continue;
    const d=tfDist(at[0],at[1],p[0],p[1]);if(d<60||d>400||CO.list.some(x=>tfDist(p[0],p[1],x.lat,x.lon)<40))continue;
    const graus=(Math.atan2((p[2].ob-p[2].lo)*c.dir*Math.cos(p[0]*Math.PI/180),(p[2].lb-p[2].la)*c.dir)*180/Math.PI+360)%360;
    const v=coValor(),el=document.createElement('div');el.className=`coin c${v}`;el.dataset.g=Math.round(graus);el.innerHTML=`<b>${v}</b>`;
    const mk=window.L.marker([p[0],p[1]],{icon:window.L.divIcon({className:'gh-icon',html:el,iconSize:[30,30],iconAnchor:[15,15]}),interactive:false,keyboard:false,zIndexOffset:-1000}).addTo(ta.map);
    return {lat:p[0],lon:p[1],v,graus,mao:c.w.t.oneway==='yes',mk,born:Date.now()};
  }
}
// 4.42.0: chave no mapa. Uma por vez, numa rua à frente, a cada 2 a 5 km rodados; só se pega correndo e dentro do limite
const KY={k:null,falta:null,visto:0,next:0},FALTA_KEY='garagemChaveFalta';
const chSorteio=()=>2000+Math.random()*3000;
function keyClear(){if(KY.k){KY.k.mk.remove();KY.k=null}}
function keyTick(){
  const fix=ta.lastFix,now=Date.now();
  if(ta.state!=='running'){keyClear();return}
  if(!fix||!ta.map)return;const c=shop().ch;if(c.m>=CH.MAPA||chTotal(c)>=CH.TOTAL){keyClear();return}
  if(KY.falta===null){let n=NaN;try{n=Number(localStorage.getItem(FALTA_KEY))}catch(e){}KY.falta=n>0?Math.min(5000,n):chSorteio()}
  const metros=(ta.gps&&ta.gps.meters)||0,andou=Math.max(0,metros-KY.visto);KY.visto=metros;
  const at=[fix.lat,fix.lon],kmh=Number.isFinite(ta.speed)?ta.speed:0;
  if(KY.k){
    const d=tfDist(at[0],at[1],KY.k.lat,KY.k.lon),a=KY.ant||at;KY.ant=at;
    if(d>700||now-KY.k.born>240000){keyClear();KY.falta=500;return}
    const salto=tfDist(a[0],a[1],at[0],at[1]),passos=salto>150?1:Math.max(1,Math.ceil(salto/10));let perto=false;
    for(let k=1;k<=passos&&!perto;k++){const f=salto>150?1:k/passos;perto=tfDist(a[0]+(at[0]-a[0])*f,a[1]+(at[1]-a[1])*f,KY.k.lat,KY.k.lon)<=25}
    const lm=currentLimit();
    if(perto&&!(lm&&kmh>overAt(lm.value))){
      keyClear();KY.falta=chSorteio();const s=shop();if(s.ch.m>=CH.MAPA)return;s.ch.m++;data.shop=s;rlog('c');persist('Chave encontrada',`${chTotal(s.ch)} de ${CH.TOTAL}`);
      window.GFChaves&&chUi.pega(chTotal(s.ch));if(chTotal(s.ch)===CH.TOTAL)chUi.conquista(['A última chave!'],CH.TOTAL,[SEC+4]);
    }
    return;
  }
  KY.falta-=andou<500?andou:0;try{localStorage.setItem(FALTA_KEY,String(Math.max(1,Math.round(KY.falta))))}catch(e){}
  if(KY.falta>0||now<KY.next||kmh<10||!Number.isFinite(ta.head))return;KY.next=now+3000;
  const ways=tfWays(at[0],at[1]),here=ways.length&&nearestRoad(ways,{lat:at[0],lon:at[1]},ta.head);if(!here)return;
  let bd=1e9,i=0;for(let k=0;k<here.g.length/2;k++){const d=tfDist(at[0],at[1],here.g[k*2],here.g[k*2+1]);if(d<bd){bd=d;i=k}}
  const n=here.g.length/2,j=i<n-1?i+1:i-1,cs=Math.cos(at[0]*Math.PI/180),h=ta.head*Math.PI/180;
  let dir=j-i;if((here.g[j*2]-here.g[i*2])*Math.cos(h)+(here.g[j*2+1]-here.g[i*2+1])*cs*Math.sin(h)<0)dir=-dir;
  const car={};tfUse(car,here,i,dir);const p=tfAdvance(car,150+Math.random()*200);if(!p)return;
  const d=tfDist(at[0],at[1],p[0],p[1]);if(d<80||d>450)return;
  const el=document.createElement('div');el.className='chave-mapa';el.innerHTML='<i class="chave-anim"></i>';el.dataset.ll=`${p[0]},${p[1]}`;
  const mk=window.L.marker([p[0],p[1]],{icon:window.L.divIcon({className:'gh-icon',html:el,iconSize:[40,40],iconAnchor:[20,20]}),interactive:false,keyboard:false,zIndexOffset:-900}).addTo(ta.map);
  KY.k={lat:p[0],lon:p[1],mk,born:now};KY.ant=at;
}
let chUi=null;
// na chegada: conta as barras vazias seguidas (selo), a chave do campeonato vencido e a do percurso perfeito
function chegadaChaves(p,pistaId,champRes){
  if(!p||p.noOdo)return;
  const s=shop(),linhas=[],antes=CARS.map((_,i)=>i).filter(i=>i>=SEC&&visivel(i,s));
  if(p.tol>=1){if(!s.selo.x){s.selo.s++;if(s.selo.s>=CH.SEGUIDAS){s.selo={s:0,x:true};notify('Você perdeu o selo Bom Condutor: 5 chegadas seguidas com a tolerância vazia. Os carros secretos estão bloqueados.')}}}
  else s.selo.s=0;
  const c=s.ch;
  if(champRes&&champRes.ok&&champRes.end&&champRes.table[0]&&champRes.table[0].me&&!c.c.includes(champRes.cup)){c.c.push(champRes.cup);linhas.push(`Campeonato ${cupBy(champRes.cup).name} vencido`)}
  // perfeito: nenhum segundo acima do limite, pelo menos 5 km e limite conhecido em 80% do tempo (sem limite não há o que ultrapassar)
  if(ta.overSec===0&&(p.gpsKm||0)>=CH.KM&&p.limPct>=CH.COM_LIMITE&&chTotal(c)<CH.TOTAL){
    const pi=pistaId&&pistaById(pistaId);
    if(pistaId){if(pi&&matchesPista(pi,p.track)&&(c.p[pi.id]||0)<CH.POR_PISTA&&chCorrida(c)<CH.CORRIDA){c.p[pi.id]=(c.p[pi.id]||0)+1;linhas.push(`Corrida perfeita em ${pi.name} (${chCorrida(c)} de ${CH.CORRIDA})`)}}
    else if(ta.teveRota){if(c.r<CH.ROTA){c.r++;linhas.push(`Rota perfeita (${c.r} de ${CH.ROTA})`)}}
    else if(c.v<CH.VIAGEM){c.v++;linhas.push(`Viagem perfeita (${c.v} de ${CH.VIAGEM})`)}
  }
  data.shop=s;persist('Chegada',linhas.join(' · '));
  if(linhas.length&&chUi){const novos=CARS.map((_,i)=>i).filter(i=>i>=SEC&&visivel(i,s)&&!antes.includes(i));setTimeout(()=>chUi.conquista(linhas,chTotal(s.ch),novos),900)}
}
function coTick(dt){
  if(ta.state!=='running'){if(CO.list.length)coClear();return}
  const lm=currentLimit(),kmh=Number.isFinite(ta.speed)?ta.speed:0;
  // penalidade: 1 moeda por segundo enquanto estiver acima (mesma regra que gasta a barra)
  if(lm&&ta.speedAt&&Date.now()-ta.speedAt<6000&&kmh>overAt(lm.value)){
    CO.seg+=dt;while(CO.seg>=1){CO.seg-=1;if(ta.coins>0){ta.coins--;const e=$('#taCoins em');if(e)e.textContent='−1';coHud('perdeu');coSomPerde()}}
  }else CO.seg=0;
  if((ta.tol||0)>=1){if(!CO.fim){CO.fim=true;coClear();coHud();notify('Barra de tolerância vazia: nada de moedas até o fim desta corrida.')}return}
  const fix=ta.lastFix,now=Date.now();if(!fix||!ta.map)return;
  const at=[fix.lat,fix.lon];
  // entre duas leituras do GPS o carro anda dezenas de metros: confere o trecho inteiro, não só o ponto de chegada
  const a=CO.ant||at;CO.ant=at;const salto=tfDist(a[0],a[1],at[0],at[1]),passos=salto>150?1:Math.max(1,Math.ceil(salto/10));
  CO.list=CO.list.filter(c=>{
    if(now-c.born>150000||tfDist(at[0],at[1],c.lat,c.lon)>700){coDrop(c);return false}
    if(c.mao&&Number.isFinite(ta.head)&&angDiff(c.graus,ta.head)>100)return true; // contramão não vale
    for(let k=1;k<=passos;k++){const f=salto>150?1:k/passos;if(tfDist(a[0]+(at[0]-a[0])*f,a[1]+(at[1]-a[1])*f,c.lat,c.lon)<=CO.RAIO){
      ta.coins+=c.v;rlog('m',c.v);coGanho(c.v);coSom(c.v);coDrop(c);return false}}
    return true;
  });
  if(CO.list.length<CO.MAX&&now>=CO.next){
    const ways=tfWays(at[0],at[1]),c=ways.length&&coMake(ways,at);if(c)CO.list.push(c);
    CO.next=now+(c?CO.list.length<4?700:4000:2000);
  }
}
// ranking de moedas: melhor marca de cada corredor, no trajeto e no geral
function coRank(rs){
  const vistos=new Set();
  return rs.filter(r=>r.coins>0).sort((a,b)=>b.coins-a.coins||a.durationMs-b.durationMs).filter(r=>{if(!r.player)return true;const k=placeNorm(r.player);if(vistos.has(k))return false;vistos.add(k);return true});
}
function coBoard(run){return '';
  if(run.coins===undefined)return '';
  const k=routeKey(run.from,run.to),todos=timedRuns();
  const lista=(titulo,rs,rota)=>{const r=coRank(rs),pos=r.findIndex(x=>x.id===run.id);
    const linha=(x,i)=>`<li${x.id===run.id?' class="hl"':''}><span>${i+1}º</span><span>${esc(x.player||(x.id===run.id?'Você':'SEM NOME'))}${rota?`<small>${esc(x.from)} → ${esc(x.to)}</small>`:''}</span><b>${x.coins}</b></li>`;
    return `<div class="co-board"><h4>${titulo}</h4>${r.length?`<ol>${r.slice(0,10).map(linha).join('')}${pos>=10?linha(r[pos],pos):''}</ol>`:'<p class="muted">Ninguém pontuou ainda.</p>'}</div>`};
  return `<div class="co-res" id="coBox"><p class="co-total">Moedas nesta corrida: <b>${run.coins}</b> · Carteira: <b>${shop().saldo.toLocaleString('pt-BR')}</b></p>${lista('Neste trajeto',todos.filter(r=>routeKey(r.from,r.to)===k),false)}${lista('Geral',todos,true)}</div>`;
}
// áudios da cura: entra com o começo; se continuar na linha passa ao meio, em loop; saindo durante o loop toca o fim
const CU={buf:{},src:null,state:'off',load:null};
function curePreload(){
  if(CU.load||!taAudio)return;
  CU.load=Promise.all(['inicio','meio','fim'].map(async n=>{CU.buf[n]=await taAudio.decodeAudioData(await (await fetch(`audio/cura-${n}.mp3`)).arrayBuffer())})).catch(()=>{CU.load=null});
}
function cureCut(){const s=CU.src;CU.src=null;if(s){s.onended=null;try{s.stop()}catch(e){}}}
function curePlay(n,loop){
  cureCut();const b=CU.buf[n];if(!b)return null;
  const s=taAudio.createBufferSource(),gn=taAudio.createGain();s.buffer=b;gn.gain.value=.55;s.connect(gn).connect(taAudio.destination);
  if(loop){const d=b.getChannelData(0),n2=d.length;let i=0,j=n2-1;while(i<n2&&Math.abs(d[i])<.01)i++;while(j>i&&Math.abs(d[j])<.01)j--;s.loop=true;s.loopStart=i/b.sampleRate;s.loopEnd=j/b.sampleRate;s.start(0,s.loopStart)} // sem o silêncio das pontas, o loop não engasga
  else s.start();
  return CU.src=s;
}
function cureSet(on,mute){
  if(mute||!ta.sound||!taAudio){cureCut();CU.state='off';return}
  if(on&&CU.state==='off'){
    const s=curePlay('inicio');if(!s)return;CU.state='start';sfxStop(); // curando: o aviso de barra acabando se cala
    s.onended=()=>{if(CU.src===s&&CU.state==='start'){CU.state='mid';curePlay('meio',true)}};
  }else if(!on&&CU.state!=='off'){const mid=CU.state==='mid';CU.state='off';if(mid)curePlay('fim');else cureCut()}
}
function tfTick(){
  const now=performance.now(),dt=Math.min(.5,(now-TF.last)/1000);TF.last=now;
  if(!ta.map||document.hidden){cureSet(false,true);return}
  const at=ta.mapCenter;
  egTick(dt,at);
  coTick(dt);
  keyTick();
  if(!ta.trafficOn||!at||ta.map.getZoom()<14){tfClear();return}
  TF.cars=TF.cars.filter(c=>{
    const p=tfAdvance(c,tfPasso(c)*dt);if(!p){c.mk.remove();return false}
    const [lat,lon,s]=p;
    if(tfDist(at[0],at[1],lat,lon)>TF_GONE){c.mk.remove();return false}
    tfPass(c,at,lat,lon);
    const dir=Math.atan2((s.ob-s.lo)*Math.cos(lat*Math.PI/180),s.lb-s.la);
    c.ll=[lat,lon];c.rumo=dir;c.mk.setLatLng(tfFaixa(c,lat,lon,dir));
    c.el.firstChild.style.transform=`rotate(${Math.round(dir*180/Math.PI)}deg)`;
    if(c.was!==undefined){const turn=Math.atan2(Math.sin(dir-c.was),Math.cos(dir-c.was));c.was=undefined;if(Math.abs(turn)>.6){const k=turn>0?'turn-r':'turn-l';c.el.classList.add(k,'brake');setTimeout(()=>c.el.classList.remove(k),1600);setTimeout(()=>c.el.classList.remove('brake'),600)}}
    return true;
  });
  const want=ta.state==='running'&&ta.speed>=15&&Number.isFinite(ta.head)&&now-TF.ahead>9000; // a cada 9 s um carro novo perto: ora à frente, ora atrás
  if(TF.cars.length<TF_N||want){const ways=tfWays(at[0],at[1]);if(ways.length){
    let c=null;if(want){TF.ahead=now;TF.back=!TF.back;c=tfNearCar(ways,at,TF.back);if(c&&TF.cars.length>=TF_N+3)TF.cars.shift().mk.remove()}
    if(!c&&TF.cars.length<TF_N)c=tfSpawn(ways,at);if(c)TF.cars.push(c)}}
}
function tfStart(){clearInterval(TF.timer)} // Safe: sem moedas, chaves, linhas de cura nem carrinhos na rua
function tfStop(){clearInterval(TF.timer);TF.timer=0;tfClear();egClear();coClear();$('#taGauge').classList.remove('charge')}
async function taMapOn(){
  if(ta.map)return;
  try{await loadLeaflet()}catch(e){notify('Não foi possível carregar o mapa. Verifique a conexão e tente de novo.');ta.useMap=false;taMapApplyUi();return}
  if(!ta.useMap||ta.map)return;
  const L=window.L,c=ta.mapCenter;
  const m=L.map($('#taMap'),{zoomControl:false,attributionControl:false,zoomSnap:.5,preferCanvas:true,worldCopyJump:false}).setView(c||[-14.2,-51.9],c?16:4);
  TA_MAP.tileErr=0;
  TA_MAP.base=window.GFMap.add(L,m,{night:nightNow(),onError:()=>{TA_MAP.tileErr++;updateTaView()},onLoad:()=>{if(TA_MAP.tileErr){TA_MAP.tileErr=0;updateTaView()}}});
  m.on('moveend',()=>{clearTimeout(TA_MAP.freshT);TA_MAP.freshT=setTimeout(checkMapFreshness,1500)});
  ta.map=m;ta.follow=true;
  ta.mapOutline=L.polyline([],{color:'#02111f',weight:11,opacity:.6,lineCap:'round',lineJoin:'round'}).addTo(m);
  ta.mapLine=L.polyline([],{color:window.GFJogo?.corRastro?.()||'#38d6ff',weight:6,opacity:.98,lineCap:'round',lineJoin:'round'}).addTo(m);
  drawMyCar();
  m.on('dragstart',()=>{setOverview(false);ta.follow=false;$('#taRecenter').hidden=false});
  if(ta.state!=='idle'&&ta.gps&&ta.gps.raw&&ta.gps.raw.length){ta.gps.raw.forEach((p,i)=>{const ll=pontoNaRua(ta.gps.raw,i);ta.mapLine.addLatLng(ll);ta.mapOutline.addLatLng(ll)});ta.gps.raw.forEach((p,i)=>{if(i&&p[4])liveOver(ta.gps.raw[i-1],p)})}
  taMapLayout();updateTaView();drawPista();tfStart();navDraw();view3dApply();
}
function taMapOff(){
  view3dOff();tfStop();clearGhostMarkers();
  if(ta.map){try{ta.map.remove()}catch(e){}}
  RAD.mk=[];RAD.drawn=null;NAV.line=NAV.end=null;ta.map=null;TA_MAP.base=null;ta.mapLine=ta.mapOutline=ta.mapMe=ta.meEl=null;TA_MAP.startMk=null;TA_MAP.tileErr=0;ta.follow=true;TA_MAP.fresh=null;TA_MAP.freshKey=null;TA_MAP.freshNotified=false;updateMapFresh();
  const r=$('#taRecenter');if(r)r.hidden=true;
}
function taMapFix(fix){
  ta.mapCenter=[fix.lat,fix.lon];navFix(fix);
  const m=ta.map;if(!m)return;
  radarDraw(fix);
  const rua=ta.state==='running'&&naRua(fix.lat,fix.lon,Number.isFinite(fix.head)?fix.head:RAD.head,ta.memoRua||(ta.memoRua={}))||[fix.lat,fix.lon];
  ta.mapMe.setLatLng(rua);ta.meEl.hidden=false;
  if(ta.follow){const first=!ta.mapFixed;ta.mapFixed=true;if(first)m.setView(rua,16,{animate:false});else m.panTo(rua,{animate:true,duration:.5,easeLinearity:.5})}
}
const liveOver=(a,b)=>window.L.polyline([[a[0],a[1]],[b[0],b[1]]],{color:OVER_RED,weight:8,opacity:1,interactive:false}).addTo(ta.map);
function taMapTrackPoint(p){
  if(!ta.map)return;
  const raw=ta.gps.raw,pv=raw[raw.length-2],ll=pontoNaRua(raw,raw.length-1);ta.mapLine.addLatLng(ll);ta.mapOutline.addLatLng(ll);if(p[4]&&pv)liveOver(pontoNaRua(raw,raw.length-2),ll);
  if(!TA_MAP.startMk){TA_MAP.startMk=window.L.circleMarker(ll,{radius:7,color:'#fff',weight:3,fillColor:'#12b76a',fillOpacity:1}).addTo(ta.map)}
}
function taMapFit(track){
  if(!ta.map||!track||track.length<2)return;
  ta.follow=false;ta.map.fitBounds(window.L.latLngBounds(track.map(p=>[p[0],p[1]])),{padding:[56,56],maxZoom:17,animate:false});
}
// --- 4.3.0: visão geral — o seu carro e todos os fantasmas na tela ao mesmo tempo ---
const OVER_KEY='garagemTaOverview';
function overviewPoints(){
  const p=ta.ghosts.filter(g=>g.mk).map(g=>g.mk.getLatLng());if(ta.mapMe&&ta.meEl&&!ta.meEl.hidden)p.push(ta.mapMe.getLatLng());return p;
}
function overviewPad(){ // área do mapa que o painel não cobre (medidas sem o giro feito por CSS)
  const st=$('#taStage'),W=st.clientWidth,H=st.clientHeight;
  const box=q=>{let e=$(q);if(!e||!e.offsetWidth||!e.offsetHeight)return null;const w=e.offsetWidth,h=e.offsetHeight;let x=0,y=0;while(e&&e!==st){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}return {x,y,r:x+w,b:y+h}};
  const all=(...q)=>q.map(box).filter(Boolean);
  let top=Math.max(0,...all('#taPlate','.ta-hud').map(b=>b.b)),bottom=Math.max(0,...all('#taInfo','#taGauge','#taStop').map(b=>H-b.y)),
    left=Math.max(0,...all('#taGhosts').map(b=>b.r)),right=Math.max(0,...all('#taRoad','.ta-zoom').map(b=>W-b.x));
  top+=44;bottom+=34;left+=48;right+=58; // folga do desenho do carro e do nome
  const fit=(a,b,max)=>a+b>max?[a*max/(a+b),b*max/(a+b)]:[a,b];
  [left,right]=fit(left,right,W*.6);[top,bottom]=fit(top,bottom,H*.62);
  return {paddingTopLeft:[left,top],paddingBottomRight:[right,bottom],W,H};
}
function overviewFit(force){
  if(!ta.overview||!ta.map||ta.state!=='running')return;const pts=overviewPoints();if(!pts.length)return;
  const m=ta.map,L=window.L,pad=overviewPad(),b=L.latLngBounds(pts),sz=m.getSize();
  const want=Math.min(17,m.getBoundsZoom(b,false,L.point(pad.paddingTopLeft[0]+pad.paddingBottomRight[0],pad.paddingTopLeft[1]+pad.paddingBottomRight[1])));
  // só reenquadra quando um carro sai da área livre ou quando dá para aproximar: evita o mapa tremendo a cada segundo
  const out=pts.some(q=>{const c=m.latLngToContainerPoint(q);return c.x<pad.paddingTopLeft[0]-12||c.y<pad.paddingTopLeft[1]-12||c.x>sz.x-pad.paddingBottomRight[0]+12||c.y>sz.y-pad.paddingBottomRight[1]+12});
  if(force||out||want>m.getZoom())m.fitBounds(b,{paddingTopLeft:pad.paddingTopLeft,paddingBottomRight:pad.paddingBottomRight,maxZoom:17,animate:false});
}
function overviewUi(){
  const on=!!ta.overview,b=$('#taOverview'),r=$('#timeAttack');
  if(b){b.hidden=!(ta.state==='running'&&ta.useMap&&ta.ghosts.length);b.setAttribute('aria-pressed',on?'true':'false')}
  if(r)r.dataset.gauge=on||ta.gaugeMini?'mini':'full'; // na visão geral o velocímetro fica pequeno, sem mudar a preferência
}
function setOverview(on,keep){
  if(!!ta.overview===on){overviewUi();return}
  ta.overview=on;if(!keep)try{localStorage.setItem(OVER_KEY,on?'1':'0')}catch(e){}
  overviewUi();updateGauge();
  if(on){ta.follow=false;$('#taRecenter').hidden=true;overviewFit(true)}
}
function toggleOverview(){
  if(ta.overview){setOverview(false);ta.follow=true;if(ta.map&&ta.mapCenter)ta.map.setView(ta.mapCenter,16,{animate:false})}
  else setOverview(true);
}

function taMapLayout(){
  const root=$('#timeAttack'),st=$('#taStage');if(!root||!st)return;
  const rot=st.classList.contains('ta-rot-cw')||st.classList.contains('ta-rot-ccw');
  root.classList.toggle('ta-map-rot',rot&&!!ta.map);
  if(ta.map){
    // com o desenho girado por CSS, os gestos da biblioteca erram os eixos: desligam, e quem arrasta é taGestoGirado
    taGestoGirado();
    ['dragging','touchZoom','doubleClickZoom','scrollWheelZoom','boxZoom'].forEach(h=>{if(ta.map[h])ta.map[h][rot?'disable':'enable']()});
    setTimeout(()=>{if(ta.map)ta.map.invalidateSize({animate:false})},60);
  }
}
// arrastar e pinçar com o desenho girado: converte o movimento do dedo na tela para os eixos do mapa (só com o carro parado)
function taGestoGirado(){
  const el=$('#taMap')&&$('#taMap').parentNode;if(!el||el.dataset.gesto)return;el.dataset.gesto='1'; // o mapa 3D é irmão do 2D: ouve no pai
  const dedos=new Map();let andou=false,soma=0;
  const vale=()=>$('#timeAttack').classList.contains('ta-map-rot')&&!(Number.isFinite(ta.speed)&&ta.speed>=8);
  const medida=()=>{const p=[...dedos.values()];return p.length>1?{x:(p[0][0]+p[1][0])/2,y:(p[0][1]+p[1][1])/2,d:Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1])}:{x:p[0][0],y:p[0][1],d:0}};
  el.addEventListener('pointerdown',e=>{if(!vale()||dedos.size>1||!e.target.closest('#taMap,.ta-3d'))return;if(!dedos.size){andou=false;soma=0}dedos.set(e.pointerId,[e.clientX,e.clientY])},true);
  window.addEventListener('pointermove',e=>{
    if(!dedos.has(e.pointerId))return;
    const a=medida();dedos.set(e.pointerId,[e.clientX,e.clientY]);const b=medida();
    if(!vale()||!ta.map)return;
    const sx=b.x-a.x,sy=b.y-a.y,z=a.d>20&&b.d>20?Math.log2(b.d/a.d):0;
    soma+=Math.hypot(sx,sy)+Math.abs(z)*100;if(!andou&&soma<6)return; // um toque parado não solta a câmera
    const cw=$('#taStage').classList.contains('ta-rot-cw'),dx=cw?sy:-sy,dy=cw?-sx:sx;
    if(!andou){andou=true;setOverview(false,true);ta.follow=false;$('#taRecenter').hidden=false}
    if(V3.ctl&&V3.ctl.ready)V3.ctl.arrasta(dx,dy,z);
    else{ta.map.panBy([-dx,-dy],{animate:false});if(z)ta.map.setZoom(ta.map.getZoom()+z,{animate:false})}
  },true);
  for(const t of ['pointerup','pointercancel'])window.addEventListener(t,e=>dedos.delete(e.pointerId),true);
}
function taMapApplyUi(){
  const root=$('#timeAttack'),b=$('#taMapToggle');
  root.dataset.map=ta.useMap?'on':'off';
  if(b){b.setAttribute('aria-checked',ta.useMap?'true':'false');b.classList.toggle('on',!!ta.useMap)}
  if(!ta.useMap)taMapOff();
  taMapLayout();updateTaView();
}
function toggleTaMap(){
  if(ta.state!=='idle')return;
  ta.useMap=!ta.useMap;setPref('garagemTaMap',ta.useMap);
  if(ta.useMap&&!ta.limitOnline){ta.limitOnline=true;setPref('garagemTaLimit',true)}
  taMapApplyUi();taOptionsUi();
  if(ta.useMap){taMapOn();drawPista();idlePosition()}
}

// ===== 3.6.0: velocímetro (desenho original), limite da via e alerta sonoro =====
// Velocidade: GPS do aparelho (coords.speed quando o aparelho informa; senão distância/tempo entre leituras).
// Limite: OpenStreetMap pela internet (só se o usuário ligar), padrão do CTB art. 61 quando a rua não tem limite
// cadastrado (marcado como estimado) ou valor escolhido à mão. A placa da via sempre prevalece.
const VMAX=240, GCX=270, GCY=182, GR=148;
const gAng=v=>225-270*Math.max(0,Math.min(VMAX,v))/VMAX;
const gPt=(r,deg,cx=GCX,cy=GCY)=>{const a=deg*Math.PI/180;return [cx+r*Math.cos(a),cy-r*Math.sin(a)]};
function gArc(r,d0,d1,cx=GCX,cy=GCY){ // de d0 a d1 (graus, sentido horário na tela)
  const [x0,y0]=gPt(r,d0,cx,cy),[x1,y1]=gPt(r,d1,cx,cy);const sweep=d0-d1;
  if(sweep<=0.01)return '';
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${sweep>180?1:0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}
const AVG_R=180,AVG_A0=208,AVG_SPAN=86;          // arco lateral (velocidade média)
const GPS_CX=74,GPS_CY=322,GPS_R=40;             // medidor pequeno (sinal do GPS)
const gpsAng=q=>200-220*q;                       // q: 0 (fraco) a 1 (forte)
const SPD_C=120; // 3.11.0: mostrador em 240×240, anel neon
// 4.17.0: cada carro com o seu velocímetro. A moldura é uma imagem parada (vel/N.webp); números, limite, MAX e tolerância continuam
// desenhados pelo app. [nome, cor do destaque, fundo do mostrador, dígitos de cristal líquido]
const VEL=[['Clássico Moderno','#22d9f5','#07142c'],['Esportivo Carbono','#ff3434','#1b1b1f'],['Neon Futurista','#1fe3e6','#04181e'],['Retrô Clássico','#ffd76a','#1c1508'],['Digital Pro','#35b8ff','#062455',1],
  ['Racing Extreme','#ff2a2a','#1a0505'],['Minimalista','#22b8ff','#06122a'],['3D Realista','#35b4ff','#0a2350'],['Holográfico','#d66bff','#1c0b58'],['Gamer','#66ff1f','#121a0f'],
  ['HUD Cyber','#22dcf5','#03122a'],['Cavalo de Fogo','#ff9a1f','#1e0a03'],['Lobo do Gelo','#4fdcff','#051a30'],['Rei da Estrada','#ffe03a','#1c1404'],['Galáxia Speed','#d070ff','#150530'],
  ['Turbo Power','#ff3a30','#1c0406'],['Dragão Azul','#1fe6f5','#03202a'],['Blindado Elite','#3fc4ff','#04142e'],['Sunset Racing','#ff4fe0','#200a3a'],['Energia Suprema','#7dff2a','#061a06']];
const SEG7=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgedc','abc','abcdefg','abcdfg'],SEG7P={a:'M4 1h16l-4 4H8z',b:'M21 2l0 15-2 2-3-3V7z',c:'M21 21v15l-5-5v-8l3-3z',d:'M4 37h16l-4-4H8z',e:'M3 21l2-2 3 3v9l-5 5z',f:'M3 2l5 5v9l-3 3-2-2z',g:'M6 19l3-2h7l3 2-3 2H9z'};
function digital(txt){ // desenha a velocidade em dígitos de sete segmentos
  const w=26,n=txt.length,x0=-n*w/2+1;
  return [...txt].map((ch,i)=>{const d=ch==='-'?'g':SEG7[+ch]||'';return [...d].map(k=>`<path transform="translate(${x0+i*w} -19) skewX(-6)" d="${SEG7P[k]}"/>`).join('')}).join('');
}
function vestirVel(){ // troca a moldura só quando o carro muda
  const g=$('#taGauge'),c=myCar().m,m=c>=SEC?[10,13,16,14,12][c-SEC]:c,v=VEL[m]||VEL[0];if(!g||g.dataset.vel===String(m))return;
  g.dataset.vel=m;const im=g.querySelector('.g-art');im.src=`vel/${m}.webp`;
  for(const e of [g,$('#taCompass')])if(e){e.style.setProperty('--vc',v[1]);e.style.setProperty('--vf',v[2])}
  g.classList.toggle('lcd',!!v[3]);g.classList.toggle('exo',m>=EXO);
}
function buildGauge(){
  const el=$('#taGauge');if(!el||el.dataset.built)return;
  const C=SPD_C,P=(r,v)=>gPt(r,gAng(v),C,C).map(n=>n.toFixed(1));
  let ticks='',labels='';
  for(let v=0;v<=VMAX;v+=5){
    const major=v%20===0,mid=v%10===0,[x0,y0]=P(major?82:mid?87:90,v),[x1,y1]=P(96,v);
    ticks+=`<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="${major?'tk-major':mid?'tk-mid':'tk-minor'}"/>`;
    if(major){const [lx,ly]=P(71,v);labels+=`<text x="${lx}" y="${(Number(ly)+4.5).toFixed(1)}" class="g-num" text-anchor="middle">${v}</text>`}
  }
  el.innerHTML=`<img class="g-art" alt="" decoding="async"><svg viewBox="0 0 240 240" class="gauge-svg" role="img" aria-labelledby="gTitle"><title id="gTitle">Velocímetro</title>
  <circle cx="${C}" cy="${C}" r="118" class="g-bezel"/><circle cx="${C}" cy="${C}" r="112" class="g-glass"/><circle cx="${C}" cy="${C}" r="101" class="g-face"/>
  <path d="${gArc(108,225,-45,C,C)}" class="ring-track"/><path id="gRingRed" class="ring-red" d="${gArc(108,225,-45,C,C)}"/><path id="gRingTol" class="ring-tol" d=""/><line id="gLimMark" class="lim-mark" x1="0" y1="0" x2="0" y2="0"/><path id="gSpeedArc" class="ring-speed" d=""/>
  <path d="M 36 196 Q 120 250 204 196" class="g-chin"/>
  ${ticks}${labels}
  <polygon id="gMaxMark" class="max-mark" points="0,0 0,0 0,0"/>
  <text x="${C}" y="${C-36}" class="g-small" text-anchor="middle" id="gMax">MAX --</text>
  <text x="${C}" y="${C+7}" class="g-speed" text-anchor="middle" id="gSpeed">--</text>
  <text x="${C}" y="${C+28}" class="g-unit" text-anchor="middle">KM/H</text>
  <g id="gLcd" class="g-lcd" transform="translate(${C} ${C-7})"></g>
  <g id="gLimit" class="limit-sign" role="button" tabindex="0" aria-label="Limite da via: toque para definir">
    <circle cx="${C}" cy="${C+52}" r="17" class="sign-face"/><circle cx="${C}" cy="${C+52}" r="14.5" class="sign-ring"/>
    <text x="${C}" y="${C+57}" class="sign-num" text-anchor="middle" id="gLimitTxt">--</text>
    <text x="${C+7}" y="${C+82}" class="g-tiny" text-anchor="middle" id="gLimitSrc">DEFINIR</text></g>
  </svg><svg viewBox="0 0 240 240" class="g-ponteiro" id="gNeedle" aria-hidden="true" style="transform:rotate(${-225}deg)"><polygon points="${C+42},${C-3.6} ${C+95},${C-0.8} ${C+95},${C+0.8} ${C+42},${C+3.6}"/></svg>`; // ponteiro em camada própria: girar não redesenha o mostrador
  el.append($('#taCompass'));el.dataset.built='1';
  const lim=$('#gLimit');
  lim.addEventListener('click',openLimitPicker);lim.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openLimitPicker()}});
  buildSkin();updateGauge(true);
}
// --- 3.11.0: placas, bússola e barra de dados do cronômetro ---
function plate(w,h,pts,cls,extra=''){ // fundo em SVG de uma placa inclinada
  const d='M'+pts.map(p=>p.join(' ')).join('L')+'Z',cx=w/2,cy=h/2,inner='M'+pts.map(([x,y])=>`${(x+(cx-x)*4/w*2).toFixed(1)} ${(y+(cy-y)*4/h*2).toFixed(1)}`).join('L')+'Z';
  return `<svg class="sk ${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="sk-a" d="${d}"/><path class="sk-b" d="${inner}"/>${extra}</svg>`;
}
const checkers=(x,y,sz,cols,rows,skew,color)=>{let o='';for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)if((r+c)%2===0)o+=`<path d="M${x+c*sz+(rows-r)*skew} ${y+r*sz}h${sz}l${-skew} ${sz}h${-sz}z" fill="${color}" opacity="${(0.35+0.65*(color==='#fff'?c/cols:1-c/cols*0.5)).toFixed(2)}"/>`;return o};
function buildSkin(){
  const put=(sel,html)=>{const e=$(sel);if(e&&!e.querySelector(':scope>.sk'))e.insertAdjacentHTML('afterbegin',html)};
  const title=[[22,1],[271,1],[244,37],[1,37]],time=[[22,1],[229,1],[204,49],[12,49],[1,36]],go=[[37,1],[181,1],[187,12],[165,49],[1,49]];
  // barra única do título até os botões: desenhos próprios para horizontal, vertical e tela inicial com música
  const barra=w=>[[22,1],[w-20,1],[w-1,18],[w-17,37],[1,37]];
  put('#taPlate',plate(664,38,barra(664),'wide')+plate(290,38,barra(290),'narrow'));put('.ta-head',plate(272,38,title,'short')+plate(440,38,barra(440),'long'));
  put('.ta-hud',plate(230,50,time,'gold',checkers(158,7,9,6,4,3,'#fff')));
  put('#taStop',plate(188,50,go,'red',checkers(14,8,9,5,4,4,'#ff3b30')));put('#taStart',plate(188,50,go,'green'));put('#taDone',plate(188,50,go,''));
  put('#taInfo',plate(462,46,[[35,1],[415,1],[461,45],[1,45]],'','<path class="sk-b" d="M166 1L150 45M304 1L288 45"/>'));
  const c=$('#taCompass');
  if(c&&!c.firstChild){
    let t='';for(let i=0;i<=8;i++){const a=200-220*i/8,[x0,y0]=gPt(30,a,40,40),[x1,y1]=gPt(34,a,40,40);t+=`<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" class="tk-minor"/>`}
    c.innerHTML=`<svg viewBox="0 0 80 80" role="img" aria-label="Bússola e sinal do GPS"><circle cx="40" cy="40" r="39" class="g-bezel"/><circle cx="40" cy="40" r="36" class="g-face"/><path d="${gArc(32,200,130,40,40)}" class="gps-red"/><path d="${gArc(32,130,-20,40,40)}" class="gps-track"/>${t}
    <text x="40" y="15" class="g-tiny cp-n" text-anchor="middle">N</text><g id="gHeading" class="needle" style="transform-origin:40px 34px"><path d="M40 19l7 22-7-5z" fill="#ff2d2d"/><path d="M40 19l-7 22 7-5z" fill="#fff"/></g>
    <text x="40" y="55" class="g-small" text-anchor="middle">GPS</text><g class="cp-bars">${[0,1,2,3].map(i=>`<rect x="${29+i*6}" y="${68-3*i}" width="4" height="${5+3*i}"/>`).join('')}</g><text x="40" y="71" class="g-tiny" text-anchor="middle" id="gGpsTxt"></text></svg>`;
  }
}
function taTitleUi(){
  const el=$('#taPlateTxt');if(!el)return;const pi=ta.pistaId&&pistaById(ta.pistaId),r=ta.ghosts&&ta.ghosts[0]&&ta.ghosts[0].run;
  const t=MU.cur?(MU.title||'Música'):ta.champ&&pi?`${cupTitle(ta.champ)} · ${pi.name}`:pi?pi.name:r?`${r.from} → ${r.to}`:'Cronômetro de trajeto';
  if(el.textContent!==t)el.textContent=t;
}
const shortTime=ms=>fmtDur(ms).replace(/^0:0?/,'');
function remainingOn(tr,at){ // metros que faltam no traçado a partir de onde você está; null fora dele
  if(!tr||tr.length<2||!at)return null;const n=distToTrack(tr,at);if(n.d>120)return null;
  let m=haversine(at,ptOf(tr[n.i]));for(let i=n.i+1;i<tr.length;i++)m+=haversine(ptOf(tr[i-1]),ptOf(tr[i]));return m;
}
function taInfoUi(){
  if(ta.state!=='running'||!$('#tiKm'))return;
  const g=ta.gps,pi=ta.pistaId&&pistaById(ta.pistaId),first=ta.ghosts&&ta.ghosts[0];
  $('#tiKm').textContent=fmtKm(g&&g.meters?g.meters/1000:0);
  const left=remainingOn(pi?runTrack(pi):first&&first.track,ta.lastFix);$('#tiLeft').textContent=left===null?'---':fmtDist(left);
  const key=pi?routeKey(pi.from,pi.to):first?ta.ghostRoute:null,best=key&&topRuns(key)[0];$('#tiRef').textContent=best?shortTime(best.durationMs):'--:--';
}
let taFsPending=null;
function taFullscreen(){ // tela cheia: esconde a barra do Android (relógio, bateria, sinal)
  const d=document.documentElement;
  if(!matchMedia('(pointer: coarse)').matches||document.fullscreenElement||!d.requestFullscreen)return Promise.resolve();
  return taFsPending||(taFsPending=Promise.resolve(d.requestFullscreen({navigationUI:'hide'})).catch(()=>{}).finally(()=>{taFsPending=null}));
}
async function abortTa(){
  if(!await askConfirm(`Cancelar o trajeto em andamento (${fmtDur(Date.now()-ta.startAt)})? O tempo não será salvo.`)||ta.state!=='running')return;
  clearInterval(ta.timer);ta.timer=null;gpsStop();wakeOff();musicPause();ta.pending=null;setTaState('idle');hideTa();notify('Trajeto cancelado.');
}
// 3.7.0: com o mapa ligado o velocímetro completo fica sobre o mapa; pode ser minimizado (preferência lembrada)
function setGaugeMini(on){ta.gaugeMini=!!on;try{localStorage.setItem('garagemTaGaugeMini',on?'1':'0')}catch(e){}const r=$('#timeAttack');if(r)r.dataset.gauge=on?'mini':'full';updateGauge()}
function boostTela(on,cor){ // riscos de velocidade nas bordas enquanto o seu carro está no boost
  let t=$('#taBoost');if(!t){if(!on||!ta.map)return;t=document.createElement('div');t.id='taBoost';t.setAttribute('aria-hidden','true');t.innerHTML='<i></i>';ta.map.getContainer().parentElement.appendChild(t)}
  t.hidden=!on;if(on)t.style.setProperty('--bc',cor);
}
function updateGauge(force){
  if(!$('#taGauge')||!$('#gSpeed'))return;
  vestirVel();
  const sp=ta.speed,lim=currentLimit(),over=lim&&Number.isFinite(sp)&&sp>overAt(lim.value);
  const v=Number.isFinite(sp)?sp:0;
  $('#gNeedle').style.transform=`rotate(${-gAng(v)}deg)`;
  const spTxt=Number.isFinite(sp)?String(Math.round(sp)):'--';$('#gSpeed').textContent=spTxt;$('#gSpeed').style.fontSize=spTxt.length>=3?'32px':'40px';
  if($('#taGauge').classList.contains('lcd')){const L=$('#gLcd');if(L.dataset.v!==spTxt){L.dataset.v=spTxt;L.innerHTML=digital(spTxt)}}
  $('#gSpeedArc').setAttribute('d',v>0.5?gArc(99,225,gAng(v),SPD_C,SPD_C):'');
  // anel = barra de tolerância: verde sobre fundo vermelho, encolhe da direita para a esquerda. O trecho 225°–195° fica atrás da bússola e por isso não conta
  const left=1-(ta.tol||0);$('#gRingTol').setAttribute('d',left>0?gArc(108,225,195-240*left,SPD_C,SPD_C):'');
  const st=tolStage(ta.tol||0),cl=$('#taGauge').classList;cl.toggle('mid',st===1);cl.toggle('crit',st===2);cl.toggle('spent',st===3);
  if(lim){const a=gAng(lim.value),[m0,n0]=gPt(103,a,SPD_C,SPD_C),[m1,n1]=gPt(114,a,SPD_C,SPD_C),k=$('#gLimMark');k.setAttribute('x1',m0.toFixed(1));k.setAttribute('y1',n0.toFixed(1));k.setAttribute('x2',m1.toFixed(1));k.setAttribute('y2',n1.toFixed(1))}
  $('#gLimMark').style.display=lim?'':'none';
  boostTela(ta.meEl&&window.GFCars.boost(ta.meEl,ta.state==='running'&&ta.speedAt&&Date.now()-ta.speedAt<6000?ta.speed:NaN,window.GFCars.boostCor(myCar().m)),window.GFCars.boostCor(myCar().m));
  if(ta.meEl){ta.meEl.querySelector('.gh-car').style.transform=`rotate(${Math.round(ta.head||0)}deg)`;
    carFx(ta.meFx||(ta.meFx={}),ta.meEl,Number.isFinite(ta.speed)?ta.speed:0,Date.now()/1000,ta.state==='running');ta.meEl.classList.toggle('secreto',myCar().m>=SEC)}
  const mx=ta.maxSpeed||0;
  if(mx>0){const a=gAng(mx),[x0,y0]=gPt(103,a,SPD_C,SPD_C),[xl,yl]=gPt(115,a+3,SPD_C,SPD_C),[xr,yr]=gPt(115,a-3,SPD_C,SPD_C);$('#gMaxMark').setAttribute('points',`${x0.toFixed(1)},${y0.toFixed(1)} ${xl.toFixed(1)},${yl.toFixed(1)} ${xr.toFixed(1)},${yr.toFixed(1)}`)}else $('#gMaxMark').setAttribute('points','0,0 0,0 0,0');
  $('#gMax').textContent=mx>0?`MAX ${Math.round(mx)}`:'MAX --';
  const g=ta.gps,acc=g&&g.acc,bars=Number.isFinite(acc)?(acc<=8?4:acc<=15?3:acc<=30?2:1):0;
  $$('#taCompass .cp-bars rect').forEach((r,i)=>r.classList.toggle('on',i<bars));
  if($('#gGpsTxt'))$('#gGpsTxt').textContent=g&&g.status==='denied'?'NEGADO':g&&g.preso?'PARADO':'';
  if($('#gHeading'))$('#gHeading').style.transform=`rotate(${Math.round(ta.head||0)}deg)`;
  $('#gLimitTxt').textContent=lim?String(lim.value):'--';
  $('#gLimitSrc').textContent=lim?({osm:'OSM',ctb:'ESTIMADO',manual:'MANUAL',radar:'RADAR'}[lim.src]||''):limitStatusText();
  $('#gLimit').classList.toggle('is-empty',!lim);
  $('#gLimit').setAttribute('aria-label',lim?`Limite da via ${lim.value} km/h (${({osm:'OpenStreetMap',ctb:'estimado pelo CTB',manual:'definido por você',radar:'do radar à frente'})[lim.src]}). Toque para mudar.`:'Limite da via não definido. Toque para definir.');
  $('#taGauge').classList.toggle('over',!!over);
  updateRoadSign();
  const mini=$('#taMini');
  if(mini){mini.querySelector('.v').textContent=Number.isFinite(sp)?String(Math.round(sp)):'--';const ml=mini.querySelector('.lim');ml.textContent=lim?String(lim.value):'--';ml.classList.toggle('is-empty',!lim);mini.classList.toggle('over',!!over);mini.style.setProperty('--tol',left)}
}

// --- rumo do carro. 4.31.0: devagar (manobra, estacionamento) o rumo do GPS é ruído: só muda depois de andar de verdade ---
function rumoOnFix(fix,c,kmh){
  if(kmh>=10&&Number.isFinite(c.heading)){ta.head=c.heading;ta.headDe=fix;return}
  const a=ta.headDe;if(!a||fix.ts-a.ts>20000){ta.headDe=fix;return}
  const d=haversine(a,fix);if(d>150){ta.headDe=fix;return} // salto (sinal perdido): não vale como direção
  if(kmh<3||d<Math.max(10,fix.acc||0))return;
  const k=Math.PI/180,dl=(fix.lon-a.lon)*k,y=Math.sin(dl)*Math.cos(fix.lat*k),x=Math.cos(a.lat*k)*Math.sin(fix.lat*k)-Math.sin(a.lat*k)*Math.cos(fix.lat*k)*Math.cos(dl);
  ta.head=(Math.atan2(y,x)/k+360)%360;ta.headDe=fix;
}

// --- velocidade a partir do GPS ---
function speedOnFix(fix,c){
  const prev=ta.lastFixForSpeed;ta.lastFixForSpeed=fix;
  let kmh=null;
  if(Number.isFinite(c.speed)&&c.speed>=0)kmh=c.speed*3.6;
  else if(prev){const dt=(fix.ts-prev.ts)/1000;if(dt>=0.8&&dt<=15){const d=haversine(prev,fix);kmh=d/dt*3.6}}
  if(kmh===null||!Number.isFinite(kmh)||kmh>260)return;
  if(kmh<3)kmh=0;
  // com a velocidade medida pelo próprio GPS (Doppler) não há suavização: ela atrasaria o aviso
  const own=Number.isFinite(c.speed)&&c.speed>=0;ta.speed=!own&&Number.isFinite(ta.speed)?ta.speed*0.4+kmh*0.6:kmh;
  rumoOnFix(fix,c,kmh);
  if(ta.state==='running'){ // arrancada ou freada brusca pela velocidade do GPS (vale também sem acelerômetro)
    const q=ta.antV,dt=q?(fix.ts-q.ts)/1000:0;
    if(dt>=.8&&dt<=3&&Math.abs(ta.speed-q.v)/3.6/dt>BRUSCO_GPS&&fix.ts-(ta.ultBrusco||0)>2000){ta.bruscos=(ta.bruscos||0)+1;ta.ultBrusco=fix.ts}
    ta.antV={v:ta.speed,ts:fix.ts};
  }
  const lm=currentLimit();if(lm&&ta.speedAt&&ta.speed>overAt(lm.value)){const dtO=Math.min(5,(Date.now()-ta.speedAt)/1000);ta.overSec+=dtO;spendTol((Math.round(ta.speed)-lm.value)*dtO/TOL_BUDGET*(lm.src==='ctb'?TOL_EST:1));ta.overMax=Math.max(ta.overMax,ta.speed-lm.value);if(ta.speed>(ta.overPeak||0)){ta.overPeak=ta.speed;ta.overLim=lm.value}}
  ta.speedAt=Date.now();
  if(c.accuracy<=25&&ta.speed>(ta.maxSpeed||0))ta.maxSpeed=ta.speed;
  checkSpeedAlert();
}
function speedTick(){ // sem leitura nova há mais de 6 s: velocidade desconhecida
  if(ta.state!=='running')return;
  if(ta.speedAt&&Date.now()-ta.speedAt>6000)ta.speed=NaN;
  // tempo em que havia limite conhecido e GPS recente: só assim dá para afirmar "dentro do limite"
  const nowT=Date.now();if(ta.limTick&&currentLimit()&&ta.speedAt&&nowT-ta.speedAt<15000)ta.limMs+=Math.min(2000,nowT-ta.limTick);ta.limTick=nowT;
  // sem limite não há com o que comparar: avisa em vez de ficar mudo
  if(!ta.noLimWarned&&ta.sound&&Date.now()-ta.startAt>12000&&!currentLimit()){ta.noLimWarned=true;notify(ta.limitOnline?'Atenção: ainda sem o limite desta via; a voz de velocidade está inativa. Toque na placa para definir.':'Atenção: "Limite da via" está desligado; a voz de velocidade não vai tocar. Toque na placa para definir.')}
  const el=Date.now()-ta.startAt;ta.avgSpeed=ta.gps&&ta.gps.meters>0&&el>0?(ta.gps.meters/1000)/(el/3600000):0;
  updateGauge();movimentoUi(ta.speed);paradaAutomatica();
}

// --- limite da via ---
const LIMIT_VALUES=[30,40,50,60,70,80,90,100,110,120];
const HW_RE='motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';
function currentLimit(){
  const L=ta.limit;
  if(L.manual)return ta.limitOnline&&L.auto&&L.auto.src!=='ctb'&&L.auto.value<L.manual?L.auto:{value:L.manual,src:'manual'}; // Safe: o manual só vale se não afrouxar
  // 4.16.1: perto de um radar no seu sentido, vale o limite regulamentado cadastrado nele (mais confiável que o do mapa ou o estimado)
  const rc=ta.state==='running'&&RAD.on&&RAD.cur,rl=rc&&rc.c.t!=='s'&&rc.c.x!==1&&rc.d<=150&&radarLimit(rc.c);if(rl)return {value:rl,src:'radar'};
  if(ta.limitOnline&&L.auto)return L.auto;
  return null;
}
function parseMaxspeed(v){
  if(!v)return null;const s=String(v).trim().toLowerCase();
  const m=s.match(/^(\d{1,3})(\s*(km\/h|kmh|kph|mph))?$/);if(!m)return null;
  let n=Number(m[1]);if(m[3]==='mph')n=Math.round(n*1.609);
  return n>=5&&n<=150?n:null;
}
// CTB art. 61 §1º (redação da Lei 13.281/2016), quando a via não tem placa cadastrada no mapa. Estimativa pelo tipo de via.
function ctbDefault(tags){
  const h=String(tags.highway||'').replace('_link','');const isLink=/_link$/.test(tags.highway||'');
  const rodovia=tags.rod===true||/^(BR|[A-Z]{2})[- ]?\d{2,3}/.test(String(tags.ref||'').toUpperCase());
  const dupla=tags.oneway==='yes'||tags.dual_carriageway==='yes';
  const terra=/unpaved|dirt|gravel|ground|earth|sand/.test(String(tags.surface||''));
  if(isLink)return 40;
  if(terra)return 60;                                  // estradas (vias rurais não pavimentadas)
  if(rodovia&&/^(motorway|trunk|primary|secondary|tertiary)$/.test(h))return dupla?110:100;
  if(h==='motorway')return 80;                         // via urbana de trânsito rápido
  if(h==='trunk'||h==='primary'||h==='secondary')return 60;   // arterial
  if(h==='tertiary'||h==='unclassified')return 40;    // coletora
  return 30;                                           // local
}
function bearing(a,b){const r=Math.PI/180,y=Math.sin((b.lon-a.lon)*r)*Math.cos(b.lat*r),x=Math.cos(a.lat*r)*Math.sin(b.lat*r)-Math.sin(a.lat*r)*Math.cos(b.lat*r)*Math.cos((b.lon-a.lon)*r);return (Math.atan2(y,x)/r+360)%360}
function limitSource(){
  if(!ta.limitOnline)return 'Limite automático desligado.';
  const f=ta.lastFix;if(!f)return 'Aguardando a posição do GPS.';
  const n=packName(roadKey(f.lat,f.lon)),w=roadsAt(roadKey(f.lat,f.lon));
  const src=PACK.index&&PACK.index.has(n)?'dados gravados no app (© OpenStreetMap, dez/2026)':'servidor do OpenStreetMap (fora da área gravada)';
  return `Fonte: ${src}. ${w?w.length+' vias carregadas aqui.':ROAD.err?'Problema: '+ROAD.err+'.':'Carregando.'}`;
}
function openLimitPicker(){
  const lim=currentLimit();
  const box=$('#taLimitSheet');
  box.innerHTML=`<div class="sheet"><h2>Limite da via</h2><p class="lp-note" id="lpSource">${esc(limitSource())}</p><p class="lp-note">A placa da via sempre prevalece. Passou do limite escolhido, a voz toca e a corrida fica sem pontos. O limite escolhido nunca vale acima do limite do mapa.</p><div class="lp-grid">${LIMIT_VALUES.map(v=>`<button type="button" data-limit="${v}" class="${lim&&lim.src==='manual'&&lim.value===v?'sel':''}"><span>${v}</span></button>`).join('')}</div><div class="lp-actions"><button type="button" class="btn" data-limit="sound" id="lpSound">Vozes: ${ta.sound?'ligado':'desligado'}</button>${ta.useMap?`<button type="button" class="btn" data-limit="gauge" id="lpGauge">${ta.gaugeMini?'Velocímetro completo':'Minimizar velocímetro'}</button>`:''}<button type="button" class="btn" data-limit="download">Gravar limites da região (≈6 MB)</button>${ta.limitOnline?'<button type="button" class="btn" data-limit="auto">Automático (OpenStreetMap)</button>':''}<button type="button" class="btn" data-limit="none">Sem limite</button></div></div>`;
  box.classList.add('open');
  setTimeout(()=>{const b=box.querySelector('button');b&&b.focus()},30);
}
function onLimitPick(e){
  const box=$('#taLimitSheet');
  if(e.target===box){box.classList.remove('open');return}
  const b=e.target.closest('[data-limit]');if(!b)return;
  const v=b.dataset.limit;
  if(v==='sound'){toggleTaSound();openLimitPicker();return}
  if(v==='gauge'){box.classList.remove('open');setGaugeMini(!ta.gaugeMini);return}
  if(v==='download'){box.classList.remove('open');downloadPacks();notify('Gravando os limites da região no aparelho.');return}
  if(v==='auto'||v==='none')ta.limit.manual=null; else ta.limit.manual=Number(v);
  if(v==='none'){ta.limit.auto=null;ta.limitOnline=false;taOptionsUi()}
  ta.limit.alerted=false;box.classList.remove('open');updateGauge();
}

function checkSpeedAlert(){
  const lim=currentLimit(),sp=ta.speed,L=ta.limit;
  if(!lim||!Number.isFinite(sp)){L.alerted=false;return}
  if(sp>overAt(lim.value)){if(!L.alerted){L.alerted=true;L.alertAt=Date.now();speedVoice()}} // uma fala a cada vez que passa do limite
  else if(sp<=overAt(lim.value)-3)L.alerted=false;
}
function toggleTaSound(){ta.sound=!ta.sound;try{localStorage.setItem('garagemTaSound',ta.sound?'1':'0')}catch(e){}if(ta.sound){speedVoice(true);if(ta.state==='idle')themePlay('menu');else if(ta.state==='running'&&chefeAtivo())themePlay('chefe')}else{voiceStop();themeStop()}updateGauge()}

// --- opções antes de iniciar (mapa e limite online) ---
function taOptionsUi(){
  const b=$('#taLimitToggle');if(b){b.setAttribute('aria-checked',ta.limitOnline?'true':'false');b.classList.toggle('on',!!ta.limitOnline)}
  const gt=$('#taGhostToggle');if(gt){gt.setAttribute('aria-checked',ta.ghostsOn?'true':'false');gt.classList.toggle('on',!!ta.ghostsOn)}
  applyLight();
  const tr=$('#taTrafficToggle');if(tr){tr.setAttribute('aria-checked',ta.trafficOn?'true':'false');tr.classList.toggle('on',!!ta.trafficOn)}
  const cb=$('#taCarBtn');if(cb){cb.hidden=!!ta.champ;const c=myCar();cb.querySelector('.car-mini').innerHTML=carSvg(c,14,25);cb.querySelector('.car-mini').style.setProperty('--gc',carColor(c));cb.querySelector('.car-name').textContent='Carro: '+CARS[c.m][0]}
  const cp=$('#taCupBtn');if(cp){cp.hidden=!!ta.champ;const st=champ().cur?'Em andamento':cupOpen('bronze')?'Liberado':'Bloqueado';cp.querySelector('small').textContent=st;cp.classList.toggle('locked',st==='Bloqueado')}
  for(const q of ['#taLimitToggle','#taGhostToggle'])$(q).disabled=!!ta.champ; // no campeonato os dois ficam ligados
  renderGhostInfo();updateGauge();
}
function toggleTaLimit(){if(ta.state!=='idle')return;ta.limitOnline=!ta.limitOnline;setPref('garagemTaLimit',ta.limitOnline);if(!ta.limitOnline){ta.limit.auto=null;limitInfo('')}else{idlePosition();autoPacks()}taOptionsUi()}
function resetTaRunState(){
  ta.speed=NaN;ta.speedAt=0;ta.maxSpeed=0;ta.avgSpeed=0;ta.lastFixForSpeed=null;ta.headDe=null;ta.beeps=0;
  window.GFJogo?.largada?.();ta.tol=0;ta.multa=null;ta.exc=null;ta.coins=0;ta.log=[];CO.fim=false;CO.seg=0;CO.ant=null;ta.flying=false;ta.rel=new Map();ta.racePos=null;ta.sayPos=null;ta.champRes=null;
  ta.overSec=0;ta.overMax=0;KY.visto=0;KY.next=0;ta.teveRota=false;ta.overPeak=0;ta.overLim=0;ta.limMs=0;ta.limTick=0;ta.ghostEval=0;ta.noLimWarned=false;
  const L0=ta.limit||{};ta.limit={manual:L0.manual||null,auto:ta.limitOnline&&L0.auto||null,status:L0.status||'',wayId:L0.wayId||null,at:L0.at||null,miss:0,cand:null,alerted:false,alertAt:0};
}

// ===== 3.8.0: ruas por região, fantasmas, trilha no mapa e tocador =====
const prefOn=(k,def)=>{try{const v=localStorage.getItem(k);return v===null?def:v==='1'}catch(e){return def}};
const setPref=(k,v)=>{try{localStorage.setItem(k,v?'1':'0')}catch(e){}};

// --- trilha compacta: texto com diferenças (lat, lon, segundo, limite da via, velocidade em excesso). ~7 letras por ponto, para caber no localStorage ---
function encTrack(pts){
  let out='';const prev=[0,0,0,0,0];
  for(const p of pts){
    const cur=[Math.round(p[0]*1e5),Math.round(p[1]*1e5),Math.round(p[2]||0),Math.round(p[3]||0),Math.round(p[4]||0)];
    for(let i=0;i<5;i++){let v=cur[i]-prev[i];v=v<0?~(v<<1):v<<1;while(v>=0x20){out+=String.fromCharCode((0x20|(v&0x1f))+63);v>>=5}out+=String.fromCharCode(v+63)}
    prev.splice(0,5,...cur);
  }
  return out;
}
function decTrack(str){
  const out=[];if(typeof str!=='string'||!str||str.length>60000||!/^[?-~]+$/.test(str))return out;
  const cur=[0,0,0,0,0];let i=0;
  while(i<str.length){
    for(let k=0;k<5;k++){let sh=0,r=0,b;do{if(i>=str.length||sh>30)return out;b=str.charCodeAt(i++)-63;r|=(b&0x1f)<<sh;sh+=5}while(b>=0x20);cur[k]+=(r&1)?~(r>>1):(r>>1)}
    const la=cur[0]/1e5,lo=cur[1]/1e5;
    if(Math.abs(la)<=90&&Math.abs(lo)<=180&&cur[2]>=0)out.push([la,lo,cur[2],cur[3]>0&&cur[3]<=150?cur[3]:0,cur[4]>0&&cur[4]<=260?cur[4]:0]);
  }
  return out;
}
const trackCache=new WeakMap();
function runTrack(r){if(!r||!r.trk)return [];let c=trackCache.get(r);if(!c||c.s!==r.trk){c={s:r.trk,p:decTrack(r.trk)};trackCache.set(r,c)}return c.p}
// simplificação que respeita o TEMPO: mede o desvio em relação a onde o carro estaria naquele segundo (preserva paradas e acelerações)
function tdtr(pts,eps){
  if(pts.length<3)return pts.slice();
  const kx=111320*Math.cos(pts[0][0]*Math.PI/180),ky=110540,P=pts.map(p=>[p[1]*kx,p[0]*ky,p[2]]);
  const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;
  for(let i=1;i<pts.length;i++)if((pts[i][4]>0)!==(pts[i-1][4]>0)||(pts[i][4]>0&&pts[i][3]!==pts[i-1][3]))keep[i-1]=1;
  const st=[];for(let i=1,a=0;i<pts.length;i++)if(keep[i]){st.push([a,i]);a=i}
  while(st.length){
    const [a,b]=st.pop();let max=0,idx=-1;const dt=P[b][2]-P[a][2];
    for(let i=a+1;i<b;i++){const f=dt>0?(P[i][2]-P[a][2])/dt:0;const d=Math.hypot(P[i][0]-(P[a][0]+f*(P[b][0]-P[a][0])),P[i][1]-(P[a][1]+f*(P[b][1]-P[a][1])));if(d>max){max=d;idx=i}}
    if(max>eps&&idx>0){keep[idx]=1;st.push([a,idx],[idx,b])}
  }
  const out=[];let peak=0;pts.forEach((p,i)=>{peak=Math.max(peak,p[4]||0);if(keep[i]){const q=p.slice();q[4]=peak;out.push(q);peak=0}});return out;
}
function simplifyTrack(raw,maxPts=900){let eps=8,out=tdtr(raw,eps);for(let i=0;i<10&&out.length>maxPts;i++){eps*=1.6;out=tdtr(raw,eps)}return out}

// --- ruas da região (OpenStreetMap/Overpass) guardadas no aparelho por 30 dias ---
// Antes: uma consulta por posição a cada ~150 m; se uma falhasse (sinal fraco, servidor cheio), a placa ficava vazia e não havia alerta.
// Agora: baixa as ruas do quadrado de ~1 km onde você está, guarda e procura a rua localmente a cada leitura do GPS.
const OVERPASS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'];
const ROAD_CACHE='garagem-vias-v1',ROAD_Z=15,ROAD_TTL=30*864e5;
const ROAD={err:'',sig:new Map(),sigVer:0,mem:new Map(),pending:new Set(),chain:Promise.resolve(),nextTry:0,fails:0,srv:0};
const ROAD_TAGS=['highway','maxspeed','maxspeed:forward','maxspeed:backward','name','ref','oneway','dual_carriageway','surface'];
const roadKey=(lat,lon)=>tileXY(lat,lon,ROAD_Z).join('/');
function tileBox(key,padM=60){
  const [x,y]=key.split('/').map(Number),n=2**ROAD_Z,la=v=>Math.atan(Math.sinh(Math.PI*(1-2*v/n)))*180/Math.PI;
  const north=la(y),south=la(y+1),west=x/n*360-180,east=(x+1)/n*360-180,py=padM/110540,px=padM/(111320*Math.cos(north*Math.PI/180));
  return [south-py,west-px,north+py,east+px].map(v=>v.toFixed(5));
}
const roadUrl=key=>new URL('./__vias/'+key,location.href).href;
async function readRoadCache(key){try{const c=await caches.open(ROAD_CACHE);const r=await c.match(roadUrl(key));return r?await r.json():null}catch(e){return null}}
async function writeRoadCache(key,obj){try{const c=await caches.open(ROAD_CACHE);await c.put(roadUrl(key),new Response(JSON.stringify(obj),{headers:{'Content-Type':'application/json'}}));const ks=await c.keys();if(ks.length>400)await c.delete(ks[0])}catch(e){}}
function putRoad(key,ways){
  for(const w of ways){let a=90,b=180,c=-90,d=-180;for(let i=0;i<w.g.length;i+=2){a=Math.min(a,w.g[i]);c=Math.max(c,w.g[i]);b=Math.min(b,w.g[i+1]);d=Math.max(d,w.g[i+1])}w.b=[a,b,c,d]}
  ROAD.mem.delete(key);ROAD.mem.set(key,ways);if(ROAD.mem.size>40)ROAD.mem.delete(ROAD.mem.keys().next().value);
}
// 4.18.0: semáforos, PARE, faixas de pedestres e placas de velocidade que o OpenStreetMap registra (só para o desenho do 3D)
function signOf(e){
  const t=e.tags,h=t.highway,v=parseInt(t.maxspeed,10),p={lat:Math.round(e.lat*1e6)/1e6,lon:Math.round(e.lon*1e6)/1e6};
  if(h==='traffic_signals')return {k:'s',...p};if(h==='stop')return {k:'p',...p};
  if(h==='crossing')return t.crossing==='no'||t.crossing==='unmarked'||t['crossing:markings']==='no'?null:{k:'f',...p};
  return v>0?{k:'v',v,...p}:null;
}
function putSigns(key,s){if(!Array.isArray(s))return;ROAD.sig.delete(key);ROAD.sig.set(key,s);if(ROAD.sig.size>12)ROAD.sig.delete(ROAD.sig.keys().next().value);ROAD.sigVer++}
const roadSigns=()=>[...ROAD.sig.values()].flat();
// consulta própria e pequena: uma por quadrado de ~1 km, uma de cada vez, guardada por 30 dias, só com o 3D aberto. Falhou: espera 3 minutos
let sigNext=0,sigBusy=false;
async function wantSigns(lat,lon){
  if(!ta.limitOnline||sigBusy||$('#timeAttack').dataset.view!=='3d')return;
  const h=(Number.isFinite(ta.head)?ta.head:0)*Math.PI/180,frente=Number.isFinite(ta.head)?roadKey(lat+Math.cos(h)*500/110540,lon+Math.sin(h)*500/(111320*Math.cos(lat*Math.PI/180))):'';
  const key=[roadKey(lat,lon),frente].find(k=>k&&!ROAD.sig.has(k));if(!key)return;sigBusy=true;
  try{
    const c=await readRoadCache('s/'+key);if(c&&Array.isArray(c.s)&&Date.now()-c.t<ROAD_TTL){putSigns(key,c.s);return}
    if(navigator.onLine===false||Date.now()<sigNext){if(c&&Array.isArray(c.s))putSigns(key,c.s);return}
    const bx=tileBox(key,0).join(','),q=`[out:json][timeout:20];(node(${bx})[highway~"^(traffic_signals|stop|crossing)$"];node(${bx})[traffic_sign][maxspeed];);out body qt;`,ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
    try{const r=await fetch(OVERPASS[ROAD.srv],{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:ctl.signal,referrerPolicy:'strict-origin-when-cross-origin',credentials:'omit'});
      if(!r.ok)throw new Error('HTTP '+r.status);const js=await r.json();if(!Array.isArray(js.elements)||js.remark&&!js.elements.length)throw new Error('incompleta');
      const sg=js.elements.filter(e=>e.type==='node'&&e.tags&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)).map(signOf).filter(Boolean).slice(0,600);putSigns(key,sg);writeRoadCache('s/'+key,{t:Date.now(),s:sg});
    }finally{clearTimeout(tm)}
  }catch(e){sigNext=Date.now()+180000}finally{sigBusy=false}
}
async function loadRoad(key){
  const cached=await readRoadCache(key);
  if(cached&&Array.isArray(cached.w)){putRoad(key,cached.w);if(Date.now()-cached.t<ROAD_TTL)return}
  if(navigator.onLine===false||Date.now()<ROAD.nextTry){if(!cached)ta.limit.status='erro';return}
  const q=`[out:json][timeout:20];way(${tileBox(key).join(',')})[highway~"^(${HW_RE})$"];out body geom qt;`;
  for(let k=0;k<OVERPASS.length;k++){
    const srv=(ROAD.srv+k)%OVERPASS.length,ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
    try{
      const r=await fetch(OVERPASS[srv],{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:ctl.signal,referrerPolicy:'strict-origin-when-cross-origin',credentials:'omit'});
      if(!r.ok){ROAD.err='servidor respondeu '+r.status;throw new Error('HTTP '+r.status)}
      const js=await r.json();if(!Array.isArray(js.elements)||(js.remark&&!js.elements.length))throw new Error('resposta incompleta');
      const ways=js.elements.filter(e=>e.type==='way'&&Array.isArray(e.geometry)&&e.geometry.length>1).map(e=>{const t={};ROAD_TAGS.forEach(n=>{if(e.tags&&e.tags[n])t[n]=String(e.tags[n]).slice(0,80)});return {i:e.id,t,g:e.geometry.filter(Boolean).flatMap(p=>[Math.round(p.lat*1e5)/1e5,Math.round(p.lon*1e5)/1e5])}});
      putRoad(key,ways);ROAD.srv=srv;ROAD.err='';ROAD.fails=0;ROAD.nextTry=0;ta.limit.status='ok';writeRoadCache(key,{t:Date.now(),w:ways});return;
    }catch(e){if(e.name==='AbortError')ROAD.err='servidor não respondeu';else if(!/^HTTP/.test(e.message))ROAD.err='falha ao falar com o servidor'}finally{clearTimeout(tm)}
  }
  ROAD.fails++;ROAD.nextTry=Date.now()+Math.min(60000,5000*2**Math.min(ROAD.fails,4));if(!cached)ta.limit.status='erro';
}
// 3.9.0: limites gravados junto do app (pasta vias/, blocos de ~9 km). 4.16.1: cobrem o estado de São Paulo inteiro,
// sem consultar servidor nenhum enquanto você dirige. Grande São Paulo e Baixada vão para o aparelho de uma vez;
// o resto do estado é gravado conforme você passa. Fora do estado, o app ainda tenta o OpenStreetMap (Overpass).
const PACK_CACHE='garagem-vias-pack',PACK_CLS=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','road'];
const PACK={core:[],index:null,indexP:null,data:'',mem:new Map(),loading:new Map(),fail:new Map(),downloading:false,done:0,total:0};
const packUrl=n=>new URL('./vias/'+n+'.json',location.href).href;
const packStore=async()=>{try{return await caches.open(PACK_CACHE)}catch(e){return null}};
function packIndex(){
  if(PACK.index)return Promise.resolve(PACK.index);
  if(PACK.indexP)return PACK.indexP;
  PACK.indexP=(async()=>{
    const c=await packStore(),url=packUrl('index');let old=null,j=null;
    const hit=c&&await c.match(url);if(hit)old=await hit.json().catch(()=>null);
    try{const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),6000);const r=await fetch(url,{cache:'no-cache',credentials:'omit',signal:ctl.signal});clearTimeout(tm);if(r.ok){j=await r.clone().json();if(c){if(old&&old.data!==j.data)await Promise.all((await c.keys()).map(k=>c.delete(k)));await c.put(url,r)}}}catch(e){}
    j=j||old;if(!j||!Array.isArray(j.tiles))return null;
    PACK.data=String(j.data||'');PACK.core=Array.isArray(j.core)?j.core:j.tiles;PACK.index=new Set(j.tiles);return PACK.index;
  })().catch(()=>null).then(v=>{PACK.indexP=null;return v});
  return PACK.indexP;
}
async function packFile(name){ // do aparelho; se ainda não estiver, baixa do próprio site do app e guarda
  const c=await packStore(),url=packUrl(name);const hit=c&&await c.match(url);if(hit)return hit;
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),20000);
  try{const r=await fetch(url,{credentials:'omit',signal:ctl.signal});if(!r.ok)throw new Error('HTTP '+r.status);if(c)try{await c.put(url,r.clone())}catch(e){}return r}finally{clearTimeout(tm)}
}
function decDeltas(str){const v=[];let i=0;while(i<str.length){let sh=0,r=0,b;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5}while(b>=32&&i<str.length);v.push(r&1?~(r>>1):r>>1)}return v}
function unpackRoads(name,j){ // separa as ruas do bloco em quadrados menores (~1 km) para a busca ficar rápida
  const [x,y]=name.split('-').map(Number),n=2**12,ox=Math.round((x/n*360-180)*1e5),oy=Math.round(Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI*1e5),out=new Map();
  j.w.forEach((w,idx)=>{
    const [c,k,ni,fl,str]=w,d=decDeltas(str),g=[];let la=oy,lo=ox,a=90,b=180,e=-90,f=-180;
    for(let i=0;i+1<d.length;i+=2){la+=d[i];lo+=d[i+1];const q=la/1e5,r=lo/1e5;g.push(q,r);a=Math.min(a,q);e=Math.max(e,q);b=Math.min(b,r);f=Math.max(f,r)}
    if(g.length<4)return;
    const nm=j.n[ni]||'',t={highway:PACK_CLS[c]+((fl&1)&&c<5?'_link':'')};
    if(k)t.maxspeed=String(k);if(nm)t.name=nm;if(fl&2)t.surface='unpaved';if(fl&4)t.oneway='yes';if(fl&8)t.rod=true;
    const way={i:`${c}|${k}|${nm||name+'.'+idx}`,t,g,b:[a,b,e,f]};
    const [x1,y1]=tileXY(e+.0006,b-.0006,ROAD_Z),[x2,y2]=tileXY(a-.0006,f+.0006,ROAD_Z);
    for(let X=x1;X<=x2;X++)for(let Y=y1;Y<=y2;Y++){if((X>>3)!==x||(Y>>3)!==y)continue;const key=X+'/'+Y;let l=out.get(key);if(!l)out.set(key,l=[]);l.push(way)}
  });
  return out;
}
const packName=key=>{const [x,y]=key.split('/').map(Number);return (x>>3)+'-'+(y>>3)};
function roadsAt(key){const p=PACK.mem.get(packName(key));return p?(p.get(key)||[]):ROAD.mem.get(key)}
function loadPack(name){
  if(!PACK.loading.has(name))PACK.loading.set(name,packFile(name).then(r=>r.json()).then(j=>{PACK.mem.set(name,unpackRoads(name,j));if(PACK.mem.size>6)PACK.mem.delete(PACK.mem.keys().next().value)}).finally(()=>PACK.loading.delete(name)));
  return PACK.loading.get(name);
}
async function prefetchPacks(lat,lon){ // grava no aparelho o bloco atual e os 8 vizinhos (~27 km)
  const ix=await packIndex();if(!ix)return;const [x,y]=tileXY(lat,lon,12);
  for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){const n=(x+i)+'-'+(y+k);if(ix.has(n))await packFile(n).catch(()=>{})}
  const num=await numIndex().catch(()=>null);if(num)for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){const n=(x+i)+'-'+(y+k);if(num.has(n))await numFile(n).catch(()=>{})}
}
async function packStatus(){const ix=await packIndex(),c=await packStore();if(!ix||!c)return {total:ix?ix.size:0,have:0};const ks=await c.keys();const core=new Set(PACK.core.map(packUrl));return {total:core.size,have:ks.filter(k=>core.has(k.url)).length}}
async function downloadPacks(){ // Grande SP e Baixada, uma vez (cerca de 12 MB de transferência)
  if(PACK.downloading)return;PACK.downloading=true;
  try{
    const ix=await packIndex();if(!ix){limitInfo('Limites: sem internet para gravar a região.');return}
    const list=[...PACK.core,'nomes','proib'];PACK.total=list.length;PACK.done=0;let fail=0,at=0;
    await Promise.all([0,1,2,3].map(async()=>{while(at<list.length){const n=list[at++];try{await (await packFile(n)).arrayBuffer()}catch(e){fail++}PACK.done++;if(PACK.done%5===0)limitInfo(`Limites: gravando no aparelho ${PACK.done}/${PACK.total}`)}}));
    limitInfo(fail?`Limites: ${PACK.total-fail} de ${PACK.total} blocos gravados; o restante será tentado de novo.`:'Limites da Grande SP e Baixada gravados; o resto do estado é gravado conforme você passa.');
  }finally{PACK.downloading=false}
}
function limitInfo(msg){const e=$('#taLimitInfo');if(e)e.textContent=msg}
async function autoPacks(){
  if(!ta.limitOnline){limitInfo('');return}
  const st=await packStatus();
  if(st.total&&st.have>=st.total){packFile('proib').catch(()=>{}); // quem já tinha as ruas gravadas recebe também as proibições
limitInfo('');return} // já gravado: nada a avisar
  if(navigator.onLine===false||(navigator.connection&&navigator.connection.saveData)){limitInfo(`Limites: ${st.have} de ${st.total||'?'} blocos gravados. Abra com internet uma vez.`);return}
  downloadPacks();
}
function requestRoad(key){
  if(roadsAt(key)||ROAD.pending.has(key))return;
  ROAD.pending.add(key);
  const done=()=>{ROAD.pending.delete(key);if(ta.lastFix)limitOnFix(ta.lastFix);updateGauge()};
  packIndex().then(ix=>{
    const name=packName(key);
    if(ix&&ix.has(name)){
      if(Date.now()<(PACK.fail.get(name)||0)){ROAD.pending.delete(key);return}
      loadPack(name).then(()=>{ta.limit.status='ok';ROAD.err='';done()},()=>{PACK.fail.set(name,Date.now()+8000);ta.limit.status='erro';ROAD.err='bloco não gravado; sem internet';ROAD.pending.delete(key);updateGauge()});
      return;
    }
    if(ROAD.fails&&Date.now()<ROAD.nextTry){ROAD.pending.delete(key);return}   // fora da área gravada: servidor, uma consulta por vez
    ROAD.chain=ROAD.chain.then(()=>loadRoad(key)).catch(()=>{}).then(done);
  });
}
function nearestRoad(ways,pt,head){
  const kx=111320*Math.cos(pt.lat*Math.PI/180),ky=110540,my=45/ky,mx=45/kx;let best=null;
  for(const w of ways){
    const b=w.b;if(pt.lat<b[0]-my||pt.lat>b[2]+my||pt.lon<b[1]-mx||pt.lon>b[3]+mx)continue;
    const g=w.g;
    for(let i=2;i<g.length;i+=2){
      const ax=(g[i-1]-pt.lon)*kx,ay=(g[i-2]-pt.lat)*ky,bx=(g[i+1]-pt.lon)*kx,by=(g[i]-pt.lat)*ky,dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;
      let t=l2?-(ax*dx+ay*dy)/l2:0;t=Math.max(0,Math.min(1,t));let d=Math.hypot(ax+t*dx,ay+t*dy);if(d>40)continue;
      if(Number.isFinite(head)){let df=Math.abs(Math.atan2(dx,dy)*180/Math.PI-head)%180;df=Math.min(df,180-df);if(df>40)d+=25}
      if(!best||d<best.d)best={d,w};
    }
  }
  return best?best.w:null;
}
// 4.55.0: o mapa traz muitas vezes o limite do caminhão. Perto de um radar oficial da mesma via em que leve e pesado diferem, vale o do leve (DER-SP)
let AJUSTES=[];
function ajusteLimite(v,nome,pos){
  if(!pos||!nome)return v;let best=null,d0=5000;
  for(const r of AJUSTES)if(r[0]===nome){const d=haversine(pos,{lat:r[1],lon:r[2]});if(d<d0){d0=d;best=r}}
  return best&&best[3]>best[4]&&v===best[4]?best[3]:v;
}
function roadLimit(w,pos){
  const t=w.t||{},dir=[parseMaxspeed(t['maxspeed:forward']),parseMaxspeed(t['maxspeed:backward'])].filter(Boolean);
  let v=parseMaxspeed(t.maxspeed)||(dir.length?Math.min(...dir):null);if(v)v=ajusteLimite(v,t.name,pos);
  return {...(v?{value:v,src:'osm'}:{value:ctbDefault(t),src:'ctb'}),name:t.name||t.ref||''};
}
function ruasPerto(ways,lat,lon,max){
  const kx=111320*Math.cos(lat*Math.PI/180),ky=110540,my=max/ky,mx=max/kx,out=[];
  for(const w of ways){
    const b=w.b;if(lat<b[0]-my||lat>b[2]+my||lon<b[1]-mx||lon>b[3]+mx)continue;
    const g=w.g;let best=null;
    for(let i=2;i<g.length;i+=2){
      const ax=(g[i-1]-lon)*kx,ay=(g[i-2]-lat)*ky,dx=(g[i+1]-lon)*kx-ax,dy=(g[i]-lat)*ky-ay,l2=dx*dx+dy*dy;
      const t=l2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/l2)):0,px=ax+t*dx,py=ay+t*dy,d=Math.hypot(px,py);
      if(d<=max&&(!best||d<best.d))best={d,w,lat:lat+py/ky,lon:lon+px/kx,brg:(Math.atan2(dx,dy)*180/Math.PI+360)%360,mao:w.t.oneway==='yes'};
    }
    if(best)out.push(best);
  }
  return out.sort((a,b)=>a.d-b.d);
}
const paralelo=(brg,head)=>{const d=angDiff(brg,head);return Math.min(d,180-d)}; // 0 = mesma direção ou a oposta
// 4.55.0: desenho na rua. O GPS erra 5 a 15 m e punha o carro na calçada; só o desenho é ajustado (tempo, distância e limite seguem o GPS)
function naRua(lat,lon,head,memo){
  const ways=roadsAt(roadKey(lat,lon));if(!ways)return null;
  let l=ruasPerto(ways,lat,lon,22);const h=Number.isFinite(head);
  if(h)l=l.filter(n=>paralelo(n.brg,head)<=50);
  if(!l.length)return [lat,lon];
  const nota=n=>n.d-(memo&&n.w===memo.w?6:0)+(h&&n.mao&&angDiff(n.brg,head)>90?12:0);
  const n=l.reduce((a,b)=>nota(b)<nota(a)?b:a);if(memo)memo.w=n.w;
  if(n.mao||!h)return [n.lat,n.lon];
  const r=(angDiff(n.brg,head)<=90?n.brg:n.brg+180)*Math.PI/180; // rua de mão dupla: um pouco à direita do eixo
  return [n.lat-Math.sin(r)*2.2/110540,n.lon+Math.cos(r)*2.2/(111320*Math.cos(n.lat*Math.PI/180))];
}
const SNAP=new WeakMap();
function pontoNaRua(tr,i){ // ponto gravado de um percurso, trazido para a rua (guardado depois de calculado)
  const p=tr[i];let r=SNAP.get(p);if(r)return r;
  const a=ptOf(tr[Math.max(0,i-1)]),b=ptOf(tr[Math.min(tr.length-1,i+1)]);
  r=naRua(p[0],p[1],haversine(a,b)>3?bearing(a,b):NaN);
  if(!r)return [p[0],p[1]];
  SNAP.set(p,r);return r;
}
function limitOnFix(fix){
  ta.lastFix=fix;if(!ta.limitOnline)return;wantSigns(fix.lat,fix.lon);
  const L=ta.limit,key=roadKey(fix.lat,fix.lon),raw=ta.gps&&ta.gps.raw||[],n=raw.length;
  let head=Number.isFinite(fix.head)?fix.head:NaN;
  if(!Number.isFinite(head)&&n>=2)head=bearing({lat:raw[n-2][0],lon:raw[n-2][1]},{lat:raw[n-1][0],lon:raw[n-1][1]});
  requestRoad(key);
  if(Number.isFinite(head)&&roadsAt(key)){const r=head*Math.PI/180;requestRoad(roadKey(fix.lat+500*Math.cos(r)/110540,fix.lon+500*Math.sin(r)/(111320*Math.cos(fix.lat*Math.PI/180))))} // adianta a próxima região
  const ways=roadsAt(key);
  if(!ways){if(L.at&&haversine(L.at,fix)>200){L.auto=null;L.wayId=null}return}
  const w=nearestRoad(ways,fix,head);
  if(!w){L.miss=(L.miss||0)+1;if(L.miss>=4){L.auto=null;L.wayId=null;L.status='semvia'}return}
  L.miss=0;L.status='ok';L.at={lat:fix.lat,lon:fix.lon};
  if(w.i!==L.wayId){
    if(L.wayId&&L.cand!==w.i){L.cand=w.i;return}          // troca de rua só depois de 2 leituras seguidas (evita piscar nos cruzamentos)
    if(L.wayId&&L.manual)L.manual=null;                    // entrou em outra rua: volta ao automático
    L.wayId=w.i;L.auto=roadLimit(w,fix);checkSpeedAlert();
  }
  L.cand=null;
}
function limitStatusText(){const L=ta.limit;if(!ta.limitOnline)return 'DEFINIR';return L.status==='erro'?'SEM DADOS':L.status==='semvia'?'SEM VIA':ROAD.pending.size||ta.state==='running'?'BUSCANDO':'DEFINIR'}

// --- alerta sonoro: bipe forte, com reativação do áudio e som reserva ---
let taAudio=null,taWav=null;
const BEEP={f:[1480,1975],n:4,on:.26,gap:.12};
function taAudioUnlock(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;if(!taAudio||taAudio.state==='closed')taAudio=new AC();if(taAudio.state!=='running')taAudio.resume().catch(()=>{})}catch(e){}}
function beepWeb(ctx){
  const t0=ctx.currentTime+.03,cp=ctx.createDynamicsCompressor(),g=ctx.createGain();cp.threshold.value=-10;cp.ratio.value=8;g.gain.value=0;g.connect(cp).connect(ctx.destination);
  BEEP.f.forEach(f=>{const o=ctx.createOscillator();o.type='square';o.frequency.value=f;o.connect(g);o.start(t0);o.stop(t0+BEEP.n*(BEEP.on+BEEP.gap)+.1)});
  for(let i=0;i<BEEP.n;i++){const a=t0+i*(BEEP.on+BEEP.gap);g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(.5,a+.008);g.gain.setValueAtTime(.5,a+BEEP.on-.015);g.gain.linearRampToValueAtTime(0,a+BEEP.on)}
}
function beepFile(){ // mesmo bipe como arquivo WAV gerado no aparelho; usado quando o áudio do navegador está travado
  if(!taWav){
    const sr=22050,len=Math.ceil(sr*BEEP.n*(BEEP.on+BEEP.gap)),buf=new ArrayBuffer(44+len*2),v=new DataView(buf),ws=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
    ws(0,'RIFF');v.setUint32(4,36+len*2,true);ws(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ws(36,'data');v.setUint32(40,len*2,true);
    for(let i=0;i<len;i++){const t=i/sr,on=t%(BEEP.on+BEEP.gap)<BEEP.on;const s=on?BEEP.f.reduce((x,f)=>x+(Math.sin(2*Math.PI*f*t)>0?.45:-.45),0):0;v.setInt16(44+i*2,s*32000,true)}
    taWav=new Audio(URL.createObjectURL(new Blob([buf],{type:'audio/wav'})));
  }
  taWav.currentTime=0;taWav.volume=1;return taWav.play();
}
async function taBeep(force){
  if(!ta.sound&&!force)return;
  try{if(navigator.vibrate)navigator.vibrate([250,100,250,100,250])}catch(e){}
  musicDuck(true);clearTimeout(ta.duckT);ta.duckT=setTimeout(()=>musicDuck(false),BEEP.n*(BEEP.on+BEEP.gap)*1000+250);
  taAudioUnlock();
  if(taAudio&&taAudio.state!=='running')await Promise.race([taAudio.resume().catch(()=>{}),new Promise(r=>setTimeout(r,250))]);
  if(taAudio&&taAudio.state==='running'){
    const t=taAudio.currentTime;beepWeb(taAudio);ta.beepVia='web';
    setTimeout(()=>{if(taAudio&&taAudio.currentTime===t){try{taAudio.close()}catch(e){}taAudio=null;ta.beepVia='arquivo';beepFile().catch(()=>{})}},180); // relógio parado = áudio travado
  }else{ta.beepVia='arquivo';beepFile().catch(()=>{ta.beepVia='falhou'})}
}

// --- modo fantasma: até 3 viagens gravadas do mesmo trajeto correm no mapa ---
const GHOST_COLORS=['#ff5fd2','#5dfc9a','#ffb02e','#38d5ff','#b78cff','#ffe83d','#4f8cff','#ffffff','#d9a066','#00c2a8'];
// o fantasma usa a cor de carro mais parecida com a cor da sua etiqueta
const nearColor=hex=>{const n=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)),t=n(hex);let best=0,bd=1e9;CAR_COLORS.forEach((c,i)=>{const d=n(c[1]).reduce((s,v,k)=>s+(v-t[k])**2,0);if(d<bd){bd=d;best=i}});return best};
// 4.42.0: o fantasma corre com o carro gravado no tempo; tempos antigos, sem essa informação, usam o clássico na cor do fantasma
const ghostCar=(run,hex)=>run&&run.car?run.car:{m:0,c:nearColor(hex)};
const ghostSvg=(run,hex)=>{const c=ghostCar(run,hex);return `<svg viewBox="0 0 40 72" width="30" height="54" aria-hidden="true">${carArt(c.m,c.c)}</svg>`};
function distToTrack(tr,pt,from=0,to=tr.length-1){ // menor distância (m) e o tempo do fantasma naquele ponto
  const kx=111320*Math.cos(pt.lat*Math.PI/180),ky=110540;let best={d:Infinity,t:0,i:0};
  for(let i=Math.max(1,from);i<=Math.min(tr.length-1,to);i++){
    const a=tr[i-1],b=tr[i],ax=(a[1]-pt.lon)*kx,ay=(a[0]-pt.lat)*ky,dx=(b[1]-a[1])*kx,dy=(b[0]-a[0])*ky,l2=dx*dx+dy*dy;
    let f=l2?-(ax*dx+ay*dy)/l2:0;f=Math.max(0,Math.min(1,f));const d=Math.hypot(ax+f*dx,ay+f*dy);
    if(d<best.d)best={d,t:a[2]+f*(b[2]-a[2]),i};
  }
  return best;
}
function trackAt(tr,t){ // posição, rumo, velocidade e limite gravado no segundo t
  const n=tr.length;if(t<=tr[0][2])return {lat:tr[0][0],lon:tr[0][1],i:1};
  if(t>=tr[n-1][2])return {lat:tr[n-1][0],lon:tr[n-1][1],i:n-1,end:true};
  let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(tr[m][2]<=t)lo=m;else hi=m}
  const a=tr[lo],b=tr[hi],f=(t-a[2])/((b[2]-a[2])||1);return {lat:a[0]+f*(b[0]-a[0]),lon:a[1]+f*(b[1]-a[1]),i:hi};
}
// 4.42.0: os mesmos efeitos de movimento no seu carro, nos fantasmas e no replay: trepidação, chama da arrancada e luz de freio.
// Arranca quem estava parado e passou de 8 km/h; freia quem perdeu mais de 4 km/h em um segundo (t em segundos).
function carFx(o,el,v,t,correndo=true){
  if(!correndo)v=0;
  if(v<3)o.parado=true;else if(v>=8&&o.parado!==false){o.parado=false;el.classList.add('arranca');clearTimeout(o.at);o.at=setTimeout(()=>el.classList.remove('arranca'),2200)}
  if(o.t===undefined||t<o.t){o.v=v;o.t=t}
  else if(t-o.t>=1){if(v<o.v-4){el.classList.add('brake');clearTimeout(o.bt);o.bt=setTimeout(()=>el.classList.remove('brake'),900)}o.v=v;o.t=t}
  el.classList.toggle('run',v>=3);
}
function ghostState(tr,t){
  const p=trackAt(tr,t),a=trackAt(tr,Math.max(0,t-3)),b=trackAt(tr,t+3),end=tr[tr.length-1][2],dt=Math.min(end,t+3)-Math.max(0,t-3),d=haversine(a,b);
  return {...p,kmh:p.end||dt<=0?0:d/dt*3.6,head:d>3?bearing(a,b):null,lim:tr[p.i][3]||0};
}
const isGhostable=r=>runTrack(r).length>1&&r.durationMs>=10000;
const ghostable=()=>timedRuns().filter(isGhostable);
const ghostItems=top=>top.map((run,i)=>({run,tag:`${i+1}º ${run.player||'SEM NOME'}`,mark:isOver(run)?'✖':isClean(run)?'★':''}));
function pickGhosts(k,runs){ // todo o Top 10 que tem percurso gravado e começa aqui
  return ghostItems(topRuns(k)).filter(x=>runs.includes(x.run)).slice(0,TOP_N);
}
// --- chefe: um tempo seu, marcado por pista, para desafiar sozinho ---
const CHEFE_PREMIO=2000,CHEFE_CARRO={m:20,c:0}; // todo chefe corre de Falcão Azul
const chefes=()=>data.bosses||{};
const chefeDe=id=>id&&Object.prototype.hasOwnProperty.call(chefes(),id)?chefes()[id]:null;
function sanitizeBosses(o){
  const out={};if(!o||typeof o!=='object')return out;
  for(const [id,b] of Object.entries(o).slice(0,60)){
    const r=b&&b.run;if(!r||typeof r.id!=='string'||typeof r.trk!=='string'||!(Number(r.durationMs)>0)||decTrack(r.trk).length<2||id==='__proto__')continue;
    const m=b.car&&Number(b.car.m);
    out[id]={name:cleanPlayer(b.name)||'CHEFE',car:m>=SEC&&m<SEC+5?{m,c:0}:{...CHEFE_CARRO},run:{...r,durationMs:Number(r.durationMs),overSec:Math.max(0,Number(r.overSec)||0)}};
  }
  return out;
}
const chefeItem=b=>({run:{...b.run,car:b.car},tag:'⚔ '+b.name,mark:'',chefe:true});
// rota: o chefe é o seu melhor tempo sem excesso que fez esse mesmo caminho (o marcado numa pista tem preferência)
const perto=(a,b)=>haversine(ptOf(a),ptOf(b))<=200;
const mesmoCaminho=(line,tr)=>!!tr&&tr.length>1&&perto(tr[0],line[0])&&perto(tr[tr.length-1],line[line.length-1])&&sameWay(tr,line)&&sameWay(line,tr);
function chefeDaRota(line){
  const vale=r=>r.overSec===0&&r.limPct>=CH.COM_LIMITE&&isGhostable(r)&&mesmoCaminho(line,runTrack(r));
  const marcado=Object.values(chefes()).find(b=>vale(b.run));if(marcado)return {...marcado,line};
  const run=timedRuns().filter(vale).sort((a,b)=>a.durationMs-b.durationMs)[0];
  return run?{name:'CHEFE',car:{...CHEFE_CARRO},run,line}:null;
}
const chefeAtivo=()=>ta.champ?null:ta.bossRota||(ta.boss?chefeDe(ta.pistaId):null);
function chefeVitoria(p,pistaId){ // vale o mesmo caminho, mais rápido, sem 1 s de excesso e com o limite conhecido
  const rota=ta.bossRota,b=chefeAtivo(),pi=pistaId&&pistaById(pistaId);if(!b||(!rota&&!pi))return null;
  const feito=rota?mesmoCaminho(rota.line,p.track):matchesPista(pi,p.track);
  const falha=!feito?`o percurso da ${rota?'rota':'pista'} não foi completado`:ta.overSec>0?'houve excesso de velocidade':(p.limPct||0)<CH.COM_LIMITE?'o limite da via não foi verificado em 80% do trajeto':p.durationMs>=b.run.durationMs?'o tempo do chefe foi mais rápido':'';
  return {ok:!falha,falha,pistaId:rota?null:pistaId,line:rota&&[rota.line[0],rota.line[rota.line.length-1]],name:b.name,ms:b.run.durationMs};
}
function chefePremio(c){ // paga uma vez; só paga de novo se vencer um chefe mais rápido que o já vencido
  if(c.line){ // rotas: identificadas pela saída e chegada, porque a rota traçada na hora muda de código
    const l=Array.isArray(data.bossRotas)?data.bossRotas:[],v=l.find(x=>x&&x.a&&x.b&&perto(x.a,c.line[0])&&perto(x.b,c.line[1]));
    if(v&&c.ms>=v.ms)return 0;
    data.bossRotas=[...l.filter(x=>x!==v),{a:c.line[0],b:c.line[1],ms:c.ms}].slice(-100);shopCredit(CHEFE_PREMIO);return CHEFE_PREMIO;
  }
  const w=data.bossWins&&typeof data.bossWins==='object'?data.bossWins:{};
  if(w[c.pistaId]&&c.ms>=w[c.pistaId])return 0;
  data.bossWins={...w,[c.pistaId]:c.ms};shopCredit(CHEFE_PREMIO);return CHEFE_PREMIO;
}
// SAFE-4.55.0: virada de ano. O jogo recomeça do zero; pistas, rotas e a garagem ficam
const NOMES_CHEFE=['VULTO','TITÃ','LOBO','FÊNIX','BRISA','COBRA','FERA','RAIO','ÁGUIA','ONÇA'];
const anoDe=r=>new Date(r.startAt).getFullYear();
// a viagem continua contando a corrida mesmo depois de o cronômetro ser limpo
function guardaCorrida(r){
  const sa=r.tripId&&(data.readings||[]).find(x=>x.tripId===r.tripId&&x.type==='saida');if(!sa)return;
  sa.corrida={from:r.from,to:r.to,durationMs:r.durationMs,avgKmh:r.avgKmh||0,maxKmh:r.maxKmh||0,odoCheck:r.odoCheck||'',km:runKm(r),prof:runProfile(r)||null};
}
function viradaAno(){
  if(ta.state!=='idle')return false;
  const ano=new Date().getFullYear(),antes=data.anoJogo||Math.min(ano,...timedRuns().map(anoDe).filter(Boolean),data.safe?2026:ano); // o jogo nasceu em 2026
  if(antes>=ano){if(!data.anoJogo){data.anoJogo=ano;saveQuiet()}return false}
  try{const copia=JSON.stringify({anoJogo:antes,timedRuns:data.timedRuns,shop:data.shop,champ:data.champ,jogo:data.jogo,safe:data.safe}); // cópia de segurança no aparelho
    caches.open('garagem-safe-virada').then(c=>c.put(new URL('./__vias/virada-'+antes,location.href).href,new Response(copia))).catch(()=>{})}catch(e){}
  // um chefe por ano, somado aos dos anos anteriores: a maior pontuação daquele ano (empate: a mais rápida)
  const nomes=[...NOMES_CHEFE].sort(()=>Math.random()-.5),antigos=SAFE.chefes(data).filter(c=>c.ano).map(c=>({...c,vencido:null})),novos=[];
  const anos=[...new Set(timedRuns().map(anoDe))].filter(y=>y&&y<ano&&!antigos.some(c=>c.ano===y)).sort();
  anos.forEach((y,i)=>{
    const r=timedRuns().filter(r=>anoDe(r)===y&&r.score>0&&r.durationMs>0).sort((a,b)=>b.score-a.score||a.durationMs-b.durationMs)[0];if(!r)return;
    const livres=[0,1,2,3,4].map(n=>SEC+n).filter(m=>![...antigos,...novos].some(c=>c.carro===m));
    novos.push({ano:y,key:SAFE.rota(r.from,r.to),from:r.from,to:r.to,ms:r.durationMs,km:r.gpsKm||null,carro:livres.length?livres[Math.floor(Math.random()*livres.length)]:SEC+Math.floor(Math.random()*5),nome:`${nomes[i%nomes.length]} ${y}`,vencido:null});
  });
  const bosses=[...antigos,...novos];
  timedRuns().filter(r=>anoDe(r)<ano).forEach(guardaCorrida);
  data.timedRuns=timedRuns().filter(r=>anoDe(r)>=ano);data.shop=sanitizeShop(null);data.champ=sanitizeChamp(null);data.jogo={};data.safe={bosses};data.anoJogo=ano;
  delete data.bosses;delete data.bossWins;delete data.bossRotas;
  const n=bosses.length;
  if(!persist('Virada de ano',`Jogo de ${antes} encerrado · ${n} chefe(s)`))return false;
  refreshAll();notify(`Feliz ${ano}! O jogo recomeçou do zero. ${n===0?'Ainda não há chefe de ano anterior.':n===1?'1 chefe espera por você.':n+' chefes esperam por você.'}`);return true;
}
const CHEFE_CHANCE=.25;
function chefeAnuncia(nome){ // o aviso é escrito e falado (voz do próprio aparelho)
  if(!ta.ghostsOn){ta.ghostsOn=true;taOptionsUi()}
  notify(`⚔ O chefe ${nome} apareceu!`);
  const S=window.speechSynthesis,v=ta.sound&&S&&S.getVoices().find(v=>/^pt/i.test(v.lang)&&v.localService);if(!v)return;
  const u=new SpeechSynthesisUtterance(`Atenção! O chefe ${nome.toLowerCase()} apareceu. Vença sem passar do limite.`);u.voice=v;u.lang=v.lang;u.rate=1.05;
  u.onend=u.onerror=()=>musicDuck(false);musicDuck(true);S.cancel();S.speak(u);
}
function chefeSorteio(){return;
  const b=ta.state==='idle'&&!ta.champ&&chefeDe(ta.pistaId);if(!b||Math.random()>=CHEFE_CHANCE)return;
  ta.boss=true;chefeAnuncia(b.name);
}
function chefeSorteioRota(){return;
  const era=ta.bossRota;ta.bossRota=null;
  if(ta.state!=='idle'||ta.champ)return;
  if(NAV.r&&!ta.pistaId&&Math.random()<CHEFE_CHANCE){ta.bossRota=chefeDaRota(NAV.r.line);if(ta.bossRota)chefeAnuncia(ta.bossRota.name)}
  if(era||ta.bossRota){setGhosts(null,[]);evalGhosts(ta.lastFix);renderGhostInfo()}
}
const chefeTitulo=nome=>!!nome&&timedRuns().some(r=>r.chefe&&r.player===nome);
function openChefeForm(runId,pistaId){return;
  const pi=pistaById(pistaId),r=timedRuns().find(x=>x.id===runId)||(chefeDe(pistaId)?.run.id===runId?chefeDe(pistaId).run:null);if(!r||!pi||!isGhostable(r))return;
  const atual=chefeDe(pistaId);
  openModal('Chefe da pista',`<form id="chefeForm"><p class="muted">${esc(pi.name)} · ${fmtDur(r.durationMs)} de ${esc(r.player||'SEM NOME')}. Fica guardado mesmo que saia do Top 10.</p>${r.overSec>0?'<p class="over-note">⚠ Este tempo passou do limite da via. A vitória exige zero excesso, então ele pode ser impossível de vencer.</p>':''}<div class="formgrid"><div class="field full"><label for="chefeNome">Nome do chefe</label><input id="chefeNome" maxlength="10" autocomplete="off" value="${esc(atual?atual.name:'CHEFE')}"></div></div><p class="muted">Ele corre com o carro secreto <b>Falcão Azul</b> e tem música própria.</p><div class="form-actions">${atual?'<button type="button" class="btn danger" id="chefeDel">Remover chefe</button>':''}<button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Marcar como chefe</button></div></form>`);
  const grava=(lista,msg)=>{data.bosses=lista;if(!persist('Chefe da pista',pi.name)){refreshAll();return}closeModal();refreshAll();notify(msg)};
  $('#cancelForm').onclick=()=>openPistaBoard(pistaId);
  const del=$('#chefeDel');if(del)del.onclick=()=>{const l={...chefes()};delete l[pistaId];grava(l,'Chefe removido.')};
  $('#chefeForm').onsubmit=e=>{e.preventDefault();
    const {id,player,durationMs,startAt,vehicleId,trk,overSec,limPct,tol,from,to}=r;
    grava({...chefes(),[pistaId]:{name:cleanPlayer($('#chefeNome').value)||'CHEFE',car:{...CHEFE_CARRO},run:{id,player,durationMs,startAt,vehicleId,trk,overSec,limPct,tol,from,to}}},'Chefe marcado. Escolha a pista no cronômetro para desafiar.');
  };
}

// 4.16.5: fantasma só existe com uma pista escolhida; sem pista, nenhum aparece.
function evalGhosts(){
  if(ta.bossRota&&!ta.champ){setGhosts('rota',[chefeItem(ta.bossRota)]);return}
  const pi=ta.ghostsOn&&ta.pistaId&&pistaById(ta.pistaId);
  if(!pi){setGhosts(null,[]);return}
  const k=routeKey(pi.from,pi.to);
  if(ta.champ){setGhosts(k,ghostItems(champRivals(k,ta.champ.player)));return}
  const chefe=ta.boss&&chefeDe(ta.pistaId);if(chefe){setGhosts(k,[chefeItem(chefe)]);return}
  const a=ptOf(runTrack(pi)[0]),runs=ghostable().filter(r=>routeKey(r.from,r.to)===k&&haversine(a,ptOf(runTrack(r)[0]))<=300);
  setGhosts(runs.length?k:null,runs.length?pickGhosts(k,runs):[]);
}
function setGhosts(route,list){
  const same=route===ta.ghostRoute&&list.map(x=>x.run.id+x.tag).join()===ta.ghosts.map(x=>x.run.id+x.tag).join();
  if(!same){clearGhostMarkers();ta.ghostRoute=route;ta.ghosts=list.map((x,i)=>({...x,color:GHOST_COLORS[i],track:runTrack(x.run),idx:1,delta:null}))}
  renderGhostInfo();
}
function clearGhostMarkers(){ta.trailOrder='';(ta.ghosts||[]).forEach(g=>{for(const k of ['mk','trail','trailOver'])if(g[k]){try{g[k].remove()}catch(e){}g[k]=null}g.trailEnd=false})}
// 3.12.0: rastro de cada fantasma na cor do carro, por baixo do seu trajeto; listras vermelhas onde o registro dele passou do limite
function ghostTrail(g,s){
  const L=window.L,tr=g.track;
  if(!g.trail){
    // a transparência é da camada inteira: assim as cores sobrepostas não se misturam
    if(!ta.map.getPane('rastro')){const e=ta.map.createPane('rastro');e.style.zIndex=360;e.style.opacity='.85';e.style.pointerEvents='none'}
    const o={interactive:false,lineJoin:'round',weight:17,opacity:1};
    g.trail=L.polyline([],{...o,pane:'rastro',color:g.color,lineCap:'round'}).addTo(ta.map);
    g.trailOver=L.polyline([],{...o,pane:'rastro',color:OVER_RED,lineCap:'butt',dashArray:'5 11'}).addTo(ta.map);
    if(!g.cum){g.cum=[0];for(let i=1;i<tr.length;i++)g.cum.push(g.cum[i-1]+haversine(ptOf(tr[i-1]),ptOf(tr[i])))}
  }
  if(s.end&&g.trailEnd)return;g.trailEnd=!!s.end;
  const k=s.end?tr.length:s.i,at=naRua(s.lat,s.lon,s.head===null?NaN:s.head,g.memo)||[s.lat,s.lon],pts=tr.slice(0,k).map((p,i)=>pontoNaRua(tr,i));pts.push(at); // pontos já passados + onde ele está agora
  const over=[];for(let i=1,open=false;i<pts.length;i++){const bad=!!tr[Math.min(i,tr.length-1)][4];if(bad){if(!open)over.push([pts[i-1]]);over[over.length-1].push(pts[i])}open=bad}
  g.trail.setLatLngs(pts);g.trailOver.setLatLngs(over);
  g.gone=g.cum[k-1]+haversine(ptOf(tr[k-1]),{lat:at[0],lon:at[1]});
}
function orderTrails(){ // quem andou menos fica por cima: logo atrás de cada carro aparece a cor dele
  const order=ta.ghosts.filter(g=>g.trail).sort((a,b)=>b.gone-a.gone),key=order.map(g=>g.run.id).join();
  if(key===ta.trailOrder)return;ta.trailOrder=key;
  for(const g of order){g.trail.bringToFront();g.trailOver.bringToFront()} // as listras ficam só sobre a cor de quem excedeu
}
function ghostMarker(g,rank){
  const L=window.L;const el=document.createElement('div');el.className=g.chefe?'gh chefe':'gh';el.classList.toggle('secreto',ghostCar(g.run,g.color).m>=SEC);el.style.setProperty('--gc',g.color);
  el.innerHTML=`<div class="gh-car">${ghostSvg(g.run,g.color)}</div><div class="gh-tag"></div>`;
  g.mk=L.marker([g.track[0][0],g.track[0][1]],{icon:L.divIcon({className:'gh-icon',html:el,iconSize:[60,60],iconAnchor:[30,30]}),interactive:false,keyboard:false,zIndexOffset:(TOP_N-rank)*100}).addTo(ta.map);g.el=el;
}
function placeGhostLabels(){ // cada nome num lugar livre (sem cobrir carro, nome ou você): abaixo do carro, depois acima, cada vez mais longe
  const at=ll=>ta.map.latLngToContainerPoint(ll),used=[];
  for(const g of ta.ghosts)if(g.mk){const c=at(g.mk.getLatLng());used.push({x:c.x,y:c.y,w:24,h:40})}
  if(ta.lastFix){const c=at([ta.lastFix.lat,ta.lastFix.lon]);used.push({x:c.x,y:c.y,w:28,h:50},{x:c.x,y:c.y-38,w:44,h:16})}
  // nomes também desviam do resumo no canto (posições de layout, válidas com a tela girada)
  const off=el=>{let x=0,y=0;for(;el;el=el.offsetParent){x+=el.offsetLeft;y+=el.offsetTop}return{x,y}},m=off(ta.map.getContainer());
  for(const el of $('#taGhosts').children){const o=off(el),w=el.offsetWidth,h=el.offsetHeight;used.push({x:o.x-m.x+w/2,y:o.y-m.y+h/2,w,h})}
  for(const g of ta.ghosts){
    if(!g.mk)continue;const px=ta.map.latLngToContainerPoint(g.mk.getLatLng()),t=g.el.querySelector('.gh-tag');
    const txt=(g.mark?g.mark+' ':'')+g.tag+(g.over?` · ⚠ ${g.kmh}/${g.lim}`:'');if(t.textContent!==txt)t.textContent=txt;
    g.el.classList.toggle('speeding',!!g.over);
    const w=Math.max(t.offsetWidth,txt.length*5.6+14)+2,free=o=>!used.some(u=>Math.abs(u.x-px.x)<(u.w+w)/2&&Math.abs(u.y-(px.y+o))<(u.h+16)/2);let dy=28;
    for(let k=0;k<40;k++){const o=(k%2?-1:1)*(28+Math.floor(k/2)*8);if(free(o)){dy=o;break}}
    if(g.ly&&Math.abs(g.ly)<=Math.abs(dy)+16&&free(g.ly))dy=g.ly;g.ly=dy; // evita o nome ficar pulando de lugar
    used.push({x:px.x,y:px.y+dy,w,h:14});g.el.style.setProperty('--ly',dy+'px');
  }
}
function ghostTick(){
  if(ta.state!=='running')return;
  drawPista();
  if(!ta.ghosts.length)return;
  const now=Date.now(),t=(now-ta.startAt)/1000,look=now-(ta.ghostLook||0)>1000;if(look)ta.ghostLook=now;
  const tf=t-(ta.lastFix&&ta.lastFix.ts?Math.max(0,Math.min(2,(now-ta.lastFix.ts)/1000)):0); // instante da leitura do GPS, para comparar tempos com menos erro
  ta.ghosts.forEach((g,rank)=>{
    const s=ghostState(g.track,t);let lim=s.lim;
    if(!lim&&look){const ways=roadsAt(roadKey(s.lat,s.lon)),w=ways&&nearestRoad(ways,s,s.head===null?NaN:s.head);g.roadLim=w?roadLimit(w).value:0} // viagem antiga, sem limite gravado: usa as ruas já baixadas
    lim=lim||g.roadLim||0;g.over=!s.end&&lim>0&&s.kmh>overAt(lim)+1;g.done=!!s.end;g.kmh=Math.round(s.kmh);g.lim=lim;
    if(look&&ta.lastFix){const near=distToTrack(g.track,ta.lastFix,g.idx-4,g.idx+80);if(near.d<=120){g.idx=near.i;g.delta=tf-near.t}else{const all=distToTrack(g.track,ta.lastFix);if(all.d<=60){g.idx=all.i;g.delta=tf-all.t}else g.delta=null}}
    if(!ta.map)return;
    if(!g.mk)ghostMarker(g,rank);
    g.mk.setLatLng(naRua(s.lat,s.lon,s.head===null?NaN:s.head,g.memo||(g.memo={}))||[s.lat,s.lon]);if(s.head!==null)g.el.querySelector('.gh-car').style.transform=`rotate(${s.head}deg)`;
    g.el.classList.toggle('done',g.done);const anda=ta.state==='running'&&!g.done;window.GFCars.boost(g.el,anda?s.kmh:NaN,g.run.car?window.GFCars.boostCor(g.run.car.m):g.color);
    carFx(g.fx&&g.fx.el===g.el?g.fx:(g.fx={el:g.el}),g.el,s.kmh,t,anda);
    ghostTrail(g,s);
  });
  if(ta.map){orderTrails();placeGhostLabels()}
  if(look){raceTick();renderGhostInfo();overviewUi();overviewFit()}
}
function renderGhostInfo(){
  const box=$('#taGhosts'),info=$('#taGhostInfo');if(!box)return;
  if(info){
    const r=ta.ghosts[0]&&ta.ghosts[0].run,pi=ta.pistaId&&pistaById(ta.pistaId),idle=ta.state==='idle';
    const d=pi?startDistance(pi):null,far=d!==null&&d>200?` · largada a ${fmtDist(d)}`:'';
  const fb=$('#taFineBtn'),ms=shop().multas,na=abertas().length;const tem=temSelo();fb.hidden=!idle;fb.querySelector('span').textContent=na?`Multas (${na} a pagar)`:!tem?'Selo perdido':ms.length?'Selo e multas':'Bom Condutor';fb.classList.toggle('devendo',na>0||!tem);fb.classList.toggle('sem-selo',!tem);if(!fb.querySelector('.selo-ic'))fb.insertAdjacentHTML('afterbegin','<img class="selo-ic" src="fx/selo.webp" alt="">');
    const pb=$('#taPistaBtn');if(pb){pb.hidden=!(idle&&pistas().length&&!ta.champ);pb.querySelector('span').textContent=pi?`Pista: ${pi.name}${far}`:'Escolher pista';pb.classList.toggle('on',!!pi)}
    let h;
    if(ta.champ)h=`${esc(cupTitle(ta.champ))} · ${ta.ghosts.length} adversários${esc(far)}`;
    else if(!ta.ghostsOn)h='Fantasmas desligados.';
    else if(chefeAtivo()&&idle){const b=chefeAtivo();h=`<button type="button" id="taBossBtn">⚔ Desafio${ta.bossRota?' na rota':''}: ${esc(b.name)} em ${fmtDur(b.run.durationMs)}, sem excesso · <u>sair</u></button>`}
    else if(r&&ta.state!=='running')h=`<button type="button" id="taBoardBtn">${ta.ghosts.length} fantasma(s): ${pi?esc(pi.name):esc(r.from)+' → '+esc(r.to)} · <u>ver Top 10</u></button>`;
    else h=esc(r?`${ta.ghosts.length} fantasma(s): ${r.from} → ${r.to}`:pi?'Fantasmas: a pista ainda não tem tempo com percurso.':'Fantasmas: escolha uma pista para vê-los.');
    if(idle&&pi&&!ta.champ&&!ta.boss&&chefeDe(pi.id))h+=` <button type="button" id="taBossBtn">⚔ <u>Desafiar ${esc(chefeDe(pi.id).name)}</u></button>`;
    info.innerHTML=h;
  }
  if(ta.state!=='running'||!ta.ghosts.length){box.hidden=true;box.innerHTML='';return}
  box.hidden=false;
  // resumo legível dirigindo: sua posição, o 1º, quem está logo à frente e logo atrás (os 10 aparecem no mapa)
  const n=ta.ghosts.length,known=ta.ghosts.filter(g=>g.delta!==null&&g.delta!==undefined),mine=known.length?1+known.filter(g=>g.delta>0).length:null;
  let show=ta.ghosts.slice(0,3);
  if(n>3&&known.length){const ahead=known.filter(g=>g.delta>0).sort((a,b)=>a.delta-b.delta)[0],behind=known.filter(g=>g.delta<=0).sort((a,b)=>b.delta-a.delta)[0];show=ta.ghosts.filter((g,i)=>!i||g===ahead||g===behind)}
  const chip=g=>{const d=g.delta,cls=d===null?'':d<=0?'ahead':'behind';return `<div class="gh-chip ${g.over?'over':''}" style="--gc:${g.color}"><i></i><span>${g.mark?`<u class="${g.mark==='★'?'ok':'bad'}">${g.mark}</u> `:''}${esc(g.tag)}</span><b class="${cls}">${g.done&&d===null?'CHEGOU':d===null?'--':esc(fmtDiff(d*1000).replace('−','-'))}</b>${g.over?'<em>⚠</em>':''}</div>`};
  box.innerHTML=chip(show[0])+(n>1?`<div class="gh-more"><div class="gh-chip pos"><b>Você: ${mine?mine+'º':'--'} de ${n+1}</b></div>${show.slice(1).map(chip).join('')}</div>`:'');
}
function idlePosition(){ // posição antes da largada: centraliza o mapa, mostra o limite e escolhe os fantasmas
  if(!('geolocation' in navigator))return;
  try{navigator.geolocation.getCurrentPosition(p=>{if(ta.state!=='idle'||$('#timeAttack').hidden)return;const f={lat:p.coords.latitude,lon:p.coords.longitude};ta.lastFix=f;taMapFix(f);if(p.coords.accuracy<=100)limitOnFix(f);if(ta.limitOnline)prefetchPacks(f.lat,f.lon);evalGhosts(f);updateGauge()},()=>{},{enableHighAccuracy:true,timeout:12000,maximumAge:0})}catch(e){}
}
function updateRoadSign(){
  const el=$('#taRoad');if(!el)return;const lim=currentLimit();
  el.querySelector('b').textContent=lim?String(lim.value):'--';el.classList.toggle('none',!lim);
  el.querySelector('small').textContent=lim?((ta.limit.auto&&lim.src!=='manual'&&ta.limit.auto.name)||({manual:'definido por você',radar:'limite do radar'}[lim.src]||'')):(ta.limitOnline&&ta.limit.status==='erro'&&ROAD.err)||limitStatusText().toLowerCase();
  el.querySelector('em').hidden=!(lim&&lim.src==='ctb');
  el.classList.toggle('over',$('#taGauge').classList.contains('over'));
  // sem o mapa não há placa no canto: o nome da via vai para o cabeçalho antes da largada
  if(ta.state==='idle'){const v=activeVehicle(),via=!ta.useMap&&lim&&lim.src!=='manual'&&ta.limit.auto&&ta.limit.auto.name;$('#taVehicle').textContent=[v&&v.name,via].filter(Boolean).join(' · ')}
}

// --- trilha gravada sobre o mapa (usa internet; sem conexão fica o desenho) ---
const OVER_RED='#e10f1f';
let trackMaps=[];
function purgeTrackMaps(){trackMaps=trackMaps.filter(t=>{if(t.el.isConnected&&t.el.getClientRects().length)return true;try{t.map.remove()}catch(e){}return false})}
function trackSpeeds(pts){
  const sp=[];for(let i=1;i<pts.length;i++){const dt=pts[i][2]-pts[i-1][2],d=haversine({lat:pts[i-1][0],lon:pts[i-1][1]},{lat:pts[i][0],lon:pts[i][1]});sp.push(dt>0?Math.min(d/dt*3.6,250):NaN)}
  const v=sp.filter(Number.isFinite).sort((a,b)=>a-b),lo=v.length?v[Math.floor(v.length*.05)]:0,hi=v.length?v[Math.max(0,Math.ceil(v.length*.95)-1)]:0;
  return {sp,lo,hi,col:x=>(!Number.isFinite(x)||hi-lo<3)?'hsl(210,85%,48%)':`hsl(${Math.round(215-Math.max(0,Math.min(1,(x-lo)/(hi-lo)))*85)},85%,40%)`};
}
const trackView=(track,o)=>track.length>1?`<div class="track-view"><div class="track-map" hidden><div class="track-map-el" role="img" aria-label="Mapa da trilha"></div><div class="track-map-c">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · OpenFreeMap</div></div>${trackSvg(track,o)}${overList(track,o)}<p class="muted track-note" role="status">Carregando o mapa…</p></div>`:'';
async function mountTrackMap(root,track,o={}){
  const box=root&&root.querySelector('.track-map'),note=root&&root.querySelector('.track-note');if(!box||track.length<2)return;
  const off=msg=>{note.textContent=msg};
  if(navigator.onLine===false){off('Sem internet: mostrando só a trilha.');return}
  try{await loadLeaflet()}catch(e){off('Não foi possível carregar o mapa: mostrando só a trilha.');return}
  if(!root.isConnected)return;purgeTrackMaps();
  const L=window.L,el=box.querySelector('.track-map-el');box.hidden=false;
  const m=L.map(el,{zoomControl:true,attributionControl:false,preferCanvas:true,scrollWheelZoom:false,zoomSnap:.5}),ll=track.map(p=>[p[0],p[1]]);
  m.fitBounds(L.latLngBounds(ll),{padding:[28,28],maxZoom:17,animate:false});
  let okN=0,bad=0;
  window.GFMap.add(L,m,{night:nightNow(),onLoad:()=>{if(!okN++){root.classList.add('with-map');off('')}},onError:()=>{if(++bad>=3&&!okN){box.hidden=true;off('Sem imagens do mapa agora: mostrando só a trilha.');setTimeout(purgeTrackMaps,0)}}});
  L.polyline(ll,{color:'#fff',weight:10,opacity:.9}).addTo(m);
  const s=trackSpeeds(track);s.sp.forEach((v,i)=>L.polyline([ll[i],ll[i+1]],{color:s.col(v),weight:6,opacity:1,interactive:false}).addTo(m));
  if(o.over){
    const seg=[];for(let i=1;i<track.length;i++)if(track[i][4])seg.push([ll[i-1],ll[i]]);
    seg.forEach(x=>L.polyline(x,{color:'#111',weight:14,opacity:1,interactive:false}).addTo(m));seg.forEach(x=>L.polyline(x,{color:OVER_RED,weight:8,opacity:1,interactive:false}).addTo(m));
    overStretches(track).slice(0,20).forEach((c,i)=>{const mid=ll[Math.floor((c.a+c.b+1)/2)];L.marker(mid,{icon:L.divIcon({className:'gh-icon',html:`<div class="over-pin"><b>${i+1}</b>⚠ ${c.peak}</div>`,iconSize:[0,0]}),interactive:false,keyboard:false}).addTo(m)});
  }
  [[ll[0],'#12b76a'],[ll[ll.length-1],'#111827']].forEach(([p,c])=>L.circleMarker(p,{radius:8,color:'#fff',weight:3,fillColor:c,fillOpacity:1,interactive:false}).addTo(m));
  trackMaps.push({el,map:m});
}
function toggleRunTrack(btn){
  const row=btn.closest('.setting-row'),nx=row.nextElementSibling;
  if(nx&&nx.classList.contains('track-box')){nx.remove();purgeTrackMaps();btn.textContent='Ver trilha';return}
  const r=timedRuns().find(x=>x.id===btn.dataset.runTrack);if(!r)return;
  row.insertAdjacentHTML('afterend','<div class="track-box">'+trackView(runTrack(r),trackOpts(r))+'</div>');btn.textContent='Fechar trilha';
  mountTrackMap(row.nextElementSibling.querySelector('.track-view'),runTrack(r),trackOpts(r));
}

// --- replay (4.9.0): assiste corridas gravadas em 1x a 4x. Só lê os dados salvos; não mexe no cronômetro nem grava nada ---
const RP_SPEEDS=[1,2,3,4];
const RP={id:null};
const canReplay=r=>!!(r&&r.trk&&runTrack(r).length>1);
const rpClock=s=>fmtDur(Math.floor(s)*1000);
async function openReplay(id){
  const run=timedRuns().find(r=>r.id===id);if(!canReplay(run))return;
  closeReplay();
  const track=runTrack(run),k=routeKey(run.from,run.to),el=document.createElement('div');
  el.id='replay';el.className='rp';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Replay da corrida');
  const others=topRuns(k).filter(r=>r.id!==run.id&&canReplay(r)).slice(0,TOP_N-1);
  el.innerHTML=`<header class="rp-head"><div><b>Replay</b> ${esc(run.from)} → ${esc(run.to)}<small>${esc(run.player||'SEM NOME')} · ${fmtDate(runDate(run))} · ${fmtDur(run.durationMs)}</small></div><button type="button" class="btn small" data-rp-close>Fechar</button></header>
  <div class="rp-mapbox"><div class="rp-map" role="img" aria-label="Mapa do replay"></div><div class="rp-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · OpenFreeMap</div><div class="rp-hud"><span class="rp-time"></span><span class="rp-speed"></span></div></div>
  <div class="rp-bar"><input type="range" class="rp-seek" min="0" max="1000" value="0" step="1" aria-label="Posição do replay">
  <div class="rp-row"><button type="button" class="btn small primary" data-rp-play></button><button type="button" class="btn small" data-rp-restart>Do início</button><span class="rp-rates" role="group" aria-label="Velocidade do replay">${RP_SPEEDS.map(v=>`<button type="button" class="btn small" data-rp-rate="${v}" aria-pressed="${v===1}">${v}x</button>`).join('')}</span></div>
  ${others.length?`<label class="rp-others"><input type="checkbox" data-rp-others checked> Mostrar os outros ${others.length} tempo(s) deste trajeto</label>`:''}</div>`;
  document.body.appendChild(el);document.body.classList.add('rp-open');
  Object.assign(RP,{id,el,run,track,t:0,rate:1,playing:false,last:0,raf:0,map:null,cars:[],total:Math.max(run.durationMs/1000,track[track.length-1][2])});
  el.addEventListener('click',e=>{
    if(e.target.closest('[data-rp-close]'))return closeReplay();
    if(e.target.closest('[data-rp-play]'))return rpPlay(!RP.playing);
    if(e.target.closest('[data-rp-restart]')){rpSeek(0);return rpPlay(true)}
    const b=e.target.closest('[data-rp-rate]');if(b){RP.rate=Number(b.dataset.rpRate);el.querySelectorAll('[data-rp-rate]').forEach(x=>x.setAttribute('aria-pressed',x===b))}
  });
  el.querySelector('.rp-seek').addEventListener('input',e=>rpSeek(e.target.value/1000*RP.total));
  el.querySelector('[data-rp-others]')?.addEventListener('change',e=>{RP.cars.forEach(c=>{if(!c.main){e.target.checked?c.mk.addTo(RP.map):c.mk.remove()}});rpDraw()});
  rpButtons();el.querySelector('[data-rp-play]').focus({preventScroll:true});
  try{await loadLeaflet()}catch(e){if(RP.el===el){closeReplay();notify('Não foi possível abrir o mapa do replay.')}return}
  if(RP.el!==el)return; // fechado enquanto o mapa carregava
  const L=window.L,ll=track.map(p=>[p[0],p[1]]),m=L.map(el.querySelector('.rp-map'),{zoomControl:true,attributionControl:false,preferCanvas:true,zoomSnap:.5});
  RP.map=m;m.fitBounds(L.latLngBounds(ll),{padding:[30,30],maxZoom:17,animate:false});
  RP.base=window.GFMap.add(L,m,{night:nightNow()});el.dataset.light=nightNow()?'night':'day';
  L.polyline(ll,{color:'#fff',weight:9,opacity:.75,interactive:false}).addTo(m);
  RP.done=L.polyline([],{color:'#1570ef',weight:6,interactive:false}).addTo(m);RP.over=L.polyline([],{color:OVER_RED,weight:6,interactive:false}).addTo(m);
  [[ll[0],'#12b76a'],[ll[ll.length-1],'#111827']].forEach(([p,c])=>L.circleMarker(p,{radius:7,color:'#fff',weight:3,fillColor:c,fillOpacity:1,interactive:false}).addTo(m));
  const car=(r,tr,color,tag,main,z)=>{const d=document.createElement('div'),c=main?r.car||prefCar():ghostCar(r,color);d.className='gh'+(main?' me':'')+(c.m>=SEC?' secreto':'');d.style.setProperty('--gc',color);d.innerHTML=`<div class="gh-car">${main?carSvg(c):ghostSvg(r,color)}</div><div class="gh-tag"></div>`;d.querySelector('.gh-tag').textContent=tag;
    const mk=L.marker([tr[0][0],tr[0][1]],{icon:L.divIcon({className:'gh-icon',html:d,iconSize:[60,60],iconAnchor:[30,30]}),interactive:false,keyboard:false,zIndexOffset:z}).addTo(m);return {tr,d,mk,main,boost:!main&&!r.car?color:window.GFCars.boostCor(c.m)}};
  RP.cars=others.map((r,i)=>car(r,runTrack(r),GHOST_COLORS[i],r.player||'SEM NOME',false,100+i));
  RP.cars.push(car(run,track,carColor(run.car||prefCar()),run.player||'ESTE TEMPO',true,1000));
  if(el.querySelector('[data-rp-others]')&&!el.querySelector('[data-rp-others]').checked)RP.cars.forEach(c=>{if(!c.main)c.mk.remove()});
  window.GFReplay?.montar(RP,{noite:nightNow,notify,minhaMusica:()=>{if(MU.cur)musicToggle();else notify('Escolha primeiro uma música no botão de música do cronômetro.')}});
  if(RP.cars.length){const eu=RP.cars[RP.cars.length-1];window.GFJogo?.veste?.(eu.d,run.look||{},0)}
  rpDraw();rpPlay(true);
}
function rpButtons(){const b=RP.el?.querySelector('[data-rp-play]');if(b)b.textContent=RP.playing?'Pausar':'Tocar'}
// a tela não apaga enquanto o replay toca
async function rpAwake(on){try{if(!on){RP.wake?.release();RP.wake=null}else if('wakeLock' in navigator&&!RP.wake){const w=await navigator.wakeLock.request('screen');if(!RP.playing)return w.release();RP.wake=w;w.addEventListener('release',()=>{if(RP.wake===w)RP.wake=null})}}catch(e){}}
function rpPlay(on){
  if(!RP.el||!RP.map)return;
  if(on&&RP.t>=RP.total)RP.t=0;
  RP.playing=on;cancelAnimationFrame(RP.raf);rpButtons();rpAwake(on);RP.el.classList.toggle('rp-playing',!!on);
  if(on){RP.last=0;RP.raf=requestAnimationFrame(rpFrame)}
}
function rpFrame(now){
  if(!RP.playing)return;
  // passo limitado: voltar de outra aba não faz o replay saltar
  if(RP.last)RP.t=Math.min(RP.total,RP.t+Math.min(.1,(now-RP.last)/1000)*RP.rate);
  RP.last=now;rpDraw();
  if(RP.t>=RP.total){RP.playing=false;rpButtons();rpAwake(false);return}
  RP.raf=requestAnimationFrame(rpFrame);
}
function rpSeek(t){if(!RP.el)return;RP.t=Math.max(0,Math.min(RP.total,t));rpDraw()}
function rpDraw(){
  if(!RP.map)return;const t=RP.t,tr=RP.track;let me=null;
  for(const c of RP.cars){const s=ghostState(c.tr,t);c.mk.setLatLng([s.lat,s.lon]);if(s.head!==null)c.d.querySelector('.gh-car').style.transform=`rotate(${s.head}deg)`;c.d.classList.toggle('done',!c.main&&!!s.end);window.GFCars.boost(c.d,s.kmh,c.boost);carFx(c.fx||(c.fx={}),c.d,s.kmh,t);if(c.main)me=s}
  if(!me)return;
  window.GFReplay?.quadro(RP,me,RP.cars[RP.cars.length-1].d);
  const k=me.end?tr.length:me.i;
  // SAFE-4.64.0: no 3D, a linha percorrida só muda ao passar por um ponto da trilha (refazer a linha a cada quadro derrubava os quadros do 3D)
  if(!RP.em3d||RP.doneK!==k||RP.done3d!==RP.em3d){
    RP.doneK=k;RP.done3d=!!RP.em3d;const pts=tr.slice(0,k).map(p=>[p[0],p[1]]);if(!RP.em3d||pts.length<2)pts.push([me.lat,me.lon]);
    const over=[];for(let i=1,open=false;i<pts.length;i++){const bad=!!tr[Math.min(i,tr.length-1)][4];if(bad){if(!open)over.push([pts[i-1]]);over[over.length-1].push(pts[i])}open=bad}
    RP.done.setLatLngs(pts);RP.over.setLatLngs(over);
  }
  const kmh=Math.round(me.kmh),bad=!me.end&&!!tr[Math.min(me.i,tr.length-1)][4],sp=RP.el.querySelector('.rp-speed');
  sp.textContent=`${kmh} km/h${me.lim?` · limite ${me.lim}`:''}${bad?' · ⚠ acima':''}`;sp.classList.toggle('bad',bad);
  RP.el.querySelector('.rp-time').textContent=`${rpClock(t)} / ${rpClock(RP.total)}`;
  RP.el.querySelector('.rp-seek').value=Math.round(t/RP.total*1000);
  // sem o módulo de replay, o mapa acompanha o carro
  if(!window.GFReplay&&RP.playing){const size=RP.map.getSize(),p=RP.map.latLngToContainerPoint([me.lat,me.lon]);if(p.x<size.x*.25||p.x>size.x*.75||p.y<size.y*.25||p.y>size.y*.75)RP.map.panTo([me.lat,me.lon],{animate:false})}
}
function closeReplay(){
  if(!RP.el)return;window.GFReplay?.fechar();rpAwake(false);cancelAnimationFrame(RP.raf);if(RP.map){try{RP.map.remove()}catch(e){}}
  RP.el.remove();document.body.classList.remove('rp-open');Object.assign(RP,{id:null,el:null,map:null,cars:[],playing:false});
}

// --- rota definida (4.9.0): você marca o caminho até um endereço; o traçado é calculado no aparelho com as ruas do app ---
const RT={el:null,map:null,pts:[],legs:[],line:null,marks:[],graph:null,busy:false};
const NAV={r:null,line:null,end:null,off:0,state:'',left:0};
const RT_SPEED={motorway:90,trunk:80,primary:60,secondary:50,tertiary:45};
const rtM=(a,b)=>Math.hypot((b[0]-a[0])*110540,(b[1]-a[1])*111320*Math.cos(a[0]*Math.PI/180));
const rtList=()=>data.routes=Array.isArray(data.routes)?data.routes:[];
async function rtGraph(pts,max=24){ // junta as ruas dos blocos que cobrem os pontos marcados
  const ix=await packIndex();if(!ix)throw new Error('As ruas do app não estão disponíveis agora.');
  const la=pts.map(p=>p[0]),lo=pts.map(p=>p[1]),[x1,y1]=tileXY(Math.max(...la)+.03,Math.min(...lo)-.03,12),[x2,y2]=tileXY(Math.min(...la)-.03,Math.max(...lo)+.03,12),names=[];
  for(let x=x1;x<=x2;x++)for(let y=y1;y<=y2;y++)if(ix.has(x+'-'+y))names.push(x+'-'+y);
  if(!names.length)throw new Error('Sem ruas gravadas nesta área.');
  if(names.length>max)throw new Error('Trecho longo demais: marque pontos mais próximos ou divida a rota.');
  const key=names.join();if(RT.graph&&RT.graph.key===key)return RT.graph;
  const nodes=new Map(),seen=new Set();
  const node=(a,b)=>{const k=Math.round(a*1e5)+','+Math.round(b*1e5);let n=nodes.get(k);if(!n)nodes.set(k,n={p:[a,b],e:[],v:new Map()});return n};
  const proib=await rtProibicoes();
  for(const name of names){
    if(!PACK.mem.has(name))await loadPack(name);
    for(const list of PACK.mem.get(name).values())for(const w of list){
      if(seen.has(w))continue;seen.add(w);
      const v=(RT_SPEED[String(w.t.highway).replace('_link','')]||30)/3.6,one=w.t.oneway==='yes';
      for(let i=2;i<w.g.length;i+=2){const a=node(w.g[i-2],w.g[i-1]),b=node(w.g[i],w.g[i+1]),d=rtM(a.p,b.p);a.e.push([b,d/v]);if(!one)b.e.push([a,d/v]);a.v.set(b,w.t.name||'');b.v.set(a,w.t.name||'')}
    }
  }
  for(const [k,n] of nodes)if(proib[k])n.x=proib[k];
  return RT.graph={key,nodes:[...nodes.values()]};
}
function rtSnap(g,p){let best=null,bd=400;for(const n of g.nodes){if(Math.abs(n.p[0]-p[0])>.004)continue;const d=rtM(p,n.p);if(d<bd){bd=d;best=n}}return best}
// conversões proibidas (vias/proib.json, gerado junto com as ruas): vão para o aparelho e são lidas só na hora de traçar
let proibP=null;
const rtProibicoes=()=>proibP||(proibP=packFile('proib').then(r=>r.json()).then(j=>j.p||{}).catch(()=>{proibP=null;return {}}));
const rtRumo=(a,b)=>Math.atan2(b.p[0]-a.p[0],(b.p[1]-a.p[1])*Math.cos(a.p[0]*Math.PI/180))*180/Math.PI;
const rtAng=(a,b)=>Math.abs(((a-b)%360+540)%360-180);
// n.x: pares [rumo de chegada, rumo proibido]. Vale quando se chega por aquele lado e a saída é a rua que aponta para o rumo proibido
function rtProibido(p,n,q){
  if(!p||!n.x)return false;const i=rtRumo(p,n),o=rtRumo(n,q);
  for(let k=0;k<n.x.length;k+=2){if(rtAng(i,n.x[k])>35)continue;const d=rtAng(o,n.x[k+1]);if(d<35&&n.e.every(([m])=>rtAng(rtRumo(n,m),n.x[k+1])>=d))return true}
  return false;
}
// meia-volta: quase 180° num cruzamento. Não se faz numa conversão; só quando não há nenhum outro caminho
function rtBico(p,n,q){
  if(!p||n.v.size<3)return false;const k=Math.cos(n.p[0]*Math.PI/180),ax=(n.p[1]-p.p[1])*k,ay=n.p[0]-p.p[0],bx=(q.p[1]-n.p[1])*k,by=q.p[0]-n.p[0],t=Math.hypot(ax,ay)*Math.hypot(bx,by);
  return t>0&&(ax*bx+ay*by)/t<-.9; // mais de 154°
}
// A*: menor tempo, respeitando mão única, conversões proibidas e sem meia-volta. O estado é (nó, de onde veio), porque o que se pode fazer depende da chegada.
// inicios: [{n,p,c}] estados de partida; fins: nó -> [{b,c}] trechos em que o destino fica (anda-se de n rumo a b por mais c segundos)
function rtBusca(inicios,fins,alvo,nivel){
  const heap=[],h=n=>rtM(n.p,alvo)/25,cost=new Map();
  const push=x=>{let i=heap.push(x)-1;while(i){const j=(i-1)>>1;if(heap[j][0]<=heap[i][0])break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[i][0]<=heap[k][0])break;[heap[i],heap[k]]=[heap[k],heap[i]];i=k}}return top};
  for(const x of inicios)push([x.c+h(x.n),x.c,{n:x.n,p:x.p,de:null,ini:x}]);
  while(heap.length){
    const [,c,st]=pop();if(st.fim)return st;
    const n=st.n;if(st.p&&cost.has(n)&&c>cost.get(n).get(st.p))continue;
    for(const f of fins.get(n)||[])if(!(nivel<1&&f.b===st.p)&&!(nivel<2&&f.b&&rtProibido(st.p,n,f.b)))push([c+f.c,c+f.c,{fim:f,de:st}]);
    for(const [m,w] of n.e){
      if(nivel<1&&(m===st.p||rtBico(st.p,n,m)))continue; // nem voltar pela mesma rua: o app não manda entrar numa ponta só para virar
      if(nivel<2&&rtProibido(st.p,n,m))continue;
      // conversão em cruzamento custa tempo (a da esquerda mais): evita o ziguezague que "economiza" poucos metros
      let custo=w;if(st.p&&n.v.size>2){const g=((rtRumo(n,m)-rtRumo(st.p,n))%360+540)%360-180;if(Math.abs(g)>45)custo+=g>0?9:5}
      let por=cost.get(m);if(!por)cost.set(m,por=new Map());const nc=c+custo;if(por.has(n)&&nc>=por.get(n))continue;
      por.set(n,nc);push([nc+h(m),nc,{n:m,p:n,de:st}]);
    }
  }
  // sem caminho: primeiro libera a meia-volta; só em último caso ignora as proibições (o mapa pode estar errado naquele ponto)
  return nivel<2?rtBusca(inicios,fins,alvo,nivel+1):null;
}
const rtTrilha=st=>{const out=[];for(let q=st;q;q=q.de)out.push(q.n.p);return out.reverse()};
function rtPath(a,b,nivel=0){const st=rtBusca([{n:a,p:null,c:0}],new Map([[b,[{b:null,c:0}]]]),b.p,nivel);return st&&rtTrilha(st.de)}
// trechos de rua junto de um ponto (cada mão é um trecho): quanto do trecho já passou (t), a distância (d) e o ponto no eixo (q)
function rtTrechos(g,p,raio=300,folga=25){
  const out=[],kx=111320*Math.cos(p[0]*Math.PI/180),ky=110540;
  for(const n of g.nodes){if(Math.abs(n.p[0]-p[0])>.008||Math.abs(n.p[1]-p[1])>.008)continue;
    for(const [m,w] of n.e){const ax=(n.p[1]-p[1])*kx,ay=(n.p[0]-p[0])*ky,dx=(m.p[1]-n.p[1])*kx,dy=(m.p[0]-n.p[0])*ky,q=dx*dx+dy*dy;
      const t=q?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/q)):0,d=Math.hypot(ax+dx*t,ay+dy*t);
      if(d<=raio)out.push({a:n,b:m,w,t,d,q:[n.p[0]+(m.p[0]-n.p[0])*t,n.p[1]+(m.p[1]-n.p[1])*t]})}}
  out.sort((a,b)=>a.d-b.d);return out.filter(x=>x.d<=out[0].d+folga).slice(0,12);
}
// caminho mais rápido entre dois pontos quaisquer. head (graus da bússola, se o carro anda) desencoraja sair para trás
function rtRota(g,de,para,head){
  const ida=rtTrechos(g,de),fim=rtTrechos(g,para,300,6);if(!ida.length||!fim.length)return null; // folga pequena no fim: o destino é o que foi pedido
  const inicios=ida.map(x=>({n:x.b,p:x.a,q:x.q,c:(1-x.t)*x.w+x.d/4+(Number.isFinite(head)&&rtAng(90-head,rtRumo(x.a,x.b))>100?90:0)})),fins=new Map();
  for(const x of fim){if(!fins.has(x.a))fins.set(x.a,[]);fins.get(x.a).push({b:x.b,q:x.q,c:x.t*x.w+x.d})}
  const st=rtBusca(inicios,fins,para,0);if(!st)return null;
  let q=st.de;while(q.de)q=q.de;
  const nos=rtTrilha(st.de);return [q.ini.q,...nos,st.fim.q].filter((v,i,a)=>!i||rtM(v,a[i-1])>.5);
}
const rtLine=()=>RT.legs.flat();
const rtKm=line=>line.reduce((s,p,i)=>i?s+rtM(line[i-1],p):0,0)/1000;
function rtStatus(msg){const el=RT.el&&RT.el.querySelector('[data-rt-status]');if(el)el.textContent=msg}
function rtDraw(){
  if(!RT.map)return;const L=window.L;RT.line.setLatLngs(rtLine());RT.marks.forEach(m=>m.remove());
  RT.marks=RT.pts.map((p,i)=>L.circleMarker(p,{radius:i&&i<RT.pts.length-1?6:9,color:'#fff',weight:3,fillColor:!i?'#12b76a':i===RT.pts.length-1?'#ff2d55':'#ffb020',fillOpacity:1,interactive:false}).addTo(RT.map));
  rtStatus(RT.pts.length<2?(RT.pts.length?'Toque no destino. Toque em pontos no meio para forçar o caminho.':'Toque no ponto de partida.'):`${fmtKm(Math.round(rtKm(rtLine())*10)/10)} km · ${RT.pts.length-2} ponto(s) no meio`);
  RT.el.querySelector('[data-rt-save]').disabled=!RT.legs.length;RT.el.querySelector('[data-rt-undo]').disabled=!RT.pts.length;
}
async function rtAdd(p){
  if(RT.busy||!RT.el)return;RT.busy=true;const el=RT.el;
  try{
    if(!RT.pts.length){const g=await rtGraph([p]),n=rtSnap(g,p);if(!n)throw new Error('Não há rua perto desse ponto.');if(RT.el===el)RT.pts.push(n.p)}
    else{
      rtStatus('Calculando…');const a=RT.pts[RT.pts.length-1],g=await rtGraph([a,p]),s=rtSnap(g,a),d=rtSnap(g,p);
      if(!s||!d)throw new Error('Não há rua perto desse ponto.');
      const path=rtPath(s,d);if(!path)throw new Error('Não achei caminho até aí. Marque um ponto intermediário.');
      if(RT.el===el){RT.pts.push(d.p);RT.legs.push(path)}
    }
    if(RT.el===el)rtDraw();
  }catch(e){if(RT.el===el){rtDraw();rtStatus(e.message||'Não foi possível calcular.')}}
  RT.busy=false;
}
// rota pelo endereço: a rua é procurada no índice gravado no app (vias/nomes.json); nada é enviado para fora
const ADDR={ix:null,hits:[],busy:false};
const addrNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const ADDR_ABBR={r:'rua',av:'avenida',al:'alameda',tv:'travessa',trav:'travessa',pc:'praca',pca:'praca',rod:'rodovia',est:'estrada',dr:'doutor',prof:'professor',eng:'engenheiro',cel:'coronel',sen:'senador',pres:'presidente',pe:'padre',sto:'santo',sta:'santa'};
// 4.33.0: o número da casa. Aceita "Av. Brasil, 150", "Av. Brasil 150" e "nº 150"; "Rua 7" continua sendo o nome da rua
const ADDR_TIPO=new Set(['rua','avenida','alameda','travessa','praca','rodovia','estrada','via','viela','largo','passagem','servidao','acesso','marginal','caminho','beco','ladeira']);
const ADDR_TITULO=new Set(['doutor','professor','engenheiro','coronel','senador','presidente','padre','de','da','do','das','dos','e']);
const addrExpande=w=>w.map((x,i,all)=>ADDR_ABBR[x]&&all.length>1?ADDR_ABBR[x]:x);
function addrParse(q){
  let t=String(q||'').trim(),num=0,m=t.match(/(?:,|\bn[º°.o]\.?)\s*(\d{1,6})(?!\d)/i);
  if(m){num=+m[1];t=t.slice(0,m.index)+','+t.slice(m.index+m[0].length)}
  else if((m=t.split(/,|\s[-–]\s/)[0].match(/^(.*\S)\s+(\d{1,6})$/))&&addrNorm(m[1]).split(' ').some(w=>!ADDR_TIPO.has(ADDR_ABBR[w]||w))){num=+m[2];t=t.replace(m[0],m[1])}
  const partes=t.split(/,|\s[-–]\s/);
  return {num,rua:partes[0],resto:addrNorm(partes.slice(1).join(' '))};
}
function addrWords(q){ // só a rua é procurada no índice de nomes
  return addrExpande(addrNorm(addrParse(q).rua).split(' ').filter(Boolean));
}
// mesmo nome escrito de outro jeito no IBGE e no mapa: compara sem o tipo da via e sem títulos
const addrNucleo=n=>n.split(' ').filter(w=>!ADDR_TIPO.has(w)&&!ADDR_TITULO.has(w)).join(' ')||n;
const addrChave=s=>addrExpande(addrNorm(s).split(' ')).join(' ');
async function addrIndex(){
  if(!ADDR.ix){const j=await (await packFile('nomes')).json();ADDR.ix={names:j.n,norm:j.n.map(n=>' '+addrNorm(n)+' '),p:j.p}}
  return ADDR.ix;
}
const NUM={ix:null,mem:new Map()},NUM_CACHE='garagem-vias-numeros';
async function numFile(n){
  const url=new URL('./numeros/'+n+'.json',location.href).href;let c=null;
  try{c=await caches.open(NUM_CACHE);const hit=await c.match(url);if(hit)return await hit.json()}catch(e){}
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),20000);
  try{const r=await fetch(url,{credentials:'omit',signal:ctl.signal});if(!r.ok)throw new Error('HTTP '+r.status);if(c)try{await c.put(url,r.clone())}catch(e){}return await r.json()}finally{clearTimeout(tm)}
}
async function numIndex(){if(!NUM.ix)NUM.ix=new Set((await numFile('index')).blocos);return NUM.ix}
function numBloco(n){
  if(!NUM.mem.has(n)){NUM.mem.set(n,numFile(n).catch(e=>{NUM.mem.delete(n);throw e}));if(NUM.mem.size>40)NUM.mem.delete(NUM.mem.keys().next().value)}
  return NUM.mem.get(n);
}
// numeração de uma rua num bloco: onde fica o número pedido. Entre dois números conhecidos, interpola; fora da faixa, o extremo
function numPonto(nome,deltas,num,x,y){
  const v=decDeltas(deltas),n2=2**12,p=[];let n=0,la=Math.round(Math.atan(Math.sinh(Math.PI*(1-2*y/n2)))*180/Math.PI*1e5),lo=Math.round((x/n2*360-180)*1e5);
  for(let i=0;i+2<v.length;i+=3){n+=v[i];la+=v[i+1];lo+=v[i+2];p.push([n,la/1e5,lo/1e5])}
  let i=0;while(i<p.length&&p[i][0]<num)i++;
  if(i<p.length&&p[i][0]===num)return {to:[p[i][1],p[i][2]],erro:0};
  if(i>0&&i<p.length){const a=p[i-1],b=p[i],t=(num-a[0])/(b[0]-a[0]);return {to:[a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],erro:0}}
  const e=p[i?p.length-1:0];return {to:[e[1],e[2]],erro:Math.abs(e[0]-num),perto:e[0]};
}
async function numFind(trechos,num,resto,at){
  const ix=await numIndex(),achados=[];
  for(const h of trechos){
    const chave=addrChave(h.name),nucleo=addrNucleo(chave),[x,y]=tileXY(h.to[0],h.to[1],12);let melhor=null;
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
      const n=(x+i)+'-'+(y+k);if(!ix.has(n))continue;
      const b=await numBloco(n),exata=b.s[chave],listas=exata||Object.keys(b.s).filter(c=>addrNucleo(c)===nucleo).flatMap(c=>b.s[c]);
      for(const [ci,d] of listas){
        const r=numPonto(h.name,d,num,x+i,y+k),cidade=b.c[ci]||'',longe=rtM(h.to,r.to);
        if(longe>6000||r.erro>500||resto&&cidade&&!(' '+resto+' ').includes(' '+addrNorm(cidade)+' ')&&addrCidade(resto,b.c))continue;
        const nota=r.erro*20+longe;if(!melhor||nota<melhor.nota)melhor={nota,name:h.name+', '+num,cidade,to:r.to,erro:r.erro,perto:r.perto,rua:h.name,rank:h.rank};
      }
    }
    if(melhor&&!achados.some(a=>rtM(a.to,melhor.to)<250)){melhor.m=at?rtM(at,melhor.to):0;achados.push(melhor)}
    if(achados.length>=16)break;
  }
  return achados.sort((a,b)=>a.rank-b.rank||(a.erro>50)-(b.erro>50)||a.m-b.m).slice(0,8);
}
const addrCidade=(resto,cidades)=>cidades.some(c=>c&&(' '+resto+' ').includes(' '+addrNorm(c)+' ')); // o texto depois da vírgula cita uma cidade?
async function addrFind(q,at){
  const {num,resto}=addrParse(q),words=addrWords(q);if(!words.length||words.join('').length<3)return [];
  const ix=await addrIndex(),ok=new Map(),exact=' '+words.join(' ')+' ';
  ix.norm.forEach((n,i)=>{if(words.every(w=>n.includes(' '+w)))ok.set(i,n===exact?0:1)});
  const trechos=ix.p.filter(p=>ok.has(p[0])).map(p=>{const to=[p[1]/1e5,p[2]/1e5];return {name:ix.names[p[0]],to,rank:ok.get(p[0]),m:at?rtM(at,to):0}})
    .sort((x,y)=>x.rank-y.rank||x.m-y.m);
  if(num&&trechos.length){
    try{const r=await numFind(trechos.slice(0,60),num,resto,at);if(r.length)return r}catch(e){}
    return trechos.slice(0,8).map(t=>({...t,semNumero:num}));
  }
  return trechos.slice(0,8);
}
// o ponto da rua pedida em frente ao número (o endereço fica no lote; sem isso a rota podia parar na rua dos fundos)
function rtNaRua(g,p,rua){
  const alvo=addrNucleo(addrChave(rua)),kx=111320*Math.cos(p[0]*Math.PI/180),ky=110540;let best=null,bd=200;
  for(const n of g.nodes){if(Math.abs(n.p[0]-p[0])>.005||Math.abs(n.p[1]-p[1])>.005)continue;
    for(const [m] of n.e){if(addrNucleo(addrChave(n.v.get(m)))!==alvo)continue;
      const ax=(n.p[1]-p[1])*kx,ay=(n.p[0]-p[0])*ky,dx=(m.p[1]-n.p[1])*kx,dy=(m.p[0]-n.p[0])*ky,q=dx*dx+dy*dy,t=q?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/q)):0,d=Math.hypot(ax+dx*t,ay+dy*t);
      if(d<bd){bd=d;best=[n.p[0]+(m.p[0]-n.p[0])*t,n.p[1]+(m.p[1]-n.p[1])*t]}}}
  return best||p;
}
const myPosition=()=>new Promise(res=>{
  if(ta.lastFix)return res([ta.lastFix.lat,ta.lastFix.lon]);
  if(!navigator.geolocation)return res(null);
  navigator.geolocation.getCurrentPosition(p=>res([p.coords.latitude,p.coords.longitude]),()=>res(ta.mapCenter||null),{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
});
function addrStatus(msg){const el=$('#taBoardSheet [data-rt-found]');if(el)el.textContent=msg}
async function addrSearch(){
  const q=$('#taBoardSheet [data-rt-q]');if(!q||ADDR.busy)return;ADDR.busy=true;addrStatus('Procurando…');
  try{
    const at=await myPosition(),hits=ADDR.hits=await addrFind(q.value,at),el=$('#taBoardSheet [data-rt-found]');
    if(!el){ADDR.busy=false;return}
    if(!hits.length)el.textContent='Não achei essa rua no estado de São Paulo. Escreva o nome como está na placa.';
    else el.innerHTML=`<ul class="rt-list">${hits.map((h,i)=>`<li><div><b>${esc(h.name)}</b><small>${esc([h.cidade,h.semNumero?'número '+h.semNumero+' não encontrado: leva até a rua':h.erro>50?'numeração mais próxima: '+h.perto:'',at?'a '+fmtDist(h.m)+' em linha reta':'distância desconhecida'].filter(Boolean).join(' · '))}</small></div><button type="button" class="btn small primary" data-rt-go="${i}">Gerar</button></li>`).join('')}</ul>`;
  }catch(e){addrStatus('Não foi possível abrir a lista de ruas. Conecte à internet uma vez para gravá-la.')}
  ADDR.busy=false;
}
async function addrRoute(hit,typed){
  if(!hit||ADDR.busy)return;ADDR.busy=true;addrStatus('Calculando a rota…');
  try{
    const from=await myPosition();if(!from)throw new Error('Sem a sua posição. Libere a localização e tente de novo.');
    await new Promise(r=>setTimeout(r,30)); // deixa o aviso aparecer antes da conta
    const g=await rtGraph([from,hit.to],90);
    if(!rtTrechos(g,from).length)throw new Error('Não há rua gravada perto de onde você está.');
    const path=rtRota(g,from,hit.rua?rtNaRua(g,hit.to,hit.rua):hit.to,ta.speed>=8?ta.head:NaN);if(!path||path.length<2)throw new Error('Não achei caminho até essa rua.');
    ADDR.busy=false;await rtOpen({pts:[path[0],path[path.length-1]],leg:path,name:hit.name.slice(0,30),addr:String(typed||hit.name).slice(0,80)});
  }catch(e){ADDR.busy=false;addrStatus(e.message||'Não foi possível calcular.')}
}
async function rtOpen(preset){
  if(ta.state!=='idle'||RT.el)return;
  try{await loadLeaflet()}catch(e){notify('Não foi possível carregar o mapa.');return}
  $('#taBoardSheet').classList.remove('open');RT.pts=[];RT.legs=[];RT.marks=[];RT.graph=null;RT.busy=false;
  const el=RT.el=document.createElement('div');el.className='rp rt';el.setAttribute('role','dialog');el.setAttribute('aria-label','Nova rota');
  el.innerHTML=`<header class="rp-head"><div><b>Nova rota</b><small data-rt-status></small></div><button type="button" class="btn small" data-rt-close>Fechar</button></header>
  <div class="rp-mapbox"><div class="rp-map"></div><div class="rp-attr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> · OpenFreeMap</div></div>
  <div class="rt-bar"><input type="text" maxlength="30" placeholder="Nome (ex.: Casa da mãe)" aria-label="Nome da rota" data-rt-name><input type="text" maxlength="80" placeholder="Endereço do destino (anotação)" aria-label="Endereço do destino" data-rt-addr>
  <div class="rp-row"><button type="button" class="btn small" data-rt-undo>Desfazer</button><button type="button" class="btn small primary" data-rt-save>Salvar rota</button></div></div>`;
  document.body.appendChild(el);document.body.classList.add('rp-open');
  const L=window.L,at=ta.mapCenter||(ta.lastFix?[ta.lastFix.lat,ta.lastFix.lon]:null),m=RT.map=L.map(el.querySelector('.rp-map'),{attributionControl:false,preferCanvas:true,zoomSnap:.5}).setView(at||[-14.2,-51.9],at?15:4);
  window.GFMap.add(L,m,{night:nightNow()});el.dataset.light=nightNow()?'night':'day';
  RT.line=L.polyline([],{color:'#e0329b',weight:6}).addTo(m);m.on('click',e=>rtAdd([e.latlng.lat,e.latlng.lng]));
  el.addEventListener('click',e=>{
    if(e.target.closest('[data-rt-close]'))rtClose();
    else if(e.target.closest('[data-rt-undo]')){if(RT.busy)return;RT.pts.pop();RT.legs.pop();rtDraw()}
    else if(e.target.closest('[data-rt-save]'))rtSave();
  });
  if(preset){RT.pts=preset.pts;RT.legs=[preset.leg];el.querySelector('[data-rt-name]').value=preset.name;el.querySelector('[data-rt-addr]').value=preset.addr}
  rtDraw();if(preset)m.fitBounds(L.latLngBounds(preset.leg),{padding:[30,30],animate:false});else if(at)rtAdd(at);
}
function rtClose(){if(!RT.el)return;RT.map.remove();RT.el.remove();RT.el=RT.map=null;RT.graph=null;document.body.classList.remove('rp-open')}
function rtSave(){
  if(!RT.legs.length||RT.busy)return;const name=RT.el.querySelector('[data-rt-name]').value.trim(),addr=RT.el.querySelector('[data-rt-addr]').value.trim();
  if(!name){notify('Informe um nome para a rota.');RT.el.querySelector('[data-rt-name]').focus();return}
  const line=rtLine().map(p=>[Math.round(p[0]*1e5)/1e5,Math.round(p[1]*1e5)/1e5]).filter((p,i,a)=>!i||p[0]!==a[i-1][0]||p[1]!==a[i-1][1]);
  const r={id:uid(),name,addr,km:Math.round(rtKm(line)*10)/10,line,at:new Date().toISOString()};
  rtList().push(r);persist('Rota salva',name);rtClose();navSet(r);if(NAV.r===r)window.GFViagem?.janelaRota?.(r);
}
function openRouteSheet(){
  if(ta.state!=='idle'||barrado('Rota'))return;const b=$('#taBoardSheet'),list=rtList().slice().reverse();
  b.innerHTML=`<div class="sheet mu-sheet"><h2>Rotas definidas</h2><p class="lp-note">O traçado aparece no mapa do cronômetro. Com o cronômetro rodando, mostra quanto falta e, se você sair do caminho, calcula outra rota até o destino, sem internet. Com o cronômetro rodando, uma voz avisa as curvas: a distância, o lado e o nome da rua.</p><div class="rt-find"><input type="search" maxlength="80" enterkeyhint="search" placeholder="Rua e número (ex.: Av. Brasil, 150)" aria-label="Endereço do destino" data-rt-q><button type="button" class="btn small primary" data-rt-search>Buscar</button></div><p class="lp-note">A busca é feita no aparelho, no estado de São Paulo. Numeração: IBGE (Cadastro Nacional de Endereços).</p><div data-rt-found></div>${list.length?`<ul class="rt-list">${list.map(r=>`<li><div><b>${esc(r.name)}</b><small>${esc(r.addr||'sem endereço')} · ${fmtKm(r.km)} km</small></div><button type="button" class="btn small${NAV.r&&NAV.r.id===r.id?' primary':''}" data-rt-use="${esc(r.id)}">${NAV.r&&NAV.r.id===r.id?'Em uso':'Usar'}</button><button type="button" class="btn small" data-rt-del="${esc(r.id)}">Apagar</button></li>`).join('')}</ul>`:'<p class="muted">Nenhuma rota salva.</p>'}<div class="lp-actions">${NAV.r?'<button type="button" class="btn" data-rt-stop>Parar rota</button>':''}<button type="button" class="btn" data-rt-new>Nova rota</button><button type="button" class="btn primary" data-board-close>Pronto</button></div></div>`;
  b.classList.add('open');b.querySelector('[data-board-close]').focus({preventScroll:true});
  b.querySelector('[data-rt-q]').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addrSearch()}});
}
async function onRouteClick(e){
  if(e.target.closest('[data-rt-search]'))return addrSearch();
  const go=e.target.closest('[data-rt-go]');if(go)return addrRoute(ADDR.hits[Number(go.dataset.rtGo)],$('#taBoardSheet [data-rt-q]').value);
  if(e.target.closest('[data-rt-new]'))return rtOpen(null);
  if(e.target.closest('[data-rt-stop]')){navSet(null);return openRouteSheet()}
  const u=e.target.closest('[data-rt-use]'),d=e.target.closest('[data-rt-del]');
  if(u){const r=rtList().find(x=>x.id===u.dataset.rtUse);if(r){navSet(r);$('#taBoardSheet').classList.remove('open');if(NAV.r===r)window.GFViagem?.janelaRota?.(r)}}
  else if(d){if(!await askConfirm('Apagar esta rota?'))return;data.routes=rtList().filter(x=>x.id!==d.dataset.rtDel);persist('Rota apagada','');if(NAV.r&&NAV.r.id===d.dataset.rtDel)navSet(null);openRouteSheet()}
}
// 4.16.1: saiu do caminho, o app calcula outra rota até o mesmo destino, com as ruas gravadas (sem internet).
// A rota salva não muda.
async function navRecalc(fix){
  const r=NAV.r;if(!r||NAV.busy||Date.now()-(NAV.recalc||0)<10000)return;NAV.busy=true;NAV.recalc=Date.now();
  try{
    const from=[fix.lat,fix.lon],fim=r.line[r.line.length-1];let to=fim,resto=[];
    // destino longe: recalcula até um ponto do caminho original uns 8 km à frente e mantém o restante
    if(rtM(from,fim)>35000){let j=0;r.line.forEach((q,i)=>{if(rtM(from,q)<rtM(from,r.line[j]))j=i});for(let m=0;j<r.line.length-1&&m<8000;j++)m+=rtM(r.line[j],r.line[j+1]);to=r.line[j];resto=r.line.slice(j+1)}
    const g=await rtGraph([from,to],90);if(!rtTrechos(g,to).length)throw new Error('não há rua gravada no destino.');
    // sai do trecho em que o carro está, no rumo dele, pelo caminho de menor tempo (voltar só se compensar)
    const path=rtRota(g,from,to,ta.head);
    if(NAV.r!==r)return;if(!path)throw new Error('não achei caminho a partir daqui.');
    const line=[from,...path,...resto];NAV.r={...r,line,km:Math.round(rtKm(line)*10)/10};NAV.off=0;NAV.state='';NAV.left=NAV.r.km*1000;navDraw();navPrep(NAV.r);navUi();navSpeak('recalc');
    notify('Rota recalculada até o destino.');
  }catch(e){if(!NAV.avisou){NAV.avisou=true;notify('Não foi possível recalcular a rota: '+(e.message||'sem ruas gravadas aqui.'))}}
  finally{NAV.busy=false}
}
// onde virar e o nome de cada rua: sai das ruas gravadas no app, em cima do traçado da rota
async function navPrep(r){
  NAV.man=null;NAV.total=0;if(!r||!window.GFNav)return;
  for(let i=1;i<r.line.length;i++)NAV.total+=window.GFNav.metros(r.line[i-1],r.line[i]);
  let info=[],rots=[];
  try{const pts=r.line.filter((_,i)=>!(i%12)).concat([r.line[r.line.length-1]]),g=await rtGraph(pts,90),k=p=>Math.round(p[0]*1e5)+','+Math.round(p[1]*1e5),mapa=new Map(g.nodes.map(n=>[k(n.p),n]));
    const nos=r.line.map(p=>mapa.get(k(p)));info=nos.map((n,i)=>({grau:n?n.v.size:2,nome:n&&nos[i+1]&&n.v.get(nos[i+1])||''}));rots=window.GFNav.rotatorias(nos);
  }catch(e){}
  if(NAV.r!==r)return;NAV.man=window.GFNav.manobras(r.line,info,rots);if(ta.lastFix)navFix(ta.lastFix);
}
const navProxima=()=>{if(!NAV.r||!NAV.man)return null;const s=NAV.total-NAV.left,m=NAV.man.find(x=>x.s>s-8)||NAV.man[NAV.man.length-1];return {m,dist:m.s-s}};
function navGuia(){
  const p=navProxima();navMarca(p);if(!p||ta.state!=='running'||NAV.state==='off')return;
  if(!NAV.dito){if(navSpeak('inicio'))NAV.dito=true;return}
  const antes=[p.m.avisou,p.m.agora],c=window.GFNav.fala(p.m,p.dist,ta.speed);
  if(c&&!navSpeak(c,p.m.tipo!=='fim'?p.m.nome:''))[p.m.avisou,p.m.agora]=antes; // voz ocupada: tenta na próxima leitura
}
// placa com a seta no ponto da próxima curva
function navMarca(p){
  const m=p&&p.m.tipo!=='fim'&&ta.map?p.m:null;if(NAV.marca&&NAV.marca.man===m)return;
  if(NAV.marca){NAV.marca.remove();NAV.marca=null}if(!m)return;const L=window.L;
  NAV.marca=L.marker(m.p,{icon:L.divIcon({className:'gh-icon',html:`<div class="nav-manobra"><svg viewBox="0 0 48 48">${window.GFNav.desenho(m)}</svg></div>`,iconSize:[44,44],iconAnchor:[22,22]}),interactive:false,keyboard:false,zIndexOffset:-200}).addTo(ta.map);NAV.marca.man=m;
}
function navSet(r){
  if(r&&ta.state!=='running'&&barrado('Rota'))return;
  NAV.avisou=false;NAV.recalc=0;NAV.dito=false;NAV.man=null;
  NAV.r=r&&Array.isArray(r.line)&&r.line.length>1?r:null;if(NAV.r&&ta.state==='running')ta.teveRota=true;NAV.off=0;NAV.state='';NAV.left=NAV.r?NAV.r.km*1000:0;navDraw();navPrep(NAV.r);chefeSorteioRota();
  if(NAV.r&&ta.lastFix)navFix(ta.lastFix);else navUi();
  if(NAV.r&&ta.map&&ta.state==='idle'){ta.follow=false;$('#taRecenter').hidden=false;ta.map.fitBounds(window.L.latLngBounds(NAV.r.line),{padding:[40,40],maxZoom:16,animate:false})}
}
function navDraw(){
  if(NAV.line){NAV.line.remove();NAV.borda.remove();NAV.setas.remove();NAV.end.remove();NAV.line=NAV.end=null}
  if(NAV.marca){NAV.marca.remove();NAV.marca=null}
  if(!ta.map||!NAV.r)return;const L=window.L,o={interactive:false,lineCap:'round',lineJoin:'round',renderer:ta.map.egSvg||(ta.map.egSvg=L.svg())}; // em SVG, para as setas poderem andar
  NAV.borda=L.polyline(NAV.r.line,{...o,color:'#fff',weight:15,opacity:.95,className:'nav-aux'}).addTo(ta.map);
  NAV.line=L.polyline(NAV.r.line,{...o,color:'#8a2bff',weight:10,opacity:1,className:'nav-rota'}).addTo(ta.map);
  NAV.setas=L.polyline(NAV.r.line,{...o,color:'#fff',weight:4,opacity:.95,dashArray:'1 22',className:'nav-aux nav-anda'}).addTo(ta.map);
  NAV.end=L.circleMarker(NAV.r.line[NAV.r.line.length-1],{radius:10,color:'#fff',weight:4,fillColor:'#ff2d55',fillOpacity:1,interactive:false}).addTo(ta.map);
}
function navFix(fix){
  const r=NAV.r;if(!r)return;const l=r.line,p=[fix.lat,fix.lon],kx=111320*Math.cos(p[0]*Math.PI/180),ky=110540;
  let best=1e12,at=0,f=0;
  for(let i=1;i<l.length;i++){const ax=(l[i-1][1]-p[1])*kx,ay=(l[i-1][0]-p[0])*ky,bx=(l[i][1]-p[1])*kx,by=(l[i][0]-p[0])*ky,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(ax+dx*t,ay+dy*t);if(d<best){best=d;at=i;f=t}}
  let left=rtM(l[at-1],l[at])*(1-f);for(let i=at+1;i<l.length;i++)left+=rtM(l[i-1],l[i]);
  NAV.left=left;
  if(rtM(p,l[l.length-1])<40)NAV.state='arrived';
  else if(best>Math.max(60,(fix.acc||0)*1.5)){if(++NAV.off>=3&&NAV.state!=='off'){NAV.state='off';try{navigator.vibrate&&navigator.vibrate([250,120,250])}catch(e){}}}
  else{NAV.off=0;NAV.state=''}
  navGuia();navUi();
  if(NAV.state==='off'&&ta.state==='running'&&!(ta.speed<8))navRecalc(fix);
}
function navUi(){
  const el=$('#taNav');if(!el)return;el.hidden=!NAV.r;if(!NAV.r)return;
  el.classList.toggle('off',NAV.state==='off');
  el.querySelector('b').textContent=NAV.state==='off'?'Fora da rota':NAV.state==='arrived'?'Você chegou':NAV.left>=1000?`${fmtKm(Math.round(NAV.left/100)/10)} km`:`${Math.round(NAV.left/10)*10} m`;
  el.querySelector('small').textContent=NAV.r.name;
  let g=el.querySelector('.nv-curva');if(!g){el.insertAdjacentHTML('afterbegin','<div class="nv-curva"><svg viewBox="0 0 48 48" aria-hidden="true"></svg><div><strong></strong><span></span></div></div>');g=el.querySelector('.nv-curva')}
  const p=NAV.state===''?navProxima():null;g.hidden=!p;el.classList.toggle('guia',!!p);if(!p)return;
  const sv=g.querySelector('svg'),id=p.m.tipo+(p.m.saida||'');if(sv.dataset.m!==id){sv.dataset.m=id;sv.innerHTML=window.GFNav.desenho(p.m)}
  g.querySelector('strong').textContent=p.dist>=1000?`${fmtKm(Math.round(p.dist/100)/10)} km`:p.dist>25?`${Math.round(p.dist/10)*10} m`:'Agora';
  g.querySelector('span').textContent=p.m.tipo==='rot'?`${p.m.saida}ª saída${p.m.nome?` · ${p.m.nome}`:''}`:p.m.nome||window.GFNav.TEXTO[p.m.tipo];
}

// --- corrida ao vivo (4.9.0): só liga se você ativar. Passa pelo canal de mensagens do Supabase, sem gravar nada em banco.
// A posição sai do aparelho criptografada e assinada: quem tem o link lê e confere, mas não consegue transmitir no seu lugar.
const SH={ws:null,timer:0,beat:0,key:null,sign:null,joined:false,eyes:new Map(),start:0,wait:1000,ref:1};
const shBase=()=>(document.querySelector('meta[name="aovivo"]')||{}).content||'';
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const EC={name:'ECDSA',namedCurve:'P-256'};
function shCfg(){try{const c=JSON.parse(localStorage.getItem('garagemShare'));if(c&&c.room&&c.enc&&c.priv&&c.pub)return c}catch(e){}return null}
const shSave=c=>{try{localStorage.setItem('garagemShare',JSON.stringify(c))}catch(e){}};
async function shNew(old={}){
  const k=await crypto.subtle.generateKey(EC,true,['sign','verify']);
  return {on:!!old.on,name:old.name||'A Caren',calls:!!old.calls,auto:old.auto!==false,room:[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join(''),
    enc:b64u(crypto.getRandomValues(new Uint8Array(32))),priv:await crypto.subtle.exportKey('jwk',k.privateKey),pub:b64u(await crypto.subtle.exportKey('raw',k.publicKey))};
}
const shLink=c=>`${new URL('ver.html',location.href).href}#${c.room}.${c.enc}.${c.pub}`;
const shViewers=()=>[...SH.eyes.values()].filter(e=>e.v&&Date.now()-e.at<12000).length;
function shEye(){
  const el=$('#taEye');if(!el)return;const c=shCfg(),n=SH.ws?shViewers():0;el.hidden=!(c&&n>0);
  if(!el.hidden)el.querySelector('span').textContent=`${c.name} está te vendo${n>1?` (+${n-1})`:''}`;
}
function shPush(topic,event,payload){const ws=SH.ws;if(ws&&ws.readyState===1)ws.send(JSON.stringify({topic,event,payload,ref:String(++SH.ref)}))}
async function shSend(end){
  if(!SH.joined||!SH.key||!SH.sign)return;
  const c=shCfg();if(!c)return;
  const f=ta.lastFix,fresh=f&&ta.speedAt&&Date.now()-ta.speedAt<6000;
  const look=myCar(),p={n:Date.now(),s0:SH.start,t:Math.round((Date.now()-ta.startAt)/1000),m:look.m,c:look.c,h:Math.round(ta.head||0),l:c.calls?1:0};
  if(end)p.end=1;else if(f&&ta.gps&&ta.gps.fixes){p.a=Math.round(f.lat*1e5)/1e5;p.o=Math.round(f.lon*1e5)/1e5;if(fresh&&Number.isFinite(ta.speed))p.v=Math.round(ta.speed)}
  await shCast(c,'pos',p);
}
async function shCast(c,event,p){ // criptografa com a chave do link e assina
  if(!SH.key||!SH.sign)return;
  const iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},SH.key,new TextEncoder().encode(JSON.stringify(p)))),out=new Uint8Array(12+ct.length);
  out.set(iv);out.set(ct,12);
  const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},SH.sign,out);
  shPush(`realtime:garagem-${c.room}`,'broadcast',{type:'broadcast',event,payload:{d:b64u(out),s:b64u(sig)}});
}
async function shConnect(){
  const c=shCfg(),base=shBase();if(!c||!c.on||!base||ta.state!=='running'||SH.ws)return;
  SH.key=await crypto.subtle.importKey('raw',unb64u(c.enc),'AES-GCM',false,['encrypt','decrypt']);
  SH.sign=await crypto.subtle.importKey('jwk',c.priv,EC,false,['sign']);
  if(ta.state!=='running'||SH.ws)return;
  const ws=SH.ws=new WebSocket(base),topic=`realtime:garagem-${c.room}`;SH.joined=false;
  ws.onopen=()=>shPush(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},private:false}});
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}
    if(m.topic!==topic)return;
    if(m.event==='phx_reply'&&m.payload.status==='ok'&&!SH.joined){SH.joined=true;SH.wait=1000;shSend()}
    else if(m.event==='phx_error'||m.event==='phx_close')ws.close();
    else if(m.event==='broadcast'&&m.payload.event==='eye'){const v=m.payload.payload||{},id=String(v.id).slice(0,40),known=SH.eyes.has(id);
      if(known||SH.eyes.size<20){SH.eyes.set(id,{v:!!v.v,at:Date.now()});shEye();if(!known)shSend()}}
    else if(m.event==='broadcast'&&m.payload.event==='call')callMsg(m.payload.payload||{});
    else if(m.event==='broadcast'&&m.payload.event==='torcida')torcidaMsg(m.payload.payload||{});
    else if(m.event==='broadcast'&&m.payload.event==='voz'){if(CALL.voz)CALL.voz.receber((m.payload.payload||{}).d)}};
  ws.onclose=()=>{if(SH.ws!==ws)return;SH.ws=null;SH.joined=false;shEye();if(ta.state==='running'){setTimeout(shConnect,SH.wait);SH.wait=Math.min(30000,SH.wait*2)}};
}
async function shStop(end){
  if(CALL.st)callEnd('race');
  clearInterval(SH.timer);clearInterval(SH.beat);SH.timer=SH.beat=0;const ws=SH.ws;if(!ws)return;
  if(end)await shSend(true);SH.ws=null;SH.joined=false;SH.eyes.clear();shEye();ws.close(1000);
}
function shState(state){
  if(state==='running'){
    const c=shCfg();if(!c||!c.on||!shBase())return;
    SH.start=Date.now();SH.eyes.clear();clearInterval(SH.timer);SH.timer=setInterval(()=>{shEye();shSend()},2000);
    clearInterval(SH.beat);SH.beat=setInterval(()=>shPush('phoenix','heartbeat',{}),25000);shConnect();
  }else shStop(state==='finished'||state==='idle');
}
// --- ligação de voz: quem assiste liga, o app toca, e a voz passa pelo canal do Supabase (js/voz.js), sem gravação,
// cifrada com uma chave feita só para aquela ligação. A conexão direta (4.11.0 a 4.11.5) não passava pela rede móvel.
const CALL_AUTO=5000,CALL_RING=30000,CALL_JOIN=20000;
const CALL={id:'',st:'',pub:'',answer:'',voz:null,mic:null,ctx:null,done:new Set(),t:0,auto:0,ring:0,tick:0,lost:0,since:0,quiet:false,music:false};
const callSend=(k,o={})=>{const c=shCfg();if(c)shCast(c,'call',{n:Date.now(),k,id:CALL.id,...o}).catch(()=>{})};
async function torcidaMsg(x){ // torcida de quem assiste: só quem tem o link sabe a chave
  try{const b=unb64u(x.d),p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},SH.key,b.slice(12))));const c=shCfg();if(c)void p}catch(e){}
}
async function callMsg(x){
  let p;try{const b=unb64u(x.d);p=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},SH.key,b.slice(12))))}catch(e){return}
  if(!p||typeof p.id!=='string'||!/^[0-9a-f]{16,40}$/.test(p.id)||ta.state!=='running')return;
  const c=shCfg();if(!c)return;
  if(p.k==='ring'){
    if(p.id===CALL.id&&CALL.st){if(CALL.answer)callSend('answer',{pub:CALL.answer});else callSend('ringing');return} // repetiu porque a resposta se perdeu
    if(!c.calls||CALL.done.has(p.id)||CALL.st||typeof p.pub!=='string'||p.pub.length>200){callSend('end',{id:p.id,why:!c.calls?'off':CALL.st?'busy':'end'});return}
    callRing(p.id,p.pub,c);
  }else if(p.k==='end'&&p.id===CALL.id&&CALL.st)callEnd('peer');
}
function callQuiet(on,resume=true){ // cala música e efeitos; na volta, só retoma a música que estava tocando
  if(on===CALL.quiet)return;
  if(on){CALL.music=MU.playing;CALL.quiet=true;voiceStop();sfxStop();cureSet(false,true);try{window.speechSynthesis&&speechSynthesis.cancel()}catch(e){}musicPause()}
  else{CALL.quiet=false;if(resume&&CALL.music&&MU.cur&&!MU.playing)musicToggle();CALL.music=false}
}
function callTone(){ // toque de telefone: dois trinados
  taAudioUnlock();const x=taAudio;if(!x)return;
  [0,.55].forEach(d=>[880,1108].forEach(f=>{const o=x.createOscillator(),g=x.createGain(),t=x.currentTime+d+.02;o.frequency.value=f;g.gain.setValueAtTime(0,t);for(let i=0;i<8;i++){g.gain.setValueAtTime(.35,t+i*.05);g.gain.setValueAtTime(.08,t+i*.05+.025)}g.gain.setValueAtTime(0,t+.4);o.connect(g);g.connect(x.destination);o.start(t);o.stop(t+.42)}));
  try{navigator.vibrate&&navigator.vibrate([400,150,400])}catch(e){}
}
function callRing(id,pub,c){
  Object.assign(CALL,{id,pub,answer:'',st:'ring',since:Date.now()});callQuiet(true);if(ta.state==='running'&&emMovimento){callEnd('miss');return}callSend('ringing');callTone();
  CALL.ring=setInterval(callTone,2500);CALL.t=setTimeout(()=>callEnd('miss'),CALL_RING);
  CALL.tick=setInterval(callUi,500);callUi();
}
async function callAnswer(){
  if(CALL.st!=='ring')return;const id=CALL.id,mine=()=>CALL.id===id&&CALL.st==='join';
  CALL.st='join';clearInterval(CALL.ring);clearTimeout(CALL.t);clearTimeout(CALL.auto);callUi();CALL.t=setTimeout(()=>{if(mine())callEnd('net')},CALL_JOIN);
  let mic;try{mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}catch(e){if(mine())callEnd('mic');return}
  if(!mine()){mic.getTracks().forEach(t=>t.stop());return}
  CALL.mic=mic;
  try{
    const par=await GFVoz.par(),chave=await par.chave(CALL.pub);if(!mine())return;
    const ctx=CALL.ctx=new(window.AudioContext||window.webkitAudioContext)();ctx.resume().catch(()=>{});
    const v=await GFVoz.abrir({ctx,mic,chave,id,eu:'carro',outro:'casa',eco:true,
      enviar:d=>{const c=shCfg();if(c)shPush(`realtime:garagem-${c.room}`,'broadcast',{type:'broadcast',event:'voz',payload:{d}})},
      ouvir:()=>{if(CALL.id!==id||!CALL.st)return;clearTimeout(CALL.lost);CALL.lost=setTimeout(()=>callEnd('net'),8000);if(CALL.st==='join'){clearTimeout(CALL.t);CALL.st='talk';CALL.since=Date.now();callUi()}}});
    if(!mine()){v.fechar();return}
    CALL.voz=v;CALL.answer=par.pub;callSend('answer',{pub:par.pub});
  }catch(e){if(CALL.id===id&&CALL.st)callEnd('net')}
}
function callEnd(why){
  if(!CALL.st)return;const talked=CALL.st==='talk',c=shCfg();
  if(why!=='peer')callSend('end',{why});
  CALL.done.add(CALL.id);[CALL.ring,CALL.tick].forEach(clearInterval);[CALL.t,CALL.auto,CALL.lost].forEach(clearTimeout);
  if(CALL.voz)CALL.voz.fechar();else if(CALL.ctx)CALL.ctx.close().catch(()=>{});if(CALL.mic)CALL.mic.getTracks().forEach(t=>t.stop());
  Object.assign(CALL,{st:'',id:'',pub:'',answer:'',voz:null,mic:null,ctx:null});callUi();callQuiet(false,why!=='race');
  const m={miss:'Ligação perdida.',mic:'Ligação não atendida: o microfone não foi liberado. Libere em Ao vivo, com o carro parado.',net:talked?'A ligação caiu.':'A ligação não conectou: a voz do outro lado não chegou. Confira a internet.'}[why];if(m)notify(c&&why==='miss'?`Ligação perdida: ${c.name}.`:m);
}
function callUi(){
  const el=$('#taCall');if(!el)return;const s=CALL.st;el.hidden=!s;if(!s)return;el.dataset.st=s;
  const c=shCfg()||{},n=Math.floor((Date.now()-CALL.since)/1000);
  el.querySelector('b').textContent=s==='ring'?`${c.name} está ligando`:s==='join'?'Conectando…':`Em ligação · ${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;
  el.querySelector('small').textContent=s==='ring'?(false?`Atende sozinho em ${Math.max(0,Math.ceil((CALL_AUTO-(Date.now()-CALL.since))/1000))} s`:'Toque para atender'):s==='talk'?`${c.name} · música e efeitos desligados`:c.name;
  el.querySelector('[data-call-yes]').hidden=s!=='ring';el.querySelector('[data-call-no]').textContent=s==='ring'?'Recusar':'Encerrar';
}
async function callAllow(){ // pede o microfone com o carro parado, para não aparecer pergunta na hora da ligação
  try{const m=await navigator.mediaDevices.getUserMedia({audio:true});m.getTracks().forEach(t=>t.stop());return true}
  catch(e){notify('Microfone não liberado. Permita o microfone para este site nas configurações do navegador e tente de novo.');return false}
}
async function openShareSheet(){
  if(ta.state!=='idle')return;const b=$('#taBoardSheet');let c=shCfg();if(!c){c=await shNew();shSave(c)}
  const link=shLink(c);
  b.innerHTML=`<div class="sheet mu-sheet"><h2>Corrida ao vivo</h2><p class="lp-note">Com o compartilhamento ligado, a sua posição e velocidade saem do aparelho enquanto o cronômetro roda, criptografadas, pelo serviço de mensagens do Supabase, sem gravação em banco de dados. Quem tiver o link vê a corrida.</p>
  <label class="sh-row"><input type="checkbox" data-sh-on ${c.on?'checked':''}> Compartilhar minhas corridas</label>
  <label class="sh-row">Quem assiste <input type="text" maxlength="20" data-sh-name value="${esc(c.name)}"></label>
  <label class="sh-row"><input type="checkbox" data-sh-calls ${c.calls?'checked':''}> Receber ligações durante a corrida</label>
  <p class="lp-note">Quem tem o link pode ligar. A voz passa pelo serviço de mensagens do Supabase, cifrada com uma chave feita só para aquela ligação, sem gravação. Música e efeitos se calam durante a ligação.</p>
  <input type="text" readonly data-sh-link aria-label="Link para assistir" value="${esc(link)}">
  <div class="lp-actions"><button type="button" class="btn" data-sh-send>Enviar link</button><button type="button" class="btn" data-sh-new>Gerar novo link</button><button type="button" class="btn primary" data-board-close>Pronto</button></div></div>`;
  b.classList.add('open');b.querySelector('[data-board-close]').focus({preventScroll:true});
}
function shareUi(){const el=$('#taShareBtn');if(!el)return;el.hidden=!shBase();const c=shCfg();el.querySelector('small').textContent=c&&c.on?'Ligado':'Desligado'}
async function onShareClick(e){
  const c=shCfg();if(!c)return;
  if(e.target.closest('[data-sh-send]')){
    const url=shLink(c);
    try{if(navigator.share)await navigator.share({title:'Corrida ao vivo',url});else{await navigator.clipboard.writeText(url);notify('Link copiado.')}}catch(x){if(x.name!=='AbortError'){$('[data-sh-link]').select();notify('Não foi possível enviar: copie o link do campo.')}}
  }else if(e.target.closest('[data-sh-new]')){if(!await askConfirm('Gerar um link novo? O link atual deixa de funcionar.'))return;shSave(await shNew(c));shareUi();openShareSheet()}
}
async function onShareInput(e){
  if(e.target.matches('[data-sh-calls]')&&e.target.checked&&!await callAllow()){e.target.checked=false;return}
  const c=shCfg();if(!c)return;
  if(e.target.matches('[data-sh-calls]')){c.calls=e.target.checked;shSave(c);return}
  if(e.target.matches('[data-sh-auto]')){c.auto=e.target.checked;shSave(c);return}
  if(e.target.matches('[data-sh-on]'))c.on=e.target.checked;else if(e.target.matches('[data-sh-name]'))c.name=e.target.value.trim()||'A Caren';else return;
  shSave(c);shareUi();
}

// --- tocador: rádio de games, YouTube e arquivos do aparelho ---
const RADIOS=[['game','Trilhas de jogos'],['ocremix','OverClocked ReMix'],['covers','Covers e bandas'],['all','Tudo misturado']];
const YT='https://www.youtube-nocookie.com';
const MU={cur:null,playing:false,idx:0,audio:null,frame:null,files:null,title:'',url:null};
const musicLinks=()=>sanitizeMusic(data.settings.music);
function sanitizeMusic(a){
  return (Array.isArray(a)?a:[]).slice(0,60).map(m=>{
    if(!m||typeof m!=='object'||typeof m.id!=='string')return null;
    const b={id:m.id.slice(0,40),title:String(m.title||'').slice(0,80)};
    if(m.type==='youtube'){const list=/^[\w-]{10,64}$/.test(m.list||'')?m.list:'',video=/^[\w-]{11}$/.test(m.video||'')?m.video:'';return list||video?{...b,type:'youtube',list,video}:null}
    return null;
  }).filter(Boolean);
}
function parseMusic(txt){
  const s=String(txt||'').trim();
  if(/(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(s)){
    const list=(s.match(/[?&]list=([\w-]{10,64})/)||[])[1]||'',video=(s.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})(?![\w-])/)||[])[1]||'';
    if(!list&&!video)throw Error('Esse link do YouTube não tem vídeo nem playlist. Abra a playlist ou o álbum e use Compartilhar > Copiar link.');
    return {type:'youtube',list,video};
  }
  throw Error('Cole um link do YouTube ou YouTube Music. Músicas suas em MP3 entram em "arquivos do aparelho".');
}
function musicDb(fn,mode='readonly'){return new Promise((res,rej)=>{const o=indexedDB.open('GaragemMusica',1);o.onupgradeneeded=()=>o.result.createObjectStore('files',{keyPath:'id'});o.onerror=()=>rej(o.error);o.onsuccess=()=>{const db=o.result,tx=db.transaction('files',mode),rq=fn(tx.objectStore('files'));tx.oncomplete=()=>{db.close();res(rq&&rq.result)};tx.onerror=tx.onabort=()=>{db.close();rej(tx.error)}}})}
async function loadMusicFiles(){try{const ks=await musicDb(s=>s.getAll());MU.files=(ks||[]).map(({id,name,size})=>({id,name,size})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}))}catch(e){MU.files=[]}}
async function addMusicFiles(list){
  let n=0;for(const f of list){if(!/^audio\//.test(f.type)&&!/\.(mp3|m4a|aac|ogg|opus|flac|wav)$/i.test(f.name))continue;try{await musicDb(s=>s.put({id:uid(),name:f.name.replace(/\.[^.]+$/,'').slice(0,120),size:f.size,blob:f}),'readwrite');n++}catch(e){notify('Falha ao guardar as músicas: falta espaço no aparelho.');break}}
  await loadMusicFiles();if(n)notify(`${n} música(s) guardada(s) neste aparelho.`);
}
function musicAudio(){
  if(!MU.audio){const a=new Audio();a.preload='none';a.addEventListener('playing',()=>{MU.playing=true;musicUi()});a.addEventListener('pause',()=>{MU.playing=false;musicUi()});a.addEventListener('ended',()=>{if(MU.cur&&MU.cur.kind==='radio'){const c=MU.cur;MU.playing=false;musicUi();setTimeout(()=>{if(MU.cur===c&&!MU.playing&&a.ended)musicPlay(c)},4000)}else musicNext()}); // rádio que caiu: reconecta na mesma estação
    a.addEventListener('error',()=>{if(!a.getAttribute('src'))return;MU.playing=false;musicUi();notify(MU.cur&&MU.cur.kind==='radio'?'Falha ao abrir a rádio. Verifique a internet ou escolha outra estação.':'Não foi possível tocar este arquivo.')});MU.audio=a}
  return MU.audio;
}
const ytCmd=(func,args=[])=>{try{MU.frame&&MU.frame.contentWindow.postMessage(JSON.stringify({event:'command',func,args}),YT)}catch(e){}};
function musicDrop(){ // encerra a fonte atual
  if(MU.audio){MU.audio.pause();MU.audio.removeAttribute('src');MU.audio.load()}
  if(MU.url){URL.revokeObjectURL(MU.url);MU.url=null}
  if(MU.frame){MU.frame.remove();MU.frame=null}
  const b=$('#taMedia');if(b)b.hidden=true;$('#timeAttack').dataset.media='off';MU.playing=false;
}
function musicFrame(src,title){
  const b=$('#taMedia');b.hidden=false;$('#timeAttack').dataset.media='on';b.classList.toggle('yt',src.startsWith(YT));
  const f=document.createElement('iframe');f.title=title;f.setAttribute('allow','autoplay; encrypted-media');f.referrerPolicy='strict-origin-when-cross-origin';f.src=src;b.appendChild(f);MU.frame=f;return f;
}
async function musicPlay(cur,idx=0){if(barrado('Música'))return;themeStop();
  musicDrop();MU.cur=cur;MU.idx=idx;MU.title='';MU.mixed=false;
  try{localStorage.setItem('garagemTaMusic',JSON.stringify({kind:cur.kind,id:cur.id}))}catch(e){}
  if(cur.kind==='radio'){const a=musicAudio();a.src=`https://relay.rainwave.cc/${cur.id}.mp3`;a.volume=.8;MU.title='Rainwave · '+RADIOS.find(r=>r[0]===cur.id)[1];a.play().catch(()=>{})}
  else if(cur.kind==='files'){
    if(!MU.files)await loadMusicFiles();if(!MU.files.length){MU.cur=null;musicUi();return}
    MU.idx=(idx+MU.files.length)%MU.files.length;const f=MU.files[MU.idx];const rec=await musicDb(s=>s.get(f.id)).catch(()=>null);if(!rec)return;
    const a=musicAudio();MU.url=URL.createObjectURL(rec.blob);a.src=MU.url;a.volume=.8;MU.title=f.name;a.play().catch(()=>{});
  }else{
    const m=musicLinks().find(x=>x.id===cur.id);if(!m){MU.cur=null;musicUi();return}
    MU.title=m.title;
    if(m.type==='youtube'){
      const q=new URLSearchParams({enablejsapi:'1',playsinline:'1',rel:'0',autoplay:'1',origin:location.origin});if(m.list)q.set('list',m.list);
      const f=musicFrame(`${YT}/embed/${m.video||'videoseries'}?${q}`,'YouTube: '+m.title);f.addEventListener('load',()=>{try{f.contentWindow.postMessage(JSON.stringify({event:'listening',id:'ta'}),YT)}catch(e){}});MU.playing=true;
    }
  }
  if('mediaSession' in navigator&&MU.cur&&(cur.kind==='radio'||cur.kind==='files')){try{navigator.mediaSession.metadata=new MediaMetadata({title:MU.title,artist:'Garagem da Família'});[['play',musicToggle],['pause',musicToggle],['nexttrack',musicNext]].forEach(([k,f])=>navigator.mediaSession.setActionHandler(k,f))}catch(e){}}
  musicUi();
}
const musicType=()=>MU.cur&&(MU.cur.kind==='link'?(musicLinks().find(x=>x.id===MU.cur.id)||{}).type:MU.cur.kind);
// a música escolhida só começa na largada: antes dela, a escolha fica guardada na barra, sem tocar
const MU_WAIT='A música começa junto com a corrida.';
function musicPick(cur){
  if(ta.state==='running'){musicPlay(cur);return}
  musicDrop();MU.cur=cur;MU.idx=0;
  MU.title=cur.kind==='radio'?'Rainwave · '+RADIOS.find(r=>r[0]===cur.id)[1]:cur.kind==='files'?'Músicas do celular':(musicLinks().find(x=>x.id===cur.id)||{}).title||'';
  try{localStorage.setItem('garagemTaMusic',JSON.stringify({kind:cur.kind,id:cur.id}))}catch(e){}
  musicUi();notify(MU_WAIT);
}
function musicToggle(){
  if(MU.cur&&ta.state!=='running'&&!MU.playing){notify(MU_WAIT);return}
  if(!MU.cur){if(ta.state==='running')notify('Escolha a música antes de sair.');else openMusic();return}
  const t=musicType();
  if(t==='radio'){if(MU.playing)MU.audio.pause();else musicPlay(MU.cur)}          // rádio ao vivo: reabre no ponto atual
  else if(t==='files'){if(MU.audio&&MU.audio.getAttribute('src')){MU.playing?MU.audio.pause():MU.audio.play().catch(()=>{})}else musicPlay(MU.cur,MU.idx)}
  else if(t==='youtube'){if(!MU.frame){musicPlay(MU.cur);return}ytCmd(MU.playing?'pauseVideo':'playVideo');MU.playing=!MU.playing;musicUi()}
  else musicPlay(MU.cur);
}
function musicNext(){
  if(!MU.cur)return;if(ta.state!=='running'&&!MU.playing){notify(MU_WAIT);return}const t=musicType();
  if(t==='radio')musicPlay({kind:'radio',id:RADIOS[(RADIOS.findIndex(r=>r[0]===MU.cur.id)+1)%RADIOS.length][0]});
  else if(t==='youtube')ytCmd('nextVideo');else musicPlay(MU.cur,MU.idx+1);
}
function musicPause(){if(!MU.playing)return;const t=musicType();if(t==='radio'||t==='files')MU.audio.pause();else{ytCmd('pauseVideo');MU.playing=false}musicUi()}
function musicDuck(on){TH.duck=on;if(TH.audio)TH.audio.volume=on?TH_DUCK:TH_VOL;if(MU.audio)MU.audio.volume=on?.08:.8;if(MU.frame&&musicType()==='youtube')ytCmd('setVolume',[on?8:80])}
function onYtMessage(e){
  if(e.origin!==YT||!MU.frame||e.source!==MU.frame.contentWindow)return;let m;try{m=JSON.parse(e.data)}catch(x){return}
  const i=m&&m.info;
  // playlist do YouTube: assim que a lista chega, liga o modo aleatório e começa numa faixa sorteada
  if(!MU.mixed&&i&&Array.isArray(i.playlist)&&i.playlist.length>1){MU.mixed=true;ytCmd('setLoop',[true]);ytCmd('setShuffle',[true]);ytCmd('playVideoAt',[Math.random()*i.playlist.length|0])}
  if(m.event==='infoDelivery'&&i){if(i.videoData&&i.videoData.title)MU.title=String(i.videoData.title).slice(0,120);if(typeof i.playerState==='number'&&[0,1,2].includes(i.playerState))MU.playing=i.playerState===1;musicUi()}
  if(m.event==='onError'){notify('O dono deste vídeo não permite tocar fora do YouTube. Pulando.');ytCmd('nextVideo')}
}
function musicUi(){
  if(MU.playing&&TH.name)themeStop();
  const bar=$('#taMusic');if(!bar)return;const on=!!MU.cur;
  $('#timeAttack').dataset.music=on?'on':'off';bar.hidden=!(on||ta.state==='running'); // dirigindo, o tocador fica sempre no lugar
  taTitleUi();
  $('#taMusicTitle').textContent=on?(MU.title||'Música'):'';
  const p=$('#taMusicPlay');p.innerHTML=MU.playing?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>';p.setAttribute('aria-label',MU.playing?'Pausar música':'Tocar música');
}
async function openMusic(){
  if(barrado('Música'))return;
  if(!MU.files)await loadMusicFiles();
  const box=$('#taMusicSheet'),links=musicLinks(),sel=(k,id)=>MU.cur&&MU.cur.kind===k&&MU.cur.id===id?' sel':'';
  const label={youtube:'YouTube'};
  box.innerHTML=`<div class="sheet mu-sheet"><h2>Música da viagem</h2><p class="lp-note">Escolha antes de sair: a música começa junto com a corrida. Ao dirigir, use só a barra de cima.</p>
  <h3>Rádio de games</h3><div class="mu-row">${RADIOS.map(([id,n])=>`<button type="button" class="btn small${sel('radio',id)}" data-mu-radio="${id}">${n}</button>`).join('')}</div><p class="lp-note">Rainwave, rádio gratuita e ao vivo. <a href="https://rainwave.cc" target="_blank" rel="noopener">rainwave.cc</a></p>
  <h3>Meus links (YouTube)</h3>${links.map(m=>`<div class="mu-item"><button type="button" class="btn small${sel('link',m.id)}" data-mu-link="${esc(m.id)}"><b>${esc(m.title)}</b><small>${label[m.type]}${m.list?' · playlist':''}</small></button><button type="button" class="btn small danger" data-mu-del="${esc(m.id)}" aria-label="Apagar ${esc(m.title)}">✕</button></div>`).join('')||'<p class="lp-note">Nenhum link salvo ainda.</p>'}
  <form id="muForm"><label for="muUrl">Colar link (fica salvo)</label><textarea id="muUrl" rows="2" placeholder="Playlist, álbum ou vídeo do YouTube / YouTube Music" required></textarea><input id="muName" maxlength="80" placeholder="Nome para identificar (ex.: Trilhas de corrida)" aria-label="Nome"><p class="mu-err" id="muErr" role="alert" hidden></p><button type="submit" class="btn primary small">Salvar link</button></form>
  <h3>Músicas do celular</h3><p class="lp-note">${MU.files.length?`${MU.files.length} música(s), ${formatBytes(MU.files.reduce((s,f)=>s+(f.size||0),0))}. Tocam sem internet e não entram no backup.`:'Escolha arquivos MP3, M4A, OGG ou FLAC. Ficam guardados só neste aparelho.'}</p><div class="mu-row">${MU.files.length?`<button type="button" class="btn small${sel('files','all')}" data-mu-files>Tocar</button>`:''}<label class="btn small">Adicionar músicas<input type="file" id="muFiles" accept="audio/*,.mp3,.m4a,.ogg,.opus,.flac" multiple hidden></label>${MU.files.length?'<button type="button" class="btn small danger" data-mu-clear>Apagar todas</button>':''}</div>
  <div class="lp-actions">${MU.cur?'<button type="button" class="btn" data-mu-off>Desligar música</button>':''}<button type="button" class="btn primary" data-mu-close>Pronto</button></div></div>`;
  box.classList.add('open');
  $('#muForm').onsubmit=e=>{e.preventDefault();try{const m=parseMusic($('#muUrl').value),names={youtube:'YouTube'};data.settings.music=[...links,{id:uid(),title:$('#muName').value.trim()||`${names[m.type]} ${links.filter(x=>x.type===m.type).length+1}`,...m}];if(saveQuiet()!==false)openMusic()}catch(err){const x=$('#muErr');x.hidden=false;x.textContent=err.message}};
  $('#muFiles').onchange=async e=>{await addMusicFiles([...e.target.files]);openMusic()};
}
async function onMusicClick(e){
  const box=$('#taMusicSheet'),t=q=>e.target.closest(q),close=()=>box.classList.remove('open');
  if(e.target===box||t('[data-mu-close]')){close();return}
  let b;
  if(b=t('[data-mu-radio]')){musicPick({kind:'radio',id:b.dataset.muRadio});close()}
  else if(b=t('[data-mu-link]')){musicPick({kind:'link',id:b.dataset.muLink});close()}
  else if(t('[data-mu-files]')){musicPick({kind:'files',id:'all'});close()}
  else if(b=t('[data-mu-del]')){if(MU.cur&&MU.cur.id===b.dataset.muDel){musicDrop();MU.cur=null;musicUi()}data.settings.music=musicLinks().filter(m=>m.id!==b.dataset.muDel);saveQuiet();openMusic()}
  else if(t('[data-mu-clear]')){if(!await askConfirm('Apagar todas as músicas guardadas neste app? Os arquivos originais do celular não são afetados.'))return;if(MU.cur&&MU.cur.kind==='files'){musicDrop();MU.cur=null;musicUi()}await musicDb(s=>s.clear(),'readwrite').catch(()=>{});await loadMusicFiles();openMusic()}
  else if(t('[data-mu-off]')){musicDrop();MU.cur=null;try{localStorage.removeItem('garagemTaMusic')}catch(x){}musicUi();close()}
}
function restoreMusicChoice(){ // deixa a última escolha pronta na barra, sem tocar sozinha
  if(MU.cur)return;let c=null;try{c=JSON.parse(localStorage.getItem('garagemTaMusic')||'null')}catch(e){}
  if(!c)return;
  if(c.kind==='radio'&&RADIOS.some(r=>r[0]===c.id)){MU.cur={kind:'radio',id:c.id};MU.title='Rainwave · '+RADIOS.find(r=>r[0]===c.id)[1]}
  else if(c.kind==='files'){MU.cur={kind:'files',id:'all'};MU.title='Músicas do celular'}
  else if(c.kind==='link'){const m=musicLinks().find(x=>x.id===c.id);if(m){MU.cur={kind:'link',id:m.id};MU.title=m.title}}
}
function installV38(){
  $('#taRouteBtn').addEventListener('click',openRouteSheet);$('#taFineBtn').addEventListener('click',openFines);$('#taBoardSheet').addEventListener('click',onFineClick);$('#taBoardSheet').addEventListener('click',onRouteClick);
  $('#taCall').addEventListener('click',e=>{if(e.target.closest('[data-call-yes]'))callAnswer();else if(e.target.closest('[data-call-no]'))callEnd('no')});
  $('#taViewBtn').addEventListener('click',cycleView);camBtnBind($('#taCamBtn'));$('#taTexBtn').addEventListener('click',()=>{setPref2('garagemTaTex',texPref()?'0':'1');texUi()});$('#ta3dBtn').addEventListener('click',cycleView);view3dUi();
  $('#taLightBtn').addEventListener('click',cycleLight);setInterval(()=>{if(!document.hidden){applyLight();view3dApply()}},30000);
  $('#taShareBtn').addEventListener('click',openShareSheet);$('#taBoardSheet').addEventListener('click',onShareClick);$('#taBoardSheet').addEventListener('input',onShareInput);shareUi();
  $('#taTrafficToggle').addEventListener('click',()=>{ta.trafficOn=!ta.trafficOn;setPref('garagemTaTraffic',ta.trafficOn);taOptionsUi();tfTick();
    if(!ta.trafficOn)tfHush();else if(ta.sound){const who=TF_CHARS[Math.random()*TF_CHARS.length|0];tfPlay(tfClip(who.id||who.lang,'passed',Math.random()*who.passed.length|0))}});
  $('#taGhostToggle').addEventListener('click',()=>{if(ta.state!=='idle')return;ta.ghostsOn=!ta.ghostsOn;setPref('garagemTaGhosts',ta.ghostsOn);taOptionsUi();if(ta.ghostsOn){if(ta.lastFix)evalGhosts(ta.lastFix);else idlePosition()}else setGhosts(null,[])});
  $('#taBeepTest').addEventListener('click',()=>{speedVoice(true);notify('Se não ouviu a voz, aumente o volume de mídia do celular.')});
  $('#taMusicBtn').addEventListener('click',openMusic);$('#taMusicTitle').addEventListener('click',openMusic);
  $('#taMusicPlay').addEventListener('click',musicToggle);$('#taMusicNext').addEventListener('click',musicNext);
  $('#taMusicSheet').addEventListener('click',onMusicClick);$('#taRoad').addEventListener('click',openLimitPicker);
  $('#taGhostInfo').addEventListener('click',e=>{if(e.target.closest('#taBoardBtn')&&ta.ghostRoute)openBoard(ta.ghostRoute);else if(e.target.closest('#taBossBtn')&&ta.state==='idle'){if(ta.bossRota)ta.bossRota=null;else ta.boss=!ta.boss;if(ta.boss&&!ta.ghostsOn){ta.ghostsOn=true;taOptionsUi()}setGhosts(null,[]);evalGhosts(ta.lastFix);renderGhostInfo()}});
  $('#taBoardSheet').addEventListener('click',e=>{if(e.target===e.currentTarget||e.target.closest('[data-board-close]'))e.currentTarget.classList.remove('open')});
  window.addEventListener('message',onYtMessage);
  document.addEventListener('keydown',e=>{const b=$('#taBoardSheet').classList.contains('open')?$('#taBoardSheet'):$('#taMusicSheet');if(e.key==='Escape'&&b.classList.contains('open')&&!$('#confirmBack').classList.contains('open')){b.classList.remove('open');e.stopPropagation()}},true);
}


// ===== 4.0.0: tolerância, carro do motorista, vozes e campeonatos =====
function spendTol(x){return;
  if(ta.tol>=1)return;const antes=tolStage(ta.tol||0);
  let novo=Math.min(1,(ta.tol||0)+x);if(antes<2&&novo>.95)novo=.95; // a faixa de 5% dura menos que um intervalo do GPS: a barra para nela uma vez, para o aviso tocar
  ta.tol=novo;
  const agora=tolStage(ta.tol);if(agora>antes&&agora<3){sfxStop();sfxPlay(agora===1?'w25':'w5')}
  if(ta.tol>=1){
    const a=sfxAudio('w5'),vazia=()=>{if(ta.tol>=1&&ta.state==='running'){sfxStop();say('empty',4)}};
    if(a&&!a.paused&&!a.ended)a.addEventListener('ended',vazia,{once:true});else vazia(); // a fala de barra vazia espera o aviso de 5% terminar
    notify(ta.champ?`Tolerância esgotada: −${CUP_PEN} pontos nesta etapa.`:'Tolerância esgotada: este tempo ficará em vermelho no ranking.');
  }
}

// --- carro do motorista ---
const carOk=c=>{const i=(x,n)=>Number.isInteger(x)&&x>=0&&x<n?x:0;return {m:i(c&&c.m,CARS.length),c:i(c&&c.c,CAR_COLORS.length)}};
// --- 4.26.0: loja. As moedas de cada tempo salvo vão para a carteira (data.shop, entra no backup); os carros são comprados com elas.
// 4.36.0: todos começam bloqueados, menos o Kart, que é sempre livre e não se vende
// 4.27.0: multas. Acabou a barra e as moedas da corrida: multa (art. 218 do CTB; 1 moeda = R$ 1). Em aberto, bloqueia recursos;
// sem saldo, dá para vender carros (menos o Kart) a 70% e recomprar pelo preço cheio
const KART=9,CLASSICO=[600,300,350,400,500,600,450,500,550,0],PRECO=i=>i<EXO?CLASSICO[i]:i<SEC?(i-EXO+1)*850:[15000,20000,25000,30000,50000][i-SEC],REVENDA=i=>Math.round(PRECO(i)*.7);
// 4.42.0: carros secretos. 20 a 23 aparecem com a chave do campeonato vencido (Bronze a Platina); o 24 (Lupus) com as 134 chaves:
// 4 de campeonatos, 50 no mapa, 30 corridas perfeitas em pistas salvas (até 3 por pista), 25 viagens e 25 rotas perfeitas.
// Selo Bom Condutor: perdido com multa em aberto ou em 5 chegadas seguidas com a barra vazia; sem ele os secretos ficam bloqueados. Secretos não se vendem
const CH={MAPA:50,CORRIDA:30,POR_PISTA:3,VIAGEM:25,ROTA:25,TOTAL:134,KM:5,COM_LIMITE:80,SELO:1000,SEGUIDAS:5};
const teto=(n,max)=>Number.isFinite(+n)&&n>0?Math.min(max,Math.floor(n)):0;
function sanitizeChaves(c){c=c&&typeof c==='object'?c:{};const p={};for(const [k,n] of Object.entries(c.p&&typeof c.p==='object'?c.p:{}).slice(0,200))if(teto(n,CH.POR_PISTA))p[k]=teto(n,CH.POR_PISTA);
  return {c:CUPS.map(x=>x.id).filter(id=>Array.isArray(c.c)&&c.c.includes(id)),m:teto(c.m,CH.MAPA),p,v:teto(c.v,CH.VIAGEM),r:teto(c.r,CH.ROTA)}}
const chCorrida=c=>Math.min(CH.CORRIDA,Object.values(c.p).reduce((t,n)=>t+n,0));
const chTotal=(c=shop().ch)=>c.c.length+c.m+chCorrida(c)+c.v+c.r;
const visivel=(i,s=shop())=>i<SEC||SAFE.carroLiberado(data,i);
const temSelo=()=>true;
const usavel=(i,s=shop())=>carLivre(i,s)&&(i<SEC||temSelo(s));
const GRAV={media:{n:'Média',v:130,p:4,f:'até 20% acima'},grave:{n:'Grave',v:195,p:5,f:'de 20% a 50% acima'},grav:{n:'Gravíssima (3x)',v:880,p:7,f:'mais de 50% acima'}},DIA=864e5;
const inteiros=(a,min,max)=>[...new Set((Array.isArray(a)?a:[]).filter(i=>Number.isInteger(i)&&i>=min&&i<max))];
function sanitizeShop(x){x=x&&typeof x==='object'?x:{};const n=Number(x.saldo),m=(Array.isArray(x.multas)?x.multas:[]).filter(m=>m&&GRAV[m.g]&&typeof m.id==='string'&&Number.isFinite(m.at)).slice(-200)
  .map(m=>({id:m.id,at:m.at,g:m.g,vel:Math.round(Number(m.vel)||0),lim:Math.round(Number(m.lim)||0),adv:!!m.adv,pago:Number(m.pago)||0}));
  const sl=x.selo&&typeof x.selo==='object'?x.selo:{};
  return {saldo:Number.isFinite(n)&&n>0?Math.floor(n):0,carros:inteiros(x.carros,0,CARS.length).filter(i=>i!==KART),multas:m,ch:sanitizeChaves(x.ch),selo:{s:teto(sl.s,CH.SEGUIDAS),x:!!sl.x}}}
const shop=()=>sanitizeShop(data.shop);
// na loja e na venda, do mais barato ao mais caro: o CSS empilha de baixo para cima (o Kart fica embaixo)
const porPreco=()=>CARS.map((_,i)=>i).filter(i=>visivel(i)).sort((a,b)=>PRECO(a)-PRECO(b));
const carLivre=(i,s=shop())=>i===KART||s.carros.includes(i)||(i>=SEC&&SAFE.carroLiberado(data,i));
function shopCredit(n){const s=shop();s.saldo+=Math.max(0,Math.floor(Number(n)||0));data.shop=s}
const moedas=n=>n.toLocaleString('pt-BR');
const abertas=(s=shop())=>s.multas.filter(m=>!m.adv&&!m.pago);
const multaAberta=()=>abertas().length>0;
const valorMulta=(m,t=Date.now())=>Math.round(GRAV[m.g].v*(t-m.at<=30*DIA?.8:1)); // 20% de desconto em até 30 dias (art. 284)
const devido=(s=shop())=>abertas(s).reduce((t,m)=>t+valorMulta(m),0);
function barrado(o){if(!multaAberta())return false;notify(`${o}: bloqueado até pagar a multa.`);return true}
// gravidade pelo maior excesso da corrida, já descontada a margem do radar (Res. CONTRAN 798/2020: 7 km/h; acima de 107 km/h, 7%)
const considerada=v=>Math.round(v<=107?v-7:v*.93);
function excesso(){const e=ta.exc,c=considerada(e.vel),pct=(c-e.lim)/e.lim;return {g:pct>.5?'grav':pct>.2?'grave':'media',vel:e.vel,lim:e.lim}}
function fiscal(){return; // Safe: sem multas de jogo
  if(ta.state!=='running')return;const lm=currentLimit(),v=ta.speed;
  // só limite real (placa/mapa, radar ou escolhido por você): o estimado pelo CTB não autua. A margem do radar só pesa na gravidade: barra e moedas esgotadas sempre geram multa
  if(lm&&lm.src!=='ctb'&&ta.speedAt&&Date.now()-ta.speedAt<6000&&v>overAt(lm.value)&&(!ta.exc||v/lm.value>ta.exc.vel/ta.exc.lim))ta.exc={vel:Math.round(v),lim:lm.value};
  if(!ta.multa&&ta.exc&&(ta.tol||0)>=1&&Math.floor(ta.coins||0)<1)multar();
}
function multar(){
  const s=shop(),x=excesso(),id=uid(),agora=Date.now();
  const adv=x.g==='media'&&!s.multas.some(m=>agora-m.at<365*DIA); // art. 267: 1ª média em 12 meses é só advertência
  s.multas.push({id,at:agora,g:x.g,vel:x.vel,lim:x.lim,adv,pago:0});data.shop=s;ta.multa=id;
  persist(adv?'Advertência de trânsito':'Multa de trânsito',`${GRAV[x.g].n} · ${x.vel} km/h em via de ${x.lim}`);
  multaAviso(adv);
}
function multaAviso(adv){
  rlog('x',adv?1:0);
  if(!adv){musicDrop();musicUi();themeStop();coClear();egClear()}
  notify(adv?'Advertência por excesso de velocidade. Na próxima, haverá multa.':'Você foi multado. Música, rotas, pistas, linha de cura e moedas altas ficam bloqueadas até pagar.');
  const fala=n=>{if(!navSpeak(adv?'advertencia':'multa')&&n)setTimeout(()=>fala(n-1),2000)};fala(20); // espera a voz de velocidade terminar
}
function fiscalFim(){ // o excesso pode ter aumentado depois do aviso: a multa fica com o maior
  if(!ta.multa||!ta.exc)return;const s=shop(),m=s.multas.find(m=>m.id===ta.multa),x=excesso(),ord=['media','grave','grav'];
  if(m&&ord.indexOf(x.g)>ord.indexOf(m.g)){const era=m.adv;Object.assign(m,{g:x.g,vel:x.vel,lim:x.lim,adv:false});data.shop=s;persist('Multa de trânsito',`agravada: ${GRAV[x.g].n}`);if(era)multaAviso(false)}
  if(multaAberta()){navSet(null);ta.pistaId=null}
}
async function shopBuy(i,depois){
  if(barrado('Comprar carro'))return;
  if(!visivel(i))return;
  if(i>=SEC&&!temSelo()){notify('Sem o selo Bom Condutor os carros secretos ficam bloqueados.');return}
  const nome=CARS[i][0],preco=PRECO(i),falta=preco-shop().saldo;
  if(falta>0){notify(`${nome} custa ${moedas(preco)} moedas. Faltam ${moedas(falta)}.`);return}
  if(!await askConfirm(`Comprar ${nome} por ${moedas(preco)} moedas? Sobram ${moedas(-falta)}.`))return;
  const s=shop();if(carLivre(i,s)||s.saldo<preco)return;s.saldo-=preco;s.carros.push(i);data.shop=s;
  if(persist('Carro comprado',`${nome} · ${preco} moedas`)){depois();chUi&&chUi.compra(nome,carSvg({m:i,c:prefCar().c},150,270),moedas(preco),moedas(shop().saldo))}
}
function openFines(){
  if(ta.state!=='idle')return;const s=shop(),ab=abertas(s),total=devido(s),b=$('#taBoardSheet'),data_=t=>new Date(t).toLocaleDateString('pt-BR');
  const li=m=>`<li class="multa${m.adv||m.pago?' quitada':''}"><div><strong>${m.adv?'Advertência':'Multa '+GRAV[m.g].n}</strong><small>${data_(m.at)} · ${m.vel} km/h em via de ${m.lim} · ${GRAV[m.g].f} · ${GRAV[m.g].p} pontos</small></div>${m.adv?'<em>sem cobrança</em>':m.pago?`<em>paga em ${data_(m.pago)}</em>`:`<button type="button" class="btn small primary" data-multa-pagar="${esc(m.id)}">Pagar ${moedas(valorMulta(m))}</button>`}</li>`;
  const vende=ab.length&&s.saldo<total?porPreco().filter(i=>i!==KART&&i<SEC&&carLivre(i,s)):[];
  b.innerHTML=`<div class="sheet mu-sheet"><h2>Selo e multas</h2>${seloHtml(s)}<p class="lp-note">Carteira: <b>${moedas(s.saldo)}</b> moedas${ab.length?` · a pagar: <b>${moedas(total)}</b> (com 20% de desconto até 30 dias)`:' · nada em aberto'}</p>
    <ul class="multas">${[...s.multas].reverse().slice(0,20).map(li).join('')||'<li class="quitada">Nenhuma multa.</li>'}</ul>
    ${vende.length?`<h3 class="car-h">Vender veículo (70% do preço)</h3><div class="car-models">${vende.map(i=>`<button type="button" data-vender="${i}">${carSvg({m:i,c:prefCar().c},40,72)}<span>${CARS[i][0]}</span><em class="car-preco">+ ${moedas(REVENDA(i))}</em></button>`).join('')}</div>`:''}
    <div class="lp-actions"><button type="button" class="btn primary" data-board-close>Fechar</button></div></div>`;
  b.classList.add('open');
}
function seloHtml(s){
  const tem=temSelo(s),motivo=s.selo.x?`5 chegadas seguidas com a tolerância vazia${abertas(s).length?' e multa em aberto':''}`:abertas(s).length?'multa em aberto: pague para recuperar':'';
  return `<div class="selo${tem?'':' perdido'}"><img src="fx/selo.webp" alt="Selo Bom Condutor"><div><strong>${tem?'Selo Bom Condutor ativo':'Selo perdido'}</strong><small>${tem?(s.selo.s?`${s.selo.s} de 5 chegadas seguidas com a barra vazia`:'Carros secretos liberados'):motivo+'. Carros secretos bloqueados'}</small></div>${s.selo.x?`<button type="button" class="btn small primary" data-selo-pagar>Readquirir por ${moedas(CH.SELO)}</button>`:''}</div>`;
}
async function onFineClick(e){
  const p=e.target.closest('[data-multa-pagar]'),v=e.target.closest('[data-vender]'),q=e.target.closest('[data-selo-pagar]');if(!p&&!v&&!q)return;
  if(q){const t=shop();if(!t.selo.x)return;if(t.saldo<CH.SELO){notify(`O selo custa ${moedas(CH.SELO)} moedas. Faltam ${moedas(CH.SELO-t.saldo)}.`);return}
    if(!await askConfirm(`Readquirir o selo Bom Condutor por ${moedas(CH.SELO)} moedas?`))return;
    const u=shop();if(!u.selo.x||u.saldo<CH.SELO)return;u.saldo-=CH.SELO;u.selo={s:0,x:false};data.shop=u;persist('Selo readquirido',`${CH.SELO} moedas`);drawMyCar();updateGauge();taOptionsUi();return openFines()}
  const s=shop();
  if(p){const m=abertas(s).find(m=>m.id===p.dataset.multaPagar);if(!m)return;const q=valorMulta(m);if(s.saldo<q){notify(`Faltam ${moedas(q-s.saldo)} moedas. Venda um veículo.`);return}
    s.saldo-=q;m.pago=Date.now();data.shop=s;persist('Multa paga',`${q} moedas`);if(!multaAberta())notify('Multas quitadas. Tudo liberado.')}
  else{const i=Number(v.dataset.vender);if(i===KART||i>=SEC||!carLivre(i,s))return;if(!await askConfirm(`Vender ${CARS[i][0]} por ${moedas(REVENDA(i))} moedas? Para tê-lo de volta, custa ${moedas(PRECO(i))}.`))return;
    const t=shop();if(!carLivre(i,t))return;t.saldo+=REVENDA(i);t.carros=t.carros.filter(x=>x!==i);data.shop=t;persist('Carro vendido',`${CARS[i][0]} · ${REVENDA(i)} moedas`);drawMyCar();updateGauge()}
  taOptionsUi();openFines();
}
function prefCar(){try{const c=carOk(JSON.parse(localStorage.getItem(CAR_KEY)));return usavel(c.m)?c:{m:KART,c:c.c}}catch(e){return {m:KART,c:0}}}
const myCar=()=>ta.champ?ta.champ.car:prefCar();
const carSvg=(c,w=29,h=52)=>`<svg viewBox="0 0 40 72" width="${w}" height="${h}" aria-hidden="true">${carArt(c.m,c.c)}</svg>`;
const tfSvg=(look,w,h)=>`<svg viewBox="0 0 40 72" width="${w}" height="${h}" aria-hidden="true">${carArt(look.m,look.c,'t')}</svg>`; // trânsito: veículos de passeio
function drawMyCar(){
  if(!ta.map)return;const L=window.L,c=myCar(),at=ta.mapMe?ta.mapMe.getLatLng():ta.mapCenter,el=document.createElement('div');
  if(ta.mapMe)ta.mapMe.remove();
  el.className='gh me';el.style.setProperty('--gc',carColor(c));el.hidden=!at||!!(ta.meEl&&ta.meEl.hidden);
  el.innerHTML=`<div class="gh-car">${carSvg(c,36,64)}</div><div class="gh-tag">Você</div>`;
  window.GFJogo?.vestir?.(el);
  ta.mapMe=L.marker(at||[0,0],{icon:L.divIcon({className:'gh-icon',html:el,iconSize:[60,60],iconAnchor:[30,30]}),interactive:false,keyboard:false,zIndexOffset:5000}).addTo(ta.map);ta.meEl=el;
}
const carPicker=c=>{const b=i=>`<button type="button" data-car-m="${i}" aria-pressed="${i===c.m}" style="--gc:${carColor({m:i,c:c.c})}">${carSvg({m:i,c:c.c},40,72)}<span>${CARS[i][0]}</span></button>`,
  grupo=(titulo,l)=>l.length?`<h3 class="car-h">${titulo}</h3><div class="car-models" role="group" aria-label="${titulo}">${l.map(b).join('')}</div>`:'',meus=porPreco().filter(i=>usavel(i));
  return `<div class="car-pick" data-m="${c.m}" data-c="${c.c}">${grupo('Secretos',meus.filter(i=>i>=SEC))}${grupo('Exóticos',meus.filter(i=>i>=EXO&&i<SEC))}${grupo('Clássicos da garagem',meus.filter(i=>i<EXO))}<div class="car-colors" role="group" aria-label="Cor" ${c.m>=EXO?'hidden':''}>${CAR_COLORS.map((x,i)=>`<button type="button" data-car-c="${i}" aria-pressed="${i===c.c}" aria-label="${x[0]}" style="--gc:${x[1]}"></button>`).join('')}</div><p class="muted">Compras de carros só na Garagem.</p></div>`}
function onCarPick(e){ // devolve a nova escolha, ou null se o toque não foi no seletor
  const b=e.target.closest('[data-car-m],[data-car-c]'),box=b&&b.closest('.car-pick');if(!box)return null;
  if(b.dataset.carM)box.dataset.m=b.dataset.carM;else box.dataset.c=b.dataset.carC;
  const c=carOk({m:Number(box.dataset.m),c:Number(box.dataset.c)});
  box.querySelectorAll('[data-car-m]').forEach(x=>{x.setAttribute('aria-pressed',Number(x.dataset.carM)===c.m);x.style.setProperty('--gc',carColor({m:Number(x.dataset.carM),c:c.c}));if(Number(x.dataset.carM)<EXO)x.querySelector('svg').outerHTML=carSvg({m:Number(x.dataset.carM),c:c.c},40,72)});
  box.querySelector('.car-colors').hidden=c.m>=EXO;
  box.querySelectorAll('[data-car-c]').forEach(x=>x.setAttribute('aria-pressed',Number(x.dataset.carC)===c.c));
  return c;
}
function openCarSheet(){
  if(ta.state!=='idle'||ta.champ)return;const b=$('#taBoardSheet');
  b.innerHTML=`<div class="sheet mu-sheet"><h2>Seu carro</h2>${carPicker(prefCar())}<div class="lp-actions"><button type="button" class="btn primary" data-board-close>Pronto</button></div></div>`;
  b.classList.add('open');b.querySelector('[data-board-close]').focus({preventScroll:true});
}

// --- vozes: arquivos do app, tocados sem internet. Só as de velocidade e radar abaixam a música ---
const VOICES={over:['acima-1','acima-2','acima-3','acima-4','acima-5'],behind:['atras-1','atras-2'],pos1:['pos-1'],pos2:['pos-2'],pos3:['pos-3'],
  fly:['voando-1','voando-2','voando-3'],empty:['tolerancia-vazia'],good:['final-bom'],bad:['final-ruim'],cancel:['corrida-cancelada'],
  nav:['nav/dir-ja','nav/dir-50','nav/dir-100','nav/dir-200','nav/dir-300','nav/dir-500','nav/esq-ja','nav/esq-50','nav/esq-100','nav/esq-200','nav/esq-300','nav/esq-500','nav/mdir-ja','nav/mdir-50','nav/mdir-100','nav/mdir-200','nav/mdir-300','nav/mdir-500','nav/mesq-ja','nav/mesq-50','nav/mesq-100','nav/mesq-200','nav/mesq-300','nav/mesq-500','nav/ret-ja','nav/ret-50','nav/ret-100','nav/ret-200','nav/ret-300','nav/ret-500','nav/fim-ja','nav/fim-50','nav/fim-100','nav/fim-200','nav/fim-300','nav/fim-500','nav/recalc','nav/inicio','nav/multa','nav/advertencia','nav/rot0-ja','nav/rot0-50','nav/rot0-100','nav/rot0-200','nav/rot0-300','nav/rot0-500','nav/rot1-ja','nav/rot1-50','nav/rot1-100','nav/rot1-200','nav/rot1-300','nav/rot1-500','nav/rot2-ja','nav/rot2-50','nav/rot2-100','nav/rot2-200','nav/rot2-300','nav/rot2-500','nav/rot3-ja','nav/rot3-50','nav/rot3-100','nav/rot3-200','nav/rot3-300','nav/rot3-500','nav/rot4-ja','nav/rot4-50','nav/rot4-100','nav/rot4-200','nav/rot4-300','nav/rot4-500','nav/rot5-ja','nav/rot5-50','nav/rot5-100','nav/rot5-200','nav/rot5-300','nav/rot5-500','nav/rot6-ja','nav/rot6-50','nav/rot6-100','nav/rot6-200','nav/rot6-300','nav/rot6-500']}; // 4.23.0: instruções de curva
const FLY_KMH=100,FLY_REARM=95; // "voando": toca ao passar de 100 km/h e só volta a tocar depois de cair a 95
const VO={buf:new Map(),raw:new Map(),bag:{},until:0,prio:0,stop:null,seq:0};
function loadVoices(){Object.values(VOICES).flat().forEach(n=>{if(VO.raw.has(n))return;VO.raw.set(n,fetch(`audio/${n}.mp3`).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).catch(()=>{VO.raw.delete(n);return null}))})}
async function voiceBuffer(n){
  if(VO.buf.has(n))return VO.buf.get(n);loadVoices();const raw=await VO.raw.get(n);if(!raw||!taAudio)return null;
  const b=await taAudio.decodeAudioData(raw.slice(0));VO.buf.set(n,b);return b;
}
function nextVoice(kind){ // sorteio sem repetir até tocar todas
  let g=VO.bag[kind];if(!g||!g.length){g=VOICES[kind].slice();for(let i=g.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[g[i],g[j]]=[g[j],g[i]]}if(g.length>1&&g[g.length-1]===VO.last)g.unshift(g.pop());VO.bag[kind]=g}
  return VO.last=g.pop();
}
function voiceStop(){VO.depois=null;VO.falando=false;tfHush();VO.seq++;if(VO.stop){try{VO.stop()}catch(e){}}VO.stop=null;VO.until=0;VO.prio=0;if(VO.ducked){VO.ducked=false;musicDuck(false)}}
function voiceEnd(seq,fim){
  if(seq!==VO.seq||VO.falando&&!fim)return;const d=VO.depois;VO.depois=null;if(d&&d(seq))return; // depois da frase gravada vem o nome da rua
  voiceStop();
}
// --- 4.23.0: fala das curvas. A frase é gravada; o nome da rua é dito pela voz do próprio Android, se houver uma instalada em português.
// Abaixa a música só enquanto fala. O aviso de velocidade e a chegada continuam na frente
function navSpeak(clip,nome){
  if(!ta.sound||CALL.quiet)return true;
  if(VO.until>Date.now()&&VO.prio>=2.5)return false;
  voiceStop();const seq=VO.seq;VO.prio=2.5;VO.until=Date.now()+6000;VO.ducked=true;musicDuck(true);
  if(nome)VO.depois=()=>{const S=window.speechSynthesis,v=S&&S.getVoices().find(v=>/^pt/i.test(v.lang)&&v.localService);if(!v)return false;
    const u=new SpeechSynthesisUtterance(window.GFNav.rua(nome));u.voice=v;u.lang=v.lang;u.rate=1.05;VO.falando=true;VO.stop=()=>S.cancel();u.onend=u.onerror=()=>voiceEnd(seq,true);VO.until=Date.now()+5000;setTimeout(()=>voiceEnd(seq,true),5000);S.speak(u);return true};
  playVoice('nav/'+clip,seq).catch(()=>voiceEnd(seq,true));
  return true;
}
// prio: 5 chegada, 4 barra vazia, 3 velocidade, 2 posição, 1.5 voando, 1 atrás. Uma fala só interrompe outra de prioridade menor. Devolve false se não pôde falar agora
// chegada sem passar do limite nenhuma vez: a sua gravação "Perfect", no lugar da voz de chegada
let perfectA=null,perfectAte=0;
function perfectVoz(){
  if(!ta.sound)return;voiceStop();const seq=VO.seq;VO.prio=5;VO.until=perfectAte=Date.now()+8400;VO.ducked=true;musicDuck(true);
  if(TH.audio&&TH.name==='perfeito')TH.audio.volume=.35; // a música toca junto, por baixo da voz; volta ao normal quando ela termina
  perfectA=perfectA||new Audio('audio/perfect.mp3');VO.stop=()=>{perfectA.pause();perfectAte=0};
  perfectA.onended=()=>voiceEnd(seq);try{perfectA.currentTime=0}catch(e){}perfectA.play().catch(()=>{if(seq===VO.seq)voiceStop()});
}
function say(kind,prio,{force,duck,fallback}={}){
  if(!ta.sound&&!force)return false;
  if(VO.until>Date.now()&&VO.prio>=prio&&!force)return false;
  voiceStop();const seq=VO.seq,n=nextVoice(kind);rlog('v',n);VO.prio=prio;VO.until=Date.now()+4000;
  if(duck){VO.ducked=true;musicDuck(true)}
  playVoice(n,seq).catch(()=>{if(seq!==VO.seq)return;voiceStop();if(fallback)fallback()});
  return true;
}
async function playVoice(n,seq){
  taAudioUnlock();
  if(taAudio&&taAudio.state!=='running')await Promise.race([taAudio.resume().catch(()=>{}),new Promise(r=>setTimeout(r,250))]);
  const b=taAudio?await voiceBuffer(n).catch(()=>null):null;if(seq!==VO.seq)return;
  if(b&&taAudio&&taAudio.state==='running'){
    const src=taAudio.createBufferSource(),t0=taAudio.currentTime;src.buffer=b;src.connect(taAudio.destination);src.onended=()=>voiceEnd(seq);src.start();
    VO.stop=()=>{src.onended=null;src.stop()};VO.until=Date.now()+b.duration*1000+100;
    setTimeout(()=>{if(seq===VO.seq&&taAudio&&taAudio.currentTime===t0){try{taAudio.close()}catch(e){}taAudio=null;voiceFile(n,seq).catch(()=>voiceEnd(seq))}},220); // relógio parado = áudio travado
    setTimeout(()=>voiceEnd(seq),b.duration*1000+600);
  }else await voiceFile(n,seq);
}
async function voiceFile(n,seq){
  const a=new Audio(`audio/${n}.mp3`);VO.stop=()=>{a.onended=null;a.pause()};a.onended=()=>voiceEnd(seq);VO.until=Date.now()+11000;setTimeout(()=>voiceEnd(seq),11000);await a.play();
}
// --- músicas do app: na espera da largada, sorteadas (de dia umas, de noite outras, sem repetir a anterior); uma na chegada ---
const THEMES={dia:['audio/tema-menu.mp3','audio/tema-menu-2.mp3'],noite:['audio/tema-noite-1.mp3','audio/tema-noite-2.mp3'],chefe:'audio/tema-chefe.mp3',madrugada:['audio/tema-madrugada.mp3'],fim:'audio/tema-fim.mp3',perfeito:'audio/tema-perfect.mp3',natalDia:['audio/tema-natal-dia.mp3'],neon:['audio/tema-neon.mp3'],natalNoite:['audio/tema-natal-noite.mp3'],anonovoDia:['audio/tema-anonovo-dia.mp3'],anonovoNoite:['audio/tema-anonovo-noite.mp3']},TH_VOL=.7,TH_DUCK=.08;
const TH={audio:null,name:null,duck:false,faixa:''};
// das 22:00 às 05:30 (hora do aparelho) toca a música da madrugada; fora disso, o mesmo dia e noite do mapa (automático pelo sol, ou o que foi escolhido em Mapa)
const madrugada=(d=new Date())=>{const m=d.getHours()*60+d.getMinutes();return m>=1320||m<330};
// Natal e Ano Novo (js/festa.js) têm música própria: a da noite das 22:00 às 05:30, a do dia no resto
// 4.66.1: com o mapa Neon escolhido, o menu toca a música própria dele (Neon Velocity), no lugar das outras e das de festa
const thLista=()=>{if(viewPref()==='neon')return THEMES.neon;const f=window.GFFesta?.qual();return THEMES[f?f+(madrugada()?'Noite':'Dia'):madrugada()?'madrugada':nightNow()?'noite':'dia']};
function thMenu(){const l=thLista(),outras=l.filter(x=>x!==TH.faixa);const de=outras.length?outras:l;TH.faixa=de[Math.random()*de.length|0];TH.audio.src=TH.faixa;TH.audio.play().catch(()=>{})}
const thTrocou=()=>TH.name==='menu'&&!thLista().includes(TH.faixa); // anoiteceu ou amanheceu com o app parado
function themeStop(){if(TH.audio){TH.audio.pause();TH.audio.removeAttribute('src');TH.audio.load()}TH.name=null}
function themePlay(name){
  if(!ta.sound||multaAberta()||(name==='menu'&&MU.playing)){themeStop();return} // som desligado ou música escolhida pelo motorista: o app não toca a dele
  if(!TH.audio){TH.audio=new Audio();TH.audio.preload='auto';TH.audio.onended=()=>{if(TH.name==='menu')thMenu()}}
  if(TH.name===name&&!thTrocou())return;
  TH.name=name;const a=TH.audio;a.loop=name==='chefe';a.volume=TH.duck?TH_DUCK:TH_VOL;
  if(name==='menu')thMenu();else{a.src=THEMES[name];a.play().catch(()=>{})}
}
function themeResume(){if(thTrocou()&&!document.hidden){thMenu();return}if(TH.name&&TH.audio&&TH.audio.paused&&!TH.audio.ended&&!document.hidden)TH.audio.play().catch(()=>{})}
function installThemes(){
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(TH.audio)TH.audio.pause()}else themeResume()});
  $('#timeAttack').addEventListener('click',themeResume); // se o celular barrar o início automático, o primeiro toque toca
  // fechar a tela do resultado encerra a música da chegada
  new MutationObserver(()=>{if((TH.name==='fim'||TH.name==='perfeito')&&ta.state!=='finished'&&!$('#modalBack').classList.contains('open'))themeStop()}).observe($('#modalBack'),{attributes:true,attributeFilter:['class']});
}

// --- efeitos sonoros (não música) escolhidos pelo motorista: guardados só neste aparelho, não vão para o site nem para o backup ---
const SS_CACHE='garagem-vias-largada',SS_MAX=2*1024*1024; // o prefixo garagem-vias evita que a atualização do app apague
const SFX=[['start','./largada-local','Contagem de largada','Toca assim que você toca em Iniciar.'],
  ['w25','./tolerancia-25-local','Faltam 25% da tolerância','Toca quando a barra fica amarela.'],
  ['w5','./tolerancia-5-local','Faltam 5% da tolerância','Toca quando a barra fica vermelha e piscando.']];
const SS={}; // id -> {audio,url}
async function sfxLoad(){
  for(const [id,key] of SFX)try{const r=await (await caches.open(SS_CACHE)).match(key);if(r)sfxUse(id,await r.blob())}catch(e){}
}
function sfxUse(id,blob){const o=SS[id];if(o){o.audio.pause();URL.revokeObjectURL(o.url);delete SS[id]}if(blob){const url=URL.createObjectURL(blob);SS[id]={url,audio:new Audio(url)}}}
// o áudio escolhido pelo motorista vale; sem ele, toca o que vem gravado no app
const SFX_DEF={start:'audio/largada.mp3',w25:'audio/tolerancia-25.mp3',w5:'audio/tolerancia-5.mp3'},SD={};
const sfxAudio=id=>SS[id]?.audio||(SFX_DEF[id]?SD[id]||(SD[id]=new Audio(SFX_DEF[id])):null);
function sfxPlay(id,force){const a=sfxAudio(id);if(!a||(!ta.sound&&!force))return;try{a.currentTime=0}catch(e){}a.play().catch(()=>{})}
function sfxStop(){[...Object.values(SS).map(o=>o.audio),...Object.values(SD),goA].forEach(a=>a&&a.pause())}
// a cada corrida, ao acaso: a largada de sempre (a escolhida em Efeitos ou a do app) ou o áudio "go"
let goA=null;
function largadaPlay(){
  if(!ta.sound)return;if(Math.random()<.5){sfxPlay('start');return}
  goA=goA||new Audio('audio/largada-go.mp3');try{goA.currentTime=0}catch(e){}goA.play().catch(()=>{});
}
// no toque em Iniciar: os avisos tocam mais tarde, sem toque, e o navegador só libera o que já tocou dentro de um
function sfxUnlock(){for(const id of ['w25','w5']){const a=sfxAudio(id);if(!a)continue;a.muted=true;a.play().then(()=>{if(a.muted){a.pause();a.currentTime=0;a.muted=false}}).catch(()=>{a.muted=false})}}
async function sfxSave(id,key,f){
  if(!f)return false;
  if(!/^audio\//.test(f.type)&&!/\.(mp3|m4a|aac|ogg|opus|wav)$/i.test(f.name)){notify('Escolha um arquivo de áudio (MP3, por exemplo).');return false}
  if(f.size>SS_MAX){notify('Arquivo grande demais: use um áudio curto, de até 2 MB.');return false}
  try{await (await caches.open(SS_CACHE)).put(key,new Response(f,{headers:{'Content-Type':f.type||'audio/mpeg'}}))}catch(e){notify('Não foi possível guardar o som neste aparelho.');return false}
  sfxUse(id,f);return true;
}
async function sfxRemove(id,key){try{await (await caches.open(SS_CACHE)).delete(key)}catch(e){}sfxUse(id,null)}
function openSfxSheet(){
  if(ta.state!=='idle')return;const b=$('#taBoardSheet');
  b.innerHTML=`<div class="sheet mu-sheet"><h2>Efeitos sonoros</h2><p class="lp-note">Vozes de alguns carrinhos criadas com ElevenLabs (elevenlabs.io).</p><p class="lp-note">Escolha áudios curtos do celular. Ficam só neste aparelho e não entram no backup.</p>${SFX.map(([id,,nome,quando])=>`<h3>${nome}</h3><p class="lp-note">${quando}${id==='start'?' A cada corrida, alterna ao acaso com o áudio Go.':''}${SS[id]?'':id==='start'?' Tocando agora: contagem do app (3, 2, 1, valendo).':' Tocando agora: aviso gravado que vem no app.'}</p><div class="mu-row"><label class="btn small">${SS[id]?'Trocar':'Escolher áudio'}<input type="file" data-sfx-file="${id}" accept="audio/*" hidden></label>${!SS[id]&&id==='start'?'<button type="button" class="btn small" data-sfx-test="start">Ouvir</button>':''}${SS[id]?`<button type="button" class="btn small" data-sfx-test="${id}">Ouvir</button><button type="button" class="btn small danger" data-sfx-del="${id}">Remover</button>`:''}</div>`).join('')}<div class="lp-actions"><button type="button" class="btn primary" data-board-close>Pronto</button></div></div>`;
  b.classList.add('open');const key=id=>SFX.find(x=>x[0]===id)[1];
  b.querySelectorAll('[data-sfx-file]').forEach(i=>i.onchange=async()=>{if(await sfxSave(i.dataset.sfxFile,key(i.dataset.sfxFile),i.files[0]))openSfxSheet()});
  b.querySelectorAll('[data-sfx-test]').forEach(t=>t.onclick=()=>sfxPlay(t.dataset.sfxTest,true));
  b.querySelectorAll('[data-sfx-del]').forEach(t=>t.onclick=async()=>{await sfxRemove(t.dataset.sfxDel,key(t.dataset.sfxDel));openSfxSheet()});
  b.querySelector('[data-board-close]').focus({preventScroll:true});
}
// estágios da barra pelo quanto já foi gasto: 75% = faltam 25% (amarelo); 95% = faltam 5% (vermelho piscando); 100% = preta, vazia
const tolStage=t=>t>=1?3:t>=.95-1e-9?2:t>=.75-1e-9?1:0;

function speedVoice(force){
  if(!ta.sound&&!force)return;
  if(!force){ta.beeps=(ta.beeps||0)+1;try{if(navigator.vibrate)navigator.vibrate([250,100,250,100,250])}catch(e){}}
  say('over',3,{force,duck:true,fallback:()=>taBeep(force)}); // sem o arquivo de voz, volta ao bipe
}
// posição na corrida e fantasma chegando por trás (1 vez por segundo, o ritmo do GPS)
function raceTick(){
  if(!ta.gps||ta.gps.meters<30)return;let ahead=0;const near=[];
  for(const g of ta.ghosts){
    let r=ta.rel.get(g.run.id);if(!r){r={ahead:true,armed:false};ta.rel.set(g.run.id,r)}
    if(g.delta!==null){
      if(g.delta>.3)r.ahead=true;else if(g.delta<-.3)r.ahead=false;   // folga de 0,3 s: a oscilação do GPS não conta como ultrapassagem
      if(Math.abs(g.delta)>2)r.armed=true;                            // só avisa de novo depois de o fantasma se afastar
      if(r.armed&&g.delta<0&&g.delta>=-1)near.push(r);
    }
    if(r.ahead)ahead++;
  }
  const pos=ahead+1,was=ta.racePos===null?ta.ghosts.length+1:ta.racePos;
  if(pos<was&&pos<=3)ta.sayPos={pos,at:Date.now()};else if(pos!==was)ta.sayPos=null;
  ta.racePos=pos;
  if(ta.sayPos&&(Date.now()-ta.sayPos.at>12000||say('pos'+ta.sayPos.pos,2)))ta.sayPos=null;
  if(near.length&&say('behind',1))near.forEach(r=>{r.armed=false});
}

// --- 4.4.0: radares de velocidade e de semáforo ---
// O celular não capta o radar: o aviso compara o GPS com pontos cadastrados: a base que vem no app (pasta radares/), um arquivo importado e os marcados por você. Tudo no aparelho.
const RAD_CACHE='garagem-vias-radares',RAD_KEY='garagemTaRadar',RAD_CELL=.01;
const RAD_NAME={v:'Radar de velocidade',s:'Radar de semáforo',a:'Semáforo e velocidade',t:'Radar de trecho'};
const RAD={on:true,base:null,file:null,grid:new Map(),n:0,cur:null,done:new Map(),prev:null,head:NaN,mk:[],drawn:null,ask:null,askT:0,ready:null};
const radUrl=()=>new URL('./__vias/radares',location.href).href;
const angDiff=(a,b)=>{const d=Math.abs(a-b)%360;return d>180?360-d:d};
function sanitizeRadars(a){
  return (Array.isArray(a)?a:[]).slice(0,1000).map(r=>{
    if(!r||typeof r!=='object')return null;const lat=Number(r.lat),lon=Number(r.lon),l=Number(r.l),h=Number(r.h);
    if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180)||r.lat===null||r.lon===null)return null;
    return {id:String(r.id||uid()).slice(0,60),lat,lon,t:RAD_NAME[r.t]?r.t:'v',l:l>=20&&l<=130?l:0,h:r.h!==null&&h>=0&&h<360?Math.round(h):-1,at:String(r.at||'').slice(0,30)};
  }).filter(Boolean);
}
function radarIndex(){
  const g=new Map(),add=c=>{const k=Math.floor(c.lat/RAD_CELL)+'/'+Math.floor(c.lon/RAD_CELL);let l=g.get(k);if(!l)g.set(k,l=[]);l.push(c)};
  (data.radars||[]).forEach(r=>add({lat:r.lat,lon:r.lon,t:r.t,l:r.l,h:r.h,id:r.id}));
  const base=RAD.base?RAD.base.p:[],mine=RAD.file?RAD.file.p:[],f=[...base,...mine];f.forEach((p,i)=>add({lat:p[0],lon:p[1],t:p[2],l:p[3],h:p[4],x:p[5]||0,f:i>=base.length,id:''}));
  RAD.grid=g;
  // 4.55.0: posição tirada do endereço que repete um radar de posição precisa: fica só o preciso
  for(const [k,l] of g)g.set(k,l.filter(c=>c.x!==1||!radarNear(c,300).some(o=>o!==c&&o.x!==1&&o.t===c.t)));
  RAD.n=(data.radars||[]).length+f.length;RAD.cur=null;RAD.done.clear();RAD.drawn=null;radarBanner();
  if(ta.map&&ta.mapCenter)radarDraw({lat:ta.mapCenter[0],lon:ta.mapCenter[1]});
}
function radarNear(pt,m){
  const out=[],dy=m/110540,dx=m/(111320*Math.cos(pt.lat*Math.PI/180)),f=v=>Math.floor(v/RAD_CELL);
  for(let i=f(pt.lat-dy);i<=f(pt.lat+dy);i++)for(let k=f(pt.lon-dx);k<=f(pt.lon+dx);k++){const l=RAD.grid.get(i+'/'+k);if(l)out.push(...l)}
  return out;
}
function radarLoad(){ // ao abrir o cronômetro; se a base não abrir, tenta de novo na próxima vez
  if(!RAD.ready)RAD.ready=(async()=>{
    try{const c=await caches.open(RAD_CACHE),r=await c.match(radUrl());if(r){const j=await r.json();if(j&&Array.isArray(j.p))RAD.file=j}}catch(e){}
    try{const r=await fetch('./radares/base.json',{credentials:'omit'});if(!r.ok)throw 0;const j=await r.json();let a=0,o=0;RAD.base={data:String(j.data||''),p:j.p.map(p=>{a+=p[0];o+=p[1];return [a/1e5,o/1e5,p[2],p[3],p[4],p[5]||0]})}}catch(e){RAD.ready=null}
    try{const r=await fetch('./radares/ajustes.json',{credentials:'omit'});if(r.ok){const j=await r.json();if(Array.isArray(j.r))AJUSTES=j.r}}catch(e){}
    radarIndex();
  })();
  return RAD.ready.then(radarUi);
}
// só a velocidade cadastrada no próprio radar: o limite da rua (mapa) pode ser outro e já fez um radar de 40 aparecer como 60
const radarLimit=c=>c.l||0;
// limite de um ponto com vários registros: o que você marcou vale mais que o arquivo importado, que vale mais que a base do app
const radarBest=g=>{for(const s of [c=>c.id,c=>c.f,()=>true]){const l=g.filter(s).map(c=>c.l).filter(Boolean);if(l.length)return Math.min(...l)}return 0};
// 4.55.0: o radar tem de estar numa rua que segue no meu sentido (e não na transversal ou na pista contrária)
function radarNaMinhaRua(c,head,mine){
  const ways=roadsAt(roadKey(c.lat,c.lon));if(!ways)return true;
  const near=ruasPerto(ways,c.lat,c.lon,22);if(!near.length)return true;
  const ok=near.filter(n=>n.d<=near[0].d+5).filter(n=>n.mao?angDiff(n.brg,head)<=60:paralelo(n.brg,head)<=50);
  if(!ok.length)return false;
  return !mine||ok.some(n=>{const nm=n.w.t.name||'';return !nm||nm===mine});
}
function radarMatch(c,fix,head,reach){ // o radar está à frente, na rua e no sentido em que o carro anda?
  const kx=111320*Math.cos(fix.lat*Math.PI/180),dx=(c.lon-fix.lon)*kx,dy=(c.lat-fix.lat)*110540,r=head*Math.PI/180;
  const along=dx*Math.sin(r)+dy*Math.cos(r),cross=Math.abs(dx*Math.cos(r)-dy*Math.sin(r));
  if(along<-15||along>reach)return null;
  if(c.h>=0&&angDiff(c.h,head)>60)return null;
  const mine=ta.limitOnline&&ta.limit.auto&&ta.limit.auto.name||'',ways=mine&&roadsAt(roadKey(c.lat,c.lon)),w=ways&&nearestRoad(ways,c,head),its=w&&(w.t.name||w.t.ref)||'',a=Math.max(0,along);
  const wide=mine&&its?(mine===its?a*.8+25:Math.max(15,a*.04)):Math.max(25,a*.08)+(c.x?20:0); // x: posição tirada do endereço, menos exata
  return cross<=wide&&radarNaMinhaRua(c,head,mine)?{c,d:Math.hypot(dx,dy)}:null;
}
function radarOnFix(fix){
  if(!RAD.on||!RAD.n||ta.state!=='running')return;
  if(!RAD.prev)RAD.prev=fix;else if(haversine(RAD.prev,fix)>=12){RAD.head=bearing(RAD.prev,fix);RAD.prev=fix}
  const head=Number.isFinite(fix.head)?fix.head:RAD.head,sp=Number.isFinite(ta.speed)?ta.speed:0,now=Date.now();
  const lag=sp/3.6*Math.max(0,Math.min(2,(now-(fix.ts||now))/1000)); // metros andados desde a leitura do GPS
  for(const [c,t] of RAD.done)if(now-t>90000&&haversine(c,fix)>250)RAD.done.delete(c);
  const cur=RAD.cur;
  if(cur){
    const d=haversine(cur.c,fix),r=head*Math.PI/180,dy=(cur.c.lat-fix.lat)*110540,dx=(cur.c.lon-fix.lon)*111320*Math.cos(fix.lat*Math.PI/180),along=dx*Math.sin(r)+dy*Math.cos(r);
    cur.d=Math.max(0,d-(along>0?lag:0));cur.min=Math.min(cur.min,d);
    if((Number.isFinite(along)&&along<-15&&d>20)||d>cur.min+60){radarNear(cur.c,60).filter(c=>haversine(c,cur.c)<=60).forEach(c=>RAD.done.set(c,now));RAD.done.set(cur.c,now);RAD.cur=null}
    else{const l=radarLimit(cur.c);if(l&&sp>l+1&&!cur.again&&d<=Math.max(120,sp/3.6*6)&&now-cur.at>3000){cur.again=true;radarSound(cur,true)}}
  }
  // um aviso novo só é aberto com o GPS preciso (35 m ou melhor): há várias leituras antes do radar
  if(!RAD.cur&&sp>=4&&!(fix.acc>35)&&Number.isFinite(head)){
    const reach=Math.min(700,Math.max(180,sp/3.6*14)); // cerca de 14 s de antecedência
    const all=radarNear(fix,reach).filter(c=>!RAD.done.has(c)).map(c=>radarMatch(c,fix,head,reach)).filter(Boolean).sort((a,b)=>a.d-b.d),hit=all[0];
    if(hit){hit.d=Math.max(0,hit.d-lag); // vários aparelhos no mesmo ponto (um por faixa) viram um aviso só; com limites diferentes, vale o menor
      const g=radarNear(hit.c,60).filter(c=>haversine(c,hit.c)<=60&&radarMatch(c,fix,head,reach+80)),ty=new Set(g.map(c=>c.t)),red=ty.has('s')||ty.has('a');
      const t=red?(ty.size>1||ty.has('a')?'a':'s'):hit.c.t;RAD.cur={d:hit.d,c:{...hit.c,t,l:radarBest(g),x:g.some(c=>c.x===2)?2:g.every(c=>c.x===1)?1:0},min:hit.d,at:now,again:false};radarSound(RAD.cur,false)}
  }
  radarBanner();
}
function radarReset(){RAD.cur=null;RAD.done.clear();RAD.prev=null;RAD.head=NaN;radarAskClose();radarBanner()}
function radarBanner(){
  const el=$('#taRadar');if(!el)return;const x=ta.state==='running'&&RAD.on?RAD.cur:null;el.hidden=!x;if(!x)return;
  const l=radarLimit(x.c),over=!!l&&Number.isFinite(ta.speed)&&ta.speed>l+1;
  el.classList.toggle('over',over);el.dataset.t=x.c.t;
  el.querySelector('.rd-lim').hidden=!l;el.querySelector('.rd-lim').textContent=l||'';
  el.querySelector('b').textContent=over?'REDUZA':RAD_NAME[x.c.t];el.querySelector('small').textContent=`${over?RAD_NAME[x.c.t]+' · ':''}${!l&&x.c.t!=='s'?'velocidade não informada · ':''}${Math.max(10,Math.round(x.d/10)*10)} m${x.c.x===2?' · confirmado':x.c.x===1?' · posição aprox.':''}`;
}
function radarSound(x,again){
  if(x.c.x===1)return; // posição aproximada: só o aviso na tela, sem som
  try{if(navigator.vibrate)navigator.vibrate(again?[400,120,400]:[180,90,180])}catch(e){}
  if(!ta.sound)return;
  taAudioUnlock();const ctx=taAudio;
  if(ctx&&ctx.state==='running'){const t0=ctx.currentTime+.02,g=ctx.createGain();g.gain.value=0;g.connect(ctx.destination);(again?[1320,1320,1320]:[880,1175]).forEach((f,i)=>{const o=ctx.createOscillator(),a=t0+i*.17;o.type='triangle';o.frequency.value=f;o.connect(g);o.start(a);o.stop(a+.14);g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(.6,a+.01);g.gain.linearRampToValueAtTime(0,a+.14)})}
  // fala só com voz instalada no aparelho (nada vai para a internet) e sem cortar as suas gravações
  const S=window.speechSynthesis,v=S&&S.getVoices().find(v=>/^pt/i.test(v.lang)&&v.localService);
  if(!v||again||VO.until>Date.now())return;
  const l=radarLimit(x.c),u=new SpeechSynthesisUtterance(`${RAD_NAME[x.c.t]} a ${Math.max(50,Math.round(x.d/50)*50)} metros.${l?` Limite ${l}.`:''}`);u.voice=v;u.lang=v.lang;u.rate=1.1;
  voiceStop();const seq=VO.seq;VO.prio=3;VO.until=Date.now()+4500;VO.ducked=true;musicDuck(true);VO.stop=()=>S.cancel();u.onend=u.onerror=()=>voiceEnd(seq);
  setTimeout(()=>{if(seq===VO.seq)S.speak(u)},again?520:360);setTimeout(()=>voiceEnd(seq),6500);
}
function pinoNoSentido(c){ // não desenha o radar da pista contrária
  const ways=roadsAt(roadKey(c.lat,c.lon)),n=ways&&ruasPerto(ways,c.lat,c.lon,22)[0];
  return !(n&&n.mao&&ta.state==='running'&&Number.isFinite(RAD.head)&&angDiff(n.brg,RAD.head)>130);
}
function radarDraw(fix){ // radares a até 3 km no mapa ao vivo
  if(!ta.map||(RAD.drawn&&haversine(RAD.drawn,fix)<400))return;
  RAD.drawn={lat:fix.lat,lon:fix.lon};RAD.mk.forEach(m=>m.remove());RAD.mk=[];if(!RAD.on)return;const L=window.L;
  RAD.mk=radarNear(fix,3000).filter((c,i,a)=>c.x!==1&&a.findIndex(o=>o.x!==1&&o.t===c.t&&haversine(o,c)<40)===i&&pinoNoSentido(c)).map(c=>[haversine(c,fix),c]).filter(x=>x[0]<=3000).sort((a,b)=>a[0]-b[0]).slice(0,60).map(([,c])=>L.marker([c.lat,c.lon],{icon:L.divIcon({className:'rd-pin '+c.t,html:c.t==='s'?'<i></i>':`<span>${c.l||'R'}</span>`,iconSize:[26,26]}),interactive:false,keyboard:false,zIndexOffset:-500}).addTo(ta.map));
}
// marcar durante a corrida: um toque guarda o lugar; o segundo diz o tipo
function radarAskClose(){clearTimeout(RAD.askT);RAD.ask=null;const a=$('#taRadarAsk');if(a)a.hidden=true}
function radarMarkTap(){
  if(RAD.ask){radarAskClose();return}
  const f=ta.lastFix;if(!f||ta.gps.status!=='on'){notify('Atenção: sem sinal de GPS para marcar o radar.');return}
  const h=Number.isFinite(f.head)?f.head:RAD.head;
  RAD.ask={lat:Math.round(f.lat*1e5)/1e5,lon:Math.round(f.lon*1e5)/1e5,h:Number.isFinite(h)?Math.round(h)%360:-1,l:(currentLimit()||{}).value||0};
  $('#taRadarAsk').hidden=false;clearTimeout(RAD.askT);RAD.askT=setTimeout(radarAskClose,10000);
}
function radarMarkSave(t){
  const q=RAD.ask;radarAskClose();if(!q||!RAD_NAME[t])return;
  const list=data.radars=data.radars||[],old=list.find(r=>r.t===t&&haversine(r,q)<=40&&(r.h<0||q.h<0||angDiff(r.h,q.h)<=60)),rec={id:old?old.id:uid(),...q,l:t==='s'?0:q.l,t,at:new Date().toISOString()};
  if(!old&&list.length>=1000){notify('Não é possível marcar mais de 1.000 radares.');return}
  if(old)Object.assign(old,rec);else list.push(rec);
  if(!persist('Radar marcado',RAD_NAME[t])){radarIndex();radarUi();return}
  radarIndex();for(const c of radarNear(q,60))RAD.done.set(c,Date.now()); // acabou de passar por ele: não avisa agora
  radarUi();notify(old?'Radar atualizado.':'Radar marcado.');
}
// --- importação: CSV/TXT, GeoJSON, GPX e KML ---
const radNum=v=>{const s=String(v??'').trim().replace(',','.');return s===''?NaN:Number(s)};
function radType(txt){ // null = não é radar fixo
  const s=String(txt||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/\bmovel|\bmobile|portatil|estatico|^limite|inativ|desativ|removid/.test(s))return null;
  const red=/semafor|sinal|red.?light|avanco|vermelho|traffic.?signal/.test(s),spd=/velocidade|speed|mist[oa]|combin/.test(s);
  return red?(spd?'a':'s'):/trecho|section|average|media/.test(s)?'t':'v';
}
const radSpeedIn=s=>{const m=String(s||'').match(/@\s*(\d{2,3})\b|\b(\d{2,3})\s*km\/?h/i),v=m?Number(m[1]||m[2]):0;return v>=20&&v<=130?v:0};
function csvRows(txt){
  const first=txt.slice(0,txt.indexOf('\n')<0?txt.length:txt.indexOf('\n')),sep=[';','\t',','].map(c=>[first.split(c).length,c]).sort((a,b)=>b[0]-a[0])[0][1],rows=[];let row=[],f='',q=false;
  for(let i=0;i<txt.length;i++){const c=txt[i];if(q){if(c==='"'){if(txt[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===sep){row.push(f);f=''}else if(c==='\n'){row.push(f);rows.push(row);row=[];f=''}else if(c!=='\r')f+=c}
  if(f||row.length){row.push(f);rows.push(row)}return rows.filter(r=>r.some(x=>x.trim()));
}
function radarParse(txt,name=''){
  txt=txt.replace(/^\uFEFF/,'').trim();const out=[];let skipped=0;
  const add=(lat,lon,t,l,h)=>{if(t===null||!(Math.abs(lat)<=90&&Math.abs(lon)<=180)||(!lat&&!lon)){skipped++;return}l=Math.round(l);out.push([Math.round(lat*1e5)/1e5,Math.round(lon*1e5)/1e5,t,l>=20&&l<=130?l:0,h>=0&&h<=360?Math.round(h)%360:-1])};
  const pick=(o,re)=>{const k=Object.keys(o).find(k=>re.test(k.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()));return k===undefined?undefined:o[k]};
  const R={t:/^(tipo|type|kind|categoria|category|classe|class|enforcement|highway|equipamento)$/i,l:/^(velocidade.*|speed.*|limite.*|maxspeed|vmax|vel.*|limit)$/i,st:/^(status|situacao|active|ativo)$/i,h:/^(heading|rumo|azimute?|bearing|direction|direction_deg)$/i,dt:/^dirtype$/i};
  const props=(o,lat,lon,label='')=>{
    const T=pick(o,R.t),st=String(pick(o,R.st)??''),igo=/^[1-5]$/.test(String(T).trim())&&pick(o,R.dt)!==undefined,t=/^(0|false|nao)$|inativ|desativ|removid|nao opera/i.test(st.normalize('NFD').replace(/[\u0300-\u036f]/g,''))?null:igo?{1:'v',2:'a',3:'s',4:'t',5:null}[Number(T)]:radType([T,label].filter(Boolean).join(' '));
    const dt=pick(o,R.dt),h=dt===undefined||Number(dt)===1?radNum(pick(o,R.h)):NaN;
    add(lat,lon,t,radNum(String(pick(o,R.l)??'').replace(/[^\d.,].*$/,''))||radSpeedIn(label),h);
  };
  if(txt[0]==='{'||txt[0]==='['){
    const j=JSON.parse(txt),fs=Array.isArray(j)?j:j.features||j.elements||[];
    for(const f of fs){
      if(f&&f.geometry){if(f.geometry.type==='Point')props(f.properties||{},Number(f.geometry.coordinates[1]),Number(f.geometry.coordinates[0]),String((f.properties||{}).name||(f.properties||{}).nome||''));else skipped++}
      else if(f&&typeof f==='object'){const o=f.tags||f;props(o,radNum(pick(f,/^lat(itude)?$/i)),radNum(pick(f,/^(lon|lng|long|longitude)$/i)),String(o.name||o.nome||''))}
    }
  }else if(txt[0]==='<'){
    const x=new DOMParser().parseFromString(txt,'application/xml');if(x.querySelector('parsererror'))throw new Error('xml');
    const g=(e,n)=>{const c=[...e.children].find(c=>c.localName===n);return c?c.textContent.trim():''};
    for(const w of x.getElementsByTagNameNS('*','wpt'))props({tipo:g(w,'type')},Number(w.getAttribute('lat')),Number(w.getAttribute('lon')),`${g(w,'name')} ${g(w,'desc')||g(w,'cmt')}`);
    for(const p of x.getElementsByTagNameNS('*','Placemark')){const pt=p.getElementsByTagNameNS('*','Point')[0],c=pt&&pt.textContent.trim().split(/[\s,]+/);if(!c){skipped++;continue}const o={};for(const d of p.getElementsByTagNameNS('*','Data'))o[d.getAttribute('name')||'']=d.textContent.trim();for(const d of p.getElementsByTagNameNS('*','SimpleData'))o[d.getAttribute('name')||'']=d.textContent.trim();props(o,Number(c[1]),Number(c[0]),`${g(p,'name')} ${g(p,'description').replace(/<[^>]*>/g,' ')}`)}
  }else{
    const rows=csvRows(txt),hd=rows[0].map(s=>s.trim().toLowerCase()),la=hd.findIndex(s=>/^(lat|latitude|y)$/.test(s)),lo=hd.findIndex(s=>/^(lon|lng|long|longitude|x)$/.test(s));
    if(la>=0&&lo>=0)for(const r of rows.slice(1)){const o={};hd.forEach((k,i)=>{if(k)o[k]=r[i]??''});props(o,radNum(r[la]),radNum(r[lo]),String(o.nome||o.name||o.descricao||o['descrição']||''))}
    else if(Number.isFinite(radNum(rows[0][0]))&&Number.isFinite(radNum(rows[0][1])))for(const r of rows){let a=radNum(r[0]),b=radNum(r[1]);if(a<-35&&b>=-35)[a,b]=[b,a];props({},a,b,r.slice(2).join(' '))} // sem cabeçalho: no Brasil a longitude é a menor
    else throw new Error('colunas');
  }
  const seen=new Set(),p=out.filter(r=>{const k=r.join();if(seen.has(k))return false;seen.add(k);return true}).slice(0,200000);
  return {t:Date.now(),name:String(name).slice(0,80),p,skipped};
}
async function radarImport(file){
  if(!file)return;if(file.size>40e6){notify('O arquivo é grande demais (máximo de 40 MB).');return}
  let r;try{r=radarParse(await file.text(),file.name)}catch(e){notify('O arquivo não foi reconhecido. Use CSV, GeoJSON, GPX ou KML com latitude e longitude.');return}
  if(!r.p.length){notify('O arquivo não tem nenhum radar fixo com latitude e longitude.');return}
  try{const c=await caches.open(RAD_CACHE);await c.put(radUrl(),new Response(JSON.stringify(r),{headers:{'Content-Type':'application/json'}}))}catch(e){notify('Não foi possível gravar os radares neste aparelho.');return}
  RAD.file=r;radarIndex();radarUi();if($('#taBoardSheet').classList.contains('open'))openRadarSheet();
  notify(`${r.p.length===1?'1 radar gravado':r.p.length.toLocaleString('pt-BR')+' radares gravados'} no aparelho${r.skipped?`; ${r.skipped.toLocaleString('pt-BR')} linhas ignoradas`:''}.`);
}
function radarUi(){
  const b=$('#taRadarBtn');if(b){b.querySelector('small').textContent=!RAD.on?'Desligado':RAD.n?RAD.n.toLocaleString('pt-BR')+(RAD.n===1?' ponto':' pontos'):'Sem base';b.classList.toggle('locked',!RAD.on||!RAD.n)}
  const m=$('#taRadarMark');if(m)m.hidden=!(ta.state==='running'&&RAD.on);
}
function openRadarSheet(){
  if(ta.state!=='idle')return;const b=$('#taBoardSheet'),mine=(data.radars||[]).slice().reverse(),f=RAD.file,B=RAD.base,near=B&&ta.lastFix?radarNear(ta.lastFix,10000).filter(c=>haversine(c,ta.lastFix)<=10000).length:-1,c={v:0,s:0,a:0,t:0};if(f)f.p.forEach(p=>c[p[2]]++);
  b.innerHTML=`<div class="sheet mu-sheet rd-sheet"><h2>Radares</h2>
  <button class="ta-switch${RAD.on?' on':''}" type="button" data-rd="toggle" role="switch" aria-checked="${RAD.on}"><span>Avisar durante a corrida</span><i class="knob" aria-hidden="true"></i></button>
  <p class="lp-note">O aviso compara o GPS com pontos cadastrados; o celular não detecta o aparelho. Radar novo, móvel ou fora da lista não é avisado. Siga sempre a sinalização.</p>
  <h3>Base do aplicativo</h3><p class="lp-note">${B?`${B.p.length.toLocaleString('pt-BR')} radares do Brasil, de ${esc(B.data.split('-').reverse().join('/'))}${near>=0?`; ${near.toLocaleString('pt-BR')} a até 10 km de você`:''}. Funciona sem internet. Fonte: <a href="https://github.com/Murkiriel/pardal" target="_blank" rel="noopener noreferrer">Pardal</a> (ODbL), com dados © OpenStreetMap, Inmetro, ANTT, DNIT, DERs e prefeituras.`:'Não carregou. Abra o cronômetro com internet uma vez.'}</p>
  <h3>Base importada</h3><p class="lp-note">${f?`${esc(f.name)}: ${f.p.length.toLocaleString('pt-BR')} ${f.p.length===1?'ponto':'pontos'} (${(c.v+c.t).toLocaleString('pt-BR')} de velocidade, ${c.s.toLocaleString('pt-BR')} de semáforo, ${c.a.toLocaleString('pt-BR')} mistos), de ${new Date(f.t).toLocaleDateString('pt-BR')}.`:'Nenhuma (opcional). Aceita CSV, GeoJSON, GPX ou KML. O arquivo fica só neste aparelho.'}</p>
  <div class="lp-actions"><label class="btn rd-file">${f?'Trocar arquivo':'Importar arquivo'}<input type="file" id="rdFile" class="rd-input"></label>${f?'<button type="button" class="btn" data-rd="clear">Apagar base</button>':''}</div>
  <h3>Marcados por você (${mine.length})</h3>${mine.length?`<ul class="rd-list">${mine.slice(0,100).map(r=>`<li><span><b>${RAD_NAME[r.t]}${r.l?` · ${r.l} km/h`:''}</b><small>${r.lat.toFixed(5)}, ${r.lon.toFixed(5)}</small></span><button type="button" class="btn" data-rd-del="${esc(r.id)}" aria-label="Apagar radar marcado">Apagar</button></li>`).join('')}</ul>`:'<p class="lp-note">Durante a corrida, o botão “Radar” marca o ponto onde o carro está.</p>'}
  <div class="lp-actions"><button type="button" class="btn primary" data-board-close>Pronto</button></div></div>`;
  b.classList.add('open');b.querySelector('[data-board-close]').focus({preventScroll:true});
}
function installRadar(){
  RAD.on=prefOn(RAD_KEY,true);
  $('#taRadarBtn').addEventListener('click',openRadarSheet);$('#taRadarMark').addEventListener('click',radarMarkTap);
  $('#taRadarAsk').addEventListener('click',e=>{const b=e.target.closest('[data-rd-type]');if(b)radarMarkSave(b.dataset.rdType);else if(e.target.closest('[data-rd-cancel]'))radarAskClose()});
  const s=$('#taBoardSheet');
  s.addEventListener('change',e=>{if(e.target.id==='rdFile'){radarImport(e.target.files[0]);e.target.value=''}});
  s.addEventListener('click',async e=>{
    const a=e.target.closest('[data-rd]'),d=e.target.closest('[data-rd-del]');
    if(d){if(!await askConfirm('Apagar este radar marcado?'))return;data.radars=(data.radars||[]).filter(r=>r.id!==d.dataset.rdDel);persist('Radar apagado','Marcação removida');radarIndex();radarUi();openRadarSheet()}
    else if(a&&a.dataset.rd==='toggle'){RAD.on=!RAD.on;setPref(RAD_KEY,RAD.on);RAD.drawn=null;if(ta.mapCenter)radarDraw({lat:ta.mapCenter[0],lon:ta.mapCenter[1]});radarUi();openRadarSheet()}
    else if(a&&a.dataset.rd==='clear'){if(!await askConfirm('Apagar a base de radares importada? Os marcados por você ficam.'))return;try{await (await caches.open(RAD_CACHE)).delete(radUrl())}catch(x){}RAD.file=null;radarIndex();radarUi();openRadarSheet()}
  });
}

// --- campeonatos ---
const cupBy=id=>CUPS.find(c=>c.id===id);
const cupTitle=c=>`Campeonato ${cupBy(c.cup).name} · etapa ${c.stage} de ${cupBy(c.cup).n}`;
const champ=()=>data.champ||(data.champ=sanitizeChamp(null));
function sanitizeChamp(x){
  const o=x&&typeof x==='object'?x:{},num0=v=>Number.isFinite(Number(v))?Number(v):0,arr=v=>Array.isArray(v)?v:[],obj=v=>v&&typeof v==='object';
  const row=r=>({n:cleanPlayer(r.n)||'SEM NOME',ms:Math.max(0,num0(r.ms)),pos:Math.max(1,num0(r.pos)),pts:num0(r.pts),pen:!!r.pen,me:!!r.me});
  const stage=s=>({name:cleanTrackName(s.name)||'Pista',at:String(s.at||'').slice(0,30),rows:arr(s.rows).filter(obj).slice(0,TOP_N+1).map(row)});
  const run=c=>obj(c)&&cupBy(c.cup)?{cup:c.cup,player:cleanPlayer(c.player)||'VOCÊ',car:carOk(c.car),startedAt:String(c.startedAt||'').slice(0,30),endedAt:String(c.endedAt||'').slice(0,30),stages:arr(c.stages).filter(obj).slice(0,cupBy(c.cup).n).map(stage)}:null;
  const cur=run(o.cur);
  return {done:CUPS.map(c=>c.id).filter(id=>arr(o.done).includes(id)),cur:cur&&cur.stages.length<cupBy(cur.cup).n?cur:null,past:arr(o.past).map(run).filter(Boolean).slice(0,20)};
}
// adversários: os 10 melhores nomes da pista com percurso gravado; o tempo antigo do próprio motorista fica de fora
const champNamed=k=>rankable(k).filter(r=>r.player&&isGhostable(r)).sort(byRank);
const champRivals=(k,player)=>champNamed(k).filter(r=>placeNorm(r.player)!==placeNorm(player)).slice(0,TOP_N);
const pistaGhosts=pi=>champNamed(routeKey(pi.from,pi.to)).length;
const pistaOpen=pi=>pistaGhosts(pi)>=CUP_GHOSTS;
function cupOpen(id){const i=CUPS.findIndex(c=>c.id===id),d=champ().done;return d.includes(id)||(i?d.includes(CUPS[i-1].id):pistas().some(pistaOpen))}
function stageRows(k,player,run){
  return [...champRivals(k,player).map(r=>({r,n:r.player})),{r:run,n:player,me:true}].sort((a,b)=>byRank(a.r,b.r))
    .map((x,i)=>{const pen=isOver(x.r);return {n:x.n,ms:x.r.durationMs,pos:i+1,pts:(CUP_PTS[i]||0)-(pen?CUP_PEN:0),pen,me:!!x.me}});
}
function champTable(c){ // soma por nome; empate: mais vitórias, depois menos punições
  const t=new Map();c.stages.forEach(s=>s.rows.forEach(r=>{const k=placeNorm(r.n),x=t.get(k)||{n:r.n,pts:0,wins:0,pen:0,me:false};x.pts+=r.pts;if(r.pos===1)x.wins++;if(r.pen)x.pen++;if(r.me)x.me=true;t.set(k,x)}));
  return [...t.values()].sort((a,b)=>b.pts-a.pts||b.wins-a.wins||a.pen-b.pen||a.n.localeCompare(b.n));
}
function finishStage(p){ // chamado na chegada: o resultado vale mesmo que o tempo seja descartado depois
  const c=champ().cur,pi=ta.pistaId&&pistaById(ta.pistaId),h=ta.champ;
  if(!c||!pi||c.cup!==h.cup||c.stages.length+1!==h.stage)return {ok:false,why:'O campeonato mudou durante a corrida.'};
  if(!matchesPista(pi,p.track))return {ok:false,why:'O percurso gravado não completou esta pista. A etapa não contou e pode ser corrida de novo.'};
  const rows=stageRows(routeKey(pi.from,pi.to),c.player,{durationMs:p.durationMs,tol:p.tol,overSec:p.overSec,startAt:new Date(p.startAt).toISOString()}),before=JSON.stringify(champ());
  c.stages.push({name:pi.name,at:new Date(p.endAt).toISOString(),rows});
  const end=c.stages.length>=cupBy(c.cup).n,fresh=end&&!champ().done.includes(c.cup);
  if(end){c.endedAt=new Date(p.endAt).toISOString();if(fresh)champ().done.push(c.cup);champ().past.unshift(c);champ().past.length=Math.min(20,champ().past.length);champ().cur=null}
  if(!persist('Etapa do campeonato',`${cupTitle(h)} · ${pi.name}`)){data.champ=sanitizeChamp(JSON.parse(before));return {ok:false,why:'Não foi possível gravar o resultado da etapa.'}}
  return {ok:true,rows,me:rows.find(r=>r.me),cup:c.cup,stage:h.stage,name:pi.name,end,fresh,table:champTable(c)};
}
const ptsTxt=n=>`${n<0?'−':''}${Math.abs(n)} ${Math.abs(n)===1?'ponto':'pontos'}`;
const stageNote=r=>r.ok?`<div class="notice info">${esc(cupTitle(r))}: <strong>${r.me.pos}º lugar · ${ptsTxt(r.me.pts)}</strong>${r.me.pen?` (já com −${CUP_PEN} pela tolerância esgotada)`:''}. Resultado registrado.</div>`:`<div class="notice warn">${esc(r.why)}</div>`;
const rowsHtml=rows=>`<ol class="cp-list">${rows.map(r=>`<li class="${r.me?'me':''}${r.pen?' pen':''}"><span>${r.pos}º</span><b>${esc(r.n)}${r.me?' <i>você</i>':''}</b><span>${fmtDur(r.ms)}</span><strong>${r.pen?`<em>−${CUP_PEN}</em> `:''}${r.pts<0?'−':''}${Math.abs(r.pts)}</strong></li>`).join('')}</ol>`;
const tableHtml=t=>`<ol class="cp-list tot">${t.map((r,i)=>`<li class="${r.me?'me':''}"><span>${i+1}º</span><b>${esc(r.n)}${r.me?' <i>você</i>':''}</b><span>${r.wins?`${r.wins} vitória${r.wins>1?'s':''}`:''}</span><strong>${r.pts<0?'−':''}${Math.abs(r.pts)}</strong></li>`).join('')}</ol>`;
function stageResultHtml(r){
  if(!r.ok)return `<div class="notice warn">${esc(r.why)}</div>`;
  const i=CUPS.findIndex(c=>c.id===r.cup),nx=CUPS[i+1],my=r.table.findIndex(x=>x.me)+1;
  return `<div class="cp-res ${r.cup}"><h4>${esc(cupTitle(r))} · ${esc(r.name)}</h4><p class="cp-big">${r.me.pos}º lugar · ${ptsTxt(r.me.pts)}</p>${rowsHtml(r.rows)}<h4>${r.end?'Classificação final':'Classificação geral'}</h4>${r.end?`<p class="cp-big">Você terminou em ${my}º lugar</p>`:''}${tableHtml(r.table)}${r.fresh&&nx?`<p class="cp-new">Campeonato ${nx.name} desbloqueado: ${nx.n} etapas.</p>`:''}</div>`;
}
const TROPHY='<svg class="cp-cup" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v2h3v3a4 4 0 0 1-4 4h-.4A6 6 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A6 6 0 0 1 7.4 12H7a4 4 0 0 1-4-4V5h3zm0 4H5v1a2 2 0 0 0 1.3 1.900zm12 0v2.9A2 2 0 0 0 19 8V7z"/></svg>';
function renderChamp(){
  const el=$('#champPanel');if(el)el.innerHTML=painelChefes();return;
  const h=champ(),cur=h.cur,ps=pistas(),most=ps.reduce((m,p)=>Math.max(m,pistaGhosts(p)),0);
  const opened=new Set($$('#champPanel details[open]').map(d=>d.dataset.d));
  const why=i=>i?`Termine o ${CUPS[i-1].name} para desbloquear`:`Desbloqueia com ${CUP_GHOSTS} fantasmas em uma pista (hoje: ${most})`;
  const cups=CUPS.map((c,i)=>{const open=cupOpen(c.id),on=cur&&cur.cup===c.id,done=h.done.includes(c.id);
    return `<div class="cup ${c.id}${open?'':' locked'}${on?' on':''}">${TROPHY}<div><strong>${c.name}</strong><small>${c.n} etapas${on?` · em andamento (${cur.stages.length} de ${c.n})`:done?' · concluído':''}</small>${open?'':`<small>🔒 Bloqueado · ${why(i)}</small>`}</div>${open&&!cur?`<button type="button" class="btn small primary" data-cup-start="${c.id}">${done?'Correr de novo':'Começar'}</button>`:''}</div>`}).join('');
  let now='';
  if(cur){const c=cupBy(cur.cup),n=cur.stages.length+1;
    now=`<div class="cp-now ${cur.cup}"><h4>Campeonato ${c.name} · etapa ${n} de ${c.n}</h4><p class="cp-who"><span class="car-mini" style="--gc:${carColor(cur.car)}">${carSvg(cur.car,18,32)}</span> ${esc(cur.player)}</p>
    ${cur.stages.length?`<h5>Classificação geral</h5>${tableHtml(champTable(cur))}${cur.stages.map((s,i)=>{const me=s.rows.find(r=>r.me);return `<details data-d="s${i}"${opened.has('s'+i)?' open':''}><summary>Etapa ${i+1} · ${esc(s.name)}${me?` · ${me.pos}º lugar, ${ptsTxt(me.pts)}`:''}</summary>${rowsHtml(s.rows)}</details>`}).join('')}`:''}
    <h5>Escolha a pista da etapa ${n}</h5><div class="cp-tracks">${ps.map(p=>{const g=pistaGhosts(p),ok=g>=CUP_GHOSTS;return `<button type="button" class="btn small${ok?' primary':''}" ${ok?`data-cup-race="${esc(p.id)}"`:'disabled'}>${ok?ICON('flag'):'🔒'} ${esc(p.name)}${ok?'':` · ${g} de ${CUP_GHOSTS} fantasmas`}</button>`}).join('')||'<p class="muted">Nenhuma pista salva.</p>'}</div>
    <p class="muted">A mesma pista pode ser usada em mais de uma etapa. Cada etapa concluída vale uma única vez; corrida cancelada antes de parar não conta.</p><button type="button" class="btn small danger" data-cup-quit>Abandonar campeonato</button></div>`}
  const past=h.past.map((c,i)=>{const t=champTable(c),my=t.findIndex(x=>x.me)+1;return `<details data-d="p${i}"${opened.has('p'+i)?' open':''}><summary>${cupBy(c.cup).name} · ${esc(c.player)}${my?` · ${my}º lugar`:''}${c.endedAt?` · ${fmtDate(isoDate(new Date(c.endedAt)))}`:''}</summary>${tableHtml(t)}</details>`}).join('');
  el.innerHTML=`${now}<div class="cups">${cups}</div><p class="muted">Pontos por etapa: ${CUP_PTS.map((p,i)=>`${i+1}º ${p}`).join(' · ')} · do 6º em diante 0. Quem esvazia a barra de tolerância perde ${CUP_PEN}.</p>${past?`<h5>Campeonatos concluídos</h5>${past}`:''}`;
}
function openCupForm(id){
  if(barrado('Pistas'))return;
  if(!cupOpen(id)||champ().cur)return;const c=cupBy(id);let last='';try{last=cleanPlayer(localStorage.getItem(PLAYER_KEY))}catch(e){}
  const names=knownPlayers();
  openModal(`Campeonato ${c.name}`,`<form id="cupForm" class="hs-form"><p class="muted">${c.n} etapas contra os fantasmas de cada pista. O nome e o carro valem até o fim. Se o seu nome já estiver no ranking da pista, o seu tempo antigo não corre contra você.</p><label for="hsName">Seu nome</label><div class="hs-entry"><input id="hsName" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" required placeholder="NOME" value="${esc(last)}"></div>${names.length?`<div class="hs-names">${names.map(n=>`<button type="button" class="btn small" data-hs-pick="${esc(n)}">${esc(n)}</button>`).join('')}</div>`:''}<label>Seu carro</label>${carPicker(prefCar())}<div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Começar campeonato</button></div></form>`);
  let car=prefCar();const f=$('#cupForm');$('#cancelForm').onclick=closeModal;
  f.addEventListener('click',e=>{const b=e.target.closest('[data-hs-pick]');if(b)$('#hsName').value=b.dataset.hsPick;car=onCarPick(e)||car});
  f.addEventListener('submit',e=>{e.preventDefault();const n=cleanPlayer($('#hsName').value);if(!n){notify('Digite um nome de até 10 letras.');return}
    champ().cur={cup:id,player:n,car,startedAt:new Date().toISOString(),endedAt:'',stages:[]};
    if(!persist('Campeonato iniciado',c.name)){refreshAll();return}
    try{localStorage.setItem(PLAYER_KEY,n);localStorage.setItem(CAR_KEY,JSON.stringify(car))}catch(x){}
    closeModal();refreshAll();renderTimedRuns();$('#champPanel').scrollIntoView({block:'start'});notify(`Campeonato ${c.name} iniciado. Escolha a pista da 1ª etapa.`)});
}
function champRace(id){
  if(barrado('Pistas'))return;
  const c=champ().cur,pi=pistaById(id);if(!c||!pi||!pistaOpen(pi))return;
  openTimeAttack();if(ta.state!=='idle'||$('#timeAttack').hidden)return;
  ta.champ={cup:c.cup,stage:c.stages.length+1,player:c.player,car:c.car};ta.ghostsOn=true;ta.limitOnline=true;
  taOptionsUi();autoPacks();armPista(id);taTitleUi();if(ta.map)drawMyCar();
}
async function quitCup(){
  const c=champ().cur;if(!c||!await askConfirm(`Abandonar o campeonato ${cupBy(c.cup).name}? As ${c.stages.length} etapa(s) corridas serão perdidas. Os tempos continuam no ranking.`))return;
  champ().cur=null;persist('Campeonato abandonado',cupBy(c.cup).name);refreshAll();renderTimedRuns();
}
function installChamp(){
  $('#taCarBtn').addEventListener('click',openCarSheet);
  $('#taCupBtn').addEventListener('click',()=>{if(ta.state!=='idle')return;hideTa();goToPage('trips');renderChamp();$('#champPanel').scrollIntoView({block:'start'})});
  $('#taBoardSheet').addEventListener('click',e=>{const c=onCarPick(e);if(!c)return;try{localStorage.setItem(CAR_KEY,JSON.stringify(c))}catch(x){}taOptionsUi();drawMyCar();updateGauge()});
  $('#champPanel').addEventListener('click',e=>{const q=a=>e.target.closest('['+a+']');let x;if(x=q('data-cup-start'))openCupForm(x.dataset.cupStart);else if(x=q('data-cup-race'))champRace(x.dataset.cupRace);else if(q('data-cup-quit'))quitCup()});
}

// --- tela sempre ligada ---
async function wakeOn(){try{if('wakeLock' in navigator&&ta.state==='running'&&!ta.wake){ta.wake=await navigator.wakeLock.request('screen');ta.wake.addEventListener('release',()=>{ta.wake=null})}}catch(e){ta.wake=null}}
function wakeOff(){try{if(ta.wake)ta.wake.release()}catch(e){}ta.wake=null}

// --- orientação: trava do sistema quando possível; senão o app gira o desenho ---
function taActualLandscape(){return matchMedia('(orientation: landscape)').matches}
function applyTaOrientation(){
  const st=$('#taStage');if(!st)return;
  const want=ta.orient,land=want==='landscape',open=!$('#timeAttack').hidden;
  const coarse=matchMedia('(pointer: coarse)').matches;
  // SAFE-4.64.0: a trava do sistema pode se perder (saída da tela cheia); aí o app gira o desenho e tenta travar de novo, e os botões não encolhem
  if(open&&ta.locked&&coarse&&land!==taActualLandscape()&&Date.now()-(ta.lockAt||0)>900){ta.locked=false;taRelock()}
  const mismatch=open&&ta.state!=='finished'&&!ta.locked&&coarse&&(land!==taActualLandscape());
  st.classList.toggle('ta-land',land);
  st.classList.toggle('ta-rot-cw',mismatch&&land);
  st.classList.toggle('ta-rot-ccw',mismatch&&!land);
  const b=$('#taRotate');if(b){b.hidden=true;b.setAttribute('aria-label',land?'Mudar para vertical':'Mudar para horizontal');b.querySelector('span').textContent=land?'Vertical':'Horizontal'}
  taMapLayout();
}
async function taRelock(){ // sem toque (o app instalado costuma aceitar); se não der, fica o desenho girado até o próximo toque
  const so=screen.orientation;if(!so||typeof so.lock!=='function'||$('#timeAttack').hidden)return;
  try{await so.lock(ta.orient);ta.locked=true;ta.lockAt=Date.now()}catch(e){ta.locked=false}
  applyTaOrientation();
}
async function setTaOrientation(mode){
  ta.orient=mode;try{localStorage.setItem(TA_ORIENT_KEY,mode)}catch(e){}
  ta.locked=false;
  const so=screen.orientation;
  if(so&&typeof so.lock==='function'&&matchMedia('(pointer: coarse)').matches){
    try{await so.lock(mode);ta.locked=true}catch(e){
      try{await taFullscreen();await so.lock(mode);ta.locked=true}catch(e2){ta.locked=false}
    }
    if(ta.locked)ta.lockAt=Date.now();
  }
  applyTaOrientation();
  // se a trava foi aceita mas a tela não girou (alguns aparelhos), o app gira o desenho
  if(ta.locked)setTimeout(()=>{if(ta.locked&&(ta.orient==='landscape')!==taActualLandscape()){ta.locked=false;applyTaOrientation()}},700);
}
function releaseTaOrientation(){try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock()}catch(e){}ta.locked=false;if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{})}

// --- tela ---
function updateTaView(){
  const t=$('#taTime');if(!t)return;
  const now=ta.state==='running'?Date.now():ta.endAt;
  const el=ta.state==='idle'?0:now-ta.startAt;
  t.textContent=fmtDur(el);
  taTitleUi();taInfoUi();
  const rel=$('#taRelogio');if(rel){const h=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});rel.hidden=ta.state!=='running';if(rel.textContent!==h)rel.textContent=h}
  const sub=$('#taSub'),gpsEl=$('#taGps');
  if(ta.state==='idle')sub.textContent='Pronto. A largada é automática quando o carro andar.';
  else if(ta.state==='running')sub.textContent=`Saída ${fmtClock(ta.startAt)} · agora ${fmtClock(Date.now())}`;
  else sub.textContent=`Saída ${fmtClock(ta.startAt)} · chegada ${fmtClock(ta.endAt)}`;
  const g=ta.gps;
  const tileProblem=!!(ta.map&&TA_MAP.tileErr>=3);
  // no modo mapa a linha de GPS só aparece quando há algo a avisar (mantém o mapa livre)
  gpsEl.classList.toggle('ta-quiet',!!ta.useMap&&(ta.state==='idle'?(!!ta.map&&!tileProblem):(!!g&&g.status==='on'&&!g.gaps&&!tileProblem)));
  if(!g||ta.state==='idle'){gpsEl.textContent=ta.useMap?(ta.map?'Mapa ao vivo ligado (usa internet).':'Carregando o mapa…')+(ta.map&&TA_MAP.tileErr>=3?' Sem imagens: sem internet.':''):'Distância medida pelo GPS do próprio aparelho.';return}
  const km=g.meters/1000,h=el/3600000;
  const lab={wait:'GPS: aguardando sinal…',weak:`GPS: sinal fraco (±${Math.round(g.acc||0)} m)`,on:`GPS ±${Math.round(g.acc||0)} m`,denied:'GPS desligado: permissão negada',error:`GPS: ${g.error||'indisponível'}`,off:'GPS desligado'}[g.status]||'';
  gpsEl.textContent=(g.fixes?`${fmtKm(km)} km · média ${h>0?Math.round(km/h):0} km/h · `:'')+lab+(g.gaps?` · ${g.gaps} intervalo(s) sem sinal`:'')+(ta.map&&TA_MAP.tileErr>=3?' · mapa sem imagens (sem internet)':'');
}
function setTaState(s){
  ta.state=s;vigiaLargada(s==='idle');if(s!=='running')movimentoUi(0);const root=$('#timeAttack');root.dataset.state=s;
  if(s!=='running'){ta.overview=false;ta.follow=true}overviewUi();radarReset();radarUi();shState(s);shareUi();
  $('#taStart').hidden=s!=='idle';$('#taStop').hidden=s!=='running';$('#taDone').hidden=s!=='finished';
  $('#taOptions').hidden=s!=='idle';
  musicUi();
  updateTaView();updateGauge();
}
function openTimeAttack(){
  if(!activeVehicles().length){notify('Cadastre um veículo antes de usar o cronômetro de trajeto.');return}
  taFullscreen();
  if(ta.state==='finished'&&ta.pending){showTa();setTaOrientation(ta.orient);return}
  ta.orient='landscape';
  // 3.8.0: as chaves lembram a última escolha; o mapa ligado traz junto o limite da via
  ta.useMap=prefOn('garagemTaMap',false);ta.limitOnline=prefOn('garagemTaLimit',ta.useMap);ta.ghostsOn=false;ta.trafficOn=false;
  ta.mapFixed=false;ta.lastFix=null;ta.pistaId=null;ta.boss=false;ta.bossRota=null;ta.champ=null;ta.limit={manual:null,auto:null,status:''};resetTaRunState();clearGhostMarkers();ta.ghosts=[];ta.ghostRoute=null;taMapApplyUi();
  let snd=true;Object.defineProperty(ta,'sound',{configurable:true,get:()=>snd&&!CALL.quiet,set:v=>{snd=v}}); // na ligação, todo efeito do app se cala
  try{ta.sound=localStorage.getItem('garagemTaSound')!=='0'}catch(e){}
  viradaAno();buildGauge();taOptionsUi();loadVoices();radarLoad();sfxLoad();
  try{ta.gaugeMini=localStorage.getItem('garagemTaGaugeMini')==='1'}catch(e){ta.gaugeMini=false}
  $('#timeAttack').dataset.gauge=ta.gaugeMini?'mini':'full';
  setTaState('idle');showTa();setTaOrientation(ta.orient);restoreMusicChoice();musicUi();renderGhostInfo(); // SAFE-4.64.0: trava já ao abrir, dentro do toque (a largada é automática, sem toque)
  if(ta.useMap)taMapOn();
  themePlay('menu');
  autoPacks();
  if(ta.useMap||ta.limitOnline||(ta.ghostsOn&&ghostable().length))idlePosition();
  const v=activeVehicle();$('#taVehicle').textContent=v?v.name:'';
}
function showTa(){const r=$('#timeAttack');r.hidden=false;document.documentElement.classList.add('ta-open');applyTaOrientation();setTimeout(()=>{const b=r.querySelector('.ta-actions button:not([hidden])');b&&b.focus()},40)}
function hideTa(){vigiaLargada(false);sfxStop();closePistaScreen();if(TH.name==='menu'||ta.state==='finished')themeStop();voiceStop();musicDrop();musicUi();clearGhostMarkers();ta.useMap=false;taMapApplyUi();$('#timeAttack').hidden=true;document.documentElement.classList.remove('ta-open');releaseTaOrientation();applyTaOrientation()}
function startTa(){
  const v=activeVehicle();ta.vehicleId=v?.id||null;ta.startKm=v?(currentOdometer(v.id)||null):null;
  ta.startAt=Date.now();ta.endAt=0;ta.pending=null;ta.head=0;ta.bruscos=0;ta.antV=null;ta.ultBrusco=0;paradoDesde=0;taFullscreen();
  closePistaScreen();themeStop();taAudioUnlock();loadVoices();resetTaRunState();
  const pi=ta.pistaId&&pistaById(ta.pistaId),far=pi?startDistance(pi):null;if(far!==null&&far>200)notify(`Atenção: você está a ${fmtDist(far)} da largada de “${pi.name}”.`);
  largadaPlay();sfxUnlock(); // dentro do toque em Iniciar, para o navegador liberar o áudio
  ta.teveRota=!!NAV.r;chUi&&chUi.fechar();
  setTaState('running');
  coHud();
  // no desafio toca a música do chefe; a do motorista só entra se ele tocar no play
  if(chefeAtivo()&&ta.sound)themePlay('chefe');
  else if(MU.cur)musicPlay(MU.cur,MU.idx); // a música escolhida entra agora, ainda dentro do toque
 gpsStart();wakeOn();ta.follow=true;$('#taRecenter').hidden=true;
  if(prefOn(OVER_KEY,false)&&ta.useMap&&ta.ghosts.length)setOverview(true,true);else overviewUi();
  clearInterval(ta.timer);ta.timer=setInterval(()=>{updateTaView();speedTick();fiscal();ghostTick()},250);
  if(ta.orient==='landscape'&&!ta.locked)setTaOrientation('landscape');
}
function stopTa(fim){
  if(ta.state!=='running')return;
  sfxStop();
  ta.endAt=Number.isFinite(fim)&&fim>ta.startAt?fim:Date.now();clearInterval(ta.timer);ta.timer=null;gpsStop();wakeOff();
  if(window.GFGaragem&&window.GFGaragem.estacionou)window.GFGaragem.estacionou(ta.lastFix);
  const g=ta.gps||{};
  ta.pending={car:{...myCar()},startAt:ta.startAt,endAt:ta.endAt,durationMs:ta.endAt-ta.startAt,vehicleId:ta.vehicleId,startKm:ta.startKm,
    gpsKm:g.fixes>1&&g.meters>0?Math.round(g.meters/100)/10:null,gpsGaps:g.gaps||0,gpsCoverage:ta.endAt>ta.startAt?Math.max(0,Math.min(1,1-(g.gapMs||0)/(ta.endAt-ta.startAt))):null};
  if(g.raw&&g.raw.length>1&&ta.lastFix)g.raw.push([ta.lastFix.lat,ta.lastFix.lon,ta.pending.durationMs/1000,g.raw[g.raw.length-1][3],0]); // fecha a trilha no instante da parada
  ta.pending.log=ta.log||[];ta.pending.look=window.GFJogo?.look?.()||null;ta.pending.track=(g.raw&&g.raw.length>1)?simplifyTrack(g.raw):[];ta.pending.prof=g.raw&&g.raw.length>1?tripProfile(g.raw):null;ta.pending.tol=ta.tol>=1?1:Math.floor(ta.tol*1000)/1000;ta.pending.coins=coSaldo();ta.pending.overSec=Math.round(ta.overSec);ta.pending.overMax=Math.round(ta.overMax);ta.pending.limPct=ta.pending.durationMs>0?Math.min(100,Math.round((ta.limMs||0)/ta.pending.durationMs*100)):0;
  musicPause();
  ta.pending.noOdo=g.fixes>1&&Math.round(ta.pending.gpsKm||0)===0; // o GPS não mediu nem 1 km inteiro de mudança no odômetro
  // perfeito só com o limite conhecido em 80% do trajeto: sem limite não há o que respeitar
  ta.pending.perfeito=ta.overSec===0&&!ta.overMax&&(ta.pending.limPct||0)>=CH.COM_LIMITE&&!ta.pending.noOdo;
  themePlay(ta.pending.perfeito?'perfeito':'fim');
  voiceStop();if(ta.pending.perfeito)perfectVoz();else say(ta.pending.noOdo?'cancel':ta.tol>=1?'bad':'good',5); // junto com a música da chegada
  if(ta.noLimWarned){const n=$('#persistentNotice');if(n&&/voz de velocidade/.test(n.textContent))n.classList.remove('show')}
  ta.pending.maxKmh=ta.maxSpeed>0?Math.round(ta.maxSpeed):null;ta.pending.beeps=ta.beeps||0;
  ta.speed=NaN;updateGauge();
  ta.pending.suave=window.GFJogo?.chegada?.(ta.pending.gpsKm||0,ta.pending.durationMs)||null;ta.pending.torcida=window.GFJogo?.bonusTorcida?.()||0;
  window.GFViagem?.encerrou?.(ta.pending);
  if(ta.champ)ta.champRes=finishStage(ta.pending);
  const pistaDaCorrida=ta.pistaId;
  ta.pending.limpo=ta.overSec===0&&!ta.overMax&&(ta.pending.limPct||0)>=CH.COM_LIMITE&&!ta.pending.noOdo&&(ta.pending.gpsKm||0)>=.5;
  ta.pending.bruscos=Math.max(ta.bruscos||0,(ta.pending.suave&&ta.pending.suave.eventos)||0);ta.boss=false;ta.bossRota=null;


  setTaState('finished');applyTaOrientation(); // SAFE-4.64.0: a tela não gira na chegada; volta ao normal só ao fechar o cronômetro
  taMapFit(ta.pending.track);
  openTaSaveForm();
}
async function discardTa(){
  if(ta.pending&&!await askConfirm(`Descartar este trajeto (${fmtDur(ta.pending.durationMs)})? O tempo não será salvo.${ta.champRes&&ta.champRes.ok?' O resultado da etapa do campeonato já está registrado e continua valendo.':''}`))return;
  ta.pending=null;themeStop();closeModal();setTaState('idle');hideTa();notify('Trajeto descartado.');
}

// --- botão de parar: segurar 1 segundo ---
function holdStart(e){
  if(ta.state!=='running'||ta.hold)return;
  if(e&&e.pointerId!==undefined){try{e.currentTarget.setPointerCapture(e.pointerId)}catch(x){}}
  const btn=$('#taStop'),t0=performance.now();
  const step=now=>{if(!ta.hold)return;const p=Math.min(1,(now-t0)/1000);btn.style.setProperty('--p',p);if(p>=1){holdEnd(true);return}ta.hold.raf=requestAnimationFrame(step)};
  ta.hold={raf:requestAnimationFrame(step)};btn.classList.add('holding');
}
function holdEnd(done){
  if(!ta.hold)return;cancelAnimationFrame(ta.hold.raf);ta.hold=null;
  const btn=$('#taStop');btn.classList.remove('holding');btn.style.setProperty('--p',0);
  if(done===true)stopTa();
}

// --- salvar no final: de X para Y ---
function taRecordLine(from,to){
  if(!ta.pending||!placeNorm(from)||!placeNorm(to))return 'Informe a origem e o destino para saber se há um chefão neste trajeto.';
  {const c=SAFE.chefeDe(data,from,to);return c?`⚔ Chefão deste trajeto: ${c.nome}. Salve para saber a sua pontuação.`:'Trajeto sem chefão. Salve para saber a sua pontuação.'}
  const s=routeSummary(routeRuns(from,to));
  if(!s)return 'Primeiro tempo registrado neste trajeto.';
  const d=ta.pending.durationMs-s.best.durationMs;
  return d<0?`Novo recorde do trajeto: ${fmtDiff(d)} em relação ao melhor anterior (${fmtDur(s.best.durationMs)}).`:`${fmtDiff(d)} em relação ao melhor tempo (${fmtDur(s.best.durationMs)} em ${fmtDate(runDate(s.best))}). Média do trajeto: ${fmtDur(s.avg)} em ${s.count} tempo(s).`;
}
// estimativa do odômetro na chegada: km de saída + distância medida pelo GPS
function odoEstimate(){const p=ta.pending,s=Number(($('#ta-km-start')||{}).value);return p&&p.gpsKm!=null&&Number.isFinite(s)&&s>=0&&String(($('#ta-km-start')||{}).value).trim()!==''?Math.round(s+p.gpsKm):null}
function renderOdoConfirm(){
  const box=$('#taOdoBox');if(!box)return;const est=odoEstimate();
  if(est!==null&&ta.odoMode!=='edit'){
    box.innerHTML=`<div class="odo-confirm${ta.odoMode==='ok'?' ok':''}"><p>O odômetro do carro marca <strong>${est.toLocaleString('pt-BR')} km</strong> agora?</p><small>Estimativa: km de saída + ${fmtKm(ta.pending.gpsKm)} km medidos pelo GPS.</small><div class="odo-actions"><button type="button" class="btn${ta.odoMode==='ok'?' primary':''}" id="taOdoYes" aria-pressed="${ta.odoMode==='ok'}">${ICON('check')} Sim, confere</button><button type="button" class="btn" id="taOdoNo">Não, corrigir</button></div><input type="hidden" id="ta-km-end" value="${est}"></div>`;
    $('#taOdoYes').onclick=()=>{ta.odoMode='ok';renderOdoConfirm()};
    $('#taOdoNo').onclick=()=>{ta.odoMode='edit';renderOdoConfirm();setTimeout(()=>{const i=$('#ta-km-end');i.focus();i.select()},30)};
  }else{
    box.innerHTML=`<label for="ta-km-end">Km no painel do carro agora *</label><input id="ta-km-end" type="number" min="0" step="1" inputmode="numeric" required value="${est!==null?est:''}"><small>${est!==null?'Digite o valor exato do painel; ele passa a ser o odômetro do app.':'Sem distância pelo GPS: digite o km que o painel do carro mostra.'}</small>`;
  }
}
// faixa de comemoração no topo do registro; as animações rodam poucas vezes e param (não esquenta o aparelho)
const perfectHtml=()=>`<div class="pf" role="status" aria-label="Perfect! Nenhum excesso de velocidade"><div class="pf-luz" aria-hidden="true"></div>${Array.from({length:18},(_,i)=>`<i class="pf-c" aria-hidden="true" style="--x:${(i*53)%100}%;--d:${(i%6)*.15}s;--c:${['#ffd24a','#ff3b30','#1f7bff','#19c37d','#ff5fd2'][i%5]}"></i>`).join('')}<strong aria-hidden="true">${[...'PERFECT!'].map((l,i)=>`<b style="--i:${i}">${l}</b>`).join('')}</strong><small>★ Nenhum excesso de velocidade ★</small>${[[6,22],[15,68],[30,8],[72,6],[86,62],[93,24]].map(([x,y],i)=>`<i class="estrela" aria-hidden="true" style="left:${x}%;top:${y}%;font-size:${14+i%3*5}px;animation-delay:${i*.27}s">✦</i>`).join('')}</div>`;
function openTaSaveForm(){
  const p=ta.pending;if(!p)return;
  const vs=activeVehicles();const places=knownPlaces();
  const gpsTxt=p.gpsKm?`${fmtKm(p.gpsKm)} km pelo GPS · média ${Math.round(p.gpsKm/(p.durationMs/3600000))} km/h${p.gpsGaps?` · ${p.gpsGaps} intervalo(s) sem sinal (distância aproximada)`:''}`:'Sem distância pelo GPS.';
  openModal('Trajeto concluído',`${p.perfeito?perfectHtml():''}<form id="taForm"><div class="ta-summary"><strong>${fmtDur(p.durationMs)}</strong><span>Saída ${fmtClock(p.startAt)} · chegada ${fmtClock(p.endAt)}${new Date(p.startAt).toDateString()!==new Date(p.endAt).toDateString()?' (dia seguinte)':''}</span><span>${esc(gpsTxt)}</span></div>
  <datalist id="taPlaces">${places.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
  <div class="formgrid"><div class="field full form-section"><strong>Trajeto feito</strong></div>
  <div class="field"><label for="ta-from">De (lugar X) *</label><input id="ta-from" list="taPlaces" required maxlength="80" autocomplete="off" placeholder="Ex.: Casa"></div>
  <div class="field"><label for="ta-to">Para (lugar Y) *</label><input id="ta-to" list="taPlaces" required maxlength="80" autocomplete="off" placeholder="Ex.: Trabalho"></div>
  <div class="field full" id="taPistaNote" hidden></div>
  <div class="field full"><button type="button" class="btn small" id="taSwap">${ICON('transfer')} Inverter origem e destino</button></div>
  <div class="field full"><div class="notice info" id="taRecord" role="status">${esc(taRecordLine('',''))}</div></div>
  <div class="field full form-section"><strong>Viagem e odômetro</strong></div>
  <div class="field full"><label for="ta-vehicle">Veículo</label><select id="ta-vehicle">${vs.map(x=>`<option value="${esc(x.id)}" ${x.id===p.vehicleId?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
  <div class="field full"><label for="ta-km-start">Km na saída (registrado no app) *</label><input id="ta-km-start" type="number" min="0" step="1" inputmode="numeric" required value="${p.startKm||''}"><small>${p.startKm?'Último odômetro registrado. Corrija se não for o que o carro marcava na saída.':'O app ainda não tem odômetro deste carro: informe o km da saída.'}</small></div>
  <div class="field full" id="taOdoBox"></div>
  ${p.track&&p.track.length>1?`<div class="field full"><label class="checkline"><input type="checkbox" id="ta-keep-track" checked> Guardar o percurso (${p.track.length} pontos) para ver a trilha no mapa e correr contra o fantasma</label><small>As coordenadas ficam só neste aparelho e entram no backup. Desmarque se não quiser registrar os lugares por onde passou.</small></div>`:''}
  <div class="field full"><label for="ta-notes">Observações</label><input id="ta-notes" maxlength="200" placeholder="Ex.: chuva, trânsito na marginal"></div></div>
  <div class="form-actions"><button type="button" class="btn danger" id="taDiscard">Descartar</button><button type="submit" class="btn primary">Salvar trajeto</button></div></form>`);
  const upd=()=>{$('#taRecord').textContent=taRecordLine($('#ta-from').value,$('#ta-to').value)};
  $('#ta-from').addEventListener('input',upd);$('#ta-to').addEventListener('input',upd);
  $('#taSwap').onclick=()=>{const a=$('#ta-from').value;$('#ta-from').value=$('#ta-to').value;$('#ta-to').value=a;upd()};
  $('#taDiscard').onclick=discardTa;
  const armed=ta.pistaId&&pistaById(ta.pistaId),found=armed&&matchesPista(armed,p.track)?armed:pistas().find(x=>matchesPista(x,p.track));
  if(found){$('#ta-from').value=found.from;$('#ta-to').value=found.to;upd()}
  if(found||armed){const n=$('#taPistaNote');n.hidden=false;n.innerHTML=found?`<div class="notice info">Pista reconhecida: <strong>${esc(found.name)}</strong>.</div>`:`<div class="notice warn">O caminho não bate com a pista “${esc(armed.name)}”. Se for outro trajeto, use outros nomes.</div>`}
  if(ta.champRes){const n=$('#taPistaNote');n.hidden=false;n.insertAdjacentHTML('beforeend',stageNote(ta.champRes))}
  ta.odoMode=null;renderOdoConfirm();
  $('#ta-km-start').addEventListener('input',()=>{if(ta.odoMode!=='edit')renderOdoConfirm()});
  $('#taForm').onsubmit=e=>{e.preventDefault();saveTaRun()};
  setTimeout(()=>{const i=$('#ta-from');if(i&&!i.value)i.focus()},60);
}
async function saveTaRun(){
  const p=ta.pending;if(!p)return;
  const canon=x=>{const t=x.replace(/\s+/g,' ').trim();const k=placeNorm(t);return knownPlaces().find(pl=>placeNorm(pl)===k)||t};
  const from=canon($('#ta-from').value),to=canon($('#ta-to').value);
  if(!from||!to){notify('Informe de onde saiu (lugar X) e aonde chegou (lugar Y).');return}
  const vehicleId=$('#ta-vehicle').value||p.vehicleId;
  const ks=$('#ta-km-start').value.trim(),ke=($('#ta-km-end')||{value:''}).value.trim();
  let startKm=Number(ks);const endKm=Number(ke);
  if(ks===''||!Number.isSafeInteger(startKm)||startKm<0){notify('Informe o km de saída (número inteiro).');$('#ta-km-start').focus();return}
  const est=odoEstimate();
  if(est!==null&&ta.odoMode!=='ok'&&ta.odoMode!=='edit'){notify('Confirme se o odômetro do carro marca '+est.toLocaleString('pt-BR')+' km, ou toque em "Não, corrigir".');return}
  if(ke===''||!Number.isSafeInteger(endKm)){notify('Informe o km que o painel do carro mostra agora.');const i=$('#ta-km-end');i&&i.focus&&i.focus();return}
  if(endKm<startKm){
    // o painel marca menos do que o app tinha: o odômetro do app estava adiantado. Ajusta a saída mantendo a distância medida.
    const dist=Math.max(0,Math.round(p.gpsKm||0)),fix=Math.max(0,endKm-dist);
    if(!await askConfirm(`O painel marca ${endKm.toLocaleString('pt-BR')} km, menos do que o app registrava na saída (${startKm.toLocaleString('pt-BR')} km). O odômetro do app estava adiantado.\n\nCorrigir o km de saída para ${fix.toLocaleString('pt-BR')} km (chegada − ${dist} km do GPS) e atualizar o odômetro do app?`))return;
    startKm=fix;$('#ta-km-start').value=String(fix);
  }
  const odoKm=endKm-startKm;
  if(ta.odoMode==='edit'&&p.gpsKm&&Math.abs(odoKm-p.gpsKm)>Math.max(5,p.gpsKm*.3)&&!await askConfirm(`Pelo odômetro informado, o trajeto teve ${odoKm} km, mas o GPS mediu ${fmtKm(p.gpsKm)} km. Confira se digitou certo. Salvar assim mesmo?`))return;
  const appKm=currentOdometer(vehicleId)||0;
  const run={id:uid(),vehicleId,from,to,startAt:new Date(p.startAt).toISOString(),endAt:new Date(p.endAt).toISOString(),durationMs:p.durationMs,gpsKm:p.gpsKm,gpsGaps:p.gpsGaps,gpsCoverage:p.gpsCoverage,startKm,endKm,odoCheck:est===null?'digitado':ta.odoMode==='ok'?'confirmado':'corrigido',maxKmh:p.maxKmh,avgKmh:p.durationMs>0?Math.round((odoKm||p.gpsKm||0)/(p.durationMs/3600000)):null,notes:$('#ta-notes').value.trim(),tol:p.tol,coins:p.coins,trk:($('#ta-keep-track')&&$('#ta-keep-track').checked&&p.track&&p.track.length>1)?encTrack(p.track):'',overSec:p.overSec||0,overMax:p.overMax||0,prof:p.prof||null,limPct:p.limPct||0,player:ta.champ?ta.champ.player:'',car:p.car,tripId:'',createdAt:new Date().toISOString()};
  const before=routeSummary(routeRuns(from,to));
  data.timedRuns=timedRuns();
  // toda cronometragem vira uma Viagem; a chegada passa a ser o odômetro do carro
  const tid=uid();run.tripId=tid;data.readings=data.readings||[];
  data.readings.push({id:tid+'-saida',vehicleId,km:startKm,date:isoDate(new Date(p.startAt)),at:run.startAt,type:'saida',tripId:tid,notes:`${from} → ${to}`,extra:0},{id:tid+'-chegada',vehicleId,km:endKm,date:isoDate(new Date(p.endAt)),at:run.endAt,type:'chegada',tripId:tid});
  const odoMsg=endKm!==appKm&&appKm>0&&endKm<appKm?` Odômetro do app ajustado de ${appKm.toLocaleString('pt-BR')} para ${endKm.toLocaleString('pt-BR')} km.`:'';
  ta.lastOdoMsg=odoMsg;

  const nota=SAFE.pontuar(data,run,p);run.score=nota.score;
  const duelo=SAFE.enfrentar(data,run,nota.score);if(duelo&&duelo.ok)run.chefe=true;
  run.coins=SAFE.moedas(run,nota.score)+(duelo?duelo.premio:0);
  run.log=p.log||[];run.look=p.look||null;
  data.timedRuns.filter(r=>r.log).slice(0,-19).forEach(r=>{delete r.log}); // só as 20 corridas mais recentes guardam os eventos (espaço do aparelho)
  data.timedRuns.push(run);shopCredit(run.coins);
  ta.nota={id:run.id,...nota,duelo,bruscos:p.bruscos};
  if(!persist('Trajeto cronometrado',`${from} → ${to} · ${fmtDur(p.durationMs)} · odômetro ${endKm.toLocaleString('pt-BR')} km (${run.odoCheck})`)){refreshAll();return}
  if(ta.champRes)ta.champRes.runId=run.id;
  ta.pending=null;setTaState('idle');hideTa();refreshAll();
  if(endKm===startKm&&!p.noOdo)say('cancel',5); // salvo sem mudança no odômetro (depois de hideTa, que cala as vozes)
  showTaResult(run,before);
  if(duelo&&duelo.primeira)notify(`${duelo.chefe.nome} derrotado! ${CARS[duelo.chefe.carro][0]} liberado na garagem.`);
  window.GFJogo?.salvou?.(run,p.track,p.suave,p.torcida);
  window.GFViagem?.salvou?.(run);
}
// 4.0.0: vermelho = barra de tolerância esvaziada; tempos anteriores à barra seguem a regra antiga (3 s ou mais acima do limite)
const isOver=r=>!!r&&(r.overSec>0||r.overMax>0); // Safe: qualquer excesso conta
const wasFast=r=>!!r&&!isOver(r)&&r.overSec>=3; // passou do limite, mas a barra não esvaziou
const isClean=r=>!!r&&!isOver(r)&&r.limPct>=80; // selo positivo só com limite conhecido em 80% do tempo ou mais
// PERFECT no ranking: nenhum instante acima do limite (o máximo de excesso pega até o que arredonda para 0 s), mesmo critério da chegada
const isPerfect=r=>isClean(r)&&!r.overSec&&!r.overMax&&!(r.gpsKm!=null&&r.gpsKm<.5);
// estrelas piscando em volta do selo: [posição x, y, atraso, tamanho]. Só opacidade e escala, que não pesam
const estrelas=()=>[[-3,-35,0,15],[22,70,.5,11],[40,-55,.9,12],[63,75,.2,14],[80,-40,1.2,10],[101,-20,.7,17],[108,60,1,12],[-7,55,1.4,10]].map(([x,y,d,t])=>`<i class="estrela" aria-hidden="true" style="left:${x}%;top:${y}%;font-size:${t}px;animation-delay:${d}s">✦</i>`).join('');
const overBadge=r=>isPerfect(r)?`<em class="hs-flag perfect">★ PERFECT ★${estrelas()}</em>`:isOver(r)?`<em class="hs-flag over">✖ ULTRAPASSOU O LIMITE · ${fmtDur(r.overSec*1000)}${r.overMax?` · até +${Math.round(r.overMax)} km/h`:''}</em>`:isClean(r)?`<em class="hs-flag ok">★ DENTRO ${wasFast(r)?`DA TOLERÂNCIA · ${Math.round(r.tol*100)}% usada`:'DO LIMITE'}</em>`:'<em class="hs-flag nd">Limite não verificado</em>';
const trackOpts=r=>({from:r.from,to:r.to,over:isOver(r)||wasFast(r),startAt:Date.parse(r.startAt)});
function overStretches(tr){
  const out=[];let c=null;
  for(let i=1;i<tr.length;i++){
    const sp=tr[i][4]||0;if(!sp)continue;
    if(!c||tr[i-1][2]-tr[c.b][2]>5){c={a:i-1,b:i,m:0,peak:0,lim:0};out.push(c)}   // pausas de até 5 s contam como o mesmo trecho
    c.b=i;c.m+=haversine({lat:tr[i-1][0],lon:tr[i-1][1]},{lat:tr[i][0],lon:tr[i][1]});if(sp>c.peak){c.peak=sp;c.lim=tr[i][3]}
  }
  return out;
}
function overList(tr,o){
  if(!o.over)return '';const st=overStretches(tr);if(!st.length)return '';
  const m=x=>x>=1000?(x/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km':Math.round(x)+' m';
  return `<div class="over-list"><strong>⚠ ${st.length} trecho(s) acima do limite</strong><ol>${st.slice(0,20).map(c=>`<li><b>${c.peak} km/h</b> em via de ${c.lim} · ${m(c.m)}${Number.isFinite(o.startAt)?` · às ${fmtClock(o.startAt+tr[c.a][2]*1000)}`:''}</li>`).join('')}</ol>${st.length>20?`<small>e mais ${st.length-20}.</small>`:''}</div>`;
}
const overNote=r=>`<p class="over-note">⚠ Acima do limite da via por ${fmtDur(r.overSec*1000)}${r.overMax?` (até ${Math.round(r.overMax)} km/h acima)`:''}.${r.trk?'':' O percurso não foi gravado, por isso não dá para mostrar onde.'}</p>`;
function notaHtml(run){
  const n=ta.nota&&ta.nota.id===run.id?ta.nota:null;
  if(!n)return `<p class="ta-cmp">${Number.isFinite(run.score)?run.score+' pontos':'Recorde preservado'}</p>`;
  const d=n.duelo;
  return `<p class="ta-cmp${n.score>=SAFE.VENCE?' best':''}">${n.score} de 1000 pontos</p><p class="muted">${n.score?`Suavidade ${n.suave} de 600 (${n.bruscos} arrancada(s) ou freada(s) brusca(s)) · tempo ${n.tempo} de 400${n.alvo?` (alvo ${fmtDur(n.alvo)}; chegar antes perde pontos, depois não)`:''}`:'Sem pontos: houve excesso de velocidade, o limite não foi verificado em 80% do trajeto ou o percurso foi curto demais.'}</p>${d?`<div class="notice ${d.ok?'info':'warn'}">⚔ ${esc(d.chefe.nome)}: <strong>${d.ok?(d.primeira?'derrotado! '+esc(CARS[d.chefe.carro][0])+' liberado':'vencido de novo'):'ainda de pé'}</strong>${d.ok?'':' · '+esc(d.motivo)}</div>`:''}`;
}
function painelChefes(){
  const l=SAFE.chefes(data),v=SAFE.vencidos(data);
  if(!l.length)return '<p class="muted">Nenhum chefão: não havia tempo dentro do limite para guardar.</p>';
  const tacas=CUPS.map(c=>`<li>${v>=c.n?'🏆':'·'} ${c.name}: ${Math.min(v,c.n)} de ${c.n} chefões</li>`).join('');
  return `<p class="muted">Vença com ${SAFE.VENCE} pontos ou mais, sem passar do limite. Chegar antes do alvo tira pontos.</p><ul>${l.map(c=>`<li><strong>${c.vencido?'✅':'⚔'} ${esc(c.nome)}</strong> · ${esc(CARS[c.carro][0])}<br><small>${esc(c.from)} → ${esc(c.to)} · alvo ${fmtDur(c.ms*SAFE.FOLGA)} (recorde guardado ${fmtDur(c.ms)})</small></li>`).join('')}</ul><h4>Taças</h4><ul>${tacas}</ul>`;
}
function showTaResult(run,before){
  ta.lastResult=[run,before];
  const dist=run.endKm!=null&&run.endKm>run.startKm?run.endKm-run.startKm:run.gpsKm;
  const src=run.endKm!=null&&run.endKm>run.startKm?'pelo odômetro':'pelo GPS';
  const rk=routeKey(run.from,run.to),pos=topRuns(rk).findIndex(r=>r.id===run.id)+1;
  let cmp;
  cmp=notaHtml(run);if(0)
  ;
  const cr=ta.champRes&&ta.champRes.runId===run.id?ta.champRes:null;
  const hs=`${cr?stageResultHtml(cr):''}${coBoard(run)}<div id="hsBox">${pos?`<div class="hs-win ${isOver(run)?'over':isClean(run)?'clean':''}">${pos===1?'1º lugar!':`Você entrou no Top 10: ${pos}º lugar`}</div>${isOver(run)?'<p class="over-note">✖ Entrou no ranking ultrapassando o limite da via.</p>':isClean(run)?`<p class="clean-note">★ Entrou no ranking ${wasFast(run)?`dentro da tolerância (${Math.round(run.tol*100)}% da barra usada)`:'sem ultrapassar o limite de velocidade'}.</p>`:'<p class="muted">Sem selo: o limite da via não foi conhecido em boa parte do trajeto.</p>'}${cr?'':nameForm(run)}`:`<p class="muted">Este tempo ficou fora do Top 10. Se o seu nome já está no ranking, grave para atualizar.</p>${cr?'':nameForm(run)}`}${boardHtml(rk,{hl:run.id,fill:true})}</div>`;
  openModal('Trajeto registrado',`<div class="ta-result"><span class="eyebrow">Trajeto feito</span><h3>De ${esc(run.from)} para ${esc(run.to)}</h3><div class="ta-result-time">${fmtDur(run.durationMs)}</div><p class="muted">${fmtDate(runDate(run))} · saída ${fmtClock(Date.parse(run.startAt))} · chegada ${fmtClock(Date.parse(run.endAt))} · ${esc(vehicleName(run.vehicleId))}</p>${dist?`<p>${fmtKm(dist)} km ${src} · média ${Math.round(dist/(run.durationMs/3600000))} km/h${run.maxKmh?` · máxima ${run.maxKmh} km/h`:''}</p>`:''}<p class="muted">Viagem registrada · odômetro ${Number(run.endKm).toLocaleString('pt-BR')} km (${esc(run.odoCheck)}).${esc(ta.lastOdoMsg||'')}</p>${isOver(run)||wasFast(run)?overNote(run):''}${(pi=>pi?`<p class="pista-line">Pista: <strong>${esc(pi.name)}</strong></p>`:run.trk?`<p class="pista-line"><button type="button" class="btn small" data-pista-new="${esc(run.id)}">Salvar como pista</button></p>`:'')(pistaOf(rk))}${fuelBox(run)}${cmp}${hs}${trackView(runTrack(run),trackOpts(run))}</div><div class="form-actions"><button type="button" class="btn" data-page="trips" id="taSeeHistory">Ver histórico</button><button type="button" class="btn primary" id="taResultClose">Fechar</button></div>`);
  mountTrackMap($('.ta-result .track-view'),runTrack(run),trackOpts(run));
  wireNameForm(run.id,(n,msg)=>{const cb=$('#coBox');if(cb)cb.outerHTML=coBoard(timedRuns().find(r=>r.id===run.id)||run);const p=topRuns(rk).findIndex(r=>r.id===run.id)+1;$('#hsBox').innerHTML=`<div class="hs-win ${isOver(run)?'over':isClean(run)?'clean':''}">${esc(n)} · ${p?`${p}º lugar`:'fora do Top 10'}</div>${boardHtml(rk,{hl:run.id,fill:true})}`;notify(msg)});
  $('#taResultClose').onclick=closeModal;$('#taSeeHistory').addEventListener('click',()=>closeModal());
}

// --- histórico por trajeto (página Viagens) ---
function renderTimedRuns(){
  renderPistas();renderChamp();
  const el=$('#timedRunsPanel');if(!el)return;
  const runs=timedRuns();
  if(!runs.length){el.innerHTML='<p class="muted">Nenhum trajeto cronometrado. Toque em Iniciar cronômetro ao sair; no final, informe de onde saiu e aonde chegou.</p>';return}
  const opened=new Set($$('#timedRunsPanel details[open]').map(d=>d.dataset.route));
  const groups=new Map();runs.forEach(r=>{const k=routeKey(r.from,r.to);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)});
  const list=[...groups.values()].map(rs=>({rs:[...rs].sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt))),s:routeSummary(rs)})).sort((a,b)=>String(b.rs[0].startAt).localeCompare(String(a.rs[0].startAt)));
  el.innerHTML=list.map(({rs,s})=>{const last=rs[0];
    const items=rs.map(r=>{const dist=r.endKm!==null&&r.endKm!==undefined?r.endKm-r.startKm:r.gpsKm;return `<div class="setting-row"><div><strong>${fmtDur(r.durationMs)}${r.player?` · ${esc(r.player)}`:''}${r.id===s.best.id?' <span class="pill green">Melhor</span>':''}${isPerfect(r)?` <span class="pill perfect">★ PERFECT${estrelas()}</span>`:isOver(r)?' <span class="pill red">✖ Ultrapassou o limite</span>':isClean(r)?` <span class="pill green">★ Dentro ${wasFast(r)?'da tolerância':'do limite'}</span>`:''}</strong><small>${fmtDate(runDate(r))} · ${fmtClock(Date.parse(r.startAt))}–${fmtClock(Date.parse(r.endAt))} · ${esc(vehicleName(r.vehicleId))}${dist?` · ${fmtKm(dist)} km${r.endKm!==null&&r.endKm!==undefined?'':' (GPS)'} · ${Math.round(dist/(r.durationMs/3600000))} km/h`:''}${r.notes?' · '+esc(r.notes):''}${(f=>f&&!f.missing?' · '+esc(fuelLine(f)):'')(runFuel(r))}</small></div><div class="record-actions">${canReplay(r)?`<button class="btn small" type="button" data-run-replay="${esc(r.id)}">▶ Replay</button>`:''}${r.trk?`<button class="btn small" type="button" data-run-track="${esc(r.id)}">Ver trilha</button>`:''}<button class="btn small danger" type="button" data-run-del="${esc(r.id)}">Apagar</button></div></div>`}).join('');
    const first=rs[rs.length-1];const k=routeKey(first.from,first.to);return `<details class="route-group" data-route="${esc(k)}"${opened.has(k)?' open':''}><summary><span class="route-name">${pistaOf(k)?`<b class="pista-tag">${esc(pistaOf(k).name)}</b> `:''}${esc(first.from)} → ${esc(first.to)}</span><span class="route-meta">Melhor ${fmtDur(s.best.durationMs)}${isOver(s.best)?' <b class="over-txt">⚠ acima do limite</b>':''} · média ${fmtDur(s.avg)} · ${s.count} tempo(s) · último ${fmtDur(last.durationMs)}${(l=>l.length?` · ≈ ${dec1(l.reduce((t,f)=>t+f.L,0)/l.length,2)} L${l.some(f=>f.cost)?' / '+money(l.reduce((t,f)=>t+(f.cost||0),0)/l.filter(f=>f.cost).length):''} por viagem`:'')(rs.map(runFuel).filter(f=>f&&!f.missing))}</span></summary>${(b=>!pistaOf(k)&&b?`<p class="pista-line"><button type="button" class="btn small" data-pista-new="${esc(b.id)}">Salvar como pista</button></p>`:'')([...rs].sort(byTime).find(r=>r.trk))}${boardHtml(k,{edit:true})}<h4 class="hs-all">Todas as viagens</h4>${items}</details>`}).join('');
}
async function deleteTimedRun(id){
  const r=timedRuns().find(x=>x.id===id);if(!r)return;
  if(!await askConfirm(`Apagar o tempo ${fmtDur(r.durationMs)} de ${r.from} → ${r.to} (${fmtDate(runDate(r))})?${r.tripId?'\n\nA viagem com a quilometragem continua em "Trechos registrados"; apague-a lá se quiser.':''}`))return;
  data.timedRuns=timedRuns().filter(x=>x.id!==id);
  if(!persist('Tempo de trajeto apagado',`${r.from} → ${r.to} · ${fmtDur(r.durationMs)}`)){refreshAll();return}
  refreshAll();notify('Tempo apagado.');
}
function installTimeAttack(){
  ta.orient='landscape';
  $('#taStart').addEventListener('click',startTa);
  const stop=$('#taStop');
  stop.addEventListener('pointerdown',holdStart);
  ['pointerup','pointercancel','lostpointercapture'].forEach(t=>stop.addEventListener(t,()=>holdEnd(false)));
  stop.addEventListener('contextmenu',e=>e.preventDefault());
  stop.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();holdStart()}});
  stop.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter')holdEnd(false)});
  $('#taDone').addEventListener('click',()=>openTaSaveForm());
  $('#taPlate').addEventListener('click',()=>{if(MU.cur)openMusic()}); // com música tocando, a placa abre as fontes
  $('#taClose').addEventListener('click',()=>{if(ta.state==='running'){abortTa();return}if(ta.state==='finished'&&ta.pending){discardTa();return}setTaState('idle');hideTa()});
  $('#taRotate').addEventListener('click',()=>setTaOrientation(ta.orient==='landscape'?'portrait':'landscape'));
  matchMedia('(orientation: landscape)').addEventListener('change',()=>{applyTaOrientation();setTimeout(applyTaOrientation,1000)});
  document.addEventListener('fullscreenchange',()=>{if(!$('#timeAttack').hidden)setTimeout(()=>{applyTaOrientation();if(!document.fullscreenElement)taRelock()},300)});
  $('#timeAttack').addEventListener('pointerdown',()=>{const st=$('#taStage');if(st&&(st.classList.contains('ta-rot-cw')||st.classList.contains('ta-rot-ccw')))setTaOrientation(ta.orient)},true);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!$('#timeAttack').hidden)taRelock()});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&ta.state==='running'){wakeOn();updateTaView()}});
  window.addEventListener('beforeunload',e=>{if(ta.state==='running'||ta.pending){e.preventDefault();e.returnValue=''}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#timeAttack').hidden&&!$('#modalBack').classList.contains('open')&&!$('#confirmBack').classList.contains('open')&&ta.state==='idle'){hideTa()}});
  document.addEventListener('click',e=>{const d=e.target.closest('[data-run-del]');if(d)deleteTimedRun(d.dataset.runDel);const tk=e.target.closest('[data-run-track]');if(tk)toggleRunTrack(tk);const rp=e.target.closest('[data-run-replay]');if(rp)openReplay(rp.dataset.runReplay);const nb=e.target.closest('[data-run-name]');if(nb)openNameEdit(nb.dataset.runName);const cf=e.target.closest('[data-run-chefe]');if(cf)openChefeForm(cf.dataset.runChefe,cf.dataset.chefePista);const cb=e.target.closest('[data-cons]');if(cb)openConsumptionForm(cb.dataset.cons);const q=a=>e.target.closest('['+a+']');let x;if(x=q('data-pista-new'))openPistaForm({runId:x.dataset.pistaNew});if(x=q('data-pista-name'))openPistaForm({id:x.dataset.pistaName});if(x=q('data-pista-del'))deletePista(x.dataset.pistaDel);if(x=q('data-pista-top'))openPistaBoard(x.dataset.pistaTop);if(x=q('data-pista-run')){const id=x.dataset.pistaRun;openTimeAttack();if(ta.state==='idle')armPista(id)}if(x=q('data-pista-arm'))armPista(x.dataset.pistaArm);if(e.target.closest('#taPistaBtn'))openPistaPicker()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&RP.el){e.stopPropagation();closeReplay()}},true);
  installV38();
  installChamp();installThemes();installPistaScreen();installRadar();
  $('#taMapToggle').addEventListener('click',toggleTaMap);
  $('#taLimitToggle').addEventListener('click',toggleTaLimit);
  $('#taLimitSheet').addEventListener('click',onLimitPick);
  $('#taStartSndBtn').addEventListener('click',openSfxSheet);
  $('#taMini').addEventListener('click',()=>setGaugeMini(false));
  $('#taGauge').addEventListener('click',()=>{if(ta.state==='running'&&$('#timeAttack').dataset.gauge==='mini'&&!ta.overview)setGaugeMini(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#taLimitSheet').classList.contains('open')){$('#taLimitSheet').classList.remove('open');e.stopPropagation()}},true);
  $('#taOverview').addEventListener('click',toggleOverview);
  for(const q of ['#taZoomIn','#taZoomOut'])$(q).addEventListener('click',()=>{if(ta.overview){setOverview(false);$('#taRecenter').hidden=false}});
  $('#taRecenter').addEventListener('click',()=>{setOverview(false);ta.follow=true;$('#taRecenter').hidden=true;if(ta.map&&ta.mapCenter)ta.map.setView(ta.mapCenter,Math.max(ta.map.getZoom(),16),{animate:true})});
  $('#taZoomIn').addEventListener('click',()=>ta.map&&ta.map.zoomIn());
  $('#taZoomOut').addEventListener('click',()=>ta.map&&ta.map.zoomOut());
  applyTaOrientation();
}

function installSheets(){
  const sheets=['#moreSheet','#fabSheet'];
  const closeSheets=()=>sheets.forEach(q=>$(q).classList.remove('open'));
  const open=(q,btn)=>{closeSheets();$(q).classList.add('open');btn&&btn.setAttribute('aria-expanded','true');setTimeout(()=>{const f=$(q).querySelector('button');f&&f.focus()},30)};
  document.addEventListener('click',e=>{
    if(e.target.closest('#moreNavBtn')){open('#moreSheet',$('#moreNavBtn'));return}
    if(e.target.closest('#fabBtn')){open('#fabSheet',$('#fabBtn'));return}
    if(e.target.classList.contains('sheet-back')||e.target.closest('.sheet button')){closeSheets();$('#moreNavBtn').removeAttribute('aria-expanded');$('#fabBtn').removeAttribute('aria-expanded')}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheets.some(q=>$(q).classList.contains('open'))){closeSheets();e.stopPropagation()}},true);
}
function installTableLabels(){
  let pending=false;
  new MutationObserver(()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;labelTables()})}).observe($('#app'),{childList:true,subtree:true});
  labelTables();
}
function installMoreMenus(){
  document.addEventListener('click',e=>{
    const inside=e.target.closest('.more-menu');
    document.querySelectorAll('.more-menu[open]').forEach(d=>{if(d!==inside||e.target.closest('.more-menu-list button'))d.removeAttribute('open')});
  });
}
function installUiEvents(){
  document.addEventListener('click',e=>{if(e.target.closest('[data-more-rows]')){rowLimit+=200;renderPage(currentPage())}});
  window.addEventListener('scroll',()=>document.body.classList.toggle('topbar-compact',window.scrollY>60),{passive:true});
}
function installDecimalInputs(){
  document.addEventListener('submit',e=>{
    const f=e.target;
    for(const i of f.querySelectorAll('input[data-decimal]')){
      const v=parseDecStr(i.value);
      if(v===null){notify('Valor numérico inválido. Exemplos aceitos: 1.234,56 · 1234,56 · 89,90.');e.preventDefault();e.stopImmediatePropagation();i.focus();return}
      i.value=v;
    }
  },true);
}
function recalcFuel(source){
  const pEl=document.getElementById('f-price'), tEl=document.getElementById('f-cost'), lEl=document.getElementById('f-liters');
  if(!pEl||!tEl||!lEl)return;
  const price=parseDec(pEl.value), total=parseDec(tEl.value), liters=parseDec(lEl.value);
  if(source==='liters'){
    if(price>0&&liters>0)tEl.value=(Math.round(liters*price*100)/100).toFixed(2);
  }else if(price>0&&total>0){
    lEl.value=String(Math.round(total/price*1000)/1000);
  }
}
function installV17Events(){
  document.addEventListener('keydown',trapModalFocus);
  const darkMq=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)');
  if(darkMq){
    const onSystemThemeChange=()=>{if(data.settings.theme==='system')applyTheme()};
    if(darkMq.addEventListener)darkMq.addEventListener('change',onSystemThemeChange);
    else if(darkMq.addListener)darkMq.addListener(onSystemThemeChange);
  }
  document.addEventListener('input',e=>{
    const id=e.target&&e.target.id;
    if(id==='f-price'||id==='f-cost')recalcFuel('total');
    else if(id==='f-liters')recalcFuel('liters');
  });
}
// ===== v1.8: próximas revisões no Início e preço do litro (tabela e gráfico) =====
function upcomingServices(){
  const today0=new Date(); today0.setHours(12,0,0,0);
  const out=[];
  for(const p of data.plannedServices||[]){
    if(p.status==='completed')continue;
    const v=vehicleById(p.vehicleId);
    if(!v||v.archived)continue;
    let dueDays=null,dueKm=null,overdue=false,soon=false;
    if(p.nextDate){
      const d=Math.round((new Date(p.nextDate+'T12:00:00')-today0)/864e5);
      dueDays=d; if(d<0)overdue=true; if(d<=30)soon=true;
    }
    if(Number(p.nextOdometer)>0){
      const k=Number(p.nextOdometer)-currentOdometer(v.id);
      dueKm=k; if(k<=0)overdue=true; if(k<=1000)soon=true;
    }
    if(!soon&&!overdue)continue;
    out.push({p,v,dueDays,dueKm,overdue});
  }
  return out.sort((a,b)=>(b.overdue-a.overdue)||((a.dueDays??99999)-(b.dueDays??99999)));
}
function renderUpcomingServices(){
  const el=$('#upcomingServicesPanel');
  if(!el)return;
  const items=upcomingServices();
  if(!items.length){el.innerHTML='<p class="muted">Nenhuma revisão vencida ou perto de vencer (30 dias ou 1.000 km).</p>';return}
  const unit=data.settings.distanceUnit;
  el.innerHTML=items.map(({p,v,dueDays,dueKm,overdue})=>{
    const parts=[];
    if(dueDays!==null)parts.push(dueDays<0?`vencida há ${-dueDays} dia(s)`:dueDays===0?'vence hoje':`vence em ${dueDays} dia(s) (${fmtDate(p.nextDate)})`);
    if(dueKm!==null)parts.push(dueKm<=0?`quilometragem atingida (${Number(p.nextOdometer).toLocaleString('pt-BR')} ${unit})`:`faltam ${Number(dueKm).toLocaleString('pt-BR')} ${unit}`);
    return `<div class="setting-row"><div style="min-width:0"><strong>${esc(p.title)}</strong><small>${esc(v.name)} · ${esc(parts.join(' · '))}</small></div><span class="pill ${overdue?'red':'amber'}">${overdue?'Vencida':'Próxima'}</span></div>`;
  }).join('');
}
function renderFuelPriceChart(){
  const el=$('#fuelPriceChart');
  if(!el)return;
  const v=activeVehicle();
  if(!v){el.innerHTML='';return}
  const pts=data.fuel.filter(r=>r.vehicleId===v.id&&Number(r.unitPrice)>0&&r.date).sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({d:r.date,p:Number(r.unitPrice)}));
  if(pts.length<2){el.innerHTML='<p class="muted">Registre pelo menos dois abastecimentos com preço do litro para ver a evolução.</p>';return}
  // 3.3.0: 1 unidade do desenho = 1 pixel da tela (texto sempre com 12 px ou mais), eixo Y com valores, datas no eixo X.
  const W=Math.max(300,Math.min(900,Math.round(el.clientWidth||640))),H=W<480?230:260;
  const L=64,R=16,T=18,B=34;
  const rawMin=Math.min(...pts.map(x=>x.p)),rawMax=Math.max(...pts.map(x=>x.p));
  const padv=(rawMax-rawMin)*.12||rawMax*.05||.1,min=Math.max(0,rawMin-padv),max=rawMax+padv,span=max-min||1;
  const X=i=>L+i*(W-L-R)/(pts.length-1);
  const Y=val=>T+(1-(val-min)/span)*(H-T-B);
  const ticks=[0,1,2,3].map(k=>min+span*k/3);
  const grid=ticks.map(t=>`<line class="grid-line" x1="${L}" x2="${W-R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text class="tick" x="${L-8}" y="${(Y(t)+4).toFixed(1)}" font-size="12" text-anchor="end">${money(t)}</text>`).join('');
  const line=pts.map((q,i)=>`${X(i).toFixed(1)},${Y(q.p).toFixed(1)}`).join(' ');
  const showDots=pts.length<=40;
  const dots=showDots?pts.map((q,i)=>`<circle class="dot" cx="${X(i).toFixed(1)}" cy="${Y(q.p).toFixed(1)}" r="4.5"><title>${esc(fmtDate(q.d))}: ${money(q.p)}/L</title></circle>`).join(''):'';
  const xl=[0,Math.floor((pts.length-1)/2),pts.length-1].filter((v2,i,a)=>a.indexOf(v2)===i);
  const xlabels=xl.map((i,k)=>`<text class="tick" x="${X(i).toFixed(1)}" y="${H-10}" font-size="12" text-anchor="${k===0?'start':k===xl.length-1?'end':'middle'}">${esc(fmtDate(pts[i].d))}</text>`).join('');
  const avg=pts.reduce((s,q)=>s+q.p,0)/pts.length;
  const last=pts[pts.length-1];
  el.innerHTML=`<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do preço do litro, de ${money(pts[0].p)} em ${esc(fmtDate(pts[0].d))} a ${money(last.p)} em ${esc(fmtDate(last.d))}">${grid}<line class="axis-line" x1="${L}" x2="${W-R}" y1="${H-B}" y2="${H-B}"/><polyline class="series" points="${line}"/>${dots}${xlabels}</svg><p class="muted">Média: ${money(avg)}/L · Último: ${money(last.p)}/L em ${esc(fmtDate(last.d))} · Mínimo: ${money(rawMin)}/L · Máximo: ${money(rawMax)}/L</p>`;
}
// ===== v1.9: histórico por peça e foco preso no formulário =====
function partHistory(vehicleId){
  const done=(data.maintenance||[]).filter(m=>m.vehicleId===vehicleId&&m.status!=='planned'&&Array.isArray(m.parts));
  return SERVICE_PARTS.map(p=>{
    const hits=done.filter(m=>m.parts.includes(p.key)).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    const next=(data.plannedServices||[]).filter(x=>x.autoPart===p.key&&x.vehicleId===vehicleId&&x.status!=='completed')[0]||null;
    return {p,last:hits[0]||null,next,count:hits.length};
  });
}
function renderPartHistory(){
  const el=$('#partHistoryPanel');
  if(!el)return;
  const v=activeVehicle();
  if(!v){el.innerHTML='';return}
  const unit=data.settings.distanceUnit;
  const rows=partHistory(v.id).map(({p,last,next,count})=>{
    const lastTxt=last?fmtDate(last.date)+(Number(last.odometer)>0?' · '+Number(last.odometer).toLocaleString('pt-BR')+' '+unit:''):'Sem registro';
    const nextTxt=next?[next.nextDate?fmtDate(next.nextDate):'',Number(next.nextOdometer)>0?Number(next.nextOdometer).toLocaleString('pt-BR')+' '+unit:''].filter(Boolean).join(' · ')||'Sem data ou km':'Sem revisão programada';
    return `<tr><td><strong>${esc(p.label)}</strong></td><td>${esc(lastTxt)}</td><td>${esc(nextTxt)}</td><td>${count}</td></tr>`;
  });
  el.innerHTML=tableOrEmpty(rows,['Peça','Última troca','Próxima revisão','Trocas'],'Nenhuma peça registrada','Marque as peças trocadas ao registrar uma manutenção.');
}
function trapModalFocus(e){
  if(e.key!=='Tab')return;
  const conf=document.getElementById('confirmBack');
  const back=(conf&&conf.classList.contains('open'))?conf:document.getElementById('modalBack');
  if(!back||!back.classList.contains('open'))return;
  const box=back.querySelector('.modal');
  if(!box)return;
  const f=[...box.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href]')].filter(x=>x.offsetParent!==null);
  if(!f.length){e.preventDefault();box.focus();return}
  const first=f[0],last=f[f.length-1];
  const inside=box.contains(document.activeElement);
  if(e.shiftKey&&(!inside||document.activeElement===first)){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&(!inside||document.activeElement===last)){e.preventDefault();first.focus()}
}
// ===== v1.7: intervalos por veículo, relatório de venda, alerta de km e cartões recolhíveis =====
const KM_JUMP_LIMIT=5000;
const COLLAPSIBLE=['Histórico por peça','Itens essenciais do carro','Custo do veículo ativo','Despesas recorrentes'];
const DEFAULT_COLLAPSED=[];
function ensurePanelCard(pageId,panelId,title){const page=document.getElementById(pageId);if(!page)return null;let el=document.getElementById(panelId);if(!el){const c=document.createElement('div');c.className='card';c.style.marginTop='18px';c.innerHTML='<div class="cardhead"><h3>'+title+'</h3></div><div id="'+panelId+'"></div>';page.appendChild(c);el=document.getElementById(panelId)}return el}
function renderVehicleIntervals(){
  const el=ensurePanelCard('page-settings','vehicleIntervalsPanel','Intervalos de revisão do veículo ativo');if(!el)return;
  const v=activeVehicle();
  if(!v){el.innerHTML='<p class="muted">Cadastre um veículo para configurar os intervalos.</p>';return}
  const iv=v.intervals||{};
  const oilOk=!!((v.intervals||{}).oil||{}).confirmed;
  el.innerHTML='<p class="muted">Veículo: '+esc(v.name)+'. Campo vazio = intervalo de referência. Confirme os valores no manual do seu carro.</p>'+(oilOk?'<p class="muted">Troca de óleo confirmada no manual deste veículo.</p>':'<div class="setting-row"><div><strong>Troca de óleo: 10.000 km / 12 meses</strong><small>Confere com o manual deste veículo?</small></div><button class="btn small" id="confirmOilBtn" type="button">Confirmar</button></div>')+SERVICE_PARTS.map(p=>{const o=iv[p.key]||{};const d=partInterval(p,null);return '<div class="setting-row"><div style="min-width:0"><strong>'+esc(p.label)+'</strong><small>Referência: '+(d.km?d.km.toLocaleString('pt-BR')+' km':'—')+(d.months?' / '+d.months+' meses':'')+'</small></div><div style="display:flex;gap:6px"><input type="number" min="0" step="1" data-int-part="'+p.key+'" data-int-field="km" placeholder="km" value="'+esc(o.km??'')+'" style="max-width:100px"><input type="number" min="0" step="1" data-int-part="'+p.key+'" data-int-field="months" placeholder="meses" value="'+esc(o.months??'')+'" style="max-width:90px"></div></div>'}).join('');
}
function saveVehicleInterval(inp){
  const v=activeVehicle();if(!v)return;
  const key=inp.dataset.intPart,f=inp.dataset.intField;
  v.intervals=v.intervals||{};const o=v.intervals[key]=v.intervals[key]||{};
  const n=inp.value.trim()?Math.max(0,Math.trunc(Number(inp.value))):'';
  if(n==='')delete o[f];else o[f]=n;
  if(!Object.keys(o).length)delete v.intervals[key];
  if(!persist('Intervalo de revisão alterado',v.name+': '+key)){refreshAll();return}
  notify('Intervalo salvo para '+v.name+'.');
}
function renderSaleReportCard(){const el=ensurePanelCard('page-reports','saleReportPanel','Dossiê para revenda');if(el&&!el.firstChild)el.innerHTML='<p class="muted">Dossiê imprimível do veículo ativo: foto, resumo, custos, manutenções com comprovantes, quilometragem e documentos. Use Imprimir para salvar em PDF.</p><button class="btn primary" id="saleReportBtn" type="button">Gerar dossiê do veículo ativo</button>'}
function openSaleReport(){
  const v=activeVehicle();if(!v){notify('Selecione um veículo.');return}
  const s=vehicleCostSummary(v),unit=data.settings.distanceUnit;
  const maint=data.maintenance.filter(m=>m.vehicleId===v.id&&m.status!=='planned').sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const fuel=data.fuel.filter(r=>r.vehicleId===v.id);const liters=fuel.reduce((t,r)=>t+(Number(r.liters)||0),0);
  const docs=data.documents.filter(d=>d.vehicleId===v.id);
  const odos=buildOdometerTimeline(data.odometers.filter(o=>o.vehicleId===v.id)),cons=fuelMetrics(v.id),kmAtual=lastOdometer(v.id);
  const pend=(data.multasReais||[]).filter(m=>m.vehicleId===v.id&&(m.situacao==='aberta'||m.situacao==='recurso'));
  const rodado=kmAtual>Number(v.initialOdometer||0)?kmAtual-Number(v.initialOdometer||0):0,gasto=total(maint)+total(fuel)+total(data.expenses.filter(r=>r.vehicleId===v.id));
  const fotos=maint.flatMap(m=>(Array.isArray(m.attachments)?m.attachments:[]).map(a=>({a,m}))).filter(x=>/^data:image\/(png|jpeg|webp);base64,/.test(x.a.dataUrl||''));
  const foto=safeImg(v.photoDataUrl),num=(n,c=1)=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:c});
  const resumo=(foto?'<img class="capa" alt="Foto do veículo" src="'+foto+'">':'')+'<h2>Resumo</h2><table><tr><th>Quilometragem atual</th><td>'+(kmAtual?num(kmAtual,0)+' '+unit:'Não informada')+'</td></tr><tr><th>Manutenções registradas</th><td>'+maint.length+' ('+money(total(maint))+')</td></tr><tr><th>Consumo médio medido</th><td>'+(cons.avg?num(cons.avg)+' '+unit+'/L':'Sem dados de tanque cheio')+'</td></tr><tr><th>Custo por '+unit+' (manutenção, combustível e despesas)</th><td>'+(rodado?money(gasto/rodado):'—')+'</td></tr><tr><th>Multas pendentes registradas no app</th><td>'+(pend.length?pend.length+' ('+money(pend.reduce((t,m)=>t+(Number(m.valor)||0),0))+')':'Nenhuma')+'</td></tr></table>';
  const anexos=(odos.length?'<h2>Histórico de quilometragem</h2><table><tr><th>Data</th><th>'+unit+'</th></tr>'+odos.slice(-40).map(o=>'<tr><td>'+esc(new Date(o.recordedAt).toLocaleDateString('pt-BR'))+'</td><td>'+num(o.km,0)+'</td></tr>').join('')+'</table>':'')+(fotos.length?'<h2>Comprovantes de manutenção</h2>'+fotos.slice(0,24).map(x=>'<figure><img alt="" src="'+x.a.dataUrl+'"><figcaption>'+esc(fmtDate(x.m.date))+' · '+esc(x.m.title||'')+'</figcaption></figure>').join(''):'')+'<p><small>Gerado em '+new Date().toLocaleDateString('pt-BR')+' a partir de registros mantidos pelo proprietário. Não substitui laudo de vistoria nem consulta de débitos no Detran.</small></p>';
  const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório '+esc(v.name)+'</title><style>body{font:14px Arial,sans-serif;margin:24px;color:#111}h1{font-size:22px}h2{font-size:16px;border-bottom:2px solid #0a5ad0;padding-bottom:4px;margin-top:22px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:5px 7px;text-align:left;font-size:13px}th{background:#e8f0fb}img.capa{max-width:100%;max-height:320px;margin-top:12px}figure{display:inline-block;width:46%;margin:6px;vertical-align:top;break-inside:avoid}figure img{max-width:100%;max-height:340px}figcaption{font-size:12px}@media print{button{display:none}}</style></head><body><button id="printBtn">Imprimir ou salvar em PDF</button><h1>Relatório do veículo: '+esc(v.name)+'</h1><p>'+[v.year,v.color,v.plate?'Placa '+v.plate:''].filter(Boolean).map(esc).join(' · ')+'</p><p>Quilometragem atual: <strong>'+currentOdometer(v.id).toLocaleString('pt-BR')+' '+unit+'</strong> · Gerado em '+fmtDate(today())+'</p>'+resumo+'<h2>Resumo de custos</h2><table><tr><th>Custo total registrado</th><td>'+money(s.total)+'</td></tr><tr><th>Custo por '+unit+'</th><td>'+(s.costPerKm!==null?money(s.costPerKm):'Indisponível')+'</td></tr><tr><th>Combustível</th><td>'+fuel.length+' abastecimento(s), '+liters.toLocaleString('pt-BR',{maximumFractionDigits:1})+' L</td></tr></table><h2>Manutenções realizadas</h2>'+(maint.length?'<table><tr><th>Data</th><th>Serviço</th><th>'+unit+'</th><th>Valor</th></tr>'+maint.map(m=>'<tr><td>'+esc(fmtDate(m.date))+'</td><td>'+esc(m.title||'')+'</td><td>'+(Number(m.odometer)>0?Number(m.odometer).toLocaleString('pt-BR'):'—')+'</td><td>'+money(m.cost||0)+'</td></tr>').join('')+'</table>':'<p>Nenhuma manutenção registrada.</p>')+'<h2>Documentos</h2>'+(docs.length?'<table><tr><th>Documento</th><th>Vencimento</th></tr>'+docs.map(d=>'<tr><td>'+esc(d.title||'')+'</td><td>'+(d.expiresOn?esc(fmtDate(d.expiresOn)):'—')+'</td></tr>').join('')+'</table>':'<p>Nenhum documento cadastrado.</p>')+anexos+'</body></html>';
  const u=URL.createObjectURL(new Blob([html],{type:'text/html'}));const rw=window.open(u,'_blank');if(rw){let tries=0;const t=setInterval(()=>{try{const b=rw.document&&rw.document.getElementById('printBtn');if(b){b.addEventListener('click',()=>rw.print());clearInterval(t)}else if(++tries>40)clearInterval(t)}catch(e){clearInterval(t)}},100)}setTimeout(()=>URL.revokeObjectURL(u),120000);
}
let kmGuardBypass=false;
function kmJumpGuard(e){const f=e.target;if(!(f&&f.tagName==='FORM')||kmGuardBypass)return;const inp=f.querySelector('input[name=odometer],#dashboardOdometerKm');if(!inp||!inp.value)return;const sel=f.querySelector('select[name=vehicleId]');const vid=sel?sel.value:activeVehicle()?.id;const cur=currentOdometer(vid),val=Number(inp.value);if(cur>0&&val-cur>KM_JUMP_LIMIT){e.preventDefault();e.stopImmediatePropagation();askConfirm('A quilometragem informada ('+val.toLocaleString('pt-BR')+') é '+(val-cur).toLocaleString('pt-BR')+' km maior que a última registrada ('+cur.toLocaleString('pt-BR')+'). Confirmar?').then(ok=>{if(ok){kmGuardBypass=true;try{f.requestSubmit()}finally{kmGuardBypass=false}}})}}
function collapsedState(){try{return JSON.parse(localStorage.getItem('cgCollapsed')||'{}')}catch(e){return {}}}
function applyCollapsedCards(){
  const st=collapsedState();
  document.querySelectorAll('.section .card').forEach(c=>{
    const h=c.querySelector(':scope>.cardhead h3');if(!h)return;
    const t=h.textContent.trim();if(!COLLAPSIBLE.includes(t))return;
    const body=c.children[1];if(!body)return;
    const col=t in st?st[t]:DEFAULT_COLLAPSED.includes(t);
    body.style.display=col?'none':'';h.dataset.collapsible='1';h.dataset.state=col?'closed':'open';h.setAttribute('role','button');h.tabIndex=0;h.setAttribute('aria-expanded',String(!col));
  });
}
function toggleCollapsedCard(t){const st=collapsedState();const cur=t in st?st[t]:DEFAULT_COLLAPSED.includes(t);st[t]=!cur;try{localStorage.setItem('cgCollapsed',JSON.stringify(st))}catch(e){}applyCollapsedCards()}
function installV18Events(){
  document.addEventListener('submit',kmJumpGuard,true);
  document.addEventListener('click',e=>{if(e.target.closest('#saleReportBtn')){openSaleReport();return}const h=e.target.closest('h3[data-collapsible]');if(h)toggleCollapsedCard(h.textContent.trim())});
  document.addEventListener('change',e=>{const i=e.target.closest&&e.target.closest('[data-int-part]');if(i)saveVehicleInterval(i)});
  document.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const h=e.target.closest&&e.target.closest('h3[data-collapsible]');if(h){e.preventDefault();toggleCollapsedCard(h.textContent.trim())}});
}
// ===== v1.8: guia "Primeiros passos" (progresso automático) =====
function guideSteps(){
  const v=activeVehicle();
  const vehicles=(data.vehicles||[]).filter(x=>!x.archived);
  const readings=v?odometerSeries(v.id).filter(x=>x.km>0):[];
  return [
    {key:'vehicle',label:'Cadastrar o veículo',done:vehicles.length>0,page:'vehicles'},
    {key:'odometer',label:'Registrar a quilometragem atual',done:readings.length>0,page:'dashboard'},
    {key:'oil',label:'Lançar a última troca de óleo, marcando as peças trocadas',done:!!v&&(data.maintenance||[]).some(m=>m.vehicleId===v.id&&m.status!=='planned'&&Array.isArray(m.parts)&&m.parts.includes('oil')),page:'maintenance'},
    {key:'documents',label:'Cadastrar os documentos (CRLV, seguro, licenciamento)',done:!!v&&(data.documents||[]).some(d=>d.vehicleId===v.id),page:'documents'},
    {key:'intervals',label:'Conferir os intervalos de revisão no manual do carro',done:!!v&&!!v.intervals&&Object.keys(v.intervals).length>0,page:'settings'}
  ];
}
function renderGuideCard(){
  const el=$('#guideCard');
  if(!el)return;
  const steps=guideSteps();
  const done=steps.filter(s=>s.done).length;
  if(data.settings.guideDismissed||done===steps.length){el.style.display='none';el.innerHTML='';return}
  const pct=Math.round(done/steps.length*100);
  el.style.display='';
  el.innerHTML='<div class="cardhead"><h3>Primeiros passos</h3><button class="btn small" id="guideSkip" type="button">Pular guia</button></div>'
    +'<p class="muted">'+done+' de '+steps.length+' concluídos</p>'
    +'<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><span style="width:'+pct+'%"></span></div>'
    +steps.filter(s=>!s.done).map(s=>'<div class="setting-row"><div style="min-width:0"><strong>'+esc(s.label)+'</strong></div>'+(s.done?'<span class="pill green">Feito</span>':'<button class="btn small" data-guide-go="'+s.page+'" type="button">Ir</button>')+'</div>').join('')
    +'<div style="margin-top:12px"><button class="btn small" id="guideImport" type="button">Importar backup de outro aparelho</button></div>';
}
function goToPage(name){const b=[...document.querySelectorAll('button[data-page]')].find(x=>x.dataset.page===name);if(b)b.click()}
function installGuideEvents(){
  document.addEventListener('click',e=>{
    if(e.target.closest('#guideSkip')){data.settings.guideDismissed=true;if(!persist('Primeiros passos ocultados',''))refreshAll();else refreshAll();return}
    if(e.target.closest('#guideReopen')){data.settings.guideDismissed=false;if(!persist('Primeiros passos reabertos',''))refreshAll();else refreshAll();return}
    if(e.target.closest('#guideImport')){goToPage('backup');return}
    const go=e.target.closest('[data-guide-go]');
    if(go){goToPage(go.dataset.guideGo);return}
  });
}
// ===== v2.0: próxima troca de óleo calculada a partir do cadastro do veículo =====
function scheduleOilChange(v){
  if(!v)return;
  data.plannedServices=(data.plannedServices||[]).filter(x=>!(x.autoPart==='oil'&&x.vehicleId===v.id&&x.autoSource==='vehicle'));
  const REF_OIL={km:10000,months:12};
  const informado=(v.intervals||{}).oil||{};
  const estimado=!(Number(informado.km)>0||Number(informado.months)>0);
  const iv=estimado?REF_OIL:{km:Number(informado.km)||null,months:Number(informado.months)||null};
  const km=Number(v.lastOilKm)>0?Number(v.lastOilKm):0;
  const date=v.lastOilDate||'';
  const nextOdometer=iv.km&&km?km+Number(iv.km):'';
  const nextDate=iv.months&&date?addMonthsIso(date,Number(iv.months)):'';
  if(!nextOdometer&&!nextDate)return;
  const now=new Date().toISOString();
  const titulo=estimado?'Troca de óleo (referência 10.000 km / 12 meses: confirme no manual)':(informado.confirmed?'Troca de óleo (confirmada no manual)':'Troca de óleo (cadastro do veículo)');
  data.plannedServices.push({id:uid(),vehicleId:v.id,title:titulo,status:'pending',priority:'normal',nextDate,nextOdometer,autoPart:'oil',autoSource:'vehicle',estimated:estimado,shop:'',createdAt:now,updatedAt:now});
}
function b64FromBytes(u8){let t='';const CH=0x8000;for(let i=0;i<u8.length;i+=CH)t+=String.fromCharCode.apply(null,u8.subarray(i,i+CH));return btoa(t)}
function bytesFromB64(b){const bin=atob(b);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u}
async function deriveBackupKey(password,salt,iterations){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encryptBackup(backup,password){const iterations=250000;const salt=crypto.getRandomValues(new Uint8Array(16));const iv=crypto.getRandomValues(new Uint8Array(12));const key=await deriveBackupKey(password,salt,iterations);const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(backup)));return {format:'CivicGarageBackupEncrypted',schemaVersion:1,exportedAt:backup.exportedAt,kdf:'PBKDF2-SHA256',iterations,salt:b64FromBytes(salt),iv:b64FromBytes(iv),cipher:'AES-256-GCM',data:b64FromBytes(new Uint8Array(ct))}}
async function decryptBackup(env,password){if(!env||!env.iterations||!env.salt||!env.iv||!env.data)throw Error('Arquivo cifrado incompleto.');const key=await deriveBackupKey(password,bytesFromB64(env.salt),Number(env.iterations));let pt;try{pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytesFromB64(env.iv)},key,bytesFromB64(env.data))}catch(e){throw Error('Senha incorreta ou arquivo alterado.')}return JSON.parse(new TextDecoder().decode(pt))}
// ===== 3.9.0: consumo estimado por viagem =====
const CONS_KINDS=['Gasolina','Etanol','Diesel','GNV'];
const dec1=(v,n=1)=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n});
function sanitizeConsumption(o){
  const out={},num=(v,a,b)=>{const x=Number(v);return x>=a&&x<=b?x:0};
  Object.entries(o&&typeof o==='object'?o:{}).slice(0,50).forEach(([vid,c])=>{
    if(!c||typeof c!=='object')return;const r={idle:num(c.idle,0.2,5)};
    CONS_KINDS.forEach(k=>{const v=c[k];if(v)r[k]={city:num(v.city,2,40),road:num(v.road,2,40)}});out[String(vid).slice(0,60)]=r;
  });
  return out;
}
const consCfg=vid=>(data.settings.consumption||{})[vid]||{};
const fillPrice=r=>Number(r.liters)>0&&Number(r.cost)>0?Number(r.cost)/Number(r.liters):Number(r.price)>0?Number(r.price):null;
// km/L medido de tanque cheio a tanque cheio, atribuído ao combustível que foi QUEIMADO no intervalo
function burnedByKind(vid){
  const fills=data.fuel.filter(r=>r.vehicleId===vid&&Number(r.odometer)>0&&Number(r.liters)>0).sort((a,b)=>Number(a.odometer)-Number(b.odometer));
  const full=fills.filter(r=>r.fullTank),out={};
  for(let i=1;i<full.length;i++){
    const a=Number(full[i-1].odometer),b=Number(full[i].odometer),L=fills.filter(r=>Number(r.odometer)>a&&Number(r.odometer)<=b).reduce((t,r)=>t+Number(r.liters),0);
    const kinds=new Set(fills.filter(r=>Number(r.odometer)>=a&&Number(r.odometer)<b).map(r=>r.fuelKind||'Gasolina'));
    if(b>a&&L>0&&kinds.size===1){const k=[...kinds][0],x=out[k]||(out[k]={km:0,L:0});x.km+=b-a;x.L+=L}
  }
  return out;
}
function fuelInTank(vid,km,date){ // último abastecimento antes da viagem
  const fills=data.fuel.filter(r=>r.vehicleId===vid&&(Number(r.odometer)>0?Number(r.odometer)<=km:String(r.date||'')<=date)).sort((a,b)=>(Number(a.odometer)||0)-(Number(b.odometer)||0)||String(a.date).localeCompare(String(b.date)));
  const last=fills[fills.length-1];
  if(last)return {kind:last.fuelKind||'Gasolina',price:fillPrice(last)};
  const c=consCfg(vid);return {kind:CONS_KINDS.find(k=>c[k]&&(c[k].city||c[k].road))||'Gasolina',price:null};
}
function tripProfile(tr){ // quanto da distância foi em estrada e quanto tempo o carro ficou parado
  let all=0,road=0,stop=0;
  for(let i=1;i<tr.length;i++){
    const dt=tr[i][2]-tr[i-1][2],d=haversine({lat:tr[i-1][0],lon:tr[i-1][1]},{lat:tr[i][0],lon:tr[i][1]});if(!(dt>0))continue;
    const v=d/dt*3.6,lim=tr[i][3]||0;
    if(v<3){stop+=dt;continue}
    all+=d;if(lim>=80||(!lim&&v>=70))road+=d;
  }
  return {road:all>0?Math.round(road/all*100)/100:0,stopS:Math.round(stop)};
}
function tripFuel({vehicleId,km,durationS,startKm,date,prof}){
  if(!(km>0))return null;
  const {kind,price}=fuelInTank(vehicleId,startKm,date),cfg=consCfg(vehicleId),ref=cfg[kind]||{},b=burnedByKind(vehicleId)[kind],real=b&&b.km>=100?b.km/b.L:0;
  const city=ref.city||0,road=ref.road||0,rf=prof?prof.road:0.45;let L,method;
  if(city&&road){
    L=km*((1-rf)/city+rf/road);method='consumo de referência (cidade e estrada)';
    if(real){const comb=1/(0.55/city+0.45/road),f=Math.max(0.6,Math.min(1.6,comb/real));L*=f;method='referência cidade/estrada, ajustada pelos seus tanques cheios'}
  }else if(real){L=km/real;method='média medida nos seus tanques cheios'}
  else if(city||road){L=km/(city||road);method='consumo de referência'}
  else return {missing:true,kind};
  // parada longa (acima de 25% do tempo) gasta além do que a média já considera
  let idleL=0;if(prof&&durationS>0){const extra=Math.max(0,prof.stopS-0.25*durationS);idleL=extra/3600*(cfg.idle||(kind==='Etanol'?1.1:0.8));L+=idleL}
  return {L,kmL:km/L,cost:price?L*price:null,price,kind,method,idleL,km,roadFrac:prof?rf:null,stopS:prof?prof.stopS:null};
}
function runKm(r){ // o GPS dá décimos de km; o odômetro só inteiro. Usa o GPS quando os dois concordam
  const od=Number(r.endKm)-Number(r.startKm),g=Number(r.gpsKm)||0;
  return g>0&&(!(od>0)||Math.abs(od-g)<=Math.max(1,od*.15))?g:od>0?od:g;
}
const runProfile=r=>r.prof||(runTrack(r).length>1?tripProfile(runTrack(r)):null);
const runFuel=r=>tripFuel({vehicleId:r.vehicleId,km:runKm(r),durationS:r.durationMs/1000,startKm:Number(r.startKm)||Infinity,date:String(r.startAt).slice(0,10),prof:runProfile(r)});
const fuelLine=f=>`≈ ${dec1(f.L,f.L<10?2:1)} L · ${dec1(f.kmL)} km/L${f.cost?' · '+money(f.cost):''} (${f.kind.toLowerCase()})`;
const consButton=(vid,label)=>`<button type="button" class="btn small" data-cons="${esc(vid)}">${label}</button>`;
function fuelBox(run){
  const f=runFuel(run);if(!f)return '';
  if(f.missing)return `<div class="fuel-est"><strong>Consumo estimado</strong><p>Para calcular, informe o consumo do carro (cidade e estrada) ou registre dois tanques cheios de ${esc(f.kind.toLowerCase())}.</p>${consButton(run.vehicleId,'Informar consumo')}</div>`;
  const det=[f.roadFrac!==null?`${Math.round(f.roadFrac*100)}% da distância em estrada`:'',f.stopS>30?`${fmtDur(f.stopS*1000)} parado`:'',f.price?`${money(f.price)}/L no último abastecimento`:'sem preço: registre um abastecimento'].filter(Boolean).join(' · ');
  return `<div class="fuel-est"><strong>Consumo estimado</strong><div class="fuel-val">${esc(fuelLine(f))}</div><small>Base: ${f.method}. ${esc(det)}. É uma estimativa: o app não lê o carro.</small></div>`;
}
function fuelSummary(vid,list){ // list: [{date,f}]
  const month=today().slice(0,7),sum=l=>l.reduce((t,x)=>({km:t.km+x.f.km,L:t.L+x.f.L,cost:t.cost+(x.f.cost||0),n:t.n+1}),{km:0,L:0,cost:0,n:0});
  const ok=list.filter(x=>x.f&&!x.f.missing),m=sum(ok.filter(x=>x.date.slice(0,7)===month)),a=sum(ok);
  const line=(t,x)=>`<div class="setting-row"><div><strong>${t}</strong><small>${x.n} viagem(ns) · ${dec1(x.km)} km</small></div><div class="fuel-val">≈ ${dec1(x.L)} L${x.cost?' · '+money(x.cost):''}</div></div>`;
  return `<div class="fuel-est">${ok.length?line('Este mês',m)+line('Todas as viagens',a):'<p class="muted">Sem consumo estimado ainda: informe o consumo do carro ou registre dois tanques cheios.</p>'}${consButton(vid,'Consumo de referência do carro')}</div>`;
}
function openConsumptionForm(vid){
  const v=vehicleById(vid);if(!v)return;const c=consCfg(vid),real=burnedByKind(vid);
  const val=x=>x?String(x).replace('.',','):'';
  const back=$('.ta-result')&&$('#modalBack').classList.contains('open')?ta.lastResult:null,leave=()=>back?showTaResult(...back):closeModal(); // veio do resultado do trajeto: volta para ele
  const block=k=>`<div class="field full form-section"><strong>${k}</strong>${real[k]&&real[k].km>=100?`<small class="cons-real">Medido nos seus tanques: ${dec1(real[k].km/real[k].L)} km/L</small>`:''}</div><div class="field"><label for="cs-${k}-city">Cidade (km/L)</label><input id="cs-${k}-city" inputmode="decimal" value="${val(c[k]&&c[k].city)}"></div><div class="field"><label for="cs-${k}-road">Estrada (km/L)</label><input id="cs-${k}-road" inputmode="decimal" value="${val(c[k]&&c[k].road)}"></div>`;
  openModal(`Consumo de referência — ${v.name}`,`<form id="consForm"><p class="muted">Use o computador de bordo ou a etiqueta do Inmetro do seu modelo e ano. Deixe em branco o que não usar. Com dois tanques cheios registrados, o app ajusta estes números pelo seu consumo real.</p><div class="formgrid">${block('Gasolina')}${block('Etanol')}<div class="field full"><label for="cs-idle">Gasto parado, motor ligado (L/h, opcional)</label><input id="cs-idle" inputmode="decimal" value="${val(c.idle)}" placeholder="0,8 gasolina · 1,1 etanol (suposição)"></div></div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Salvar</button></div></form>`);
  $('#cancelForm').onclick=leave;
  $('#consForm').onsubmit=e=>{e.preventDefault();
    const g=id=>Number(($('#'+id).value||'0').trim().replace(',','.'));
    const bad=['Gasolina','Etanol'].flatMap(k=>['city','road'].map(t=>g(`cs-${k}-${t}`))).some(x=>x!==0&&!(x>=2&&x<=40));
    if(bad){notify('Valor inválido: informe km/L entre 2 e 40.');return}
    const n={...c,idle:g('cs-idle')};['Gasolina','Etanol'].forEach(k=>n[k]={city:g(`cs-${k}-city`),road:g(`cs-${k}-road`)});
    data.settings.consumption=sanitizeConsumption({...(data.settings.consumption||{}),[vid]:n});
    if(!persist('Consumo de referência atualizado',v.name)){refreshAll();return}
    refreshAll();renderTimedRuns();renderTrips();leave();notify('Consumo salvo.');
  };
}
// ===== v2.5: viagens (consumo e custo por trecho) =====
function tripList(){
  const rs=(data.readings||[]).filter(r=>r.tripId);
  const ids=[...new Set(rs.map(r=>r.tripId))];
  return ids.map(id=>{
    const sa=rs.find(r=>r.tripId===id&&r.type==='saida'), ch=rs.find(r=>r.tripId===id&&r.type==='chegada');
    if(!sa||!ch)return null;
    return {id,vehicleId:sa.vehicleId,startDate:sa.date,endDate:ch.date,notes:sa.notes||'',corrida:sa.corrida||null,extra:Number(sa.extra)||0,startKm:Number(sa.km),endKm:Number(ch.km)};
  }).filter(Boolean);
}
function tripKms(t){
  const rs=(data.readings||[]).filter(r=>r.tripId===t.id);
  const sa=rs.find(r=>r.type==='saida'), ch=rs.find(r=>r.type==='chegada');
  if(sa&&ch)return {startKm:Number(sa.km),endKm:Number(ch.km)};
  return {startKm:Number(t.startKm),endKm:Number(t.endKm)};
}
function tripStats(t){
  const k=tripKms(t);
  const fuel=(data.fuel||[]).filter(r=>r.vehicleId===t.vehicleId&&Number(r.odometer)>k.startKm&&Number(r.odometer)<=k.endKm);
  const liters=fuel.reduce((x,r)=>x+(Number(r.liters)||0),0);
  const fuelCost=fuel.reduce((x,r)=>x+(Number(r.cost)||0),0);
  const dist=k.endKm-k.startKm;
  return {dist,liters,fuelCost,kmPerL:liters>0?dist/liters:null,costPerKm:dist>0&&fuelCost>0?fuelCost/dist:null,fills:fuel.length};
}
function openTripForm(){
  const vs=activeVehicles();
  if(!vs.length){notify('Cadastre um veículo antes de registrar uma viagem.');return}
  const v=activeVehicle();
  const kmIni=v?(currentOdometer(v.id)||''):'';
  openModal('Nova viagem',`<form id="tripForm"><div class="formgrid">
    <div class="field full form-section"><strong>Trecho</strong></div>
    <div class="field full"><label for="tr-vehicle">Veículo *</label><select id="tr-vehicle">${vs.map(x=>`<option value="${esc(x.id)}" ${v&&v.id===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="tr-start-date">Data de saída *</label><input id="tr-start-date" type="date" required value="${today()}"></div>
    <div class="field"><label for="tr-end-date">Data de chegada *</label><input id="tr-end-date" type="date" required value="${today()}"></div>
    <div class="field"><label for="tr-start-km">Km de saída *</label><input id="tr-start-km" type="number" min="0" step="1" required value="${kmIni}"></div>
    <div class="field"><label for="tr-end-km">Km de chegada *</label><input id="tr-end-km" type="number" min="0" step="1" required></div>
    <div class="field"><label for="tr-tolls">Pedágios (R$, opcional)</label><input id="tr-tolls" type="text" inputmode="decimal" data-decimal="1" placeholder="0,00"></div><div class="field"><label for="tr-parking">Estacionamento (R$, opcional)</label><input id="tr-parking" type="text" inputmode="decimal" data-decimal="1" placeholder="0,00"></div><div class="field full"><label for="tr-notes">Observação</label><input id="tr-notes" maxlength="160" placeholder="Ex.: viagem a Campinas"></div>
  </div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Salvar viagem</button></div></form>`);
  $('#cancelForm').onclick=closeModal;
  $('#tripForm').onsubmit=e=>{e.preventDefault();saveTrip()};
}
function saveTrip(){
  const g=id=>document.getElementById(id).value;
  const t={vehicleId:g('tr-vehicle'),startDate:g('tr-start-date'),endDate:g('tr-end-date'),startKm:Number(g('tr-start-km')),endKm:Number(g('tr-end-km')),notes:g('tr-notes').trim(),extra:(Number(String(g('tr-tolls')||'0').replace(',','.'))||0)+(Number(String(g('tr-parking')||'0').replace(',','.'))||0)};
  if(!t.startDate||!t.endDate){notify('Informe as datas da viagem.');return}
  if(t.endDate<t.startDate){notify('A data de chegada é anterior à de saída.');return}
  if(!(t.startKm>=0)||!(t.endKm>t.startKm)){notify('A quilometragem de chegada precisa ser maior que a de saída.');return}
  data.trips=data.trips||[];
  const tid=uid();data.readings=data.readings||[];data.readings.push({id:tid+'-saida',vehicleId:t.vehicleId,km:t.startKm,date:t.startDate,type:'saida',tripId:tid,notes:t.notes||'',extra:t.extra||0},{id:tid+'-chegada',vehicleId:t.vehicleId,km:t.endKm,date:t.endDate,type:'chegada',tripId:tid});
  closeModal();
  if(!persist('Viagem registrada',t.startDate)){refreshAll();return}
  refreshAll();
  notify('Viagem registrada.');
}
async function deleteTrip(id){
  const t=tripList().find(x=>x.id===id);
  if(!t)return;
  if(!await askConfirm('Excluir a viagem de '+fmtDate(t.startDate)+'? Os abastecimentos registrados continuam salvos.'))return;
    data.readings=(data.readings||[]).filter(r=>r.tripId!==id);
  if(!persist('Viagem excluída',t.startDate)){refreshAll();return}
  refreshAll();
}
function renderTrips(){
  const el=$('#tripsPanel');
  if(!el)return;
  const v=activeVehicle();
  if(!v){el.innerHTML='<p class="muted">Selecione um veículo ativo.</p>';return}
  const trips=tripList().filter(t=>t.vehicleId===v.id).sort((a,b)=>b.startDate.localeCompare(a.startDate));
  if(!trips.length){el.innerHTML='<p class="muted">Nenhuma viagem registrada. Registre a saída e a chegada para calcular o consumo e o custo do trecho.</p>';return}
  const unit=data.settings.distanceUnit;
  const est=trips.map(t=>{const run=timedRuns().find(r=>r.tripId===t.id),k=tripKms(t);return {t,run,date:t.startDate,f:run?runFuel(run):t.corrida?tripFuel({vehicleId:t.vehicleId,km:Number(t.corrida.km),durationS:t.corrida.durationMs/1000,startKm:k.startKm,date:t.startDate,prof:t.corrida.prof}):tripFuel({vehicleId:t.vehicleId,km:k.endKm-k.startKm,startKm:k.startKm,date:t.startDate,prof:null})}});
  el.innerHTML=fuelSummary(v.id,est)+est.map(({t,f})=>{
    const s=tripStats(t);
    const comb=(f&&!f.missing?esc(fuelLine(f)):'consumo não calculado')+(s.liters>0?' · abasteceu '+dec1(s.liters)+' L no trecho':'');
    const custo=f&&f.cost?' · combustível ≈ '+money(f.cost/f.km)+'/'+unit:'';
    const ext=Number(t.extra)>0?' · extras '+money(t.extra):'';const run=timedRuns().find(r=>r.tripId===t.id)||t.corrida;const obs=(run?' · '+esc(run.from)+' → '+esc(run.to)+' em '+fmtDur(run.durationMs)+(Number(run.avgKmh)?' · média '+Number(run.avgKmh)+' km/h':'')+(Number(run.maxKmh)?' · máx. '+Number(run.maxKmh)+' km/h':'')+' · odômetro '+esc(run.odoCheck||''):(t.notes?' · '+esc(t.notes):''))+ext;
    return `<div class="setting-row"><div style="min-width:0"><strong>${esc(fmtDate(t.startDate))}${t.endDate!==t.startDate?' → '+esc(fmtDate(t.endDate)):''}</strong><small>${s.dist.toLocaleString('pt-BR')} ${unit} · ${esc(comb)}${custo}${obs}</small></div><button class="btn small danger" data-trip-del="${esc(t.id)}" type="button">Excluir</button></div>`;
  }).join('');
}
function installTripEvents(){
  document.addEventListener('click',e=>{
    if(e.target.closest('#tripNew')){openTripForm();return}
    const d=e.target.closest('[data-trip-del]');
    if(d){deleteTrip(d.dataset.tripDel);return}
  });
}
// ===== v2.6: lembrete de backup, mesclagem na importação e foco na confirmação =====
function markBackupDone(){data.settings.lastBackupAt=new Date().toISOString();saveQuiet();renderBackupReminder()}
function renderBackupReminder(){
  const el=$('#backupReminder');
  if(!el)return;
  const total=(data.maintenance||[]).length+(data.fuel||[]).length+(data.expenses||[]).length+(data.vehicles||[]).length;
  const last=data.settings.lastBackupAt?Date.parse(data.settings.lastBackupAt):0;
  const dias=last?Math.floor((Date.now()-last)/864e5):null;
  if(total===0||(dias!==null&&dias<7)){el.style.display='none';el.textContent='';return}
  el.style.display='block';
  el.innerHTML='<span></span> <button class="btn small" type="button" data-page="backup">Fazer backup</button>';
  el.firstChild.textContent=dias===null?'Você ainda não fez nenhum backup deste aparelho. Recomendado: um por semana.':'Faz '+dias+' dias desde o último backup (recomendado: semanal).';
}
async function mergeRestoreNow(){
  if(!restoreCandidate){notify('Selecione um arquivo de backup primeiro.');return}
  const problems=validateRestoreData(restoreCandidate);
  if(problems.length){notify('Backup inválido: '+problems[0]);return}
  if(!await askConfirm('Mesclar: adiciona ao aparelho os registros do backup que ainda não existem aqui. Nada será apagado nem substituído. Continuar?'))return;
  const cand=migrateTripsToReadings(restoreCandidate);
  const keys=['vehicles','maintenance','fuel','expenses','documents','plannedServices','odometers','recurring','checklist','readings','timedRuns','audit'];
  for(const k of keys){
    const cur=Array.isArray(data[k])?data[k]:[];
    const ids=new Set(cur.map(x=>x.id));
    const add=(Array.isArray(cand[k])?cand[k]:[]).filter(x=>x&&!ids.has(x.id));
    data[k]=[...cur,...add];
  }
  restoreCandidate=null;
  $('#restorePreview').textContent='Mesclagem concluída. Nenhum registro existente foi alterado.';
  $('#confirmRestore').classList.add('hidden');
  if(!persist('Backup mesclado','')){refreshAll();return}
  refreshAll();
  notify('Dados mesclados com o backup.');
}
function installMergeEvents(){
  document.addEventListener('click',e=>{if(e.target.closest('#mergeRestore')){mergeRestoreNow()}});
}
// ===== v2.8: leituras de quilometragem unificadas (viagens migradas) =====
function migrateTripsToReadings(d){
  if(!d||!Array.isArray(d.trips))return d;
  d.readings=Array.isArray(d.readings)?d.readings:[];
  for(const t of d.trips){
    if(!t||t.migrated)continue;
    const have=new Set(d.readings.map(r=>r.id));
    const sid=t.id+'-saida', eid=t.id+'-chegada';
    if(!have.has(sid)&&Number.isFinite(Number(t.startKm)))d.readings.push({id:sid,vehicleId:t.vehicleId,km:Number(t.startKm),date:t.startDate,type:'saida',tripId:t.id,notes:t.notes||''});
    if(!have.has(eid)&&Number.isFinite(Number(t.endKm)))d.readings.push({id:eid,vehicleId:t.vehicleId,km:Number(t.endKm),date:t.endDate,type:'chegada',tripId:t.id});
  }
  delete d.trips;
  return d;
}
// ===== v3.1: busca nas listas, peças extras da revisão e custos da viagem =====
function applyListFilters(){} // 3.3.0: a busca de abastecimentos agora filtra os dados em renderFuel (funciona com paginação)
function installSearchEvents(){
  document.addEventListener('input',e=>{if(e.target&&e.target.id==='fuelSearch'){rowLimit=150;renderFuel()}});
}
// ===== Armazenamento de arquivos (IndexedDB) =====
// localStorage guarda só o JSON leve (sem binários). Fotos, anexos e documentos ficam no IndexedDB, referenciados por blobId.
const BLOB_DB='GaragemSafeArquivos', BLOB_STORE='blobs';
let blobMode='idb', blobsReady=false, blobDb=null, storedMap=new Map(), commitChain=Promise.resolve();
const LIGHT_REPLACER=(k,v)=>(k==='dataUrl'||k==='photoDataUrl'||k==='bgLightDataUrl'||k==='bgDarkDataUrl')?undefined:v;
function forEachBlobHolder(obj,fn){
  if(obj.settings){fn(obj.settings,'bgLightDataUrl','bgLightBlobId');fn(obj.settings,'bgDarkDataUrl','bgDarkBlobId')}
  (obj.vehicles||[]).forEach(v=>fn(v,'photoDataUrl','photoBlobId'));
  (obj.documents||[]).forEach(d=>fn(d,'dataUrl','blobId'));
  ['maintenance','fuel','expenses'].forEach(k=>(obj[k]||[]).forEach(r=>(Array.isArray(r.attachments)?r.attachments:[]).forEach(a=>fn(a,'dataUrl','blobId'))));
}
function blobBytes(){let n=0;storedMap.forEach(v=>{n+=v.length});return n}
// 3.3.0: no disco os arquivos ficam como Blob binário (cerca de 25% menores que o texto base64). Na memória continuam data URLs.
function dataUrlToBlob(u){try{const c=u.indexOf(','),m=/^data:([^;,]+);base64$/.exec(u.slice(0,c));if(!m)return u;const bin=atob(u.slice(c+1)),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:m[1]})}catch(e){return u}}
const toStorable=v=>typeof v==='string'&&v.startsWith('data:')?dataUrlToBlob(v):v;
function blobToDataUrl(b){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b)})}
function openBlobDb(){return new Promise((res,rej)=>{
  if(!('indexedDB' in window))return rej(new Error('IndexedDB indisponível'));
  const r=indexedDB.open(BLOB_DB,1);
  r.onupgradeneeded=()=>r.result.createObjectStore(BLOB_STORE);
  r.onsuccess=()=>res(r.result);
  r.onerror=()=>rej(r.error||new Error('falha ao abrir o armazenamento de arquivos'));
  r.onblocked=()=>rej(new Error('abertura bloqueada'));
})}
function idbRequest(db,fn){return new Promise((res,rej)=>{
  const tx=db.transaction(BLOB_STORE,'readonly');const req=fn(tx.objectStore(BLOB_STORE));
  req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error);
})}
// Associa a cada binário um blobId. Conteúdo novo ou alterado recebe ID novo, o que evita sobrescrever um arquivo antigo.
function collectBlobs(obj){
  const blobs=new Map();
  forEachBlobHolder(obj,(h,vf,idf)=>{
    const val=h[vf];
    if(typeof val!=='string'||!val)return;
    if(!h[idf]||storedMap.get(h[idf])!==val)h[idf]=uid();
    blobs.set(h[idf],val);
  });
  return blobs;
}
async function commitBlobs(blobs){
  const puts=[...blobs].filter(([id])=>!storedMap.has(id));
  const dels=[...storedMap.keys()].filter(id=>!blobs.has(id));
  if(!puts.length&&!dels.length)return;
  await new Promise((res,rej)=>{
    const tx=blobDb.transaction(BLOB_STORE,'readwrite');const st=tx.objectStore(BLOB_STORE);
    puts.forEach(([id,v])=>st.put(toStorable(v),id));dels.forEach(id=>st.delete(id));
    tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error||new Error('transação abortada'));
  });
  puts.forEach(([id,v])=>storedMap.set(id,v));
  dels.forEach(id=>storedMap.delete(id));
}
// Grava o JSON leve de forma síncrona (erros de quota caem no catch de quem chamou) e envia os binários para a fila do IndexedDB.
function bumpRev(){try{myRev=readRev()+1;localStorage.setItem(REV_KEY,String(myRev));if(syncChannel)syncChannel.postMessage({rev:myRev})}catch(e){}}
function saveToStores(obj){migrateTripsToReadings(obj);
  if(blobMode==='inline'){localStorage.setItem(KEY,JSON.stringify(obj));bumpRev();return}
  if(!blobsReady)throw new Error('armazenamento de arquivos ainda carregando');
  const blobs=collectBlobs(obj);
  localStorage.setItem(KEY,JSON.stringify(obj,LIGHT_REPLACER));
  bumpRev();
  commitChain=commitChain.then(()=>commitBlobs(blobs)).catch(err=>{
    notify('Falha ao gravar um arquivo (foto, anexo ou documento) no armazenamento do navegador. Refaça o envio e faça um backup. Detalhe: '+(err&&err.message||err));
  });
}
// Reidrata data a partir do IndexedDB antes da primeira renderização. Migra dados legados (binários inline no localStorage).
// Safe: copia fotos e anexos para o banco próprio, uma vez. Se falhar, tenta de novo na próxima abertura.
async function copiaArquivos(destino){
  if(localStorage.getItem('garagemSafeArquivos')==='1')return;
  try{
    const velho=await new Promise((res,rej)=>{const r=indexedDB.open(SAFE.BANCO_ANTIGO,1);r.onupgradeneeded=()=>r.result.createObjectStore(BLOB_STORE);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('bloqueado'))});
    const ids=await idbRequest(velho,s=>s.getAllKeys()),vals=await idbRequest(velho,s=>s.getAll());velho.close();
    if(ids.length)await new Promise((res,rej)=>{const tx=destino.transaction(BLOB_STORE,'readwrite'),st=tx.objectStore(BLOB_STORE);ids.forEach((id,i)=>st.put(vals[i],id));tx.oncomplete=res;tx.onerror=tx.onabort=()=>rej(tx.error)});
    localStorage.setItem('garagemSafeArquivos','1');
  }catch(e){}
}
async function hydrateBlobs(){
  let migrate=false,missing=0;const legacyBlobIds=[];
  try{
    blobDb=await openBlobDb();
    await copiaArquivos(blobDb);
    const keys=await idbRequest(blobDb,s=>s.getAllKeys());
    const vals=await idbRequest(blobDb,s=>s.getAll());
    const strs=await Promise.all(vals.map(async(v,i)=>{if(typeof v==='string'){if(v.startsWith('data:'))legacyBlobIds.push(keys[i]);return v}return blobToDataUrl(v)}));
    storedMap=new Map(keys.map((k,i)=>[k,strs[i]]));
  }catch(e){blobMode='inline';blobDb=null;storedMap=new Map()}
  forEachBlobHolder(data,(h,vf,idf)=>{
    if(h[vf]){migrate=true;return}
    if(h[idf]){if(storedMap.has(h[idf]))h[vf]=storedMap.get(h[idf]);else missing++}
  });
  blobsReady=true;
  // migração silenciosa: arquivos antigos (texto base64) são regravados como Blob; se falhar, nada muda
  if(legacyBlobIds.length&&blobDb){try{const tx=blobDb.transaction(BLOB_STORE,'readwrite'),st=tx.objectStore(BLOB_STORE);legacyBlobIds.forEach(id=>{const b=toStorable(storedMap.get(id));if(typeof b!=='string')st.put(b,id)});tx.onerror=tx.onabort=()=>{}}catch(e){}}
  lastPersistedSnapshot=JSON.stringify(data);
  if(blobMode==='inline'){
    const c=$('#storageCapacityNotice');
    if(c){c.style.display='block';c.textContent='Atenção: este navegador não ofereceu armazenamento de arquivos (IndexedDB). Os dados estão no modo de compatibilidade, com limite de cerca de 5 MB. Faça backup.'}
  }
  if(missing&&!storageLoadIssue){
    const n=$('#storageRecoveryNotice');
    if(n){n.style.display='block';n.textContent=`Atenção: ${missing} foto(s), anexo(s) ou documento(s) estão registrados, mas não foram encontrados no armazenamento de arquivos deste navegador. Restaure um backup recente para recuperá-los.`}
  }
  if(migrate&&blobMode==='idb'&&!storageLoadIssue)saveQuiet();
}

const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const uid=()=>`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`;
const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(n)||0);
const num=n=>Number.isFinite(Number(n))?Number(n):0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 3.2.0: só data URLs completas e bem formadas chegam ao DOM (impede injeção via backup adulterado)
const SAFE_IMG_RE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/]*={0,2}$/;
const SAFE_FILE_RE=/^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+\/]*={0,2}$/;
const safeImg=u=>typeof u==='string'&&SAFE_IMG_RE.test(u)?u:'';
const safeFile=u=>typeof u==='string'&&SAFE_FILE_RE.test(u)?u:'';
const ICON=(n,c='ic')=>`<svg class="${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const fmtDate=s=>s?new Date(s+'T12:00:00').toLocaleDateString('pt-BR'):'—';
const defaults=()=>({schemaVersion:1,settings:{theme:'system',distanceUnit:'km',currency:'BRL',userName:'',auditRetention:365,categories:['Pedágio','Estacionamento','Lavagem','Documentação','Seguro','Acessórios','Outros'],appName:'Garagem da Família Delgado Rocha',documentCategories:['CRLV-e','IPVA','Licenciamento','Seguro','Manual do proprietário','Nota fiscal','Laudo/inspeção','Comprovante de pagamento','Outro'],documentAlertDays:[90,60,30,7,0],maintenanceRules:[]},vehicles:[],maintenance:[],fuel:[],expenses:[],documents:[],plannedServices:[],odometers:[],recurring:[],checklist:[],readings:[],audit:[]});
let storageLoadIssue=null;
let data=loadData(), restoreCandidate=null, toastTimer=null, lastPersistedSnapshot=JSON.stringify(data);

// 3.2.0: várias abas/janelas abertas. Cada aba gravava o próprio estado por cima da outra (perda silenciosa).
// Agora a aba recarrega quando outra grava; se houver formulário aberto, a gravação seguinte é recusada e a tela recarregada.
let externalChangePending=false,reloadingFromOtherTab=null;
// 3.3.0: número de revisão (chave separada, leitura barata). Se outra aba gravou depois de eu carregar, a minha gravação é recusada
// mesmo que o evento "storage" não tenha chegado (abas em segundo plano no celular são suspensas e perdem eventos).
const REV_KEY=KEY+'_rev';
const readRev=()=>{try{return Number(localStorage.getItem(REV_KEY))||0}catch(e){return 0}};
let myRev=readRev();
const syncChannel=('BroadcastChannel' in window)?new BroadcastChannel('garagem-safe-sync'):null;
const guardStale=()=>{if(!externalChangePending&&readRev()!==myRev)externalChangePending=true};
function reloadFromOtherTab(){
  if(reloadingFromOtherTab)return reloadingFromOtherTab;
  reloadingFromOtherTab=(async()=>{
    externalChangePending=false;storageLoadIssue=null;
    try{if(blobDb)blobDb.close()}catch(e){}
    data=loadData();myRev=readRev();
    await hydrateBlobs();
    applyTheme();syncSettingsForm();refreshAll();
    const pn=document.getElementById('persistentNotice');if(pn&&/outra aba/.test(pn.textContent))pn.classList.remove('show');
  })().finally(()=>{reloadingFromOtherTab=null});
  return reloadingFromOtherTab;
}
function installTabSync(){
  let extTimer=null;
  const onExternal=()=>{
    if(readRev()===myRev&&!externalChangePending)return;
    const busy=$('#modalBack').classList.contains('open')||$('#confirmBack').classList.contains('open');
    if(busy){externalChangePending=true;showPersistentNotice('Os dados foram alterados em outra aba ou janela. Feche este formulário: a tela será atualizada com a versão mais recente.');return}
    // pequena espera para a outra aba concluir a gravação dos arquivos no IndexedDB
    if(extTimer)return;
    extTimer=setTimeout(()=>{extTimer=null;reloadFromOtherTab().then(()=>notify('Dados atualizados com as alterações feitas em outra aba.'))},400);
  };
  window.addEventListener('storage',e=>{if(e.key!==KEY&&e.key!==REV_KEY&&e.key!==null)return;onExternal()});
  if(syncChannel)syncChannel.onmessage=()=>onExternal();
}
function rollbackToLastSaved(){try{data=JSON.parse(lastPersistedSnapshot);refreshAll();applyTheme();syncSettingsForm()}catch(e){notify('Não foi possível reconstituir a última versão salva em memória. Evite fechar a página e exporte os dados disponíveis.')}}
function persist(action='Atualização',details='Dados salvos localmente'){guardStale();if(externalChangePending){closeModal();reloadFromOtherTab().then(()=>notify('Alteração NÃO salva: os dados tinham sido modificados em outra aba e foram recarregados. Refaça a operação.'));return false}if(storageLoadIssue){rollbackToLastSaved();notify('Gravação bloqueada para proteger dados que não puderam ser lidos. Restaure um backup válido.');return false}const previous=lastPersistedSnapshot;try{data.audit.push({id:uid(),type:'audit',action,details,at:new Date().toISOString(),user:data.settings.userName||'Usuário local',device:'Este navegador'});const retention=Number(data.settings.auditRetention);if(retention>0){const cutoff=Date.now()-retention*86400000;data.audit=data.audit.filter(a=>new Date(a.at).getTime()>=cutoff)}const serialized=JSON.stringify(data);saveToStores(data);lastPersistedSnapshot=serialized;updateStorage();renderDashboard();return true}catch(e){lastPersistedSnapshot=previous;rollbackToLastSaved();notify('Não foi possível salvar. A alteração em memória foi revertida para a última versão salva; verifique o espaço de armazenamento.');return false}}
function saveQuiet(){guardStale();if(externalChangePending){closeModal();reloadFromOtherTab().then(()=>notify('Alteração NÃO salva: os dados tinham sido modificados em outra aba e foram recarregados. Refaça a operação.'));return false}if(storageLoadIssue){rollbackToLastSaved();notify('Gravação bloqueada para proteger dados que não puderam ser lidos. Restaure um backup válido.');return false}const previous=lastPersistedSnapshot;try{const serialized=JSON.stringify(data);saveToStores(data);lastPersistedSnapshot=serialized;updateStorage();return true}catch(e){lastPersistedSnapshot=previous;rollbackToLastSaved();notify('Falha ao salvar. A alteração em memória foi revertida para a última versão salva. Exporte os dados e libere espaço com segurança.');return false}}
function notify(msg){const t=$('#toast');if(/^(Não |Falha|Registro bloqueado|Informe|Valor|Selecione|Digite|Este |A quilometragem|O arquivo|O PDF|A imagem|Atenção|Erro|Cadastre|Alteração NÃO)/.test(msg)||/inválid|bloquead|não pode|não foi possível/i.test(msg)){t.classList.remove('show');showPersistentNotice(msg);return}t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3000)}
function showPersistentNotice(msg){let b=document.getElementById('persistentNotice');if(!b){b=document.createElement('div');b.id='persistentNotice';b.setAttribute('role','alert');b.className='persistent-notice';b.innerHTML='<span></span><button type="button" aria-label="Fechar aviso">✕</button>';document.body.appendChild(b);b.querySelector('button').addEventListener('click',()=>b.classList.remove('show'))}b.querySelector('span').textContent=msg;b.classList.add('show')}




function total(list){return list.reduce((s,r)=>s+num(r.cost),0)}
function recordCount(){return data.maintenance.length+data.fuel.length+data.expenses.length}

let storagePersisted=null;
function requestPersistentStorage(){try{if(navigator.storage&&navigator.storage.persisted){navigator.storage.persisted().then(p=>{storagePersisted=p;if(!p&&navigator.storage.persist)return navigator.storage.persist().then(ok=>{storagePersisted=ok})}).catch(()=>{})}}catch(e){}}
// Resumo para o Azure Den: até 2 KB neste navegador, só com a permissão dada no Den. Nada sai do aparelho.
function resumoDen(){
  return; // Safe: o resumo do Azure Den é do app principal; as duas versões ficam no ar juntas
  try{
    if(!(localStorage.getItem('azure-den.resumo.ok') || '').split(' ').includes('garagem'))return;
    const hoje=today(),ativo=activeVehicle()?.id,nome=id=>String((data.vehicles.find(v=>v.id===id)||{name:''}).name).slice(0,24);
    const agenda=[...data.maintenance.filter(m=>m.status==='planned'),...data.plannedServices.filter(p=>p.status==='pending')].map(m=>{const id=m.vehicleId||ativo,km=lastOdometer(id);return {m,id,km,due:maintenanceDue(m,km)}}).filter(x=>x.due.rank<2).sort((a,b)=>a.due.rank-b.due.rank||String(a.m.nextDate||'9').localeCompare(String(b.m.nextDate||'9')));
    const todas=timedRuns(),feitas=new Set(todas.map(r=>r.tripId)),corridas=todas.filter(r=>isoDate(new Date(r.startAt))===hoje).sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt)));
    const pista=r=>{const k=routeKey(r.from,r.to),p=pistas().find(p=>routeKey(p.from,p.to)===k);return String(p?p.name:r.from+' → '+r.to).slice(0,50)};
    const d={dia:hoje,vencidas:agenda.filter(x=>x.due.rank===0).length,proximas:agenda.filter(x=>x.due.rank===1).length,agenda:agenda.slice(0,4).map(x=>[String(x.m.title||'Manutenção').slice(0,40),nome(x.id),x.m.nextDate||'',Number(x.m.nextOdometer)>0&&x.km>0?Number(x.m.nextOdometer)-x.km:null]),nCorridas:corridas.length,corridas:corridas.slice(0,8).map(r=>[r.startAt,pista(r),r.durationMs,Number(r.gpsKm)||Number(r.endKm)-Number(r.startKm)||0]),viagens:tripList().filter(t=>t.startDate===hoje&&!feitas.has(t.id)).slice(-3).map(t=>[String(t.notes||'Viagem').slice(0,50),t.endKm-t.startKm])};
    const k = 'azure-den.resumo.garagem'; let s = JSON.stringify(d); while (s.length > 1900 && d.corridas.length) { d.corridas.pop(); s = JSON.stringify(d); } if (!(localStorage.getItem(k) || '').endsWith(s + '}')) localStorage.setItem(k, `{"v":1,"em":${Date.now()},"dados":${s}}`);
  }catch (e) { /* sem espaço ou sem acesso: o app segue igual */ }
}
function updateStorage(){resumoDen();
  let raw='',readOk=true;
  try{raw=localStorage.getItem(KEY)||''}catch(e){readOk=false}
  const bytes=new Blob([raw]).size+blobBytes(),kb=(bytes/1024).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
  const side=$('#storageUsage'),status=$('#dataStatus');
  if(side)side.textContent=readOk?`Dados do app: ${kb} KB${storagePersisted===true?' · protegido':''}`:'Armazenamento local indisponível';
  if(status)status.textContent=readOk?`JSON da Garagem da Família Delgado Rocha: ${kb} KB neste navegador.`:'Não foi possível consultar o armazenamento local neste momento.';
  const capNotice=document.getElementById('storageCapacityNotice');if(capNotice){const warn=readOk&&blobMode==='inline';capNotice.style.display=warn?'block':'none';capNotice.textContent=warn?`Atenção: modo de compatibilidade (limite de cerca de 5 MB). Em uso: ${kb} KB. Faça backup.`:''}
  if(readOk&&navigator.storage&&typeof navigator.storage.estimate==='function'){
    navigator.storage.estimate().then(est=>{
      const usage=Number(est&&est.usage),quota=Number(est&&est.quota);
      if(!Number.isFinite(usage)||!Number.isFinite(quota)||quota<=0)return;
      const fmt=n=>(n/1024/1024).toLocaleString('pt-BR',{maximumFractionDigits:1});
      navigator.storage.persisted&&navigator.storage.persisted().then(p=>{storagePersisted=p;const sd=$('#storageUsage');if(sd&&p&&!/protegido/.test(sd.textContent))sd.textContent+=' · protegido';if(status)status.textContent=`JSON da Garagem da Família Delgado Rocha: ${kb} KB. Uso estimado total do site: ${fmt(usage)} MB de ${fmt(quota)} MB. Armazenamento persistente: ${p?'ativo (o navegador não apaga os dados por falta de espaço)':'não concedido (o navegador pode apagar os dados se faltar espaço; faça backups)'}.`}).catch(()=>{if(status)status.textContent=`JSON da Garagem da Família Delgado Rocha: ${kb} KB. Uso estimado total do site: ${fmt(usage)} MB de ${fmt(quota)} MB.`});
    }).catch(()=>{});
  }
}

function maintenanceDue(m,km){const dateNow=today();const dateDue=!!m.nextDate&&m.nextDate<=dateNow;const odoDue=m.nextOdometer!==''&&m.nextOdometer!=null&&Number(m.nextOdometer)>0&&km>0&&km>=Number(m.nextOdometer);const dateSoon=!!m.nextDate&&m.nextDate>dateNow&&((new Date(m.nextDate+'T00:00:00')-new Date(dateNow+'T00:00:00'))/86400000)<=30;const odoSoon=m.nextOdometer!==''&&m.nextOdometer!=null&&Number(m.nextOdometer)>0&&km>0&&Number(m.nextOdometer)>km&&Number(m.nextOdometer)-km<=1000;if(dateDue||odoDue)return {label:'Vencido / verificar',cls:'red',rank:0};if(dateSoon||odoSoon)return {label:'Próximo',cls:'amber',rank:1};if(m.nextDate||Number(m.nextOdometer)>0)return {label:'No prazo',cls:'green',rank:2};return {label:'Definir prazo',cls:'',rank:3}}


function typeLabel(t){return ({maintenance:'Manutenção',fuel:'Abastecimento',expense:'Despesa',audit:'Alteração'})[t]||t}
function registerDashboardOdometer(){const vehicle=activeVehicle();const input=$('#dashboardOdometerKm');if(!vehicle||vehicle.archived){notify('Não há veículo principal ativo para receber a quilometragem.');return false}if(!input||input.value.trim()===''){notify('Informe a quilometragem atual.');input?.focus();return false}const km=Number(input.value);if(!Number.isSafeInteger(km)||km<0){notify('Informe uma quilometragem inteira válida, igual ou maior que zero.');input.focus();return false}const entries=odometerEntries(vehicle.id);const previous=entries[entries.length-1];const baseline=Number(vehicle.initialOdometer)||0;const minimum=Math.max(lastOdometer(vehicle.id),previous?Number(previous.km):0,baseline);if(km<=minimum){notify(km===minimum?'Essa quilometragem já foi registrada ou não supera a quilometragem inicial.':'A quilometragem não pode ser inferior à última registrada.');input.focus();return false}if(entries.some(r=>Number(r.km)===km)){notify('Essa quilometragem já existe no histórico deste veículo.');input.focus();return false}const record={id:uid(),vehicleId:vehicle.id,km,recordedAt:new Date().toISOString(),localName:'',syncStatus:'local',conflictFlags:[]};data.odometers=data.odometers||[];data.odometers.push(record);if(!persist('Quilometragem registrada',`${vehicle.name}: ${km.toLocaleString('pt-BR')} ${data.settings.distanceUnit}`)){data.odometers=data.odometers.filter(r=>r.id!==record.id);refreshAll();return false}input.value='';renderVehicles();renderOdometers();notify('Quilometragem registrada e salva neste aparelho.');return true}
function openOdometerForm(vehicleId){const vehicle=data.vehicles.find(v=>v.id===vehicleId);if(!vehicle)return;const current=latestOdometer(vehicleId);openModal(`Registrar quilometragem — ${vehicle.name}`,`<form id="odometerQuickForm" data-vehicle-id="${esc(vehicleId)}"><div class="formgrid"><div class="field full"><label for="odo-km">Quilometragem atual (${esc(data.settings.distanceUnit)}) *</label><input id="odo-km" name="km" type="number" min="0" step="1" inputmode="numeric" required autofocus placeholder="Ex.: 152850"><small>Última quilometragem: ${current>0?current.toLocaleString('pt-BR')+' '+esc(data.settings.distanceUnit):'nenhuma registrada'}. A data e a hora serão preenchidas automaticamente.</small></div></div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Registrar</button></div></form>`);$('#cancelForm').onclick=closeModal;$('#odometerQuickForm').onsubmit=e=>{e.preventDefault();const km=Number(new FormData(e.currentTarget).get('km'));if(!Number.isSafeInteger(km)||km<0){notify('Informe uma quilometragem inteira válida, igual ou maior que zero.');return}const entries=odometerEntries(vehicleId);const previous=entries[entries.length-1];const baseline=Number(vehicle.initialOdometer)||0;const minimum=Math.max(lastOdometer(vehicleId),previous?Number(previous.km):0,baseline);if(km<=minimum){notify(km===minimum?'Essa quilometragem já foi registrada ou não supera a quilometragem inicial.':'A quilometragem não pode ser inferior à última registrada.');return}if(entries.some(r=>Number(r.km)===km)){notify('Essa quilometragem já existe no histórico deste veículo.');return}const record={id:uid(),vehicleId,km,recordedAt:new Date().toISOString(),localName:'',syncStatus:'local',conflictFlags:[]};data.odometers=data.odometers||[];data.odometers.push(record);if(!persist('Quilometragem registrada',`${vehicle.name}: ${km.toLocaleString('pt-BR')} ${data.settings.distanceUnit}`)){data.odometers=data.odometers.filter(r=>r.id!==record.id);refreshAll();return}closeModal();renderVehicles();notify('Quilometragem registrada e salva neste aparelho.')}}
function odometerEntries(vehicleId){return (Array.isArray(data.odometers)?data.odometers:[]).filter(r=>r.vehicleId===vehicleId).sort((a,b)=>String(a.recordedAt||'').localeCompare(String(b.recordedAt||'')))}
function latestOdometer(vehicleId){return lastOdometer(vehicleId)}

function tableOrEmpty(rows,headers,emptyTitle,emptyText){if(!rows.length)return `<div class="empty"><strong>${emptyTitle}</strong>${emptyText}</div>`;const shown=rows.slice(0,rowLimit),more=rows.length-shown.length;return `<div class="tablewrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${shown.join('')}</tbody></table></div>${more>0?`<div class="more-rows"><span>Mostrando ${shown.length} de ${rows.length} registros.</span> <button class="btn small" type="button" data-more-rows>Mostrar mais ${Math.min(200,more)}</button></div>`:''}`}




function formatOdometerDate(value){const d=new Date(value);if(!Number.isFinite(d.getTime()))return 'Data inválida';return new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(d)}
function buildOdometerTimeline(entries){
 const sorted=[...(Array.isArray(entries)?entries:[])].sort((a,b)=>String(a.recordedAt||'').localeCompare(String(b.recordedAt||''))||String(a.id||'').localeCompare(String(b.id||'')));
 return sorted.map((record,index)=>{
  if(index===0)return {...record,distanceFromPrevious:null,distanceStatus:'first'};
  const previous=sorted[index-1],delta=Number(record.km)-Number(previous.km);
  return {...record,previousRecordId:previous.id,distanceFromPrevious:delta>0?delta:null,distanceStatus:delta>0?'valid':'inconsistent'};
 });
}
function renderOdometers(){
 const search=($('#odometerSearch')?.value||'').trim().toLocaleLowerCase('pt-BR');
 const filter=$('#odometerVehicleFilter')?.value||'all';
 const select=$('#odometerVehicleFilter');
 if(select){const current=select.value;select.innerHTML='<option value="all">Todos os veículos</option>'+data.vehicles.map(v=>`<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');select.value=data.vehicles.some(v=>v.id===current)?current:'all'}
 const vehicles=new Map(data.vehicles.map(v=>[v.id,v]));
 const timelineById=new Map();
 for(const vehicle of data.vehicles)for(const item of buildOdometerTimeline((data.odometers||[]).filter(r=>r.vehicleId===vehicle.id)))timelineById.set(item.id,item);
 const rows=(Array.isArray(data.odometers)?data.odometers:[]).filter(r=>vehicles.has(r.vehicleId)).filter(r=>filter==='all'||r.vehicleId===filter).filter(r=>{const v=vehicles.get(r.vehicleId);return `${v.name} ${r.localName||''}`.toLocaleLowerCase('pt-BR').includes(search)}).sort((a,b)=>new Date(b.recordedAt)-new Date(a.recordedAt)).map(r=>{
  const v=vehicles.get(r.vehicleId),timeline=timelineById.get(r.id)||{},flags=Array.isArray(r.conflictFlags)?r.conflictFlags:[],conflict=r.syncStatus==='conflict'||flags.length>0||timeline.distanceStatus==='inconsistent';
  const status=conflict?'<span class="pill red" title="Leitura preservada; exige conferência manual">Revisar conflito</span>':'<span class="pill green" title="Registro salvo no armazenamento local deste aparelho">Somente local</span>';
  const distance=timeline.distanceStatus==='first'?'Primeira leitura':timeline.distanceStatus==='valid'?`+${Number(timeline.distanceFromPrevious).toLocaleString('pt-BR')} ${esc(data.settings.distanceUnit)}`:'<span class="pill red" title="A quilometragem não aumentou em relação à leitura anterior; os registros foram preservados.">Inconsistência</span>';
  return `<tr><td><strong>${esc(v.name)}</strong></td><td><strong>${Number(r.km).toLocaleString('pt-BR')} ${esc(data.settings.distanceUnit)}</strong></td><td>${distance}</td><td>${formatOdometerDate(r.recordedAt)}</td><td>${esc(r.localName||'—')}</td><td>${status}</td><td><div class="record-actions"><button class="btn small" data-odo-edit="${esc(r.id)}">Editar local</button><button class="btn small danger" data-odo-delete="${esc(r.id)}">Excluir</button></div></td></tr>`
 });
 $('#odometerList').innerHTML=tableOrEmpty(rows,['Veículo','Quilometragem','Distância desde a leitura anterior','Data e hora','Nome do Local','Armazenamento','Ações'],'Nenhum odômetro registrado','Use “Registrar KM” no cartão de um veículo para incluir a primeira leitura.');
}
function editOdometerLocation(id){const r=(data.odometers||[]).find(x=>x.id===id);if(!r)return;const vehicle=data.vehicles.find(v=>v.id===r.vehicleId);openModal('Editar registro de odômetro',`<form id="odometerLocationForm" data-id="${esc(id)}"><div class="formgrid"><div class="field full"><label>Veículo</label><input value="${esc(vehicle?.name||'Veículo não encontrado')}" disabled></div><div class="field"><label>Quilometragem</label><input value="${Number(r.km).toLocaleString('pt-BR')} ${esc(data.settings.distanceUnit)}" disabled></div><div class="field"><label>Data e hora</label><input value="${esc(formatOdometerDate(r.recordedAt))}" disabled></div><div class="field full"><label for="odo-local-name">Nome do Local</label><input id="odo-local-name" name="localName" maxlength="120" value="${esc(r.localName||'')}" placeholder="Ex.: Posto, oficina, residência"></div></div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Salvar</button></div></form>`);$('#cancelForm').onclick=closeModal;$('#odometerLocationForm').onsubmit=e=>{e.preventDefault();const value=String(new FormData(e.currentTarget).get('localName')||'').trim();const old=r.localName||'';r.localName=value;if(!persist('Local do odômetro alterado',`${vehicle?.name||'Veículo'}: ${value||'Nome do Local removido'}`)){r.localName=old;return}closeModal();renderOdometers();notify('Nome do Local atualizado.')};}
async function deleteOdometer(id){const r=(data.odometers||[]).find(x=>x.id===id);if(!r)return;const vehicle=data.vehicles.find(v=>v.id===r.vehicleId);if(!await askConfirm(`Excluir a leitura de ${Number(r.km).toLocaleString('pt-BR')} ${data.settings.distanceUnit} de ${vehicle?.name||'veículo'}? Essa ação não pode ser desfeita.`))return;const index=data.odometers.findIndex(x=>x.id===id);data.odometers.splice(index,1);if(!persist('Registro de odômetro excluído',`${vehicle?.name||'Veículo'}: ${Number(r.km).toLocaleString('pt-BR')} ${data.settings.distanceUnit}`)){data.odometers.splice(index,0,r);return}renderOdometers();renderVehicles();notify('Registro de odômetro excluído.');}

function syncSettingsForm(){updateBackgroundStatus();for(const [id,key] of [['themeSetting','theme'],['distanceUnit','distanceUnit'],['currencySetting','currency'],['userName','userName'],['auditRetention','auditRetention']])$('#'+id).value=data.settings[key]??''}
let lastFocusBeforeModal=null;
function openModal(title,body){
  $('#modalTitle').textContent=title;
  $('#modalBody').innerHTML=body;
  lastFocusBeforeModal=document.activeElement;
  $('#modalBack').classList.add('open');
  $('#modalBack').scrollTop=0;
  const box=$('#modalBack .modal');
  box.setAttribute('tabindex','-1');
  setTimeout(()=>box.focus({preventScroll:true}),30);
}
function closeModal(){
  $('#modalBack').classList.remove('open');
  if(externalChangePending&&!$('#confirmBack').classList.contains('open'))setTimeout(()=>{if(externalChangePending)reloadFromOtherTab()},0);
  const back=lastFocusBeforeModal;
  lastFocusBeforeModal=null;
  if(back&&document.contains(back)&&typeof back.focus==='function')back.focus({preventScroll:true});
}


function formatBytes(bytes){if(bytes<1024)return `${bytes} B`;if(bytes<1024*1024)return `${(bytes/1024).toFixed(1)} KB`;return `${(bytes/1024/1024).toFixed(2)} MB`}
function openAttachments(type,id){const arr=type==='maintenance'?data.maintenance:type==='fuel'?data.fuel:data.expenses;const rec=arr.find(r=>r.id===id);if(!rec)return;rec.attachments=rec.attachments||[];const render=()=>{const box=$('#attachmentItems');if(!rec.attachments.length){box.innerHTML='<div class="empty"><strong>Nenhum anexo</strong>Adicione recibos, notas ou documentos de até 5 MB cada.</div>';return}box.innerHTML=rec.attachments.map((a,i)=>`<div class="setting-row"><div style="min-width:0"><strong>${esc(a.name)}</strong><small>${esc(a.category||'Documento')} · ${formatBytes(a.size)} · ${fmtDate(a.addedAt?.slice(0,10))}</small>${a.mime?.startsWith('image/')&&safeFile(a.dataUrl)?`<img class="attach-preview" src="${esc(safeFile(a.dataUrl))}" alt="Pré-visualização de ${esc(a.name)}">`:''}${a.mime==='application/pdf'?'<div class="filemeta">PDF anexado. A visualização depende do navegador.</div>':''}</div><div class="record-actions"><button class="btn small" data-open-attachment="${i}">Abrir</button><button class="btn small danger" data-remove-attachment="${i}">Remover</button></div></div>`).join('')};openModal('Anexos do registro',`<p class="muted">JPG, JPEG, PNG, WEBP ou PDF. Máximo de 5 MB por arquivo; imagens são comprimidas automaticamente. Os anexos ficam dentro do armazenamento local do navegador; muitos arquivos podem esgotar a capacidade disponível.</p><div class="formgrid"><div class="field"><label for="attachCategory">Categoria</label><select id="attachCategory"><option>Recibo</option><option>Nota fiscal</option><option>Orçamento</option><option>Laudo</option><option>Documento</option><option>Foto</option><option>Outro</option></select></div><div class="field"><label for="attachFile">Selecionar arquivo</label><input id="attachFile" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"></div></div><div class="form-actions"><button class="btn primary" id="addAttachment">Adicionar anexo</button></div><div id="attachmentItems"></div><div class="form-actions"><button class="btn" id="doneAttachments">Concluir</button></div>`);render();$('#doneAttachments').onclick=()=>{saveQuiet();closeModal();refreshAll()};$('#addAttachment').onclick=()=>{const input=$('#attachFile'),file=input.files[0];if(!file){notify('Selecione um arquivo.');return}if(file.size>5*1024*1024){notify('O arquivo excede o limite de 5 MB.');return}const allowed=['image/jpeg','image/png','image/webp','application/pdf'];if(!allowed.includes(file.type)){notify('Formato não permitido. Use JPG, PNG, WEBP ou PDF.');return}const files=[...input.files];const invalid=files.find(f=>f.size>5*1024*1024||!allowed.includes(f.type));if(invalid){notify(invalid.size>5*1024*1024?`O arquivo ${invalid.name} excede 5 MB.`:`Formato não permitido em ${invalid.name}. Use JPG, PNG, WEBP ou PDF.`);return}Promise.all(files.map(file=>file.type!=='application/pdf'?compressImageFile(file,900*1024).then(url=>({id:uid(),name:file.name.replace(/\.(png|webp|jpe?g)$/i,'')+'.jpg',size:Math.round(url.length*.75),mime:'image/jpeg',category:$('#attachCategory').value,addedAt:new Date().toISOString(),dataUrl:url})):new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'&&reader.result.startsWith(`data:${file.type};base64,`)?resolve({id:uid(),name:file.name,size:file.size,mime:file.type,category:$('#attachCategory').value,addedAt:new Date().toISOString(),dataUrl:reader.result}):reject(Error(`Conteúdo inválido: ${file.name}`));reader.onerror=()=>reject(Error(`Falha ao ler ${file.name}`));reader.readAsDataURL(file)}))).then(items=>{rec.attachments.push(...items);if(!persist('Anexo adicionado',items.map(x=>x.name).join(', '))){closeModal();refreshAll();return}render();input.value='';notify(`${items.length} anexo(s) adicionado(s) e salvo(s) localmente.`)}).catch(err=>notify(err.message||'Não foi possível ler os arquivos. Nenhum anexo deste lote foi salvo.'))};$('#attachmentItems').addEventListener('click',async e=>{const open=e.target.closest('[data-open-attachment]');const remove=e.target.closest('[data-remove-attachment]');if(open){const a=rec.attachments[Number(open.dataset.openAttachment)];if(!a)return;const url=safeFile(a.dataUrl);if(!url){notify('Arquivo do anexo inválido ou ausente.');return}const win=window.open();if(win){if(url.startsWith('data:application/pdf')){const u=dataUrlToObjectUrl(url);win.location.href=u;setTimeout(()=>URL.revokeObjectURL(u),120000)}else{win.document.write(`<title>${esc(a.name)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><img src="${esc(url)}" alt="${esc(a.name)}" style="max-width:100%;height:auto">`);win.document.close()}}else notify('O navegador bloqueou a nova janela.')}if(remove){const i=Number(remove.dataset.removeAttachment),a=rec.attachments[i];if(a&&await askConfirm(`Remover o anexo "${a.name}"?`)){rec.attachments.splice(i,1);if(!persist('Anexo removido',a.name)){closeModal();refreshAll();return}render();notify('Anexo removido e alteração salva.')}}})}

function openCategories(){openModal('Categorias de despesas',`<p class="muted">Uma categoria por linha. Categorias já usadas em registros serão mantidas nos registros existentes.</p><div class="field"><label for="categoryText">Categorias</label><textarea id="categoryText" rows="9">${esc(data.settings.categories.join('\n'))}</textarea></div><div class="form-actions"><button class="btn" id="cancelForm">Cancelar</button><button class="btn primary" id="saveCategories">Salvar categorias</button></div>`);$('#cancelForm').onclick=closeModal;$('#saveCategories').onclick=()=>{const cats=[...new Set($('#categoryText').value.split('\n').map(x=>x.trim()).filter(Boolean))];if(!cats.length){notify('Mantenha ao menos uma categoria.');return}data.settings.categories=cats;persist('Categorias alteradas','Lista de categorias atualizada');closeModal();renderExpenses();notify('Categorias atualizadas.')}}
// 3.3.0: entrega do backup. Desktop (Chrome/Edge): seletor de arquivo, onde se pode escolher uma pasta sincronizada (Drive, OneDrive).
// Celular: folha de compartilhamento (Drive, WhatsApp, e-mail...). Demais navegadores: download comum. Retorna false se o usuário cancelar.
async function deliverBackup(filename,content){
  const type='application/json';
  try{
    if(typeof window.showSaveFilePicker==='function'){
      const h=await window.showSaveFilePicker({suggestedName:filename,types:[{description:'Backup da Garagem (JSON)',accept:{'application/json':['.json']}}]});
      const w=await h.createWritable();await w.write(new Blob([content],{type}));await w.close();return true;
    }
    if(navigator.share&&navigator.canShare&&/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)){
      const file=new File([content],filename,{type});
      if(navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Backup da Garagem'});return true}
    }
  }catch(e){if(e&&e.name==='AbortError')return false}
  download(filename,content,type);return true;
}
function download(filename,content,type='application/json'){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}

function csvCell(v){let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}


function reportRange(){return {start:$('#reportStart').value||'0000-01-01',end:$('#reportEnd').value||'9999-12-31'}}

function reportRows(){const {start,end}=reportRange();return allReportRows().filter(r=>r.date&&r.date>=start&&r.date<=end).sort((a,b)=>b.date.localeCompare(a.date))}


function setReportPreset(which){const now=new Date(),pad=n=>String(n).padStart(2,'0'),y=now.getFullYear(),m=pad(now.getMonth()+1);if(which==='month'){$('#reportStart').value=`${y}-${m}-01`;$('#reportEnd').value=`${y}-${m}-${pad(new Date(y,now.getMonth()+1,0).getDate())}`}else{$('#reportStart').value=`${y}-01-01`;$('#reportEnd').value=`${y}-12-31`}renderReports()}


async function handleDelete(value){const [type,id]=value.split(':');const arr=type==='maintenance'?data.maintenance:type==='fuel'?data.fuel:data.expenses;const r=arr.find(x=>x.id===id);if(!r)return;if(!await askConfirm(`Excluir "${r.title||r.date}"? Essa ação será registrada no histórico local.`))return;const idx=arr.findIndex(x=>x.id===id);arr.splice(idx,1);if(!persist('Registro excluído',`${typeLabel(type)}: ${r.title||r.date}`)){refreshAll();return}refreshAll();notify('Registro excluído e alteração gravada localmente.')}
function applyTheme(){
  const t=window.azureDenPonte?.tema()||data.settings.theme;
  const dark=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  try{localStorage.setItem('garagemTheme',t||'system')}catch(e){}
  const img=safeImg(dark?data.settings.bgDarkDataUrl:data.settings.bgLightDataUrl);
  const root=document.documentElement;
  root.style.setProperty('--bg-image',img?`url("${img}")`:'none');
  root.style.setProperty('--bg-overlay',img?(dark?'rgba(3,12,23,.62)':'rgba(237,243,250,.62)'):'transparent');
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',dark?'#04172c':'#edf3fa');
  updateBackgroundStatus();
}
function updateBackgroundStatus(){
  for(const [K,key] of [['Light','bgLightDataUrl'],['Dark','bgDarkDataUrl']]){
    const el=document.getElementById('bg'+K+'Status');
    if(el)el.textContent=data.settings[key]?'Imagem definida':'Sem imagem (fundo padrão)';
  }
}
function isValidAttachment(a){
  if(!a||typeof a!=='object'||Array.isArray(a)||typeof a.name!=='string'||!a.name.trim()||typeof a.dataUrl!=='string')return false;
  const match=a.dataUrl.match(/^data:(image\/jpeg|image\/png|image\/webp|application\/pdf);base64,([A-Za-z0-9+/]*={0,2})$/);
  if(!match)return false;
  if(a.mime&&a.mime!==match[1])return false;
  if(a.size!==undefined&&(!Number.isFinite(Number(a.size))||Number(a.size)<0))return false;
  return true;
}









function wire(){const dashboardOdometerForm=$('#dashboardOdometerForm');if(dashboardOdometerForm)dashboardOdometerForm.addEventListener('submit',e=>{e.preventDefault();registerDashboardOdometer()});document.addEventListener('click',e=>{const page=e.target.closest('[data-page]');if(page){setPage(page.dataset.page);return}const act=e.target.closest('[data-action]');if(act){const a=act.dataset.action;if(a==='quick-maintenance')openRecordForm('maintenance');if(a==='time-attack')openTimeAttack();if(a==='quick-odometer'){setPage('dashboard');setTimeout(()=>{const i=$('#dashboardOdometerKm');if(i){i.scrollIntoView({block:'center'});i.focus()}},80)}if(a==='quick-fuel')openRecordForm('fuel');if(a==='quick-expense')openRecordForm('expense');return}const edit=e.target.closest('[data-edit]');if(edit){const [t,id]=edit.dataset.edit.split(':');openRecordForm(t==='expenses'?'expense':t,id);return}const del=e.target.closest('[data-delete]');if(del){handleDelete(del.dataset.delete);return}const att=e.target.closest('[data-attachments]');if(att){const [t,id]=att.dataset.attachments.split(':');openAttachments(t,id);return}const csv=e.target.closest('[data-csv]');if(csv){exportCSV(csv.dataset.csv);return}const odo=e.target.closest('[data-register-odometer]');if(odo){openOdometerForm(odo.dataset.registerOdometer);return}const odoEdit=e.target.closest('[data-odo-edit]');if(odoEdit){editOdometerLocation(odoEdit.dataset.odoEdit);return}const odoDelete=e.target.closest('[data-odo-delete]');if(odoDelete){deleteOdometer(odoDelete.dataset.odoDelete);return}const ev=e.target.closest('[data-edit-vehicle]');if(ev){openVehicleForm(ev.dataset.editVehicle);return}const pv=e.target.closest('[data-primary-vehicle]');if(pv){data.vehicles.forEach(v=>v.isPrimary=v.id===pv.dataset.primaryVehicle);if(!persist('Veículo principal alterado',activeVehicle().name)){refreshAll();return}renderVehicles();renderDashboard();notify('Veículo principal atualizado e gravado localmente.')}});$('#closeModal').onclick=closeModal;$('#modalBack').addEventListener('click',e=>{if(e.target===$('#modalBack'))closeModal()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#confirmBack').classList.contains('open'))closeModal()});$('#addVehicleBtn').onclick=()=>openVehicleForm();$('#addMaintenanceBtn').onclick=()=>openRecordForm('maintenance');$('#addFuelBtn').onclick=()=>openRecordForm('fuel');$('#addExpenseBtn').onclick=()=>openRecordForm('expense');$('#maintenanceSearch').oninput=renderMaintenance;$('#maintenanceFilter').onchange=renderMaintenance;$('#odometerSearch').oninput=renderOdometers;$('#odometerVehicleFilter').onchange=renderOdometers;$('#expenseSearch').oninput=renderExpenses;$('#expenseCategoryFilter').onchange=renderExpenses;$('#historySearch').oninput=renderHistory;$('#historyType').onchange=renderHistory;$('#reportApply').onclick=renderReports;$('#reportStart').onchange=renderReports;$('#reportEnd').onchange=renderReports;$('#reportThisMonth').onclick=()=>setReportPreset('month');$('#reportThisYear').onclick=()=>setReportPreset('year');$('#reportExport').onclick=exportReportCSV;$('#backupBtn').onclick=exportBackup;$('#historyExport').onclick=()=>exportCSV('audit');$('#chooseRestore').onclick=()=>$('#restoreFile').click();$('#restoreFile').onchange=initRestore;$('#confirmRestore').onclick=async ()=>{if(!restoreCandidate)return;const problems=validateRestoreData(restoreCandidate);if(problems.length){restoreCandidate=null;$('#confirmRestore').classList.add('hidden');$('#restorePreview').textContent='A validação final falhou. Nenhum dado foi alterado. Selecione o arquivo novamente.';return}if(!await askConfirm('ÚLTIMA CONFIRMAÇÃO: os dados locais atuais serão substituídos pelos dados deste backup. Recomenda-se baixar um backup atual antes. Deseja continuar?'))return;const oldData=data;let oldRaw=null;try{oldRaw=localStorage.getItem(KEY)}catch(e){}let writeAttempted=false;try{const next={...defaults(),...restoreCandidate,odometers:Array.isArray(restoreCandidate.odometers)?restoreCandidate.odometers:[],settings:{...defaults().settings,...restoreCandidate.settings}};const serialized=JSON.stringify(next);JSON.parse(serialized);writeAttempted=true;saveToStores(next);data=next;lastPersistedSnapshot=serialized;storageLoadIssue=null;const recoveryNotice=$('#storageRecoveryNotice');if(recoveryNotice)recoveryNotice.style.display='none';refreshAll();applyTheme();restoreCandidate=null;$('#restorePreview').classList.add('hidden');$('#confirmRestore').classList.add('hidden');notify('Backup restaurado e validado.')}catch(e){data=oldData;if(writeAttempted){try{if(oldRaw===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,oldRaw)}catch(rollbackError){notify('ERRO CRÍTICO: não foi possível confirmar a restauração nem recuperar automaticamente o armazenamento anterior. Não feche esta página; exporte os dados disponíveis imediatamente.');return}}try{refreshAll();applyTheme()}catch(renderError){}notify('Falha ao restaurar. A operação foi revertida quando possível; confira o espaço disponível e tente novamente.')}};$('#themeSetting').onchange=e=>{data.settings.theme=e.target.value;applyTheme();persist('Configuração alterada','Tema: '+e.target.value)};$('#distanceUnit').onchange=e=>{data.settings.distanceUnit='km';renderDashboard();renderMaintenance();renderFuel();renderExpenses();persist('Configuração alterada','Unidade: '+e.target.value)};$('#currencySetting').onchange=e=>{data.settings.currency=e.target.value;persist('Configuração alterada','Moeda: '+e.target.value)};$('#userName').onchange=e=>{data.settings.userName=e.target.value.trim();persist('Configuração alterada','Identificação local atualizada')};$('#auditRetention').onchange=e=>{data.settings.auditRetention=Number(e.target.value);persist('Configuração alterada','Retenção de auditoria atualizada')};$('#editCategories').onclick=openCategories;$('#refreshStorage').onclick=()=>{updateStorage();runStorageHealth();notify('Informações de armazenamento atualizadas.')};const storageHealthBtn=$('#refreshStorageHealth');if(storageHealthBtn)storageHealthBtn.onclick=runStorageHealth;const integrityBtn=$('#runIntegrityCheck');if(integrityBtn)integrityBtn.onclick=runIntegrityCheck;const preflightBtn=$('#runBackupPreflight');if(preflightBtn)preflightBtn.onclick=runBackupPreflight;$('#eraseAll').onclick=async ()=>{if(!await askConfirm('ATENÇÃO: isso apagará os dados locais do aplicativo. Deseja continuar?'))return;if(!await askConfirm('Confirmação final: todos os veículos e registros locais serão apagados. Você tem um backup?'))return;localStorage.removeItem(KEY);/* Safe: música, sensores e mapa guardado são do app principal; aqui só saem os dados da Safe */storageLoadIssue=null;data=defaults();lastPersistedSnapshot=JSON.stringify(data);saveQuiet();const recoveryNotice=$('#storageRecoveryNotice');if(recoveryNotice)recoveryNotice.style.display='none';applyTheme();refreshAll();setPage('dashboard');notify('Dados locais apagados.')}}

/* Extensão integrada da Garagem da Família Delgado Rocha. Mantém o armazenamento e o formato-base compatíveis. */
function normalizeData(d){const base=defaults();d={...base,...d,settings:{...base.settings,...(d.settings||{})}};delete d.settings.oneDrive;d.settings.music=sanitizeMusic(d.settings.music);d.settings.consumption=sanitizeConsumption(d.settings.consumption);d.tracks=sanitizeTracks(d.tracks);d.bosses=sanitizeBosses(d.bosses);d.champ=sanitizeChamp(d.champ);d.shop=sanitizeShop(d.shop);d.safe=SAFE.limpar(d.safe);d.radars=sanitizeRadars(d.radars);d.timedRuns=sanitizeTimedRuns(d.timedRuns);d.settings.distanceUnit='km';['vehicles','maintenance','fuel','expenses','documents','plannedServices','odometers','recurring','checklist','readings','timedRuns','audit'].forEach(k=>{if(!Array.isArray(d[k]))d[k]=[]});d.vehicles.forEach(v=>{if(v.archived===undefined)v.archived=false;if(v.photoDataUrl===undefined)v.photoDataUrl='';if(!v.make)v.make='';if(!v.model)v.model=v.name||''});let active=d.vehicles.find(v=>v.isPrimary&&!v.archived);if(!active){active=d.vehicles.find(v=>!v.archived)||null;d.vehicles.forEach(v=>v.isPrimary=!!active&&v.id===active.id)}else{let keep=false;d.vehicles.forEach(v=>{if(v.isPrimary&&!v.archived){if(!keep)keep=true;else v.isPrimary=false}})}const fallback=active?.id||d.vehicles[0]?.id||'';['maintenance','fuel','expenses'].forEach(k=>d[k].forEach(r=>{if(!r.vehicleId)r.vehicleId=fallback}));d.documents.forEach(x=>{if(!x.alertDays)x.alertDays=[...(d.settings.documentAlertDays||[30,7,0])];if(!x.category)x.category='Outro';if(!x.status)x.status='active'});d.plannedServices.forEach(x=>{if(!x.vehicleId)x.vehicleId=fallback;if(!x.status)x.status='pending';if(!x.priority)x.priority='normal'});d.fuel.forEach(r=>{for(const k of ['unitPrice','liters'])if(typeof r[k]==='string'&&r[k]!==''&&Number.isFinite(Number(r[k])))r[k]=Number(r[k])});d.vehicles.forEach(v=>{if(v.photoDataUrl&&!SAFE_IMG_RE.test(String(v.photoDataUrl)))v.photoDataUrl=''});d.odometers.forEach(r=>{if(r.localName===undefined||r.localName===null)r.localName='';if(!Array.isArray(r.conflictFlags))r.conflictFlags=[];if(!r.syncStatus)r.syncStatus='local'});return d}
function loadData(){try{const raw=localStorage.getItem(KEY);if(!raw)return defaults();let d;try{d=JSON.parse(raw)}catch(e){storageLoadIssue='O conteúdo armazenado não é um JSON válido.';return defaults()}if(!d||d.schemaVersion!==1||!Array.isArray(d.vehicles)){storageLoadIssue='A estrutura armazenada não é compatível com esta versão.';return defaults()}return migrateTripsToReadings(normalizeData(d))}catch(e){storageLoadIssue='O navegador não permitiu ler o armazenamento local.';return defaults()}}
function activeVehicle(){return data.vehicles.find(v=>v.isPrimary&&!v.archived)||data.vehicles.find(v=>!v.archived)||null}
function vehicleById(id){return data.vehicles.find(v=>v.id===id)||null}
function vehicleName(id){const v=vehicleById(id);return v?(v.name||[v.make,v.model].filter(Boolean).join(' ')||'Veículo'):'Veículo não identificado'}
function garageLabel(v=activeVehicle()){if(!v)return 'Garagem sem veículo';const model=(v.model||'').trim();const make=(v.make||'').trim();let label=model||make||v.name||'Veículo';label=label.replace(/\s+/g,' ').trim();return `${label} Garage`}
function activeVehicles(){return data.vehicles.filter(v=>!v.archived)}
function allRecords(){return [...data.maintenance.map(x=>({...x,type:'maintenance'})),...data.fuel.map(x=>({...x,type:'fuel'})),...data.expenses.map(x=>({...x,type:'expense'}))]}
function odometerSeries(vehicleId,excludeId=null){
  const out=[];
  for(const r of allRecords()){
    if(r.vehicleId!==vehicleId||r.id===excludeId||r.status==='planned')continue;
    const km=Number(r.odometer);
    if(Number.isFinite(km)&&km>0){const ts=recordTimestampMs(r);if(Number.isFinite(ts))out.push({km,ts})}
  }
  for(const r of odometerEntries(vehicleId)){
    if(r.id===excludeId)continue;
    const km=Number(r.km);
    if(Number.isSafeInteger(km)&&km>=0){const ts=recordTimestampMs(r);if(Number.isFinite(ts))out.push({km,ts})}
  }
  for(const r of (data.readings||[])){
    if(r.vehicleId!==vehicleId||r.id===excludeId)continue;
    const km=Number(r.km);
    if(Number.isSafeInteger(km)&&km>=0){const ts=Date.parse(r.at||(r.date+'T12:00:00'));if(Number.isFinite(ts))out.push({km,ts})}
  }
  return out;
}
function currentOdometer(vehicleId=activeVehicle()?.id,excludeId=null){
  const s=odometerSeries(vehicleId,excludeId).sort((a,b)=>a.ts-b.ts||a.km-b.km);
  if(s.length)return s[s.length-1].km;
  return Number(vehicleById(vehicleId)?.initialOdometer)||0;
}
function lastOdometer(vehicleId=activeVehicle()?.id){return currentOdometer(vehicleId)}
function localDateTimeIso(dateValue,timeValue='12:00'){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(dateValue||'')))throw Error('Informe uma data válida para o serviço.');const time=/^([01]\d|2[0-3]):[0-5]\d$/.test(String(timeValue||''))?timeValue:'12:00';const d=new Date(`${dateValue}T${time}:00`);if(!Number.isFinite(d.getTime()))throw Error('Data e horário do serviço inválidos.');return d.toISOString()}
function recordTimestampMs(record){if(record?.eventAt&&Number.isFinite(Date.parse(record.eventAt)))return Date.parse(record.eventAt);if(record?.recordedAt&&Number.isFinite(Date.parse(record.recordedAt)))return Date.parse(record.recordedAt);if(record?.date&&/^\d{4}-\d{2}-\d{2}$/.test(record.date))return Date.parse(`${record.date}T12:00:00`);return NaN}
function latestOdometerValue(vehicleId,excludeId=null){return currentOdometer(vehicleId,excludeId)}
function validateOdometer(value,excludeId=null,dateValue='',vehicleId=activeVehicle()?.id,timeValue='',skipChronology=false,requireManualTime=true){if(value===''||value==null)return '';const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw Error('Informe uma quilometragem inteira válida.');if(n===0)return '';if(skipChronology)return n;const baseline=Number(vehicleById(vehicleId)?.initialOdometer)||0;if(n<baseline)throw Error(`A quilometragem não pode ser inferior ao KM inicial cadastrado (${baseline.toLocaleString('pt-BR')} ${data.settings.distanceUnit}).`);const current=latestOdometerValue(vehicleId,excludeId);if(requireManualTime&&n<current&&!timeValue)throw Error('A quilometragem informada é inferior à leitura atual. Informe o horário exato em que o serviço foi realizado.');const eventMs=Date.parse(localDateTimeIso(dateValue,timeValue||'12:00'));const eventDate=dateValue;const events=[];for(const r of data.odometers||[]){if(r.vehicleId===vehicleId&&Number.isFinite(Number(r.km))&&Number.isFinite(Date.parse(r.recordedAt))){const ms=Date.parse(r.recordedAt);events.push({id:r.id,km:Number(r.km),at:ms,date:new Date(ms).getFullYear()+'-'+String(new Date(ms).getMonth()+1).padStart(2,'0')+'-'+String(new Date(ms).getDate()).padStart(2,'0'),label:'leitura de odômetro'})}}for(const r of allRecords()){if(r.vehicleId!==vehicleId||r.id===excludeId||r.odometer===''||r.odometer==null||!Number.isFinite(Number(r.odometer))||Number(r.odometer)<=0)continue;const at=recordTimestampMs(r);if(Number.isFinite(at))events.push({id:r.id,km:Number(r.odometer),at,date:r.date||'',dateOnly:!r.eventAt&&!r.recordedAt,label:r.type==='maintenance'?'manutenção/serviço':r.type==='fuel'?'abastecimento':'despesa'})}for(const other of events){if(other.id===excludeId)continue;if(requireManualTime){if(other.dateOnly&&other.date===eventDate)continue;if(other.at<=eventMs&&n<other.km)throw Error(`Registro bloqueado: ${other.label} de ${other.km.toLocaleString('pt-BR')} ${data.settings.distanceUnit} ocorreu em ${new Date(other.at).toLocaleString('pt-BR')}, antes ou no horário informado. A quilometragem do serviço não pode ser menor.`);if(other.at>=eventMs&&n>other.km)throw Error(`Registro bloqueado: há um registro posterior de ${other.km.toLocaleString('pt-BR')} ${data.settings.distanceUnit} em ${new Date(other.at).toLocaleString('pt-BR')}. A quilometragem do serviço não pode ser maior.`);if(other.at===eventMs&&n===other.km)throw Error('Já existe um registro com a mesma quilometragem e data/hora para este veículo.')}else{if(other.date&&other.date<=eventDate&&n<other.km)throw Error(`A quilometragem não pode ser menor que o registro anterior deste veículo (${other.km.toLocaleString('pt-BR')} ${data.settings.distanceUnit}, ${fmtDate(other.date)}).`);if(other.date&&other.date>eventDate&&n>other.km)throw Error(`A quilometragem não pode superar o registro posterior deste veículo (${other.km.toLocaleString('pt-BR')} ${data.settings.distanceUnit}, ${fmtDate(other.date)}).`)}}return n}
function syncRetroTimeField(prefix,existingEventAt=''){const kmEl=$(prefix==='se'?'#se-km':`#${prefix}-odo`),dateEl=$(`#${prefix}-date`),vehicleEl=$(`#${prefix}-vehicle`),wrap=$(`#${prefix}-time-wrap`),timeEl=$(`#${prefix}-time`);if(!kmEl||!dateEl||!wrap||!timeEl)return;const vehicleId=vehicleEl?.value||activeVehicle()?.id;const km=Number(kmEl.value);const planned=prefix==='f'&&$('#f-status')?.value==='planned';const retro=!planned&&kmEl.value!==''&&Number.isFinite(km)&&km>0&&km<latestOdometerValue(vehicleId,prefix==='se'?document.querySelector('#serviceExecutionForm')?.dataset?.id:null);wrap.classList.toggle('hidden',!retro);timeEl.required=retro;if(retro&&!timeEl.value&&existingEventAt){const d=new Date(existingEventAt);if(Number.isFinite(d.getTime()))timeEl.value=`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;}if(!retro){timeEl.required=false;if(!existingEventAt)timeEl.value=''}}
function localTimePart(value){const d=new Date(value);return Number.isFinite(d.getTime())?`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`:''}
function updateBranding(){const v=activeVehicle();const brand=$('#appBrandName'),sub=$('#appBrandSubtitle');if(brand)brand.textContent='Garagem da Família Delgado Rocha';if(sub)sub.textContent=v?`${garageLabel(v)} · ${v.name}${v.year?' · '+v.year:''}`:'Cadastre um veículo para começar';document.title=v?`Garagem da Família Delgado Rocha — ${garageLabel(v)}`:'Garagem da Família Delgado Rocha';const install=$('#installApp');if(install)install.setAttribute('aria-label','Instalar Garagem da Família Delgado Rocha')}
function renderDashboard(){const v=activeVehicle();updateBranding();$('#heroVehicle').textContent=v?.name||'Nenhum veículo ativo';$('#heroSubtitle').textContent=[v?.year,v?.color,v?.plate?`Placa ${v.plate}`:''].filter(Boolean).join(' · ')||'Cadastre ou selecione um veículo';const photo=$('.vehicle-photo');if(photo){const ph=safeImg(v?.photoDataUrl);photo.style.backgroundImage=ph?`url("${ph}")`:'';photo.style.backgroundColor=ph?'#101c2b':'';photo.setAttribute('aria-label',ph?`Foto de ${v.name}`:'Imagem ilustrativa do veículo principal')}const km=lastOdometer(v?.id);$('#heroKm').textContent=km?`${km.toLocaleString('pt-BR')} ${data.settings.distanceUnit}`:'Não informada';const mine=arr=>v?(arr||[]).filter(r=>r.vehicleId===v.id):[];const doneM=mine(data.maintenance).filter(m=>m.status!=='planned'),fuelV=mine(data.fuel),expV=mine(data.expenses);$('#heroCost').textContent=money(total(doneM)+total(fuelV)+total(expV));$('#heroCount').textContent=doneM.length+fuelV.length+expV.length;$('#statMaintenance').textContent=money(total(doneM));$('#statFuel').textContent=money(total(fuelV));$('#statExpenses').textContent=money(total(expV));const planned=mine(data.maintenance).filter(m=>m.status==='planned').length+mine(data.plannedServices).filter(m=>m.status==='pending').length;$('#statUpcoming').textContent=planned;renderMaintenanceAgenda();const rec=allRecords().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,5);$('#recentList').innerHTML=rec.length?`<div>${rec.map(r=>`<div class="setting-row"><div><strong>${esc(r.title||r.description||typeLabel(r.type))}</strong><small>${fmtDate(r.date)} · ${typeLabel(r.type)} · ${esc(vehicleName(r.vehicleId))}</small></div><strong>${money(r.cost)}</strong></div>`).join('')}</div>`:'<div class="empty"><strong>Nenhum registro ainda</strong>Adicione uma manutenção, abastecimento ou despesa para começar.</div>';const docAlerts=data.documents.filter(d=>!d.supersededBy&&documentStatus(d)==='expired').length+data.documents.filter(d=>!d.supersededBy&&documentStatus(d)==='soon').length;const n=$('#docAlertSummary');if(n){n.style.display=docAlerts?'block':'none';if(docAlerts)n.textContent=`Atenção: ${docAlerts} documento(s) vencido(s) ou próximo(s) do vencimento. Consulte Documentos.`}checkDocumentNotifications(false)}
function renderMaintenanceAgenda(){const items=[...data.maintenance.filter(m=>m.status==='planned').map(m=>({...m,planSource:'maintenance'})),...data.plannedServices.filter(p=>p.status==='pending').map(p=>({...p,title:p.title,planSource:'service'}))].map(m=>({...m,due:maintenanceDue(m,lastOdometer(m.vehicleId||activeVehicle()?.id))})).sort((a,b)=>a.due.rank-b.due.rank||(a.nextDate||'9999-12-31').localeCompare(b.nextDate||'9999-12-31')||Number(a.nextOdometer||Infinity)-Number(b.nextOdometer||Infinity)).slice(0,8);const el=$('#maintenanceAgenda');if(!el)return;if(!items.length){el.innerHTML='<div class="empty"><strong>Nenhum serviço planejado</strong>Cadastre uma manutenção planejada ou um serviço na área Planejamento e serviços.</div>';return}el.innerHTML=items.map(m=>`<div class="setting-row"><div style="min-width:0"><strong>${esc(m.title||'Manutenção')}</strong><small>${esc(vehicleName(m.vehicleId||activeVehicle()?.id))} · ${m.nextDate?'Data: '+fmtDate(m.nextDate):'Sem data prevista'} · ${Number(m.nextOdometer)>0?'Meta: '+Number(m.nextOdometer).toLocaleString('pt-BR')+' '+data.settings.distanceUnit:'Sem meta de km'}</small></div><span class="pill ${m.due.cls}">${m.due.label}</span></div>`).join('')}
function vehicleImage(v){return safeImg(v?.photoDataUrl)?`<img class="vehicle-thumb" src="${esc(safeImg(v.photoDataUrl))}" alt="Foto de ${esc(v.name)}">`:`<div class="vehicle-thumb" style="display:grid;place-items:center;font-size:30px">${ICON('car')}</div>`}
function renderVehicles(){const el=$('#vehicleList');if(!el)return;const list=data.vehicles;el.innerHTML=list.length?list.map(v=>{const n=allRecords().filter(r=>r.vehicleId===v.id).length+data.documents.filter(d=>d.vehicleId===v.id).length;const details=[v.year,v.fuelType,v.plate?'Placa '+v.plate:'',v.color].filter(Boolean).join(' · ');return `<article class="vehicle-card setting-row${v.isPrimary&&!v.archived?' is-active':''}"><div class="vehicle-row-main">${vehicleImage(v)}<div class="vehicle-info"><div class="vehicle-title"><strong>${esc(v.name||[v.make,v.model].filter(Boolean).join(' ')||'Veículo sem nome')}</strong><span class="vehicle-badges">${v.isPrimary&&!v.archived?'<span class="pill green">Principal</span>':''}${v.archived?'<span class="pill amber">Arquivado</span>':''}</span></div><p class="vehicle-details">${esc(details||'Sem detalhes adicionais')}</p><small class="vehicle-count">${n} ${n===1?'registro ou documento':'registros ou documentos'}</small>${v.archived&&v.saleInfo?saleLine(v):''}<small class="vehicle-garage-label">${esc(garageLabel(v))}</small></div></div><div class="record-actions vehicle-actions"><button class="btn small" data-edit-vehicle="${esc(v.id)}">Editar</button>${!v.archived&&!v.isPrimary?`<button class="btn small" data-primary-vehicle="${esc(v.id)}">Definir principal</button>`:''}${v.archived?`<button class="btn small" data-unarchive-vehicle="${esc(v.id)}">Reativar</button>`:`<button class="btn small" data-archive-vehicle="${esc(v.id)}">Arquivar</button>`}<details class="more-menu"><summary class="btn small" aria-label="Mais ações de ${esc(v.name||'veículo')}">${ICON('dots')}</summary><div class="more-menu-list">${v.archived?'':`<button class="btn small" data-sell-vehicle="${esc(v.id)}">Venda ou baixa</button>`}<button class="btn small danger" data-delete-vehicle="${esc(v.id)}">Excluir definitivamente…</button></div></details></div></article>`}).join(''):'<div class="empty"><strong>Nenhum veículo cadastrado</strong>Adicione um veículo para iniciar sua garagem.</div>'}
function compressImageFile(file,maxBytes=450*1024){return new Promise((resolve,reject)=>{if(!file||!file.type.startsWith('image/')){reject(Error('Selecione uma imagem válida.'));return}const fr=new FileReader();fr.onerror=()=>reject(Error('Não foi possível ler a imagem.'));fr.onload=()=>{const img=new Image();img.onerror=()=>reject(Error('A imagem não pôde ser aberta.'));img.onload=()=>{const maxDim=1400,scale=Math.min(1,maxDim/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext('2d');if(!ctx){resolve(fr.result);return}ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);let q=.82,out=c.toDataURL('image/jpeg',q);while(out.length*0.75>maxBytes&&q>.42){q-=.08;out=c.toDataURL('image/jpeg',q)}if(out.length*0.75>maxBytes&&scale>.5){const c2=document.createElement('canvas');c2.width=Math.max(1,Math.round(c.width*.72));c2.height=Math.max(1,Math.round(c.height*.72));c2.getContext('2d').drawImage(c,0,0,c2.width,c2.height);out=c2.toDataURL('image/jpeg',.62)}resolve(out)};img.src=fr.result};fr.readAsDataURL(file)})}
function openVehicleForm(id=null){const v=id?data.vehicles.find(x=>x.id===id):{};if(id&&!v)return;openModal(id?'Editar veículo':'Novo veículo',`<form id="vehicleForm"><div class="formgrid"><div class="field full form-section"><strong>Identificação</strong></div><div class="field full"><label for="v-name">Nome de exibição *</label><input id="v-name" name="name" required maxlength="100" value="${esc(v.name||'')}"></div><div class="field full form-section"><strong>Dados do carro</strong></div><div class="field"><label for="v-make">Marca</label><input id="v-make" name="make" maxlength="80" value="${esc(v.make||'')}"></div><div class="field"><label for="v-model">Modelo comercial</label><input id="v-model" name="model" maxlength="100" value="${esc(v.model||'')}"></div><div class="field"><label for="v-year">Ano</label><input id="v-year" name="year" type="number" min="1900" max="2100" value="${esc(v.year||'')}"></div><div class="field"><label for="v-plate">Placa (opcional)</label><input id="v-plate" name="plate" maxlength="10" value="${esc(v.plate||'')}"></div><div class="field"><label for="v-color">Cor</label><input id="v-color" name="color" value="${esc(v.color||'')}"></div><div class="field"><label for="v-initial-odometer">KM inicial do cadastro</label><input id="v-initial-odometer" name="initialOdometer" type="number" min="0" step="1" value="${esc(v.initialOdometer??'')}"></div><div class="field"><label for="v-fuel">Combustível</label><select id="v-fuel" name="fuelType"><option ${v.fuelType==='Flex'?'selected':''}>Flex</option><option ${v.fuelType==='Gasolina'?'selected':''}>Gasolina</option><option ${v.fuelType==='Etanol'?'selected':''}>Etanol</option><option ${v.fuelType==='Diesel'?'selected':''}>Diesel</option><option ${v.fuelType==='Outro'?'selected':''}>Outro</option></select></div><div class="field full form-section"><strong>Última troca de óleo (opcional)</strong></div><div class="field"><label for="v-last-oil-date">Última troca de óleo: data (opcional)</label><input id="v-last-oil-date" name="lastOilDate" type="date" value="${esc(v.lastOilDate||'')}"></div><div class="field"><label for="v-last-oil-km">Última troca de óleo: km (opcional)</label><input id="v-last-oil-km" name="lastOilKm" type="number" min="0" step="1" value="${esc(v.lastOilKm??'')}"></div><div class="field full"><label for="v-oil-type">Óleo utilizado (opcional)</label><input id="v-oil-type" name="oilType" maxlength="80" placeholder="ex.: Honda SAE 10W-30 API SL" value="${esc(v.oilType||'')}"></div><div class="field"><label for="v-oil-int-km">Troca de óleo: intervalo em km (opcional; vazio = referência 10.000)</label><input id="v-oil-int-km" name="oilIntervalKm" type="number" min="0" step="1" value="${esc((v.intervals||{}).oil?.km??'')}"></div><div class="field"><label for="v-oil-int-m">Troca de óleo: intervalo em meses (opcional; vazio = referência 12)</label><input id="v-oil-int-m" name="oilIntervalMonths" type="number" min="0" step="1" value="${esc((v.intervals||{}).oil?.months??'')}"></div><div class="field"><label for="v-belt-int-km">Correia dentada: intervalo em km (manual, opcional)</label><input id="v-belt-int-km" name="beltIntervalKm" type="number" min="0" step="1" value="${esc((v.intervals||{}).belt?.km??'')}"></div><div class="field"><label for="v-belt-int-m">Correia dentada: intervalo em meses (manual, opcional)</label><input id="v-belt-int-m" name="beltIntervalMonths" type="number" min="0" step="1" value="${esc((v.intervals||{}).belt?.months??'')}"></div><div class="field full form-section"><strong>Foto</strong></div><div class="field full"><label for="v-photo">Foto principal do veículo (opcional)</label><input id="v-photo" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"><small>JPG, PNG ou WEBP. A imagem será redimensionada/comprimida para reduzir o espaço ocupado.</small><div id="vehiclePhotoPreview">${safeImg(v.photoDataUrl)?`<img class="vehicle-preview" src="${esc(safeImg(v.photoDataUrl))}" alt="Foto atual do veículo">`:''}</div><button type="button" class="btn small" id="removeVehiclePhoto" ${v.photoDataUrl?'':'disabled'}>Remover foto</button></div></div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button class="btn primary">Salvar veículo</button></div></form>`);let photo=safeImg(v.photoDataUrl);$('#cancelForm').onclick=closeModal;$('#removeVehiclePhoto').onclick=()=>{photo='';$('#vehiclePhotoPreview').innerHTML='';$('#removeVehiclePhoto').disabled=true;$('#v-photo').value=''};$('#v-photo').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Formato não permitido. Use JPG, PNG ou WEBP.');photo=await compressImageFile(file,450*1024);$('#vehiclePhotoPreview').innerHTML=`<img class="vehicle-preview" src="${esc(safeImg(photo))}" alt="Prévia da foto do veículo">`;$('#removeVehiclePhoto').disabled=false;notify('Foto preparada; será salva ao gravar o veículo.')}catch(err){notify(err.message||'Não foi possível processar a foto.')}};$('#vehicleForm').onsubmit=e=>{e.preventDefault();const o=Object.fromEntries(new FormData(e.currentTarget).entries());const initialOdometer=o.initialOdometer===''?null:Number(o.initialOdometer);if(initialOdometer!==null&&(!Number.isFinite(initialOdometer)||initialOdometer<0)){notify('Informe um KM inicial válido.');return}const {oilIntervalKm,oilIntervalMonths,beltIntervalKm,beltIntervalMonths,...oRest}=o;const intervals={...((vehicleById(id)||{}).intervals||{})};const pos=x=>x===''||x==null?null:Math.max(0,Math.trunc(Number(x)));const oilKm=pos(oilIntervalKm),oilM=pos(oilIntervalMonths),beltKm=pos(beltIntervalKm),beltM=pos(beltIntervalMonths);const oldOil=((vehicleById(id)||{}).intervals||{}).oil||{};if(oilKm||oilM){const same=oldOil.confirmed&&oilKm===(Number(oldOil.km)||null)&&oilM===(Number(oldOil.months)||null);intervals.oil={km:oilKm||null,months:oilM||null,...(same?{confirmed:true}:{})}}else delete intervals.oil;if(beltKm||beltM)intervals.belt={km:beltKm||null,months:beltM||null};else delete intervals.belt;const lastOilKm=oRest.lastOilKm===''||oRest.lastOilKm==null?'':Math.max(0,Math.trunc(Number(oRest.lastOilKm)));const record={...oRest,lastOilKm,lastOilDate:oRest.lastOilDate||'',oilType:(oRest.oilType||'').trim(),intervals,year:o.year?Number(o.year):'',initialOdometer,photoDataUrl:photo,archived:!!v.archived};if(id){Object.assign(vehicleById(id),record);scheduleOilChange(vehicleById(id));if(!persist('Veículo alterado',o.name)){refreshAll();return}}else{const nv={id:uid(),...record,isPrimary:activeVehicles().length===0,createdAt:new Date().toISOString()};data.vehicles.push(nv);scheduleOilChange(nv);if(!persist('Veículo criado',o.name)){refreshAll();return}}closeModal();refreshAll();notify('Veículo salvo.')} }
function setPrimaryVehicle(id){const v=vehicleById(id);if(!v||v.archived)return;data.vehicles.forEach(x=>x.isPrimary=x.id===id);if(!persist('Veículo principal alterado',v.name)){refreshAll();return}refreshAll();notify(`Veículo principal: ${v.name}. Identificação atualizada para ${garageLabel(v)}.`)}
async function archiveVehicle(id){const v=vehicleById(id);if(!v||v.archived)return;if(!await askConfirm(`Arquivar "${v.name}"? O veículo sairá da lista ativa, mas seu histórico, documentos, foto e registros serão preservados.`))return;v.archived=true;if(v.isPrimary){v.isPrimary=false;const next=activeVehicles().find(x=>x.id!==id);if(next)next.isPrimary=true}if(!persist('Veículo arquivado',v.name)){refreshAll();return}refreshAll();notify('Veículo arquivado; histórico preservado.')}
function unarchiveVehicle(id){const v=vehicleById(id);if(!v)return;v.archived=false;if(!activeVehicle()?.isPrimary)v.isPrimary=true;if(!persist('Veículo reativado',v.name)){refreshAll();return}refreshAll();notify('Veículo reativado.')}
async function deleteVehiclePermanently(id){const v=vehicleById(id);if(!v)return;const counts={odometers:(data.odometers||[]).filter(x=>x.vehicleId===id).length,maintenance:data.maintenance.filter(x=>x.vehicleId===id).length,fuel:data.fuel.filter(x=>x.vehicleId===id).length,expenses:data.expenses.filter(x=>x.vehicleId===id).length,documents:data.documents.filter(x=>x.vehicleId===id).length,plans:data.plannedServices.filter(x=>x.vehicleId===id).length};const total=Object.values(counts).reduce((a,b)=>a+b,0);if(!await askConfirm(`EXCLUSÃO DEFINITIVA\n\nVeículo: ${v.name}\nRegistros vinculados: ${counts.maintenance} manutenções, ${counts.fuel} abastecimentos, ${counts.expenses} despesas, ${counts.documents} documentos, ${counts.odometers} leituras de odômetro e ${counts.plans} planejamentos.\n\nA operação apagará o veículo e TODOS esses dados, incluindo arquivos. Prefira arquivar se quiser preservar o histórico. Continuar?`))return;if(!await askTyped(`Confirmação final: esta exclusão não poderá ser desfeita, exceto por um backup anterior.\n\nPara confirmar, digite o nome do veículo exatamente como está cadastrado:`,v.name||'excluir'))return;data.vehicles=data.vehicles.filter(x=>x.id!==id);['maintenance','fuel','expenses','documents','plannedServices','odometers','recurring','checklist','readings','timedRuns'].forEach(k=>data[k]=(data[k]||[]).filter(x=>x.vehicleId!==id));if(v.isPrimary){const next=activeVehicles()[0];if(next)next.isPrimary=true}if(!persist('Veículo excluído definitivamente',`${v.name}; ${total} registros/documentos removidos`)){refreshAll();return}refreshAll();notify('Veículo e dados vinculados excluídos.')}
function commonFields(r={}){return `<div class="field full form-section"><strong>Quando e onde</strong></div><div class="field full"><label for="f-vehicle">Veículo *</label><select id="f-vehicle" name="vehicleId" required>${activeVehicles().map(v=>`<option value="${esc(v.id)}" ${(r.vehicleId||activeVehicle()?.id)===v.id?'selected':''}>${esc(v.name)}${v.isPrimary?' (principal)':''}</option>`).join('')}</select></div><div class="field"><label for="f-date">Data *</label><input id="f-date" name="date" type="date" required value="${esc(r.date||today())}"></div><div class="field full form-section"><strong>Quanto e quilometragem</strong></div><div class="field"><label for="f-cost">Valor (R$) *</label><input id="f-cost" name="cost" type="text" inputmode="decimal" data-decimal="1" min="0" step=".01" required value="${esc(r.cost??'')}"></div><div class="field"><label for="f-odo">Quilometragem (${esc(data.settings.distanceUnit)})</label><input id="f-odo" name="odometer" type="number" min="0" step="1" value="${esc(r.odometer??'')}"><small>Validação feita separadamente para cada veículo.</small></div><div class="field"><label for="f-notes">Observações</label><textarea id="f-notes" name="notes" rows="2">${esc(r.notes||'')}</textarea></div>`}
function openRecordForm(type,id=null){const arr=type==='maintenance'?data.maintenance:type==='fuel'?data.fuel:data.expenses;const r=id?arr.find(x=>x.id===id):{};if(id&&!r)return;if(type==='maintenance'&&id&&r.serviceExecution){openServiceExecutionForm(r,null);return}const title=type==='maintenance'?'Manutenção':type==='fuel'?'Abastecimento':'Despesa';let fields='';if(type==='maintenance')fields=`<div class="field full"><label for="f-title">Serviço *</label><input id="f-title" name="title" required maxlength="120" value="${esc(r.title||'')}"></div><div class="field"><label for="f-status">Situação</label><select id="f-status" name="status"><option value="done" ${r.status!=='planned'?'selected':''}>Realizado</option><option value="planned" ${r.status==='planned'?'selected':''}>Planejado</option></select></div><div class="field"><label for="f-shop">Oficina / fornecedor</label><input id="f-shop" name="shop" maxlength="120" value="${esc(r.shop||'')}"></div><div class="field"><label for="f-nextdate">Próxima data prevista</label><input id="f-nextdate" name="nextDate" type="date" value="${esc(r.nextDate||'')}"></div><div class="field"><label for="f-nextodo">Próxima quilometragem</label><input id="f-nextodo" name="nextOdometer" type="number" min="0" step="1" value="${esc(r.nextOdometer||'')}"></div><div class="field full"><strong>Peças trocadas nesta manutenção</strong>${SERVICE_PARTS.map(p=>`<label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" name="part" value="${p.key}" ${(r.parts||[]).includes(p.key)?'checked':''}> ${esc(p.label)} <small class="muted">— ${esc(p.ref)}</small></label>`).join('')}<small>Ao salvar, o app cria a próxima revisão de cada peça marcada, com o intervalo de referência.</small></div><div class="field hidden" id="f-time-wrap"><label for="f-time">Horário exato do serviço *</label><input id="f-time" name="eventTime" type="time" value="${esc(localTimePart(r.eventAt))}"><small>Necessário porque a quilometragem é inferior à leitura atual. O horário será comparado com todo o histórico do veículo.</small></div>${commonFields(r)}`;if(type==='fuel')fields=`<div class="field full form-section"><strong>Combustível</strong></div>${fuelKindField(r)}<div class="field"><label for="f-station">Posto (opcional)</label><input id="f-station" name="station" maxlength="80" value="${esc(r.station||'')}"></div><div class="field"><label for="f-price">Preço do litro (R$)</label><input id="f-price" name="unitPrice" type="text" inputmode="decimal" data-decimal="1" min="0" step="0.001" value="${esc(r.unitPrice??'')}"><small>Com o preço e o valor total, os litros são calculados.</small></div><div class="field"><label for="f-liters">Litros</label><input id="f-liters" name="liters" type="text" inputmode="decimal" data-decimal="1" min="0" step=".001" value="${esc(r.liters??'')}"></div><div class="field"><label for="f-full">Abastecimento com tanque cheio?</label><select id="f-full" name="fullTank"><option value="no">Não informado / parcial</option><option value="yes" ${r.fullTank?'selected':''}>Sim, tanque cheio</option></select></div>${commonFields(r)}`;if(type==='expense')fields=`<div class="field full"><label for="f-title">Descrição *</label><input id="f-title" name="title" required maxlength="120" value="${esc(r.title||'')}"></div><div class="field"><label for="f-category">Categoria *</label><select id="f-category" name="category">${data.settings.categories.map(c=>`<option ${r.category===c?'selected':''} value="${esc(c)}">${esc(c)}</option>`).join('')}</select></div>${commonFields(r)}`;openModal(`${id?'Editar':'Registrar'} ${title.toLowerCase()}`,`<form id="recordForm" data-type="${type}" data-id="${esc(id||'')}"><div class="formgrid">${fields}</div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button type="submit" class="btn primary">Salvar registro</button></div></form>`);$('#cancelForm').onclick=closeModal;if(type==='maintenance'){const updateRetro=()=>syncRetroTimeField('f',r.eventAt||'');['#f-odo','#f-date','#f-vehicle','#f-status'].forEach(sel=>$(sel)?.addEventListener('input',updateRetro));$('#f-vehicle')?.addEventListener('change',updateRetro);$('#f-status')?.addEventListener('change',updateRetro);updateRetro()}$('#recordForm').onsubmit=e=>{e.preventDefault();const fd=new FormData(e.currentTarget),obj=Object.fromEntries(fd.entries());if(type==='maintenance')obj.parts=fd.getAll('part');try{obj.vehicleId=obj.vehicleId||activeVehicle()?.id;if(!vehicleById(obj.vehicleId)||vehicleById(obj.vehicleId).archived)throw Error('Selecione um veículo ativo.');const plannedMaintenance=type==='maintenance'&&obj.status==='planned';obj.odometer=validateOdometer(obj.odometer,id,obj.date,obj.vehicleId,type==='maintenance'&&!plannedMaintenance?obj.eventTime:'',plannedMaintenance,type==='maintenance'&&!plannedMaintenance);if(type==='maintenance'){obj.eventAt=!plannedMaintenance&&obj.odometer?localDateTimeIso(obj.date,obj.eventTime||'12:00'):'';delete obj.eventTime}obj.cost=Number(obj.cost);if(!Number.isFinite(obj.cost)||obj.cost<0)throw Error('Informe um valor válido.');if(type==='maintenance'){obj.status=obj.status==='planned'?'planned':'done';obj.nextOdometer=obj.nextOdometer?Number(obj.nextOdometer):'';obj.executor=r.executor||'Oficina';}if(type==='fuel'){obj.liters=obj.liters?Number(obj.liters):'';obj.unitPrice=obj.unitPrice?Number(obj.unitPrice):'';if(obj.liters!==''&&!(obj.liters>0))throw Error('Informe litros maiores que zero.');if(obj.unitPrice!==''&&!(obj.unitPrice>0))throw Error('Informe um preço do litro maior que zero.');obj.fullTank=obj.fullTank==='yes'}if(type==='expense'&&!obj.category)throw Error('Selecione uma categoria.');if(type==='maintenance'&&obj.status!=='planned')applyPartSchedules(obj,id);const now=new Date().toISOString();if(id){const idx=arr.findIndex(x=>x.id===id),previous=arr[idx];const changed=Object.keys(obj).filter(k=>JSON.stringify(previous[k]??'')!==JSON.stringify(obj[k]??''));arr[idx]={...previous,...obj,updatedAt:now};if(!persist('Registro alterado',`${title}: ${obj.title||obj.date}; campos: ${changed.join(', ')||'nenhum'}`)){refreshAll();return}}else{arr.push({id:uid(),...obj,createdAt:now,updatedAt:now});if(!persist('Registro criado',`${title}: ${obj.title||obj.date}`)){refreshAll();return}}closeModal();refreshAll();notify(`${title} salvo e gravado localmente.`)}catch(err){notify(err.message||'Não foi possível salvar.')}}}
function renderMaintenance(){const q=($('#maintenanceSearch')?.value||'').toLowerCase(),f=$('#maintenanceFilter')?.value||'all';const rows=[...data.maintenance].filter(r=>(f==='all'||r.status===f)&&[r.title,r.shop,r.notes,vehicleName(r.vehicleId)].join(' ').toLowerCase().includes(q)).sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(r=>`<tr><td><strong>${esc(r.title)}</strong><br><small class="muted">${esc(vehicleName(r.vehicleId))} · ${esc(r.shop||r.executor||'Sem oficina')}</small></td><td>${fmtDate(r.date)}</td><td>${r.odometer?Number(r.odometer).toLocaleString('pt-BR')+' '+data.settings.distanceUnit:'—'}</td><td>${money(r.cost)}</td><td>${r.nextDate?fmtDate(r.nextDate):''}${r.nextDate&&Number(r.nextOdometer)>0?' · ':''}${Number(r.nextOdometer)>0?Number(r.nextOdometer).toLocaleString('pt-BR')+' '+data.settings.distanceUnit:''}${!r.nextDate&&!(Number(r.nextOdometer)>0)?'—':''}</td><td><span class="pill ${r.status==='planned'?'amber':'green'}">${r.status==='planned'?'Planejado':'Realizado'}</span></td><td><div class="record-actions"><button class="btn small" data-edit="maintenance:${esc(r.id)}">Editar</button><button class="btn small" data-attachments="maintenance:${esc(r.id)}">Comprovantes ${r.attachments?.length?'('+r.attachments.length+')':''}</button><button class="btn small danger" data-delete="maintenance:${esc(r.id)}">Excluir</button></div></td></tr>`);$('#maintenanceList').innerHTML=tableOrEmpty(rows,['Serviço / veículo','Data','Quilometragem','Custo','Próxima previsão','Status','Ações'],'Nenhuma manutenção registrada','Cadastre um serviço realizado ou planeje o próximo.')}
function fuelMetrics(vehicleId=activeVehicle()?.id){const entries=[...data.fuel].filter(r=>r.vehicleId===vehicleId&&r.date).sort((a,b)=>(a.odometer?Number(a.odometer):Infinity)-(b.odometer?Number(b.odometer):Infinity)||a.date.localeCompare(b.date));const valid=entries.filter(r=>Number(r.odometer)>0&&Number(r.liters)>0),full=valid.filter(r=>r.fullTank),intervals=[];for(let i=1;i<full.length;i++){const prev=full[i-1],cur=full[i],distance=Number(cur.odometer)-Number(prev.odometer),between=valid.filter(r=>Number(r.odometer)>Number(prev.odometer)&&Number(r.odometer)<=Number(cur.odometer)),liters=between.reduce((sum,r)=>sum+Number(r.liters||0),0),cost=between.reduce((sum,r)=>sum+Number(r.cost||0),0);if(distance>0&&liters>0)intervals.push({distance,liters,cost,consumption:distance/liters,costKm:cost/distance})}const sumD=intervals.reduce((s,x)=>s+x.distance,0),sumL=intervals.reduce((s,x)=>s+x.liters,0),sumC=intervals.reduce((s,x)=>s+x.cost,0),avg=sumL>0?sumD/sumL:null,kmCost=sumD>0?sumC/sumD:null,withLiters=valid.filter(r=>Number(r.cost)>=0),litersTotal=withLiters.reduce((s,r)=>s+Number(r.liters),0),costTotal=withLiters.reduce((s,r)=>s+Number(r.cost),0);return {intervals,avg,kmCost,literPrice:litersTotal>0?costTotal/litersTotal:null,totalCost:total(entries)}}
function renderFuel(){const fq=($('#fuelSearch')?.value||'').trim().toLowerCase();const rows=[...data.fuel].sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(r=>`<tr><td>${esc(vehicleName(r.vehicleId))}</td><td>${fmtDate(r.date)}</td><td>${r.odometer?Number(r.odometer).toLocaleString('pt-BR')+' '+data.settings.distanceUnit:'—'}</td><td>${r.liters?Number(r.liters).toLocaleString('pt-BR')+' L':'—'}</td><td>${esc(r.station||'—')}</td><td>${Number(r.unitPrice)>0?money(r.unitPrice)+'/L':'—'}</td><td>${r.fullTank?'<span class="pill green">Sim</span>':'Não informado'}</td><td>${money(r.cost)}</td><td><div class="record-actions"><button class="btn small" data-edit="fuel:${esc(r.id)}">Editar</button><button class="btn small" data-attachments="fuel:${esc(r.id)}">Anexos ${r.attachments?.length?'('+r.attachments.length+')':''}</button><button class="btn small danger" data-delete="fuel:${esc(r.id)}">Excluir</button></div></td></tr>`).filter(h=>!fq||h.replace(/<[^>]*>/g,' ').toLowerCase().includes(fq));$('#fuelList').innerHTML=tableOrEmpty(rows,['Veículo','Data','Quilometragem','Litros','Posto','Preço/L','Tanque cheio','Valor','Ações'],'Nenhum abastecimento registrado','Registre um abastecimento para iniciar o histórico.');const m=fuelMetrics();$('#fuelAvg').textContent=m.avg===null?'—':m.avg.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2})+' km/L';$('#fuelKmCost').textContent=m.kmCost===null?'—':money(m.kmCost)+'/km';$('#fuelLiterCost').textContent=m.literPrice===null?'—':money(m.literPrice)+'/L';$('#fuelTotalCost').textContent=money(total(data.fuel.filter(r=>r.vehicleId===activeVehicle()?.id)));$('#fuelAnalysis').textContent=m.intervals.length?`${m.intervals.length} intervalo(s) válido(s) para ${vehicleName(activeVehicle()?.id)}. Média: ${m.avg.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2})} km/L; custo/km ${money(m.kmCost)}.`:`Sem dados suficientes para estimar o consumo de ${vehicleName(activeVehicle()?.id)}.`}
function renderExpenses(){const q=($('#expenseSearch')?.value||'').toLowerCase(),f=$('#expenseCategoryFilter')?.value||'all',cats=[...new Set(data.settings.categories)];$('#expenseCategoryFilter').innerHTML='<option value="all">Todas as categorias</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');$('#expenseCategoryFilter').value=cats.includes(f)?f:'all';const rows=[...data.expenses].filter(r=>(f==='all'||r.category===f)&&[r.title,r.category,r.notes,vehicleName(r.vehicleId)].join(' ').toLowerCase().includes(q)).sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(r=>`<tr><td><strong>${esc(r.title)}</strong><br><small class="muted">${esc(vehicleName(r.vehicleId))}</small></td><td>${esc(r.category)}</td><td>${fmtDate(r.date)}</td><td>${r.odometer?Number(r.odometer).toLocaleString('pt-BR')+' '+data.settings.distanceUnit:'—'}</td><td>${money(r.cost)}</td><td><div class="record-actions"><button class="btn small" data-edit="expenses:${esc(r.id)}">Editar</button><button class="btn small" data-attachments="expenses:${esc(r.id)}">Anexos ${r.attachments?.length?'('+r.attachments.length+')':''}</button><button class="btn small danger" data-delete="expenses:${esc(r.id)}">Excluir</button></div></td></tr>`);$('#expenseList').innerHTML=tableOrEmpty(rows,['Despesa / veículo','Categoria','Data','Quilometragem','Valor','Ações'],'Nenhuma despesa registrada','Cadastre pedágios, seguro, estacionamento ou outros gastos.')}
function renderHistory(){const q=($('#historySearch')?.value||'').toLowerCase(),f=$('#historyType')?.value||'all';let items=allRecords().map(r=>({...r,at:r.updatedAt||r.createdAt||r.date||''}));if(f==='audit')items=data.audit.map(a=>({...a,type:'audit',title:a.action,notes:a.details,date:(a.at||'').slice(0,10)}));else if(f!=='all')items=items.filter(r=>r.type===f);items=items.filter(r=>[r.title,r.description,r.notes,r.action,r.details,vehicleName(r.vehicleId)].join(' ').toLowerCase().includes(q)).sort((a,b)=>(b.at||b.date||'').localeCompare(a.at||a.date||''));const rows=items.map(r=>`<tr><td>${fmtDate(r.date||(r.at||'').slice(0,10))}</td><td><span class="pill">${typeLabel(r.type)}</span></td><td><strong>${esc(r.title||r.action||r.description||'Registro')}</strong><br><small class="muted">${esc(r.type==='audit'?(r.details||''):vehicleName(r.vehicleId)+' · '+(r.notes||''))}</small></td><td>${r.cost!==undefined?money(r.cost):'—'}</td><td>${r.type==='audit'?esc(r.user||'Usuário local'):`<button class="btn small" data-edit="${r.type==='maintenance'?'maintenance':r.type==='fuel'?'fuel':'expenses'}:${esc(r.id)}">Abrir</button>`}</td></tr>`);$('#historyList').innerHTML=tableOrEmpty(rows,['Data','Tipo','Descrição / veículo','Valor','Detalhe'],'Nenhum item encontrado','Os registros aparecerão aqui conforme forem adicionados.')}


function documentStatus(d){if(d.supersededBy)return 'renewed';if(!d.expiresOn)return 'none';const now=today(),days=Math.ceil((new Date(d.expiresOn+'T00:00:00')-new Date(now+'T00:00:00'))/86400000);if(days<0)return 'expired';const alerts=Array.isArray(d.alertDays)?d.alertDays:[30,7,0];const threshold=alerts.length?Math.max(...alerts.map(Number).filter(n=>Number.isFinite(n)&&n>=0)):30;return days<=threshold?'soon':'valid'}
function documentStatusLabel(s){return ({valid:'Vigente',soon:'Próximo do vencimento',expired:'Vencido',none:'Sem vencimento',renewed:'Renovado/substituído'})[s]||s}
function documentPill(s){return s==='expired'?'red':s==='soon'?'amber':s==='valid'?'green':''}
function renderDocuments(){const search=($('#documentSearch')?.value||'').toLowerCase(),vf=$('#documentVehicleFilter')?.value||'all',sf=$('#documentStatusFilter')?.value||'all',cf=$('#documentCategoryFilter')?.value||'all';const vfEl=$('#documentVehicleFilter'),cfEl=$('#documentCategoryFilter');if(vfEl){vfEl.innerHTML='<option value="all">Todos os veículos</option>'+data.vehicles.map(v=>`<option value="${esc(v.id)}">${esc(v.name)}${v.archived?' (arquivado)':''}</option>`).join('');vfEl.value=[...vfEl.options].some(o=>o.value===vf)?vf:'all'}const cats=[...new Set([...data.settings.documentCategories,...data.documents.map(d=>d.category).filter(Boolean)])];if(cfEl){cfEl.innerHTML='<option value="all">Todas as categorias</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');cfEl.value=cats.includes(cf)?cf:'all'}const docs=data.documents.filter(d=>(vf==='all'||d.vehicleId===vf)&&(cf==='all'||d.category===cf)&&[d.title,d.category,d.issuer,d.reference,d.notes,vehicleName(d.vehicleId)].join(' ').toLowerCase().includes(search));const statuses=data.documents.filter(d=>!d.supersededBy).map(documentStatus);$('#docCountValid').textContent=statuses.filter(s=>s==='valid').length;$('#docCountSoon').textContent=statuses.filter(s=>s==='soon').length;$('#docCountExpired').textContent=statuses.filter(s=>s==='expired').length;$('#docCountAll').textContent=data.documents.length;const filtered=docs.filter(d=>sf==='all'||documentStatus(d)===sf).sort((a,b)=>(a.expiresOn||'9999-12-31').localeCompare(b.expiresOn||'9999-12-31'));$('#documentList').innerHTML=filtered.length?filtered.map(d=>{const st=documentStatus(d);return `<div class="setting-row"><div style="display:flex;gap:12px;align-items:center;min-width:0">${d.mime?.startsWith('image/')&&safeFile(d.dataUrl)?`<img class="vehicle-thumb" src="${esc(safeFile(d.dataUrl))}" alt="Prévia do documento">`:`<div class="vehicle-thumb" style="display:grid;place-items:center;font-size:30px">${ICON('file')}</div>`}<div style="min-width:0"><strong>${esc(d.title)}</strong><small>${esc(vehicleName(d.vehicleId))} · ${esc(d.category)} · ${esc(d.name||'Arquivo')}</small><small>${d.issuedOn?'Emissão: '+fmtDate(d.issuedOn)+' · ':''}${d.expiresOn?'Vencimento: '+fmtDate(d.expiresOn):'Sem vencimento aplicável'}</small>${d.issuer?`<small>Emissor: ${esc(d.issuer)}</small>`:''}${d.notes?`<small>${esc(d.notes)}</small>`:''}<div class="status-line"><span class="pill ${documentPill(st)}">${documentStatusLabel(st)}</span>${d.previousVersionId?'<span class="pill">Nova versão</span>':''}</div></div></div><div class="doc-actions"><button class="btn small" data-document-open="${esc(d.id)}">Abrir</button><button class="btn small" data-document-download="${esc(d.id)}">Baixar</button><button class="btn small" data-document-share="${esc(d.id)}">Compartilhar</button><button class="btn small" data-document-edit="${esc(d.id)}">Editar</button>${!d.supersededBy?`<button class="btn small" data-document-renew="${esc(d.id)}">Registrar renovação</button>`:''}<button class="btn small danger" data-document-delete="${esc(d.id)}">Excluir</button></div></div>`}).join(''):'<div class="empty"><strong>Nenhum documento encontrado</strong>Cadastre um documento ou altere os filtros.</div>'}
function openDocumentForm(id=null,renewFrom=null){const old=id?data.documents.find(x=>x.id===id):null,previous=renewFrom?data.documents.find(x=>x.id===renewFrom):null,doc=old||previous||{};const cats=[...new Set([...data.settings.documentCategories,...data.documents.map(d=>d.category).filter(Boolean)])];const title=renewFrom?'Registrar renovação':id?'Editar documento':'Novo documento';openModal(title,`<form id="documentForm"><div class="formgrid"><div class="field full form-section"><strong>Identificação</strong></div><div class="field full"><label for="d-title">Nome do documento *</label><input id="d-title" name="title" required maxlength="120" value="${esc(doc.title||'')}"></div><div class="field"><label for="d-vehicle">Veículo *</label><select id="d-vehicle" name="vehicleId" required>${data.vehicles.map(v=>`<option value="${esc(v.id)}" ${(doc.vehicleId||activeVehicle()?.id)===v.id?'selected':''}>${esc(v.name)}${v.archived?' (arquivado)':''}</option>`).join('')}</select></div><div class="field"><label for="d-category">Categoria *</label><select id="d-category" name="category">${cats.map(c=>`<option value="${esc(c)}" ${doc.category===c?'selected':''}>${esc(c)}</option>`).join('')}<option value="__custom">Criar categoria personalizada…</option></select></div><div class="field hidden" id="d-custom-wrap"><label for="d-custom">Nova categoria</label><input id="d-custom" maxlength="60"></div><div class="field full form-section"><strong>Datas e emissor</strong></div><div class="field"><label for="d-issued">Data de emissão</label><input id="d-issued" name="issuedOn" type="date" value="${esc(renewFrom?today():doc.issuedOn||'')}"></div><div class="field"><label for="d-expires">Data de vencimento</label><input id="d-expires" name="expiresOn" type="date" value="${esc(renewFrom?'':doc.expiresOn||'')}"><small>Deixe em branco quando o documento não tiver vencimento aplicável.</small></div><div class="field"><label for="d-issuer">Órgão/empresa emissora</label><input id="d-issuer" name="issuer" maxlength="120" value="${esc(doc.issuer||'')}"></div><div class="field"><label for="d-reference">Número de referência (opcional)</label><input id="d-reference" name="reference" maxlength="100" value="${esc(doc.reference||'')}"></div><div class="field full form-section"><strong>Arquivo e observações</strong></div><div class="field full"><label for="d-file">Arquivo PDF ou imagem ${old&&old.dataUrl?'(selecione apenas para substituir)':'*'}</label><input id="d-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" ${old&&old.dataUrl?'':'required'}><small>PDF até 1,5 MB. Fotos (JPG, PNG ou WEBP) são comprimidas automaticamente; pode usar a foto da câmera do celular.</small><div id="d-file-status">${doc.dataUrl?`Arquivo atual: ${esc(doc.name||'Documento anexado')} (${formatBytes(doc.size||0)}).`:''}</div></div><div class="field full"><label for="d-notes">Observações</label><textarea id="d-notes" name="notes" rows="2">${esc(doc.notes||'')}</textarea></div><div class="field full"><label>Alertas antes do vencimento</label><div class="checkline"><label><input type="checkbox" name="alerts" value="90" ${(doc.alertDays||data.settings.documentAlertDays||[90,60,30,7,0]).includes(90)?'checked':''}>90 dias</label><label><input type="checkbox" name="alerts" value="60" ${(doc.alertDays||data.settings.documentAlertDays||[90,60,30,7,0]).includes(60)?'checked':''}>60 dias</label><label><input type="checkbox" name="alerts" value="30" ${(doc.alertDays||data.settings.documentAlertDays||[90,60,30,7,0]).includes(30)?'checked':''}>30 dias</label><label><input type="checkbox" name="alerts" value="7" ${(doc.alertDays||data.settings.documentAlertDays||[90,60,30,7,0]).includes(7)?'checked':''}>7 dias</label><label><input type="checkbox" name="alerts" value="0" ${(doc.alertDays||data.settings.documentAlertDays||[90,60,30,7,0]).includes(0)?'checked':''}>No vencimento</label></div></div></div><div class="notice info">Os alertas são calculados pela data informada. Para documentos oficiais, confirme o prazo no órgão emissor; o aplicativo não consulta automaticamente os sistemas governamentais.</div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button class="btn primary" type="submit">${renewFrom?'Salvar renovação':id?'Salvar alterações':'Cadastrar documento'}</button></div></form>`);$('#cancelForm').onclick=closeModal;$('#d-category').onchange=e=>$('#d-custom-wrap').classList.toggle('hidden',e.target.value!=='__custom');$('#d-file').onchange=()=>{const f=$('#d-file').files[0];$('#d-file-status').textContent=f?`${f.name} · ${formatBytes(f.size)}`:(doc.dataUrl?`Arquivo atual: ${doc.name}`:'')};$('#documentForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),o=Object.fromEntries(fd.entries()),file=$('#d-file').files[0];try{let category=$('#d-category').value;if(category==='__custom'){category=$('#d-custom').value.trim();if(!category)throw Error('Informe o nome da categoria personalizada.');if(!data.settings.documentCategories.includes(category))data.settings.documentCategories.push(category)}let dataUrl=old?.dataUrl||'',mime=old?.mime||'',name=old?.name||'',size=old?.size||0;if(file){if(file.type==='application/pdf'&&file.size>1.5*1024*1024)throw Error('O PDF excede 1,5 MB. Comprima o PDF antes de anexar.');if(file.size>25*1024*1024)throw Error('A imagem excede 25 MB.');if(file.type==='application/pdf'){const r=await fileToDataURL(file);dataUrl=r;mime=file.type;name=file.name;size=file.size}else if(['image/jpeg','image/png','image/webp'].includes(file.type)){dataUrl=await compressImageFile(file,900*1024);mime='image/jpeg';name=file.name;size=Math.round(dataUrl.length*.75)}else throw Error('Formato não permitido. Use PDF, JPG, PNG ou WEBP.')}if(!dataUrl)throw Error('Selecione um arquivo válido.');if(o.issuedOn&&o.expiresOn&&o.expiresOn<o.issuedOn)throw Error('O vencimento não pode anteceder a emissão.');const alerts=Array.from(form.querySelectorAll('input[name="alerts"]:checked')).map(x=>Number(x.value));const record={id:old?.id||uid(),title:o.title.trim(),vehicleId:o.vehicleId,category,issuedOn:o.issuedOn||'',expiresOn:o.expiresOn||'',issuer:o.issuer.trim(),reference:o.reference.trim(),notes:o.notes.trim(),name,mime,size,dataUrl,alertDays:alerts,createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),previousVersionId:renewFrom?previous.id:(old?.previousVersionId||''),supersededBy:old?.supersededBy||''};if(renewFrom){record.id=uid();record.createdAt=new Date().toISOString();record.previousVersionId=previous.id;record.supersededBy='';previous.supersededBy=record.id;record.version=(Number(previous.version)||1)+1;record.title=previous.title;record.category=category||previous.category}if(id){data.documents[data.documents.findIndex(x=>x.id===id)]=record}else data.documents.push(record);if(!persist(renewFrom?'Documento renovado':id?'Documento alterado':'Documento cadastrado',`${record.title} · ${vehicleName(record.vehicleId)}`)){refreshAll();return}closeModal();refreshAll();notify(renewFrom?'Renovação registrada; versão anterior preservada.':'Documento salvo.')}catch(err){notify(err.message||'Não foi possível salvar o documento.')}}}
function fileToDataURL(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>typeof r.result==='string'?resolve(r.result):reject(Error('Falha ao ler arquivo.'));r.onerror=()=>reject(Error('Falha ao ler arquivo.'));r.readAsDataURL(file)})}
function openDocument(id){const d=data.documents.find(x=>x.id===id);if(!d||!safeFile(d.dataUrl)){notify('Arquivo documental não encontrado.');return}const w=window.open();if(!w){notify('O navegador bloqueou a abertura. Permita pop-ups para abrir o documento.');return}if(/^data:application\/pdf/.test(d.dataUrl)){const u=dataUrlToObjectUrl(d.dataUrl);w.location.href=u;setTimeout(()=>URL.revokeObjectURL(u),120000)}else{w.document.write(`<title>${esc(d.title)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><img class="doc-preview" src="${esc(safeFile(d.dataUrl))}" alt="${esc(d.title)}" style="max-width:100%;height:auto">`);w.document.close()}}
async function deleteDocument(id){const d=data.documents.find(x=>x.id===id);if(!d)return;if(!await askConfirm(`Excluir o documento "${d.title}" e seu arquivo? Se houver uma versão anterior ou posterior, ela será preservada.`))return;data.documents=data.documents.filter(x=>x.id!==id);if(d.previousVersionId){const prev=data.documents.find(x=>x.id===d.previousVersionId);if(prev&&prev.supersededBy===id)prev.supersededBy=''}if(d.supersededBy){const next=data.documents.find(x=>x.id===d.supersededBy);if(next)next.previousVersionId=''}if(!persist('Documento excluído',d.title)){refreshAll();return}refreshAll();notify('Documento excluído.')}
function checkDocumentNotifications(request=false){if(!Array.isArray(data.documents))return;const now=today();if(request&&'Notification'in window){Notification.requestPermission().then(p=>notify(p==='granted'?'Notificações autorizadas. Os avisos serão verificados quando o aplicativo estiver aberto.':'Permissão de notificação não concedida. Os avisos internos continuarão disponíveis.'));return}if(!('Notification'in window)||Notification.permission!=='granted')return;let changed=false;data.documents.forEach(d=>{if(d.supersededBy||!d.expiresOn)return;const days=Math.ceil((new Date(d.expiresOn+'T00:00:00')-new Date(now+'T00:00:00'))/86400000);const alerts=(Array.isArray(d.alertDays)?d.alertDays:[30,7,0]).map(Number).filter(n=>Number.isFinite(n)&&n>=0);const crossed=alerts.filter(a=>days>=0&&days<=a).sort((a,b)=>a-b)[0];if(crossed!==undefined){const key=`${d.id}:${d.expiresOn}:${crossed}`;data.settings._documentNotified=data.settings._documentNotified||{};if(data.settings._documentNotified[key])return;data.settings._documentNotified[key]=true;changed=true;showAppNotification(`Documento: ${d.title}`,{body:`${vehicleName(d.vehicleId)} · ${days===0?'vence hoje':'vence em '+days+' dia(s)'}`,tag:key,icon:'icon-192.png'}).catch(()=>{delete data.settings._documentNotified[key];saveQuiet()})}});if(changed)saveQuiet()}
// No Android, new Notification() lança "Illegal constructor": é obrigatório usar o service worker.
async function showAppNotification(title,opts){if('serviceWorker'in navigator){const reg=await navigator.serviceWorker.getRegistration();if(reg&&typeof reg.showNotification==='function'){await reg.showNotification(title,opts);return}}new Notification(title,opts)}
function renderServices(){const pl=$('#plannedServiceList'),ex=$('#executedServiceList');if(!pl||!ex)return;const plans=[...data.plannedServices].sort((a,b)=>({urgent:0,high:1,normal:2,low:3}[a.priority]??2)-({urgent:0,high:1,normal:2,low:3}[b.priority]??2)||(a.nextDate||'9999-12-31').localeCompare(b.nextDate||'9999-12-31'));pl.innerHTML=plans.length?plans.map(p=>`<div class="setting-row"><div style="min-width:0"><strong>${esc(p.title)} ${p.status==='completed'?'<span class="pill green">Concluído</span>':`<span class="pill ${p.priority==='urgent'?'red':p.priority==='high'?'amber':''}">${esc(({low:'Baixa',normal:'Normal',high:'Alta',urgent:'Urgente'})[p.priority]||'Normal')}</span>`}</strong><small>${esc(vehicleName(p.vehicleId))} · ${p.nextDate?'Prazo: '+fmtDate(p.nextDate):'Sem data'} · ${Number(p.nextOdometer)>0?'Meta: '+Number(p.nextOdometer).toLocaleString('pt-BR')+' km':'Sem meta de km'}</small>${p.description?`<small>${esc(p.description)}</small>`:''}${p.reason?`<small>Motivo: ${esc(p.reason)}</small>`:''}${p.estimatedCost!==''&&p.estimatedCost!=null?`<small>Custo estimado: ${money(p.estimatedCost)}</small>`:''}</div><div class="record-actions">${p.status==='pending'?`<button class="btn small primary" data-service-execute="${esc(p.id)}">Concluir / executar</button><button class="btn small" data-service-edit="${esc(p.id)}">Editar</button>`:`<button class="btn small" data-service-edit="${esc(p.id)}">Detalhes</button>`}<button class="btn small danger" data-service-delete="${esc(p.id)}">Excluir</button></div></div>`).join(''):'<div class="empty"><strong>Nenhum serviço planejado</strong>Registre uma necessidade identificada por você, mesmo que o aplicativo não a tenha sugerido.</div>';const executions=data.maintenance.filter(m=>m.serviceExecution===true||m.materials?.length||m.plannedServiceId).sort((a,b)=>(b.date||'').localeCompare(a.date||''));ex.innerHTML=executions.length?tableOrEmpty(executions.map(m=>`<tr><td><strong>${esc(m.title)}</strong><br><small class="muted">${esc(vehicleName(m.vehicleId))}</small></td><td>${fmtDate(m.date)}</td><td>${esc(m.executor||'Não informado')}</td><td>${money(m.cost)}</td><td>${esc(m.shop||'—')}</td><td><div class="record-actions"><button class="btn small" data-edit="maintenance:${esc(m.id)}">Editar</button><button class="btn small" data-attachments="maintenance:${esc(m.id)}">Comprovantes</button></div></td></tr>`),['Serviço / veículo','Data','Executor','Custo total','Oficina / fornecedor','Ações'],'',''):'<div class="empty"><strong>Nenhum serviço próprio/terceiro registrado ainda</strong>Use “Registrar execução” para documentar uma tarefa realizada pelo proprietário, oficina ou terceiro.</div>'}
function openServicePlanForm(id=null){const p=id?data.plannedServices.find(x=>x.id===id):{};if(id&&!p)return;const vId=p.vehicleId||activeVehicle()?.id;openModal(id?'Editar planejamento':'Planejar serviço',`<form id="servicePlanForm"><div class="formgrid"><div class="field full"><label for="sp-title">Serviço identificado *</label><input id="sp-title" name="title" required maxlength="120" value="${esc(p.title||'')}"></div><div class="field"><label for="sp-vehicle">Veículo *</label><select id="sp-vehicle" name="vehicleId" required>${activeVehicles().map(v=>`<option value="${esc(v.id)}" ${v.id===vId?'selected':''}>${esc(v.name)}</option>`).join('')}</select></div><div class="field"><label for="sp-priority">Prioridade *</label><select id="sp-priority" name="priority">${[['low','Baixa'],['normal','Normal'],['high','Alta'],['urgent','Urgente']].map(([v,l])=>`<option value="${v}" ${(p.priority||'normal')===v?'selected':''}>${l}</option>`).join('')}</select></div><div class="field"><label for="sp-date">Data-alvo</label><input id="sp-date" name="nextDate" type="date" value="${esc(p.nextDate||'')}"></div><div class="field"><label for="sp-km">Quilometragem-alvo</label><input id="sp-km" name="nextOdometer" type="number" min="0" step="1" value="${esc(p.nextOdometer||'')}"></div><div class="field"><label for="sp-cost">Custo estimado (R$)</label><input id="sp-cost" name="estimatedCost" type="text" inputmode="decimal" data-decimal="1" min="0" step=".01" value="${esc(p.estimatedCost??'')}"></div><div class="field"><label for="sp-type">Tipo</label><select id="sp-type" name="serviceType"><option value="preventive" ${p.serviceType==='preventive'?'selected':''}>Preventivo</option><option value="corrective" ${p.serviceType==='corrective'?'selected':''}>Corretivo</option><option value="inspection" ${p.serviceType==='inspection'?'selected':''}>Inspeção</option><option value="fluid-topup" ${p.serviceType==='fluid-topup'?'selected':''}>Reposição de fluido</option><option value="other" ${p.serviceType==='other'?'selected':''}>Outro</option></select></div><div class="field full"><label for="sp-description">Descrição</label><textarea id="sp-description" name="description" rows="2">${esc(p.description||'')}</textarea></div><div class="field full"><label for="sp-reason">Motivo / observação</label><textarea id="sp-reason" name="reason" rows="2">${esc(p.reason||'')}</textarea></div></div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button class="btn primary">Salvar planejamento</button></div></form>`);$('#cancelForm').onclick=closeModal;$('#servicePlanForm').onsubmit=e=>{e.preventDefault();const o=Object.fromEntries(new FormData(e.currentTarget).entries());o.estimatedCost=o.estimatedCost===''?'':Number(o.estimatedCost);o.nextOdometer=o.nextOdometer===''?'':Number(o.nextOdometer);const record={...p,...o,id:p.id||uid(),status:p.status||'pending',createdAt:p.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};if(id)data.plannedServices[data.plannedServices.findIndex(x=>x.id===id)]=record;else data.plannedServices.push(record);if(!persist(id?'Planejamento alterado':'Serviço planejado',record.title)){refreshAll();return}closeModal();refreshAll();notify('Planejamento salvo.')}}
function executePlannedService(planId=null){const p=planId?data.plannedServices.find(x=>x.id===planId):null;if(planId&&(!p||p.status!=='pending'))return;openServiceExecutionForm(null,p)}
function openServiceExecutionForm(existing=null,plan=null){const r=existing||{},vehicleId=plan?.vehicleId||r.vehicleId||activeVehicle()?.id;openModal(existing?'Editar serviço executado':plan?'Registrar execução do planejamento':'Registrar serviço executado',`<form id="serviceExecutionForm"><div class="formgrid"><div class="field full"><label for="se-title">Serviço realizado *</label><input id="se-title" name="title" required maxlength="120" value="${esc(r.title||plan?.title||'')}"></div><div class="field"><label for="se-vehicle">Veículo *</label><select id="se-vehicle" name="vehicleId" required>${activeVehicles().map(v=>`<option value="${esc(v.id)}" ${v.id===vehicleId?'selected':''}>${esc(v.name)}</option>`).join('')}</select></div><div class="field"><label for="se-date">Data de execução *</label><input id="se-date" name="date" type="date" required value="${esc(r.date||today())}"></div><div class="field"><label for="se-km">Quilometragem</label><input id="se-km" name="odometer" type="number" min="0" step="1" value="${esc(r.odometer??'')}"></div><div class="field hidden" id="se-time-wrap"><label for="se-time">Horário exato do serviço *</label><input id="se-time" name="eventTime" type="time" value="${esc(localTimePart(r.eventAt))}"><small>Necessário porque a quilometragem é inferior à leitura atual. O horário será comparado com todo o histórico do veículo.</small></div><div class="field"><label for="se-executor">Executor *</label><select id="se-executor" name="executor"><option ${r.executor==='Proprietário'?'selected':''}>Proprietário</option><option ${r.executor==='Oficina'?'selected':''}>Oficina</option><option ${r.executor==='Terceiro'?'selected':''}>Terceiro</option></select></div><div class="field"><label for="se-shop">Oficina / pessoa</label><input id="se-shop" name="shop" maxlength="120" value="${esc(r.shop||'')}"></div><div class="field"><label for="se-labor">Mão de obra (R$)</label><input id="se-labor" name="laborCost" type="text" inputmode="decimal" data-decimal="1" min="0" step=".01" value="${esc(r.laborCost??'')}"></div><div class="field"><label for="se-other">Outros custos (R$)</label><input id="se-other" name="otherCost" type="text" inputmode="decimal" data-decimal="1" min="0" step=".01" value="${esc(r.otherCost??'')}"></div><div class="field full"><label>Materiais utilizados (opcional)</label><div id="serviceMaterials">${(r.materials||[]).map((m,i)=>`<div class="service-material-row"><input name="materialName" placeholder="Produto / especificação" value="${esc(m.name)}"><input name="materialQty" type="text" inputmode="decimal" data-decimal="1" min="0" step=".001" placeholder="Qtd." value="${esc(m.quantity??'')}"><input name="materialUnit" placeholder="Unidade" value="${esc(m.unit||'')}"><input name="materialCost" type="text" inputmode="decimal" data-decimal="1" min="0" step=".01" placeholder="Custo R$" value="${esc(m.cost??'')}"><button type="button" class="btn small danger" data-remove-material>×</button></div>`).join('')}</div><button type="button" class="btn small" id="addMaterialRow">${ICON('plus')} Material</button></div><div class="field full"><label for="se-notes">Observações</label><textarea id="se-notes" name="notes" rows="2">${esc(r.notes||plan?.description||'')}</textarea></div></div><div class="notice info">Reposição, inspeção e substituição são operações diferentes. Registre a operação exata realizada; o sistema não reinicia automaticamente intervalos sem uma regra aplicável.</div><div class="form-actions"><button type="button" class="btn" id="cancelForm">Cancelar</button><button class="btn primary">Salvar execução</button></div></form>`);$('#cancelForm').onclick=closeModal;const updateServiceRetro=()=>syncRetroTimeField('se',r.eventAt||'');['#se-km','#se-date','#se-vehicle'].forEach(sel=>$(sel)?.addEventListener('input',updateServiceRetro));$('#se-vehicle')?.addEventListener('change',updateServiceRetro);updateServiceRetro();const materials=$('#serviceMaterials');const addMaterial=()=>{const row=document.createElement('div');row.className='service-material-row';row.innerHTML='<input name="materialName" placeholder="Produto / especificação"><input name="materialQty" type="text" inputmode="decimal" data-decimal="1" min="0" step=".001" placeholder="Qtd."><input name="materialUnit" placeholder="Unidade"><input name="materialCost" type="text" inputmode="decimal" data-decimal="1" min="0" step=".01" placeholder="Custo R$"><button type="button" class="btn small danger" data-remove-material>×</button>';materials.appendChild(row)};$('#addMaterialRow').onclick=addMaterial;materials.addEventListener('click',e=>{if(e.target.closest('[data-remove-material]'))e.target.closest('.service-material-row').remove()});$('#serviceExecutionForm').onsubmit=e=>{e.preventDefault();const form=e.currentTarget,fd=new FormData(form),o=Object.fromEntries(fd.entries());try{if(!vehicleById(o.vehicleId)||vehicleById(o.vehicleId).archived)throw Error('Selecione um veículo ativo.');o.odometer=validateOdometer(o.odometer,existing?.id,o.date,o.vehicleId,o.eventTime||'');const eventAt=o.odometer?localDateTimeIso(o.date,o.eventTime||'12:00'):'';const materialRows=[...materials.querySelectorAll('.service-material-row')];const materialNames=materialRows.map(row=>row.querySelector('[name="materialName"]').value.trim());const materialsList=materialRows.map(row=>({name:row.querySelector('[name="materialName"]').value.trim(),quantity:row.querySelector('[name="materialQty"]').value===''?'':Number(row.querySelector('[name="materialQty"]').value),unit:row.querySelector('[name="materialUnit"]').value.trim(),cost:row.querySelector('[name="materialCost"]').value===''?0:Number(row.querySelector('[name="materialCost"]').value)})).filter(m=>m.name);const materialCost=materialsList.reduce((sum,m)=>sum+Number(m.cost||0),0),laborCost=Number(o.laborCost)||0,otherCost=Number(o.otherCost)||0,cost=materialCost+laborCost+otherCost;if([laborCost,otherCost,...materialsList.map(m=>Number(m.cost||0))].some(n=>!Number.isFinite(n)||n<0))throw Error('Os custos devem ser números válidos e não negativos.');const record={...(existing||{}),id:existing?.id||uid(),vehicleId:o.vehicleId,title:o.title.trim(),date:o.date,eventAt,odometer:o.odometer,cost,laborCost,otherCost,materials:materialsList,executor:o.executor,shop:o.shop.trim(),notes:o.notes.trim(),status:'done',serviceExecution:true,serviceType:plan?.serviceType||existing?.serviceType||'other',plannedServiceId:plan?.id||existing?.plannedServiceId||'',createdAt:existing?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};const rule=findMaintenanceRule(record.vehicleId,record.title);if(rule){if(rule.intervalMonths>0)record.nextDate=addMonths(record.date,Number(rule.intervalMonths));if(rule.intervalKm>0&&Number(record.odometer)>0)record.nextOdometer=Number(record.odometer)+Number(rule.intervalKm);record.maintenanceRuleId=rule.id;record.maintenanceRuleSource=rule.source}if(existing){data.maintenance[data.maintenance.findIndex(x=>x.id===existing.id)]=record}else data.maintenance.push(record);if(plan){const pi=data.plannedServices.findIndex(x=>x.id===plan.id);if(pi>=0){data.plannedServices[pi]={...data.plannedServices[pi],status:'completed',completedAt:new Date().toISOString(),linkedMaintenanceId:record.id};}}if(!persist(existing?'Serviço executado alterado':'Serviço executado registrado',`${record.title} · ${vehicleName(record.vehicleId)} · ${record.executor}`)){refreshAll();return}closeModal();refreshAll();notify(`Execução registrada. Custo total: ${money(cost)}.`)}catch(err){notify(err.message||'Não foi possível registrar a execução.')}}}
function addMonths(date,months){const d=new Date(date+'T12:00:00');const day=d.getDate();d.setMonth(d.getMonth()+Number(months));if(d.getDate()<day)d.setDate(0);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function findMaintenanceRule(vehicleId,title){const v=vehicleById(vehicleId);return (data.settings.maintenanceRules||[]).find(r=>r.enabled!==false&&(r.vehicleId==='*'||r.vehicleId===vehicleId)&&r.serviceName.trim().toLowerCase()===String(title||'').trim().toLowerCase()&&(!r.make||r.make.toLowerCase()===(v?.make||'').toLowerCase()))||null}
function openServiceRules(){const rules=data.settings.maintenanceRules||[];openModal('Regras de manutenção preventiva',`<p class="muted">O recálculo automático só ocorre para regras cadastradas com intervalos e fonte identificável. A regra mais adequada ao modelo/condição do veículo deve prevalecer. Não use intervalos genéricos como se fossem especificação oficial do veículo.</p><div class="card" style="margin-bottom:14px"><strong>Referências Honda para conferência</strong><p class="subtle-note">A Honda informa, em orientação geral, 1ª revisão em 10.000 km ou 12 meses e 2ª em 20.000 km ou 24 meses; para condições severas, informa troca de óleo a cada 5.000 km ou 6 meses. Confirme no manual específico do ano/modelo antes de ativar regras. Fonte: <a href="https://www.honda.com.br/pos-venda/automoveis/duvida-detalhe/como-saber-quando-e-hora-de-realizar-revisao-do-seu-honda" target="_blank" rel="noopener">Honda Customer Service</a>.</p></div><div id="maintenanceRuleList">${rules.length?rules.map(r=>`<div class="setting-row"><div><strong>${esc(r.serviceName)}</strong><small>${esc(r.vehicleId==='*'?'Todos os veículos':vehicleName(r.vehicleId))} · ${r.intervalKm?`${r.intervalKm} km`:''}${r.intervalKm&&r.intervalMonths?' / ':''}${r.intervalMonths?`${r.intervalMonths} meses`:''} · Fonte: ${esc(r.source)}</small><small>${esc(r.conditions||'')}</small></div><button type="button" class="btn small danger" data-delete-rule="${esc(r.id)}">Excluir</button></div>`).join(''):'<div class="empty">Nenhuma regra ativa. O aplicativo não inventará prazos; adicione regras conforme o manual aplicável.</div>'}</div><hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><form id="maintenanceRuleForm"><div class="formgrid"><div class="field full"><label for="mr-name">Nome exato do serviço *</label><input id="mr-name" name="serviceName" required maxlength="120" placeholder="Ex.: Troca de óleo do motor"></div><div class="field"><label for="mr-vehicle">Aplicação *</label><select id="mr-vehicle" name="vehicleId"><option value="*">Todos os veículos (somente se aplicável)</option>${data.vehicles.map(v=>`<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('')}</select></div><div class="field"><label for="mr-make">Marca (opcional)</label><input id="mr-make" name="make" maxlength="80" placeholder="Honda"></div><div class="field"><label for="mr-km">Intervalo em km</label><input id="mr-km" name="intervalKm" type="number" min="0" step="1"></div><div class="field"><label for="mr-months">Intervalo em meses</label><input id="mr-months" name="intervalMonths" type="number" min="0" step="1"></div><div class="field full"><label for="mr-source">Fonte verificável *</label><input id="mr-source" name="source" required maxlength="250" placeholder="Manual, página, seção ou URL"></div><div class="field full"><label for="mr-conditions">Condições / justificativa</label><textarea id="mr-conditions" name="conditions" rows="2" placeholder="Condições normais/severas, motorização, câmbio etc."></textarea></div></div><div class="form-actions"><button class="btn primary">Adicionar regra</button></div></form><div class="form-actions" style="margin-top:12px"><button class="btn" id="closeRules">Concluir</button></div>`);$('#closeRules').onclick=closeModal;$('#maintenanceRuleForm').onsubmit=e=>{e.preventDefault();const o=Object.fromEntries(new FormData(e.currentTarget).entries());const km=Number(o.intervalKm)||0,months=Number(o.intervalMonths)||0;if(km<=0&&months<=0){notify('Informe pelo menos um intervalo em km ou meses.');return}if(!o.source.trim()){notify('Informe a fonte da regra.');return}data.settings.maintenanceRules.push({id:uid(),serviceName:o.serviceName.trim(),vehicleId:o.vehicleId||'*',make:o.make.trim(),intervalKm:km,intervalMonths:months,source:o.source.trim(),conditions:o.conditions.trim(),enabled:true,createdAt:new Date().toISOString()});if(!persist('Regra preventiva criada',o.serviceName)){refreshAll();return}openServiceRules();notify('Regra preventiva cadastrada.')};$('#maintenanceRuleList').addEventListener('click',async e=>{const b=e.target.closest('[data-delete-rule]');if(!b)return;const r=data.settings.maintenanceRules.find(x=>x.id===b.dataset.deleteRule);if(!r||!await askConfirm(`Excluir a regra "${r.serviceName}"?`))return;data.settings.maintenanceRules=data.settings.maintenanceRules.filter(x=>x.id!==r.id);if(persist('Regra preventiva excluída',r.serviceName))openServiceRules()})}
function renderDocumentsAndServices(){renderDocuments();renderServices()}
function runSelfTests(){
 const results=[];const check=(name,fn)=>{try{if(fn()!==true)throw Error('resultado inesperado');results.push({name,ok:true})}catch(e){results.push({name,ok:false,error:e.message||'falha'})}};
 check('Ordenação cronológica das leituras',()=>{const x=buildOdometerTimeline([{id:'b',km:120,recordedAt:'2026-02-02T10:00:00Z'},{id:'a',km:100,recordedAt:'2026-02-01T10:00:00Z'}]);return x[0].id==='a'&&x[1].id==='b'});
 check('Cálculo da distância entre leituras',()=>{const x=buildOdometerTimeline([{id:'a',km:100,recordedAt:'2026-02-01T10:00:00Z'},{id:'b',km:145,recordedAt:'2026-02-02T10:00:00Z'}]);return x[1].distanceFromPrevious===45&&x[1].distanceStatus==='valid'});
 check('Primeira leitura sem distância inventada',()=>{const x=buildOdometerTimeline([{id:'a',km:100,recordedAt:'2026-02-01T10:00:00Z'}]);return x[0].distanceFromPrevious===null&&x[0].distanceStatus==='first'});
 check('Leitura repetida ou regressiva sinalizada',()=>{const x=buildOdometerTimeline([{id:'a',km:100,recordedAt:'2026-02-01T10:00:00Z'},{id:'b',km:100,recordedAt:'2026-02-02T10:00:00Z'},{id:'c',km:90,recordedAt:'2026-02-03T10:00:00Z'}]);return x[1].distanceStatus==='inconsistent'&&x[2].distanceStatus==='inconsistent'});
 check('Separação de históricos por veículo',()=>{const a=buildOdometerTimeline([{id:'a1',km:100,recordedAt:'2026-02-01T10:00:00Z'},{id:'a2',km:150,recordedAt:'2026-02-02T10:00:00Z'}]);const b=buildOdometerTimeline([{id:'b1',km:900,recordedAt:'2026-02-01T10:00:00Z'}]);return a[1].distanceFromPrevious===50&&b[0].distanceStatus==='first'});
 check('Recalcular intervalo após exclusão',()=>{const all=[{id:'a',km:100,recordedAt:'2026-02-01T10:00:00Z'},{id:'b',km:130,recordedAt:'2026-02-02T10:00:00Z'},{id:'c',km:180,recordedAt:'2026-02-03T10:00:00Z'}];const afterDelete=buildOdometerTimeline(all.filter(x=>x.id!=='b'));return afterDelete.length===2&&afterDelete[1].distanceFromPrevious===80});
 check('Manutenção retroativa anterior à leitura posterior é aceita',()=>{const original=data;try{data={...defaults(),vehicles:[{id:'test-v',initialOdometer:0}],maintenance:[],fuel:[],expenses:[],odometers:[{id:'odo-test',vehicleId:'test-v',km:15000,recordedAt:localDateTimeIso('2026-11-07','14:00')}]};return validateOdometer(12000,null,'2026-11-07','test-v','10:00')===12000}finally{data=original}});
 check('Manutenção retroativa posterior à leitura maior é bloqueada',()=>{const original=data;try{data={...defaults(),vehicles:[{id:'test-v',initialOdometer:0}],maintenance:[],fuel:[],expenses:[],odometers:[{id:'odo-test',vehicleId:'test-v',km:15000,recordedAt:localDateTimeIso('2026-11-07','14:00')}]};try{validateOdometer(12000,null,'2026-11-07','test-v','15:00');return false}catch(e){return /Registro bloqueado/.test(e.message)}}finally{data=original}});
 check('Quilometragem retroativa exige horário manual',()=>{const original=data;try{data={...defaults(),vehicles:[{id:'test-v',initialOdometer:0}],maintenance:[],fuel:[],expenses:[],odometers:[{id:'odo-test',vehicleId:'test-v',km:15000,recordedAt:localDateTimeIso('2026-11-07','14:00')}]};try{validateOdometer(12000,null,'2026-11-07','test-v','');return false}catch(e){return /horário exato/.test(e.message)}}finally{data=original}});
 check('Abastecimento retroativo mantém validação por data sem exigir hora',()=>{const original=data;try{data={...defaults(),vehicles:[{id:'test-v',initialOdometer:0}],maintenance:[],fuel:[],expenses:[],odometers:[{id:'odo-test',vehicleId:'test-v',km:15000,recordedAt:localDateTimeIso('2026-11-08','14:00')}]};return validateOdometer(12000,null,'2026-11-07','test-v','',false,false)===12000}finally{data=original}});
 check('Manutenção planejada não exige horário retroativo',()=>{const original=data;try{data={...defaults(),vehicles:[{id:'test-v',initialOdometer:0}],maintenance:[],fuel:[],expenses:[],odometers:[{id:'odo-test',vehicleId:'test-v',km:15000,recordedAt:localDateTimeIso('2026-11-07','14:00')}]};return validateOdometer(12000,null,'2026-11-07','test-v','',true,false)===12000}finally{data=original}});
 check('Integridade aceita múltiplos comprovantes válidos',()=>{const fixture={...defaults(),vehicles:[{id:'test-v',isPrimary:true,archived:false}],maintenance:[{id:'maint-test',vehicleId:'test-v',attachments:[{id:'att-1',name:'recibo.pdf',dataUrl:'data:application/pdf;base64,JVBERi0='},{id:'att-2',name:'foto.webp',dataUrl:'data:image/webp;base64,UklGRg=='}]}]};return collectIntegrityIssues(fixture).length===0});
 const passed=results.filter(x=>x.ok).length,failed=results.length-passed;const el=$('#selfTestSummary');if(el){el.className=failed?'notice':'setting-row';el.innerHTML=`<strong>${failed?'Testes internos: atenção':'Testes internos aprovados'}</strong><p>${passed} de ${results.length} testes passaram.</p>${failed?`<ul>${results.filter(x=>!x.ok).map(x=>`<li>${esc(x.name)}: ${esc(x.error)}</li>`).join('')}</ul>`:'<p class="muted">Ordenação, cálculo, inconsistências, cronologia retroativa, registros planejados, abastecimentos e integridade de múltiplos anexos verificados.</p>'}`}
 return {passed,failed,results};
}
// 3.3.0: só a página visível é redesenhada (setPage sempre redesenha a página ao abri-la).
// O Início (cabeçalho e cartão principal) é barato e sempre atualizado.
let rowLimit=150;
function renderTaLaunch(){
  const el=$('#taLaunchInfo');if(!el)return;
  const runs=timedRuns();if(!runs.length){el.textContent='Velocímetro, limite da via com alerta sonoro e trilha do percurso.';return}
  const last=[...runs].sort((a,b)=>String(b.startAt).localeCompare(String(a.startAt)))[0];
  const s=routeSummary(routeRuns(last.from,last.to));
  el.textContent=`Último: ${last.from} → ${last.to} em ${fmtDur(last.durationMs)}${s&&s.count>1?` · recorde ${fmtDur(s.best.durationMs)}${s.best.player?` (${s.best.player})`:''}${isOver(s.best)?' ⚠ acima do limite':''}`:''}`;
}
function renderEmptyState(){const en=$('#emptyStateNotice');if(en){const empty=!(data.vehicles||[]).length&&!!data.settings.guideDismissed;en.style.display=empty?'block':'none';en.textContent=empty?'Primeiros passos: 1) cadastre o veículo em Veículos; 2) registre a quilometragem atual; 3) lance a última troca de óleo em Manutenção, marcando as peças trocadas. Se já usava o app em outro endereço ou aparelho, importe o backup em Backup e dados.':''}}
const PAGE_RENDER={
  dashboard:()=>{renderTaLaunch();renderBackupReminder();renderGuideCard();renderUpcomingServices();renderOdometerStale(activeVehicle());renderEmptyState()},
  vehicles:()=>{renderVehicles();renderChecklist()},
  maintenance:()=>{renderMaintenance();renderPartHistory()},
  services:()=>{renderServices()},
  documents:()=>{renderDocuments()},
  fuel:()=>{renderFuel();applyListFilters();renderFuelKindSummary();renderFuelConsumption();renderFuelPriceChart()},
  odometers:()=>{renderOdometers()},
  expenses:()=>{renderExpenses();renderRecurring()},
  reports:()=>{renderReports();renderSaleReportCard();renderVehicleCost(activeVehicle())},
  history:()=>{renderHistory()},
  backup:()=>{updateStorage()},
  settings:()=>{syncSettingsForm();renderVehicleIntervals()},
  trips:()=>{renderTimedRuns();renderTrips()}
};
function currentPage(){const el=document.querySelector('.section.active');return el?el.id.replace(/^page-/,''):'dashboard'}
function renderPage(page){const fn=PAGE_RENDER[page];if(fn)fn();applyCollapsedCards();labelTables()}
function refreshAll(){resumoDen();const cur=currentPage();renderDashboard();renderPage(cur)}
function labelTables(){document.querySelectorAll('.tablewrap table').forEach(t=>{const hs=[...t.querySelectorAll('thead th')].map(h=>h.textContent.trim());if(!hs.length)return;t.classList.add('as-cards');t.querySelectorAll('tbody tr').forEach(tr=>{[...tr.children].forEach((td,i)=>{if(td.tagName==='TD'&&!td.hasAttribute('data-label')&&hs[i])td.setAttribute('data-label',hs[i])})})})}
function validateRestoreData(d){const problems=[];if(!d||typeof d!=='object'||Array.isArray(d))return ['O conteúdo principal não é um objeto JSON.'];if(d.schemaVersion!==1)problems.push('Versão do esquema incompatível.');if(!Array.isArray(d.vehicles)||!Array.isArray(d.maintenance)||!Array.isArray(d.fuel)||!Array.isArray(d.expenses)||!Array.isArray(d.audit))problems.push('Uma ou mais coleções obrigatórias estão ausentes ou inválidas.');if(problems.length)return problems;for(const [i,v] of d.vehicles.entries()){if(v&&v.photoDataUrl&&!SAFE_IMG_RE.test(String(v.photoDataUrl)))problems.push(`Veículo #${i+1}: foto em formato inválido.`)}if(problems.length)return problems;Object.assign(d,normalizeData(d));const ids=new Set();for(const k of ['vehicles','maintenance','fuel','expenses','documents','plannedServices','odometers','recurring','checklist','readings','timedRuns','audit'])for(const r of d[k]){if(!r||typeof r!=='object'||!r.id)problems.push(`${k}: registro sem identificador válido.`);else if(ids.has(r.id))problems.push(`${k}: identificador duplicado ${r.id}.`);else ids.add(r.id)}if(d.vehicles.filter(v=>v.isPrimary&&!v.archived).length>1)problems.push('Mais de um veículo principal ativo.');for(const doc of d.documents){if(!doc.title||!doc.vehicleId||!d.vehicles.some(v=>v.id===doc.vehicleId))problems.push('Documento sem título ou vínculo válido com veículo.');if(doc.dataUrl&&typeof doc.dataUrl!=='string')problems.push('Arquivo documental inválido.');if(doc.expiresOn&&!/^\d{4}-\d{2}-\d{2}$/.test(doc.expiresOn))problems.push('Data de vencimento inválida.')}for(const p of d.plannedServices){if(!p.title||!d.vehicles.some(v=>v.id===p.vehicleId))problems.push('Planejamento sem título ou veículo válido.')}for(const r of [...d.maintenance,...d.fuel,...d.expenses])for(const a of (Array.isArray(r.attachments)?r.attachments:[])){if(!a||!a.id||!a.name||!a.dataUrl)problems.push(`Anexo inválido no registro ${r.title||r.id}.`);else if(!/^data:(application\/pdf|image\/(jpeg|png|webp));base64,/.test(a.dataUrl))problems.push(`Formato inválido no anexo ${a.name}.`)}for(const [i,r] of d.odometers.entries()){if(!r||typeof r!=='object'||!r.id)problems.push(`Odômetro #${i+1}: registro ou identificador inválido.`);else{if(!d.vehicles.some(v=>v.id===r.vehicleId))problems.push(`Odômetro #${i+1}: veículo vinculado inexistente.`);if(!Number.isSafeInteger(Number(r.km))||Number(r.km)<0)problems.push(`Odômetro #${i+1}: quilometragem inválida.`);if(!Number.isFinite(Date.parse(r.recordedAt)))problems.push(`Odômetro #${i+1}: data/hora inválida.`)}}for(const r of [...d.maintenance,...d.fuel,...d.expenses])for(const a of (Array.isArray(r.attachments)?r.attachments:[])){if(!isValidAttachment(a))problems.push(`Anexo inválido em \"${r.title||r.date||'registro'}\".`)}for(const doc of d.documents){if(doc.dataUrl&&!/^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+\/]*={0,2}$/.test(doc.dataUrl))problems.push(`Documento \"${doc.title||'sem título'}\": arquivo inválido.`)}for(const [i,v] of d.vehicles.entries()){if(v.photoDataUrl&&!SAFE_IMG_RE.test(String(v.photoDataUrl)))problems.push(`Veículo #${i+1}: foto em formato inválido.`)}for(const k of ['bgLightDataUrl','bgDarkDataUrl']){const v=d.settings&&d.settings[k];if(v&&!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/]*={0,2}$/.test(v))problems.push('Imagem de fundo inválida nas configurações.')}return problems}

function runIntegrityCheck(){const issues=collectIntegrityIssues(data),counts={vehicles:data.vehicles.length,maintenance:data.maintenance.length,fuel:data.fuel.length,odometers:data.odometers.length,expenses:data.expenses.length,documents:data.documents.length,plannedServices:data.plannedServices.length,audit:data.audit.length};const summary=$('#integritySummary'),details=$('#integrityDetails');if(!summary||!details)return;summary.className=issues.length?'empty':'setting-row';summary.innerHTML=issues.length?`<strong>Verificação concluída: ${issues.length} problema(s)</strong>Os dados não foram alterados. Exporte backup antes de tentar correções.`:'<strong>Estrutura consistente</strong>Nenhuma inconsistência estrutural detectada; isso não garante a exatidão de todos os dados.';details.innerHTML=Object.entries(counts).map(([k,v])=>`<div class="setting-row"><strong>${esc(k)}</strong><strong>${v}</strong></div>`).join('')+(issues.length?`<div class="empty"><ul>${issues.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'')}
async function exportBackup(){const pwd=((document.getElementById('backupPassword')||{}).value)||'';const pwd2=((document.getElementById('backupPassword2')||{}).value)||'';if(pwd&&pwd.length<8){notify('A senha do backup precisa ter pelo menos 8 caracteres.');return}if(pwd&&pwd!==pwd2){notify('As senhas não conferem.');return}if(!await askConfirm(pwd?'O backup será cifrado com a senha informada. Guarde a senha: sem ela o arquivo não pode ser aberto. Deseja continuar?':'O backup inclui dados pessoais, documentos e fotos e NÃO possui senha. Guarde-o em local seguro. Deseja continuar?'))return;try{const backup={format:'CivicGarageBackup',schemaVersion:1,exportedAt:new Date().toISOString(),data:migrateTripsToReadings(normalizeData(JSON.parse(JSON.stringify(data))))};const serialized=JSON.stringify(backup);if(serialized.length>24*1024*1024){notify('Backup excede 24 MB. Exporte os dados e reduza o tamanho dos arquivos antes de continuar.');return}if(pwd){const env=await encryptBackup(backup,pwd);if(!await deliverBackup(`garagem-familia-rocha-backup-cifrado-${today()}.json`,JSON.stringify(env,null,2))){notify('Backup cancelado. Nada foi salvo.');return}document.getElementById('backupPassword').value='';document.getElementById('backupPassword2').value='';markBackupDone();notify('Backup cifrado preparado. Guarde a senha em local seguro.')}else{if(!await deliverBackup(`garagem-familia-rocha-backup-${today()}.json`,JSON.stringify(backup,null,2))){notify('Backup cancelado. Nada foi salvo.');return}markBackupDone();notify('Backup completo preparado, incluindo fotos e documentos.')}}catch(e){notify('Não foi possível gerar o backup. Verifique a integridade e o espaço disponível.')}}
function setPage(page){$$('.section').forEach(el=>el.classList.toggle('active',el.id===`page-${page}`));$$('[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));const grupoVeiculos={documents:'vehicles',odometers:'vehicles',history:'vehicles',services:'vehicles',trips:'vehicles'};$$('.bottomnav [data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===(grupoVeiculos[page]||page)));{const mb=$('#moreNavBtn');if(mb)mb.classList.toggle('active',!['dashboard','vehicles','maintenance','fuel'].includes(page)&&!grupoVeiculos[page])}const titles={dashboard:'Início',vehicles:'Veículos',maintenance:'Manutenção',services:'Planejamento e serviços',documents:'Documentos',fuel:'Abastecimentos',odometers:'Odômetros',expenses:'Despesas',reports:'Relatórios',history:'Histórico',backup:'Backup e dados',settings:'Configurações'};document.title=`${titles[page]||'Garagem da Família Delgado Rocha'} — Garagem da Família Delgado Rocha`;rowLimit=150;if(page==='dashboard')renderDashboard();renderPage(page);if(page==='backup'){runStorageHealth();runIntegrityCheck();runBackupPreflight()}window.scrollTo({top:0,behavior:'smooth'})}
function installExtensions(){document.addEventListener('click',async e=>{const ar=e.target.closest('[data-archive-vehicle]');if(ar){archiveVehicle(ar.dataset.archiveVehicle);return}const un=e.target.closest('[data-unarchive-vehicle]');if(un){unarchiveVehicle(un.dataset.unarchiveVehicle);return}const delv=e.target.closest('[data-delete-vehicle]');if(delv){deleteVehiclePermanently(delv.dataset.deleteVehicle);return}const da=e.target.closest('[data-document-open]');if(da){openDocument(da.dataset.documentOpen);return}const ddown=e.target.closest('[data-document-download]');if(ddown){downloadDocument(ddown.dataset.documentDownload);return}const dshare=e.target.closest('[data-document-share]');if(dshare){shareDocument(dshare.dataset.documentShare);return}const de=e.target.closest('[data-document-edit]');if(de){openDocumentForm(de.dataset.documentEdit);return}const dr=e.target.closest('[data-document-renew]');if(dr){openDocumentForm(null,dr.dataset.documentRenew);return}const dd=e.target.closest('[data-document-delete]');if(dd){deleteDocument(dd.dataset.documentDelete);return}const spa=e.target.closest('[data-service-execute]');if(spa){executePlannedService(spa.dataset.serviceExecute);return}const spe=e.target.closest('[data-service-edit]');if(spe){openServicePlanForm(spe.dataset.serviceEdit);return}const spd=e.target.closest('[data-service-delete]');if(spd){const p=data.plannedServices.find(x=>x.id===spd.dataset.serviceDelete);if(p&&await askConfirm(`Excluir planejamento "${p.title}"? O histórico de uma execução já concluída será preservado.`)){data.plannedServices=data.plannedServices.filter(x=>x.id!==p.id);if(persist('Planejamento excluído',p.title))refreshAll()}return}});$('#addDocumentBtn').onclick=()=>openDocumentForm();$('#enableDocumentNotifications').onclick=()=>checkDocumentNotifications(true);$('#documentSearch').oninput=renderDocuments;$('#documentVehicleFilter').onchange=renderDocuments;$('#documentStatusFilter').onchange=renderDocuments;$('#documentCategoryFilter').onchange=renderDocuments;$('#addServicePlanBtn').onclick=()=>openServicePlanForm();$('#addServiceExecutionBtn').onclick=()=>executePlannedService();$('#addServiceRuleBtn').onclick=openServiceRules;document.addEventListener('click',e=>{if(e.target.closest('[data-page="documents"]'))renderDocuments();if(e.target.closest('[data-page="services"]'))renderServices()});if('Notification'in window&&Notification.permission==='granted')setTimeout(()=>checkDocumentNotifications(false),1800);setInterval(()=>checkDocumentNotifications(false),6*60*60*1000)}


function allReportRows(){const rows=[];data.maintenance.filter(r=>r.status!=='planned').forEach(r=>rows.push({date:r.date||'',type:'Manutenção',title:r.title||'Manutenção',category:'Manutenção',cost:Number(r.cost)||0,vehicleId:r.vehicleId,vehicle:vehicleName(r.vehicleId),executor:r.executor||'—'}));data.fuel.forEach(r=>rows.push({date:r.date||'',type:'Combustível',title:'Abastecimento',category:'Combustível',cost:Number(r.cost)||0,vehicleId:r.vehicleId,vehicle:vehicleName(r.vehicleId),executor:'—'}));data.expenses.forEach(r=>rows.push({date:r.date||'',type:'Despesa',title:r.title||'Despesa',category:r.category||'Outros',cost:Number(r.cost)||0,vehicleId:r.vehicleId,vehicle:vehicleName(r.vehicleId),executor:'—'}));return rows}
function renderPlannedServiceReport(){const el=$('#reportPlannedServices');if(!el)return;const rows=[...data.plannedServices.filter(p=>p.status==='pending').map(p=>({vehicle:vehicleName(p.vehicleId),title:p.title,status:'Pendente',priority:({low:'Baixa',normal:'Normal',high:'Alta',urgent:'Urgente'})[p.priority]||'Normal',due:p.nextDate?fmtDate(p.nextDate):Number(p.nextOdometer)>0?`${Number(p.nextOdometer).toLocaleString('pt-BR')} km`:'Sem prazo',cost:p.estimatedCost})),...data.maintenance.filter(m=>m.status==='planned').map(m=>({vehicle:vehicleName(m.vehicleId),title:m.title,status:'Planejado',priority:'—',due:m.nextDate?fmtDate(m.nextDate):Number(m.nextOdometer)>0?`${Number(m.nextOdometer).toLocaleString('pt-BR')} km`:'Sem prazo',cost:m.cost}))];el.innerHTML=rows.length?`<div class="tablewrap"><table><thead><tr><th>Veículo</th><th>Serviço</th><th>Situação</th><th>Prioridade</th><th>Prazo</th><th>Estimativa (R$)</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.vehicle)}</td><td>${esc(r.title)}</td><td>${esc(r.status)}</td><td>${esc(r.priority)}</td><td>${esc(r.due)}</td><td>${r.cost!==''&&r.cost!=null?money(r.cost):'—'}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty"><strong>Nenhum planejamento pendente</strong>Os valores estimados não são contabilizados como despesas realizadas.</div>'}
function renderReports(){if(!$('#reportStart')||!$('#reportEnd'))return;const rows=reportRows(),sum=k=>rows.filter(r=>r.type===k).reduce((a,r)=>a+r.cost,0),maintenance=sum('Manutenção'),fuel=sum('Combustível'),expenses=sum('Despesa');$('#reportTotal').textContent=money(maintenance+fuel+expenses);$('#reportMaintenance').textContent=money(maintenance);$('#reportFuel').textContent=money(fuel);$('#reportExpenses').textContent=money(expenses);$('#reportCount').textContent=`${rows.length} registro(s)`;const all=allReportRows().filter(r=>r.date),monthly={};all.forEach(r=>{const m=r.date.slice(0,7);if(m)monthly[m]=(monthly[m]||0)+r.cost});const {start,end}=reportRange(),months=Object.keys(monthly).filter(m=>m+'-31'>=start&&m+'-01'<=end).sort((a,b)=>b.localeCompare(a));$('#reportMonthly').innerHTML=months.length?`<div class="tablewrap"><table><thead><tr><th>Mês</th><th>Custo total</th><th>Variação vs mês anterior</th></tr></thead><tbody>${monthlyVariationRows(months,monthly)}</tbody></table></div>`:'<div class="empty">Sem lançamentos no período.</div>';const cats={};rows.filter(r=>r.type==='Despesa').forEach(r=>cats[r.category]=(cats[r.category]||0)+r.cost);$('#reportCategories').innerHTML=Object.keys(cats).length?Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([c,v])=>`<div class="setting-row"><strong>${esc(c)}</strong><strong>${money(v)}</strong></div>`).join(''):'<div class="empty">Sem despesas por categoria.</div>';$('#reportRecords').innerHTML=rows.length?`<div class="tablewrap"><table><thead><tr><th>Data</th><th>Veículo</th><th>Tipo</th><th>Descrição</th><th>Executor</th><th>Categoria</th><th>Valor</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${fmtDate(r.date)}</td><td>${esc(r.vehicle)}</td><td>${esc(r.type)}</td><td>${esc(r.title)}</td><td>${esc(r.executor||'—')}</td><td>${esc(r.category)}</td><td>${money(r.cost)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Sem lançamentos no período.</div>';renderPlannedServiceReport()}
async function exportReportCSV(){const rows=reportRows();if(!rows.length){notify('Não há lançamentos no período para exportar.');return}if(!await askConfirm('O CSV pode conter dados pessoais. Exporte apenas para um local confiável. Continuar?'))return;const lines=[['Data','Veículo','Tipo','Descrição','Executor','Categoria','Valor'].map(csvCell).join(';'),...rows.map(r=>[r.date,r.vehicle||vehicleName(r.vehicleId),r.type,r.title,r.executor||'—',r.category,r.cost].map(csvCell).join(';'))];download(`garagem-familia-rocha-relatorio-${today()}.csv`,'\ufeff'+lines.join('\r\n'),'text/csv;charset=utf-8');notify('Relatório exportado.')}
async function exportCSV(module){const lists={timedRuns:data.timedRuns||[],vehicles:data.vehicles,maintenance:data.maintenance,fuel:data.fuel,expenses:data.expenses,documents:data.documents,plannedServices:data.plannedServices,audit:data.audit};const list=lists[module]||data.audit;if(!list.length){notify('Não há registros para exportar neste módulo.');return}if(!await askConfirm('O CSV pode conter dados pessoais. Fotos e conteúdo binário são omitidos; use o backup JSON para preservar arquivos. Continuar?'))return;const clean=list.map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>!['dataUrl','photoDataUrl','attachments','trk'].includes(k))));const keys=[...new Set(clean.flatMap(Object.keys))];const lines=[keys.map(csvCell).join(';'),...clean.map(r=>keys.map(k=>csvCell(typeof r[k]==='object'?JSON.stringify(r[k]):r[k])).join(';'))];download(`garagem-familia-rocha-${module}-${today()}.csv`,'\ufeff'+lines.join('\r\n'),'text/csv;charset=utf-8')}
function runStorageHealth(){const summary=$('#storageHealthSummary'),list=$('#largestAttachments');if(!summary||!list)return;let raw='';try{raw=localStorage.getItem(KEY)||''}catch(e){}const bytes=new Blob([raw]).size+blobBytes(),files=[];for(const r of [...data.maintenance,...data.fuel,...data.expenses])for(const a of (Array.isArray(r.attachments)?r.attachments:[]))files.push({name:a.name||'Anexo',size:Number(a.size)||Math.round(String(a.dataUrl||'').length*.75),type:'Anexo de registro',record:r.title||r.date||'Registro'});for(const d of data.documents)files.push({name:d.name||d.title||'Documento',size:Number(d.size)||Math.round(String(d.dataUrl||'').length*.75),type:`Documento · ${d.category||'Outro'}`,record:`${d.title||'Documento'} · ${vehicleName(d.vehicleId)}`});for(const v of data.vehicles)if(v.photoDataUrl)files.push({name:`Foto: ${v.name}`,size:Math.round(v.photoDataUrl.length*.75),type:'Foto do veículo',record:v.name});files.sort((a,b)=>b.size-a.size);const kb=(bytes/1024).toLocaleString('pt-BR',{maximumFractionDigits:1}),fileBytes=files.reduce((n,x)=>n+x.size,0),state=bytes>4*1024*1024?'Atenção: volume local elevado':bytes>2*1024*1024?'Acompanhe o crescimento dos dados':'Armazenamento sob observação';summary.className=bytes>4*1024*1024?'notice':bytes>2*1024*1024?'notice info':'empty';summary.innerHTML=`<strong>${state}</strong><div class="setting-row"><div><small>Dados serializados do app (estimativa)</small></div><strong>${kb} KB</strong></div><div class="setting-row"><div><small>Arquivos: anexos, documentos e fotos</small></div><strong>${files.length}</strong></div><div class="setting-row"><div><small>Tamanho original estimado dos arquivos</small></div><strong>${(fileBytes/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})} KB</strong></div><p class="muted">O tamanho estimado não representa a quota total do navegador nem garante espaço para novas gravações.</p>`;list.innerHTML=files.length?`<h4>Arquivos maiores</h4>${files.slice(0,8).map(a=>`<div class="setting-row"><div style="min-width:0"><strong>${esc(a.name)}</strong><small>${esc(a.type)} · ${esc(a.record)}</small></div><strong>${(a.size/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})} KB</strong></div>`).join('')}<p class="muted">Para liberar espaço, exporte um backup antes de remover arquivos.</p>`:'<div class="empty">Nenhum arquivo anexado. Os dados ainda ocupam espaço local.</div>'}
function runBackupPreflight(){const el=$('#backupPreflightResult');if(!el)return;let serialized='',issues=[];try{serialized=JSON.stringify(data);JSON.parse(serialized)}catch(e){issues.push('Falha ao serializar os dados: '+e.message)}for(const k of ['vehicles','maintenance','fuel','expenses','documents','plannedServices','odometers','audit'])if(!Array.isArray(data[k]))issues.push(`Coleção ${k} inválida.`);const files=data.documents.length+data.vehicles.filter(v=>v.photoDataUrl).length+[...data.maintenance,...data.fuel,...data.expenses].reduce((n,r)=>n+(r.attachments?.length||0),0),kb=(new Blob([serialized]).size/1024).toLocaleString('pt-BR',{maximumFractionDigits:1});el.className=issues.length?'empty':'setting-row';el.innerHTML=issues.length?`<strong>Pré-verificação encontrou ${issues.length} problema(s)</strong><ul>${issues.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:`<strong>Dados serializáveis</strong><p>JSON estimado: ${kb} KB.</p><p>Veículos: ${data.vehicles.length} · Manutenções: ${data.maintenance.length} · Abastecimentos: ${data.fuel.length} · Despesas: ${data.expenses.length} · Odômetros: ${data.odometers.length} · Documentos: ${data.documents.length} · Planejamentos: ${data.plannedServices.length} · Arquivos anexados/fotos: ${files} · Auditoria: ${data.audit.length}</p><p class="muted">O teste de serialização não substitui um teste de restauração. Preserve o arquivo original.</p>`}
function initRestore(){const file=$('#restoreFile').files[0];if(!file)return;restoreCandidate=null;$('#confirmRestore').classList.add('hidden');$('#restorePreview').classList.remove('hidden');$('#restorePreview').textContent='Lendo e validando o arquivo…';if(file.size>25*1024*1024){$('#restorePreview').textContent='Arquivo recusado: excede 25 MB.';return}const reader=new FileReader();reader.onload=async()=>{try{let obj=JSON.parse(reader.result);if(obj&&obj.format==='CivicGarageBackupEncrypted'){const pwd=await askPassword('Este backup está protegido por senha. Digite a senha para abri-lo.');if(pwd===null){$('#restorePreview').textContent='Leitura cancelada. Nenhum dado foi alterado.';return}obj=await decryptBackup(obj,pwd)}if(obj&&obj.format==='CivicGarageBackup'&&obj.schemaVersion!==1)throw Error('Versão do envelope incompatível.');const d=obj&&obj.format==='CivicGarageBackup'?obj.data:obj;const problems=validateRestoreData(d);if(problems.length)throw Error(problems.slice(0,8).join(' '));restoreCandidate=d;const att=[...d.maintenance,...d.fuel,...d.expenses].reduce((n,r)=>n+(r.attachments?.length||0),0),photos=d.vehicles.filter(v=>v.photoDataUrl).length,bytes=new Blob([reader.result]).size;$('#restorePreview').className='notice info';$('#restorePreview').textContent=`Arquivo validado (${(bytes/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})} KB). Veículos: ${d.vehicles.length}; manutenções: ${d.maintenance.length}; abastecimentos: ${d.fuel.length}; despesas: ${d.expenses.length}; documentos: ${d.documents.length}; planejamentos: ${d.plannedServices.length}; odômetros: ${d.odometers.length}; fotos: ${photos}; anexos de registros: ${att}; auditoria: ${d.audit.length}. A restauração substituirá os dados locais atuais.`;$('#confirmRestore').classList.remove('hidden')}catch(e){restoreCandidate=null;$('#restorePreview').className='notice';$('#restorePreview').textContent='Arquivo recusado; nenhum dado foi alterado. Motivo: '+(e.message||'JSON inválido.');$('#confirmRestore').classList.add('hidden')}};reader.onerror=()=>{$('#restorePreview').textContent='Não foi possível ler o arquivo.'};reader.readAsText(file)}
function collectIntegrityIssues(source){const issues=[];if(!source||typeof source!=='object')return ['Estrutura principal inválida.'];for(const k of ['vehicles','maintenance','fuel','expenses','documents','plannedServices','odometers','audit'])if(!Array.isArray(source[k]))issues.push(`Coleção ${k} inválida.`);const vehicles=Array.isArray(source.vehicles)?source.vehicles:[],seen=new Set();for(const k of ['vehicles','maintenance','fuel','expenses','documents','plannedServices','odometers','audit'])if(Array.isArray(source[k]))source[k].forEach((r,i)=>{if(!r||!r.id)issues.push(`${k} #${i+1}: ID ausente.`);else if(seen.has(r.id))issues.push(`${k} #${i+1}: ID duplicado.`);else seen.add(r.id);if(r?.vehicleId&&!vehicles.some(v=>v.id===r.vehicleId))issues.push(`${k} #${i+1}: veículo vinculado inexistente.`)});if(vehicles.length){if(vehicles.filter(v=>v.isPrimary&&!v.archived).length>1)issues.push('Mais de um veículo principal ativo.');vehicles.forEach((v,i)=>{if(v.photoDataUrl&&!SAFE_IMG_RE.test(String(v.photoDataUrl)))issues.push(`Veículo #${i+1}: foto em formato inválido.`)})}if(Array.isArray(source.documents))source.documents.forEach((d,i)=>{if(!d.title||!d.dataUrl)issues.push(`Documento #${i+1}: título ou arquivo ausente.`);if(d.dataUrl&&!/^data:(application\/pdf|image\/(jpeg|png|webp));base64,/.test(d.dataUrl))issues.push(`Documento #${i+1}: formato inválido.`)});const attachmentIds=new Set();for(const [i,r] of [...(source.maintenance||[]),...(source.fuel||[]),...(source.expenses||[])].entries()){if(r.attachments!==undefined&&!Array.isArray(r.attachments)){issues.push(`Anexos do registro ${r.title||r.id||i+1}: estrutura inválida.`);continue}for(const [j,a] of (r.attachments||[]).entries()){if(!a||!a.id||!a.name||!a.dataUrl)issues.push(`Anexo ${j+1} do registro ${r.title||r.id||i+1}: metadados ou conteúdo ausente.`);else{if(attachmentIds.has(a.id))issues.push(`Anexo ${a.name}: identificador duplicado.`);attachmentIds.add(a.id);if(!/^data:(application\/pdf|image\/(jpeg|png|webp));base64,/.test(a.dataUrl))issues.push(`Anexo ${a.name}: formato de arquivo inválido.`)}}}for(const v of vehicles){const events=[];for(const r of (source.odometers||[]).filter(x=>x.vehicleId===v.id)){const at=Date.parse(r.recordedAt);if(Number.isFinite(at))events.push({km:Number(r.km),at,label:'odômetro'})}for(const r of [...(source.maintenance||[]),...(source.fuel||[]),...(source.expenses||[])].filter(x=>x.vehicleId===v.id&&Number(x.odometer)>0)){const at=recordTimestampMs(r);if(Number.isFinite(at))events.push({km:Number(r.odometer),at,label:r.title||'registro'})}events.sort((a,b)=>a.at-b.at);for(let i=1;i<events.length;i++)if(events[i].km<events[i-1].km)issues.push(`Histórico cronológico de ${v.name||v.id}: ${events[i].label} (${events[i].km.toLocaleString('pt-BR')} km) está abaixo do registro anterior (${events[i-1].km.toLocaleString('pt-BR')} km).`)}return issues}


function downloadDocument(id){const d=data.documents.find(x=>x.id===id);if(!d||!d.dataUrl){notify('Arquivo documental não encontrado.');return}const a=document.createElement('a');a.href=d.dataUrl;a.download=(d.name||d.title||'documento').replace(/[\\/:*?"<>|]/g,'_');a.rel='noopener';document.body.appendChild(a);a.click();a.remove();notify('Download solicitado. Verifique a pasta de downloads do dispositivo.')}
async function shareDocument(id){const d=data.documents.find(x=>x.id===id);if(!d||!d.dataUrl){notify('Arquivo documental não encontrado.');return}try{if(!navigator.share){downloadDocument(id);notify('Compartilhamento direto não disponível neste navegador; o download foi solicitado.');return}const response=await fetch(d.dataUrl);const blob=await response.blob();const file=new File([blob],d.name||`${d.title||'documento'}.${d.mime==='application/pdf'?'pdf':'jpg'}`,{type:d.mime||blob.type||'application/octet-stream'});if(navigator.canShare&& !navigator.canShare({files:[file]})){downloadDocument(id);notify('Este navegador não permite compartilhar esse arquivo diretamente; o download foi solicitado.');return}await navigator.share({title:d.title||'Documento do veículo',text:`${d.title||'Documento'} · ${vehicleName(d.vehicleId)}`,files:[file]});}catch(e){if(e&&e.name==='AbortError')return;notify('Não foi possível compartilhar diretamente. Tente baixar o arquivo e compartilhar pelo dispositivo.')}}

function buildBackupObject(){return {format:'CivicGarageBackup',schemaVersion:1,exportedAt:new Date().toISOString(),data:normalizeData(JSON.parse(JSON.stringify(data)))}}

window.cgToggleTheme=function(){
  const current=data.settings.theme;
  data.settings.theme=(current==='dark'||(current==='system'&&document.documentElement.dataset.theme==='dark'))?'light':'dark';
  applyTheme();syncSettingsForm();persist('Configuração alterada','Tema: '+data.settings.theme);
};
await hydrateBlobs();requestPersistentStorage();wire();installExtensions();installV14Events();installBackgroundOptions();installV16Events();installV18Events();installGuideEvents();installSettingsEvents();installDecimalInputs();installUiEvents();installConfirmEvents();installTripEvents();installMergeEvents();installSearchEvents();installV17Events();installTabSync();installSheets();installTableLabels();installMoreMenus();installTimeAttack();
viradaAno();document.addEventListener('visibilitychange',()=>{if(!document.hidden)viradaAno()});
  if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(e=>{window.__swErr=String((e&&e.message)||e)});if(window.GFGaragem)window.GFGaragem.ligar({get data(){return data},$,esc,uid,money,fmtDate,today,isoDate,ymOf,recurringDue,vehicleById,vehicleName,activeVehicle,activeVehicles,persist,notify,openModal,closeModal,askConfirm,refreshAll,download,fuelMetrics,setPage,openDocumentForm,openRecordForm,openTimeAttack,PAGE_RENDER});
  if(window.GFJogo)window.GFJogo.ligar({get data(){return data},ta,$,esc,persist,notify,refreshAll,today,isoDate,shop,shopCredit,barrado,isClean,haversine,PAGE_RENDER,carSvg,prefCar,emLigacao:()=>!!CALL.quiet,temaPara:()=>themeStop()});
  if(window.GFViagem)window.GFViagem.ligar({ta,NAV,$,esc,notify,barrado,say,VOICES,VO,navSet,rtGraph,rtRota,rtTrechos,rtNaRua,rtKm,rtM,rtList,addrFind,myPosition,routeRuns,routeSummary,fmtDur,PAGE_RENDER,emLigacao:()=>!!CALL.quiet});
  if(window.GFChaves)chUi=window.GFChaves.ligar({$,ta,CARS,esc,notas:coNotas,espera:()=>Math.max(0,perfectAte-Date.now())});
  if(window.GFShow)window.GFShow.ligar({visivel,temSelo,openFines,SEC,chaves:()=>{const c=shop().ch;return {total:chTotal(c),camp:c.c.length,mapa:c.m,corrida:chCorrida(c),viagem:c.v,rota:c.r}},get data(){return data},ta,$,esc,notify,CARS,EXO,KART,CAR_COLORS,carColor,carSvg,PRECO,REVENDA,carLivre,shopBuy,shop,prefCar,money,isoDate,ymOf,download,PAGE_RENDER,
    escolherCarro:c=>{try{localStorage.setItem(CAR_KEY,JSON.stringify(carOk(c)))}catch(e){}taOptionsUi();drawMyCar();updateGauge()}});
  applyTheme();syncSettingsForm();refreshAll();setReportPreset('month');if(storageLoadIssue){const recoveryNotice=$('#storageRecoveryNotice');if(recoveryNotice){recoveryNotice.style.display='block';recoveryNotice.textContent='Atenção: '+storageLoadIssue+' As gravações estão bloqueadas para evitar sobrescrever os dados anteriores. Acesse “Backup e dados” e restaure um backup válido. Se não houver backup, não limpe os dados do navegador.'}}runSelfTests();
  denRota();

// Instalação: o arquivo continua sendo um HTML único. Para instalação PWA completa,
// use um endereço HTTPS (manifest + service worker).
(function setupInstall(){
  const btn=document.getElementById('installApp');
  if(!btn)return;
  let deferredPrompt=null;
  const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
  const refresh=()=>{if(isStandalone()){btn.style.display='none';} };
  const installDiagnostics=async()=>{
    const lines=[];
    const https=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
    lines.push('• Endereço seguro (HTTPS): '+(https?'sim':'NÃO — publique o app em HTTPS'));
    let sw='não suportado neste navegador';
    if('serviceWorker' in navigator){
      const reg=await navigator.serviceWorker.getRegistration().catch(()=>null);
      sw=navigator.serviceWorker.controller?'ativo'
        :(reg?'registrado, mas ainda não ativo — feche e reabra o app'
        :'NÃO registrado'+(window.__swErr?' ('+window.__swErr+')':''));
    }
    lines.push('• Service worker (sw.js): '+sw);
    try{const r=await fetch('manifest.webmanifest',{cache:'no-store'});const j=r.ok?await r.json():null;
      lines.push('• Manifesto (manifest.webmanifest): '+(j&&j.icons?'encontrado':'NÃO encontrado (HTTP '+r.status+')'));}
    catch(e){lines.push('• Manifesto (manifest.webmanifest): erro ao ler')}
    try{const r=await fetch('icon-512.png',{cache:'no-store'});lines.push('• Ícone 512 px: '+(r.ok?'encontrado':'NÃO encontrado (HTTP '+r.status+')'));}
    catch(e){lines.push('• Ícone 512 px: erro ao ler')}
    return lines.join('\n');
  };
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredPrompt=event;btn.style.display='';});
  window.addEventListener('appinstalled',()=>{deferredPrompt=null;btn.style.display='none';});
  btn.addEventListener('click',async()=>{
    if(isStandalone()){showPersistentNotice('A Garagem da Família Delgado Rocha já está aberta no modo aplicativo.');return;}
    if(deferredPrompt){deferredPrompt.prompt();try{await deferredPrompt.userChoice;}catch(e){}deferredPrompt=null;return;}
    const localFile=location.protocol==='file:';
    const msg=localFile
      ? 'Este arquivo não pode ser instalado. Para instalar, abra o app em um endereço HTTPS (onde a pasta do aplicativo estiver publicada) e use “Instalar aplicativo” no menu do navegador. Os dados não se transferem entre endereços: antes de trocar, exporte um backup em Backup e dados e importe-o no aplicativo instalado.'
      : 'A instalação automática não está disponível neste navegador. No Chrome, toque em ⋮ (menu) e escolha “Instalar aplicativo” ou “Adicionar à tela inicial”. Os dados não se transferem entre endereços: se a garagem aparecer vazia, importe o backup em Backup e dados.';
    const diag=await installDiagnostics();
    showPersistentNotice(msg+'\n\nDiagnóstico:\n'+diag);
  });
  refresh();
})();

let confirmResolve=null;
let confirmMode='bool';
function askConfirm(message){return new Promise(resolve=>{if(confirmResolve){confirmResolve(false);confirmResolve=null}$('#confirmText').textContent=message;confirmMode='bool';$('#confirmPwd').hidden=true;confirmResolve=resolve;$('#confirmBack').classList.add('open');setTimeout(()=>$('#confirmYes').focus(),30)})}
function askPassword(message){return new Promise(resolve=>{if(confirmResolve){confirmResolve(false);confirmResolve=null}$('#confirmText').textContent=message;confirmMode='pwd';$('#confirmPwd').hidden=false;$('#confirmPwd').value='';confirmResolve=resolve;$('#confirmBack').classList.add('open');setTimeout(()=>$('#confirmPwd').focus(),30)})}
let confirmExpected='';
function askTyped(message,expected){return new Promise(resolve=>{if(confirmResolve){confirmResolve(false);confirmResolve=null}$('#confirmText').textContent=message;confirmMode='type';confirmExpected=String(expected||'').trim().toLowerCase();const t=$('#confirmType');t.hidden=false;t.value='';t.placeholder=expected;$('#confirmYes').disabled=true;confirmResolve=resolve;$('#confirmBack').classList.add('open');setTimeout(()=>t.focus(),30)})}
function finishConfirm(ok){const mode=confirmMode;const pwd=$('#confirmPwd').value;if(mode==='type'&&ok&&$('#confirmType').value.trim().toLowerCase()!==confirmExpected)return;$('#confirmBack').classList.remove('open');$('#confirmPwd').value='';$('#confirmPwd').hidden=true;$('#confirmType').value='';$('#confirmType').hidden=true;$('#confirmYes').disabled=false;confirmMode='bool';const r=confirmResolve;confirmResolve=null;if(r)r(mode==='pwd'?(ok?pwd:null):ok);if(!ok&&externalChangePending&&!$('#modalBack').classList.contains('open'))reloadFromOtherTab()}
function installConfirmEvents(){
  $('#confirmYes').addEventListener('click',()=>finishConfirm(true));
  $('#confirmNo').addEventListener('click',()=>finishConfirm(false));
  $('#confirmPwd').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();finishConfirm(true)}});
  $('#confirmType').addEventListener('input',()=>{$('#confirmYes').disabled=$('#confirmType').value.trim().toLowerCase()!==confirmExpected});
  $('#confirmType').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();finishConfirm(true)}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#confirmBack').classList.contains('open')){e.preventDefault();finishConfirm(false)}});
}
})();
