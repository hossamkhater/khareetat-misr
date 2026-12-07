import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PACK_DIR = path.join(ROOT, 'content', 'egypt');
const OUT_DIR = path.join(PACK_DIR, 'images');
const TMP_PNG_DIR = path.join(__dirname, '.tmp-raw', 'badges-png');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_PNG_DIR, { recursive: true });

const iconsPack = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'node_modules/@iconify-json/fluent-emoji-flat/icons.json'), 'utf-8'),
);
const data = JSON.parse(fs.readFileSync(path.join(PACK_DIR, 'data.json'), 'utf-8'));

const REGION_PALETTE = {
  delta: { bg1: '#ecfdf5', bg2: '#a7f3d0', ring: '#16a34a', accent: '#15803d', wave: '#bbf7d0' },
  canal_sinai: { bg1: '#f0f9ff', bg2: '#bae6fd', ring: '#0284c7', accent: '#0369a1', wave: '#e0f2fe' },
  greater_cairo: { bg1: '#fffbeb', bg2: '#fde68a', ring: '#d97706', accent: '#b45309', wave: '#fef3c7' },
  upper_egypt: { bg1: '#fef2f2', bg2: '#fecaca', ring: '#dc2626', accent: '#b91c1c', wave: '#fee2e2' },
  frontier: { bg1: '#f5f3ff', bg2: '#ddd6fe', ring: '#7c3aed', accent: '#6d28d9', wave: '#ede9fe' },
};

const ICON_MAP = {
  'EG-01': 'castle',
  'EG-02': 'tractor',
  'EG-03': 'fish',
  'EG-04': 'yarn',
  'EG-05': 'stethoscope',
  'EG-06': 'chair',
  'EG-07': 'horse',
  'EG-08': 'sheaf-of-rice',
  'EG-09': 'ship',
  'EG-10': 'mango',
  'EG-11': 'anchor',
  'EG-12': 'olive',
  'EG-13': 'mountain',
  'EG-14': 'mosque',
  'EG-15': 'camel',
  'EG-16': 'tangerine',
  'EG-17': 'flamingo',
  'EG-18': 'herb',
  'EG-19': 'grapes',
  'EG-20': 'books',
  'EG-21': 'amphora',
  'EG-22': 'factory',
  'EG-23': 'classical-building',
  'EG-24': 'sunrise',
  'EG-25': 'beach-with-umbrella',
  'EG-26': 'palm-tree',
  'EG-27': 'coral',
};

for (const gov of data.governorates) {
  const iconKey = ICON_MAP[gov.id];
  const iconData = iconsPack.icons[iconKey];
  if (!iconData) {
    throw new Error(`Missing icon "${iconKey}" for ${gov.id}`);
  }
  const pal = REGION_PALETTE[gov.region];
  const iconW = iconData.width ?? iconsPack.width ?? 32;
  const iconH = iconData.height ?? iconsPack.height ?? 32;

  // Compose 256x256 warm storybook circular badge SVG with region-coded ring + landscape waves
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bg-${gov.id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${pal.bg1}" />
      <stop offset="100%" stop-color="${pal.bg2}" />
    </linearGradient>
    <clipPath id="clip-${gov.id}">
      <circle cx="128" cy="128" r="106" />
    </clipPath>
  </defs>
  <rect width="256" height="256" rx="48" fill="#ffffff" fill-opacity="0" />
  <circle cx="128" cy="132" r="112" fill="#0f172a" fill-opacity="0.08" />
  <circle cx="128" cy="128" r="112" fill="#ffffff" stroke="${pal.ring}" stroke-width="8" />
  <circle cx="128" cy="128" r="106" fill="url(#bg-${gov.id})" />
  <g clip-path="url(#clip-${gov.id})">
    <circle cx="192" cy="64" r="32" fill="#ffffff" fill-opacity="0.55" />
    <path d="M 16 178 Q 76 154 134 176 T 242 170 L 242 246 L 16 246 Z" fill="${pal.wave}" fill-opacity="0.85" />
    <path d="M 16 198 Q 92 182 158 198 T 242 192 L 242 246 L 16 246 Z" fill="${pal.ring}" fill-opacity="0.16" />
  </g>
  <circle cx="128" cy="128" r="100" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-opacity="0.7" stroke-dasharray="6 6" />
  <svg x="52" y="50" width="152" height="152" viewBox="0 0 ${iconW} ${iconH}">
    ${iconData.body}
  </svg>
</svg>`;

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 256 } });
  const pngBytes = resvg.render().asPng();
  fs.writeFileSync(path.join(TMP_PNG_DIR, `${gov.id}.png`), pngBytes);
}

// Convert all 27 PNGs to optimized 256x256 RGBA WebP via Python Pillow
const pyExe = path.join(ROOT, '.venv', 'Scripts', 'python.exe');
execFileSync(pyExe, [
  '-c',
  `
from pathlib import Path
from PIL import Image

src = Path(r"${TMP_PNG_DIR}")
dst = Path(r"${OUT_DIR}")
total = 0
for png in sorted(src.glob("EG-*.png")):
    out = dst / (png.stem + ".webp")
    im = Image.open(png).convert("RGBA")
    im.save(out, "WEBP", quality=90, method=6)
    sz = out.stat().st_size
    assert sz > 500, f"{out} too small: {sz}"
    total += sz
print(f"[ok] Converted 27 landmark badges to 256x256 WebP (total {total/1024:.1f} KB)")
`,
], { stdio: 'inherit' });
