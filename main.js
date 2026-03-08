'use strict';

/* =============================================
   نظام إدارة العقارات – main.js
   ============================================= */

const STORE_KEY = 'realestate_v2';

// ─── Default Data ────────────────────────────
const DEFAULT_DATA = {
  settings: {
    user: 'المدير',
    company: 'شركة العقارات',
    currency: 'SAR',
    fiscalYear: '2025',
  },
  properties: [],
  units: [],
  tenants: [],
  contracts: [],
  payments: [],
  expenses: [],
};

// ─── Currency Labels ─────────────────────────
const CURRENCIES = {
  SAR: 'ريال', AED: 'درهم', KWD: 'دينار', QAR: 'ريال', EGP: 'جنيه', JOD: 'دينار'
};

// ─── Property Types ───────────────────────────
const PROPERTY_TYPES = {
  residential: 'سكني',
  commercial: 'تجاري',
  villa: 'فيلا',
  land: 'أرض',
  warehouse: 'مستودع',
};

// ─── Unit Types ───────────────────────────────
const UNIT_TYPES = {
  apartment: 'شقة',
  studio: 'استوديو',
  room: 'غرفة',
  shop: 'محل تجاري',
  office: 'مكتب',
  warehouse: 'مستودع',
  villa: 'فيلا',
  floor: 'دور كامل',
};

// ─── Status Labels ────────────────────────────
const UNIT_STATUS = {
  available: { label: 'شاغرة', cls: 'badge-success' },
  rented:    { label: 'مؤجرة', cls: 'badge-warning' },
  maintenance: { label: 'صيانة', cls: 'badge-danger' },
};

const CONTRACT_STATUS = {
  active:    { label: 'نشط', cls: 'badge-success' },
  expired:   { label: 'منتهي', cls: 'badge-danger' },
  cancelled: { label: 'ملغي', cls: 'badge-neutral' },
};

const PAYMENT_STATUS = {
  paid:    { label: 'مدفوع', cls: 'badge-success' },
  pending: { label: 'قيد الانتظار', cls: 'badge-warning' },
  overdue: { label: 'متأخر', cls: 'badge-danger' },
};

const PAYMENT_TYPES = {
  rent:    'إيجار',
  deposit: 'تأمين',
  late_fee: 'غرامة تأخير',
  other:   'أخرى',
};

const PAYMENT_METHODS = {
  cash:     'نقدي',
  transfer: 'تحويل بنكي',
  check:    'شيك',
  card:     'بطاقة',
};

const EXPENSE_TYPES = {
  maintenance: 'صيانة',
  utilities:   'مرافق',
  insurance:   'تأمين',
  tax:         'ضرائب',
  management:  'إدارة',
  other:       'أخرى',
};

// ─── App State ────────────────────────────────
let db = {};
let charts = {};
let currentTab = 'dashboard';
let editingId = null;
let editingType = null;
let currentReport = null;

// ─── Utilities ────────────────────────────────
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmt = (n) => Number(n || 0).toLocaleString('ar-SA');
const fmtCurrency = (n) => `${fmt(n)} ${CURRENCIES[db.settings?.currency] || 'ريال'}`;
const today = () => new Date().toISOString().split('T')[0];

function daysUntil(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((d - now) / 86400000);
}

function formatDate(d) {
  if (!d) return '—';
  const parts = d.split('-');
  if (parts.length !== 3) return d;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// ─── Persistence ──────────────────────────────
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch(e) {}
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    db = raw ? JSON.parse(raw) : structuredClone(DEFAULT_DATA);
    // Ensure all keys exist
    for (const k in DEFAULT_DATA) {
      if (db[k] === undefined) db[k] = DEFAULT_DATA[k];
    }
  } catch(e) {
    db = structuredClone(DEFAULT_DATA);
  }
}

// ─── Toast ────────────────────────────────────
function toast(msg, type = 'success') {
  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="fa-solid ${icons[type]}"></i><span>${msg}</span>`;
  document.getElementById('toastContainer').appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, 3000);
}

// ─── Modal System ─────────────────────────────
function openModal(title, fields, onSave, wide = false) {
  const overlay = document.getElementById('modalOverlay');
  const container = document.getElementById('modalContainer');
  document.getElementById('modalTitle').textContent = title;

  container.classList.toggle('wide', wide);

  const fieldsDiv = document.getElementById('modalFields');
  fieldsDiv.innerHTML = fields.map(f => renderField(f)).join('');

  overlay.style.display = 'flex';
  overlay.classList.remove('hidden');

  const form = document.getElementById('modalForm');
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = collectFormData(fields);
    if (onSave(data)) closeModal();
  };
}

function renderField(f) {
  const cls = f.full ? ' full-width' : '';
  if (f.type === 'select') {
    const opts = Object.entries(f.options || {})
      .map(([v, l]) => `<option value="${v}" ${f.value === v ? 'selected' : ''}>${l}</option>`)
      .join('');
    return `<div class="field-group${cls}">
      <label>${f.label}${f.required ? ' *' : ''}</label>
      <select name="${f.name}" class="input" ${f.required ? 'required' : ''}>
        ${f.placeholder ? `<option value="">— ${f.placeholder} —</option>` : ''}
        ${opts}
      </select>
    </div>`;
  }
  if (f.type === 'textarea') {
    return `<div class="field-group${cls}">
      <label>${f.label}${f.required ? ' *' : ''}</label>
      <textarea name="${f.name}" class="input" placeholder="${f.placeholder || ''}"
        ${f.required ? 'required' : ''}>${f.value || ''}</textarea>
    </div>`;
  }
  return `<div class="field-group${cls}">
    <label>${f.label}${f.required ? ' *' : ''}</label>
    <input type="${f.type || 'text'}" name="${f.name}" class="input"
      value="${f.value || ''}" placeholder="${f.placeholder || ''}"
      ${f.required ? 'required' : ''} ${f.min !== undefined ? `min="${f.min}"` : ''}>
  </div>`;
}

function collectFormData(fields) {
  const form = document.getElementById('modalForm');
  const data = {};
  fields.forEach(f => {
    const el = form.elements[f.name];
    if (el) data[f.name] = el.value;
  });
  return data;
}

function closeModal() {
  const overlay = document.getElementById('modalOverlay');
  overlay.classList.add('hidden');
  overlay.style.display = 'none';
  editingId = null;
  editingType = null;
}

// ─── Navigation ───────────────────────────────
function initNav() {
  document.querySelectorAll('.nav-item[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
      // Close sidebar on mobile
      if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('mobile-open');
      }
    });
  });

  document.getElementById('sidebarToggle').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    if (window.innerWidth <= 768) {
      sidebar.classList.toggle('mobile-open');
    } else {
      sidebar.classList.toggle('collapsed');
      document.querySelector('.main-wrapper').classList.toggle('expanded');
    }
  });
}

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  const view = document.getElementById(`tab-${tab}`);
  if (view) view.classList.add('active');
  const btn = document.querySelector(`.nav-item[data-tab="${tab}"]`);
  if (btn) btn.classList.add('active');

  const titles = {
    dashboard: 'لوحة القيادة',
    properties: 'العقارات',
    units: 'الوحدات العقارية',
    tenants: 'المستأجرون',
    contracts: 'عقود الإيجار',
    payments: 'المدفوعات',
    expenses: 'المصروفات والصيانة',
    reports: 'التقارير',
    settings: 'الإعدادات',
  };
  document.getElementById('pageTitle').textContent = titles[tab] || tab;

  const renderMap = {
    dashboard: renderDashboard,
    properties: renderProperties,
    units: renderUnits,
    tenants: renderTenants,
    contracts: renderContracts,
    payments: renderPayments,
    expenses: renderExpenses,
  };
  if (renderMap[tab]) renderMap[tab]();
}

// ─── Dashboard ────────────────────────────────
function renderDashboard() {
  const totalProps = db.properties.length;
  const totalUnits = db.units.length;
  const occupied = db.units.filter(u => u.status === 'rented').length;
  const vacant = db.units.filter(u => u.status === 'available').length;
  const totalRevenue = db.payments.filter(p => p.status === 'paid').reduce((s, p) => s + (+p.amount || 0), 0);
  const activeTenants = db.tenants.length;

  document.getElementById('kpiProperties').textContent = totalProps;
  document.getElementById('kpiUnits').textContent = totalUnits;
  document.getElementById('kpiOccupied').textContent = occupied;
  document.getElementById('kpiVacant').textContent = vacant;
  document.getElementById('kpiRevenue').textContent = fmtCurrency(totalRevenue);
  document.getElementById('kpiTenants').textContent = activeTenants;

  const rate = totalUnits > 0 ? Math.round(occupied / totalUnits * 100) : 0;
  document.getElementById('kpiOccupiedRate').textContent = `${rate}% نسبة الإشغال`;

  // Update nav badges
  document.getElementById('badgeProperties').textContent = totalProps;
  document.getElementById('badgeUnits').textContent = totalUnits;
  document.getElementById('badgeTenants').textContent = activeTenants;
  document.getElementById('badgeContracts').textContent = db.contracts.filter(c => c.status === 'active').length;

  renderOccupancyChart();
  renderRevenueChart();
  renderTypesChart();
  renderExpiringContracts();
}

function renderOccupancyChart() {
  const ctx = document.getElementById('chartOccupancy').getContext('2d');
  if (charts.occupancy) charts.occupancy.destroy();

  const occupied = db.units.filter(u => u.status === 'rented').length;
  const vacant = db.units.filter(u => u.status === 'available').length;
  const maintenance = db.units.filter(u => u.status === 'maintenance').length;

  charts.occupancy = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['مؤجرة', 'شاغرة', 'صيانة'],
      datasets: [{
        data: [occupied, vacant, maintenance],
        backgroundColor: ['#10b981', '#6366f1', '#ef4444'],
        borderWidth: 0,
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: { position: 'bottom', labels: { color: '#9095b0', font: { family: 'Tajawal', size: 12 }, padding: 16 } },
      },
    },
  });
}

function renderRevenueChart() {
  const ctx = document.getElementById('chartRevenue').getContext('2d');
  if (charts.revenue) charts.revenue.destroy();

  const months = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const year = db.settings?.fiscalYear || new Date().getFullYear().toString();
  const revenueByMonth = Array(12).fill(0);
  const expensesByMonth = Array(12).fill(0);

  db.payments.filter(p => p.status === 'paid' && p.date?.startsWith(year)).forEach(p => {
    const m = parseInt(p.date.split('-')[1]) - 1;
    revenueByMonth[m] += +p.amount || 0;
  });

  db.expenses.filter(e => e.date?.startsWith(year)).forEach(e => {
    const m = parseInt(e.date.split('-')[1]) - 1;
    expensesByMonth[m] += +e.amount || 0;
  });

  charts.revenue = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: months,
      datasets: [
        {
          label: 'الإيرادات',
          data: revenueByMonth,
          backgroundColor: 'rgba(16,185,129,.7)',
          borderRadius: 4,
        },
        {
          label: 'المصروفات',
          data: expensesByMonth,
          backgroundColor: 'rgba(239,68,68,.7)',
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: '#9095b0', font: { family: 'Tajawal', size: 11 }, padding: 12 } },
      },
      scales: {
        x: { ticks: { color: '#9095b0', font: { family: 'Tajawal', size: 10 } }, grid: { display: false } },
        y: { ticks: { color: '#9095b0', font: { family: 'Tajawal', size: 10 } }, grid: { color: 'rgba(255,255,255,.04)' } },
      },
    },
  });
}

function renderTypesChart() {
  const ctx = document.getElementById('chartTypes').getContext('2d');
  if (charts.types) charts.types.destroy();

  const counts = {};
  db.properties.forEach(p => { counts[p.type] = (counts[p.type] || 0) + 1; });

  charts.types = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: Object.keys(counts).map(k => PROPERTY_TYPES[k] || k),
      datasets: [{
        label: 'عدد العقارات',
        data: Object.values(counts),
        backgroundColor: ['#6366f1','#10b981','#f59e0b','#ef4444','#06b6d4','#8b5cf6'],
        borderRadius: 6,
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#9095b0', font: { family: 'Tajawal', size: 11 } }, grid: { display: false } },
        y: { ticks: { color: '#9095b0', font: { family: 'Tajawal', size: 11 } }, grid: { color: 'rgba(255,255,255,.04)' } },
      },
    },
  });
}

function renderExpiringContracts() {
  const container = document.getElementById('expiringContracts');
  const active = db.contracts
    .filter(c => c.status === 'active')
    .map(c => ({ ...c, days: daysUntil(c.endDate) }))
    .filter(c => c.days <= 60)
    .sort((a, b) => a.days - b.days);

  if (!active.length) {
    container.innerHTML = `<div class="empty-state">
      <i class="fa-solid fa-circle-check"></i>
      <p>لا توجد عقود منتهية خلال 60 يوم</p>
    </div>`;
    return;
  }

  container.innerHTML = active.map(c => {
    const tenant = db.tenants.find(t => t.id === c.tenantId);
    const unit = db.units.find(u => u.id === c.unitId);
    const urgent = c.days <= 14;
    return `<div class="expiring-item">
      <div class="name">${tenant?.name || '—'} – ${unit?.number || '—'}</div>
      <div class="days ${urgent ? 'urgent' : ''}">${c.days <= 0 ? 'منتهي' : `${c.days} يوم`}</div>
    </div>`;
  }).join('');
}

// ─── Properties ───────────────────────────────
function renderProperties() {
  const search = (document.getElementById('searchProperty')?.value || '').toLowerCase();
  const typeFilter = document.getElementById('filterPropertyType')?.value || '';

  let items = db.properties.filter(p => {
    const match = p.name.toLowerCase().includes(search) ||
      (p.location || '').toLowerCase().includes(search);
    const tMatch = !typeFilter || p.type === typeFilter;
    return match && tMatch;
  });

  const tbody = document.getElementById('tblProperties');
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="no-data"><i class="fa-solid fa-building" style="opacity:.3;font-size:1.5rem;display:block;margin-bottom:.5rem"></i>لا توجد عقارات مضافة</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map((p, i) => {
    const propUnits = db.units.filter(u => u.propertyId === p.id);
    const rented = propUnits.filter(u => u.status === 'rented').length;
    const monthlyRent = propUnits.filter(u => u.status === 'rented').reduce((s, u) => s + (+u.rent || 0), 0);
    const statusCls = p.status === 'active' ? 'badge-success' : p.status === 'inactive' ? 'badge-neutral' : 'badge-warning';
    const statusLabel = p.status === 'active' ? 'نشط' : p.status === 'inactive' ? 'غير نشط' : 'تحت الصيانة';
    return `<tr>
      <td>${i + 1}</td>
      <td><strong>${p.name}</strong></td>
      <td><span class="status-badge badge-info">${PROPERTY_TYPES[p.type] || p.type}</span></td>
      <td>${p.location || '—'}</td>
      <td>${propUnits.length}</td>
      <td>${rented} / ${propUnits.length}</td>
      <td>${fmtCurrency(monthlyRent)}</td>
      <td><span class="status-badge ${statusCls}">${statusLabel}</span></td>
      <td class="actions-cell">
        <button class="btn-icon edit" onclick="editProperty('${p.id}')" title="تعديل"><i class="fa-solid fa-pen"></i></button>
        <button class="btn-icon delete" onclick="deleteProperty('${p.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function addPropertyModal(id) {
  const existing = id ? db.properties.find(p => p.id === id) : null;
  openModal(
    existing ? 'تعديل عقار' : 'إضافة عقار جديد',
    [
      { name: 'name', label: 'اسم العقار', required: true, value: existing?.name || '' },
      { name: 'type', label: 'نوع العقار', type: 'select', required: true, value: existing?.type, placeholder: 'اختر النوع', options: PROPERTY_TYPES },
      { name: 'location', label: 'الموقع / العنوان', required: true, value: existing?.location || '', full: true },
      { name: 'area', label: 'المساحة الإجمالية (م²)', type: 'number', min: 0, value: existing?.area || '' },
      { name: 'floors', label: 'عدد الطوابق', type: 'number', min: 0, value: existing?.floors || '' },
      { name: 'status', label: 'الحالة', type: 'select', required: true, value: existing?.status || 'active', options: { active: 'نشط', inactive: 'غير نشط', maintenance: 'تحت الصيانة' } },
      { name: 'owner', label: 'المالك', value: existing?.owner || '' },
      { name: 'notes', label: 'ملاحظات', type: 'textarea', value: existing?.notes || '', full: true },
    ],
    (data) => {
      if (!data.name || !data.type || !data.location) { toast('يرجى تعبئة الحقول المطلوبة', 'error'); return false; }
      if (existing) {
        Object.assign(existing, data);
        toast('تم تعديل العقار بنجاح');
      } else {
        db.properties.push({ id: uid(), ...data });
        toast('تم إضافة العقار بنجاح');
      }
      save();
      renderProperties();
      return true;
    }
  );
}

window.editProperty = (id) => addPropertyModal(id);
window.deleteProperty = (id) => {
  if (!confirm('هل أنت متأكد من حذف هذا العقار وجميع بياناته؟')) return;
  db.properties = db.properties.filter(p => p.id !== id);
  db.units = db.units.filter(u => u.propertyId !== id);
  save();
  renderProperties();
  toast('تم حذف العقار', 'info');
};

// ─── Units ────────────────────────────────────
function renderUnits() {
  const search = (document.getElementById('searchUnit')?.value || '').toLowerCase();
  const propFilter = document.getElementById('filterUnitProperty')?.value || '';
  const statusFilter = document.getElementById('filterUnitStatus')?.value || '';

  // Populate property filter
  const sel = document.getElementById('filterUnitProperty');
  if (sel) {
    const cur = sel.value;
    sel.innerHTML = `<option value="">كل العقارات</option>` +
      db.properties.map(p => `<option value="${p.id}" ${cur === p.id ? 'selected' : ''}>${p.name}</option>`).join('');
  }

  let items = db.units.filter(u => {
    const prop = db.properties.find(p => p.id === u.propertyId);
    const match = u.number.toLowerCase().includes(search) ||
      (prop?.name || '').toLowerCase().includes(search);
    const pMatch = !propFilter || u.propertyId === propFilter;
    const sMatch = !statusFilter || u.status === statusFilter;
    return match && pMatch && sMatch;
  });

  const tbody = document.getElementById('tblUnits');
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="no-data"><i class="fa-solid fa-door-open" style="opacity:.3;font-size:1.5rem;display:block;margin-bottom:.5rem"></i>لا توجد وحدات مضافة</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map((u, i) => {
    const prop = db.properties.find(p => p.id === u.propertyId);
    const st = UNIT_STATUS[u.status] || { label: u.status, cls: 'badge-neutral' };
    const contract = db.contracts.find(c => c.unitId === u.id && c.status === 'active');
    const tenant = contract ? db.tenants.find(t => t.id === contract.tenantId) : null;
    return `<tr>
      <td>${i + 1}</td>
      <td><strong>${u.number}</strong></td>
      <td>${prop?.name || '—'}</td>
      <td>${UNIT_TYPES[u.type] || u.type}</td>
      <td>${u.area || '—'}</td>
      <td>${u.floor || '—'}</td>
      <td>${fmtCurrency(u.rent)}</td>
      <td><span class="status-badge ${st.cls}">${st.label}</span></td>
      <td>${tenant?.name || '—'}</td>
      <td class="actions-cell">
        <button class="btn-icon edit" onclick="editUnit('${u.id}')" title="تعديل"><i class="fa-solid fa-pen"></i></button>
        <button class="btn-icon delete" onclick="deleteUnit('${u.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function addUnitModal(id) {
  const existing = id ? db.units.find(u => u.id === id) : null;
  const propOptions = {};
  db.properties.forEach(p => { propOptions[p.id] = p.name; });

  openModal(
    existing ? 'تعديل وحدة' : 'إضافة وحدة جديدة',
    [
      { name: 'propertyId', label: 'العقار', type: 'select', required: true, value: existing?.propertyId, placeholder: 'اختر العقار', options: propOptions },
      { name: 'number', label: 'رقم / اسم الوحدة', required: true, value: existing?.number || '' },
      { name: 'type', label: 'نوع الوحدة', type: 'select', required: true, value: existing?.type, placeholder: 'اختر النوع', options: UNIT_TYPES },
      { name: 'floor', label: 'الطابق', type: 'number', value: existing?.floor || '' },
      { name: 'area', label: 'المساحة (م²)', type: 'number', min: 0, value: existing?.area || '' },
      { name: 'rooms', label: 'عدد الغرف', type: 'number', min: 0, value: existing?.rooms || '' },
      { name: 'rent', label: 'الإيجار الشهري', type: 'number', min: 0, required: true, value: existing?.rent || '' },
      { name: 'status', label: 'الحالة', type: 'select', required: true, value: existing?.status || 'available', options: { available: 'شاغرة', rented: 'مؤجرة', maintenance: 'صيانة' } },
      { name: 'description', label: 'وصف الوحدة', type: 'textarea', value: existing?.description || '', full: true },
    ],
    (data) => {
      if (!data.propertyId || !data.number || !data.type || !data.rent) {
        toast('يرجى تعبئة الحقول المطلوبة', 'error'); return false;
      }
      if (existing) {
        Object.assign(existing, data);
        toast('تم تعديل الوحدة بنجاح');
      } else {
        db.units.push({ id: uid(), ...data });
        toast('تم إضافة الوحدة بنجاح');
      }
      save();
      renderUnits();
      return true;
    }
  );
}

window.editUnit = (id) => addUnitModal(id);
window.deleteUnit = (id) => {
  if (!confirm('هل أنت متأكد من حذف هذه الوحدة؟')) return;
  db.units = db.units.filter(u => u.id !== id);
  save();
  renderUnits();
  toast('تم حذف الوحدة', 'info');
};

// ─── Tenants ──────────────────────────────────
function renderTenants() {
  const search = (document.getElementById('searchTenant')?.value || '').toLowerCase();

  let items = db.tenants.filter(t =>
    t.name.toLowerCase().includes(search) ||
    (t.phone || '').includes(search) ||
    (t.idNumber || '').includes(search)
  );

  const tbody = document.getElementById('tblTenants');
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="no-data"><i class="fa-solid fa-users" style="opacity:.3;font-size:1.5rem;display:block;margin-bottom:.5rem"></i>لا يوجد مستأجرون مضافون</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map((t, i) => {
    const contract = db.contracts.find(c => c.tenantId === t.id && c.status === 'active');
    const unit = contract ? db.units.find(u => u.id === contract.unitId) : null;
    const prop = unit ? db.properties.find(p => p.id === unit.propertyId) : null;
    const unitLabel = unit ? `${prop?.name || ''} – ${unit.number}` : '—';
    return `<tr>
      <td>${i + 1}</td>
      <td><strong>${t.name}</strong></td>
      <td>${t.idNumber || '—'}</td>
      <td>${t.phone || '—'}</td>
      <td>${t.email || '—'}</td>
      <td>${t.nationality || '—'}</td>
      <td>${unitLabel}</td>
      <td class="actions-cell">
        <button class="btn-icon edit" onclick="editTenant('${t.id}')" title="تعديل"><i class="fa-solid fa-pen"></i></button>
        <button class="btn-icon delete" onclick="deleteTenant('${t.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function addTenantModal(id) {
  const existing = id ? db.tenants.find(t => t.id === id) : null;
  openModal(
    existing ? 'تعديل مستأجر' : 'إضافة مستأجر جديد',
    [
      { name: 'name', label: 'الاسم الكامل', required: true, value: existing?.name || '' },
      { name: 'idNumber', label: 'رقم الهوية / الإقامة', required: true, value: existing?.idNumber || '' },
      { name: 'phone', label: 'رقم الجوال', required: true, value: existing?.phone || '' },
      { name: 'email', label: 'البريد الإلكتروني', type: 'email', value: existing?.email || '' },
      { name: 'nationality', label: 'الجنسية', value: existing?.nationality || '' },
      { name: 'dob', label: 'تاريخ الميلاد', type: 'date', value: existing?.dob || '' },
      { name: 'occupation', label: 'المهنة', value: existing?.occupation || '' },
      { name: 'employer', label: 'جهة العمل', value: existing?.employer || '' },
      { name: 'emergencyContact', label: 'جهة اتصال طارئة', value: existing?.emergencyContact || '' },
      { name: 'emergencyPhone', label: 'هاتف الطوارئ', value: existing?.emergencyPhone || '' },
      { name: 'notes', label: 'ملاحظات', type: 'textarea', value: existing?.notes || '', full: true },
    ],
    (data) => {
      if (!data.name || !data.idNumber || !data.phone) {
        toast('يرجى تعبئة الحقول المطلوبة', 'error'); return false;
      }
      if (existing) {
        Object.assign(existing, data);
        toast('تم تعديل بيانات المستأجر بنجاح');
      } else {
        db.tenants.push({ id: uid(), ...data });
        toast('تم إضافة المستأجر بنجاح');
      }
      save();
      renderTenants();
      return true;
    }
  );
}

window.editTenant = (id) => addTenantModal(id);
window.deleteTenant = (id) => {
  if (!confirm('هل أنت متأكد من حذف هذا المستأجر؟')) return;
  db.tenants = db.tenants.filter(t => t.id !== id);
  save();
  renderTenants();
  toast('تم حذف المستأجر', 'info');
};

// ─── Contracts ────────────────────────────────
function renderContracts() {
  const search = (document.getElementById('searchContract')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('filterContractStatus')?.value || '';

  let items = db.contracts.filter(c => {
    const tenant = db.tenants.find(t => t.id === c.tenantId);
    const unit = db.units.find(u => u.id === c.unitId);
    const match = (c.number || '').toLowerCase().includes(search) ||
      (tenant?.name || '').toLowerCase().includes(search) ||
      (unit?.number || '').toLowerCase().includes(search);
    const sMatch = !statusFilter || c.status === statusFilter;
    return match && sMatch;
  });

  // Auto-update expired contracts
  items.forEach(c => {
    if (c.status === 'active' && c.endDate && new Date(c.endDate) < new Date()) {
      c.status = 'expired';
    }
  });
  save();

  const tbody = document.getElementById('tblContracts');
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="no-data"><i class="fa-solid fa-file-contract" style="opacity:.3;font-size:1.5rem;display:block;margin-bottom:.5rem"></i>لا توجد عقود</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map((c, i) => {
    const tenant = db.tenants.find(t => t.id === c.tenantId);
    const unit = db.units.find(u => u.id === c.unitId);
    const prop = unit ? db.properties.find(p => p.id === unit.propertyId) : null;
    const st = CONTRACT_STATUS[c.status] || { label: c.status, cls: 'badge-neutral' };
    const unitLabel = unit ? `${prop?.name || ''} – ${unit.number}` : '—';
    return `<tr>
      <td>${i + 1}</td>
      <td><strong>${c.number || '—'}</strong></td>
      <td>${tenant?.name || '—'}</td>
      <td>${unitLabel}</td>
      <td>${formatDate(c.startDate)}</td>
      <td>${formatDate(c.endDate)}</td>
      <td>${fmtCurrency(c.rent)}</td>
      <td>${fmtCurrency(c.deposit)}</td>
      <td><span class="status-badge ${st.cls}">${st.label}</span></td>
      <td class="actions-cell">
        <button class="btn-icon edit" onclick="editContract('${c.id}')" title="تعديل"><i class="fa-solid fa-pen"></i></button>
        <button class="btn-icon delete" onclick="deleteContract('${c.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function addContractModal(id) {
  const existing = id ? db.contracts.find(c => c.id === id) : null;
  const tenantOpts = {};
  db.tenants.forEach(t => { tenantOpts[t.id] = t.name; });
  const unitOpts = {};
  db.units.forEach(u => {
    const p = db.properties.find(p => p.id === u.propertyId);
    unitOpts[u.id] = `${p?.name || ''} – ${u.number}`;
  });

  openModal(
    existing ? 'تعديل عقد إيجار' : 'عقد إيجار جديد',
    [
      { name: 'number', label: 'رقم العقد', required: true, value: existing?.number || `EQD-${Date.now().toString().slice(-6)}` },
      { name: 'tenantId', label: 'المستأجر', type: 'select', required: true, value: existing?.tenantId, placeholder: 'اختر المستأجر', options: tenantOpts },
      { name: 'unitId', label: 'الوحدة', type: 'select', required: true, value: existing?.unitId, placeholder: 'اختر الوحدة', options: unitOpts },
      { name: 'startDate', label: 'تاريخ البدء', type: 'date', required: true, value: existing?.startDate || today() },
      { name: 'endDate', label: 'تاريخ الانتهاء', type: 'date', required: true, value: existing?.endDate || '' },
      { name: 'rent', label: 'الإيجار الشهري', type: 'number', min: 0, required: true, value: existing?.rent || '' },
      { name: 'deposit', label: 'مبلغ التأمين', type: 'number', min: 0, value: existing?.deposit || '' },
      { name: 'status', label: 'الحالة', type: 'select', required: true, value: existing?.status || 'active', options: { active: 'نشط', expired: 'منتهي', cancelled: 'ملغي' } },
      { name: 'paymentDay', label: 'يوم الاستحقاق (شهرياً)', type: 'number', min: 1, value: existing?.paymentDay || '1' },
      { name: 'notes', label: 'ملاحظات', type: 'textarea', value: existing?.notes || '', full: true },
    ],
    (data) => {
      if (!data.tenantId || !data.unitId || !data.startDate || !data.endDate || !data.rent) {
        toast('يرجى تعبئة الحقول المطلوبة', 'error'); return false;
      }
      if (existing) {
        Object.assign(existing, data);
        toast('تم تعديل العقد بنجاح');
      } else {
        db.contracts.push({ id: uid(), ...data });
        // Mark unit as rented
        const unit = db.units.find(u => u.id === data.unitId);
        if (unit) unit.status = 'rented';
        toast('تم إنشاء العقد بنجاح');
      }
      save();
      renderContracts();
      return true;
    }
  );
}

window.editContract = (id) => addContractModal(id);
window.deleteContract = (id) => {
  if (!confirm('هل أنت متأكد من حذف هذا العقد؟')) return;
  const contract = db.contracts.find(c => c.id === id);
  db.contracts = db.contracts.filter(c => c.id !== id);
  // Free up the unit
  if (contract) {
    const unit = db.units.find(u => u.id === contract.unitId);
    const hasOtherContract = db.contracts.some(c => c.unitId === contract.unitId && c.status === 'active');
    if (unit && !hasOtherContract) unit.status = 'available';
  }
  save();
  renderContracts();
  toast('تم حذف العقد', 'info');
};

// ─── Payments ─────────────────────────────────
function renderPayments() {
  const search = (document.getElementById('searchPayment')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('filterPaymentStatus')?.value || '';

  let items = db.payments.filter(p => {
    const tenant = db.tenants.find(t => t.id === p.tenantId);
    const unit = db.units.find(u => u.id === p.unitId);
    const match = (tenant?.name || '').toLowerCase().includes(search) ||
      (unit?.number || '').toLowerCase().includes(search);
    const sMatch = !statusFilter || p.status === statusFilter;
    return match && sMatch;
  });

  const paid = items.filter(p => p.status === 'paid').reduce((s, p) => s + (+p.amount || 0), 0);
  const overdue = items.filter(p => p.status === 'overdue').reduce((s, p) => s + (+p.amount || 0), 0);
  const pending = items.filter(p => p.status === 'pending').reduce((s, p) => s + (+p.amount || 0), 0);

  document.getElementById('kpiPaid').textContent = fmtCurrency(paid);
  document.getElementById('kpiOverdue').textContent = fmtCurrency(overdue);
  document.getElementById('kpiPending').textContent = fmtCurrency(pending);

  const tbody = document.getElementById('tblPayments');
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="no-data"><i class="fa-solid fa-money-bill-wave" style="opacity:.3;font-size:1.5rem;display:block;margin-bottom:.5rem"></i>لا توجد مدفوعات</td></tr>`;
    return;
  }

  items.sort((a, b) => new Date(b.date) - new Date(a.date));

  tbody.innerHTML = items.map((p, i) => {
    const tenant = db.tenants.find(t => t.id === p.tenantId);
    const unit = db.units.find(u => u.id === p.unitId);
    const prop = unit ? db.properties.find(pr => pr.id === unit.propertyId) : null;
    const st = PAYMENT_STATUS[p.status] || { label: p.status, cls: 'badge-neutral' };
    const unitLabel = unit ? `${prop?.name || ''} – ${unit.number}` : '—';
    return `<tr>
      <td>${i + 1}</td>
      <td>${formatDate(p.date)}</td>
      <td>${tenant?.name || '—'}</td>
      <td>${unitLabel}</td>
      <td><strong>${fmtCurrency(p.amount)}</strong></td>
      <td>${PAYMENT_TYPES[p.type] || p.type || '—'}</td>
      <td>${PAYMENT_METHODS[p.method] || p.method || '—'}</td>
      <td><span class="status-badge ${st.cls}">${st.label}</span></td>
      <td>${p.notes || '—'}</td>
      <td class="actions-cell">
        <button class="btn-icon edit" onclick="editPayment('${p.id}')" title="تعديل"><i class="fa-solid fa-pen"></i></button>
        <button class="btn-icon delete" onclick="deletePayment('${p.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function addPaymentModal(id) {
  const existing = id ? db.payments.find(p => p.id === id) : null;
  const tenantOpts = {};
  db.tenants.forEach(t => { tenantOpts[t.id] = t.name; });
  const unitOpts = {};
  db.units.forEach(u => {
    const p = db.properties.find(p => p.id === u.propertyId);
    unitOpts[u.id] = `${p?.name || ''} – ${u.number}`;
  });

  openModal(
    existing ? 'تعديل دفعة' : 'تسجيل دفعة جديدة',
    [
      { name: 'date', label: 'التاريخ', type: 'date', required: true, value: existing?.date || today() },
      { name: 'tenantId', label: 'المستأجر', type: 'select', required: true, value: existing?.tenantId, placeholder: 'اختر المستأجر', options: tenantOpts },
      { name: 'unitId', label: 'الوحدة', type: 'select', required: true, value: existing?.unitId, placeholder: 'اختر الوحدة', options: unitOpts },
      { name: 'amount', label: 'المبلغ', type: 'number', min: 0, required: true, value: existing?.amount || '' },
      { name: 'type', label: 'نوع الدفعة', type: 'select', required: true, value: existing?.type || 'rent', options: PAYMENT_TYPES },
      { name: 'method', label: 'طريقة الدفع', type: 'select', required: true, value: existing?.method || 'cash', options: PAYMENT_METHODS },
      { name: 'status', label: 'الحالة', type: 'select', required: true, value: existing?.status || 'paid', options: { paid: 'مدفوع', pending: 'قيد الانتظار', overdue: 'متأخر' } },
      { name: 'reference', label: 'رقم المرجع / الإيصال', value: existing?.reference || '' },
      { name: 'notes', label: 'ملاحظات', type: 'textarea', value: existing?.notes || '', full: true },
    ],
    (data) => {
      if (!data.tenantId || !data.unitId || !data.amount || !data.date) {
        toast('يرجى تعبئة الحقول المطلوبة', 'error'); return false;
      }
      if (existing) {
        Object.assign(existing, data);
        toast('تم تعديل الدفعة بنجاح');
      } else {
        db.payments.push({ id: uid(), ...data });
        toast('تم تسجيل الدفعة بنجاح');
      }
      save();
      renderPayments();
      return true;
    }
  );
}

window.editPayment = (id) => addPaymentModal(id);
window.deletePayment = (id) => {
  if (!confirm('هل أنت متأكد من حذف هذه الدفعة؟')) return;
  db.payments = db.payments.filter(p => p.id !== id);
  save();
  renderPayments();
  toast('تم حذف الدفعة', 'info');
};

// ─── Expenses ─────────────────────────────────
function renderExpenses() {
  const search = (document.getElementById('searchExpense')?.value || '').toLowerCase();
  const typeFilter = document.getElementById('filterExpenseType')?.value || '';

  let items = db.expenses.filter(e => {
    const prop = db.properties.find(p => p.id === e.propertyId);
    const match = (e.description || '').toLowerCase().includes(search) ||
      (prop?.name || '').toLowerCase().includes(search) ||
      (e.vendor || '').toLowerCase().includes(search);
    const tMatch = !typeFilter || e.type === typeFilter;
    return match && tMatch;
  });

  const total = items.reduce((s, e) => s + (+e.amount || 0), 0);
  const maintenance = items.filter(e => e.type === 'maintenance').reduce((s, e) => s + (+e.amount || 0), 0);
  const utilities = items.filter(e => e.type === 'utilities').reduce((s, e) => s + (+e.amount || 0), 0);

  document.getElementById('kpiTotalExpenses').textContent = fmtCurrency(total);
  document.getElementById('kpiMaintenance').textContent = fmtCurrency(maintenance);
  document.getElementById('kpiUtilities').textContent = fmtCurrency(utilities);

  const tbody = document.getElementById('tblExpenses');
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="no-data"><i class="fa-solid fa-receipt" style="opacity:.3;font-size:1.5rem;display:block;margin-bottom:.5rem"></i>لا توجد مصروفات</td></tr>`;
    return;
  }

  items.sort((a, b) => new Date(b.date) - new Date(a.date));

  tbody.innerHTML = items.map((e, i) => {
    const prop = db.properties.find(p => p.id === e.propertyId);
    const unit = db.units.find(u => u.id === e.unitId);
    return `<tr>
      <td>${i + 1}</td>
      <td>${formatDate(e.date)}</td>
      <td>${prop?.name || '—'}</td>
      <td>${unit?.number || '—'}</td>
      <td><span class="status-badge badge-info">${EXPENSE_TYPES[e.type] || e.type}</span></td>
      <td>${e.description || '—'}</td>
      <td><strong>${fmtCurrency(e.amount)}</strong></td>
      <td>${e.vendor || '—'}</td>
      <td class="actions-cell">
        <button class="btn-icon edit" onclick="editExpense('${e.id}')" title="تعديل"><i class="fa-solid fa-pen"></i></button>
        <button class="btn-icon delete" onclick="deleteExpense('${e.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function addExpenseModal(id) {
  const existing = id ? db.expenses.find(e => e.id === id) : null;
  const propOpts = {};
  db.properties.forEach(p => { propOpts[p.id] = p.name; });
  const unitOpts = { '': '— لا يوجد —' };
  db.units.forEach(u => {
    const p = db.properties.find(p => p.id === u.propertyId);
    unitOpts[u.id] = `${p?.name || ''} – ${u.number}`;
  });

  openModal(
    existing ? 'تعديل مصروف' : 'إضافة مصروف جديد',
    [
      { name: 'date', label: 'التاريخ', type: 'date', required: true, value: existing?.date || today() },
      { name: 'type', label: 'نوع المصروف', type: 'select', required: true, value: existing?.type, placeholder: 'اختر النوع', options: EXPENSE_TYPES },
      { name: 'propertyId', label: 'العقار', type: 'select', required: true, value: existing?.propertyId, placeholder: 'اختر العقار', options: propOpts },
      { name: 'unitId', label: 'الوحدة (اختياري)', type: 'select', value: existing?.unitId || '', options: unitOpts },
      { name: 'amount', label: 'المبلغ', type: 'number', min: 0, required: true, value: existing?.amount || '' },
      { name: 'vendor', label: 'المورد / الجهة', value: existing?.vendor || '' },
      { name: 'invoiceNumber', label: 'رقم الفاتورة', value: existing?.invoiceNumber || '' },
      { name: 'description', label: 'البيان / الوصف', type: 'textarea', value: existing?.description || '', full: true },
    ],
    (data) => {
      if (!data.date || !data.type || !data.propertyId || !data.amount) {
        toast('يرجى تعبئة الحقول المطلوبة', 'error'); return false;
      }
      if (existing) {
        Object.assign(existing, data);
        toast('تم تعديل المصروف بنجاح');
      } else {
        db.expenses.push({ id: uid(), ...data });
        toast('تم إضافة المصروف بنجاح');
      }
      save();
      renderExpenses();
      return true;
    }
  );
}

window.editExpense = (id) => addExpenseModal(id);
window.deleteExpense = (id) => {
  if (!confirm('هل أنت متأكد من حذف هذا المصروف؟')) return;
  db.expenses = db.expenses.filter(e => e.id !== id);
  save();
  renderExpenses();
  toast('تم حذف المصروف', 'info');
};

// ─── Reports ──────────────────────────────────
const app = {
  generateReport(type) {
    currentReport = type;
    const output = document.getElementById('reportOutput');
    const title = document.getElementById('reportTitle');
    const content = document.getElementById('reportContent');

    output.style.display = 'block';
    output.scrollIntoView({ behavior: 'smooth' });

    const titles = {
      summary: 'الملخص العام للمحفظة العقارية',
      financial: 'التقرير المالي',
      occupancy: 'تقرير الإشغال',
      contracts: 'تقرير العقود',
    };
    title.innerHTML = `<i class="fa-solid fa-file-alt"></i> ${titles[type]}`;

    if (type === 'summary') {
      const totalIncome = db.payments.filter(p => p.status === 'paid').reduce((s, p) => s + (+p.amount || 0), 0);
      const totalExpenses = db.expenses.reduce((s, e) => s + (+e.amount || 0), 0);
      const occupied = db.units.filter(u => u.status === 'rented').length;
      content.innerHTML = `
        <div class="report-stats">
          <div class="report-stat"><h4>${db.properties.length}</h4><p>إجمالي العقارات</p></div>
          <div class="report-stat"><h4>${db.units.length}</h4><p>إجمالي الوحدات</p></div>
          <div class="report-stat"><h4>${occupied}</h4><p>وحدات مؤجرة</p></div>
          <div class="report-stat"><h4>${db.units.length - occupied}</h4><p>وحدات شاغرة</p></div>
          <div class="report-stat"><h4>${db.tenants.length}</h4><p>مستأجرون</p></div>
          <div class="report-stat"><h4>${db.contracts.filter(c => c.status === 'active').length}</h4><p>عقود نشطة</p></div>
          <div class="report-stat"><h4>${fmtCurrency(totalIncome)}</h4><p>إجمالي الإيرادات</p></div>
          <div class="report-stat"><h4>${fmtCurrency(totalExpenses)}</h4><p>إجمالي المصروفات</p></div>
          <div class="report-stat"><h4>${fmtCurrency(totalIncome - totalExpenses)}</h4><p>صافي الربح</p></div>
        </div>
        <div style="padding:0 1.2rem 1.2rem">
        <table class="report-table">
          <thead><tr><th>العقار</th><th>النوع</th><th>الوحدات</th><th>مؤجرة</th><th>الإيجار الشهري</th></tr></thead>
          <tbody>
            ${db.properties.map(p => {
              const units = db.units.filter(u => u.propertyId === p.id);
              const rentedUnits = units.filter(u => u.status === 'rented');
              const monthlyRent = rentedUnits.reduce((s, u) => s + (+u.rent || 0), 0);
              return `<tr>
                <td>${p.name}</td>
                <td>${PROPERTY_TYPES[p.type] || p.type}</td>
                <td>${units.length}</td>
                <td>${rentedUnits.length}</td>
                <td>${fmtCurrency(monthlyRent)}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        </div>`;

    } else if (type === 'financial') {
      const income = db.payments.filter(p => p.status === 'paid');
      const totalIncome = income.reduce((s, p) => s + (+p.amount || 0), 0);
      const totalExpenses = db.expenses.reduce((s, e) => s + (+e.amount || 0), 0);
      content.innerHTML = `
        <div class="report-stats">
          <div class="report-stat"><h4>${fmtCurrency(totalIncome)}</h4><p>إجمالي الإيرادات</p></div>
          <div class="report-stat"><h4>${fmtCurrency(totalExpenses)}</h4><p>إجمالي المصروفات</p></div>
          <div class="report-stat"><h4>${fmtCurrency(totalIncome - totalExpenses)}</h4><p>صافي الأرباح</p></div>
          <div class="report-stat"><h4>${income.length}</h4><p>عدد المدفوعات</p></div>
        </div>
        <div style="padding:0 1.2rem 1.2rem">
        <h5 style="margin-bottom:.75rem;font-size:.9rem;color:var(--text-secondary)">آخر المدفوعات</h5>
        <table class="report-table">
          <thead><tr><th>التاريخ</th><th>المستأجر</th><th>المبلغ</th><th>النوع</th><th>الحالة</th></tr></thead>
          <tbody>
            ${db.payments.slice(-20).reverse().map(p => {
              const t = db.tenants.find(t => t.id === p.tenantId);
              const st = PAYMENT_STATUS[p.status];
              return `<tr>
                <td>${formatDate(p.date)}</td>
                <td>${t?.name || '—'}</td>
                <td>${fmtCurrency(p.amount)}</td>
                <td>${PAYMENT_TYPES[p.type] || '—'}</td>
                <td><span class="status-badge ${st?.cls || 'badge-neutral'}">${st?.label || p.status}</span></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        </div>`;

    } else if (type === 'occupancy') {
      const occupied = db.units.filter(u => u.status === 'rented').length;
      const vacant = db.units.filter(u => u.status === 'available').length;
      const maint = db.units.filter(u => u.status === 'maintenance').length;
      const rate = db.units.length > 0 ? Math.round(occupied / db.units.length * 100) : 0;
      content.innerHTML = `
        <div class="report-stats">
          <div class="report-stat"><h4>${db.units.length}</h4><p>إجمالي الوحدات</p></div>
          <div class="report-stat"><h4>${occupied}</h4><p>مؤجرة</p></div>
          <div class="report-stat"><h4>${vacant}</h4><p>شاغرة</p></div>
          <div class="report-stat"><h4>${maint}</h4><p>صيانة</p></div>
          <div class="report-stat"><h4>${rate}%</h4><p>نسبة الإشغال</p></div>
        </div>
        <div style="padding:0 1.2rem 1.2rem">
        <table class="report-table">
          <thead><tr><th>رقم الوحدة</th><th>العقار</th><th>النوع</th><th>الإيجار</th><th>الحالة</th><th>المستأجر</th></tr></thead>
          <tbody>
            ${db.units.map(u => {
              const prop = db.properties.find(p => p.id === u.propertyId);
              const contract = db.contracts.find(c => c.unitId === u.id && c.status === 'active');
              const tenant = contract ? db.tenants.find(t => t.id === contract.tenantId) : null;
              const st = UNIT_STATUS[u.status];
              return `<tr>
                <td>${u.number}</td>
                <td>${prop?.name || '—'}</td>
                <td>${UNIT_TYPES[u.type] || u.type}</td>
                <td>${fmtCurrency(u.rent)}</td>
                <td><span class="status-badge ${st?.cls || 'badge-neutral'}">${st?.label || u.status}</span></td>
                <td>${tenant?.name || '—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        </div>`;

    } else if (type === 'contracts') {
      const active = db.contracts.filter(c => c.status === 'active').length;
      const expired = db.contracts.filter(c => c.status === 'expired').length;
      const cancelled = db.contracts.filter(c => c.status === 'cancelled').length;
      content.innerHTML = `
        <div class="report-stats">
          <div class="report-stat"><h4>${db.contracts.length}</h4><p>إجمالي العقود</p></div>
          <div class="report-stat"><h4>${active}</h4><p>نشطة</p></div>
          <div class="report-stat"><h4>${expired}</h4><p>منتهية</p></div>
          <div class="report-stat"><h4>${cancelled}</h4><p>ملغاة</p></div>
        </div>
        <div style="padding:0 1.2rem 1.2rem">
        <table class="report-table">
          <thead><tr><th>رقم العقد</th><th>المستأجر</th><th>الوحدة</th><th>تاريخ البدء</th><th>تاريخ الانتهاء</th><th>الإيجار</th><th>الحالة</th></tr></thead>
          <tbody>
            ${db.contracts.map(c => {
              const tenant = db.tenants.find(t => t.id === c.tenantId);
              const unit = db.units.find(u => u.id === c.unitId);
              const prop = unit ? db.properties.find(p => p.id === unit.propertyId) : null;
              const st = CONTRACT_STATUS[c.status];
              return `<tr>
                <td>${c.number || '—'}</td>
                <td>${tenant?.name || '—'}</td>
                <td>${prop?.name || ''} – ${unit?.number || '—'}</td>
                <td>${formatDate(c.startDate)}</td>
                <td>${formatDate(c.endDate)}</td>
                <td>${fmtCurrency(c.rent)}</td>
                <td><span class="status-badge ${st?.cls || 'badge-neutral'}">${st?.label || c.status}</span></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        </div>`;
    }
  }
};

// ─── Export ───────────────────────────────────
function exportCSV() {
  if (!currentReport) { toast('اختر تقريراً أولاً', 'error'); return; }
  let rows = [], headers = [];

  if (currentReport === 'summary' || currentReport === 'occupancy') {
    headers = ['رقم الوحدة', 'العقار', 'النوع', 'الإيجار الشهري', 'الحالة', 'المستأجر'];
    rows = db.units.map(u => {
      const prop = db.properties.find(p => p.id === u.propertyId);
      const contract = db.contracts.find(c => c.unitId === u.id && c.status === 'active');
      const tenant = contract ? db.tenants.find(t => t.id === contract.tenantId) : null;
      return [u.number, prop?.name || '', UNIT_TYPES[u.type] || u.type, u.rent, UNIT_STATUS[u.status]?.label || u.status, tenant?.name || ''];
    });
  } else if (currentReport === 'financial') {
    headers = ['التاريخ', 'المستأجر', 'المبلغ', 'النوع', 'طريقة الدفع', 'الحالة'];
    rows = db.payments.map(p => {
      const t = db.tenants.find(t => t.id === p.tenantId);
      return [p.date, t?.name || '', p.amount, PAYMENT_TYPES[p.type] || p.type, PAYMENT_METHODS[p.method] || '', PAYMENT_STATUS[p.status]?.label || p.status];
    });
  } else if (currentReport === 'contracts') {
    headers = ['رقم العقد', 'المستأجر', 'الوحدة', 'تاريخ البدء', 'تاريخ الانتهاء', 'الإيجار', 'الحالة'];
    rows = db.contracts.map(c => {
      const t = db.tenants.find(t => t.id === c.tenantId);
      const u = db.units.find(u => u.id === c.unitId);
      return [c.number, t?.name || '', u?.number || '', c.startDate, c.endDate, c.rent, CONTRACT_STATUS[c.status]?.label || c.status];
    });
  }

  const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n');
  downloadFile(`تقرير_${currentReport}_${today()}.csv`, 'text/csv;charset=utf-8;', '\uFEFF' + csv);
  toast('تم تصدير الملف بنجاح');
}

function exportPDF() {
  window.print();
}

function downloadFile(name, mime, content) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function backup() {
  downloadFile(`نسخة_احتياطية_${today()}.json`, 'application/json', JSON.stringify(db, null, 2));
  toast('تم تنزيل النسخة الاحتياطية');
}

function importBackup(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const imported = JSON.parse(ev.target.result);
      if (!imported.properties || !imported.units) throw new Error();
      db = imported;
      save();
      renderAll();
      toast('تم استيراد البيانات بنجاح');
    } catch {
      toast('ملف غير صالح', 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

// ─── Settings ─────────────────────────────────
function loadSettings() {
  const s = db.settings;
  document.getElementById('inpUser').value = s.user || '';
  document.getElementById('inpCompany').value = s.company || '';
  document.getElementById('inpCurrency').value = s.currency || 'SAR';
  document.getElementById('inpFiscalYear').value = s.fiscalYear || '';
  document.getElementById('currentUser').textContent = s.user || 'المدير';
  document.getElementById('appName').textContent = s.company || 'إدارة العقارات';
}

function saveSettings() {
  db.settings.user = document.getElementById('inpUser').value;
  db.settings.company = document.getElementById('inpCompany').value;
  db.settings.currency = document.getElementById('inpCurrency').value;
  db.settings.fiscalYear = document.getElementById('inpFiscalYear').value;
  save();
  loadSettings();
  toast('تم حفظ الإعدادات بنجاح');
}

// ─── Dark/Light Mode ──────────────────────────
function toggleTheme() {
  const isDark = !document.documentElement.hasAttribute('data-theme');
  document.documentElement.setAttribute('data-theme', isDark ? 'light' : '');
  if (!isDark) document.documentElement.removeAttribute('data-theme');
  localStorage.setItem('re_theme', isDark ? 'light' : 'dark');
  const icon = document.querySelector('#btnDarkMode i');
  if (icon) icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
}

function applyTheme() {
  const theme = localStorage.getItem('re_theme') || 'dark';
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
    const icon = document.querySelector('#btnDarkMode i');
    if (icon) icon.className = 'fa-solid fa-sun';
  }
}

// ─── Wire up search/filter listeners ──────────
function initFilters() {
  const filters = {
    searchProperty: renderProperties, filterPropertyType: renderProperties,
    searchUnit: renderUnits, filterUnitProperty: renderUnits, filterUnitStatus: renderUnits,
    searchTenant: renderTenants,
    searchContract: renderContracts, filterContractStatus: renderContracts,
    searchPayment: renderPayments, filterPaymentStatus: renderPayments,
    searchExpense: renderExpenses, filterExpenseType: renderExpenses,
  };
  for (const [id, fn] of Object.entries(filters)) {
    document.getElementById(id)?.addEventListener('input', fn);
    document.getElementById(id)?.addEventListener('change', fn);
  }
}

// ─── Render All ───────────────────────────────
function renderAll() {
  renderDashboard();
  loadSettings();
}

// ─── Init ─────────────────────────────────────
function init() {
  load();
  applyTheme();
  initNav();
  initFilters();

  // Add buttons
  document.getElementById('btnAddProperty')?.addEventListener('click', () => addPropertyModal(null));
  document.getElementById('btnAddUnit')?.addEventListener('click', () => addUnitModal(null));
  document.getElementById('btnAddTenant')?.addEventListener('click', () => addTenantModal(null));
  document.getElementById('btnAddContract')?.addEventListener('click', () => addContractModal(null));
  document.getElementById('btnAddPayment')?.addEventListener('click', () => addPaymentModal(null));
  document.getElementById('btnAddExpense')?.addEventListener('click', () => addExpenseModal(null));

  // Settings
  document.getElementById('btnSaveSettings')?.addEventListener('click', saveSettings);
  document.getElementById('btnClear')?.addEventListener('click', () => {
    if (!confirm('تحذير! سيتم حذف جميع البيانات نهائياً. هل تريد المتابعة؟')) return;
    db = structuredClone(DEFAULT_DATA);
    save();
    renderAll();
    toast('تم مسح جميع البيانات', 'info');
  });

  // Backup / Import
  document.getElementById('btnBackup')?.addEventListener('click', backup);
  document.getElementById('btnBackup2')?.addEventListener('click', backup);
  document.getElementById('importInput')?.addEventListener('change', importBackup);
  document.getElementById('importInput2')?.addEventListener('change', importBackup);

  // Reports
  document.getElementById('btnExportCSV')?.addEventListener('click', exportCSV);
  document.getElementById('btnExportPDF')?.addEventListener('click', exportPDF);

  // Dark mode
  document.getElementById('btnDarkMode')?.addEventListener('click', toggleTheme);

  // Modal close
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('btnModalCancel')?.addEventListener('click', closeModal);
  document.getElementById('modalOverlay')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('modalOverlay')) closeModal();
  });

  // Load demo data if empty
  if (!db.properties.length) {
    loadDemoData();
  }

  renderAll();
  switchTab('dashboard');
}

// ─── Demo Data ────────────────────────────────
function loadDemoData() {
  const propId1 = uid();
  const propId2 = uid();
  const unitId1 = uid();
  const unitId2 = uid();
  const unitId3 = uid();
  const unitId4 = uid();
  const tenantId1 = uid();
  const tenantId2 = uid();
  const contractId1 = uid();
  const contractId2 = uid();

  db.properties = [
    { id: propId1, name: 'برج السلام', type: 'residential', location: 'الرياض – حي السليمانية', area: '2500', floors: '12', status: 'active', owner: 'محمد العمري', notes: '' },
    { id: propId2, name: 'مجمع التجارة', type: 'commercial', location: 'جدة – حي الروضة', area: '1800', floors: '3', status: 'active', owner: 'شركة النهضة', notes: '' },
  ];

  db.units = [
    { id: unitId1, propertyId: propId1, number: 'A-101', type: 'apartment', floor: '1', area: '120', rooms: '3', rent: '3500', status: 'rented', description: '' },
    { id: unitId2, propertyId: propId1, number: 'A-201', type: 'apartment', floor: '2', area: '110', rooms: '2', rent: '3000', status: 'available', description: '' },
    { id: unitId3, propertyId: propId2, number: 'S-01', type: 'shop', floor: '1', area: '80', rooms: '1', rent: '5000', status: 'rented', description: '' },
    { id: unitId4, propertyId: propId2, number: 'S-02', type: 'shop', floor: '1', area: '90', rooms: '1', rent: '5500', status: 'available', description: '' },
  ];

  db.tenants = [
    { id: tenantId1, name: 'أحمد محمد الشهري', idNumber: '1234567890', phone: '0501234567', email: 'ahmed@mail.com', nationality: 'سعودي', occupation: 'مهندس', employer: 'أرامكو' },
    { id: tenantId2, name: 'سالم عبدالله القحطاني', idNumber: '0987654321', phone: '0557654321', email: 'salem@mail.com', nationality: 'سعودي', occupation: 'تاجر', employer: 'مؤسسة النجم' },
  ];

  db.contracts = [
    { id: contractId1, number: 'EQD-001', tenantId: tenantId1, unitId: unitId1, startDate: '2024-01-01', endDate: '2025-12-31', rent: '3500', deposit: '7000', status: 'active', paymentDay: '1' },
    { id: contractId2, number: 'EQD-002', tenantId: tenantId2, unitId: unitId3, startDate: '2024-03-01', endDate: '2025-02-28', rent: '5000', deposit: '10000', status: 'active', paymentDay: '5' },
  ];

  const months = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06'];
  db.payments = [];
  months.forEach((m, i) => {
    db.payments.push(
      { id: uid(), date: `${m}-01`, tenantId: tenantId1, unitId: unitId1, amount: '3500', type: 'rent', method: 'transfer', status: 'paid', notes: '' },
      { id: uid(), date: `${m}-05`, tenantId: tenantId2, unitId: unitId3, amount: '5000', type: 'rent', method: 'check', status: i < 5 ? 'paid' : 'overdue', notes: '' }
    );
  });

  db.expenses = [
    { id: uid(), date: '2025-02-10', propertyId: propId1, unitId: unitId1, type: 'maintenance', description: 'إصلاح تكييف', amount: '800', vendor: 'شركة التبريد', invoiceNumber: 'INV-001' },
    { id: uid(), date: '2025-03-15', propertyId: propId2, unitId: '', type: 'utilities', description: 'فاتورة كهرباء', amount: '1200', vendor: 'الشركة السعودية للكهرباء', invoiceNumber: 'ELEC-0315' },
    { id: uid(), date: '2025-04-01', propertyId: propId1, unitId: '', type: 'insurance', description: 'تأمين المبنى', amount: '3500', vendor: 'شركة التأمين الوطنية', invoiceNumber: 'INS-2025' },
  ];

  save();
}

// ─── Start ────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
