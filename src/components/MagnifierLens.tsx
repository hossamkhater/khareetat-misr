import type { LoadedPack } from '../core/content/packLoader';
import { getPlacedJewelFill, MAP_COLORS } from '../core/map/mapPalette';
import type { ProjectedMap } from '../core/map/projection';
import type { LevelId, RegionId } from '../types/schema';

export interface MagnifierLensProps {
  pack: LoadedPack;
  projectedMap: ProjectedMap;
  levelId: LevelId;
  playRegion?: RegionId;
  placedIds: Set<string>;
  draggedGovId: string;
  pointerSvgPos: [number, number];
  visualClientPos: { x: number; y: number };
  mapContainerRect: DOMRect;
  pxPerSvgUnit: number;
}

const LENS_SIZE_PX = 168;
const MAGNIFICATION = 2.8;
const VIEWPORT_PADDING_PX = 10;

export function MagnifierLens({
  pack,
  projectedMap,
  levelId,
  playRegion,
  placedIds,
  draggedGovId,
  pointerSvgPos,
  visualClientPos,
  mapContainerRect,
  pxPerSvgUnit,
}: MagnifierLensProps) {
  const draggedProj = projectedMap.byId.get(draggedGovId);
  if (!draggedProj) return null;

  const regionMap = new Map(pack.manifest.regions.map((r) => [r.id, r]));

  // Position cleanly above the dragged piece, flipping below if near top edge, and clamp inside viewport
  const idealLeft = visualClientPos.x - LENS_SIZE_PX * 0.5;
  const aboveTop = visualClientPos.y - LENS_SIZE_PX - 28;
  const belowTop = visualClientPos.y + 36;
  const idealTop =
    aboveTop >= mapContainerRect.top + VIEWPORT_PADDING_PX ? aboveTop : belowTop;

  const clampedLeft = Math.max(
    mapContainerRect.left + VIEWPORT_PADDING_PX,
    Math.min(mapContainerRect.right - LENS_SIZE_PX - VIEWPORT_PADDING_PX, idealLeft),
  );
  const clampedTop = Math.max(
    mapContainerRect.top + VIEWPORT_PADDING_PX,
    Math.min(mapContainerRect.bottom - LENS_SIZE_PX - VIEWPORT_PADDING_PX, idealTop),
  );

  const svgSpan = LENS_SIZE_PX / Math.max(0.4, pxPerSvgUnit * MAGNIFICATION);
  const halfSpan = svgSpan * 0.5;
  const [cx, cy] = pointerSvgPos;
  const strokeUnit = svgSpan / LENS_SIZE_PX;

  const offsetX = cx - draggedProj.anchor[0];
  const offsetY = cy - draggedProj.anchor[1];

  return (
    <div
      data-magnifier-lens="true"
      aria-hidden="true"
      className="fixed z-40 pointer-events-none rounded-full border-4 border-[#0f172a] shadow-2xl bg-[#bae6fd] overflow-hidden"
      style={{
        left: `${clampedLeft}px`,
        top: `${clampedTop}px`,
        width: `${LENS_SIZE_PX}px`,
        height: `${LENS_SIZE_PX}px`,
      }}
    >
      <svg
        viewBox={`${cx - halfSpan} ${cy - halfSpan} ${svgSpan} ${svgSpan}`}
        className="w-full h-full block"
      >
        {levelId === 'expert' ? (
          <>
            {/* Level 3: STRICTLY dissolved outer border + already placed pieces (NEVER leak unplaced borders) */}
            <path
              d={projectedMap.dissolvedOuterPathD}
              fill={MAP_COLORS.level3BlankFill}
              stroke={MAP_COLORS.level3OuterStroke}
              strokeWidth={2.1 * strokeUnit}
              strokeLinejoin="round"
            />
            {projectedMap.ordered.map((proj) => {
              if (!placedIds.has(proj.id)) return null;
              const gov = pack.governoratesById.get(proj.id);
              const fill = gov ? getPlacedJewelFill(gov.region) : '#10b981';
              return (
                <path
                  key={`lens-placed-${proj.id}`}
                  d={proj.pathD}
                  fill={fill}
                  fillOpacity={0.94}
                  stroke={MAP_COLORS.placedStroke}
                  strokeWidth={1.45 * strokeUnit}
                  strokeLinejoin="round"
                />
              );
            })}
          </>
        ) : (
          /* Levels 1 & 2: Mirror MapBoard contrast palette cleanly */
          projectedMap.ordered.map((proj) => {
            const isPlaced = placedIds.has(proj.id);
            const gov = pack.governoratesById.get(proj.id);
            const region = gov ? regionMap.get(gov.region) : null;

            let fill: string = MAP_COLORS.level2UnplacedFill;
            let fillOpacity = 0.96;
            let stroke: string = MAP_COLORS.level2UnplacedStroke;
            let strokeW = 1.15 * strokeUnit;

            if (levelId === 'explorer') {
              const isActiveRegion = !playRegion || gov?.region === playRegion;
              if (!isActiveRegion) {
                fill = MAP_COLORS.surroundingMutedFill;
                fillOpacity = 0.78;
                stroke = MAP_COLORS.surroundingMutedStroke;
                strokeW = 0.95 * strokeUnit;
              } else if (isPlaced) {
                fill = gov ? getPlacedJewelFill(gov.region) : '#10b981';
                fillOpacity = 0.94;
                stroke = MAP_COLORS.placedStroke;
                strokeW = 1.45 * strokeUnit;
              } else {
                fill = region?.soft_color ?? '#e2e8f0';
                fillOpacity = 0.68;
                stroke = MAP_COLORS.level1UnplacedStroke;
                strokeW = 1.25 * strokeUnit;
              }
            } else if (isPlaced) {
              fill = gov ? getPlacedJewelFill(gov.region) : '#10b981';
              fillOpacity = 0.94;
              stroke = MAP_COLORS.placedStroke;
              strokeW = 1.45 * strokeUnit;
            }

            return (
              <path
                key={`lens-slot-${proj.id}`}
                d={proj.pathD}
                fill={fill}
                fillOpacity={fillOpacity}
                stroke={stroke}
                strokeWidth={strokeW}
                strokeLinejoin="round"
              />
            );
          })
        )}

        {/* Active dragged piece aligned at crosshair — high-contrast cobalt blue + crisp double outline */}
        <g transform={`translate(${offsetX}, ${offsetY})`}>
          <path
            d={draggedProj.pathD}
            fill="none"
            stroke={MAP_COLORS.draggedHaloStroke}
            strokeWidth={4.6 * strokeUnit}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d={draggedProj.pathD}
            fill={MAP_COLORS.draggedFill}
            fillOpacity={0.96}
            stroke={MAP_COLORS.draggedInnerStroke}
            strokeWidth={1.8 * strokeUnit}
            strokeLinejoin="round"
          />
        </g>

        {/* Precision Crosshair */}
        <line
          x1={cx - 10 * strokeUnit}
          y1={cy}
          x2={cx + 10 * strokeUnit}
          y2={cy}
          stroke="#dc2626"
          strokeWidth={1.5 * strokeUnit}
          strokeOpacity={0.9}
        />
        <line
          x1={cx}
          y1={cy - 10 * strokeUnit}
          x2={cx}
          y2={cy + 10 * strokeUnit}
          stroke="#dc2626"
          strokeWidth={1.5 * strokeUnit}
          strokeOpacity={0.9}
        />
      </svg>

      <div className="absolute bottom-1.5 inset-x-0 flex justify-center">
        <span className="px-2 py-0.5 rounded-full bg-slate-900/90 text-white text-[10px] font-bold">
          عدسة الدقة
        </span>
      </div>
    </div>
  );
}
