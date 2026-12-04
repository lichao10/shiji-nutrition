"""Exercise the shipped offline HTML with intercepted provider responses."""
import base64
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ5kAAAAASUVORK5CYII=")


def nav(page, name):
    page.locator(f'[data-page="{name}"]').click()


def choose(page, name, food_id=None):
    nav(page, "foods")
    page.locator("#query").fill(name)
    if food_id:
        page.locator(f'[data-food="{food_id}"]').click()
    else:
        page.locator(".foodrow").first.click()


def check_recognition(page):
    calls = []
    name = "测试燕麦粥"
    def response(route):
        body = route.request.post_data_json
        assert "不追问具体单位" in body["messages"][0]["content"]
        content = body["messages"][1]["content"]
        calls.append((body["model"],any(part["type"] == "image_url" for part in content)))
        options = [{"name":name, "kind":"estimate","unit":"碗","amount":1,
                    "desc":size,"n":{"kcal":kcal,"carb":kcal/5,"protein":5,"fat":2}}
                   for kcal,size in [(150,"小碗，约150克"),(300,"大碗，约300克")]]
        options.insert(0, {"kind":"estimate","name":"不完整的候选"})
        route.fulfill(json={"choices":[{"message":{"content":json.dumps({"status":"ok","options":options})}}]})
    page.route("https://api.deepseek.com/**",response)
    page.route("https://api.openai.com/**",response)
    page.evaluate("""() => {
      FoodDevice.addKey("openai","test-local-provider-one");
      FoodDevice.addKey("deepseek","test-local-provider-two");
    }""")
    nav(page,"settings")
    page.locator('[data-api-provider="openai"]').uncheck()
    nav(page,"foods")
    page.locator("#unlisted").click()
    page.locator("#hint").fill("来碗粥")
    page.locator("#ask").click()
    expect(page.locator("[data-estimate]")).to_have_count(2)
    expect(page.locator("[data-estimate]").first).to_contain_text("小碗")
    page.locator('[data-estimate="1"]').click()
    expect(page.locator("#nkcal")).to_have_value("300")
    page.locator("#otherEstimates").click()
    page.locator('[data-estimate="0"]').click()
    expect(page.locator("#baseUnit")).to_have_value("碗")
    page.locator("#saveFood").click()
    page.locator("#add").click()
    assert page.evaluate("viewDay().entries[0].n.kcal") == 150
    assert calls == [("deepseek-flash",False)]

    page.locator("#picture").set_input_files({"name":"stew.png","mimeType":"image/png","buffer":PNG})
    expect(page.locator("#photoPreview")).to_be_visible()
    page.locator("#ask").click()
    expect(page.locator("[data-estimate]")).to_have_count(2)
    page.locator('[data-estimate="1"]').click()
    page.locator("#useDraft").click()
    expect(page.locator("#nkcal")).to_have_value("300")
    page.locator("#otherEstimates").click()
    page.locator('[data-estimate="0"]').click()
    page.locator("#sheetBody [data-food]").first.click()
    expect(page.locator("#sheetTitle")).to_have_text(name)
    page.locator("#close").click()
    assert calls == [("deepseek-flash",False),("deepseek-flash",True)]

    nav(page,"settings")
    page.locator("#apiEnabled").uncheck()
    page.reload()
    nav(page,"settings")
    expect(page.locator("#apiEnabled")).not_to_be_checked()
    expect(page.locator('[data-api-provider="openai"]')).to_be_disabled()
    nav(page,"foods")
    page.locator("#query").fill("XYZ999不存在")
    page.locator("#searchForm button").click()
    expect(page.locator("#overlay")).to_be_hidden()
    for launch in ["unlisted","photo"]:
        page.locator("#"+launch).click()
        expect(page.locator("#sheetBody")).to_contain_text("联网识别已关闭")
        page.locator("#close").click()
    nav(page,"settings")
    page.locator("#apiEnabled").check()
    expect(page.locator('[data-api-provider="openai"]')).not_to_be_checked()
    page.locator('[data-api-provider="deepseek"]').uncheck()
    nav(page,"foods")
    page.locator("#unlisted").click()
    expect(page.locator("#sheetBody")).to_contain_text("启用已配置密钥的服务商")
    page.locator("#close").click()
    assert len(calls) == 2
    nav(page,"settings")
    page.locator('[data-api-provider="openai"]').check()
    nav(page,"foods")
    page.locator("#unlisted").click()
    page.locator("#hint").fill(name)
    page.locator("#ask").click()
    expect(page.locator("[data-estimate]")).to_have_count(2)
    assert calls[-1] == ("gpt-6.1-terra",False)
    page.locator("#close").click()


def check_edits(page):
    # Existing catalog quantities also occur in journals written before version 1.6.
    choose(page,"盒装牛奶","meal-milk")
    page.locator("#add").click()
    prior=page.evaluate("viewDay().entries.at(-1)")
    assert "basis" not in prior
    choose(page,"盒装牛奶","meal-milk")
    page.locator("#alternate").click()
    choose(page,"盒装牛奶","meal-milk")
    page.locator("#editNutrition").click()
    for k,v in {"kcal":200,"carb":18,"protein":9,"fat":11}.items():
        page.locator("#n"+k).fill(str(v))
    page.locator("#saveFood").click()
    expect(page.locator("#preview")).to_contain_text("200")
    page.locator("#close").click()
    nav(page,"plan")
    expect(page.locator(".summaryline").filter(has_text="合计")).to_contain_text("200")
    page.locator("#takePlan").click()
    before,after=page.evaluate("viewDay().entries.slice(-2)")
    assert before["n"]==prior["n"] and before["basis"]["n"]==prior["n"]
    assert after["n"]=={"kcal":200,"carb":18,"fat":11,"protein":9}

    choose(page,"盒装牛奶","meal-milk")
    page.locator("#editNutrition").click()
    page.locator("#baseUnit").select_option("")
    page.locator("#customUnit").fill("纸杯")
    page.locator("#nkcal").fill("418.4")
    page.locator("#energyUnit").select_option("kJ")
    page.locator("#saveFood").click()
    expect(page.locator("#unit")).to_have_value("纸杯")
    expect(page.locator("#preview")).to_contain_text("100")
    page.locator("#add").click()
    page.reload()
    page.locator('[data-edit="1"]').click()
    expect(page.locator("#preview")).to_contain_text("161")
    expect(page.locator("#unit")).to_have_value("盒")
    page.locator("#qty").fill("2")
    page.locator("#add").click()
    assert page.evaluate("viewDay().entries[1].n.kcal") == 322
    page.locator('[data-edit="2"]').click()
    expect(page.locator("#preview")).to_contain_text("200")
    page.locator("#close").click()

    choose(page,"测试燕麦粥")
    page.locator("#editNutrition").click()
    page.locator("#fname").fill("早餐Q7")
    page.locator("#nkcal").fill("180")
    page.locator("#saveFood").click()
    expect(page.locator("#preview")).to_contain_text("180")
    page.locator("#close").click()
    choose(page,"早餐Q7")
    expect(page.locator("#sheetTitle")).to_have_text("早餐Q7")
    page.locator("#close").click()
    assert page.evaluate("state.custom.length") == 1
    assert page.evaluate("viewDay().entries[0].basis.n.kcal") == 150


def run():
    with sync_playwright() as runtime:
        browser=runtime.chromium.launch(channel="chrome")
        page=browser.new_page(viewport={"width":390,"height":844},offline=True)
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto((ROOT/"release/食记-电脑试玩.html").as_uri())
        expect(page.locator("h1")).to_have_text("今日饮食")
        check_recognition(page)
        check_edits(page)
        assert not errors,errors
        browser.close()
        print("PASS: text/photo choices, API switches, editing foods and existing diary conversions")


if __name__=="__main__":
    run()
