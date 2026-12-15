/* ============================================================
   CONECTA — Módulo Kiosco a bordo (Tablet)
   ============================================================ */

import { CONFIG } from './config.js';
import { getConductor, getPromos, getServicios, getMusica } from './api.js';
import { showToast, openTycModal } from './app.js';

let pollTimer = null;
let currentDriver = null;
let linkedDriverId = null;
let qrInstance = null;
let clockTimer = null;
let wakeLock = null;
let shouldKeepAwake = false;

async function enableWakeLock() {
  shouldKeepAwake = true;
  if (!('wakeLock' in navigator) || wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
    });
  } catch (_) {}
}

async function disableWakeLock() {
  shouldKeepAwake = false;
  if (wakeLock) {
    try { await wakeLock.release(); } catch (_) {}
    wakeLock = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && shouldKeepAwake) {
    enableWakeLock();
  }
});


/**
 * Inicializa la vista Tablet.
 * Lee ?conductor=DRV-XXX o recupera de localStorage.
 */
export async function initTablet() {
  const params = new URLSearchParams(window.location.search);
  linkedDriverId = params.get('conductor') || localStorage.getItem('conecta_tablet_driver') || null;

  renderHeader();
  renderBody();

  if (linkedDriverId) {
    await refreshDriver();
    startPolling();
  } else {
    showLinkPrompt();
  }
}

function renderHeader() {
  const header = document.getElementById('global-header');
  header.innerHTML = `
    <div class="flex items-center gap-3 min-w-0">
      <div id="kiosk-logo" class="flex items-center gap-2 cursor-default no-select" title="Mantén 3s para menú">
       <img src="./icons/icon-192.png" alt="Conecta" class="w-9 h-9 rounded-xl object-cover">
        <span class="font-display font-bold text-lg tracking-tight">Conecta</span>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <span id="tablet-clock" class="text-sm font-semibold text-[var(--muted)] tabular-nums"></span>
      <button id="theme-btn" class="theme-toggle" aria-label="Cambiar tema">
        <svg id="theme-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
      </button>
    </div>
  `;

  // Reloj
  updateClock();
  clearInterval(clockTimer);
  clockTimer = setInterval(updateClock, 1000);

  // Tema
  document.getElementById('theme-btn')?.addEventListener('click', () => {
    window.toggleTheme?.();
  });

  // Logo hold 3s → menú oculto
  setupLogoHold();
}

function updateClock() {
  const el = document.getElementById('tablet-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
}

function setupLogoHold() {
  const logo = document.getElementById('kiosk-logo');
  if (!logo) return;
  let holdTimer = null;
  let holding = false;

  const start = (e) => {
    e.preventDefault();
    holding = true;
    holdTimer = setTimeout(() => {
      if (holding) openHiddenMenu();
    }, 3000);
  };
  const end = () => {
    holding = false;
    clearTimeout(holdTimer);
  };

  logo.addEventListener('pointerdown', start);
  logo.addEventListener('pointerup', end);
  logo.addEventListener('pointerleave', end);
  logo.addEventListener('touchstart', start, { passive: false });
  logo.addEventListener('touchend', end);
}

function openHiddenMenu() {
  const pin = prompt('PIN de administrador kiosco:');
  if (pin !== CONFIG.KIOSK_PIN) {
    showToast('PIN incorrecto', 'error');
    return;
  }

  const action = prompt(
    'Menú Kiosco:\n1 = Vincular / cambiar conductor\n2 = Salir de modo Kiosco\n\nEscribe 1 o 2:'
  );

  if (action === '1') {
    const id = prompt('ID del conductor (ej: DRV-001):', linkedDriverId || '');
    if (id && id.trim()) {
      linkedDriverId = id.trim().toUpperCase();
      localStorage.setItem('conecta_tablet_driver', linkedDriverId);
      // Actualizar URL sin recargar
      const url = new URL(window.location.href);
      url.searchParams.set('conductor', linkedDriverId);
      url.searchParams.set('rol', 'tablet');
      window.history.replaceState({}, '', url);
      showToast('Conductor vinculado: ' + linkedDriverId, 'success');
      stopPolling();
      refreshDriver().then(startPolling);
    }
  } else if (action === '2') {
    localStorage.removeItem('conecta_tablet_driver');
    window.location.href = './index.html';
  }
}

function renderBody() {
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div id="tablet-content" class="space-y-4 pt-2">
      <div class="glass p-6 text-center">
        <div class="text-[var(--muted)] text-sm">Cargando unidad…</div>
      </div>
    </div>
  `;
}

function showLinkPrompt() {
  const content = document.getElementById('tablet-content');
  if (!content) return;
  content.innerHTML = `
    <div class="glass p-8 text-center space-y-4">
      <div class="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center" style="background:linear-gradient(135deg,var(--accent-2),var(--accent))">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>
      </div>
      <h2 class="font-display text-xl font-bold">Modo Kiosco</h2>
      <p class="text-sm text-[var(--muted)]">Mantén presionado el logo de Conecta durante 3 segundos e ingresa el PIN para vincular un conductor.</p>
    </div>
  `;
}

async function refreshDriver() {
  if (!linkedDriverId) return;
  try {
    const data = await getConductor(linkedDriverId);
    currentDriver = data.conductor || data;
    if (!currentDriver || !currentDriver.driverId) {
      showOffline('Conductor no encontrado');
      return;
    }
    const isOnline =
      currentDriver.online === true ||
      currentDriver.online === 'TRUE' ||
      currentDriver.online === 'true';
    const aprobado = currentDriver.status_validacion === 'APROBADO';
    const activo = currentDriver.membresia === 'ACTIVO';

    if (isOnline && aprobado && activo) {
      enableWakeLock();
      await showOnlineUI(currentDriver);
    } else {
      disableWakeLock();
      showReposo(currentDriver);
    }
  } catch (err) {
    console.error(err);
    showOffline('Error de conexión');
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(refreshDriver, CONFIG.POLL_TABLET_MS);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function showOnlineUI(driver) {
  // Quitar reposo si existe
  document.getElementById('reposo-overlay')?.remove();

  const content = document.getElementById('tablet-content');
  if (!content) return;

  const rating = Number(driver.rating) || 5;
  const stars = '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating));
  const trips = driver.trips || 0;

  // QR URL
  const qrUrl = `${window.location.origin}${window.location.pathname}?rol=usuario&conductor=${driver.driverId}`;

  content.innerHTML = `
    <!-- Bienvenida -->
    <div class="glass p-5 space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <div class="text-xs text-[var(--muted)] uppercase tracking-wider font-semibold">Unidad en servicio</div>
          <h1 class="font-display text-2xl font-bold mt-0.5">${esc(driver.nombre || 'Conductor')}</h1>
        </div>
        <div class="badge badge-online">
          <span class="pulse-dot"></span>
          EN LÍNEA
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3 text-sm">
        <div class="glass-2 p-3 rounded-2xl">
          <div class="text-[var(--muted)] text-xs">Vehículo</div>
          <div class="font-semibold mt-0.5">${esc(driver.marca || '')} ${esc(driver.modelo || '')}</div>
          <div class="text-xs text-[var(--muted)]">${esc(driver.color || '')} · ${esc(driver.placa || '')}</div>
        </div>
        <div class="glass-2 p-3 rounded-2xl">
          <div class="text-[var(--muted)] text-xs">Calificación</div>
          <div class="stars text-base mt-0.5">${stars}</div>
          <div class="text-xs text-[var(--muted)]">${trips} viajes</div>
        </div>
      </div>
    </div>

    <!-- QR -->
    <div class="glass p-5 text-center space-y-3">
      <h2 class="font-display font-bold text-lg">Escanea para solicitar viaje</h2>
      <div id="qr-container" class="inline-block p-3 bg-white rounded-2xl mx-auto"></div>
      <p class="text-xs text-[var(--muted)]">Apunta la cámara de tu celular al código QR</p>
    </div>

    <!-- Reloj + clima placeholder -->
    <div class="grid grid-cols-2 gap-3">
      <div class="glass p-4 text-center">
        <div class="text-xs text-[var(--muted)] mb-1">Hora local</div>
        <div id="tablet-clock-big" class="font-display text-2xl font-bold tabular-nums"></div>
      </div>
      <div class="glass p-4 text-center">
        <div class="text-xs text-[var(--muted)] mb-1">Zona</div>
        <div class="font-semibold text-sm">${esc(driver.ciudad || 'CDMX')}</div>
      </div>
    </div>

    <!-- Reglas a bordo -->
    <div class="glass p-5 space-y-2">
      <h3 class="font-display font-bold text-sm">Reglas a bordo</h3>
      <ul class="text-sm text-[var(--muted)] space-y-1.5 list-disc list-inside">
        <li>Usa el cinturón de seguridad</li>
        <li>No fumar ni consumir alimentos</li>
        <li>Respeta al conductor y a otros pasajeros</li>
        <li>Mantén el volumen del teléfono moderado</li>
      </ul>
    </div>

    <!-- Música -->
    <div id="musica-section" class="glass p-5 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-display font-bold text-sm">Música a bordo</h3>
        <div class="flex items-end gap-0.5 h-5">
          <div class="viz-bar" style="animation-delay:0s"></div>
          <div class="viz-bar" style="animation-delay:0.15s"></div>
          <div class="viz-bar" style="animation-delay:0.3s"></div>
          <div class="viz-bar" style="animation-delay:0.45s"></div>
        </div>
      </div>
      <div id="musica-list" class="space-y-2 text-sm"></div>
    </div>

    <!-- Promos -->
    <div id="promos-section" class="glass p-5 space-y-3">
      <h3 class="font-display font-bold text-sm">Promociones</h3>
      <div id="promos-list" class="space-y-2"></div>
    </div>

    <!-- Servicios -->
    <div id="servicios-section" class="glass p-5 space-y-3">
      <h3 class="font-display font-bold text-sm">Servicios</h3>
      <div id="servicios-list" class="space-y-2"></div>
    </div>
  `;

  // Generar QR
  const qrEl = document.getElementById('qr-container');
  if (qrEl) {
    qrEl.innerHTML = '';
    try {
      qrInstance = new QRCode(qrEl, {
        text: qrUrl,
        width: 180,
        height: 180,
        colorDark: '#020617',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
    } catch (e) {
      qrEl.innerHTML = `<div class="text-xs text-[var(--muted)] p-4">QR no disponible<br><code class="text-[10px] break-all">${esc(qrUrl)}</code></div>`;
    }
  }

  // Reloj grande
  const tick = () => {
    const el = document.getElementById('tablet-clock-big');
    if (el) {
      el.textContent = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }
  };
  tick();
  // reutiliza clockTimer ya existente

  // Cargar promos, servicios, música
  loadExtras();
}

async function loadExtras() {
  try {
    const [promos, servicios, musica] = await Promise.all([
      getPromos().catch(() => ({ promos: [] })),
      getServicios().catch(() => ({ servicios: [] })),
      getMusica().catch(() => ({ musica: [] }))
    ]);

    const pList = document.getElementById('promos-list');
    if (pList) {
      const items = (promos.promos || promos || []).filter((p) => p.activo !== false && p.activo !== 'FALSE');
      pList.innerHTML = items.length
        ? items.map((p) => `
            <div class="glass-2 p-3 rounded-xl">
              <div class="text-xs font-bold text-[var(--accent)]">${esc(p.etiqueta || 'PROMO')}</div>
              <div class="font-semibold text-sm mt-0.5">${esc(p.titulo || '')}</div>
              <div class="text-xs text-[var(--muted)] mt-0.5">${esc(p.descripcion || '')}</div>
            </div>
          `).join('')
        : '<div class="text-xs text-[var(--muted)]">Sin promociones activas</div>';
    }

    const sList = document.getElementById('servicios-list');
    if (sList) {
      const items = (servicios.servicios || servicios || []).filter((s) => s.activo !== false && s.activo !== 'FALSE');
      sList.innerHTML = items.length
        ? items.map((s) => `
            <div class="flex items-start gap-2">
              <span class="text-[var(--accent)] text-xs font-bold mt-0.5">${esc(s.tag || '•')}</span>
              <div>
                <div class="font-semibold text-sm">${esc(s.nombre || '')}</div>
                <div class="text-xs text-[var(--muted)]">${esc(s.descripcion || '')}</div>
              </div>
            </div>
          `).join('')
        : '<div class="text-xs text-[var(--muted)]">Sin servicios listados</div>';
    }

    const mList = document.getElementById('musica-list');
    if (mList) {
      const items = (musica.musica || musica || []).filter((m) => m.activo !== false && m.activo !== 'FALSE');
      mList.innerHTML = items.length
        ? items.map((m) => `
            <div class="flex items-center justify-between">
              <div>
                <div class="font-semibold text-sm">${esc(m.titulo || '')}</div>
                <div class="text-xs text-[var(--muted)]">${esc(m.artista || '')}</div>
              </div>
              <span class="text-xs text-[var(--muted)]">${esc(m.duracion || '')}</span>
            </div>
          `).join('')
        : '<div class="text-xs text-[var(--muted)]">Playlist a disposición del conductor</div>';
    }
  } catch (_) {}
}

function showReposo(driver) {
  // Quitar contenido normal
  const content = document.getElementById('tablet-content');
  if (content) content.innerHTML = '';

  let overlay = document.getElementById('reposo-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'reposo-overlay';
    overlay.className = 'reposo-screen';
    document.body.appendChild(overlay);
  }

  overlay.innerHTML = `
    <div class="scan-line"></div>
   <div class="reposo-logo mb-8">
      <img src="./icons/icon-512.png" alt="Conecta" class="w-24 h-24 rounded-3xl object-cover mx-auto" style="box-shadow:0 0 60px rgba(0,212,255,0.35)" />
    </div>
    <div class="font-display text-5xl font-bold tabular-nums mb-4" id="reposo-clock"></div>
    <div class="text-center max-w-sm px-6 space-y-2">
      <p class="font-display text-lg font-bold text-[var(--accent)]">Unidad en reposo</p>
      <p class="text-sm text-[var(--muted)] leading-relaxed">
        El conductor está fuera de línea en este momento.<br>
        En breve iniciamos servicio.
      </p>
      ${driver?.nombre ? `<p class="text-xs text-[var(--muted)] mt-3 opacity-60">${esc(driver.nombre)} · ${esc(driver.placa || '')}</p>` : ''}
    </div>
  `;

  const tick = () => {
    const el = document.getElementById('reposo-clock');
    if (el) {
      el.textContent = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    }
  };
  tick();
}

function showOffline(msg) {
  document.getElementById('reposo-overlay')?.remove();
  const content = document.getElementById('tablet-content');
  if (!content) return;
  content.innerHTML = `
    <div class="glass p-8 text-center space-y-3">
      <div class="badge badge-offline mx-auto">FUERA DE LÍNEA</div>
      <p class="text-sm text-[var(--muted)]">${esc(msg)}</p>
      <p class="text-xs text-[var(--muted)]">Verifica la vinculación del conductor (logo 3s).</p>
    </div>
  `;
}

function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function destroyTablet() {
  disableWakeLock();
  stopPolling();
  clearInterval(clockTimer);
  document.getElementById('reposo-overlay')?.remove();
}
