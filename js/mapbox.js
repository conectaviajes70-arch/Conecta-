/* ============================================================
   CONECTA — Mapbox Search Box + Directions Traffic + Mini-mapa
   ============================================================ */

import { CONFIG } from './config.js';

mapboxgl.accessToken = CONFIG.MAPBOX_TOKEN;

const BBOX_STR = CONFIG.BBOX.join(',');
const PROXIMITY_STR = CONFIG.PROXIMITY.join(',');

/**
 * Autocompletado de direcciones, plazas y puntos de interés en CDMX + Edomex.
 * @param {string} query
 * @returns {Promise<Array<{place_name: string, center: [number, number]}>>}
 */
export async function geocode(query) {
  if (!query || query.trim().length < 3) return [];

  const url = new URL('https://mapbox.com');
  url.searchParams.set('q', query.trim());
  url.searchParams.set('access_token', CONFIG.MAPBOX_TOKEN);
  url.searchParams.set('country', 'mx');
  url.searchParams.set('bbox', BBOX_STR);
  url.searchParams.set('proximity', PROXIMITY_STR);
  url.searchParams.set('language', 'es');
  url.searchParams.set('limit', '8');
  url.searchParams.set('types', 'poi,address,street,place,locality,neighborhood');

  try {
    const res = await fetch(url.toString());
    if (!res.ok) return [];
    const data = await res.json();
    return (data.features || [])
      .map((f) => {
        const p = f.properties || {};
        const title = p.name || '';
        const addr = p.full_address || p.place_formatted || '';
        const label =
          title && addr && !addr.startsWith(title)
            ? `${title} — ${addr}`
            : addr || title;
        return {
          place_name: label,
          center: f.geometry?.coordinates
        };
      })
      .filter((item) => Array.isArray(item.center));
  } catch {
    return [];
  }
}

/**
 * Reverse geocoding a partir de coordenadas GPS.
 * @param {number} lon
 * @param {number} lat
 * @returns {Promise<string>}
 */
export async function reverseGeocode(lon, lat) {
  const url = new URL('https://mapbox.com');
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('access_token', CONFIG.MAPBOX_TOKEN);
  url.searchParams.set('language', 'es');
  url.searchParams.set('limit', '1');

  try {
    const res = await fetch(url.toString());
    if (!res.ok) return '';
    const data = await res.json();
    const p = data.features?.[0]?.properties || {};
    return p.full_address || p.name || '';
  } catch {
    return '';
  }
}

/**
 * Calcula ruta con Directions API usando tráfico en vivo (driving-traffic).
 * Soporta parada intermedia.
 * @param {[number,number]} origin - [lon, lat]
 * @param {[number,number]} destination
 * @param {[number,number]|null} waypoint
 * @returns {Promise<{distanceKm: number, durationMin: number, geometry: object, coordinates: number[][]}>}
 */
export async function getRoute(origin, destination, waypoint = null) {
  const coords = [origin];
  if (waypoint) coords.push(waypoint);
  coords.push(destination);

  const coordStr = coords.map((c) => c.join(',')).join(';');
  const url = new URL(
    `https://mapbox.com{coordStr}`
  );
  url.searchParams.set('access_token', CONFIG.MAPBOX_TOKEN);
  url.searchParams.set('geometries', 'geojson');
  url.searchParams.set('overview', 'full');
  url.searchParams.set('depart_at', new Date().toISOString().slice(0, 16));
  url.searchParams.set('language', 'es');

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error('Error al calcular ruta');

  const data = await res.json();
  if (!data.routes || !data.routes.length) throw new Error('No se encontró ruta');

  const route = data.routes[0];
  return {
    distanceKm: Math.round((route.distance / 1000) * 10) / 10,
    durationMin: Math.round(route.duration / 60),
    geometry: route.geometry,
    coordinates: route.geometry.coordinates
  };
}

/**
 * Crea o actualiza un mini-mapa con ruta.
 * Adapta el estilo al tema activo (dark-v11 / streets-v12).
 * @param {string} containerId
 * @param {object} routeData
 * @param {object} markers
 * @returns {mapboxgl.Map}
 */
export function renderMiniMap(containerId, routeData, markers = {}) {
  const el = document.getElementById(containerId);
  if (!el) return null;

  if (el._mapInstance) {
    el._mapInstance.remove();
    el._mapInstance = null;
  }

  const theme = document.documentElement.dataset.theme || 'dark';
  const style =
    theme === 'light'
      ? 'mapbox://styles/mapbox/streets-v12'
      : 'mapbox://styles/mapbox/dark-v11';

  const map = new mapboxgl.Map({
    container: containerId,
    style,
    center: markers.origin || CONFIG.PROXIMITY,
    zoom: 11,
    interactive: true,
    attributionControl: false
  });

  el._mapInstance = map;

  map.on('load', () => {
    if (routeData?.geometry) {
      map.addSource('route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: routeData.geometry
        }
      });

      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#00d4ff',
          'line-width': 4,
          'line-opacity': 0.9
        }
      });

      const bounds = new mapboxgl.LngLatBounds();
      routeData.coordinates.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: 40, maxZoom: 14 });
    }

    const addMarker = (coords, color, label) => {
      if (!coords) return;
      const markerEl = document.createElement('div');
      markerEl.style.cssText = `
        width: 28px; height: 28px; border-radius: 50%;
        background: ${color}; border: 3px solid #fff;
        box-shadow: 0 2px 8px rgba(0,0,0,0.35);
        display: flex; align-items: center; justify-content: center;
        font-size: 11px; font-weight: 700; color: #fff;
      `;
      markerEl.textContent = label;
      new mapboxgl.Marker({ element: markerEl }).setLngLat(coords).addTo(map);
  document.addEventListener('click', (e) => {
    if (!input.contains(e.target) && !listEl.contains(e.target)) {
      listEl.classList.add('hidden');
    }
  });
}
