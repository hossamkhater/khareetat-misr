import { useCallback, useEffect, useRef } from 'react';
import { GripVertical, Layers } from 'lucide-react';
import type { LoadedPack } from '../core/content/packLoader';
import { getPlacedJewelFill, MAP_COLORS } from '../core/map/mapPalette';
import { TRAY_ICON_SIZE, type ProjectedMap } from '../core/map/projection';
import type { GovernorateData, LevelId } from '../types/schema';

export interface PieceTrayProps {
  pack: LoadedPack;
  projectedMap: ProjectedMap;
  levelId: LevelId;
  pieces: GovernorateData[];
  totalCount: number;
  placedCount: number;
  activeDraggedId: string | null;
  onStartDrag: (
    govId: string,
    clientX: number,
    clientY: number,
    pointerType: string,
    pointerId: number,
  ) => void;
}

interface PendingTouchTrack {
  govId: string;
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  latestX: number;
  latestY: number;
  decided: 'drag' | 'scroll' | null;
  timerId: number | null;
  cardEl: HTMLElement | null;
}

const TOUCH_STATIONARY_HOLD_MS = 150;

export function PieceTray({
  pack,
  projectedMap,
  levelId,
  pieces,
  totalCount,
  placedCount,
  activeDraggedId,
  onStartDrag,
}: PieceTrayProps) {
  const pendingRef = useRef<PendingTouchTrack | null>(null);
  const touchAntiHijackRef = useRef<((e: TouchEvent) => void) | null>(null);

  const detachAntiHijack = useCallback(() => {
    if (touchAntiHijackRef.current) {
      window.removeEventListener('touchmove', touchAntiHijackRef.current);
      touchAntiHijackRef.current = null;
    }
  }, []);

  const attachAntiHijack = useCallback(() => {
    if (touchAntiHijackRef.current) return;
    const guard = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    touchAntiHijackRef.current = guard;
    window.addEventListener('touchmove', guard, { passive: false });
  }, []);

  const clearPending = useCallback(() => {
    const cur = pendingRef.current;
    if (cur?.timerId !== null && cur?.timerId !== undefined) {
      window.clearTimeout(cur.timerId);
    }
    pendingRef.current = null;
  }, []);

  const activateDrag = useCallback(
    (p: PendingTouchTrack, clientX: number, clientY: number) => {
      p.decided = 'drag';
      const { govId, pointerType, pointerId, cardEl } = p;
      clearPending();
      if (pointerType !== 'mouse') {
        attachAntiHijack();
      }
      try {
        cardEl?.setPointerCapture?.(pointerId);
      } catch {
        // Ignore capture failure on synthetic or detached pointers
      }
      onStartDrag(govId, clientX, clientY, pointerType, pointerId);
    },
    [attachAntiHijack, clearPending, onStartDrag],
  );

  // Release anti-hijack touchmove guard cleanly whenever active drag ends
  useEffect(() => {
    if (!activeDraggedId) {
      detachAntiHijack();
    }
  }, [activeDraggedId, detachAntiHijack]);

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (!p || p.pointerId !== e.pointerId || p.decided !== null) return;

      p.latestX = e.clientX;
      p.latestY = e.clientY;
      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (p.pointerType === 'mouse') {
        if (Math.hypot(dx, dy) >= 4) {
          activateDrag(p, e.clientX, e.clientY);
        }
        return;
      }

      // Cancel stationary-hold timer once user begins moving >= 6px
      if (Math.hypot(dx, dy) >= 6 && p.timerId !== null) {
        window.clearTimeout(p.timerId);
        p.timerId = null;
      }

      const isVerticalSidebar = window.innerWidth >= 1024;
      if (isVerticalSidebar) {
        if (absDx >= 8 && absDx > absDy * 1.1) {
          activateDrag(p, e.clientX, e.clientY);
        } else if (absDy >= 9 && absDy >= absDx) {
          p.decided = 'scroll';
        }
      } else {
        // Bottom horizontal mobile tray: predominantly upward move engages drag; horizontal move keeps smooth scroll
        if (dy < -8 && absDy > absDx * 1.2) {
          activateDrag(p, e.clientX, e.clientY);
        } else if (absDx >= 8 && absDx >= absDy) {
          p.decided = 'scroll';
        }
      }
    };

    const handleUpOrCancel = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (p && p.pointerId === e.pointerId) {
        clearPending();
      }
      detachAntiHijack();
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUpOrCancel);
    window.addEventListener('pointercancel', handleUpOrCancel);
    return () => {
      clearPending();
      detachAntiHijack();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUpOrCancel);
      window.removeEventListener('pointercancel', handleUpOrCancel);
    };
  }, [activateDrag, clearPending, detachAntiHijack]);

  const regionMap = new Map(pack.manifest.regions.map((r) => [r.id, r]));

  return (
    <aside
      aria-label="صينية قطع المحافظات"
      data-piece-tray="true"
      onContextMenu={(e) => e.preventDefault()}
      className="order-2 lg:order-none lg:w-[320px] xl:w-[340px] shrink-0 h-[calc(108px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] lg:pb-0 lg:h-auto lg:max-h-full rounded-2xl lg:rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col overflow-hidden select-none"
    >
      {/* Desktop-only tray header (omitted on < lg to maximize map height) */}
      <div className="hidden lg:flex px-4 py-2.5 border-b border-slate-100 items-center justify-between gap-2 shrink-0 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-teal-700" />
          <h2 className="text-sm font-extrabold text-slate-800">قطع المحافظات</h2>
          {levelId === 'expert' && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              أ → ي
            </span>
          )}
        </div>
        <span className="text-xs font-extrabold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
          {placedCount} / {totalCount}
        </span>
      </div>

      {pieces.length === 0 ? (
        <div className="p-3 lg:p-6 text-center text-xs lg:text-sm font-bold text-emerald-700 flex items-center justify-center flex-1">
          أحسنت! تم تركيب جميع المحافظات بنجاح!
        </div>
      ) : (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="flex flex-row flex-nowrap lg:grid lg:grid-cols-2 gap-1.5 lg:gap-2 p-1.5 lg:p-2.5 overflow-x-auto no-scrollbar lg:overflow-x-hidden lg:overflow-y-auto touch-pan-x lg:touch-pan-y flex-1 select-none"
        >
          {pieces.map((gov) => {
            const proj = projectedMap.byId.get(gov.id);
            if (!proj) return null;

            const isDraggingThis = activeDraggedId === gov.id;
            const region = regionMap.get(gov.region);
            // Helper fill colors appear ONLY in Level 1; Levels 2 & 3 stay neutral so region hints aren't spoiled
            const fillColor =
              levelId === 'explorer' && region
                ? getPlacedJewelFill(region.id)
                : MAP_COLORS.trayNeutralFill;
            const strokeColor = MAP_COLORS.trayStroke;

            return (
              <div
                key={gov.id}
                role="button"
                tabIndex={0}
                data-tray-piece={gov.id}
                aria-label={`اسحب محافظة ${gov.name_ar}`}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  if (e.button && e.button !== 0) return;
                  clearPending();
                  const startX = e.clientX;
                  const startY = e.clientY;
                  const pointerId = e.pointerId;
                  const pointerType = e.pointerType || 'mouse';
                  const cardEl = e.currentTarget;

                  let timerId: number | null = null;
                  if (pointerType !== 'mouse') {
                    timerId = window.setTimeout(() => {
                      const cur = pendingRef.current;
                      if (
                        cur &&
                        cur.pointerId === pointerId &&
                        cur.decided === null &&
                        Math.hypot(cur.latestX - cur.startX, cur.latestY - cur.startY) < 6
                      ) {
                        activateDrag(cur, cur.latestX, cur.latestY);
                      }
                    }, TOUCH_STATIONARY_HOLD_MS);
                  }

                  pendingRef.current = {
                    govId: gov.id,
                    pointerId,
                    pointerType,
                    startX,
                    startY,
                    latestX: startX,
                    latestY: startY,
                    decided: null,
                    timerId,
                    cardEl,
                  };
                }}
                className={`group relative shrink-0 min-w-[82px] h-full lg:h-auto lg:min-w-0 lg:min-h-[96px] rounded-2xl border p-1.5 lg:p-2 flex flex-col items-center justify-between gap-0.5 lg:gap-1 select-none cursor-grab active:cursor-grabbing transition-all touch-pan-x lg:touch-pan-y ${
                  isDraggingThis
                    ? 'opacity-35 scale-95 border-dashed border-blue-600 bg-blue-50/50'
                    : 'bg-white hover:bg-blue-50/50 border-slate-300 hover:border-blue-600 shadow-2xs hover:shadow-xs'
                }`}
              >
                <GripVertical className="hidden lg:block w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 absolute top-1.5 end-1.5" />
                <div className="w-[52px] h-[44px] lg:w-[58px] lg:h-[52px] flex items-center justify-center pointer-events-none">
                  <svg
                    viewBox={`0 0 ${TRAY_ICON_SIZE} ${TRAY_ICON_SIZE}`}
                    className="w-12 h-11 lg:w-14 lg:h-12 overflow-visible"
                    aria-hidden="true"
                  >
                    <path
                      d={proj.trayPathD}
                      fill={fillColor}
                      fillOpacity={0.94}
                      stroke={strokeColor}
                      strokeWidth={2.0}
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <span className="text-[13px] lg:text-xs font-extrabold text-slate-800 text-center leading-tight pointer-events-none line-clamp-1">
                  {gov.name_ar}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
