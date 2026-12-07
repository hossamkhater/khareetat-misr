import json
import subprocess
import sys
from pathlib import Path
from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
RAW_OSM_PATH = Path(__file__).resolve().parent / ".tmp-raw" / "osm_egypt_27.geojson"
RAW_GB_PATH = Path(__file__).resolve().parent / ".tmp-raw" / "geoBoundaries-EGY-ADM1.geojson"
TMP_MERGED_PATH = Path(__file__).resolve().parent / ".tmp-raw" / "egypt-verified-pre-simplify.geojson"
OUT_GEO_PATH = ROOT / "content" / "egypt" / "map.geojson"

# Locked deterministic mapping table (EG-01 .. EG-27) ordered cleanly by region
GOVERNORATE_REGISTRY = [
    ("EG-01", "EG-ALX", "الإسكندرية", "Alexandria", "delta"),
    ("EG-02", "EG-BH", "البحيرة", "Beheira", "delta"),
    ("EG-03", "EG-KFS", "كفر الشيخ", "Kafr El-Sheikh", "delta"),
    ("EG-04", "EG-GH", "الغربية", "Gharbia", "delta"),
    ("EG-05", "EG-DK", "الدقهلية", "Dakahlia", "delta"),
    ("EG-06", "EG-DT", "دمياط", "Damietta", "delta"),
    ("EG-07", "EG-SHR", "الشرقية", "Sharqia", "delta"),
    ("EG-08", "EG-MNF", "المنوفية", "Menoufia", "delta"),
    ("EG-09", "EG-PTS", "بورسعيد", "Port Said", "canal_sinai"),
    ("EG-10", "EG-IS", "الإسماعيلية", "Ismailia", "canal_sinai"),
    ("EG-11", "EG-SUZ", "السويس", "Suez", "canal_sinai"),
    ("EG-12", "EG-SIN", "شمال سيناء", "North Sinai", "canal_sinai"),
    ("EG-13", "EG-JS", "جنوب سيناء", "South Sinai", "canal_sinai"),
    ("EG-14", "EG-C", "القاهرة", "Cairo", "greater_cairo"),
    ("EG-15", "EG-GZ", "الجيزة", "Giza", "greater_cairo"),
    ("EG-16", "EG-KB", "القليوبية", "Qalyubia", "greater_cairo"),
    ("EG-17", "EG-FYM", "الفيوم", "Faiyum", "greater_cairo"),
    ("EG-18", "EG-BNS", "بني سويف", "Beni Suef", "upper_egypt"),
    ("EG-19", "EG-MN", "المنيا", "Minya", "upper_egypt"),
    ("EG-20", "EG-AST", "أسيوط", "Asyut", "upper_egypt"),
    ("EG-21", "EG-SHG", "سوهاج", "Sohag", "upper_egypt"),
    ("EG-22", "EG-KN", "قنا", "Qena", "upper_egypt"),
    ("EG-23", "EG-LX", "الأقصر", "Luxor", "upper_egypt"),
    ("EG-24", "EG-ASN", "أسوان", "Aswan", "upper_egypt"),
    ("EG-25", "EG-MT", "مطروح", "Matrouh", "frontier"),
    ("EG-26", "EG-WAD", "الوادي الجديد", "New Valley", "frontier"),
    ("EG-27", "EG-BA", "البحر الأحمر", "Red Sea", "frontier"),
]


def enforce_southern_22n(aswan_geom, red_sea_geom, new_valley_geom):
    """
    Ensures Egypt's entire southern border strictly follows 22.0°N from 25°E to the Red Sea coast,
    with zero Bir Tawil protrusion south of 22°N and Halayeb & Shalateen inside Red Sea.
    """
    clip_box = box(24.0, 22.0, 38.0, 32.5)
    aswan = aswan_geom.intersection(clip_box).buffer(0)
    red_sea = red_sea_geom.intersection(clip_box).buffer(0)
    new_valley = new_valley_geom.intersection(clip_box).buffer(0)

    # Fill the narrow Wadi Halfa concave notch in Aswan up to straight 22.0°N
    notch_box = box(31.30, 22.0, 31.53, 22.24)
    diff = notch_box.difference(aswan)
    parts = [diff] if diff.geom_type == "Polygon" else list(diff.geoms)
    for part in parts:
        minx, miny, maxx, maxy = part.bounds
        if minx > 31.31 and maxx < 31.52 and abs(miny - 22.0) < 1e-4:
            print(f"[fix] Filled Aswan Wadi Halfa notch along 22.0N: bounds=({minx:.4f}, {miny:.4f}, {maxx:.4f}, {maxy:.4f})")
            aswan = unary_union([aswan, part]).buffer(0)

    # Fill any tiny micro-gap between OSM Red Sea southern edge and straight 22.0°N (east of Aswan to Halayeb coast)
    rs_south_box = box(33.4, 22.0, 36.88, 22.03)
    rs_diff = rs_south_box.difference(unary_union([aswan, red_sea]))
    rs_parts = [rs_diff] if rs_diff.geom_type == "Polygon" else list(rs_diff.geoms)
    for part in rs_parts:
        minx, miny, maxx, maxy = part.bounds
        if minx >= 33.4 and maxx < 36.87 and abs(miny - 22.0) < 1e-4 and part.area < 0.005:
            print(f"[fix] Snapped Red Sea micro-sliver to straight 22.0N: bounds=({minx:.4f}, {miny:.4f}, {maxx:.4f}, {maxy:.4f})")
            red_sea = unary_union([red_sea, part]).buffer(0)

    return aswan, red_sea, new_valley


def main() -> int:
    if not RAW_OSM_PATH.exists() or not RAW_GB_PATH.exists():
        print("[error] Missing raw OSM or geoBoundaries files in scripts/.tmp-raw/", file=sys.stderr)
        return 1

    with open(RAW_OSM_PATH, "r", encoding="utf-8") as f:
        osm = json.load(f)
    with open(RAW_GB_PATH, "r", encoding="utf-8") as f:
        gb = json.load(f)

    # Build crisp land-only mask from geoBoundaries (excludes OSM territorial sea buffers)
    gb_geoms = [shape(ft["geometry"]).buffer(0) for ft in gb["features"]]
    land_mask = unary_union(gb_geoms).intersection(box(24.0, 22.0, 38.0, 32.5)).buffer(0)

    osm_by_id = {}
    for ft in osm["features"]:
        gid = ft["properties"]["id"]
        g = shape(ft["geometry"]).buffer(0).intersection(land_mask).buffer(0)
        osm_by_id[gid] = g

    # Enforce strict straight 22.0N southern boundary across EG-24, EG-27, EG-26
    osm_by_id["EG-24"], osm_by_id["EG-27"], osm_by_id["EG-26"] = enforce_southern_22n(
        osm_by_id["EG-24"],
        osm_by_id["EG-27"],
        osm_by_id["EG-26"],
    )

    # Verify zero mutual overlaps pre-simplification
    ids = [r[0] for r in GOVERNORATE_REGISTRY]
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            ov = osm_by_id[ids[i]].intersection(osm_by_id[ids[j]]).area
            if ov > 1e-6:
                print(f"[fix] Removing micro-overlap {ids[i]} vs {ids[j]} ({ov:.6f})")
                osm_by_id[ids[j]] = osm_by_id[ids[j]].difference(osm_by_id[ids[i]]).buffer(0)

    pre_features = []
    for gid, iso_code, name_ar, name_en, region in GOVERNORATE_REGISTRY:
        pre_features.append({
            "type": "Feature",
            "properties": {
                "id": gid,
                "iso_like_code": iso_code,
                "name_ar": name_ar,
                "name_en": name_en,
                "region": region,
            },
            "geometry": mapping(osm_by_id[gid]),
        })

    TMP_MERGED_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(TMP_MERGED_PATH, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": pre_features}, f, ensure_ascii=False)

    # Topology-preserving simplification via Node topojson-simplify
    OUT_GEO_PATH.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["node", str(Path(__file__).resolve().parent / "simplify-topo.mjs"), str(TMP_MERGED_PATH), str(OUT_GEO_PATH), "2.5e-6"],
        check=True,
    )

    # Re-verify final simplified GeoJSON
    with open(OUT_GEO_PATH, "r", encoding="utf-8") as f:
        final_geo = json.load(f)

    feats = final_geo.get("features", [])
    assert len(feats) == 27, f"Expected 27 features, got {len(feats)}"

    all_geoms = []
    bounds_by_id = {}
    for ft in feats:
        p = ft["properties"]
        g = shape(ft["geometry"]).buffer(0)
        assert not g.is_empty, f"{p['id']} geometry is empty!"
        minx, miny, maxx, maxy = g.bounds
        assert miny >= 21.999, f"{p['id']} dips below 22N: {miny}"
        all_geoms.append(g)
        bounds_by_id[p["id"]] = [round(minx, 4), round(miny, 4), round(maxx, 4), round(maxy, 4)]

    # Verify Qena-Luxor-Aswan ordering and southern bounds
    assert abs(bounds_by_id["EG-27"][1] - 22.0) < 0.002 and bounds_by_id["EG-27"][2] > 36.8
    assert abs(bounds_by_id["EG-24"][1] - 22.0) < 0.002
    assert abs(bounds_by_id["EG-26"][1] - 22.0) < 0.002

    # Check Qena does NOT touch Aswan, and Luxor touches BOTH Qena and Aswan
    g_qena = shape(next(f for f in feats if f["properties"]["id"] == "EG-22")["geometry"]).buffer(0)
    g_luxor = shape(next(f for f in feats if f["properties"]["id"] == "EG-23")["geometry"]).buffer(0)
    g_aswan = shape(next(f for f in feats if f["properties"]["id"] == "EG-24")["geometry"]).buffer(0)
    assert g_qena.boundary.intersection(g_aswan.boundary).length < 0.001, "Qena must NOT border Aswan!"
    assert g_luxor.boundary.intersection(g_qena.boundary).length > 0.1, "Luxor must border Qena!"
    assert g_luxor.boundary.intersection(g_aswan.boundary).length > 0.1, "Luxor must border Aswan!"

    union_all = unary_union(all_geoms)
    main_land = max(list(union_all.geoms) if union_all.geom_type == "MultiPolygon" else [union_all], key=lambda x: x.area)
    print(f"[verify] Final polygon count: {len(feats)}")
    print(f"[verify] Mainland union interior holes (slivers): {len(main_land.interiors)}")
    print(f"[verify] Qena  (EG-22) bounds: {bounds_by_id['EG-22']}")
    print(f"[verify] Luxor (EG-23) bounds: {bounds_by_id['EG-23']}")
    print(f"[verify] Aswan (EG-24) bounds: {bounds_by_id['EG-24']}")
    print(f"[verify] RedSea(EG-27) bounds: {bounds_by_id['EG-27']}")
    print(f"[verify] Final map.geojson size: {OUT_GEO_PATH.stat().st_size / 1024:.1f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
