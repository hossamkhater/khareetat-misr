import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PACK_NAME = process.argv[2] ?? 'egypt';
const PACK_DIR = path.join(ROOT, 'content', PACK_NAME);

const EXPECTED_IDS = Array.from({ length: 27 }, (_, i) => `EG-${String(i + 1).padStart(2, '0')}`);
const EXPECTED_REGION_COUNTS = {
  delta: 8,
  canal_sinai: 5,
  greater_cairo: 4,
  upper_egypt: 7,
  frontier: 3,
};
const EXPECTED_SMALL_AREA_IDS = new Set(['EG-06', 'EG-09', 'EG-11', 'EG-14', 'EG-23']);

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

function assertNonEmptyFile(relPath, label) {
  const full = path.join(PACK_DIR, relPath);
  if (!fs.existsSync(full)) {
    fail(`${label}: Missing file "${relPath}"`);
    return false;
  }
  const size = fs.statSync(full).size;
  if (size <= 0) {
    fail(`${label}: File "${relPath}" is 0 bytes`);
    return false;
  }
  return true;
}

function readJson(relPath) {
  const full = path.join(PACK_DIR, relPath);
  if (!fs.existsSync(full)) {
    fail(`Missing required JSON file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf-8'));
  } catch (err) {
    fail(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

function main() {
  console.log(`Validating content pack: ${PACK_NAME} (${PACK_DIR})`);

  const pack = readJson('pack.json');
  const geo = readJson('map.geojson');
  const data = readJson('data.json');

  if (!pack || !geo || !data) {
    printReportAndExit();
    return;
  }

  // 1. Validate pack.json audio & region badge titles
  if (pack.id !== PACK_NAME) {
    fail(`pack.json id "${pack.id}" !== "${PACK_NAME}"`);
  }
  for (const reg of pack.regions ?? []) {
    if (reg.badge_title_ar !== undefined && (typeof reg.badge_title_ar !== 'string' || !reg.badge_title_ar.trim())) {
      fail(`pack.json region "${reg.id}" has invalid badge_title_ar`);
    }
  }
  const sfxKeys = ['snap', 'wrong', 'win', 'hint', 'click', 'retry'];
  for (const key of sfxKeys) {
    const file = pack.audio?.sfx?.[key];
    if (!file) {
      fail(`pack.json missing audio.sfx.${key}`);
    } else {
      assertNonEmptyFile(file, `pack.audio.sfx.${key}`);
    }
  }
  if (!Array.isArray(pack.audio?.praise) || pack.audio.praise.length === 0) {
    fail('pack.json missing non-empty audio.praise[]');
  } else {
    pack.audio.praise.forEach((file, idx) => {
      assertNonEmptyFile(file, `pack.audio.praise[${idx}]`);
    });
  }

  // 2. Validate map.geojson
  if (!Array.isArray(geo.features) || geo.features.length !== 27) {
    fail(`map.geojson must have exactly 27 features; found ${geo.features?.length ?? 0}`);
  }
  const geoById = new Map();
  for (const feat of geo.features ?? []) {
    const props = feat.properties ?? {};
    const id = props.id;
    if (!id) {
      fail('map.geojson feature missing properties.id');
      continue;
    }
    if (geoById.has(id)) {
      fail(`Duplicate feature id in map.geojson: ${id}`);
    }
    geoById.set(id, props);

    const gType = feat.geometry?.type;
    if (gType !== 'Polygon' && gType !== 'MultiPolygon') {
      fail(`${id} has invalid geometry type: ${gType}`);
    }
  }
  for (const expectedId of EXPECTED_IDS) {
    if (!geoById.has(expectedId)) {
      fail(`map.geojson missing expected ID ${expectedId}`);
    }
  }

  // 3. Validate data.json
  if (!Array.isArray(data.governorates) || data.governorates.length !== 27) {
    fail(`data.json must have exactly 27 governorates; found ${data.governorates?.length ?? 0}`);
  }
  const govById = new Map();
  const regionCounts = {};

  for (const gov of data.governorates ?? []) {
    if (!gov.id) {
      fail('Governorate entry missing id');
      continue;
    }
    if (govById.has(gov.id)) {
      fail(`Duplicate governorate id in data.json: ${gov.id}`);
    }
    govById.set(gov.id, gov);

    const geoProps = geoById.get(gov.id);
    if (!geoProps) {
      fail(`data.json id ${gov.id} missing in map.geojson`);
    } else {
      if (geoProps.name_ar !== gov.name_ar) {
        fail(`${gov.id} name_ar mismatch: map="${geoProps.name_ar}" vs data="${gov.name_ar}"`);
      }
      if (geoProps.iso_like_code !== gov.iso_like_code) {
        fail(`${gov.id} iso_like_code mismatch: map="${geoProps.iso_like_code}" vs data="${gov.iso_like_code}"`);
      }
      if (geoProps.region !== gov.region) {
        fail(`${gov.id} region mismatch: map="${geoProps.region}" vs data="${gov.region}"`);
      }
    }

    regionCounts[gov.region] = (regionCounts[gov.region] ?? 0) + 1;

    if (EXPECTED_SMALL_AREA_IDS.has(gov.id) && gov.is_small_area !== true) {
      fail(`${gov.id} (${gov.name_ar}) must have is_small_area: true`);
    }

    if (typeof gov.area_km2 !== 'number' || gov.area_km2 <= 0) {
      fail(`${gov.id} invalid area_km2: ${gov.area_km2}`);
    }
    if (typeof gov.population_approx !== 'number' || gov.population_approx <= 0) {
      fail(`${gov.id} invalid population_approx: ${gov.population_approx}`);
    }
    if (!Array.isArray(gov.famous_for) || gov.famous_for.length === 0) {
      fail(`${gov.id} missing famous_for[]`);
    }

    assertNonEmptyFile(gov.audio_file, `${gov.id} audio_file`);
    assertNonEmptyFile(gov.image_file, `${gov.id} image_file`);
  }

  for (const [region, expectedCount] of Object.entries(EXPECTED_REGION_COUNTS)) {
    if ((regionCounts[region] ?? 0) !== expectedCount) {
      fail(`Region "${region}" count expected ${expectedCount}, got ${regionCounts[region] ?? 0}`);
    }
  }

  // 4. Validate neighbor symmetry and knowledge cards / neighbor_question integrity
  for (const gov of data.governorates ?? []) {
    const neighborSet = new Set(gov.neighbors ?? []);
    if (neighborSet.has(gov.id)) {
      fail(`${gov.id} lists itself as a neighbor`);
    }
    if (neighborSet.size === 0) {
      fail(`${gov.id} (${gov.name_ar}) has 0 neighbors`);
    }
    for (const nId of neighborSet) {
      const other = govById.get(nId);
      if (!other) {
        fail(`${gov.id} references unknown neighbor ${nId}`);
      } else if (!(other.neighbors ?? []).includes(gov.id)) {
        fail(`Asymmetric neighbor link: ${gov.id} (${gov.name_ar}) -> ${nId} (${other.name_ar}), but ${nId} does not list ${gov.id}`);
      }
    }

    const cards = gov.knowledge_cards ?? [];
    const seenLevels = new Set();
    for (const card of cards) {
      seenLevels.add(card.level_id);
      if (card.level_id === 'explorer') {
        if (!card.audio_file) {
          fail(`${gov.id} explorer card missing audio_file`);
        } else {
          assertNonEmptyFile(card.audio_file, `${gov.id} explorer card audio_file`);
        }
      } else if (card.audio_file) {
        assertNonEmptyFile(card.audio_file, `${gov.id} ${card.level_id} card audio_file`);
      }

      if (card.neighbor_question) {
        const q = card.neighbor_question;
        if (!neighborSet.has(q.correct_id)) {
          fail(`${gov.id} ${card.level_id} neighbor_question correct_id "${q.correct_id}" is NOT in neighbors [${[...neighborSet].join(', ')}]`);
        }
        if (!Array.isArray(q.options) || q.options.length < 3) {
          fail(`${gov.id} ${card.level_id} neighbor_question must have >= 3 options`);
          continue;
        }
        const optIds = new Set();
        let foundCorrect = false;
        for (const opt of q.options) {
          if (optIds.has(opt.id)) {
            fail(`${gov.id} neighbor_question duplicate option id "${opt.id}"`);
          }
          optIds.add(opt.id);
          const optGov = govById.get(opt.id);
          if (!optGov) {
            fail(`${gov.id} neighbor_question option id "${opt.id}" does not exist`);
          } else if (optGov.name_ar !== opt.name_ar) {
            fail(`${gov.id} neighbor_question option "${opt.id}" name_ar "${opt.name_ar}" !== "${optGov.name_ar}"`);
          }
          if (opt.id === q.correct_id) {
            foundCorrect = true;
          } else {
            if (opt.id === gov.id) {
              fail(`${gov.id} neighbor_question uses self as wrong option`);
            }
            if (neighborSet.has(opt.id)) {
              fail(`${gov.id} neighbor_question wrong option "${opt.id}" (${opt.name_ar}) is ALSO in neighbors[]!`);
            }
          }
        }
        if (!foundCorrect) {
          fail(`${gov.id} neighbor_question correct_id "${q.correct_id}" not present in options[]`);
        }
      }
    }

    for (const reqLevel of ['explorer', 'adventurer', 'expert']) {
      if (!seenLevels.has(reqLevel)) {
        fail(`${gov.id} missing knowledge_card for level "${reqLevel}"`);
      }
    }

    const advCard = cards.find((c) => c.level_id === 'adventurer');
    if (!advCard?.neighbor_question) {
      warn(`${gov.id} adventurer card has no neighbor_question`);
    }
  }

  printReportAndExit();
}

function printReportAndExit() {
  if (warnings.length > 0) {
    console.warn(`\nWarnings (${warnings.length}):`);
    for (const w of warnings) console.warn(`  [WARN] ${w}`);
  }
  if (errors.length > 0) {
    console.error(`\nValidation FAILED with ${errors.length} error(s):`);
    for (const e of errors) console.error(`  [ERR] ${e}`);
    process.exit(1);
  }
  console.log('\n[PASS] All pack checks passed (27 GeoJSON features == 27 data entries, audio/images present, neighbor symmetry & quiz options verified).');
}

main();
