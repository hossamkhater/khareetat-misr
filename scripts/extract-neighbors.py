import argparse
import json
import math
import sys
from pathlib import Path
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
PACK_DIR = ROOT / "content" / "egypt"
GEO_PATH = PACK_DIR / "map.geojson"
DATA_PATH = PACK_DIR / "data.json"
AUDIT_MD_PATH = Path(__file__).resolve().parent / "preview" / "neighbor-audit.md"

DEG_TO_KM_APPROX = 104.0  # Rough mid-Egypt scale (~27N) for audit readability


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract polygon adjacency from content/egypt/map.geojson")
    parser.add_argument("--write", action="store_true", help="Write verified neighbors[] into content/egypt/data.json")
    parser.add_argument(
        "--min-shared-deg",
        type=float,
        default=0.002,
        help="Minimum shared boundary length (in degrees) to auto-accept as land border",
    )
    parser.add_argument(
        "--river-gap-deg",
        type=float,
        default=0.005,
        help="Maximum narrow channel/river gap (in degrees) to report as close-proximity candidate",
    )
    args = parser.parse_args()

    if not GEO_PATH.exists():
        print(f"[error] Missing {GEO_PATH}", file=sys.stderr)
        return 1

    with open(GEO_PATH, "r", encoding="utf-8") as f:
        geo = json.load(f)

    features = sorted(geo["features"], key=lambda ft: ft["properties"]["id"])
    geoms = []
    for ft in features:
        props = ft["properties"]
        geom = shape(ft["geometry"]).buffer(0)
        geoms.append((props["id"], props["name_ar"], props["region"], geom))

    neighbors_map: dict[str, list[dict]] = {gid: [] for gid, _, _, _ in geoms}
    flagged_pairs: list[str] = []

    for i in range(len(geoms)):
        id_a, name_a, _, geom_a = geoms[i]
        for j in range(i + 1, len(geoms)):
            id_b, name_b, _, geom_b = geoms[j]

            # Quick bbox reject
            ax1, ay1, ax2, ay2 = geom_a.bounds
            bx1, by1, bx2, by2 = geom_b.bounds
            pad = args.river_gap_deg + 0.01
            if ax2 + pad < bx1 or bx2 + pad < ax1 or ay2 + pad < by1 or by2 + pad < ay1:
                continue

            dist = geom_a.distance(geom_b)
            if dist > args.river_gap_deg:
                continue

            if dist == 0:
                inter = geom_a.boundary.intersection(geom_b.boundary)
                shared_len = inter.length
                if shared_len >= args.min_shared_deg:
                    status = "shared_border"
                    neighbors_map[id_a].append({"id": id_b, "name_ar": name_b, "len_deg": shared_len, "status": status})
                    neighbors_map[id_b].append({"id": id_a, "name_ar": name_a, "len_deg": shared_len, "status": status})
                else:
                    flagged_pairs.append(
                        f"- **تلامس نقطي/حد صغير جداً**: `{id_a}` ({name_a}) ↔ `{id_b}` ({name_b}) — طول مشترك ~{shared_len * DEG_TO_KM_APPROX:.2f} كم (مستبعد تلقائياً)"
                    )
            else:
                flagged_pairs.append(
                    f"- **تقارب ضيق (فجوة مائية/نيلية محتملة)**: `{id_a}` ({name_a}) ↔ `{id_b}` ({name_b}) — مسافة ~{dist * DEG_TO_KM_APPROX:.2f} كم"
                )

    AUDIT_MD_PATH.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# جدول تدقيق الجوار الجغرافي لمحافظات مصر (27 محافظة)",
        "",
        f"تم استخراج العلاقات آلياً من `content/egypt/map.geojson` باستخدام Shapely (الحد الأدنى للحد المشترك: `{args.min_shared_deg}°` ≈ {args.min_shared_deg * DEG_TO_KM_APPROX:.2f} كم).",
        "",
        "| الكود | المحافظة | الإقليم | عدد الجيران | المحافظات المجاورة (الاسم + الكود) |",
        "| :--- | :--- | :--- | :---: | :--- |",
    ]

    for gid, name_ar, region, _ in geoms:
        n_list = sorted(neighbors_map[gid], key=lambda x: x["id"])
        n_str = "، ".join(
            f"{item['name_ar']} (`{item['id']}` · ~{item['len_deg'] * DEG_TO_KM_APPROX:.0f} كم)"
            for item in n_list
        )
        lines.append(f"| `{gid}` | {name_ar} | `{region}` | {len(n_list)} | {n_str} |")

    if flagged_pairs:
        lines.extend(["", "## حالات حدودية مرصودة للمراجعة", *flagged_pairs])

    AUDIT_MD_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[ok] Wrote Arabic neighbor audit table -> {AUDIT_MD_PATH}")

    # Verify symmetry
    for gid, _, _, _ in geoms:
        for item in neighbors_map[gid]:
            other_ids = {x["id"] for x in neighbors_map[item["id"]]}
            assert gid in other_ids, f"Asymmetry: {gid} -> {item['id']}"

    if args.write:
        if not DATA_PATH.exists():
            print(f"[error] Cannot --write: {DATA_PATH} does not exist yet.", file=sys.stderr)
            return 1
        with open(DATA_PATH, "r", encoding="utf-8") as f:
            dataset = json.load(f)
        for gov in dataset["governorates"]:
            n_ids = sorted(x["id"] for x in neighbors_map[gov["id"]])
            gov["neighbors"] = n_ids
        with open(DATA_PATH, "w", encoding="utf-8") as f:
            json.dump(dataset, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"[ok] Updated neighbors[] in {DATA_PATH}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
