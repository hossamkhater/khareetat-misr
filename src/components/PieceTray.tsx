import { useEffect, useRef } from 'react';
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
  decided: 'drag' | 'scroll' | null;
  timerId: number | null;
}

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

  const clearPending = () => {
    const cur = pendingRef.current;
    if (cur?.timerId !== null && cur?.timerId !== undefined) {
      window.clearTimeout(cur.timerId);
    }
    pendingRef.current = null;
  };

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (!p || p.pointerId !== e.pointerId || p.decided !== null) return;

      const dx = Math.abs(e.clientX - p.startX);
      const dy = Math.abs(e.clientY - p.startY);

      if (p.pointerType === 'mouse') {
        if (Math.hypot(dx, dy) >= 4) {
          p.decided = 'drag';
          const { govId, pointerType, pointerId } = p;
          clearPending();
          onStartDrag(govId, e.clientX, e.clientY, pointerType, pointerId);
        }
        return;
      }

      // Touch / pen scroll vs drag disambiguation based on active tray layout axis
      const isVerticalSidebar = window.innerWidth >= 1024;
      if (isVerticalSidebar) {
        if (dx >= 8 && dx > dy * 1.1) {
          p.decided = 'drag';
          const { govId, pointerType, pointerId } = p;
          clearPending();
          onStartDrag(govId, e.clientX, e.clientY, pointerType, pointerId);
        } else if (dy >= 9 && dy >= dx) {
          p.decided = 'scroll';
          if (p.timerId !== null) window.clearTimeout(p.timerId);
          p.timerId = null;
        }
      } else {
        if (dy >= 8 && dy > dx * 1.1) {
          p.decided = 'drag';
          const { govId, pointerType, pointerId } = p;
          clearPending();
          onStartDrag(govId, e.clientX, e.clientY, pointerType, pointerId);
        } else if (dx >= 9 && dx >= dy) {
          p.decided = 'scroll';
          if (p.timerId !== null) window.clearTimeout(p.timerId);
          p.timerId = null;
        }
      }
    };

    const handleUpOrCancel = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (p && p.pointerId === e.pointerId) {
        clearPending();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUpOrCancel);
    window.addEventListener('pointercancel', handleUpOrCancel);
    return () => {
      clearPending();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUpOrCancel);
      window.removeEventListener('pointercancel', handleUpOrCancel);
    };
  }, [onStartDrag]);

  const regionMap = new Map(pack.manifest.regions.map((r) => [r.id, r]));

  return (
    <aside
      aria-label="صينية قطع المحافظات"
      data-piece-tray="true"
      className="lg:w-[320px] xl:w-[340px] shrink-0 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col overflow-hidden max-h-[164px] lg:max-h-full"
    >
      <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-teal-700" />
          <h2 className="text-sm font-extrabold text-slate-800">
            قطع المحافظات
          </h2>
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
        <div className="p-6 text-center text-sm font-bold text-emerald-700">
          أحسنت! تم تركيب جميع المحافظات بنجاح!
        </div>
      ) : (
        <div className="flex flex-row lg:grid lg:grid-cols-2 gap-2 p-2.5 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto touch-pan-x lg:touch-pan-y flex-1">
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
                onPointerDown={(e) => {
                  if (e.button && e.button !== 0) return;
                  clearPending();
                  const startX = e.clientX;
                  const startY = e.clientY;
                  const pointerId = e.pointerId;
                  const pointerType = e.pointerType || 'mouse';

                  let timerId: number | null = null;
                  if (pointerType !== 'mouse') {
                    timerId = window.setTimeout(() => {
                      const cur = pendingRef.current;
                      if (cur && cur.pointerId === pointerId && cur.decided === null) {
                        cur.decided = 'drag';
                        pendingRef.current = null;
                        onStartDrag(gov.id, startX, startY, pointerType, pointerId);
                      }
                    }, 220);
                  }

                  pendingRef.current = {
                    govId: gov.id,
                    pointerId,
                    pointerType,
                    startX,
                    startY,
                    decided: null,
                    timerId,
                  };
                }}
                className={`group relative shrink-0 min-w-[92px] min-h-[82px] lg:min-w-0 lg:min-h-[96px] rounded-2xl border p-2 flex flex-col items-center justify-between gap-1 select-none cursor-grab active:cursor-grabbing transition-all touch-pan-x lg:touch-pan-y ${
                  isDraggingThis
                    ? 'opacity-35 scale-95 border-dashed border-blue-600 bg-blue-50/50'
                    : 'bg-white hover:bg-blue-50/50 border-slate-300 hover:border-blue-600 shadow-2xs hover:shadow-xs'
                }`}
              >
                <GripVertical className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 absolute top-1.5 end-1.5" />
                <div className="w-[58px] h-[52px] flex items-center justify-center pointer-events-none">
                  <svg
                    viewBox={`0 0 ${TRAY_ICON_SIZE} ${TRAY_ICON_SIZE}`}
                    className="w-14 h-12 overflow-visible"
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
                <span className="text-xs font-extrabold text-slate-800 text-center leading-tight pointer-events-none line-clamp-1">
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
