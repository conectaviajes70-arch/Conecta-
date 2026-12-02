/* ============================================================
   CONECTA — Configuración global
   ============================================================ */

export const CONFIG = {
  // ⚠️ Reemplaza con la URL de tu Google Apps Script desplegado como Web App
  // Ejemplo: 'https://script.google.com/macros/s/AKfycb.../exec'
  API_URL: 'https://script.google.com/macros/s/AKfycby4CvQYwBFTFfITK5eKoYSVWze9szehTCZ9CMQuSVoA3t-H4oFuV39GH2E20uk7FeDX/exec',

  // Token público de Mapbox (reemplaza con el tuyo)
  // Obtén uno gratuito en https://account.mapbox.com/
  MAPBOX_TOKEN: 'pk.eyJ1IjoiMzkxODM2IiwiYSI6ImNtbXl4dWZoNzAyamwycm9pZHBoYjNpNzEifQ.ryQd-8yPv1gX6BkNsToW_A',

  // Bounding Box CDMX + Estado de México
  // [minLon, minLat, maxLon, maxLat]
  BBOX: [-99.45, 19.10, -98.80, 19.75],

  // Proximidad (Centro de CDMX)
  PROXIMITY: [-99.1332, 19.4326],

  // Tarifas de respaldo (si falla la lectura de Sheet)
  FALLBACK_TARIFAS: {
    tarifa_base: 30,
    precio_km: 8.00,
    precio_min: 1.80,
    cargo_parada: 15
  },

  // PIN de administrador del kiosco (menú oculto)
  KIOSK_PIN: '2468',

  // Intervalos de polling (ms)
  POLL_TABLET_MS: 5000,
  POLL_CONDUCTOR_MS: 4000,
  POLL_USUARIO_MS: 5000,

  // Temporizador de aceptación de reserva (segundos)
  RESERVA_TIMEOUT_S: 15,

  // Roles válidos
  ROLES: ['usuario', 'conductor', 'tablet', 'validacion']
};

export default CONFIG;
