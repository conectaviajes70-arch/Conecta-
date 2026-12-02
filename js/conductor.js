/* ============================================================
   CONECTA — Módulo Conductor
   ============================================================ */

import { CONFIG } from './config.js';
import {
  loginConductor, registrarConductor, actualizarConductor,
  setOnline, getReservasConductor, getPool, actualizarReserva,
  getConductor
} from './api.js';
import { showToast, openTycModal } from './app.js';

let currentDriver = null;
let pollTimer = null;
let knownReservaIds = new Set();
let audioCtx = null;

export async function initConductor() {
  try {
    const saved = localStorage.getItem('conecta_driver');
    if (saved) currentDriver = JSON.parse(saved);
  } catch (_) {}

  renderHeader();

  if (currentDriver?.driverId) {
    await refreshDriverData();
    showDashboard();
    startPolling();
  } else {
    showAuth();
  }
}

function renderHeader() {
  const header = document.getElementById('global-header');
  header.innerHTML = `
    <div class="flex items-center gap-2 min-w-0">
      <div class="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style="background:linear-gradient(135deg,var(--accent-2),var(--accent))">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
      </div>
      <span class="font-display font-bold text-base">Conecta</span>
      <span class="text-xs text-[var(--muted)] ml-1">Conductor</span>
    </div>
    <div class="flex items-center gap-2">
      <button id="theme-btn" class="theme-toggle" aria-label="Tema">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
      </button>
      ${currentDriver ? `<button id="logout-btn" class="text-xs text-[var(--muted)] px-2 py-1 rounded-lg hover:bg-white/10">Salir</button>` : ''}
    </div>
  `;
  document.getElementById('theme-btn')?.addEventListener('click', () => window.toggleTheme?.());
  document.getElementById('logout-btn')?.addEventListener('click', () => {
    localStorage.removeItem('conecta_driver');
    currentDriver = null;
    stopPolling();
    window.location.href = './?rol=conductor';
  });
}

/* ---------- Auth 3 pasos ---------- */
function showAuth() {
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div class="pt-4 space-y-4">
      <div class="text-center mb-4">
        <h1 class="font-display text-2xl font-bold">Portal Conductor</h1>
        <p class="text-sm text-[var(--muted)] mt-1">Inicia sesión o regístrate en 3 pasos</p>
      </div>
      <div class="glass p-5 space-y-4">
        <div class="flex gap-2">
          <button id="tab-login" class="flex-1 py-2.5 rounded-xl text-sm font-semibold neon-btn">Iniciar sesión</button>
          <button id="tab-register" class="flex-1 py-2.5 rounded-xl text-sm font-semibold glass-2 border border-[var(--line)]">Registrarse</button>
        </div>
        <div id="auth-form"></div>
      </div>
    </div>
  `;

  const showLogin = () => {
    document.getElementById('tab-login').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold neon-btn';
    document.getElementById('tab-register').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold glass-2 border border-[var(--line)]';
    document.getElementById('auth-form').innerHTML = `
      <form id="login-form" class="space-y-3">
        <input type="email" id="login-correo" class="input-field" placeholder="Correo electrónico" required />
        <input type="password" id="login-pass" class="input-field" placeholder="Contraseña" required />
        <button type="submit" class="neon-btn w-full py-3.5 rounded-2xl text-sm">Entrar</button>
      </form>
    `;
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await loginConductor(
          document.getElementById('login-correo').value.trim(),
          document.getElementById('login-pass').value
        );
        currentDriver = res.conductor || res;
        localStorage.setItem('conecta_driver', JSON.stringify(currentDriver));
        showToast('Sesión iniciada', 'success');
        renderHeader();
        showDashboard();
        startPolling();
      } catch (err) {
        showToast(err.message || 'Error al iniciar sesión', 'error');
      }
    });
  };

  let step = 1;
  let regData = {};

  const showRegister = () => {
    document.getElementById('tab-register').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold neon-btn';
    document.getElementById('tab-login').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold glass-2 border border-[var(--line)]';
    renderRegStep();
  };

  const renderRegStep = () => {
    const form = document.getElementById('auth-form');
    if (step === 1) {
      form.innerHTML = `
        <div class="text-xs text-[var(--muted)] mb-2">Paso 1 de 3 — Datos personales</div>
        <form id="reg-step1" class="space-y-3">
          <input type="text" id="r-nombre" class="input-field" placeholder="Nombre completo" required value="${esc(regData.nombre || '')}" />
          <input type="tel" id="r-tel" class="input-field" placeholder="Teléfono (10 dígitos)" required pattern="[0-9]{10}" value="${esc(regData.telefono || '')}" />
          <input type="email" id="r-correo" class="input-field" placeholder="Correo electrónico" required value="${esc(regData.correo || '')}" />
          <input type="password" id="r-pass" class="input-field" placeholder="Contraseña (mín. 6)" required minlength="6" />
          <input type="text" id="r-ciudad" class="input-field" placeholder="Ciudad" value="${esc(regData.ciudad || 'Ciudad de México')}" />
          <button type="submit" class="neon-btn w-full py-3 rounded-2xl text-sm">Siguiente</button>
        </form>
      `;
      document.getElementById('reg-step1').addEventListener('submit', (e) => {
        e.preventDefault();
        regData = {
          ...regData,
          nombre: document.getElementById('r-nombre').value.trim(),
          telefono: document.getElementById('r-tel').value.trim(),
          correo: document.getElementById('r-correo').value.trim(),
          password: document.getElementById('r-pass').value,
          ciudad: document.getElementById('r-ciudad').value.trim()
        };
        step = 2;
        renderRegStep();
      });
    } else if (step === 2) {
      form.innerHTML = `
        <div class="text-xs text-[var(--muted)] mb-2">Paso 2 de 3 — Documentos y vehículo</div>
        <form id="reg-step2" class="space-y-3">
          <input type="text" id="r-lic" class="input-field" placeholder="Número de licencia" required value="${esc(regData.licenciaNumero || '')}" />
          <input type="date" id="r-lic-vig" class="input-field" placeholder="Vigencia licencia" required value="${esc(regData.licenciaVigencia || '')}" />
          <input type="text" id="r-circ" class="input-field" placeholder="Tarjeta de circulación" value="${esc(regData.circulacion || '')}" />
          <input type="text" id="r-aseg" class="input-field" placeholder="Aseguradora" value="${esc(regData.aseguradora || '')}" />
          <input type="date" id="r-seg-vig" class="input-field" value="${esc(regData.seguroVigencia || '')}" />
          <div class="grid grid-cols-2 gap-2">
            <input type="text" id="r-marca" class="input-field" placeholder="Marca" required value="${esc(regData.marca || '')}" />
            <input type="text" id="r-modelo" class="input-field" placeholder="Modelo" required value="${esc(regData.modelo || '')}" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <input type="number" id="r-anio" class="input-field" placeholder="Año" required value="${esc(regData.anio || '')}" />
            <input type="text" id="r-color" class="input-field" placeholder="Color" required value="${esc(regData.color || '')}" />
          </div>
          <input type="text" id="r-placa" class="input-field" placeholder="Placas" required value="${esc(regData.placa || '')}" />
          <div class="flex gap-2">
            <button type="button" id="btn-back" class="flex-1 py-3 rounded-2xl text-sm glass-2 border border-[var(--line)]">Atrás</button>
            <button type="submit" class="flex-1 neon-btn py-3 rounded-2xl text-sm">Siguiente</button>
          </div>
        </form>
      `;
      document.getElementById('btn-back').addEventListener('click', () => { step = 1; renderRegStep(); });
      document.getElementById('reg-step2').addEventListener('submit', (e) => {
        e.preventDefault();
        regData = {
          ...regData,
          licenciaNumero: document.getElementById('r-lic').value.trim(),
          licenciaVigencia: document.getElementById('r-lic-vig').value,
          circulacion: document.getElementById('r-circ').value.trim(),
          aseguradora: document.getElementById('r-aseg').value.trim(),
          seguroVigencia: document.getElementById('r-seg-vig').value,
          marca: document.getElementById('r-marca').value.trim(),
          modelo: document.getElementById('r-modelo').value.trim(),
          anio: document.getElementById('r-anio').value,
          color: document.getElementById('r-color').value.trim(),
          placa: document.getElementById('r-placa').value.trim().toUpperCase()
        };
        step = 3;
        renderRegStep();
      });
    } else {
      form.innerHTML = `
        <div class="text-xs text-[var(--muted)] mb-2">Paso 3 de 3 — Términos y envío</div>
        <form id="reg-step3" class="space-y-4">
          <div class="glass-2 p-3 rounded-xl text-xs text-[var(--muted)] space-y-1">
            <div><strong class="text-[var(--text)]">Nombre:</strong> ${esc(regData.nombre)}</div>
            <div><strong class="text-[var(--text)]">Vehículo:</strong> ${esc(regData.marca)} ${esc(regData.modelo)} · ${esc(regData.placa)}</div>
            <div><strong class="text-[var(--text)]">Tel:</strong> ${esc(regData.telefono)}</div>
          </div>
          <label class="flex items-start gap-2 text-xs text-[var(--muted)] cursor-pointer">
            <input type="checkbox" id="r-tyc" class="mt-0.5 accent-[var(--accent)]" required />
            <span>He leído y acepto los <button type="button" id="r-tyc-link" class="text-[var(--accent)] underline">Términos y Condiciones</button> de uso, políticas de contacto durante el viaje y el Aviso de Privacidad de Conecta. *</span>
          </label>
          <div class="flex gap-2">
            <button type="button" id="btn-back" class="flex-1 py-3 rounded-2xl text-sm glass-2 border border-[var(--line)]">Atrás</button>
            <button type="submit" class="flex-1 neon-btn py-3 rounded-2xl text-sm">Registrar</button>
          </div>
        </form>
      `;
      document.getElementById('r-tyc-link')?.addEventListener('click', openTycModal);
      document.getElementById('btn-back').addEventListener('click', () => { step = 2; renderRegStep(); });
      document.getElementById('reg-step3').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!document.getElementById('r-tyc').checked) {
          showToast('Debes aceptar los Términos y Condiciones', 'error');
          return;
        }
        try {
          const res = await registrarConductor({ ...regData, acepta_tyc: true });
          currentDriver = res.conductor || res;
          localStorage.setItem('conecta_driver', JSON.stringify(currentDriver));
          showToast('Registro enviado. Pendiente de validación.', 'success');
          renderHeader();
          showDashboard();
          startPolling();
        } catch (err) {
          showToast(err.message || 'Error al registrar', 'error');
        }
      });
    }
  };

  document.getElementById('tab-login').addEventListener('click', showLogin);
  document.getElementById('tab-register').addEventListener('click', showRegister);
  showLogin();
}

async function refreshDriverData() {
  if (!currentDriver?.driverId) return;
  try {
    const data = await getConductor(currentDriver.driverId);
    const d = data.conductor || data;
    if (d?.driverId) {
      currentDriver = { ...currentDriver, ...d };
      localStorage.setItem('conecta_driver', JSON.stringify(currentDriver));
    }
  } catch (_) {}
}

/* ---------- Dashboard ---------- */
function showDashboard() {
  const main = document.getElementById('main-content');
  const isOnline = currentDriver.online === true || currentDriver.online === 'TRUE' || currentDriver.online === 'true';
  const membresiaOk = currentDriver.membresia === 'ACTIVO';
  const validacionOk = currentDriver.status_validacion === 'APROBADO';
  const canGoOnline = membresiaOk && validacionOk;

  main.innerHTML = `
    <div class="space-y-4 pt-2" id="driver-dash">
      <!-- Perfil + Online -->
      <div class="glass p-5 space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <div class="font-display font-bold text-lg">${esc(currentDriver.nombre)}</div>
            <div class="text-xs text-[var(--muted)]">${esc(currentDriver.driverId)} · ${esc(currentDriver.placa)}</div>
          </div>
          <div class="flex items-center gap-3">
            <span id="online-label" class="text-xs font-semibold ${isOnline ? 'text-[var(--green)]' : 'text-[var(--muted)]'}">${isOnline ? 'EN LÍNEA' : 'FUERA DE LÍNEA'}</span>
            <label class="toggle-switch">
              <input type="checkbox" id="online-toggle" ${isOnline ? 'checked' : ''} ${canGoOnline ? '' : 'disabled'} />
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        ${!canGoOnline ? `
          <div class="glass-2 p-3 rounded-xl text-xs text-[var(--muted)]">
            ${!validacionOk ? `<div class="text-[var(--red)] font-semibold">Validación: ${esc(currentDriver.status_validacion || 'PENDIENTE')}</div>` : ''}
            ${!membresiaOk ? `<div class="text-[var(--red)] font-semibold">Membresía inactiva — renueva para salir en línea</div>` : ''}
          </div>
        ` : ''}
      </div>

      <!-- Membresía -->
      <div class="glass p-5 space-y-2">
        <h3 class="font-display font-bold text-sm">Membresía</h3>
        <div class="flex items-center justify-between">
          <span class="badge ${membresiaOk ? 'badge-online' : 'badge-offline'}">${esc(currentDriver.membresia || 'INACTIVO')}</span>
          <span class="text-xs text-[var(--muted)]">Vence: ${esc(currentDriver.fecha_vencimiento || '—')}</span>
        </div>
        ${!membresiaOk ? `
          <p class="text-xs text-[var(--red)] mt-1">Renueva tu membresía para habilitar bandeja, pool y modo en línea.</p>
        ` : ''}
      </div>

      <!-- Notificaciones -->
      <div class="glass p-5 space-y-3">
        <h3 class="font-display font-bold text-sm">Alertas en segundo plano</h3>
        <button id="btn-notif" class="neon-btn w-full py-3 rounded-2xl text-sm">Activar alertas en segundo plano</button>
        <div id="ios-install-hint" class="hidden text-xs text-[var(--muted)] leading-relaxed glass-2 p-3 rounded-xl">
          <strong class="text-[var(--text)]">iOS Safari:</strong> Para recibir notificaciones, toca el botón Compartir
          <svg class="inline" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
          y selecciona <strong>“Añadir a pantalla de inicio”</strong>. Luego abre Conecta desde el icono.
        </div>
      </div>

      <!-- Viaje activo -->
      <div id="viaje-activo-box" class="hidden"></div>

      <!-- Bandeja directa (15s) -->
      <div class="glass p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="font-display font-bold text-sm">Bandeja directa</h3>
          <span class="text-xs text-[var(--muted)]">Solicitudes a ti</span>
        </div>
        <div id="bandeja-list" class="space-y-3">
          <div class="text-xs text-[var(--muted)] text-center py-4">Sin solicitudes directas</div>
        </div>
      </div>

      <!-- Pool General -->
      <div class="glass p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="font-display font-bold text-sm">Pool General</h3>
          <span class="text-xs text-[var(--muted)]">Disponibles</span>
        </div>
        <div id="pool-list" class="space-y-3">
          <div class="text-xs text-[var(--muted)] text-center py-4">Sin viajes en pool</div>
        </div>
      </div>
    </div>
  `;

  // Toggle online
  document.getElementById('online-toggle')?.addEventListener('change', async (e) => {
    if (!canGoOnline) {
      e.target.checked = false;
      showToast('Membresía o validación insuficiente', 'error');
      return;
    }
    const online = e.target.checked;
    try {
      await setOnline(currentDriver.driverId, online);
      currentDriver.online = online;
      localStorage.setItem('conecta_driver', JSON.stringify(currentDriver));
      document.getElementById('online-label').textContent = online ? 'EN LÍNEA' : 'FUERA DE LÍNEA';
      document.getElementById('online-label').className = `text-xs font-semibold ${online ? 'text-[var(--green)]' : 'text-[var(--muted)]'}`;
      showToast(online ? 'Ahora estás en línea' : 'Fuera de línea', 'success');
    } catch (err) {
      e.target.checked = !online;
      showToast(err.message || 'Error', 'error');
    }
  });

  // Notificaciones
  document.getElementById('btn-notif')?.addEventListener('click', requestNotifications);

  // iOS hint
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS && !window.navigator.standalone) {
    document.getElementById('ios-install-hint')?.classList.remove('hidden');
  }

  loadBandejaAndPool();
}

async function requestNotifications() {
  if (!('Notification' in window)) {
    showToast('Notificaciones no soportadas en este navegador', 'error');
    return;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      showToast('Alertas activadas', 'success');
      // Registrar SW si no está
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        // Prueba
        reg.active?.postMessage({
          type: 'SHOW_NOTIFICATION',
          payload: {
            title: 'Conecta',
            body: 'Alertas activadas correctamente',
            url: './?rol=conductor',
            tag: 'conecta-test'
          }
        });
      }
    } else {
      showToast('Permiso denegado', 'error');
    }
  } catch (err) {
    showToast('Error al solicitar permiso', 'error');
  }
}

async function loadBandejaAndPool() {
  if (!currentDriver?.driverId) return;
  const membresiaOk = currentDriver.membresia === 'ACTIVO';
  const isOnline = currentDriver.online === true || currentDriver.online === 'TRUE' || currentDriver.online === 'true';

  // Bandeja directa
  try {
    const data = await getReservasConductor(currentDriver.driverId);
    const list = (data.reservas || data || []).filter((r) =>
      ['Esperando', 'Aceptado', 'En camino', 'En viaje'].includes(r.status)
    );

    // Viaje activo
    const activo = list.find((r) => ['Aceptado', 'En camino', 'En viaje'].includes(r.status));
    renderViajeActivo(activo);

    // Bandeja (Esperando dirigidas a este conductor)
    const bandeja = list.filter((r) => r.status === 'Esperando');
    const bEl = document.getElementById('bandeja-list');
    if (bEl) {
      if (!membresiaOk || !isOnline) {
        bEl.innerHTML = `<div class="text-xs text-[var(--muted)] text-center py-3">${!membresiaOk ? 'Membresía inactiva' : 'Debes estar en línea'}</div>`;
      } else if (!bandeja.length) {
        bEl.innerHTML = `<div class="text-xs text-[var(--muted)] text-center py-4">Sin solicitudes directas</div>`;
      } else {
        bEl.innerHTML = bandeja.map((r) => renderReservaCard(r, true)).join('');
        bindAcceptButtons(bEl);
      }

      // Detectar nuevas para notificación
      bandeja.forEach((r) => {
        if (!knownReservaIds.has(r.id)) {
          knownReservaIds.add(r.id);
          notifyNewTrip(r);
        }
      });
    }
  } catch (_) {}

  // Pool
  try {
    const data = await getPool();
    const pool = (data.reservas || data || []).filter((r) => r.status === 'Esperando' || r.status === 'Pool');
    const pEl = document.getElementById('pool-list');
    if (pEl) {
      if (!membresiaOk || !isOnline) {
        pEl.innerHTML = `<div class="text-xs text-[var(--muted)] text-center py-3">${!membresiaOk ? 'Membresía inactiva' : 'Debes estar en línea'}</div>`;
      } else if (!pool.length) {
        pEl.innerHTML = `<div class="text-xs text-[var(--muted)] text-center py-4">Sin viajes en pool</div>`;
      } else {
        pEl.innerHTML = pool.map((r) => renderReservaCard(r, false)).join('');
        bindAcceptButtons(pEl);
      }

      pool.forEach((r) => {
        if (!knownReservaIds.has(r.id)) {
          knownReservaIds.add(r.id);
          notifyNewTrip(r);
        }
      });
    }
  } catch (_) {}
}

function renderReservaCard(r, isDirect) {
  const remaining = r.deadline ? Math.max(0, Math.round((new Date(r.deadline) - Date.now()) / 1000)) : null;
  return `
    <div class="glass-2 p-4 rounded-2xl space-y-2" data-id="${esc(r.id)}">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-[var(--accent)]">${isDirect ? 'DIRECTA' : 'POOL'}</span>
        ${remaining != null ? `<span class="text-xs text-[var(--muted)]">${remaining}s</span>` : ''}
      </div>
      <div class="text-sm font-semibold">${esc(r.nombre)}</div>
      <div class="text-xs text-[var(--muted)] space-y-0.5">
        <div>📍 ${esc(r.origen)}</div>
        ${r.parada ? `<div>⏸ ${esc(r.parada)}</div>` : ''}
        <div>🏁 ${esc(r.destino)}</div>
      </div>
      <div class="flex items-center justify-between mt-2">
        <span class="font-display font-bold text-[var(--accent)]">$${r.price}</span>
        <div class="flex gap-2">
          <button class="btn-reject px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--red)] text-[var(--red)]" data-id="${esc(r.id)}">Rechazar</button>
          <button class="btn-accept neon-btn px-4 py-1.5 rounded-xl text-xs" data-id="${esc(r.id)}">Aceptar</button>
        </div>
      </div>
    </div>
  `;
}

function bindAcceptButtons(container) {
  container.querySelectorAll('.btn-accept').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      try {
        await actualizarReserva({
          id,
          status: 'Aceptado',
          driverId: currentDriver.driverId,
          driverName: currentDriver.nombre,
          driverPhone: currentDriver.telefono
        });
        showToast('Viaje aceptado', 'success');
        loadBandejaAndPool();
      } catch (err) {
        showToast(err.message || 'No se pudo aceptar (quizá ya fue tomado)', 'error');
        loadBandejaAndPool();
      }
    });
  });
  container.querySelectorAll('.btn-reject').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      try {
        await actualizarReserva({ id, status: 'Cancelado' });
        showToast('Solicitud rechazada', 'info');
        loadBandejaAndPool();
      } catch (err) {
        showToast(err.message || 'Error', 'error');
      }
    });
  });
}

function renderViajeActivo(r) {
  const box = document.getElementById('viaje-activo-box');
  if (!box) return;
  if (!r) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  const phone = cleanPhone(r.telefono);
  const canCall = ['Aceptado', 'En camino', 'En viaje'].includes(r.status);

  box.innerHTML = `
    <div class="glass p-5 space-y-4 border border-[var(--green)]">
      <div class="flex items-center justify-between">
        <h3 class="font-display font-bold text-sm text-[var(--green)]">VIAJE ACTIVO</h3>
        <span class="badge badge-online">${esc(r.status)}</span>
      </div>
      <div class="text-sm space-y-1">
        <div><strong>${esc(r.nombre)}</strong> · ${esc(r.telefono)}</div>
        <div class="text-xs text-[var(--muted)]">📍 ${esc(r.origen)}</div>
        ${r.parada ? `<div class="text-xs text-[var(--muted)]">⏸ ${esc(r.parada)}</div>` : ''}
        <div class="text-xs text-[var(--muted)]">🏁 ${esc(r.destino)}</div>
        <div class="font-display font-bold text-lg text-[var(--accent)] mt-1">$${r.price}</div>
      </div>
      ${canCall && phone ? `
        <a href="tel:${phone}" class="call-btn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
          Llamar al pasajero
        </a>
        <p class="call-legal">Comunicación directa exclusiva para coordinación del viaje activo (aplican Términos y Condiciones de uso y privacidad de Conecta).</p>
      ` : ''}
      <div class="flex gap-2">
        ${r.status === 'Aceptado' ? `<button class="btn-status neon-btn flex-1 py-2.5 rounded-xl text-xs" data-status="En camino">En camino</button>` : ''}
        ${r.status === 'En camino' ? `<button class="btn-status neon-btn flex-1 py-2.5 rounded-xl text-xs" data-status="En viaje">Iniciar viaje</button>` : ''}
        ${r.status === 'En viaje' ? `<button class="btn-status neon-btn flex-1 py-2.5 rounded-xl text-xs" data-status="Terminado">Finalizar</button>` : ''}
        <button class="btn-status flex-1 py-2.5 rounded-xl text-xs border border-[var(--red)] text-[var(--red)]" data-status="Cancelado">Cancelar</button>
      </div>
    </div>
  `;

  box.querySelectorAll('.btn-status').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await actualizarReserva({ id: r.id, status: btn.dataset.status });
        showToast(`Estado: ${btn.dataset.status}`, 'success');
        loadBandejaAndPool();
      } catch (err) {
        showToast(err.message || 'Error', 'error');
      }
    });
  });
}

function notifyNewTrip(r) {
  // Sonido sintético
  playAlertSound();

  // Notificación SW
  if ('serviceWorker' in navigator && Notification.permission === 'granted') {
    navigator.serviceWorker.ready.then((reg) => {
      reg.active?.postMessage({
        type: 'SHOW_NOTIFICATION',
        payload: {
          title: 'Nueva solicitud · Conecta',
          body: `${r.nombre}: ${r.origen} → ${r.destino} · $${r.price}`,
          url: './?rol=conductor',
          tag: 'conecta-trip-' + r.id
        }
      });
    });
  }
}

function playAlertSound() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = 880;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.4);

    // Segunda nota
    setTimeout(() => {
      const osc2 = audioCtx.createOscillator();
      const gain2 = audioCtx.createGain();
      osc2.connect(gain2);
      gain2.connect(audioCtx.destination);
      osc2.frequency.value = 1174;
      osc2.type = 'sine';
      gain2.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
      osc2.start(audioCtx.currentTime);
      osc2.stop(audioCtx.currentTime + 0.35);
    }, 200);
  } catch (_) {}
}

function startPolling() {
  stopPolling();
  const isOnline = () => currentDriver?.online === true || currentDriver?.online === 'TRUE' || currentDriver?.online === 'true';
  const isActivo = () => currentDriver?.membresia === 'ACTIVO';

  pollTimer = setInterval(() => {
    if (isOnline() && isActivo()) {
      loadBandejaAndPool();
    }
  }, CONFIG.POLL_CONDUCTOR_MS);
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

function cleanPhone(tel) {
  if (!tel) return '';
  return String(tel).replace(/[^\d+]/g, '');
}

function esc(str) {
  if (str == null) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function destroyConductor() {
  stopPolling();
}
