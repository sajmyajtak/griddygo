import { useMemo } from 'react';
import {
  cellCenter,
  cellRing,
  cellXY,
  circleRing,
  xToLng,
  yToLat,
  type CellBox,
  type CellState,
  type Crate,
} from '@/core';
import { shade } from '@/ui/theme';
import { SRC } from './layers';

type FC = GeoJSON.FeatureCollection;
const fc = (features: GeoJSON.Feature[]): FC => ({ type: 'FeatureCollection', features });
const EMPTY: FC = fc([]);

export function cellsFC(cells: CellState[], myId: string | null, nowMs: number): FC {
  return fc(
    cells.map((c) => ({
      type: 'Feature',
      id: c.id,
      properties: {
        id: c.id,
        color: c.ownerColor,
        mine: c.ownerId === myId ? 1 : 0,
        level: c.level,
        garrison: c.garrison,
        shielded: c.shieldUntil && Date.parse(c.shieldUntil) > nowMs ? 1 : 0,
      },
      geometry: { type: 'Polygon', coordinates: [cellRing(c.x, c.y)] },
    })),
  );
}

export function cellPointsFC(cells: CellState[]): FC {
  return fc(
    cells
      .filter((c) => c.level > 1 || c.garrison > 0)
      .map((c) => ({
        type: 'Feature',
        properties: {
          label: c.garrison > 0 ? `L${c.level} · ${c.garrison}` : `L${c.level}`,
          labelColor: shade(c.ownerColor, 0.45),
        },
        geometry: { type: 'Point', coordinates: cellCenter(c.x, c.y) },
      })),
  );
}

export function gridFC(box: CellBox | null): FC {
  if (!box) return EMPTY;
  const west = xToLng(box.minX);
  const east = xToLng(box.maxX + 1);
  const north = yToLat(box.minY);
  const south = yToLat(box.maxY + 1);
  const lines: GeoJSON.Position[][] = [];
  for (let x = box.minX; x <= box.maxX + 1; x++) {
    const lng = xToLng(x);
    lines.push([
      [lng, north],
      [lng, south],
    ]);
  }
  for (let y = box.minY; y <= box.maxY + 1; y++) {
    const lat = yToLat(y);
    lines.push([
      [west, lat],
      [east, lat],
    ]);
  }
  return fc([{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } }]);
}

export function focusFC(currentId: number | null, selectedId: number | null, color: string): FC {
  const out: GeoJSON.Feature[] = [];
  if (selectedId !== null && selectedId !== currentId) {
    const { x, y } = cellXY(selectedId);
    out.push({
      type: 'Feature',
      properties: { kind: 'selected', color },
      geometry: { type: 'LineString', coordinates: cellRing(x, y) },
    });
  }
  if (currentId !== null) {
    const { x, y } = cellXY(currentId);
    out.push({
      type: 'Feature',
      properties: { kind: 'current', color },
      geometry: { type: 'LineString', coordinates: cellRing(x, y) },
    });
  }
  return fc(out);
}

export function rangeFC(pos: [number, number] | null, radiusM: number): FC {
  if (!pos) return EMPTY;
  return fc([
    {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [circleRing(pos[0], pos[1], radiusM)] },
    },
  ]);
}

export function cratesFC(crates: Crate[]): FC {
  return fc(
    crates.map((k) => ({
      type: 'Feature',
      properties: { key: k.key, tier: k.tier },
      geometry: { type: 'Point', coordinates: [k.lng, k.lat] },
    })),
  );
}

export interface MapDataInput {
  cells: Record<number, CellState>;
  cellsVersion: number;
  crates: Crate[];
  box: CellBox | null;
  myId: string | null;
  myColor: string;
  currentCellId: number | null;
  selectedCellId: number | null;
  /** Poloha hráče zaokrouhlená – kvůli dosahu beden */
  rangeCenter: [number, number] | null;
  crateRadiusM: number;
  /** Mění se jednou za čas, aby se přepočítaly štíty. */
  clock: number;
}

/** Připraví GeoJSON data pro všechny herní zdroje (memoizované). */
export function useMapData(i: MapDataInput): Record<(typeof SRC)[keyof typeof SRC], FC> {
  const cellList = useMemo(() => Object.values(i.cells), [i.cellsVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const cells = useMemo(() => cellsFC(cellList, i.myId, i.clock), [cellList, i.myId, i.clock]);
  const points = useMemo(() => cellPointsFC(cellList), [cellList]);
  const grid = useMemo(() => gridFC(i.box), [i.box]);
  const focus = useMemo(
    () => focusFC(i.currentCellId, i.selectedCellId, i.myColor),
    [i.currentCellId, i.selectedCellId, i.myColor],
  );
  const rLng = i.rangeCenter?.[0];
  const rLat = i.rangeCenter?.[1];
  const range = useMemo(
    () => rangeFC(rLng !== undefined && rLat !== undefined ? [rLng, rLat] : null, i.crateRadiusM),
    [rLng, rLat, i.crateRadiusM],
  );
  const crates = useMemo(() => cratesFC(i.crates), [i.crates]);
  return {
    [SRC.grid]: grid,
    [SRC.cells]: cells,
    [SRC.cellPoints]: points,
    [SRC.focus]: focus,
    [SRC.range]: range,
    [SRC.crates]: crates,
  } as Record<(typeof SRC)[keyof typeof SRC], FC>;
}
