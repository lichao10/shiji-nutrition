"""Append the TFDA dataset 8543 to the bundled USDA catalog (build-time OpenCC)."""
import csv
import io
import json
import re
import sys
import zipfile
from pathlib import Path
from opencc import OpenCC

converter = OpenCC("t2s")
fields = {"熱量": ("kcal", "kcal"), "粗蛋白": ("protein", "g"),
          "粗脂肪": ("fat", "g"), "總碳水化合物": ("carb", "g")}
records = {}
with zipfile.ZipFile(sys.argv[1]) as archive:
    stream = io.TextIOWrapper(archive.open(archive.namelist()[0]), encoding="utf-8-sig")
    for row in csv.DictReader(stream):
        item = fields.get(row["分析項"])
        if not item or row["含量單位"] != item[1]:
            continue
        try:
            value = float(row["每100克含量"].strip())
        except ValueError:
            continue
        if value < 0:
            continue
        code = row["整合編號"]
        if code not in records:
            name = converter.convert(row["樣品名稱"])
            alias = converter.convert(row["俗名"]).replace(",", " ")
            detail = converter.convert(row["內容物描述"])
            weight = re.fullmatch(r"([0-9.]+)克", row["每單位重"].strip())
            grams = float(weight.group(1)) if weight else 0
            records[code] = dict(id="tfnd-"+code, name=name, alias=alias+" "+row["樣品名稱"],
                                 desc=detail, source="TFDA 食品营养成分 · "+code,
                                 amount=100, unit="g", units={"样本份": grams} if grams else {}, n={})
        records[code]["n"][item[0]] = value
foods = [r for r in records.values() if len(r["n"]) == 4]
path = Path(__file__).resolve().parents[1]/"assets"/"foods.json"
catalog = [r for r in json.loads(path.read_text(encoding="utf8")) if not r["id"].startswith("tfnd-")]
catalog.extend(sorted(foods,key=lambda r:r["name"]))
path.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",",":")), encoding="utf8")
print(len(foods), "TFDA foods,", len(catalog), "total")