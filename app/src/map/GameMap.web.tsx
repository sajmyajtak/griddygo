import { Asset } from 'expo-asset';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, LayerSpecification, MapMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PlayerAvatar } from '@/ui/PlayerAvatar';
import { useMapData } from './features';
import { DEFAULT_PITCH, DEFAULT_ZOOM, MAX_ZOOM, MIN_ZOOM, type GameMapProps } from './GameMap.types';
import { BUILDING_LAYER_ID, CRATE_LAYER_ID, GAME_LAYERS, SRC } from './layers';
import { buildBaseStyle } from './style';

// atribuce mapy (OSM / OpenMapTiles) jako malé „i“ vpravo nahoře pod profilem – nepřekrývá ovládání
const MAP_CSS = `
.gg-map .maplibregl-ctrl-top-right { top: calc(env(safe-area-inset-top, 0px) + 96px); right: 4px; }
.gg-map .maplibregl-ctrl-attrib.maplibregl-compact { background: rgba(12, 18, 38, 0.88); color: #8c97c4; }
.gg-map .maplibregl-ctrl-attrib a { color: #a5b4fc; }
.gg-map .maplibregl-ctrl-attrib-button { filter: invert(0.8); background-color: transparent; }
`;

const CRATE_IMAGES: Record<string, number> = {
  'crate-common': require('../../assets/map/crate-common.png'),
  'crate-rare': require('../../assets/map/crate-rare.png'),
  'crate-epic': require('../../assets/map/crate-epic.png'),
};

/** Webová mapa (prohlížeč) – maplibre-gl se stejným stylem a vrstvami jako mobil. */
function GameMapWeb(props: GameMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const [markerEl] = useState(() => (typeof document !== 'undefined' ? document.createElement('div') : null));
  const [loaded, setLoaded] = useState(false);
  const data = useMapData(props.data);
  const cb = useRef(props);
  useLayoutEffect(() => {
    cb.current = props;
  });

  // vytvoření mapy
  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: buildBaseStyle(props.lowPower) as maplibregl.StyleSpecification,
      center: props.initialCenter,
      zoom: DEFAULT_ZOOM,
      pitch: props.lowPower ? 0 : DEFAULT_PITCH,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      attributionControl: false,
      pitchWithRotate: !props.lowPower,
      fadeDuration: 0,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    const collapseAttribution = () => {
      const el = container.current?.querySelector('.maplibregl-ctrl-attrib');
      el?.classList.remove('maplibregl-compact-show');
      el?.removeAttribute('open');
    };
    map.once('idle', collapseAttribution);

    map.on('load', async () => {
      await Promise.all(
        Object.entries(CRATE_IMAGES).map(async ([name, mod]) => {
          try {
            const img = await map.loadImage(Asset.fromModule(mod).uri);
            if (!map.hasImage(name)) map.addImage(name, img.data, { pixelRatio: 2 });
          } catch (e) {
            console.warn('[gg] image', name, e);
          }
        }),
      );
      for (const id of Object.values(SRC)) {
        map.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      }
      // pořadí stejné jako na mobilu: zdroje v pořadí cells, grid, range, focus, cellPoints, crates
      const order = [SRC.cells, SRC.grid, SRC.range, SRC.focus, SRC.cellPoints, SRC.crates];
      for (const src of order) {
        for (const l of GAME_LAYERS.filter((x) => x.source === src)) {
          const { below, ...spec } = l;
          map.addLayer(spec as LayerSpecification, below && map.getLayer(BUILDING_LAYER_ID) ? BUILDING_LAYER_ID : undefined);
        }
      }
      setLoaded(true);
    });

    map.on('click', (e: MapMouseEvent) => {
      const hits = map.getLayer(CRATE_LAYER_ID)
        ? map.queryRenderedFeatures(
            [
              [e.point.x - 22, e.point.y - 22],
              [e.point.x + 22, e.point.y + 22],
            ],
            { layers: [CRATE_LAYER_ID] },
          )
        : [];
      const key = hits[0]?.properties?.key;
      if (typeof key === 'string') cb.current.onCratePress(key);
      else cb.current.onPress([e.lngLat.lng, e.lngLat.lat]);
    });
    map.on('mouseenter', CRATE_LAYER_ID, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', CRATE_LAYER_ID, () => (map.getCanvas().style.cursor = ''));
    map.on('dragstart', () => cb.current.onUserPan());
    const report = () => {
      const b = map.getBounds();
      cb.current.onViewChange(
        { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() },
        map.getZoom(),
      );
    };
    map.on('moveend', report);
    map.once('idle', report);

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // data herních vrstev
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const [id, fc] of Object.entries(data)) {
      (map.getSource(id) as GeoJSONSource | undefined)?.setData(fc);
    }
  }, [loaded, data]);

  // hráč + sledování kamerou
  const { player, follow } = props;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markerEl || !player) return;
    if (!markerRef.current) {
      markerRef.current = new maplibregl.Marker({ element: markerEl, anchor: 'center', pitchAlignment: 'viewport' })
        .setLngLat([player.lng, player.lat])
        .addTo(map);
    } else {
      markerRef.current.setLngLat([player.lng, player.lat]);
    }
    if (follow) {
      const c = map.getCenter();
      const far = Math.abs(c.lng - player.lng) + Math.abs(c.lat - player.lat) > 0.02;
      if (far) map.jumpTo({ center: [player.lng, player.lat] });
      else map.easeTo({ center: [player.lng, player.lat], duration: 600 });
    }
  }, [player?.lng, player?.lat, follow, markerEl]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <style>{MAP_CSS}</style>
      <div ref={container} className="gg-map" style={{ position: 'absolute', inset: 0, background: '#0a1022' }} />
      {markerEl && player ? createPortal(<PlayerAvatar color={props.myColor} heading={player.heading} />, markerEl) : null}
    </>
  );
}

export const GameMap = memo(GameMapWeb);
