/* ============================================================
   CONECTA — Cliente HTTP para Google Apps Script
   Usa text/plain para evitar preflight CORS
   ============================================================ */

import { CONFIG } from './config.js';

/**
 * Realiza una petición GET a la API.
 * @param {string} action - Nombre de la acción (ej: 'getAll', 'getConductor')
 * @param {Object} params - Parámetros adicionales
 * @returns {Promise<any>}
 */
export async function apiGet(action, params = {}) {
  const url = new URL(CONFIG.API_URL);
  url.searchParams.set('action', action);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  });

  const res = await fetch(url.toString(), {
    method: 'GET',
    redirect: 'follow'
  });

  if (!res.ok) {
    throw new Error(`API GET error: ${res.status}`);
  }

  const data = await res.json();
  if (data && data.error) {
    throw new Error(data.error);
  }
  return data;
}

/**
 * Realiza una petición POST a la API.
 * Content-Type: text/plain evita preflight CORS con Apps Script.
 * @param {string} action - Nombre de la acción
 * @param {Object} payload - Datos a enviar
 * @returns {Promise<any>}
 */
export async function apiPost(action, payload = {}) {
  const body = JSON.stringify({ action, ...payload });

  const res = await fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body,
    redirect: 'follow'
  });

  if (!res.ok) {
    throw new Error(`API POST error: ${res.status}`);
  }

  const data = await res.json();
  if (data && data.error) {
    throw new Error(data.error);
  }
  return data;
}

/* ---------- Helpers de dominio ---------- */

export async function getAll() {
  return apiGet('getAll');
}

export async function getTarifas() {
  try {
    const data = await apiGet('getTarifas');
    return data.tarifas || CONFIG.FALLBACK_TARIFAS;
  } catch {
    return CONFIG.FALLBACK_TARIFAS;
  }
}

export async function getConductor(driverId) {
  return apiGet('getConductor', { driverId });
}

export async function loginUsuario(correo, password) {
  return apiPost('login', { correo, password, rol: 'usuario' });
}

export async function loginConductor(correo, password) {
  return apiPost('login', { correo, password, rol: 'conductor' });
}

export async function crearUsuario(payload) {
  return apiPost('crearUsuario', payload);
}

export async function registrarConductor(payload) {
  return apiPost('registrarConductor', payload);
}

export async function actualizarConductor(payload) {
  return apiPost('actualizarConductor', payload);
}

export async function setOnline(driverId, online) {
  return apiPost('actualizarConductor', { driverId, online: !!online });
}

export async function crearReserva(payload) {
  return apiPost('crearReserva', payload);
}

export async function actualizarReserva(payload) {
  return apiPost('actualizarReserva', payload);
}

export async function eliminarReserva(id) {
  return apiPost('eliminarReserva', { id });
}

export async function getReservasConductor(driverId) {
  return apiGet('getReservasConductor', { driverId });
}

export async function getReservasUsuario(telefono) {
  return apiGet('getReservasUsuario', { telefono });
}

export async function getPool() {
  return apiGet('getPool');
}

export async function getPromos() {
  return apiGet('getPromos');
}

export async function getServicios() {
  return apiGet('getServicios');
}

export async function getMusica() {
  return apiGet('getMusica');
}

export async function actualizarValidacion(driverId, status_validacion) {
  return apiPost('actualizarConductor', { driverId, status_validacion });
}
