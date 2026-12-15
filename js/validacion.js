/* ============================================================
   CONECTA — Panel de validación de documentos de conductores
   ============================================================ */

import { CONFIG } from './config.js';
import { apiGet, actualizarValidacion } from './api.js';
import { showToast } from './app.js';

let conductores = [];

export async function initValidacion() {
  if (!sessionStorage.getItem('conecta_admin_ok')) {
    const adminPin = CONFIG.KIOSK_PIN || '2468';
    const pin = prompt('🔒 Acceso exclusivo Administrador. Ingresa el PIN:');
    if (pin !== adminPin) {
      alert('⛔ Acceso denegado.');
      window.location.href = './';
      return;
    }
    sessionStorage.setItem('conecta_admin_ok', '1');
  }

  renderHeader();
  renderBody();
  await loadConductores();
}


function renderHeader() {
  const header = document.getElementById('global-header');
  header.innerHTML = `
    <div class="flex items-center gap-2 min-w-0">
      <div class="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style="background:linear-gradient(135deg,var(--accent-2),var(--accent))">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M9 12l2 2 4-4"/><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/></svg>
      </div>
      <span class="font-display font-bold text-base">Validación</span>
    </div>
    <div class="flex items-center gap-2">
      <button id="theme-btn" class="theme-toggle" aria-label="Tema">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
      </button>
      <a href="./" class="text-xs text-[var(--muted)] px-2 py-1 rounded-lg hover:bg-white/10">Inicio</a>
    </div>
  `;
  document.getElementById('theme-btn')?.addEventListener('click', () => window.toggleTheme?.());
}

function renderBody() {
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div class="space-y-4 pt-2">
      <div class="flex items-center justify-between">
        <h1 class="font-display text-xl font-bold">Documentos de conductores</h1>
        <button id="btn-refresh" class="text-xs text-[var(--accent)] font-semibold px-3 py-1.5 rounded-xl glass-2 border border-[var(--line)]">Actualizar</button>
      </div>

      <!-- Filtros -->
      <div class="flex gap-2 overflow-x-auto pb-1">
        <button class="filter-btn neon-btn px-3 py-1.5 rounded-xl text-xs whitespace-nowrap" data-filter="ALL">Todos</button>
        <button class="filter-btn glass-2 border border-[var(--line)] px-3 py-1.5 rounded-xl text-xs whitespace-nowrap" data-filter="PENDIENTE">Pendiente</button>
        <button class="filter-btn glass-2 border border-[var(--line)] px-3 py-1.5 rounded-xl text-xs whitespace-nowrap" data-filter="EN REVISIÓN">En revisión</button>
        <button class="filter-btn glass-2 border border-[var(--line)] px-3 py-1.5 rounded-xl text-xs whitespace-nowrap" data-filter="APROBADO">Aprobado</button>
        <button class="filter-btn glass-2 border border-[var(--line)] px-3 py-1.5 rounded-xl text-xs whitespace-nowrap" data-filter="RECHAZADO">Rechazado</button>
      </div>

      <div id="val-list" class="space-y-3">
        <div class="text-sm text-[var(--muted)] text-center py-8">Cargando…</div>
      </div>
    </div>
  `;

  document.getElementById('btn-refresh')?.addEventListener('click', loadConductores);

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => {
        b.className = 'filter-btn glass-2 border border-[var(--line)] px-3 py-1.5 rounded-xl text-xs whitespace-nowrap';
      });
      btn.className = 'filter-btn neon-btn px-3 py-1.5 rounded-xl text-xs whitespace-nowrap';
      renderList(btn.dataset.filter);
    });
  });
}

async function loadConductores() {
  try {
    const data = await apiGet('getAll');
    conductores = data.conductores || [];
    renderList('ALL');
  } catch (err) {
    document.getElementById('val-list').innerHTML =
      `<div class="text-sm text-[var(--red)] text-center py-8">Error al cargar: ${esc(err.message)}</div>`;
  }
}

function renderList(filter) {
  const list = document.getElementById('val-list');
  if (!list) return;

  let items = conductores;
  if (filter && filter !== 'ALL') {
    items = conductores.filter((c) => (c.status_validacion || 'PENDIENTE') === filter);
  }

  if (!items.length) {
    list.innerHTML = `<div class="text-sm text-[var(--muted)] text-center py-8">Sin conductores en este estado</div>`;
    return;
  }

  list.innerHTML = items.map((c) => {
    const status = c.status_validacion || 'PENDIENTE';
    const badgeClass = {
      'PENDIENTE': 'badge-pending',
      'EN REVISIÓN': 'badge-warning',
      'APROBADO': 'badge-online',
      'RECHAZADO': 'badge-offline'
    }[status] || 'badge-pending';

    return `
      <div class="glass p-4 space-y-3" data-id="${esc(c.driverId)}">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-semibold truncate">${esc(c.nombre)}</div>
            <div class="text-xs text-[var(--muted)]">${esc(c.driverId)} · ${esc(c.telefono)}</div>
            <div class="text-xs text-[var(--muted)] mt-0.5">${esc(c.marca)} ${esc(c.modelo)} · ${esc(c.placa)} · ${esc(c.color)}</div>
          </div>
          <span class="badge ${badgeClass} flex-shrink-0">${esc(status)}</span>
        </div>
        <div class="grid grid-cols-2 gap-2 text-xs text-[var(--muted)]">
          <div>Licencia: ${esc(c.licenciaNumero || '—')}</div>
          <div>Vigencia: ${esc(c.licenciaVigencia || '—')}</div>
          <div>Circulación: ${esc(c.circulacion || '—')}</div>
          <div>Seguro: ${esc(c.aseguradora || '—')} (${esc(c.seguroVigencia || '—')})</div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button class="val-btn px-3 py-1.5 rounded-xl text-xs font-semibold glass-2 border border-[var(--line)]" data-status="EN REVISIÓN" data-id="${esc(c.driverId)}">En revisión</button>
          <button class="val-btn px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--green)] text-[var(--green)]" data-status="APROBADO" data-id="${esc(c.driverId)}">Aprobar</button>
          <button class="val-btn px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--red)] text-[var(--red)]" data-status="RECHAZADO" data-id="${esc(c.driverId)}">Rechazar</button>
          <button class="val-btn px-3 py-1.5 rounded-xl text-xs font-semibold glass-2 border border-[var(--line)]" data-status="PENDIENTE" data-id="${esc(c.driverId)}">Pendiente</button>
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.val-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const status = btn.dataset.status;
      try {
        await actualizarValidacion(id, status);
        showToast(`${id} → ${status}`, 'success');
        // Actualizar local
        const c = conductores.find((x) => x.driverId === id);
        if (c) c.status_validacion = status;
        renderList(filter);
      } catch (err) {
        showToast(err.message || 'Error al actualizar', 'error');
      }
    });
  });
}

function esc(str) {
  if (str == null) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function destroyValidacion() {}
