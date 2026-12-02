"""Build transparent example portions for common takeaway meals from known FDC records."""
import json
from pathlib import Path

path=Path(__file__).resolve().parents[1]/"assets/foods.json"
catalog=[r for r in json.loads(path.read_text(encoding="utf8")) if not r["id"].startswith("meal-v11-")]
records={r["id"]:r for r in catalog}
items={
    "米饭":"168878","熟鸡胸":"171477","带皮熟鸡腿肉":"173617","熟猪里脊":"168250",
    "熟鸭肉（带皮）":"172409","熟三文鱼":"175168","煮鸡蛋":"173424","炒鸡蛋":"172187",
    "番茄":"170457","熟西兰花":"169967","熟卷心菜":"169976","熟四季豆":"169141",
    "熟豆芽":"169137","豆腐":"172448","熟面":"168919","熟米粉":"168914",
    "食用油（按橄榄油）":"171413","酱油":"174277","花生酱":"172470","红薯":"168483",
    "燕麦（干）":"169705","牛奶":"172217","香蕉":"173944","无糖红茶":"173227",
    "浓缩咖啡":"171891","白糖":"169655","全麦面包":"172688","原味全脂酸奶":"171284"}
recipes=[
    ("tomato-egg-rice","番茄炒蛋盖饭","外卖 盖浇饭 西红柿鸡蛋饭",{"米饭":200,"番茄":120,"炒鸡蛋":90,"食用油（按橄榄油）":5}),
    ("chicken-leg-rice","烤鸡腿饭","外卖 鸡腿便当",{"米饭":200,"带皮熟鸡腿肉":100,"熟卷心菜":80,"酱油":7}),
    ("chicken-fitness","鸡胸肉健身餐","外卖 减脂餐 鸡胸饭",{"米饭":150,"熟鸡胸":130,"熟西兰花":100,"食用油（按橄榄油）":5}),
    ("pork-rice","里脊肉蔬菜盖饭","外卖 肉片饭",{"米饭":180,"熟猪里脊":100,"熟四季豆":90,"酱油":8,"食用油（按橄榄油）":6}),
    ("salmon-rice","三文鱼便当","外卖 三文鱼饭",{"米饭":180,"熟三文鱼":100,"熟西兰花":90,"酱油":5}),
    ("tofu-rice","家常豆腐饭","外卖 豆腐盖饭",{"米饭":200,"豆腐":150,"熟卷心菜":80,"食用油（按橄榄油）":6,"酱油":8}),
    ("egg-fried-rice","蛋炒饭","外卖 炒饭",{"米饭":220,"炒鸡蛋":65,"熟豆芽":40,"食用油（按橄榄油）":6,"酱油":5}),
    ("chicken-fried-rice","鸡肉炒饭","外卖 炒饭",{"米饭":200,"熟鸡胸":80,"炒鸡蛋":40,"熟卷心菜":40,"食用油（按橄榄油）":7}),
    ("peanut-noodles","沙县花生酱拌面","外卖 沙县小吃 拌面",{"熟面":200,"花生酱":22,"酱油":8,"食用油（按橄榄油）":3}),
    ("pork-rice-noodles","肉丝炒米粉","外卖 炒粉",{"熟米粉":210,"熟猪里脊":70,"熟豆芽":60,"食用油（按橄榄油）":7,"酱油":8}),
    ("tomato-noodles","番茄鸡蛋拌面","外卖 西红柿鸡蛋面",{"熟面":200,"番茄":100,"炒鸡蛋":70,"食用油（按橄榄油）":5}),
    ("sweet-chicken","红薯鸡胸轻食碗","外卖 轻食 沙拉",{"红薯":160,"熟鸡胸":100,"熟西兰花":100,"煮鸡蛋":50}),
    ("duck-noodles","鸭肉拌粉","外卖 鸭腿粉",{"熟米粉":200,"熟鸭肉（带皮）":90,"熟豆芽":60,"酱油":8}),
    ("veggie-bowl","自选烫菜（豆腐鸡蛋）","外卖 麻辣烫 选菜",{"豆腐":120,"煮鸡蛋":50,"熟卷心菜":100,"熟西兰花":80}),
    ("breakfast-sandwich","鸡蛋鸡胸全麦三明治","早餐 便利店 面包",{"全麦面包":65,"煮鸡蛋":50,"熟鸡胸":40,"番茄":30}),
    ("yogurt-oatmeal","香蕉燕麦酸奶杯","早餐 酸奶碗",{"原味全脂酸奶":180,"燕麦（干）":35,"香蕉":70}),
    ("milk-oats","牛奶燕麦粥","早餐 燕麦",{"牛奶":220,"燕麦（干）":45}),
    ("brown-tea","甜奶茶（15 g 糖）","茶饮 饮品 奶茶",{"无糖红茶":160,"牛奶":200,"白糖":15}),
    ("tea-latte","鲜奶茶（加糖）","茶饮 饮品 奶茶",{"无糖红茶":180,"牛奶":170,"白糖":10}),
    ("milk-coffee","鲜奶咖啡（无糖）","饮品 拿铁 咖啡",{"浓缩咖啡":32,"牛奶":200}),
]
for slug,title,tags,components in reversed(recipes):
    desc="每份按"+"、".join(f"{name} {grams} g" for name,grams in components.items())+"计算。可按实际份量调整。"
    mass=sum(components.values())
    n={k:round(sum(records[items[name]]["n"][k]*grams/100 for name,grams in components.items()),3) for k in ("kcal","carb","protein","fat")}
    catalog.insert(3,dict(id="meal-v11-"+slug,name=title+"（示例配方）",alias=tags,
        desc=desc,source="配方估算 · USDA 原料",n=n,unit="份",amount=1,units={"g":1/mass}))
path.write_text(json.dumps(catalog,ensure_ascii=False,separators=(",",":")),encoding="utf8")
print("Meal recipes",len(recipes),"total foods",len(catalog))