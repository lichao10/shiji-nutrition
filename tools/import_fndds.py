"""Merge FNDDS 2021–2023 JSON with the bundled catalog, preserving source portion weights."""
from pathlib import Path
import json
import re
import sys
import zipfile

names = """
2705407 甜杏仁奶
2705408 巧克力杏仁奶
2705409 无糖杏仁奶
2705412 燕麦奶
2706387 照烧牛排
2706433 照烧禽肉（鸡肉或火鸡）
2706437 咖喱鸡
2706438 咖喱鸡饭
2706462 照烧虾
2706743 宫保牛肉
2706763 宫保猪肉
2706796 宫保鸡丁
2706857 宫保虾仁
2707109 照烧鸡肉蔬菜饭（冷冻餐）
2707445 照烧酱
2707446 低钠照烧酱
2707570 杏仁奶酸奶
2708700 素春卷
2708701 虾仁春卷
2708702 牛肉或猪肉春卷
2708703 鸡肉或火鸡春卷
2708705 煎炸馄饨或锅贴
2708706 素馅煎炸馄饨或锅贴
2708708 蒸饺或蒸馄饨
2708724 包子（含肉）
2708725 素包子
2708798 捞面
2708799 素捞面
2708800 虾仁捞面
2708801 猪肉捞面
2708802 牛肉捞面
2708803 鸡肉捞面
2708804 泰式炒河粉
2708805 泰式素炒河粉
2708806 泰式鸡肉炒河粉
2708807 泰式海鲜炒河粉
2708808 泰式肉炒河粉
2708959 寿司
2708960 牛油果寿司卷
2708961 加州寿司卷
2708962 鳗鱼寿司卷
2708963 三文鱼寿司卷
2708964 鲜虾寿司卷
2708965 金枪鱼寿司卷
2708966 蔬菜寿司卷
2708967 蟹肉寿司
2708968 鳗鱼寿司
2708969 三文鱼寿司
2708970 虾寿司
2708971 金枪鱼寿司
2708972 鸡蛋寿司
2709152 方便面汤（加水冲调）
2709153 拉面
2709154 牛肉拉面
2709155 鸡肉拉面
2709156 鱼肉拉面
2709157 素拉面
2709158 肉蛋拉面
2709159 素菜鸡蛋拉面
2710386 拿铁咖啡
2710387 脱脂拿铁
2710388 植物奶拿铁
2710389 风味拿铁
2710392 低咖啡因拿铁
2710428 冰黑咖啡
2710429 低咖啡因冰咖啡
2710430 加奶加糖冰咖啡
2710431 冰拿铁
2710432 脱脂冰拿铁
2710433 植物奶冰拿铁
2710434 风味冰拿铁
"""
names = dict(line.split(" ", 1) for line in names.strip().splitlines())
tags = {
    "饮品": "coffee|tea|milk shakes|sport and energy drinks|soft drinks|fruit drinks|smoothies",
    "包装食品": "cereal bars|nutrition bars|crackers|cookies|chips|nutrition.*powder|ready-to-eat cereal",
    "快餐": "burgers|pizza|sandwiches|french fries|chicken patties|burritos",
    "米面主食": "noodles|rice|oatmeal|fried rice|ramen|dumplings|pasta",
    "乳品": "yogurt|^milk,|cheese|flavored milk",
    "肉蛋": "beef|pork|chicken|sausage|eggs and omelets",
    "水产": "seafood|shellfish|^fish$",
    "蔬果": "apples|bananas|broccoli|carrots|vegetables|berries|melons|fruit salads|salads|grapes",
}
unit_names = {"1 cup":"杯（美制）","1 slice":"片","1 piece":"块","1 serving":"份","1 bowl":"碗","1 can":"罐","1 bottle":"瓶","1 sandwich":"个","1 roll":"卷","1 fl oz":"液体盎司"}
nutrient_keys = {1003:"protein",1004:"fat",1005:"carb",1008:"kcal"}
foods_path = Path(__file__).resolve().parents[1]/"assets/foods.json"
catalog = [f for f in json.loads(foods_path.read_text(encoding="utf8")) if not f["id"].startswith("survey-")]
with zipfile.ZipFile(sys.argv[1]) as archive:
    foods = json.loads(archive.read(archive.namelist()[0]))["SurveyFoods"]
added = []
for f in foods:
    n = {nutrient_keys[r["nutrient"]["id"]]: r["amount"] for r in f["foodNutrients"] if r["nutrient"]["id"] in nutrient_keys and isinstance(r.get("amount"),(int,float))}
    if len(n) != 4:
        continue
    fid = str(f["fdcId"])
    desc = f["description"]
    cat = f["wweiaFoodCategory"]["wweiaFoodCategoryDescription"]
    groups = [tag for tag, pattern in tags.items() if re.search(pattern,cat,re.I)]
    units = {}
    for portion in f["foodPortions"]:
        label = portion.get("portionDescription", "")
        weight = portion.get("gramWeight", 0)
        if label and weight>0 and label.lower()!="quantity not specified":
            units.setdefault(unit_names.get(label,label),weight)
    added.append(dict(id="survey-"+fid,name=names.get(fid,desc),alias=" ".join(groups),desc=desc+" · "+cat,
                      amount=100,unit="g",units=units,n=n,source="USDA FNDDS 2021–23 · "+fid))
catalog.extend(sorted(added,key=lambda f:f["id"][7:] not in names))
assert len({r["id"] for r in catalog}) == len(catalog)
foods_path.write_text(json.dumps(catalog,ensure_ascii=False,separators=(",",":")),encoding="utf8")
print("Added:", len(added), "catalog:", len(catalog))