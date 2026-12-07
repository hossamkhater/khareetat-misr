import json
import os
import sys
import zipfile
from pathlib import Path
import requests
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = Path(__file__).resolve().parent / ".tmp-raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)


def download_file(url: str, dest: Path, timeout: int = 90) -> bool:
    if dest.exists() and dest.stat().st_size > 1000:
        print(f"[cache] Using existing {dest.name} ({dest.stat().st_size:,} bytes)")
        return True
    print(f"[download] Fetching {url} -> {dest.name}")
    try:
        resp = requests.get(url, timeout=timeout, stream=True)
        resp.raise_for_status()
        with open(dest, "wb") as f:
            for chunk in resp.iter_content(chunk_size=65536):
                if chunk:
                    f.write(chunk)
        print(f"[ok] Saved {dest.name} ({dest.stat().st_size:,} bytes)")
        return True
    except Exception as exc:
        print(f"[warn] Failed {url}: {exc}")
        return False


def inspect_geojson(path: Path, label: str) -> None:
    print(f"\n=== Inspecting {label}: {path.name} ===")
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    features = data.get("features", [])
    print(f"Feature count: {len(features)}")
    if not features:
        return
    print(f"Sample property keys: {list(features[0].get('properties', {}).keys())}")
    for idx, feat in enumerate(features):
        props = feat.get("properties", {})
        geom = shape(feat["geometry"])
        minx, miny, maxx, maxy = geom.bounds
        name_candidates = [
            props.get(k)
            for k in (
                "shapeName",
                "ADM1_EN",
                "ADM1_AR",
                "NAME_1",
                "VARNAME_1",
                "ADM1_PCODE",
                "HASC_1",
                "ISO_1",
            )
            if props.get(k)
        ]
        print(
            f"  [{idx+1:02d}] {' | '.join(str(x) for x in name_candidates)} "
            f"bounds=({minx:.3f}, {miny:.3f}, {maxx:.3f}, {maxy:.3f}) area_deg2={geom.area:.4f}"
        )


def fetch_hdx_cod_ab() -> list[Path]:
    saved: list[Path] = []
    api_url = "https://data.humdata.org/api/3/action/package_show?id=cod-ab-egy"
    print(f"[hdx] Querying {api_url}")
    try:
        resp = requests.get(api_url, timeout=30)
        resp.raise_for_status()
        pkg = resp.json()
        resources = pkg.get("result", {}).get("resources", [])
        for res in resources:
            name = (res.get("name") or "").lower()
            fmt = (res.get("format") or "").lower()
            dl_url = res.get("download_url") or res.get("url")
            if not dl_url:
                continue
            if "geojson" in fmt or name.endswith(".geojson") or "geojson" in name:
                if "adm1" in name or "adm" not in name:
                    out = RAW_DIR / f"hdx_{Path(dl_url.split('?')[0]).name}"
                    if download_file(dl_url, out):
                        if out.suffix.lower() == ".zip":
                            with zipfile.ZipFile(out, "r") as zf:
                                for member in zf.namelist():
                                    if member.lower().endswith(".geojson"):
                                        zf.extract(member, RAW_DIR)
                                        saved.append(RAW_DIR / member)
                        else:
                            saved.append(out)
            elif "emf" not in fmt and "csv" not in fmt and ("shp" in fmt or "geojson" in fmt):
                print(f"  [hdx resource] {res.get('name')} ({fmt}): {dl_url}")
    except Exception as exc:
        print(f"[warn] HDX query failed: {exc}")
    return saved


def main() -> int:
    # 1. geoBoundaries current API + pinned release fallback
    gb_path = RAW_DIR / "geoBoundaries-EGY-ADM1.geojson"
    gb_ok = False
    try:
        api = requests.get(
            "https://www.geoboundaries.org/api/current/gbOpen/EGY/ADM1/",
            timeout=30,
        )
        if api.ok:
            dl_url = api.json().get("gjDownloadURL")
            if dl_url:
                gb_ok = download_file(dl_url, gb_path)
    except Exception as exc:
        print(f"[warn] geoBoundaries API check failed: {exc}")

    if not gb_ok:
        gb_ok = download_file(
            "https://github.com/wmgeolab/geoBoundaries/raw/9469f09/releaseData/gbOpen/EGY/ADM1/geoBoundaries-EGY-ADM1.geojson",
            gb_path,
        )

    if gb_ok:
        inspect_geojson(gb_path, "geoBoundaries ADM1")

    # 2. GADM 4.1 ADM1 JSON
    gadm_path = RAW_DIR / "gadm41_EGY_1.json"
    if download_file("https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_EGY_1.json", gadm_path):
        inspect_geojson(gadm_path, "GADM 4.1 ADM1")

    # 3. HDX COD-AB
    hdx_files = fetch_hdx_cod_ab()
    for p in hdx_files:
        if p.exists() and p.suffix.lower() in (".geojson", ".json"):
            inspect_geojson(p, "HDX COD-AB")

    return 0


if __name__ == "__main__":
    sys.exit(main())
