import json
import sys
import time
from pathlib import Path
import requests
from shapely.geometry import mapping, shape

RAW_DIR = Path(__file__).resolve().parent / ".tmp-raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)
OUT_PATH = RAW_DIR / "osm_egypt_27.geojson"

QUERIES = [
    ("EG-01", "الإسكندرية", "Alexandria Governorate, Egypt"),
    ("EG-02", "البحيرة", "Beheira Governorate, Egypt"),
    ("EG-03", "كفر الشيخ", "Kafr El-Sheikh Governorate, Egypt"),
    ("EG-04", "الغربية", "Gharbia Governorate, Egypt"),
    ("EG-05", "الدقهلية", "Dakahlia Governorate, Egypt"),
    ("EG-06", "دمياط", "Damietta Governorate, Egypt"),
    ("EG-07", "الشرقية", "Sharqia Governorate, Egypt"),
    ("EG-08", "المنوفية", "Monufia Governorate, Egypt"),
    ("EG-09", "بورسعيد", "Port Said Governorate, Egypt"),
    ("EG-10", "الإسماعيلية", "Ismailia Governorate, Egypt"),
    ("EG-11", "السويس", "Suez Governorate, Egypt"),
    ("EG-12", "شمال سيناء", "North Sinai Governorate, Egypt"),
    ("EG-13", "جنوب سيناء", "South Sinai Governorate, Egypt"),
    ("EG-14", "القاهرة", "Cairo Governorate, Egypt"),
    ("EG-15", "الجيزة", "Giza Governorate, Egypt"),
    ("EG-16", "القليوبية", "Qalyubia Governorate, Egypt"),
    ("EG-17", "الفيوم", "Faiyum Governorate, Egypt"),
    ("EG-18", "بني سويف", "Beni Suef Governorate, Egypt"),
    ("EG-19", "المنيا", "Minya Governorate, Egypt"),
    ("EG-20", "أسيوط", "Asyut Governorate, Egypt"),
    ("EG-21", "سوهاج", "Sohag Governorate, Egypt"),
    ("EG-22", "قنا", "Qena Governorate, Egypt"),
    ("EG-23", "الأقصر", "Luxor Governorate, Egypt"),
    ("EG-24", "أسوان", "Aswan Governorate, Egypt"),
    ("EG-25", "مطروح", "Matrouh Governorate, Egypt"),
    ("EG-26", "الوادي الجديد", "New Valley Governorate, Egypt"),
    ("EG-27", "البحر الأحمر", "Red Sea Governorate, Egypt"),
]


def main() -> int:
    existing = {}
    if OUT_PATH.exists():
        with open(OUT_PATH, "r", encoding="utf-8") as f:
            for ft in json.load(f).get("features", []):
                existing[ft["properties"]["id"]] = ft

    features = []
    for gid, name_ar, query in QUERIES:
        if gid in existing:
            features.append(existing[gid])
            print(f"[cache] {gid} {name_ar}")
            continue
        r = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": query,
                "format": "json",
                "polygon_geojson": 1,
                "limit": 3,
                "featuretype": "state",
            },
            headers={"User-Agent": "KhareetatMisrEduGame/1.0"},
            timeout=30,
        )
        r.raise_for_status()
        results = r.json()
        picked = None
        for item in results:
            if item.get("osm_type") == "relation" and item.get("geojson", {}).get("type") in ("Polygon", "MultiPolygon"):
                picked = item
                break
        if not picked and results:
            for item in results:
                if item.get("geojson", {}).get("type") in ("Polygon", "MultiPolygon"):
                    picked = item
                    break
        if not picked:
            raise RuntimeError(f"Failed to fetch polygon for {gid} ({query}): {results}")

        geom = shape(picked["geojson"]).buffer(0)
        print(
            f"[ok] {gid} {name_ar} | osm_id={picked.get('osm_id')} | type={geom.geom_type} | "
            f"bounds={[round(x, 3) for x in geom.bounds]} | area={geom.area:.4f}"
        )
        features.append({
            "type": "Feature",
            "properties": {
                "id": gid,
                "name_ar": name_ar,
                "osm_id": picked.get("osm_id"),
                "display_name": picked.get("display_name"),
            },
            "geometry": mapping(geom),
        })
        with open(OUT_PATH, "w", encoding="utf-8") as f:
            json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False)
        time.sleep(1.1)

    print(f"\nSaved {len(features)} OSM governorate polygons -> {OUT_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
