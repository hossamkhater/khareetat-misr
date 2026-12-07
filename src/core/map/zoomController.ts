import { select } from 'd3-selection';
import { zoom as d3Zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { MAP_VIEWBOX, type MapTransform } from './projection';

export interface ZoomControllerOptions {
  minScale?: number;
  maxScale?: number;
  onTransformChange: (transform: MapTransform) => void;
  isDragLocked?: () => boolean;
}

export class ZoomController {
  private svgEl: SVGSVGElement | null = null;
  private behavior: ZoomBehavior<SVGSVGElement, unknown>;
  private current: MapTransform = { tx: 0, ty: 0, scale: 1 };
  private rafId: number | null = null;
  private readonly minScale: number;
  private readonly maxScale: number;
  private readonly onTransformChange: (transform: MapTransform) => void;
  private readonly isDragLocked?: () => boolean;

  constructor(options: ZoomControllerOptions) {
    this.minScale = options.minScale ?? 1;
    this.maxScale = options.maxScale ?? 10;
    this.onTransformChange = options.onTransformChange;
    this.isDragLocked = options.isDragLocked;

    this.behavior = d3Zoom<SVGSVGElement, unknown>()
      .scaleExtent([this.minScale, this.maxScale])
      .translateExtent([
        [-120, -120],
        [MAP_VIEWBOX.width + 120, MAP_VIEWBOX.height + 120],
      ])
      .filter((event) => {
        if (this.isDragLocked?.()) return false;
        // Ignore right-click context menu and reserve data-draggable-piece for drag
        if (event.button && event.button !== 0) return false;
        const target = event.target as Element | null;
        if (target?.closest('[data-draggable-piece="true"]')) return false;
        return true;
      })
      .on('zoom', (event) => {
        const { x, y, k } = event.transform;
        this.current = { tx: x, ty: y, scale: k };
        this.onTransformChange(this.current);
      });
  }

  attach(svgEl: SVGSVGElement): () => void {
    this.svgEl = svgEl;
    const sel = select(svgEl);
    sel.call(this.behavior);
    // Disable d3-zoom's default double-click zoom so rapid clicks on governorates stay responsive
    sel.on('dblclick.zoom', null);

    return () => {
      this.cancelAnimation();
      sel.on('.zoom', null);
      if (this.svgEl === svgEl) {
        this.svgEl = null;
      }
    };
  }

  getTransform(): MapTransform {
    return this.current;
  }

  private cancelAnimation(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private applyImmediate(t: MapTransform): void {
    if (!this.svgEl) return;
    const next = zoomIdentity.translate(t.tx, t.ty).scale(t.scale);
    this.behavior.transform(select(this.svgEl), next);
  }

  animateTo(target: MapTransform, durationMs = 300): void {
    if (!this.svgEl) return;
    this.cancelAnimation();

    const clampedScale = Math.max(this.minScale, Math.min(this.maxScale, target.scale));
    const start = { ...this.current };
    const end: MapTransform = { tx: target.tx, ty: target.ty, scale: clampedScale };

    if (
      durationMs <= 0 ||
      (Math.abs(start.tx - end.tx) < 0.5 &&
        Math.abs(start.ty - end.ty) < 0.5 &&
        Math.abs(start.scale - end.scale) < 0.005)
    ) {
      this.applyImmediate(end);
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      this.applyImmediate({
        tx: start.tx + (end.tx - start.tx) * ease,
        ty: start.ty + (end.ty - start.ty) * ease,
        scale: start.scale + (end.scale - start.scale) * ease,
      });
      if (t < 1) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  zoomBy(factor: number): void {
    const { width, height } = MAP_VIEWBOX;
    const nextScale = Math.max(this.minScale, Math.min(this.maxScale, this.current.scale * factor));
    const ratio = nextScale / this.current.scale;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const nextTx = cx - (cx - this.current.tx) * ratio;
    const nextTy = cy - (cy - this.current.ty) * ratio;
    this.animateTo({ tx: nextTx, ty: nextTy, scale: nextScale }, 220);
  }

  reset(): void {
    this.animateTo({ tx: 0, ty: 0, scale: 1 }, 280);
  }
}
