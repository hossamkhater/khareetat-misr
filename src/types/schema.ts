export type LevelId = 'explorer' | 'adventurer' | 'expert';
export type AgeGroup = '7-9' | '10-12' | '13-14';
export type GameMode = 'learn' | LevelId;

export type RegionId =
  | 'delta'
  | 'canal_sinai'
  | 'greater_cairo'
  | 'upper_egypt'
  | 'frontier';

export interface RegionMeta {
  id: RegionId;
  name_ar: string;
  color: string;
  soft_color: string;
  accent_color: string;
  badge_id: string;
  badge_title_ar?: string;
  badge_name_ar: string;
  badge_description_ar: string;
}

export interface QuickZoomPreset {
  id: string;
  label_ar: string;
  /** Geographic bounding box [[minLon, minLat], [maxLon, maxLat]]; omit for full pack bounds */
  bounds?: [[number, number], [number, number]];
}

export interface PackAudioMap {
  sfx: {
    snap: string;
    wrong: string;
    win: string;
    hint: string;
    click: string;
    retry: string;
  };
  praise: string[];
}

export interface PackManifest {
  id: string;
  title_ar: string;
  subtitle_ar: string;
  version: string;
  projection: {
    type: 'mercator' | 'naturalEarth1';
  };
  regions: RegionMeta[];
  quick_zoom_presets: QuickZoomPreset[];
  audio: PackAudioMap;
}

export interface NeighborOption {
  id: string;
  name_ar: string;
}

export interface NeighborQuestion {
  question: string;
  options: NeighborOption[];
  correct_id: string;
}

export interface KnowledgeCard {
  level_id: LevelId;
  age_group: AgeGroup;
  summary: string;
  clue: string;
  audio_file?: string;
  neighbor_question?: NeighborQuestion;
}

export interface GovernorateData {
  id: string;
  iso_like_code: string;
  name_ar: string;
  capital_ar: string;
  region: RegionId;
  is_small_area: boolean;
  area_km2: number;
  population_approx: number;
  environment: string;
  dialect_note: string;
  famous_for: string[];
  neighbors: string[];
  audio_file: string;
  image_file: string;
  knowledge_cards: KnowledgeCard[];
}

export interface PackDataset {
  pack_id: string;
  version: string;
  governorates: GovernorateData[];
}

export interface GeoFeatureProperties {
  id: string;
  iso_like_code: string;
  name_ar: string;
  name_en: string;
  region: RegionId;
}

export interface PackProgress {
  completedByLevel: Record<LevelId, string[]>;
  bonusQuizSolvedIds: string[];
  badges: string[];
  stars: number;
  wrongDrops: Record<string, number>;
  bestTimesSec: Partial<Record<LevelId, number>>;
}

export interface ChildProfile {
  id: string;
  name: string;
  avatar: string;
  createdAt: string;
  updatedAt: string;
  packs: Record<string, PackProgress>;
}

export interface ProgressStoreState {
  schemaVersion: 1;
  activeProfileId: string;
  profiles: ChildProfile[];
}
