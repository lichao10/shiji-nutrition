"""Build the offline catalog from the USDA SR Legacy April 2018 CSV archive."""
import csv
import io
import json
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Curated Chinese search names retain the FDC food ID and original description.
NAMES = """
173180 乳清蛋白粉|乳清粉 蛋白粉 健身
173177 分离乳清蛋白粉|蛋白粉 乳清
173181 大豆蛋白粉|蛋白粉
174832 杏仁奶（无糖）|杏仁露 植物奶
171891 意式浓缩咖啡|咖啡 espresso
171890 黑咖啡|美式 咖啡
173227 红茶（无糖）|茶饮 红茶
174924 白吐司|面包 切片
172688 全麦面包|吐司 切片
170379 西兰花（生）|蔬菜 花椰菜
167587 牛奶巧克力|零食
172746 苏打饼干|梳打饼干 零食
167575 香草冰淇淋|冰激凌
170349 肯德基 香脆炸鸡小腿（带皮）|炸鸡 鸡腿 KFC
170745 肯德基 原味炸鸡小腿（带皮）|吮指原味鸡 KFC
170347 肯德基 原味炸鸡翅（带皮）|鸡翅 KFC
170737 肯德基 鸡米花|劲爆鸡米花 KFC
170307 赛百味 俱乐部三明治（白面包）|潜艇堡 subway
169098 鲜橙汁|果汁 饮料
168928 熟意大利面|意面
172470 花生酱（无盐）|抹酱
169756 生白大米|生米 长粒米 大米
169677 原味薯片（含盐）|土豆片 零食
172475 老豆腐（石膏点制）|豆制品 北豆腐
170886 原味低脂酸奶|酸奶 发酵乳
171284 原味全脂酸奶|酸奶 发酵乳
168878 熟白米饭|米饭 白饭 长粒米
169705 干燕麦|燕麦片 麦片
171477 烤鸡胸肉（去皮熟重）|鸡肉 鸡胸
172217 全脂牛奶|纯牛奶 鲜奶
170567 原味巴旦木|杏仁 坚果
170158 烤巴旦木（无盐）|坚果 杏仁
173424 水煮鸡蛋|煮蛋 鸡蛋
173944 香蕉|水果
172409 烤鸭肉（带皮熟重）|鸭腿 烧鸭
171413 橄榄油|食用油
169655 白砂糖|糖
174852 普通可乐|汽水 饮料
170319 麦当劳 麦香鱼|鱼堡 鳕鱼堡
170320 麦当劳 吉士汉堡|芝士汉堡
170717 麦当劳 汉堡包|汉堡
170720 麦当劳 巨无霸|双层汉堡
170721 麦当劳 薯条|麦当劳 小薯 中薯 大薯
173297 麦当劳 麦乐鸡|炸鸡块
173298 麦当劳 脆薯饼|早餐
173305 麦当劳 麦香鸡|鸡肉汉堡
173307 麦当劳 蛋麦满分|早餐
173304 麦当劳 奥利奥麦旋风|冰淇淋
172061 麦当劳 香草甜筒|冰淇淋
172062 麦当劳 草莓圣代|冰淇淋
170727 汉堡王 皇堡（无芝士）|汉堡 牛肉堡
170728 汉堡王 芝士皇堡|汉堡 牛肉堡
170327 汉堡王 薯条|快餐
170771 汉堡王 洋葱圈|小吃
170700 汉堡王 香草奶昔|饮品
167667 炸春卷|外卖 小吃
167668 素炒饭|外卖 炒饭 蛋炒饭
167675 左宗棠鸡|外卖 炸鸡
167676 宫保鸡丁|外卖 宫爆鸡丁
167677 蔬菜捞面|素拌面 外卖
167678 鸡肉炒蔬菜|外卖
167679 陈皮鸡|橙香鸡 橙汁鸡
168072 牛肉炒蔬菜|外卖
168080 虾仁炒蔬菜|外卖
168081 糖醋鸡肉|外卖
168082 咕咾肉|古老肉 糖醋肉 外卖
168083 鸡肉炒面|外卖 鸡丝炒面
168087 芝麻鸡|外卖
"""
names = {int(line.split(" ", 1)[0]): line.split(" ", 1)[1].split("|") for line in NAMES.strip().splitlines()}
archive = zipfile.ZipFile(sys.argv[1])

def rows(table):
    path = next(p for p in archive.namelist() if p.endswith("/" + table + ".csv"))
    return csv.DictReader(io.TextIOWrapper(archive.open(path), encoding="utf-8-sig"))

nutrients = defaultdict(dict)
keys = {"1008": "kcal", "1005": "carb", "1003": "protein", "1004": "fat"}
for row in rows("food_nutrient"):
    key = keys.get(row["nutrient_id"])
    if key and row["amount"]:
        nutrients[int(row["fdc_id"])][key] = float(row["amount"])
units = defaultdict(dict)
translate = {"small serving":"小份","medium serving":"中份","large serving":"大份","serving":"份","cup":"杯","pieces":"块","piece":"块","tbsp":"汤匙","tsp":"茶匙","large":"大个","medium":"中个","small":"小个","oz":"盎司","slice":"片","patty":"块"}
for row in rows("food_portion"):
    fid = int(row["fdc_id"])
    label = row["modifier"]
    if not label or not row["amount"] or float(row["amount"]) <= 0 or not row["gram_weight"]:
        continue
    weight = round(float(row["gram_weight"]) / float(row["amount"]), 3)
    if weight <= 0:
        continue
    label = "个" if label.startswith("item ") else translate.get(label, label)
    units[fid].setdefault(label, weight)
foods = []
for row in rows("food"):
    fid = int(row["fdc_id"])
    if len(nutrients[fid]) != 4:
        continue
    desc = row["description"]
    name, alias = names.get(fid, [desc, ""])
    foods.append(dict(id=str(fid), name=name, alias=alias, desc=desc, amount=100, unit="g",
                      n=nutrients[fid], units=units[fid], source=f"USDA SR Legacy · FDC {fid}"))
foods.sort(key=lambda f: (int(f["id"]) not in names, f["name"]))
# Recipe examples use explicit ingredient amounts, separate from brand records.
byid = {f["id"]: f for f in foods}
def recipe(fid, name, alias, ingredients, basis, units, detail):
    n = {k:round(sum(byid[i]["n"][k] * weight / 100 for i, weight in ingredients), 2) for k in keys.values()}
    foods.insert(0,dict(id=fid,name=name,alias=alias,desc=detail,amount=1,unit=basis,n=n,units=units,source="配方估算 · USDA 原料"))

recipe("milk-tea", "鲜奶红茶（无糖配方）", "奶茶 饮品 小杯 中杯 大杯", [("172217",150)], "中杯",
       {"小杯":0.75,"大杯":1.25}, "中杯以 150 g 全脂奶加无糖红茶估算。小杯和大杯按同配方的 0.75 和 1.25 倍换算，不含小料。")
recipe("duck-rice", "鸭腿饭（示例配方）", "沙县 外卖 烧鸭饭", [("168878",200),("172409",100),("171413",5)], "份",
       {}, "按熟米饭 200 g、带皮熟鸭肉 100 g、油 5 g 估算。肉重去骨，未计卤汁和配菜。")
foods.insert(0, dict(id="meal-milk",name="餐单里的盒装牛奶",alias="纯牛奶 包装 牛奶",desc="来自所选燕麦餐单，每盒的近似营养值。",amount=1,unit="盒",n=dict(kcal=161,carb=12,protein=8,fat=9),units={},source="餐单记录 · 每盒"))
(ROOT/"assets"/"foods.json").write_text(json.dumps(foods,ensure_ascii=False,separators=(",",":")), encoding="utf8")
print(len(foods), "foods")