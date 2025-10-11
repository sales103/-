const $ = (s, c=document)=>c.querySelector(s);
const $$ = (s, c=document)=>Array.from(c.querySelectorAll(s));
const fmtSAR = n => new Intl.NumberFormat('ar-SA',{style:'currency',currency:'SAR'}).format(+n||0);
const state = { farms:[], projects:[], finance:[], custody:[], settings:{user:'المدير', season:'موسم 2025', dark:true} };
const KEY='farm_pro_data_v1';

document.addEventListener('DOMContentLoaded', () => { load(); initNav(); initActions(); seedIfEmpty(); renderAll(); });

function load(){ try{ const s=localStorage.getItem(KEY); if(s) Object.assign(state, JSON.parse(s)); }catch(e){} }
function save(){ localStorage.setItem(KEY, JSON.stringify(state)); toast('تم الحفظ'); }
function seedIfEmpty(){
  if(state.farms.length) return;
  const f1={id:uid(), name:'مزرعة الشمال', area:120, location:'القصيم', manager:'أبو تركي', status:'نشطة', createdAt:today()};
  const f2={id:uid(), name:'مزرعة الوادي', area:80, location:'حائل', manager:'سالم', status:'نشطة', createdAt:today()};
  state.farms.push(f1,f2);
  state.projects.push(
    {id:uid(), name:'قمح 2025', farmId:f1.id, crop:'قمح', area:60, budget:150000, status:'نشط', createdAt:today()},
    {id:uid(), name:'نخيل تمور', farmId:f2.id, crop:'نخل', area:40, budget:90000, status:'نشط', createdAt:today()}
  );
  state.finance.push(
    {id:uid(), date:today(), type:'income', project:'قمح 2025', amount:25000, description:'بيع دفعة'},
    {id:uid(), date:today(), type:'expense', project:'نخيل تمور', amount:12000, description:'أسمدة'}
  );
  state.custody.push({id:uid(), date:today(), holder:'أبو تركي', type:'deposit', amount:5000, description:'عهدة تشغيل', balance:5000});
  save();
}

function initNav(){
  $$('.navbar button').forEach(btn=>btn.addEventListener('click', ()=>{
    $$('.navbar button').forEach(b=>b.classList.remove('active')); btn.classList.add('active');
    const tab=btn.dataset.tab; $$('.view').forEach(v=>v.classList.remove('active')); $('#tab-'+tab).classList.add('active');
    if(tab==='dashboard') drawCharts();
  }));
}

function initActions(){
  $('#btnDarkMode').onclick = ()=>{ document.body.classList.toggle('light'); state.settings.dark=!document.body.classList.contains('light'); save(); };
  $('#btnBackup').onclick = exportJSON;
  $('#importInput').onchange = importJSON;
  $('#btnAddFarm').onclick = ()=> openForm('إضافة مزرعة',[
    {name:'name',label:'اسم المزرعة',required:true},
    {name:'area',label:'المساحة (هـ)',type:'number',min:0},
    {name:'location',label:'الموقع'},
    {name:'manager',label:'المسؤول'},
    {name:'status',label:'الحالة',type:'select',options:['نشطة','متوقفة']},
  ], data=>{ state.farms.push({id:uid(), createdAt:today(), ...data}); persistRenderFarms(); });
  $('#searchFarm').oninput = renderFarms;

  $('#btnAddProject').onclick = ()=> openForm('مشروع جديد',[
    {name:'name',label:'اسم المشروع',required:true},
    {name:'farmId',label:'المزرعة',type:'select',options: state.farms.map(f=>({value:f.id,label:f.name}))},
    {name:'crop',label:'نوع المحصول'},
    {name:'area',label:'المساحة',type:'number',min:0},
    {name:'budget',label:'الميزانية',type:'number',min:0},
    {name:'status',label:'الحالة',type:'select',options:['نشط','متوقف','منتهي']},
  ], data=>{ state.projects.push({id:uid(), createdAt:today(), ...data}); persistRenderProjects(); });

  $('#btnAddTxn').onclick = ()=> openForm('حركة مالية',[
    {name:'type',label:'النوع',type:'select',options:[{value:'income',label:'إيراد'},{value:'expense',label:'مصروف'}]},
    {name:'project',label:'المشروع'},
    {name:'amount',label:'المبلغ',type:'number',min:0},
    {name:'description',label:'البيان'},
  ], data=>{ state.finance.push({id:uid(), date:today(), ...data}); persistRenderFinance(); });

  $('#filterType').onchange = renderFinance;

  $('#btnAddCustody').onclick = ()=> openForm('حركة عهدة',[
    {name:'holder',label:'صاحب العهدة',required:true,value:'أبو تركي'},
    {name:'type',label:'النوع',type:'select',options:[{value:'deposit',label:'إيداع'},{value:'withdraw',label:'سحب'}]},
    {name:'amount',label:'المبلغ',type:'number',min:0},
    {name:'description',label:'البيان'},
  ], data=>{
    let balance = state.custody.reduce((s,i)=> i.type==='deposit'? s+ +i.amount : s- +i.amount, 0);
    const amt = +data.amount||0; balance = data.type==='deposit'? balance+amt : balance-amt;
    state.custody.push({id:uid(), date:today(), balance, ...data}); persistRenderCustody();
  });

  $('#btnSaveSettings').onclick = ()=>{ state.settings.user=$('#inpUser').value.trim()||'المدير'; state.settings.season=$('#inpSeason').value.trim()||'موسم'; $('#currentUser').textContent=state.settings.user; save(); };
  $('#btnClear').onclick = ()=>{ if(confirm('هل أنت متأكد من مسح جميع البيانات؟')){ localStorage.removeItem(KEY); location.reload(); } };

  $('#btnExportCSV').onclick = exportCSV;
  $('#btnExportJSON').onclick = exportJSON;
  $('#btnExportPDF').onclick = exportPDF;

  $$('#tab-reports .report-card').forEach(card=> card.onclick = ()=> toast('سيتم إنشاء تقرير: '+card.dataset.report));
}

function renderAll(){
  $('#currentUser').textContent = state.settings.user;
  renderFarms(); renderProjects(); renderFinance(); renderCustody(); updateKPI(); drawCharts();
  const filterFarm = $('#filterFarm');
  filterFarm.innerHTML = '<option value=\"\">كل المزارع</option>' + state.farms.map(f=>`<option value=\"${f.id}\">${f.name}</option>`).join('');
}
function updateKPI(){
  $('#kpiFarms').textContent = state.farms.length;
  $('#kpiProjects').textContent = state.projects.length;
  const income = sum(state.finance.filter(t=>t.type==='income').map(t=>+t.amount));
  const expense = sum(state.finance.filter(t=>t.type==='expense').map(t=>+t.amount));
  $('#kpiIncome').textContent = fmtSAR(income);
  $('#kpiExpense').textContent = fmtSAR(expense);
}
function renderFarms(){
  const q = ($('#searchFarm').value||'').toLowerCase();
  const rows = state.farms.filter(f=>[f.name,f.location,f.manager].join(' ').toLowerCase().includes(q)).map(f=>`<tr>
    <td>${f.id}</td><td>${f.name}</td><td>${f.area}</td><td>${f.location||'-'}</td><td>${f.manager||'-'}</td><td>${f.status||'-'}</td>
    <td class="actions"><button class="secondary" onclick="editFarm('${f.id}')"><i class="fa-solid fa-pen-to-square"></i></button>
    <button class="danger" onclick="del('farms','${f.id}', persistRenderFarms)"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('');
  $('#tblFarms').innerHTML = rows || `<tr><td colspan="7" style="text-align:center;color:#94a3b8">لا توجد بيانات</td></tr>`;
}
function persistRenderFarms(){ save(); renderFarms(); renderProjects(); updateKPI(); drawCharts(); }

function renderProjects(){
  const farmFilter = $('#filterFarm').value;
  const rows = state.projects.filter(p=> !farmFilter || p.farmId==farmFilter).map(p=>{
    const farm = state.farms.find(f=>f.id==p.farmId);
    return `<tr>
      <td>${p.id}</td><td>${p.name}</td><td>${farm?farm.name:'-'}</td><td>${p.crop||'-'}</td><td>${p.area||'-'}</td>
      <td>${fmtSAR(p.budget||0)}</td><td>${p.status||'-'}</td>
      <td class="actions"><button class="secondary" onclick="editProject('${p.id}')"><i class="fa-solid fa-pen-to-square"></i></button>
      <button class="danger" onclick="del('projects','${p.id}', persistRenderProjects)"><i class="fa-solid fa-trash"></i></button></td></tr>`;
  }).join('');
  $('#tblProjects').innerHTML = rows || `<tr><td colspan="8" style="text-align:center;color:#94a3b8">لا توجد بيانات</td></tr>`;
}
function persistRenderProjects(){ save(); renderProjects(); updateKPI(); drawCharts(); }

function renderFinance(){
  const t = $('#filterType').value;
  const rows = state.finance.filter(x=> !t || x.type===t).map(x=>`<tr>
      <td>${x.id}</td><td>${x.date}</td><td>${x.type==='income'?'إيراد':'مصروف'}</td><td>${x.project||'-'}</td><td>${fmtSAR(x.amount||0)}</td><td>${x.description||'-'}</td>
      <td class="actions"><button class="danger" onclick="del('finance','${x.id}', persistRenderFinance)"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('');
  $('#tblFinance').innerHTML = rows || `<tr><td colspan="7" style="text-align:center;color:#94a3b8">لا توجد بيانات</td></tr>`;
}
function persistRenderFinance(){ save(); renderFinance(); updateKPI(); drawCharts(); }

function renderCustody(){
  let balance = 0;
  const rows = state.custody.map(c=>{ balance = c.type==='deposit'? balance + (+c.amount||0) : balance - (+c.amount||0);
    return `<tr><td>${c.id}</td><td>${c.date}</td><td>${c.holder||'-'}</td><td>${c.type==='deposit'?'إيداع':'سحب'}</td>
    <td>${fmtSAR(c.amount||0)}</td><td>${fmtSAR(balance)}</td><td>${c.description||'-'}</td>
    <td class="actions"><button class="danger" onclick="del('custody','${c.id}', persistRenderCustody)"><i class="fa-solid fa-trash"></i></button></td></tr>`; }).join('');
  $('#tblCustody').innerHTML = rows || `<tr><td colspan="8" style="text-align:center;color:#94a3b8">لا توجد بيانات</td></tr>`;
}
function persistRenderCustody(){ save(); renderCustody(); }

window.editFarm = id => { const f=state.farms.find(x=>x.id==id);
  openForm('تعديل مزرعة',[
    {name:'name',label:'اسم المزرعة',required:true,value:f.name},
    {name:'area',label:'المساحة (هـ)',type:'number',value:f.area},
    {name:'location',label:'الموقع',value:f.location},
    {name:'manager',label:'المسؤول',value:f.manager},
    {name:'status',label:'الحالة',type:'select',options:['نشطة','متوقفة'],value:f.status},
  ], data=>{ Object.assign(f,data); persistRenderFarms(); });
};
window.editProject = id => { const p=state.projects.find(x=>x.id==id);
  openForm('تعديل مشروع',[
    {name:'name',label:'اسم المشروع',required:true,value:p.name},
    {name:'farmId',label:'المزرعة',type:'select',options:state.farms.map(f=>({value:f.id,label:f.name})),value:p.farmId},
    {name:'crop',label:'نوع المحصول',value:p.crop},
    {name:'area',label:'المساحة',type:'number',value:p.area},
    {name:'budget',label:'الميزانية',type:'number',value:p.budget},
    {name:'status',label:'الحالة',type:'select',options:['نشط','متوقف','منتهي'],value:p.status},
  ], data=>{ Object.assign(p,data); persistRenderProjects(); });
};

function del(collection,id, cb){ if(!confirm('تأكيد الحذف؟')) return; state[collection]=state[collection].filter(x=>x.id!=id); cb(); save(); }

function openForm(title, fields, onOk){
  const dlg = $('#modalForm'); $('#modalTitle').textContent = title; const wrap = $('#modalFields'); wrap.innerHTML='';
  fields.forEach(f=>{ const label=document.createElement('label'); label.innerHTML=`${f.label}${f.required?'<span style="color:#22c55e"> *</span>':''}`; let input;
    if(f.type==='select'){ input=document.createElement('select'); (f.options||[]).forEach(opt=>{ const o=document.createElement('option'); if(typeof opt==='object'){ o.value=opt.value; o.textContent=opt.label; } else { o.value=o.textContent=opt; } input.appendChild(o); }); }
    else if(f.type==='textarea'){ input=document.createElement('textarea'); input.rows=3; }
    else { input=document.createElement('input'); input.type=f.type||'text'; if(f.min!==undefined) input.min=f.min; }
    input.name=f.name; input.value=f.value??''; label.appendChild(input); wrap.appendChild(label); });
  dlg.showModal();
  dlg.onclose=()=>{ if(dlg.returnValue==='ok'){ const data={}; fields.forEach(f=>{ const el=wrap.querySelector(`[name="${f.name}"]`); const val=el.value.trim(); if(f.required && !val){ toast('يرجى تعبئة: '+f.label); return; } data[f.name]=(f.type==='number')?(+val||0):val; }); onOk(data); } };
}

let chart1, chart2;
function drawCharts(){
  const farms=state.farms; const counts=farms.map(f=> state.projects.filter(p=>p.farmId==f.id).length );
  const ctx1=$('#chartProjects'); chart1 && chart1.destroy();
  chart1=new Chart(ctx1,{type:'doughnut',data:{labels:farms.map(f=>f.name),datasets:[{data:counts}]} , options:{plugins:{legend:{labels:{color:'#e5e7eb'}}}}});
  const income=sum(state.finance.filter(t=>t.type==='income').map(t=>+t.amount));
  const expense=sum(state.finance.filter(t=>t.type==='expense').map(t=>+t.amount));
  const ctx2=$('#chartFinance'); chart2 && chart2.destroy();
  chart2=new Chart(ctx2,{type:'bar',data:{labels:['إيرادات','مصروفات'],datasets:[{label:'SAR',data:[income,expense]}]},
    options:{scales:{x:{ticks:{color:'#e5e7eb'}},y:{ticks:{color:'#e5e7eb'}}},plugins:{legend:{labels:{color:'#e5e7eb'}}}}});
}

function exportCSV(){
  const rows=[['نوع','تاريخ','مشروع','مبلغ','بيان'],...state.finance.map(t=>[t.type,t.date,t.project,t.amount,t.description])];
  const csv=rows.map(r=>r.map(x=>`"${(x??'').toString().replace(/"/g,'""')}"`).join(',')).join('\n'); download(csv,'text/csv','finance.csv');
}
function exportJSON(){ download(JSON.stringify(state,null,2),'application/json','farm_data.json'); }
async function exportPDF(){
  const w=window.open('','_blank');
  const html=`<html dir="rtl"><head><title>تقرير مالي</title></head><body>
  <h2>تقرير مالي</h2><table border="1" cellpadding="8" cellspacing="0">
  <tr><th>النوع</th><th>التاريخ</th><th>المشروع</th><th>المبلغ</th><th>البيان</th></tr>
  ${state.finance.map(t=>`<tr><td>${t.type==='income'?'إيراد':'مصروف'}</td><td>${t.date}</td><td>${t.project||'-'}</td><td>${fmtSAR(t.amount)}</td><td>${t.description||''}</td></tr>`).join('')}</table>
  <script>window.print();<\/script></body></html>`;
  w.document.write(html); w.document.close();
}
function importJSON(e){
  const file=e.target.files[0]; if(!file) return; const reader=new FileReader();
  reader.onload=()=>{ try{ const obj=JSON.parse(reader.result); Object.assign(state,obj); save(); renderAll(); toast('تم الاستيراد'); }catch(err){ alert('ملف غير صالح'); } };
  reader.readAsText(file);
}
function download(content,mime,name){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([content],{type:mime})); a.download=name; a.click(); URL.revokeObjectURL(a.href); }
function uid(){ return Math.random().toString(36).slice(2,9); }
function today(){ return new Date().toLocaleDateString('ar-SA'); }
function toast(msg){ const div=document.createElement('div'); div.className='toast'; div.textContent=msg; $('#toast').appendChild(div); setTimeout(()=>div.remove(),2500); }
const sum = arr => arr.reduce((a,b)=>a+(+b||0),0);
