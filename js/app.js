/* ============================================================
   CONECTA — Enrutador principal, tema y utilidades globales
   ============================================================ */

import { CONFIG } from './config.js';

/* ---------- Tema ---------- */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('conecta_theme', theme);
  // Actualizar theme-color meta
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'light' ? '#f1f5f9' : '#020617';
}

function initTheme() {
  const saved = localStorage.getItem('conecta_theme');
  const theme = saved || 'dark';
  applyTheme(theme);
}

export function toggleTheme() {
  const current = document.documentElement.dataset.theme || 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

export function getTheme() {
  return document.documentElement.dataset.theme || 'dark';
}

window.toggleTheme = toggleTheme;

/* ---------- Toast ---------- */
export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = '0.3s';
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

/* ---------- Modal TyC ---------- */
export function openTycModal() {
  const modal = document.getElementById('tyc-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeTycModal() {
  const modal = document.getElementById('tyc-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

/* ---------- Service Worker ---------- */
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (err) {
    console.warn('SW registration failed:', err);
  }
}

/* ---------- Pantalla de selección de rol ---------- */
function showRoleSelector() {
  const header = document.getElementById('global-header');
  header.innerHTML = [
    '<div class="flex items-center gap-2">',
    '  <img src="./icons/icon-192.png" alt="Conecta" class="w-8 h-8 rounded-lg object-cover" />',
    '  <span class="font-display font-bold text-base">Conecta</span>',
    '</div>',
    '<button id="theme-btn" class="theme-toggle" aria-label="Tema">',
    '  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>',
    '</button>'
  ].join('\n');
  document.getElementById('theme-btn')?.addEventListener('click', toggleTheme);

  const main = document.getElementById('main-content');
  main.innerHTML = [
    '<div class="flex flex-col items-center justify-center min-h-[70vh] space-y-6 px-2 py-4">',
    '  <div class="text-center space-y-2">',
    '    <img src="./icons/icon-512.png" alt="Conecta" class="w-20 h-20 mx-auto rounded-3xl object-cover mb-4" style="box-shadow:0 0 40px rgba(0,212,255,0.3)">',
    '    <h1 class="font-display text-3xl font-extrabold tracking-tight">Conecta</h1>',
    '    <p class="text-sm text-[var(--muted)]">Movilidad inteligente · CDMX & Edomex</p>',
    '  </div>',
    '  <div class="w-full space-y-3">',
    '    <a href="?rol=usuario" class="glass flex items-center gap-4 p-5 rounded-3xl hover:scale-[1.02] transition-transform no-underline text-[var(--text)]">',
    '      <div class="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style="background:rgba(0,212,255,0.15)">',
    '        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    '      </div>',
    '      <div>',
    '        <div class="font-display font-bold text-lg">Pasajero</div>',
    '        <div class="text-xs text-[var(--muted)]">Solicita un viaje</div>',
    '      </div>',
    '    </a>',
    '    <a href="?rol=conductor" class="glass flex items-center gap-4 p-5 rounded-3xl hover:scale-[1.02] transition-transform no-underline text-[var(--text)]">',
    '      <div class="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style="background:rgba(0,229,160,0.15)">',
    '        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--green)" stroke-width="2"><rect x="1" y="3" width="15" height="13" rx="2"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
    '      </div>',
    '      <div>',
    '        <div class="font-display font-bold text-lg">Conductor</div>',
    '        <div class="text-xs text-[var(--muted)]">Gestiona viajes y disponibilidad</div>',
    '      </div>',
    '    </a>',
    '    <a href="?rol=tablet" class="glass flex items-center gap-4 p-5 rounded-3xl hover:scale-[1.02] transition-transform no-underline text-[var(--text)]">',
    '      <div class="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style="background:rgba(0,119,255,0.15)">',
    '        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--accent-2)" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>',
    '      </div>',
    '      <div>',
    '        <div class="font-display font-bold text-lg">Tablet a bordo</div>',
    '        <div class="text-xs text-[var(--muted)]">Modo kiosco · QR y bienvenida</div>',
    '      </div>',
    '    </a>',
    '    <div class="grid grid-cols-2 gap-2.5 pt-1">',
    '      <a href="./terminos.html" class="glass-2 border border-[var(--line)] py-3 px-3 rounded-2xl text-xs font-semibold text-[var(--accent)] hover:bg-white/5 transition-colors text-center no-underline">',
    '        Términos y Condiciones',
    '      </a>',
    '      <a href="./privacidad.html" class="glass-2 border border-[var(--line)] py-3 px-3 rounded-2xl text-xs font-semibold text-[var(--accent)] hover:bg-white/5 transition-colors text-center no-underline">',
    '        Aviso de Privacidad',
    '      </a>',
    '    </div>',
    '    <div class="glass p-5 rounded-3xl space-y-2">',
    '      <h2 class="font-display font-bold text-base text-[var(--text)]">¿Quiénes somos?</h2>',
    '      <p class="text-xs text-[var(--muted)] leading-relaxed">',
    '        Conecta une a conductores y pasajeros de forma simple: el pasajero escanea el código QR de la tablet del vehículo, pide su viaje y el conductor lo recibe al instante. Si el conductor no está disponible, tu solicitud pasa automáticamente a otros conductores en línea.',
    '      </p>',
    '    </div>',
    '  </div>',
    '  <p class="text-[10px] text-[var(--muted)] text-center opacity-60">Conecta v1.1 · PWA</p>',
    '</div>'
  ].join('\n');
}



/* ---------- Bootstrap ---------- */
async function boot() {
  initTheme();
  registerSW();

  // Modal TyC
  document.getElementById('tyc-close')?.addEventListener('click', closeTycModal);
  document.getElementById('tyc-accept-btn')?.addEventListener('click', closeTycModal);
  document.getElementById('tyc-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'tyc-modal') closeTycModal();
  });

  const params = new URLSearchParams(window.location.search);
  const rol = (params.get('rol') || '').toLowerCase();

  if (!rol || !CONFIG.ROLES.includes(rol)) {
    showRoleSelector();
    return;
  }

  // Cargar módulo según rol
  try {
    if (rol === 'tablet') {
      const mod = await import('./tablet.js');
      await mod.initTablet();
    } else if (rol === 'usuario') {
      const mod = await import('./usuario.js');
      await mod.initUsuario();
    } else if (rol === 'conductor') {
      const mod = await import('./conductor.js');
      await mod.initConductor();
    } else if (rol === 'validacion') {
      const mod = await import('./validacion.js');
      await mod.initValidacion();
    }
  } catch (err) {
    console.error('Error cargando módulo:', err);
    showToast('Error al cargar la interfaz', 'error');
    showRoleSelector();
  }
}

// Arranque
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
