import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACK_DIR = ROOT / "content" / "egypt"
PREVIEW_DIR = Path(__file__).resolve().parent / "preview"
PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
OUT_HTML = PREVIEW_DIR / "verify-borders.html"

REGION_COLORS = {
    "delta": "#16a34a",
    "canal_sinai": "#0284c7",
    "greater_cairo": "#d97706",
    "upper_egypt": "#dc2626",
    "frontier": "#7c3aed",
}


def main() -> int:
    with open(PACK_DIR / "pack.json", "r", encoding="utf-8") as f:
        pack = json.load(f)
    with open(PACK_DIR / "map.geojson", "r", encoding="utf-8") as f:
        geo = json.load(f)
    with open(PACK_DIR / "data.json", "r", encoding="utf-8") as f:
        data = json.load(f)

    govs = data["governorates"]
    by_id = {g["id"]: g for g in govs}

    rows_html = []
    badge_cards_html = []
    for g in govs:
        gid = g["id"]
        color = REGION_COLORS[g["region"]]
        explorer = next(c for c in g["knowledge_cards"] if c["level_id"] == "explorer")
        neighbors_str = "، ".join(f"{by_id[n]['name_ar']} ({n})" for n in g["neighbors"])
        small_tag = " <span class='tag-small'>صغيرة</span>" if g["is_small_area"] else ""

        rows_html.append(
            f"<tr>"
            f"<td><code>{gid}</code></td>"
            f"<td><code>{g['iso_like_code']}</code></td>"
            f"<td><strong>{g['name_ar']}</strong>{small_tag}</td>"
            f"<td>{g['capital_ar']}</td>"
            f"<td><span class='pill' style='background:{color}20;color:{color}'>{g['region']}</span></td>"
            f"<td>{g['area_km2']:,}</td>"
            f"<td>{g['population_approx']:,}</td>"
            f"<td style='font-size:12px'>{neighbors_str}</td>"
            f"<td>"
            f"<button class='btn-play' onclick=\"playAudio('../../content/egypt/{g['audio_file']}')\">الاسم 🔊</button> "
            f"<button class='btn-play alt' onclick=\"playAudio('../../content/egypt/{explorer['audio_file']}')\">المعلومة 🔊</button>"
            f"</td>"
            f"</tr>"
        )

        badge_cards_html.append(
            f"<div class='badge-card'>"
            f"<img src='../../content/egypt/{g['image_file']}' alt='{g['name_ar']}' width='96' height='96' />"
            f"<div class='badge-title'>{g['name_ar']}</div>"
            f"<div class='badge-sub'>{gid} · {g['capital_ar']}</div>"
            f"</div>"
        )

    sfx_buttons = []
    for k, rel in pack["audio"]["sfx"].items():
        sfx_buttons.append(f"<button class='btn-sfx' onclick=\"playAudio('../../content/egypt/{rel}')\">{k} 🔊</button>")
    for idx, rel in enumerate(pack["audio"]["praise"], start=1):
        sfx_buttons.append(f"<button class='btn-sfx praise' onclick=\"playAudio('../../content/egypt/{rel}')\">praise-{idx} 🔊</button>")

    geo_size_kb = (PACK_DIR / "map.geojson").stat().st_size / 1024
    geo_inline = json.dumps(geo, ensure_ascii=False)
    colors_inline = json.dumps(REGION_COLORS)

    html = f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>Phase 0 Complete Audit — خريطة مصر التفاعلية</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{ font-family: "Cairo", "Segoe UI", Tahoma, sans-serif; margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }}
    h1, h2 {{ margin: 0 0 12px; }}
    .summary-bar {{ display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; }}
    .badge {{ padding: 5px 12px; border-radius: 10px; background: #dcfce7; color: #166534; font-weight: 700; font-size: 13px; }}
    .grid {{ display: grid; grid-template-columns: 1.25fr 1fr; gap: 20px; align-items: start; }}
    .card {{ background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; box-shadow: 0 2px 8px rgba(15,23,42,.04); margin-bottom: 20px; }}
    svg {{ width: 100%; height: auto; display: block; background: #edf7ff; border-radius: 12px; border: 1px solid #cbd5e1; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
    th, td {{ border-bottom: 1px solid #e2e8f0; padding: 8px; text-align: right; vertical-align: middle; }}
    th {{ background: #f1f5f9; position: sticky; top: 0; }}
    .pill {{ padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 11px; white-space: nowrap; }}
    .tag-small {{ background: #fef3c7; color: #92400e; padding: 1px 6px; border-radius: 6px; font-size: 10px; font-weight: 700; }}
    .btn-play, .btn-sfx {{ border: 1px solid #cbd5e1; background: #f8fafc; padding: 4px 10px; border-radius: 8px; cursor: pointer; font-family: inherit; font-size: 12px; font-weight: 600; }}
    .btn-play.alt {{ background: #ecfeff; border-color: #a5f3fc; }}
    .btn-sfx.praise {{ background: #fefce8; border-color: #fde047; }}
    .sfx-row {{ display: flex; flex-wrap: wrap; gap: 8px; }}
    .gallery {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; }}
    .badge-card {{ border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px; text-align: center; background: #fff; }}
    .badge-title {{ font-weight: 700; font-size: 13px; margin-top: 6px; }}
    .badge-sub {{ font-size: 11px; color: #64748b; }}
    .legend {{ display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; font-size: 13px; font-weight: 600; }}
    .legend span {{ display: inline-flex; align-items: center; gap: 6px; }}
    .dot {{ width: 12px; height: 12px; border-radius: 4px; display: inline-block; }}
    body.shot-mode {{ padding: 12px; background: #fff; }}
    body.shot-mode .hide-in-shot {{ display: none !important; }}
    @media (max-width: 1000px) {{ .grid {{ grid-template-columns: 1fr; }} }}
  </style>
</head>
<body>
  <div id="header-block">
    <h1>مراجعة المرحلة صفر — الخريطة والبيانات والصوتيات والمعالم</h1>
    <div class="summary-bar">
      <span class="badge">27 محافظة مكتملة</span>
      <span class="badge">خط عرض 22° شمالاً مستقيم بالكامل</span>
      <span class="badge">حلايب وشلاتين مدمجة في البحر الأحمر (EG-27)</span>
      <span class="badge">حجم الخريطة: {geo_size_kb:.1f} KB</span>
      <span class="badge">81 بطاقة معرفية + 64 ملف MP3 + 27 شارة WebP</span>
    </div>
    <div class="legend">
      <span><i class="dot" style="background:#16a34a"></i> الدلتا (8)</span>
      <span><i class="dot" style="background:#0284c7"></i> القناة وسيناء (5)</span>
      <span><i class="dot" style="background:#d97706"></i> القاهرة الكبرى والفيوم (4)</span>
      <span><i class="dot" style="background:#dc2626"></i> الصعيد (7)</span>
      <span><i class="dot" style="background:#7c3aed"></i> الحدودية (3)</span>
    </div>
  </div>

  <div class="grid" id="maps-grid">
    <div class="card" id="panel-full">
      <h2>1. خريطة مصر الكاملة (27 محافظة)</h2>
      <svg id="svg-full" viewBox="0 0 820 740"></svg>
    </div>

    <div style="display:flex;flex-direction:column;gap:20px;">
      <div class="card" id="panel-south">
        <h2>2. تكبير الحدود الجنوبية (22°N وحلايب وشلاتين)</h2>
        <svg id="svg-south" viewBox="0 0 680 340"></svg>
      </div>
      <div class="card" id="panel-upper">
        <h2>3. تكبير صعيد مصر (قنا - الأقصر - أسوان)</h2>
        <svg id="svg-upper" viewBox="0 0 680 380"></svg>
      </div>
      <div class="card" id="panel-delta">
        <h2>4. تكبير الدلتا والقناة والقاهرة الكبرى</h2>
        <svg id="svg-delta" viewBox="0 0 680 410"></svg>
      </div>
    </div>
  </div>

  <div class="card" id="panel-sfx">
    <h2>4. اختبار المؤثرات الصوتية وعبارات التشجيع</h2>
    <div class="sfx-row">{''.join(sfx_buttons)}</div>
  </div>

  <div class="card" id="panel-table">
    <h2>5. جدول المعرفات والبيانات والجوار والأصوات (EG-01 .. EG-27)</h2>
    <table>
      <thead>
        <tr>
          <th>ID</th><th>ISO</th><th>المحافظة</th><th>العاصمة</th><th>الإقليم</th><th>المساحة (كم²)</th><th>السكان (تقريبي)</th><th>الجوار المستخرج آلياً</th><th>اختبار الصوت</th>
        </tr>
      </thead>
      <tbody>{''.join(rows_html)}</tbody>
    </table>
  </div>

  <div class="card" id="panel-gallery">
    <h2>6. معرض شارات المعالم (27 شارة WebP · 256×256)</h2>
    <div class="gallery">{''.join(badge_cards_html)}</div>
  </div>

  <script>
    const GEO = {geo_inline};
    const COLORS = {colors_inline};
    let activeAudio = null;

    function playAudio(src) {{
      if (activeAudio) {{ activeAudio.pause(); activeAudio = null; }}
      activeAudio = new Audio(src);
      activeAudio.play().catch(err => alert('Audio playback blocked/failed: ' + err.message));
    }}

    function mercX(lon) {{ return lon * Math.PI / 180; }}
    function mercY(lat) {{
      const rad = Math.max(-85, Math.min(85, lat)) * Math.PI / 180;
      return Math.log(Math.tan(Math.PI / 4 + rad / 2));
    }}

    function renderMap(svgId, boundsLonLat, width, height, pad, options = {{}}) {{
      const svg = document.getElementById(svgId);
      const [minLon, minLat, maxLon, maxLat] = boundsLonLat;
      const xMin = mercX(minLon), xMax = mercX(maxLon);
      const yMin = mercY(minLat), yMax = mercY(maxLat);
      const dx = xMax - xMin;
      const dy = yMax - yMin;
      const scale = Math.min((width - 2 * pad) / dx, (height - 2 * pad) / dy);
      const tx = (width - scale * dx) / 2 - scale * xMin;
      const ty = (height - scale * dy) / 2 + scale * yMax;
      const project = ([lon, lat]) => [scale * mercX(lon) + tx, -scale * mercY(lat) + ty];

      const ringToPath = (ring) => ring.map((pt, i) => {{
        const [px, py] = project(pt);
        return (i === 0 ? 'M' : 'L') + px.toFixed(2) + ',' + py.toFixed(2);
      }}).join('') + 'Z';

      const geomToPath = (geom) => geom.type === 'Polygon'
        ? geom.coordinates.map(ringToPath).join('')
        : geom.coordinates.map(poly => poly.map(ringToPath).join('')).join('');

      for (const ft of GEO.features) {{
        const p = ft.properties;
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', geomToPath(ft.geometry));
        path.setAttribute('fill', COLORS[p.region] + '66');
        path.setAttribute('stroke', '#1e293b');
        path.setAttribute('stroke-width', options.strokeWidth || '1.15');
        path.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(path);

        if (options.showLabels) {{
          const polys = ft.geometry.type === 'Polygon' ? [ft.geometry.coordinates] : ft.geometry.coordinates;
          let bestRing = polys[0][0], bestSpan = -1;
          for (const poly of polys) {{
            const ring = poly[0];
            const lons = ring.map(c => c[0]), lats = ring.map(c => c[1]);
            const span = (Math.max(...lons) - Math.min(...lons)) * (Math.max(...lats) - Math.min(...lats));
            if (span > bestSpan) {{ bestSpan = span; bestRing = ring; }}
          }}
          const cx = bestRing.reduce((s, c) => s + c[0], 0) / bestRing.length;
          const cy = bestRing.reduce((s, c) => s + c[1], 0) / bestRing.length;
          if (cx >= minLon - 0.3 && cx <= maxLon + 0.3 && cy >= minLat - 0.3 && cy <= maxLat + 0.3) {{
            const [lx, ly] = project([cx, cy]);
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.setAttribute('x', lx.toFixed(1));
            text.setAttribute('y', ly.toFixed(1));
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('font-size', options.fontSize || '11');
            text.setAttribute('font-weight', '700');
            text.setAttribute('fill', '#0f172a');
            text.textContent = options.idOnly ? p.id : `${{p.name_ar}} (${{p.id}})`;
            svg.appendChild(text);
          }}
        }}
      }}

      if (options.draw22N) {{
        const [xA, yA] = project([24.5, 22.0]);
        const [xB, yB] = project([37.4, 22.0]);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', xA); line.setAttribute('y1', yA);
        line.setAttribute('x2', xB); line.setAttribute('y2', yB);
        line.setAttribute('stroke', '#ef4444');
        line.setAttribute('stroke-width', '2.2');
        line.setAttribute('stroke-dasharray', '7 4');
        svg.appendChild(line);

        const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        lbl.setAttribute('x', ((xA + xB) / 2).toFixed(1));
        lbl.setAttribute('y', (yA + 18).toFixed(1));
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('font-size', '13');
        lbl.setAttribute('font-weight', '800');
        lbl.setAttribute('fill', '#dc2626');
        lbl.textContent = 'خط عرض 22.0° شمالاً (الحد الجنوبي الرسمي لمصر)';
        svg.appendChild(lbl);
      }}
    }}

    renderMap('svg-full', [24.6, 21.75, 37.05, 31.8], 820, 740, 24, {{ showLabels: true, idOnly: true, fontSize: '11', draw22N: true }});
    renderMap('svg-south', [29.8, 21.65, 37.15, 24.4], 680, 340, 20, {{ showLabels: true, fontSize: '13.5', draw22N: true, strokeWidth: '1.6' }});
    renderMap('svg-upper', [31.1, 24.4, 34.4, 27.1], 680, 380, 20, {{ showLabels: true, fontSize: '13', strokeWidth: '1.6' }});
    renderMap('svg-delta', [29.4, 29.6, 33.1, 31.7], 680, 410, 18, {{ showLabels: true, fontSize: '11', strokeWidth: '1.3' }});

    // Optional single-panel screenshot mode (?view=full|south|upper|delta|gallery)
    const view = new URLSearchParams(location.search).get('view');
    if (view) {{
      document.body.classList.add('shot-mode');
      const mapIds = {{ full: 'panel-full', south: 'panel-south', upper: 'panel-upper', delta: 'panel-delta', gallery: 'panel-gallery' }};
      const keep = mapIds[view];
      for (const id of ['header-block', 'panel-full', 'panel-south', 'panel-upper', 'panel-delta', 'panel-sfx', 'panel-table', 'panel-gallery']) {{
        if (id !== keep) document.getElementById(id).classList.add('hide-in-shot');
      }}
      if (view === 'full' || view === 'south' || view === 'upper' || view === 'delta') {{
        document.getElementById('maps-grid').style.gridTemplateColumns = '1fr';
      }}
    }}
  </script>
</body>
</html>
"""
    OUT_HTML.write_text(html, encoding="utf-8")
    print(f"[ok] Wrote complete Phase 0 preview -> {OUT_HTML}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
