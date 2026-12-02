"""Import Shenzhen Health Commission table F.1, per 100 g edible portion."""
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "assets/foods.json"
source = Path(__file__).with_name("shenzhen-foods.tsv")
foods = json.loads(CATALOG.read_text(encoding="utf-8"))
domestic = []
with source.open(encoding="utf-8", newline="") as stream:
    for group, original, kcal, protein, fat, carb in list(csv.reader(stream, delimiter="\t"))[1:]:
        name = original.replace("(", "（").replace(")", "）").replace("（深圳）", "").removesuffix("（均值）")
        nutrients = dict(zip(("kcal", "protein", "fat", "carb"), map(float, (kcal, protein, fat, carb))))
        assert all(v >= 0 for v in nutrients.values())
        identity = "sz-" + hashlib.sha256(original.encode()).hexdigest()[:14]
        domestic.append(dict(id=identity, name=name, alias=group+" "+original, n=nutrients,
                             amount=100, unit="g", units={}, source="深圳市售食材 · 表 F.1",
                             desc=original+"，每 100 克可食部。"))
assert len({f["id"] for f in domestic}) == len(domestic)
staples = ["米饭（籼米饭）", "鸡蛋", "燕麦片", "酸奶", "水豆腐", "苹果", "大白菜", "燕麦"]
domestic.sort(key=lambda f: staples.index(f["name"]) if f["name"] in staples else len(staples))
foods = domestic + [f for f in foods if not f["id"].startswith("sz-")]
CATALOG.write_text(json.dumps(foods, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(domestic), "Shenzhen samples;", len(foods), "total")
