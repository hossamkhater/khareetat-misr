import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import type { LoadedPack } from '../core/content/packLoader';
import { getPlacedJewelFill, MAP_COLORS } from '../core/map/mapPalette';
import {
  computePresetTransform,
  computeRegionFitTransform,
  MAP_VIEWBOX,
  resolveLabelCollisions,
  type LabelCandidate,
  type MapTransform,
  type ProjectedMap,
} from '../core/map/projection';
import { ZoomController } from '../core/map/zoomController';
import { formatShortRegionName } from './LevelSelector';
import type { GameMode, RegionId } from '../types/schema';

export interface ActiveDragVisual {
  govId: string;
  svgX: number;
  svgY: number;
}

export interface MapBoardProps {
  pack: LoadedPack;
  projectedMap: ProjectedMap;
  mode: GameMode;
  /** Learn mode selected governorate, or Play mode active feedback/peeked governorate */
  selectedId: string | null;
  /** Learn mode region filter ('all' or one of 5 regions) */
  activeRegionFilter: RegionId | 'all';
  /** Level 1 active playable region */
  playRegion: RegionId;
  /** Set of governorates already placed in current Play round */
  placedIds: Set<string>;
  /** Target governorate silhouette to softly pulse after repeated failed drops */
  pulsingTargetId: string | null;
  /** Active floating piece inside SVG map space */
  activeDragVisual: ActiveDragVisual | null;
  /** True while dragging a tray piece (locks map pan/zoom) */
  isDraggingPiece: boolean;
  /** Suppress amber neighbor highlights & labels (used for unspoiled Level 2 bonus quizzes) */
  suppressNeighbors?: boolean;
  onSelectGovernorate: (id: string) => void;
  mapGroupRef: React.RefObject<SVGGElement | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  onTransformChange?: (transform: MapTransform) => void;
  children?: React.ReactNode;
}

interface PointerDownTrack {
  pointerId: number;
  startX: number;
  startY: number;
  maxDist: number;
  targetId: string | null;
}

const CLICK_DRAG_THRESHOLD_PX = 6;

export function MapBoard({
  pack,
  projectedMap,
  mode,
  selectedId,
  activeRegionFilter,
  playRegion,
  placedIds,
  pulsingTargetId,
  activeDragVisual,
  isDraggingPiece,
  suppressNeighbors = false,
  onSelectGovernorate,
  mapGroupRef,
  svgRef,
  onTransformChange,
  children,
}: MapBoardProps) {
  const zoomCtrlRef = useRef<ZoomController | null>(null);
  const dragLockedRef = useRef(isDraggingPiece);
  dragLockedRef.current = isDraggingPiece;

  const [transform, setTransform] = useState<MapTransform>({ tx: 0, ty: 0, scale: 1 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string>('all');

  const activePointersRef = useRef<Set<number>>(new Set());
  const pointerDownRef = useRef<PointerDownTrack | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const ctrl = new ZoomController({
      minScale: 1,
      maxScale: 10,
      isDragLocked: () => dragLockedRef.current,
      onTransformChange: (next) => {
        setTransform(next);
        onTransformChange?.(next);
      },
    });
    zoomCtrlRef.current = ctrl;
    const detach = ctrl.attach(svgEl);

    return () => {
      detach();
      zoomCtrlRef.current = null;
    };
  }, [svgRef, onTransformChange]);

  // Level 1 Auto-Zoom on < lg ONLY when entering Level 1 or switching active region (never on drag/drop)
  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
    const ctrl = zoomCtrlRef.current;
    if (!ctrl) return;
    if (mode === 'explorer') {
      const fit = computeRegionFitTransform(playRegion, pack, projectedMap);
      ctrl.animateTo(fit, 180);
    } else {
      ctrl.animateTo({ tx: 0, ty: 0, scale: 1 }, 180);
    }
  }, [mode, playRegion, pack, projectedMap]);

  const regionById = useMemo(
    () => new Map(pack.manifest.regions.map((r) => [r.id, r])),
    [pack.manifest.regions],
  );

  const selectedGov = selectedId ? pack.governoratesById.get(selectedId) ?? null : null;
  const showNeighbors = mode !== 'expert' && !suppressNeighbors;
  const neighborSet = useMemo(
    () => (showNeighbors ? new Set(selectedGov?.neighbors ?? []) : new Set<string>()),
    [showNeighbors, selectedGov],
  );

  const isPlayMode = mode !== 'learn';

  // Layer features into background, neighbors, and primary selected for clean stroke ordering
  const orderedFeatureIds = useMemo(() => {
    const base: string[] = [];
    const neighbors: string[] = [];
    const selected: string[] = [];

    for (const item of projectedMap.ordered) {
      if (item.id === selectedId) {
        selected.push(item.id);
      } else if (neighborSet.has(item.id)) {
        neighbors.push(item.id);
      } else {
        base.push(item.id);
      }
    }
    return [...base, ...neighbors, ...selected];
  }, [projectedMap.ordered, selectedId, neighborSet]);

  // Compute non-overlapping inverse-scaled Arabic labels
  const placedLabels = useMemo(() => {
    const candidates: LabelCandidate[] = [];
    if (selectedGov) {
      const selProj = projectedMap.byId.get(selectedGov.id);
      if (selProj) {
        candidates.push({
          id: selectedGov.id,
          text: selectedGov.name_ar,
          anchor: selProj.anchor,
          isPrimary: true,
        });
      }
      // In Level 3 blank map or unspoiled Level 2 quiz, hide neighbor labels
      if (showNeighbors) {
        for (const nId of selectedGov.neighbors) {
          const nGov = pack.governoratesById.get(nId);
          const nProj = projectedMap.byId.get(nId);
          if (nGov && nProj) {
            candidates.push({
              id: nId,
              text: nGov.name_ar,
              anchor: nProj.anchor,
              isPrimary: false,
            });
          }
        }
      }
      return resolveLabelCollisions(candidates, transform.scale);
    }

    if (hoveredId && (mode === 'learn' || placedIds.has(hoveredId))) {
      const hGov = pack.governoratesById.get(hoveredId);
      const hProj = projectedMap.byId.get(hoveredId);
      if (hGov && hProj) {
        return resolveLabelCollisions(
          [
            {
              id: hoveredId,
              text: hGov.name_ar,
              anchor: hProj.anchor,
              isPrimary: false,
            },
          ],
          transform.scale,
        );
      }
    }

    return [];
  }, [
    selectedGov,
    showNeighbors,
    hoveredId,
    mode,
    placedIds,
    projectedMap.byId,
    pack.governoratesById,
    transform.scale,
  ]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isDraggingPiece) return;
    activePointersRef.current.add(e.pointerId);
    if (activePointersRef.current.size > 1) {
      pointerDownRef.current = null;
      return;
    }
    const targetEl = (e.target as Element | null)?.closest('[data-gov-id]');
    const targetId = targetEl?.getAttribute('data-gov-id') ?? null;
    pointerDownRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      maxDist: 0,
      targetId,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const down = pointerDownRef.current;
    if (!down || down.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - down.startX, e.clientY - down.startY);
    if (dist > down.maxDist) {
      down.maxDist = dist;
    }
  };

  const handleSvgPointerUpOrCancel = (e: React.PointerEvent<SVGSVGElement>, isCancel = false) => {
    activePointersRef.current.delete(e.pointerId);
    const down = pointerDownRef.current;
    if (!down || down.pointerId !== e.pointerId) return;
    pointerDownRef.current = null;

    if (isCancel || e.button > 0 || isDraggingPiece) return;
    const finalDist = Math.max(down.maxDist, Math.hypot(e.clientX - down.startX, e.clientY - down.startY));
    if (finalDist < CLICK_DRAG_THRESHOLD_PX && down.targetId) {
      if (!isPlayMode || placedIds.has(down.targetId)) {
        onSelectGovernorate(down.targetId);
      }
    }
  };

  const handlePresetClick = (presetId: string, bounds?: [[number, number], [number, number]]) => {
    setActivePresetId(presetId);
    const nextTransform = computePresetTransform(bounds, projectedMap.projection, 10);
    zoomCtrlRef.current?.animateTo(nextTransform, 320);
  };

  const invScale = 1 / transform.scale;
  const pulsingProj = pulsingTargetId ? projectedMap.byId.get(pulsingTargetId) : null;

  return (
    <div className="relative flex-1 min-h-0 h-full w-full overflow-hidden rounded-2xl lg:rounded-3xl bg-gradient-to-b from-[#bae6fd] via-[#d8effd] to-[#e0f2fe] border border-sky-300/90 shadow-inner">
      {/* Quick-Zoom Presets Overlay (hidden on < lg in Level 1 since Level 1 auto-zooms region) */}
      <div
        data-quick-zoom-bar="true"
        className={`${
          mode === 'explorer' ? 'hidden lg:flex' : 'flex'
        } absolute top-2 end-2 lg:top-3 lg:start-3 lg:end-auto z-10 flex-wrap items-center gap-1 lg:gap-1.5 bg-white/90 backdrop-blur-sm px-2 lg:px-2.5 py-1.5 lg:py-2 rounded-2xl border border-slate-200/90 shadow-sm max-w-[calc(100%-16px)]`}
      >
        <Compass className="hidden lg:block w-4 h-4 text-teal-700 ms-1 shrink-0" aria-hidden="true" />
        {pack.manifest.quick_zoom_presets.map((preset) => {
          const isActive = activePresetId === preset.id && (preset.id !== 'all' || transform.scale < 1.15);
          const mobileLabel =
            preset.id === 'all'
              ? 'مصر'
              : preset.id === 'delta_canal'
                ? 'الدلتا'
                : preset.id === 'upper_egypt'
                  ? 'الصعيد'
                  : formatShortRegionName(preset.label_ar);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetClick(preset.id, preset.bounds)}
              className={`px-2.5 py-1 rounded-xl text-[13px] lg:text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-800'
              }`}
            >
              <span className="lg:hidden">{mobileLabel}</span>
              <span className="hidden lg:inline">{preset.label_ar}</span>
            </button>
          );
        })}
      </div>

      {/* Zoom +/-/Reset Controls */}
      <div
        data-zoom-controls="true"
        className="absolute bottom-2 start-2 lg:top-3 lg:bottom-auto lg:end-3 lg:start-auto z-10 flex flex-col gap-1 lg:gap-1.5 bg-white/85 lg:bg-white/90 backdrop-blur-sm p-1 lg:p-1.5 rounded-2xl border border-slate-200/90 shadow-sm"
      >
        <button
          type="button"
          onClick={() => {
            setActivePresetId('');
            zoomCtrlRef.current?.zoomBy(1.45);
          }}
          aria-label="تكبير الخريطة"
          title="تكبير"
          className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:w-9 lg:h-9 rounded-xl flex items-center justify-center bg-slate-50/90 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200/70 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setActivePresetId('');
            zoomCtrlRef.current?.zoomBy(1 / 1.45);
          }}
          aria-label="تصغير الخريطة"
          title="تصغير"
          className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:w-9 lg:h-9 rounded-xl flex items-center justify-center bg-slate-50/90 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200/70 transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setActivePresetId('all');
            zoomCtrlRef.current?.reset();
          }}
          aria-label="إعادة ضبط العرض"
          title="إعادة ضبط العرض"
          className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:w-9 lg:h-9 rounded-xl flex items-center justify-center bg-slate-50/90 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200/70 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Legend Pill (Desktop lg+ only so mobile/tablet bottom-start zoom stack stays uncluttered) */}
      {selectedGov && mode !== 'expert' && (
        <div className="absolute bottom-3 start-3 z-10 hidden lg:flex items-center gap-3 bg-white/95 backdrop-blur-sm px-3.5 py-2 rounded-2xl border border-slate-300 shadow-sm text-xs font-extrabold text-slate-800 pointer-events-none">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-sm bg-[#2563eb] border border-slate-900 inline-block" />
            المحافظة المختارة
          </span>
          {showNeighbors && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-[#f59e0b] border border-[#78350f] inline-block" />
              المحافظات المجاورة ({selectedGov.neighbors.length})
            </span>
          )}
        </div>
      )}

      {/* Dynamic SVG Map */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`}
        className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
        role="img"
        aria-label={pack.manifest.title_ar}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={(e) => handleSvgPointerUpOrCancel(e, false)}
        onPointerCancel={(e) => handleSvgPointerUpOrCancel(e, true)}
      >
        <g
          ref={mapGroupRef}
          transform={`translate(${transform.tx}, ${transform.ty}) scale(${transform.scale})`}
        >
          {/* Level 3: Dissolved Blank Outer National Border (ZERO internal seams) */}
          {mode === 'expert' && (
            <path
              data-dissolved-outline="true"
              d={projectedMap.dissolvedOuterPathD}
              fill={MAP_COLORS.level3BlankFill}
              stroke={MAP_COLORS.level3OuterStroke}
              strokeWidth={2.2 * invScale}
              strokeLinejoin="round"
            />
          )}

          {/* Governorate Polygons */}
          {orderedFeatureIds.map((id) => {
            const gov = pack.governoratesById.get(id);
            const proj = projectedMap.byId.get(id);
            if (!gov || !proj) return null;

            const region = regionById.get(gov.region);
            const isPlaced = placedIds.has(id);
            const isSelected = id === selectedId;
            const isNeighbor = neighborSet.has(id);
            const isHovered = id === hoveredId;

            // In Level 3, only render placed governorates on top of the blank dissolved silhouette
            if (mode === 'expert' && !isPlaced) {
              return null;
            }

            let fill: string = MAP_COLORS.level2UnplacedFill;
            let stroke: string = MAP_COLORS.level2UnplacedStroke;
            let strokeWidth = 1.15 * invScale;
            let fillOpacity = 0.96;
            let pointerEvents: 'auto' | 'none' = 'auto';

            if (mode === 'learn') {
              const matchesRegion = activeRegionFilter === 'all' || gov.region === activeRegionFilter;
              fill = region?.soft_color ?? '#cbd5e1';
              stroke = MAP_COLORS.level1UnplacedStroke;
              strokeWidth = 1.1 * invScale;
              fillOpacity = matchesRegion ? 0.94 : 0.35;
              if (isHovered && !isSelected && !isNeighbor) {
                fill = getPlacedJewelFill(gov.region);
                fillOpacity = matchesRegion ? 0.72 : 0.45;
                stroke = '#0f172a';
                strokeWidth = 1.75 * invScale;
              }
            } else if (mode === 'explorer') {
              const isActiveRegion = gov.region === playRegion;
              if (!isActiveRegion) {
                // Non-active regions muted in clean cool slate, distinctly separated from sea & active slots
                fill = MAP_COLORS.surroundingMutedFill;
                fillOpacity = 0.78;
                stroke = MAP_COLORS.surroundingMutedStroke;
                strokeWidth = 0.95 * invScale;
                pointerEvents = 'none';
              } else if (isPlaced) {
                fill = getPlacedJewelFill(gov.region);
                fillOpacity = 0.94;
                stroke = MAP_COLORS.placedStroke;
                strokeWidth = 1.5 * invScale;
              } else {
                // Unplaced slot in Level 1 keeps subtle helper region tint + crisp dark border
                fill = region?.soft_color ?? '#e2e8f0';
                fillOpacity = 0.68;
                stroke = MAP_COLORS.level1UnplacedStroke;
                strokeWidth = 1.25 * invScale;
                pointerEvents = 'none';
              }
            } else if (mode === 'adventurer') {
              if (isPlaced) {
                fill = getPlacedJewelFill(gov.region);
                fillOpacity = 0.94;
                stroke = MAP_COLORS.placedStroke;
                strokeWidth = 1.5 * invScale;
              } else {
                // Level 2: High-contrast warm ivory slots with crisp internal borders (NO helper fill hints)
                fill = MAP_COLORS.level2UnplacedFill;
                fillOpacity = 0.96;
                stroke = MAP_COLORS.level2UnplacedStroke;
                strokeWidth = 1.15 * invScale;
                pointerEvents = 'none';
              }
            } else if (mode === 'expert') {
              // Placed pieces in Level 3 use saturated non-amber jewel palette + crisp #0f172a border
              fill = getPlacedJewelFill(gov.region);
              fillOpacity = 0.94;
              stroke = MAP_COLORS.placedStroke;
              strokeWidth = 1.55 * invScale;
            }

            if (isNeighbor && mode !== 'expert') {
              fill = MAP_COLORS.neighborFill;
              fillOpacity = 0.96;
              stroke = MAP_COLORS.neighborStroke;
              strokeWidth = 2.0 * invScale;
            }
            if (isSelected) {
              fill = MAP_COLORS.activeSelectedFill;
              fillOpacity = 1;
              stroke = '#ffffff';
              strokeWidth = 2.6 * invScale;
            }

            return (
              <path
                key={id}
                data-gov-id={id}
                d={proj.pathD}
                fill={fill}
                fillOpacity={fillOpacity}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
                style={{ pointerEvents }}
                className={`transition-[fill-opacity] duration-150 outline-none ${
                  pointerEvents === 'auto' ? 'cursor-pointer' : ''
                }`}
                tabIndex={pointerEvents === 'auto' ? 0 : -1}
                role={pointerEvents === 'auto' ? 'button' : undefined}
                aria-label={pointerEvents === 'auto' ? `محافظة ${gov.name_ar}` : undefined}
                onPointerEnter={() => pointerEvents === 'auto' && setHoveredId(id)}
                onPointerLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
                onKeyDown={(e) => {
                  if (pointerEvents === 'auto' && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectGovernorate(id);
                  }
                }}
              />
            );
          })}

          {/* Step 3/4 Progressive Hint Soft Silhouette Pulse */}
          {pulsingProj && !placedIds.has(pulsingProj.id) && (
            <path
              data-pulsing-target={pulsingProj.id}
              d={pulsingProj.pathD}
              fill={MAP_COLORS.neighborFill}
              stroke={MAP_COLORS.neighborStroke}
              strokeLinejoin="round"
              className="pointer-events-none animate-map-pulse"
              style={{ strokeWidth: `${2.8 * invScale}` }}
            />
          )}

          {/* Active Floating Dragged Piece Inside SVG Space — 60fps double-outline cobalt piece (zero SVG blur filters) */}
          {activeDragVisual && (() => {
            const dragProj = projectedMap.byId.get(activeDragVisual.govId);
            if (!dragProj) return null;
            const dx = activeDragVisual.svgX - dragProj.anchor[0];
            const dy = activeDragVisual.svgY - dragProj.anchor[1];
            return (
              <g
                data-floating-drag-piece={activeDragVisual.govId}
                className="pointer-events-none"
                transform={`translate(${dx.toFixed(2)}, ${dy.toFixed(2)})`}
              >
                <path
                  d={dragProj.pathD}
                  fill="none"
                  stroke={MAP_COLORS.draggedHaloStroke}
                  strokeWidth={5.0 * invScale}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <path
                  d={dragProj.pathD}
                  fill={MAP_COLORS.draggedFill}
                  fillOpacity={0.96}
                  stroke={MAP_COLORS.draggedInnerStroke}
                  strokeWidth={2.0 * invScale}
                  strokeLinejoin="round"
                />
              </g>
            );
          })()}

          {/* Leader Connector Lines for Nudged Labels */}
          <g className="pointer-events-none">
            {placedLabels.map((lbl) =>
              lbl.needsLeader ? (
                <g key={`leader-${lbl.id}`}>
                  <line
                    x1={lbl.anchor[0]}
                    y1={lbl.anchor[1]}
                    x2={lbl.x}
                    y2={lbl.y}
                    stroke={lbl.isPrimary ? MAP_COLORS.activeSelectedFill : MAP_COLORS.neighborStroke}
                    strokeWidth={1.35 * invScale}
                    strokeDasharray={`${3 * invScale} ${2.5 * invScale}`}
                    strokeOpacity={0.85}
                  />
                  <circle
                    cx={lbl.anchor[0]}
                    cy={lbl.anchor[1]}
                    r={2.8 * invScale}
                    fill={lbl.isPrimary ? MAP_COLORS.activeSelectedFill : MAP_COLORS.neighborStroke}
                  />
                </g>
              ) : null,
            )}
          </g>

          {/* Inverse-Scaled High-Contrast Arabic Labels */}
          <g className="pointer-events-none">
            {placedLabels.map((lbl) => {
              const padX = lbl.isPrimary ? 12 : 10;
              const pillH = lbl.isPrimary ? 26 : 22;
              const estWidth = Math.max(54, lbl.text.length * 7.6 + padX * 2);

              return (
                <g
                  key={`label-${lbl.id}`}
                  transform={`translate(${lbl.x.toFixed(2)}, ${lbl.y.toFixed(2)}) scale(${invScale.toFixed(5)})`}
                >
                  <rect
                    x={-estWidth / 2}
                    y={-pillH / 2}
                    width={estWidth}
                    height={pillH}
                    rx={pillH / 2}
                    fill={MAP_COLORS.labelPillFill}
                    fillOpacity={0.98}
                    stroke={MAP_COLORS.labelPillBorder}
                    strokeWidth={lbl.isPrimary ? 1.8 : 1.3}
                  />
                  <text
                    x={0}
                    y={1}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={lbl.isPrimary ? 13.5 : 12}
                    fontWeight={lbl.isPrimary ? 800 : 700}
                    fill={MAP_COLORS.labelText}
                    style={{ fontFamily: '"Cairo", sans-serif' }}
                  >
                    {lbl.text}
                  </text>
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Overlay Children (HintToast, Discovery Card, etc.) */}
      {children}
    </div>
  );
}
