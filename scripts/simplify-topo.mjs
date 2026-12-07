import fs from 'node:fs';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { feature } from 'topojson-client';

const [, , inputPath, outputPath, thresholdArg] = process.argv;
if (!inputPath || !outputPath) {
  console.error('Usage: node scripts/simplify-topo.mjs <input.geojson> <output.geojson> [minTriangleAreaDeg2]');
  process.exit(1);
}

const minWeight = Number(thresholdArg ?? '3e-6');
const raw = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));

// Quantize at 1e5 (~1.1m precision) so shared borders merge into shared TopoJSON arcs
const topo = topology({ governorates: raw }, 1e5);
const pre = presimplify(topo);
const simp = simplify(pre, minWeight);
const outGeo = feature(simp, simp.objects.governorates);

// Round coordinates cleanly to 5 decimal places to shrink file size further
function roundCoords(coords) {
  if (typeof coords[0] === 'number') {
    return [Number(coords[0].toFixed(5)), Number(coords[1].toFixed(5))];
  }
  return coords.map(roundCoords);
}

for (const feat of outGeo.features) {
  if (feat.geometry?.coordinates) {
    feat.geometry.coordinates = roundCoords(feat.geometry.coordinates);
  }
}

fs.writeFileSync(outputPath, JSON.stringify(outGeo), 'utf-8');
const rawBytes = fs.statSync(inputPath).size;
const outBytes = fs.statSync(outputPath).size;
console.log(
  `[topojson-simplify] ${inputPath} (${(rawBytes / 1024).toFixed(1)} KB) -> ${outputPath} (${(outBytes / 1024).toFixed(1)} KB) at minWeight=${minWeight}`,
);
