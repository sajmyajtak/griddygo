import {
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type LayerProps,
} from '@maplibre/maplibre-react-native';
import { memo, useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerAvatar } from '@/ui/PlayerAvatar';
import { useMapData } from './features';
import {
  DEFAULT_PITCH,
  DEFAULT_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
  lngLatBoundsToBounds,
  type GameMapProps,
} from './GameMap.types';
import { BUILDING_LAYER_ID, GAME_LAYERS, SRC } from './layers';
import { buildBaseStyle } from './style';

const CRATE_IMAGES = {
  'crate-common': require('../../assets/map/crate-common.png'),
  'crate-rare': require('../../assets/map/crate-rare.png'),
  'crate-epic': require('../../assets/map/crate-epic.png'),
};

/** Pořadí zdrojů určuje pořadí vrstev na mapě (viz layers.ts). */
const SOURCE_ORDER = [SRC.cells, SRC.grid, SRC.range, SRC.focus, SRC.cellPoints, SRC.crates] as const;

function layerPropsFor(source: string): LayerProps[] {
  return GAME_LAYERS.filter((l) => l.source === source).map(({ source: _s, below, ...spec }) => ({
    ...(spec as object),
    ...(below ? { beforeId: BUILDING_LAYER_ID } : null),
  })) as LayerProps[];
}

const LAYERS_BY_SOURCE = Object.fromEntries(SOURCE_ORDER.map((s) => [s, layerPropsFor(s)]));

/** Nativní mapa (iOS / Android) – MapLibre Native, vykreslování na GPU. */
function GameMapNative(props: GameMapProps) {
  const camera = useRef<CameraRef>(null);
  const mapStyle = useMemo(() => buildBaseStyle(props.lowPower), [props.lowPower]);
  const data = useMapData(props.data);
  const { player, follow } = props;
  const lastCenter = useRef<[number, number] | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!follow || !player) return;
    const prev = lastCenter.current;
    const far = !prev || Math.abs(prev[0] - player.lng) + Math.abs(prev[1] - player.lat) > 0.02;
    lastCenter.current = [player.lng, player.lat];
    try {
      camera.current?.easeTo({ center: [player.lng, player.lat], duration: far ? 0 : 600 });
    } catch {
      /* mapa ještě není připravená */
    }
  }, [follow, player?.lng, player?.lat]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyle}
      logo={false}
      compass={false}
      scaleBar={false}
      attribution
      attributionPosition={{ top: insets.top + 96, right: 10 }}
      touchPitch={!props.lowPower}
      tintColor="#9aa6cf"
      onPress={(e) => props.onPress(e.nativeEvent.lngLat as [number, number])}
      onRegionWillChange={(e) => {
        if (e.nativeEvent.userInteraction) props.onUserPan();
      }}
      onRegionDidChange={(e) => props.onViewChange(lngLatBoundsToBounds(e.nativeEvent.bounds), e.nativeEvent.zoom)}
    >
      <Camera
        ref={camera}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        initialViewState={{
          center: props.initialCenter,
          zoom: DEFAULT_ZOOM,
          pitch: props.lowPower ? 0 : DEFAULT_PITCH,
        }}
      />
      <Images images={CRATE_IMAGES} />
      {SOURCE_ORDER.map((id) => (
        <GeoJSONSource
          key={id}
          id={id}
          data={data[id]}
          onPress={
            id === SRC.crates
              ? (e) => {
                  const key = e.nativeEvent.features?.[0]?.properties?.key;
                  if (typeof key === 'string') {
                    e.stopPropagation();
                    props.onCratePress(key);
                  }
                }
              : undefined
          }
          hitbox={id === SRC.crates ? { top: 30, bottom: 30, left: 30, right: 30 } : undefined}
        >
          {LAYERS_BY_SOURCE[id].map((l) => (
            <Layer key={(l as { id: string }).id} {...l} />
          ))}
        </GeoJSONSource>
      ))}
      {player ? (
        <Marker id="player" lngLat={[player.lng, player.lat]} anchor="center">
          <PlayerAvatar color={props.myColor} heading={player.heading} />
        </Marker>
      ) : null}
    </Map>
  );
}

export const GameMap = memo(GameMapNative);
