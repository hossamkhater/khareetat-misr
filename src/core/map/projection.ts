import {
  geoMercator,
  geoNaturalEarth1,
  geoPath,
  type GeoPermissibleObjects,
  type GeoProjection,
} from 'd3-geo';
import { merge } from 'topojson-client';
import { topology } from 'topojson-server';
import type { LoadedPack, MapFeature } from '../content/packLoader';
import type { RegionId } from '../../types/schema';

export const MAP_VIEWBOX = {
  width: 900,
  height: 760,
  padding: 28,
} as const;

export const TRAY_ICON_SIZE = 60;

export interface MapTransform {
  tx: number;
  ty: number;
  scale: number;
}

export type Ring2D = [number, number][];

export interface ProjectedGovernorate {
  id: string;
  pathD: string;
  trayPathD: string;
  bounds: [[number, number], [number, number]];
  centroid: [number, number];
  anchor: [number, number];
  /** MultiPolygon projected rings [polygonIndex][ringIndex][pointIndex] for fast hit-testing */
  projectedRings: Ring2D[][];
}

export interface ProjectedMap {
  projection: GeoProjection;
  dissolvedOuterPathD: string;
  byId: Map<string, ProjectedGovernorate>;
  ordered: ProjectedGovernorate[];
}

export interface LabelCandidate {
  id: string;
  text: string;
  anchor: [number, number];
  isPrimary: boolean;
}

export interface PlacedLabel extends LabelCandidate {
  x: number;
  y: number;
  needsLeader: boolean;
}

function projectRing(ring: number[][], projection: GeoProjection): Ring2D {
  const pts: Ring2D = [];
  for (const coord of ring) {
    const p = projection([coord[0], coord[1]]);
    if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
      pts.push([p[0], p[1]]);
    }
  }
  return pts;
}

function ringAreaAbs(ring: Ring2D): number {
  let area = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) * 0.5;
}

function pointInRing(x: number, y: number, ring: Ring2D): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInProjectedPolygons(x: number, y: number, polys: Ring2D[][]): boolean {
  for (const rings of polys) {
    if (rings.length === 0) continue;
    if (!pointInRing(x, y, rings[0])) continue;
    let inHole = false;
    for (let r = 1; r < rings.length; r++) {
      if (pointInRing(x, y, rings[r])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

function distToSegmentSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

function pointToPolygonEdgeDist(px: number, py: number, rings: Ring2D[]): number {
  const outer = rings[0];
  if (!pointInRing(px, py, outer)) return -1;
  for (let r = 1; r < rings.length; r++) {
    if (pointInRing(px, py, rings[r])) return -1;
  }

  let minSq = Infinity;
  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[i + 1];
      const dSq = distToSegmentSq(px, py, ax, ay, bx, by);
      if (dSq < minSq) minSq = dSq;
    }
  }
  return Math.sqrt(minSq);
}

/**
 * Finds a guaranteed interior label anchor (pole-of-inaccessibility approximation)
 * inside the largest polygon part so crescent/L-shaped governorates never place labels outside.
 */
function findInteriorAnchor(
  projectedPolys: Ring2D[][],
  fallbackCentroid: [number, number],
): [number, number] {
  let bestRings: Ring2D[] | null = null;
  let bestArea = -1;

  for (const rings of projectedPolys) {
    if (rings.length === 0 || rings[0].length < 3) continue;
    const area = ringAreaAbs(rings[0]);
    if (area > bestArea) {
      bestArea = area;
      bestRings = rings;
    }
  }

  if (!bestRings) return fallbackCentroid;
  const outer = bestRings[0];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of outer) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 1e-4 || height <= 1e-4) return fallbackCentroid;

  let bestPoint: [number, number] = fallbackCentroid;
  let bestDist = pointToPolygonEdgeDist(fallbackCentroid[0], fallbackCentroid[1], bestRings);

  const steps = 10;
  for (let gx = 1; gx < steps; gx++) {
    for (let gy = 1; gy < steps; gy++) {
      const x = minX + (width * gx) / steps;
      const y = minY + (height * gy) / steps;
      const d = pointToPolygonEdgeDist(x, y, bestRings);
      if (d > bestDist) {
        bestDist = d;
        bestPoint = [x, y];
      }
    }
  }

  let stepX = width / steps;
  let stepY = height / steps;
  for (let iter = 0; iter < 3; iter++) {
    stepX *= 0.5;
    stepY *= 0.5;
    const [bx, by] = bestPoint;
    for (const dx of [-stepX, 0, stepX]) {
      for (const dy of [-stepY, 0, stepY]) {
        const cx = bx + dx;
        const cy = by + dy;
        const d = pointToPolygonEdgeDist(cx, cy, bestRings);
        if (d > bestDist) {
          bestDist = d;
          bestPoint = [cx, cy];
        }
      }
    }
  }

  return bestDist > 0 ? bestPoint : fallbackCentroid;
}

function buildTrayPathD(feature: MapFeature, type: 'mercator' | 'naturalEarth1'): string {
  const proj = type === 'naturalEarth1' ? geoNaturalEarth1() : geoMercator();
  const pad = 4;
  proj.fitExtent(
    [
      [pad, pad],
      [TRAY_ICON_SIZE - pad, TRAY_ICON_SIZE - pad],
    ],
    feature as unknown as GeoPermissibleObjects,
  );
  return geoPath(proj)(feature as unknown as GeoPermissibleObjects) ?? '';
}

function buildDissolvedOuterPath(pack: LoadedPack, pathGen: ReturnType<typeof geoPath>): string {
  const topo = topology({ governorates: pack.geoJson }, 1e5);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const merged = merge(topo as any, topo.objects.governorates.geometries as any);
  return pathGen(merged as unknown as GeoPermissibleObjects) ?? '';
}

export function buildProjectedMap(pack: LoadedPack): ProjectedMap {
  const { width, height, padding } = MAP_VIEWBOX;
  const projType = pack.manifest.projection.type;
  const projection = projType === 'naturalEarth1' ? geoNaturalEarth1() : geoMercator();

  projection.fitExtent(
    [
      [padding, padding],
      [width - padding, height - padding],
    ],
    pack.geoJson as unknown as GeoPermissibleObjects,
  );

  const pathGen = geoPath(projection);
  const dissolvedOuterPathD = buildDissolvedOuterPath(pack, pathGen);
  const byId = new Map<string, ProjectedGovernorate>();
  const ordered: ProjectedGovernorate[] = [];

  for (const feat of pack.geoJson.features) {
    const id = feat.properties.id;
    const pathD = pathGen(feat as unknown as GeoPermissibleObjects) ?? '';
    const trayPathD = buildTrayPathD(feat, projType);
    const rawBounds = pathGen.bounds(feat as unknown as GeoPermissibleObjects);
    const rawCentroid = pathGen.centroid(feat as unknown as GeoPermissibleObjects);
    const fallback: [number, number] = [
      Number.isFinite(rawCentroid[0]) ? rawCentroid[0] : (rawBounds[0][0] + rawBounds[1][0]) * 0.5,
      Number.isFinite(rawCentroid[1]) ? rawCentroid[1] : (rawBounds[0][1] + rawBounds[1][1]) * 0.5,
    ];

    const rawPolys =
      feat.geometry.type === 'Polygon'
        ? [feat.geometry.coordinates]
        : feat.geometry.coordinates;
    const projectedRings: Ring2D[][] = rawPolys
      .map((poly) => poly.map((r) => projectRing(r, projection)).filter((r) => r.length >= 3))
      .filter((rings) => rings.length > 0);

    const anchor = findInteriorAnchor(projectedRings, fallback);

    const projected: ProjectedGovernorate = {
      id,
      pathD,
      trayPathD,
      bounds: rawBounds,
      centroid: fallback,
      anchor,
      projectedRings,
    };
    byId.set(id, projected);
    ordered.push(projected);
  }

  return { projection, dissolvedOuterPathD, byId, ordered };
}

export function computePresetTransform(
  boundsLonLat: [[number, number], [number, number]] | undefined,
  projection: GeoProjection,
  maxScale = 10,
): MapTransform {
  if (!boundsLonLat) {
    return { tx: 0, ty: 0, scale: 1 };
  }
  const { width, height, padding } = MAP_VIEWBOX;
  const [[minLon, minLat], [maxLon, maxLat]] = boundsLonLat;
  const pTL = projection([minLon, maxLat]);
  const pBR = projection([maxLon, minLat]);
  if (!pTL || !pBR) return { tx: 0, ty: 0, scale: 1 };

  const dx = Math.max(10, Math.abs(pBR[0] - pTL[0]));
  const dy = Math.max(10, Math.abs(pBR[1] - pTL[1]));
  const rawScale = Math.min((width - padding * 2) / dx, (height - padding * 2) / dy);
  const scale = Math.max(1, Math.min(maxScale, rawScale));

  const cx = (pTL[0] + pBR[0]) * 0.5;
  const cy = (pTL[1] + pBR[1]) * 0.5;
  const tx = width * 0.5 - scale * cx;
  const ty = height * 0.5 - scale * cy;
  return { tx, ty, scale };
}

/**
 * Computes a padded MapTransform framing all governorates of a region cleanly away from
 * the mobile bottom-start zoom stack.
 */
export function computeRegionFitTransform(
  regionId: RegionId,
  pack: LoadedPack,
  projectedMap: ProjectedMap,
  options?: { maxScale?: number; paddingPx?: number },
): MapTransform {
  const maxScale = options?.maxScale ?? 3.3;
  const paddingPx = options?.paddingPx ?? 115;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const gov of pack.dataset.governorates) {
    if (gov.region !== regionId) continue;
    const proj = projectedMap.byId.get(gov.id);
    if (!proj) continue;
    const [[x0, y0], [x1, y1]] = proj.bounds;
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    return { tx: 0, ty: 0, scale: 1 };
  }

  const { width, height } = MAP_VIEWBOX;
  const dx = Math.max(12, maxX - minX);
  const dy = Math.max(12, maxY - minY);
  const rawScale = Math.min((width - paddingPx * 2) / dx, (height - paddingPx * 2) / dy);
  const scale = Math.max(1, Math.min(maxScale, rawScale));

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const targetCenterY = scale > 1.25 ? height * 0.40 : height * 0.5;
  const tx = width * 0.5 - scale * cx;
  const ty = targetCenterY - scale * cy;
  return { tx, ty, scale };
}

/**
 * Lightweight screen-space label de-overlapping so zoomed or dense clusters
 * (e.g. Nile Delta / Greater Cairo) stay readable at `1 / scale` inverse scale.
 */
export function resolveLabelCollisions(
  candidates: LabelCandidate[],
  scale: number,
): PlacedLabel[] {
  const placed = candidates.map((c) => ({
    ...c,
    x: c.anchor[0],
    y: c.anchor[1],
    halfW: (Math.max(54, c.text.length * 7.8 + 22)) / (2 * scale),
    halfH: (c.isPrimary ? 28 : 24) / (2 * scale),
  }));

  const gap = 6 / scale;
  for (let iter = 0; iter < 22; iter++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = a.halfW + b.halfW + gap - Math.abs(dx);
        const overlapY = a.halfH + b.halfH + gap - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          if (overlapX < overlapY * 1.35) {
            const sign = dx >= 0 ? 1 : -1;
            const shift = overlapX * 0.52;
            if (!a.isPrimary && !b.isPrimary) {
              a.x -= sign * shift * 0.5;
              b.x += sign * shift * 0.5;
            } else if (a.isPrimary) {
              b.x += sign * shift;
            } else {
              a.x -= sign * shift;
            }
          } else {
            const sign = dy >= 0 ? 1 : -1;
            const shift = overlapY * 0.52;
            if (!a.isPrimary && !b.isPrimary) {
              a.y -= sign * shift * 0.5;
              b.y += sign * shift * 0.5;
            } else if (a.isPrimary) {
              b.y += sign * shift;
            } else {
              a.y -= sign * shift;
            }
          }
        }
      }
    }
  }

  const leaderThreshold = 14 / scale;
  return placed.map((p) => {
    const dist = Math.hypot(p.x - p.anchor[0], p.y - p.anchor[1]);
    return {
      id: p.id,
      text: p.text,
      anchor: p.anchor,
      isPrimary: p.isPrimary,
      x: p.x,
      y: p.y,
      needsLeader: dist > leaderThreshold,
    };
  });
}
