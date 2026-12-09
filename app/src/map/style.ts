import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';

/**
 * Vlastní noční "neonový" styl podkladové mapy.
 * Vektorové dlaždice: OpenFreeMap (OpenStreetMap data, zdarma, bez API klíče).
 * Pro velký provoz je dobré mít vlastní hosting (viz docs/ROADMAP.md).
 */
export const TILE_SOURCE_URL = 'https://tiles.openfreemap.org/planet';

export const MAP_COLORS = {
  background: '#0a1022',
  residential: '#0c1328',
  park: '#0c2422',
  wood: '#0b231f',
  water: '#0a2347',
  waterway: '#0f3163',
  path: '#1f2a4d',
  minor: '#18223f',
  major: '#222e55',
  motorway: '#2c3a6c',
  rail: '#1a2340',
  building: '#162042',
  buildingTop: '#1c2850',
  label: '#6a77a3',
  labelHalo: '#0a1022',
  place: '#8c97c4',
};

const nameField = ['coalesce', ['get', 'name:cs'], ['get', 'name_int'], ['get', 'name']];

export function buildBaseStyle(lowPower: boolean): StyleSpecification {
  const c = MAP_COLORS;
  return {
    version: 8,
    name: 'GriddyGo Night',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: TILE_SOURCE_URL },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': c.background } },
      {
        id: 'landuse-residential',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landuse',
        filter: ['match', ['get', 'class'], ['residential', 'suburb', 'neighbourhood'], true, false],
        paint: { 'fill-color': c.residential },
      },
      {
        id: 'landcover-green',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        filter: ['match', ['get', 'class'], ['grass', 'wood', 'farmland', 'wetland'], true, false],
        paint: { 'fill-color': ['match', ['get', 'class'], 'wood', c.wood, c.park] },
      },
      {
        id: 'landuse-park',
        type: 'fill',
        source: 'omt',
        'source-layer': 'park',
        paint: { 'fill-color': c.park },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'omt',
        'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: { 'fill-color': c.water },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        paint: {
          'line-color': c.waterway,
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 12, 0.5, 18, 6],
        },
      },
      {
        id: 'road-path',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['path', 'track'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': c.path,
          'line-dasharray': [1.5, 1.5],
          'line-width': ['interpolate', ['exponential', 1.3], ['zoom'], 14, 0.8, 19, 4],
        },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['minor', 'service'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': c.minor,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 1.5, 19, 18],
        },
      },
      {
        id: 'road-major',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'trunk'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': c.major,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 11, 2, 19, 26],
        },
      },
      {
        id: 'road-motorway',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'motorway'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': c.motorway,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, 1, 19, 30],
        },
      },
      {
        id: 'rail',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['rail', 'transit'], true, false],
        paint: {
          'line-color': c.rail,
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 19, 4],
        },
      },
      lowPower
        ? {
            id: 'building',
            type: 'fill',
            source: 'omt',
            'source-layer': 'building',
            minzoom: 14,
            paint: { 'fill-color': c.building, 'fill-outline-color': c.buildingTop },
          }
        : {
            id: 'building',
            type: 'fill-extrusion',
            source: 'omt',
            'source-layer': 'building',
            minzoom: 14,
            paint: {
              'fill-extrusion-color': c.building,
              // nízké, poloprůhledné budovy – barvy území pod nimi zůstanou čitelné
              'fill-extrusion-height': [
                'interpolate', ['linear'], ['zoom'],
                14, 0,
                15.5, ['*', 0.5, ['min', ['coalesce', ['get', 'render_height'], 8], 40]],
              ],
              'fill-extrusion-base': ['*', 0.5, ['min', ['coalesce', ['get', 'render_min_height'], 0], 40]],
              'fill-extrusion-opacity': 0.6,
            },
          },
      {
        id: 'label-street',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'transportation_name',
        minzoom: 15.5,
        layout: {
          'symbol-placement': 'line',
          'text-field': nameField as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-max-angle': 30,
          'text-padding': 8,
        },
        paint: { 'text-color': c.label, 'text-halo-color': c.labelHalo, 'text-halo-width': 1.4 },
      },
      {
        id: 'label-place',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        filter: ['match', ['get', 'class'], ['suburb', 'quarter', 'neighbourhood', 'village', 'town', 'city'], true, false],
        layout: {
          'text-field': nameField as never,
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 16, 14],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.15,
        },
        paint: { 'text-color': c.place, 'text-halo-color': c.labelHalo, 'text-halo-width': 1.6, 'text-opacity': 0.8 },
      },
    ],
  } as StyleSpecification;
}
