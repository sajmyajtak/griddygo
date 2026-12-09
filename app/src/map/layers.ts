import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec';

/**
 * Herní vrstvy nad mapou. Stejné definice používá nativní mapa (MapLibre Native)
 * i webová (maplibre-gl), takže hra vypadá všude stejně.
 */
export const SRC = {
  grid: 'gg-grid',
  cells: 'gg-cells',
  cellPoints: 'gg-cell-points',
  focus: 'gg-focus',
  range: 'gg-range',
  crates: 'gg-crates',
} as const;

export const CRATE_COLORS = { common: '#fbbf24', rare: '#38bdf8', epic: '#c084fc' };

type GameLayer = LayerSpecification & { source: string; below?: boolean };

/** Vrstvy v pořadí zdola nahoru. `below: true` = pod 3D budovami. */
export const GAME_LAYERS: GameLayer[] = [
  {
    id: 'gg-cells-fill',
    type: 'fill',
    source: SRC.cells,
    below: true,
    paint: {
      'fill-color': ['get', 'color'],
      'fill-opacity': ['case', ['==', ['get', 'mine'], 1], 0.42, 0.32],
    },
  },
  {
    id: 'gg-grid-lines',
    type: 'line',
    source: SRC.grid,
    below: true,
    paint: {
      'line-color': '#8394ff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.4, 18, 1],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0.07, 16, 0.14, 18, 0.22],
    },
  },
  {
    id: 'gg-range-fill',
    type: 'fill',
    source: SRC.range,
    below: true,
    paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.05 },
  },
  {
    id: 'gg-cells-glow',
    type: 'line',
    source: SRC.cells,
    filter: ['==', ['get', 'mine'], 1],
    paint: {
      'line-color': ['get', 'color'],
      'line-width': 7,
      'line-blur': 5,
      'line-opacity': 0.45,
    },
  },
  {
    id: 'gg-cells-line',
    type: 'line',
    source: SRC.cells,
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['case', ['==', ['get', 'mine'], 1], 2, 1.2],
      'line-opacity': ['case', ['==', ['get', 'mine'], 1], 0.95, 0.65],
    },
  },
  {
    id: 'gg-cells-shield',
    type: 'line',
    source: SRC.cells,
    filter: ['==', ['get', 'shielded'], 1],
    paint: {
      'line-color': '#e0e7ff',
      'line-width': 1.2,
      'line-opacity': 0.55,
      'line-dasharray': [1.5, 2],
      'line-offset': 3,
    },
  },
  {
    id: 'gg-range-line',
    type: 'line',
    source: SRC.range,
    paint: {
      'line-color': '#ffffff',
      'line-width': 1.2,
      'line-opacity': 0.35,
      'line-dasharray': [2, 2],
    },
  },
  {
    id: 'gg-focus-glow',
    type: 'line',
    source: SRC.focus,
    filter: ['==', ['get', 'kind'], 'current'],
    paint: {
      'line-color': ['get', 'color'],
      'line-width': 12,
      'line-blur': 8,
      'line-opacity': 0.6,
    },
  },
  {
    id: 'gg-focus-line',
    type: 'line',
    source: SRC.focus,
    paint: {
      'line-color': '#ffffff',
      'line-width': ['case', ['==', ['get', 'kind'], 'current'], 2.4, 2],
      'line-opacity': ['case', ['==', ['get', 'kind'], 'current'], 0.95, 0.8],
    },
  },
  {
    id: 'gg-cell-labels',
    type: 'symbol',
    source: SRC.cellPoints,
    minzoom: 16.2,
    layout: {
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 16.2, 10, 19, 15],
      'text-allow-overlap': false,
      'text-pitch-alignment': 'viewport',
    },
    paint: {
      'text-color': ['get', 'labelColor'],
      'text-halo-color': '#070b18',
      'text-halo-width': 1.6,
    },
  },
  {
    id: 'gg-crates-glow',
    type: 'circle',
    source: SRC.crates,
    paint: {
      'circle-color': ['match', ['get', 'tier'], 'rare', CRATE_COLORS.rare, 'epic', CRATE_COLORS.epic, CRATE_COLORS.common],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 5, 17, 14, 19, 26],
      'circle-blur': 0.9,
      'circle-opacity': 0.75,
      'circle-pitch-alignment': 'map',
    },
  },
  {
    id: 'gg-crates-icon',
    type: 'symbol',
    source: SRC.crates,
    layout: {
      'icon-image': ['concat', 'crate-', ['get', 'tier']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.18, 17, 0.38, 19, 0.6],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-anchor': 'bottom',
    },
  },
];

export const CRATE_LAYER_ID = 'gg-crates-icon';
export const BUILDING_LAYER_ID = 'building';
