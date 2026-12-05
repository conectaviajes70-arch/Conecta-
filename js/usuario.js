/* ============================================================
   CONECTA — Módulo Pasajero / Usuario
   ============================================================ */

import { CONFIG } from './config.js';
import {
  loginUsuario, crearUsuario, getConductor, crearReserva,
  getReservasUsuario, actualizarReserva, getTarifas
} from './api.js';
import {
  setupAutocomplete, getRoute, renderMiniMap,
  getCurrentPosition, reverseGeocode
} from './mapbox.js';
import { showToast, openTycModal } from './app.js';

const ACCEPT_TIMEOUT_S = 40;

let currentUser = null;
let selectedDriver = null;
let originCoords = null;
let destCoords = null;
let stopCoords = null;
let hasStop = false;
let routeInfo = null;
let tarifas = { ...CONFIG.FALLBACK_TARIFAS };
let pollTimer = null;
let activeReserva = null;
let acceptTimer = null;
let acceptSeconds = 0;

export async function initUsuario() {
  const params = new URLSearchParams(window.location.search);
  const urlDriver = params.get('conductor');
  const savedDriver = localStorage.getItem('conecta_fav_driver');
  const preDriver = urlDriver || savedDriver;

  if (urlDriver) {
    localStorage.setItem('conecta_fav_driver', urlDriver.trim().toUpperCase());
  }

  try {
    const saved = localStorage.getItem('conecta_user');
    if (saved) currentUser = JSON.parse(saved);
  } catch (_) {}

  renderHeader();

  if (currentUser) {
    await loadTarifas();
    if (preDriver) await selectDriver(preDriver);
    await showMain();
    startPolling();
  } else {
    showAuth(preDriver);
  }
}

function renderHeader() {
  const header = document.getElementById('global-header');
  header.innerHTML = [
    '<div class="flex items-center gap-2 min-w-0">',
    '  <img src="./icons/icon-192.png" alt="Conecta" class="w-8 h-8 rounded-lg object-cover flex-shrink-0" />',
    '  <span class="font-display font-bold text-base">Conecta</span>',
    '  <span class="text-xs text-[var(--muted)] ml-1">Pasajero</span>',
    '</div>',
    '<div class="flex items-center gap-2">',
    '  <button id="theme-btn" class="theme-toggle" aria-label="Tema">',
    '    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>',
    '  </button>',
    currentUser ? '  <button id="logout-btn" class="text-xs text-[var(--muted)] px-2 py-1 rounded-lg hover:bg-white/10">Salir</button>' : '',
    '</div>'
  ].join('\n');

  document.getElementById('theme-btn')?.addEventListener('click', () => window.toggleTheme?.());
  document.getElementById('logout-btn')?.addEventListener('click', () => {
    localStorage.removeItem('conecta_user');
    currentUser = null;
    stopPolling();
    window.location.href = './?rol=usuario';
  });
}

function showAuth(preDriver) {
  const main = document.getElementById('main-content');
  main.innerHTML = [
    '<div class="pt-4 space-y-4">',
    '  <div class="text-center mb-6">',
    '    <h1 class="font-display text-2xl font-bold">Bienvenido</h1>',
    '    <p class="text-sm text-[var(--muted)] mt-1">Inicia sesión o regístrate para solicitar un viaje</p>',
    '  </div>',
    '  <div class="glass p-5 space-y-4" id="auth-box">',
    '    <div class="flex gap-2">',
    '      <button id="tab-login" class="flex-1 py-2.5 rounded-xl text-sm font-semibold neon-btn">Iniciar sesión</button>',
    '      <button id="tab-register" class="flex-1 py-2.5 rounded-xl text-sm font-semibold glass-2 border border-[var(--line)]">Registrarse</button>',
    '    </div>',
    '    <div id="auth-form"></div>',
    '  </div>',
    '</div>'
  ].join('\n');

  const showLogin = () => {
    document.getElementById('tab-login').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold neon-btn';
    document.getElementById('tab-register').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold glass-2 border border-[var(--line)]';
    document.getElementById('auth-form').innerHTML = [
      '<form id="login-form" class="space-y-3">',
      '  <input type="email" id="login-correo" class="input-field" placeholder="Correo electrónico" required />',
      '  <input type="password" id="login-pass" class="input-field" placeholder="Contraseña" required />',
      '  <button type="submit" class="neon-btn w-full py-3.5 rounded-2xl text-sm">Entrar</button>',
      '</form>'
    ].join('\n');

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await loginUsuario(
          document.getElementById('login-correo').value.trim(),
          document.getElementById('login-pass').value
        );
        currentUser = res.usuario || res;
        localStorage.setItem('conecta_user', JSON.stringify(currentUser));
        showToast('Sesión iniciada', 'success');
        renderHeader();
        await loadTarifas();
        if (preDriver) await selectDriver(preDriver);
        await showMain();
        startPolling();
      } catch (err) {
        showToast(err.message || 'Error al iniciar sesión', 'error');
      }
    });
  };

  const showRegister = () => {
    document.getElementById('tab-register').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold neon-btn';
    document.getElementById('tab-login').className = 'flex-1 py-2.5 rounded-xl text-sm font-semibold glass-2 border border-[var(--line)]';
    document.getElementById('auth-form').innerHTML = [
      '<form id="reg-form" class="space-y-3">',
      '  <input type="text" id="reg-nombre" class="input-field" placeholder="Nombre completo" required />',
      '  <input type="tel" id="reg-tel" class="input-field" placeholder="Teléfono (10 dígitos)" required pattern="[0-9]{10}" />',
      '  <input type="email" id="reg-correo" class="input-field" placeholder="Correo electrónico" required />',
      '  <input type="password" id="reg-pass" class="input-field" placeholder="Contraseña (mín. 6)" required minlength="6" />',
      '  <label class="flex items-start gap-2 text-xs text-[var(--muted)] cursor-pointer">',
      '    <input type="checkbox" id="reg-tyc" class="mt-0.5 accent-[var(--accent)]" required />',
      '    <span>He leído y acepto los <button type="button" id="reg-tyc-link" class="text-[var(--accent)] underline">Términos y Condiciones</button> de uso, políticas de contacto durante el viaje y el Aviso de Privacidad de Conecta. *</span>',
      '  </label>',
      '  <button type="submit" class="neon-btn w-full py-3.5 rounded-2xl text-sm">Crear cuenta</button>',
      '</form>'
    ].join('\n');

    document.getElementById('reg-tyc-link')?.addEventListener('click', openTycModal);

    document.getElementById('reg-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await crearUsuario({
          nombre: document.getElementById('reg-nombre').value.trim(),
          telefono: document.getElementById('reg-tel').value.trim(),
          correo: document.getElementById('reg-correo').value.trim(),
          password: document.getElementById('reg-pass').value
        });
        currentUser = res.usuario || res;
        localStorage.setItem('conecta_user', JSON.stringify(currentUser));
        showToast('Cuenta creada', 'success');
        renderHeader();
        await loadTarifas();
        if (preDriver) await selectDriver(preDriver);
        await showMain();
        startPolling();
      } catch (err) {
        showToast(err.message || 'Error al registrarse', 'error');
      }
    });
  };

  document.getElementById('tab-login')?.addEventListener('click', showLogin);
  document.getElementById('tab-register')?.addEventListener('click', showRegister);
  showLogin();
}

async function selectDriver(driverId) {
  try {
    const cleanId = String(driverId).trim().toUpperCase();
    const data = await getConductor(cleanId);
    selectedDriver = data.conductor || data;
    if (!selectedDriver?.driverId) {
      selectedDriver = null;
    } else {
      localStorage.setItem('conecta_fav_driver', selectedDriver.driverId);
    }
  } catch {
    selectedDriver = null;
  }
}

async function loadTarifas() {
  try {
    const data = await getTarifas();
    tarifas = data.tarifas || data || tarifas;
  } catch (_) {}
}

async function showMain() {
  const main = document.getElementById('main-content');
  main.innerHTML = [
    '<div class="space-y-4 pt-2" id="user-main">',
    '  <div id="driver-card" class="glass p-4"></div>',
    '  <div class="glass p-5 space-y-4" id="trip-form-box">',
    '    <h2 class="font-display font-bold text-lg">¿A dónde vamos?</h2>',
    '    <div class="relative">',
    '      <label class="text-xs text-[var(--muted)] font-semibold mb-1 block">Origen</label>',
    '      <div class="flex gap-2">',
    '        <input type="text" id="input-origen" class="input-field flex-1" placeholder="Dirección de origen" autocomplete="off" />',
    '        <button type="button" id="btn-gps" class="px-3 rounded-xl glass-2 border border-[var(--line)] text-xs font-semibold whitespace-nowrap">GPS</button>',
    '      </div>',
    '      <div id="suggest-origen" class="suggest-list hidden"></div>',
    '    </div>',
    '    <div id="stop-container" class="hidden relative">',
    '      <label class="text-xs text-[var(--muted)] font-semibold mb-1 block">Parada intermedia</label>',
    '      <div class="flex gap-2">',
    '        <input type="text" id="input-parada" class="input-field flex-1" placeholder="Dirección de parada" autocomplete="off" />',
    '        <button type="button" id="btn-remove-stop" class="px-3 rounded-xl text-[var(--red)] text-sm font-bold">✕</button>',
    '      </div>',
    '      <div id="suggest-parada" class="suggest-list hidden"></div>',
    '    </div>',
    '    <button type="button" id="btn-add-stop" class="text-sm text-[var(--accent)] font-semibold flex items-center gap-1">',
    '      <span class="text-lg leading-none">+</span> Agregar parada intermedia',
    '    </button>',
    '    <div class="relative">',
    '      <label class="text-xs text-[var(--muted)] font-semibold mb-1 block">Destino</label>',
    '      <input type="text" id="input-destino" class="input-field" placeholder="¿A dónde te dirigimos?" autocomplete="off" />',
    '      <div id="suggest-destino" class="suggest-list hidden"></div>',
    '    </div>',
    '    <div>',
    '      <label class="text-xs text-[var(--muted)] font-semibold mb-1 block">Notas (opcional)</label>',
    '      <input type="text" id="input-notas" class="input-field" placeholder="Ej: Edificio B, puerta principal" />',
    '    </div>',
    '    <div id="map-wrap" class="hidden">',
    '      <div id="mini-map" class="map-mini"></div>',
    '      <div id="route-summary" class="mt-2 text-sm text-center text-[var(--muted)]"></div>',
    '    </div>',
    '    <div id="price-box" class="hidden glass-2 p-4 rounded-2xl text-center">',
    '      <div class="text-xs text-[var(--muted)]">Tarifa estimada</div>',
    '      <div id="price-value" class="font-display text-3xl font-bold text-[var(--accent)] mt-1">$0</div>',
    '    </div>',
    '    <button id="btn-solicitar" class="neon-btn w-full py-4 rounded-2xl text-sm" disabled>Solicitar viaje</button>',
    '  </div>',
    '  <div id="active-trip" class="hidden"></div>',
    '</div>'
  ].join('\n');

  renderDriverCard();
  setupTripForm();
  await checkActiveReserva();
}

function renderDriverCard() {
  const card = document.getElementById('driver-card');
  if (!card) return;

  if (selectedDriver) {
    const rating = Number(selectedDriver.rating) || 5;
    const stars = '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating));
    card.innerHTML = [
      '<div class="flex items-center gap-3">',
      '  <div class="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style="background:linear-gradient(135deg,var(--accent-2),var(--accent))">',
      '    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
      '  </div>',
      '  <div class="min-w-0 flex-1">',
      `    <div class="font-semibold truncate">${esc(selectedDriver.nombre)}</div>`,
      `    <div class="text-xs text-[var(--muted)]">${esc(selectedDriver.marca)} ${esc(selectedDriver.modelo)} · ${esc(selectedDriver.placa)}</div>`,
      `    <div class="stars text-xs">${stars}</div>`,
      '  </div>',
      '  <button id="btn-change-driver" class="text-xs text-[var(--accent)] font-semibold">Cambiar</button>',
      '</div>'
    ].join('\n');

    document.getElementById('btn-change-driver')?.addEventListener('click', () => {
      selectedDriver = null;
      localStorage.removeItem('conecta_fav_driver');
      renderDriverCard();
    });
  } else {
    card.innerHTML = [
      '<div class="space-y-2">',
      '  <div class="flex items-center justify-between">',
      '    <div class="text-sm font-semibold">Conductor preferido (opcional)</div>',
      '    <span class="text-[11px] text-[var(--accent)] font-medium">Pool general activo</span>',
      '  </div>',
      '  <input type="text" id="input-driver-id" class="input-field" placeholder="ID del conductor (ej: DRV-001)" />',
      '  <button id="btn-load-driver" class="neon-btn w-full py-2.5 rounded-xl text-sm">Cargar conductor</button>',
      '  <p class="text-xs text-[var(--muted)]">Si lo dejas vacío, tu solicitud se enviará a todos los conductores disponibles.</p>',
      '</div>'
    ].join('\n');

    document.getElementById('btn-load-driver')?.addEventListener('click', async () => {
      const id = document.getElementById('input-driver-id').value.trim().toUpperCase();
      if (!id) return;
      await selectDriver(id);
      if (selectedDriver) {
        showToast('Conductor cargado y guardado', 'success');
        renderDriverCard();
      } else {
        showToast('Conductor no encontrado', 'error');
      }
    });
  }
}

function setupTripForm() {
  setupAutocomplete(
    document.getElementById('input-origen'),
    document.getElementById('suggest-origen'),
    (item) => {
      originCoords = item.center;
      tryCalcRoute();
    }
  );

  setupAutocomplete(
    document.getElementById('input-destino'),
    document.getElementById('suggest-destino'),
    (item) => {
      destCoords = item.center;
      tryCalcRoute();
    }
  );

  document.getElementById('btn-gps')?.addEventListener('click', async () => {
    try {
      showToast('Obteniendo ubicación…', 'info');
      const pos = await getCurrentPosition();
      originCoords = [pos.lon, pos.lat];
      const name = await reverseGeocode(pos.lon, pos.lat);
      document.getElementById('input-origen').value = name || `${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}`;
      tryCalcRoute();
    } catch {
      showToast('No se pudo obtener GPS', 'error');
    }
  });

  document.getElementById('btn-add-stop')?.addEventListener('click', () => {
    hasStop = true;
    document.getElementById('stop-container').classList.remove('hidden');
    document.getElementById('btn-add-stop').classList.add('hidden');
    setupAutocomplete(
      document.getElementById('input-parada'),
      document.getElementById('suggest-parada'),
      (item) => {
        stopCoords = item.center;
        tryCalcRoute();
      }
    );
  });

  document.getElementById('btn-remove-stop')?.addEventListener('click', () => {
    hasStop = false;
    stopCoords = null;
    document.getElementById('stop-container').classList.add('hidden');
    document.getElementById('btn-add-stop').classList.remove('hidden');
    document.getElementById('input-parada').value = '';
    tryCalcRoute();
  });

  document.getElementById('btn-solicitar')?.addEventListener('click', solicitarViaje);
}

async function tryCalcRoute() {
  if (!originCoords || !destCoords) return;

  try {
    routeInfo = await getRoute(originCoords, destCoords, hasStop ? stopCoords : null);
    document.getElementById('map-wrap')?.classList.remove('hidden');
    document.getElementById('price-box')?.classList.remove('hidden');

    renderMiniMap('mini-map', routeInfo, {
      origin: originCoords,
      destination: destCoords,
      waypoint: hasStop ? stopCoords : null
    });

    const price = calcPrice(routeInfo.distanceKm, routeInfo.durationMin, hasStop);
    document.getElementById('price-value').textContent = `$${price}`;
    document.getElementById('route-summary').textContent =
      `${routeInfo.distanceKm} km · ~${routeInfo.durationMin} min`;

    const btn = document.getElementById('btn-solicitar');
    if (btn) btn.disabled = false;
  } catch (err) {
    showToast('No se pudo calcular la ruta', 'error');
  }
}

function calcPrice(km, min, conParada) {
  const base = Number(tarifas.tarifa_base) || 30;
  const pkm = Number(tarifas.precio_km) || 8;
  const pmin = Number(tarifas.precio_min) || 1.8;
  const cargo = Number(tarifas.cargo_parada) || 15;
  return Math.round(base + km * pkm + min * pmin + (conParada ? cargo : 0));
}

async function solicitarViaje() {
  if (!originCoords || !destCoords || !routeInfo) {
    showToast('Completa origen y destino para continuar', 'error');
    return;
  }

  const price = calcPrice(routeInfo.distanceKm, routeInfo.durationMin, hasStop);
  const hasDirectDriver = Boolean(selectedDriver?.driverId);
  const deadline = hasDirectDriver
    ? new Date(Date.now() + ACCEPT_TIMEOUT_S * 1000).toISOString()
    : '';

  try {
    const payload = {
      nombre: currentUser.nombre,
      telefono: currentUser.telefono,
      origen: document.getElementById('input-origen').value,
      parada: hasStop ? document.getElementById('input-parada').value : '',
      destino: document.getElementById('input-destino').value,
      notas: document.getElementById('input-notas').value || '',
      driverId: hasDirectDriver ? selectedDriver.driverId : '',
      driverName: hasDirectDriver ? selectedDriver.nombre : '',
      driverPhone: hasDirectDriver ? (selectedDriver.telefono || '') : '',
      status: hasDirectDriver ? 'Esperando' : 'Pool General',
      price,
      km: routeInfo.distanceKm,
      minutes: routeInfo.durationMin,
      deadline
    };

    const res = await crearReserva(payload);
    activeReserva = res.reserva || res;
    showToast(
      hasDirectDriver ? 'Solicitud enviada al conductor' : 'Solicitud enviada a conductores cercanos',
      'success'
    );
    showActiveTrip(activeReserva);
    if (hasDirectDriver) startAcceptCountdown();
  } catch (err) {
    showToast(err.message || 'Error al solicitar', 'error');
  }
}

function showActiveTrip(reserva) {
  const box = document.getElementById('active-trip');
  const form = document.getElementById('trip-form-box');
  if (form) form.classList.add('hidden');
  if (!box) return;

  box.classList.remove('hidden');
  const status = reserva.status || 'Esperando';
  const canCall = ['Aceptado', 'En camino', 'En viaje'].includes(status);
  const canCancel = ['Esperando', 'Pool General'].includes(status);
  const phone = cleanPhone(reserva.driverPhone || selectedDriver?.telefono);
  const driverDisplay = reserva.driverName || selectedDriver?.nombre || 'Buscando conductor disponible…';

  box.innerHTML = [
    '<div class="glass p-5 space-y-4">',
    '  <div class="flex items-center justify-between">',
    '    <h2 class="font-display font-bold text-lg">Viaje activo</h2>',
    `    <span class="badge badge-pending">${esc(status)}</span>`,
    '  </div>',
    '  <div class="text-sm space-y-1">',
    `    <div><span class="text-[var(--muted)]">Origen:</span> ${esc(reserva.origen)}</div>`,
    reserva.parada ? `    <div><span class="text-[var(--muted)]">Parada:</span> ${esc(reserva.parada)}</div>` : '',
    `    <div><span class="text-[var(--muted)]">Destino:</span> ${esc(reserva.destino)}</div>`,
    `    <div><span class="text-[var(--muted)]">Conductor:</span> ${esc(driverDisplay)}</div>`,
    `    <div><span class="text-[var(--muted)]">Tarifa:</span> <strong>$${reserva.price}</strong></div>`,
    '  </div>',
    `  <div id="accept-countdown" class="text-center text-sm text-[var(--muted)]">${status === 'Pool General' ? 'Buscando conductor disponible en la red…' : ''}</div>`,
    canCall && phone ? [
      `  <a href="tel:${phone}" class="call-btn">`,
      '    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
      '    Llamar al conductor',
      '  </a>',
      '  <p class="call-legal">Comunicación directa exclusiva para coordinación del viaje activo (aplican Términos y Condiciones de uso y privacidad de Conecta).</p>'
    ].join('\n') : '',
    canCancel ? '  <button id="btn-cancelar" class="w-full py-3 rounded-2xl text-sm font-semibold border border-[var(--red)] text-[var(--red)]">Cancelar solicitud</button>' : '',
    '</div>'
  ].join('\n');

  document.getElementById('btn-cancelar')?.addEventListener('click', async () => {
    try {
      await actualizarReserva({ id: reserva.id, status: 'Cancelado' });
      activeReserva = null;
      clearInterval(acceptTimer);
      box.classList.add('hidden');
      form?.classList.remove('hidden');
      showToast('Solicitud cancelada', 'info');
    } catch (err) {
      showToast(err.message || 'Error', 'error');
    }
  });
}

function startAcceptCountdown() {
  clearInterval(acceptTimer);
  acceptSeconds = ACCEPT_TIMEOUT_S;
  const el = document.getElementById('accept-countdown');
  const tick = () => {
    if (el) el.textContent = `Esperando respuesta del conductor… ${acceptSeconds}s`;
    if (acceptSeconds <= 0) {
      clearInterval(acceptTimer);
      if (el) el.textContent = 'Tiempo agotado. Pasando al Pool General…';
    }
    acceptSeconds--;
  };
  tick();
  acceptTimer = setInterval(tick, 1000);
}

async function checkActiveReserva() {
  if (!currentUser?.telefono) return;
  try {
    const data = await getReservasUsuario(currentUser.telefono);
    const list = data.reservas || data || [];
    const active = list.find((r) =>
      ['Esperando', 'Pool General', 'Aceptado', 'En camino', 'En viaje'].includes(r.status)
    );
    if (active) {
      activeReserva = active;
      showActiveTrip(active);
      if (active.status === 'Esperando') startAcceptCountdown();
    }
  } catch (_) {}
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(async () => {
    if (!activeReserva?.id) {
      await checkActiveReserva();
      return;
    }
    try {
      const data = await getReservasUsuario(currentUser.telefono);
      const list = data.reservas || data || [];
      const updated = list.find((r) => r.id === activeReserva.id);
      if (updated && updated.status !== activeReserva.status) {
        activeReserva = updated;
        showActiveTrip(updated);
        if (updated.status !== 'Esperando') clearInterval(acceptTimer);
        if (['Terminado', 'Cancelado'].includes(updated.status)) {
          setTimeout(() => {
            document.getElementById('active-trip')?.classList.add('hidden');
            document.getElementById('trip-form-box')?.classList.remove('hidden');
            activeReserva = null;
          }, 3000);
        }
      }
    } catch (_) {}
  }, CONFIG.POLL_USUARIO_MS);
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  clearInterval(acceptTimer);
}

function cleanPhone(tel) {
  if (!tel) return '';
  return String(tel).replace(/[^\d+]/g, '');
}

function esc(str) {
  if (str == null) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function destroyUsuario() {
  stopPolling();
}

