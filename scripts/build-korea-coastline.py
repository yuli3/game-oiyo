#!/usr/bin/env python3
"""Natural Earth 1:10m(공공 도메인) 국가 경계로 지진파 시뮬레이터 지도 자료를 만든다.

  pip install shapely
  curl -fLO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson
  python3 scripts/build-korea-coastline.py ne_10m_admin_0_countries.geojson
"""
import json
import sys
from pathlib import Path

from shapely.geometry import box, shape

OUT = Path(__file__).resolve().parent.parent / "src/lib/games/korea-coastline.ts"
VIEW = (119.0, 28.5, 138.0, 43.5)  # 텍스처 범위보다 조금 넓게 잘라 테두리가 화면에 안 보이게 한다


def rings(countries, names, tolerance, min_area):
    out = []
    for f in countries["features"]:
        if f["properties"]["ADMIN"] not in names:
            continue
        geom = shape(f["geometry"]).intersection(box(*VIEW))
        for poly in getattr(geom, "geoms", [geom]):
            if poly.geom_type != "Polygon" or poly.area < min_area:
                continue
            ring = poly.simplify(tolerance).exterior.coords
            flat = [f"{round(v, 3):g}" for p in ring for v in p]
            out.append(f'  "{" ".join(flat)}",')
    return out


countries = json.load(open(sys.argv[1], encoding="utf-8"))
south = rings(countries, {"South Korea"}, 0.005, 0)
near = rings(countries, {"North Korea", "Japan", "China", "Russia"}, 0.02, 0.004)
OUT.write_text(
    "// 자동 생성: scripts/build-korea-coastline.py. 손으로 고치지 않는다.\n"
    "// 자료: Natural Earth 1:10m Admin 0 Countries (public domain), https://www.naturalearthdata.com/\n"
    "// 고리 하나가 문자열 하나이고 값은 \"경도 위도 경도 위도 …\" 순서다.\n\n"
    "export const SOUTH_KOREA_RINGS: readonly string[] = [\n" + "\n".join(south) + "\n];\n\n"
    "export const NEIGHBOR_RINGS: readonly string[] = [\n" + "\n".join(near) + "\n];\n",
    encoding="utf-8",
)
print(len(south), len(near), OUT.stat().st_size)
