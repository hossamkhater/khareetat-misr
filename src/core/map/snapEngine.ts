import type { LevelId } from '../../types/schema';
import { isPointInProjectedPolygons, type ProjectedGovernorate } from './projection';

export const TOUCH_DRAG_OFFSET_Y_PX = -45;
export const SNAP_RADIUS_SCREEN_PX = 42;
export const SMALL_BBOX_TRIGGER_PX = 48;

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface SnapEvaluation {
  snapped: boolean;
  distSvg: number;
  insidePolygon: boolean;
}

export function getVisualDragClientPoint(
  clientX: number,
  clientY: number,
  pointerType: string,
): ScreenPoint {
  return {
    x: clientX,
    y: pointerType === 'touch' ? clientY + TOUCH_DRAG_OFFSET_Y_PX : clientY,
  };
}

export function isClientPointInsideElement(
  clientX: number,
  clientY: number,
  el: Element | null,
): boolean {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

/**
 * Transforms screen client coordinates into the exact projected SVG map coordinate space
 * inside `<g ref={mapGroupRef}>` using `getScreenCTM().inverse()`.
 */
export function clientToMapSvgPoint(
  mapGroupEl: SVGGElement | null,
  clientX: number,
  clientY: number,
): [number, number] | null {
  if (!mapGroupEl) return null;
  const ctm = mapGroupEl.getScreenCTM();
  if (!ctm) return null;
  const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
  return [pt.x, pt.y];
}

export function getPxPerSvgUnit(
  mapGroupEl: SVGGElement | null,
  fallbackScale: number,
): number {
  if (!mapGroupEl) return fallbackScale;
  const ctm = mapGroupEl.getScreenCTM();
  if (!ctm) return fallbackScale;
  const pxPerUnit = Math.hypot(ctm.a, ctm.b);
  return pxPerUnit > 0.01 ? pxPerUnit : fallbackScale;
}

export function getRenderedScreenBBox(
  proj: ProjectedGovernorate,
  mapGroupEl: SVGGElement | null,
  fallbackScale: number,
): { widthPx: number; heightPx: number } {
  const pxPerUnit = getPxPerSvgUnit(mapGroupEl, fallbackScale);
  const [[minX, minY], [maxX, maxY]] = proj.bounds;
  return {
    widthPx: Math.abs(maxX - minX) * pxPerUnit,
    heightPx: Math.abs(maxY - minY) * pxPerUnit,
  };
}

export function shouldActivateMagnifier(
  levelId: LevelId,
  proj: ProjectedGovernorate,
  mapGroupEl: SVGGElement | null,
  fallbackScale: number,
): boolean {
  if (levelId !== 'adventurer' && levelId !== 'expert') return false;
  const { widthPx, heightPx } = getRenderedScreenBBox(proj, mapGroupEl, fallbackScale);
  return widthPx < SMALL_BBOX_TRIGGER_PX || heightPx < SMALL_BBOX_TRIGGER_PX;
}

/**
 * Evaluates a drop over the map board in projected SVG coordinates:
 * succeeds if within zoom-aware 42px screen radius of target anchor OR directly inside target polygon.
 */
export function evaluateSnapDrop(
  svgX: number,
  svgY: number,
  targetProj: ProjectedGovernorate,
  mapGroupEl: SVGGElement | null,
  fallbackScale: number,
): SnapEvaluation {
  const pxPerUnit = getPxPerSvgUnit(mapGroupEl, fallbackScale);
  const maxSvgRadius = SNAP_RADIUS_SCREEN_PX / pxPerUnit;
  const distSvg = Math.hypot(svgX - targetProj.anchor[0], svgY - targetProj.anchor[1]);
  const insidePolygon = isPointInProjectedPolygons(svgX, svgY, targetProj.projectedRings);
  return {
    snapped: distSvg <= maxSvgRadius || insidePolygon,
    distSvg,
    insidePolygon,
  };
}
