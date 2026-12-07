import type {
  GeoFeatureProperties,
  GovernorateData,
  PackDataset,
  PackManifest,
} from '../../types/schema';

export type MapFeature = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon, GeoFeatureProperties>;

export interface MapFeatureCollection extends GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, GeoFeatureProperties> {
  features: MapFeature[];
}

export interface LoadedPack {
  packId: string;
  manifest: PackManifest;
  dataset: PackDataset;
  geoJson: MapFeatureCollection;
  governoratesById: Map<string, GovernorateData>;
  featuresById: Map<string, MapFeature>;
}

/**
 * Resolves a pack-relative asset path (audio, image, sfx) using a relative `./content/`
 * base URL so both Vite PWA and future Tauri desktop bundles resolve cleanly.
 */
export function resolvePackAssetUrl(packId: string, relativePath: string): string {
  const cleanPack = packId.replace(/^\/+|\/+$/g, '');
  const cleanRel = relativePath.replace(/^\.\/+|^\/+/, '');
  return `./content/${cleanPack}/${cleanRel}`;
}

async function fetchJsonStrict<T>(url: string, label: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`فشل تحميل ${label} (${res.status} ${res.statusText}): ${url}`);
  }
  return (await res.json()) as T;
}

function validateLoadedPack(
  packId: string,
  manifest: PackManifest,
  dataset: PackDataset,
  geoJson: MapFeatureCollection,
): void {
  if (!manifest?.id || manifest.id !== packId) {
    throw new Error(`Pack manifest id mismatch: expected "${packId}", got "${manifest?.id}"`);
  }
  if (!Array.isArray(manifest.regions) || manifest.regions.length === 0) {
    throw new Error(`Pack "${packId}" is missing regions[]`);
  }
  if (!manifest.audio?.sfx?.click) {
    throw new Error(`Pack "${packId}" is missing audio.sfx.click`);
  }
  if (!Array.isArray(dataset?.governorates) || dataset.governorates.length === 0) {
    throw new Error(`Pack "${packId}" data.json has no governorates`);
  }
  if (!Array.isArray(geoJson?.features) || geoJson.features.length !== dataset.governorates.length) {
    throw new Error(
      `Pack "${packId}" polygon count (${geoJson?.features?.length ?? 0}) !== data count (${dataset.governorates.length})`,
    );
  }
}

export async function loadContentPack(packId: string): Promise<LoadedPack> {
  const base = `./content/${packId}`;
  const [manifest, dataset, geoJson] = await Promise.all([
    fetchJsonStrict<PackManifest>(`${base}/pack.json`, 'بيانات الحزمة'),
    fetchJsonStrict<PackDataset>(`${base}/data.json`, 'قاعدة البيانات التعليمية'),
    fetchJsonStrict<MapFeatureCollection>(`${base}/map.geojson`, 'ملف الخريطة'),
  ]);

  validateLoadedPack(packId, manifest, dataset, geoJson);

  const governoratesById = new Map<string, GovernorateData>();
  for (const gov of dataset.governorates) {
    governoratesById.set(gov.id, gov);
  }

  const featuresById = new Map<string, MapFeature>();
  for (const feat of geoJson.features) {
    const id = feat.properties?.id;
    if (!id || !governoratesById.has(id)) {
      throw new Error(`GeoJSON feature "${id}" does not match any governorate in data.json`);
    }
    featuresById.set(id, feat);
  }

  return {
    packId,
    manifest,
    dataset,
    geoJson,
    governoratesById,
    featuresById,
  };
}
