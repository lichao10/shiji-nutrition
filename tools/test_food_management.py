"""Exercise custom foods, key storage and provider selection through the desktop release."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
def run():
    with sync_playwright() as runtime:
        browser=runtime.chromium.launch(channel="chrome")
        page=browser.new_page(viewport={"width":390,"height":844}, offline=True)
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto((ROOT/"release/食记-电脑试玩.html").as_uri())
        expect(page.locator("h1")).to_have_text("今日饮食")
        assert not page.evaluate('FoodDevice.hasKey("openai") || FoodDevice.hasKey("deepseek")')
        page.evaluate('localStorage.setItem("shiji.preview.deepseek.override.v1", "test-legacy-0001")')
        initial_label = "0001"
        def nav(name):
            page.locator(f'[data-page="{name}"]').click()
        def click(name):
            page.locator("#"+name).click()
        def first_food(name):
            page.locator("#query").fill(name)
            page.locator(".foodrow").first.click()
        def names_in_diary():
            return page.evaluate("viewDay().entries.map(e=>e.name)")
        nav("foods")
        assert page.locator("#query").input_value()==""
        assert page.locator("#unlisted").bounding_box()["y"]<page.locator("#resultsTitle").bounding_box()["y"]
        click("unlisted")
        expect(page.locator("#hint")).to_be_visible()
        assert page.evaluate('FoodDevice.hasKey("deepseek")')
        provider_calls=[]
        def reply(route):
            assert route.request.post_data_json["model"]=="deepseek-flash"
            # Save only whether a credential was attached, never the credential itself.
            header = route.request.headers.get("authorization", "")
            provider_calls.append(header == "Bearer test-legacy-0001")
            draft={"status":"ok","kind":"estimate","name":"自建食品A","amount":100,"unit":"g","n":{"kcal":140,"carb":18,"fat":4,"protein":8},"units":{"包":50},"desc":"测试配方"}
            route.fulfill(json={"choices":[{"message":{"content":json.dumps(draft,ensure_ascii=False)}}]})
        page.route("https://api.deepseek.com/**",reply)
        page.locator("#hint").fill("估算一包小食")
        click("ask")
        expect(page.locator("#fname")).to_have_value("自建食品A")
        assert provider_calls==[True]
        click("saveFood")
        page.locator("#unit").select_option("包");page.locator("#qty").fill("2");click("add")
        nav("foods");first_food("自建食品A");click("alternate")
        nav("foods");first_food("自建食品A");click("renameFood")
        page.locator("#newName").fill("自建食品B");page.locator("#renameForm .primary").click()
        expect(page.locator("#sheetTitle")).to_have_text("自建食品B")
        assert names_in_diary()==["自建食品A"]
        assert page.evaluate("basket[0].food.name")=="自建食品B"
        click("close");first_food("自建食品B");click("add")
        nav("foods");first_food("自建食品B");click("removeFood");click("keepFood")
        expect(page.locator("#sheetTitle")).to_have_text("自建食品B")
        click("removeFood");click("confirmFoodDelete")
        assert page.evaluate("state.custom.length===0 && basket.length===0")
        page.reload()
        assert names_in_diary()==["自建食品A","自建食品B"]
        page.locator('[data-edit="0"]').click()
        expect(page.locator("#sheetTitle")).to_have_text("自建食品A")
        page.locator("#unit").select_option("g");page.locator("#qty").fill("150");click("add")
        assert page.evaluate("viewDay().entries[0].n.kcal")==210
        page.locator('[data-edit="1"]').click();click("alternate")
        assert names_in_diary()==["自建食品A"]
        nav("foods");first_food("盒装牛奶")
        expect(page.locator("#removeFood")).to_have_count(0)
        click("close");nav("settings")
        expect(page.locator(".key-row").first).to_contain_text(initial_label)
        def add_key(provider,value):
            click("addKey");page.locator("#keyProvider").select_option(provider)
            page.locator("#keyValue").fill(value);page.locator("#keyForm button").click()
        add_key("deepseek","test-one-2345")
        add_key("openai","test-gpt-6789")
        page.reload();nav("settings")
        expect(page.locator(".key-row")).to_have_count(3)
        expect(page.locator(".key-row").filter(has_text="2345")).to_contain_text("使用中")
        page.locator('[data-select-key="deepseek"]').click()
        expect(page.locator(".key-row").filter(has_text=initial_label)).to_contain_text("使用中")
        nav("foods");click("unlisted");page.locator("#hint").fill("test")
        models=[]
        def gpt(route):
            models.append(route.request.post_data_json["model"])
            assert route.request.headers["authorization"]=="Bearer test-gpt-6789"
            route.fulfill(json={"choices":[{"message":{"content":json.dumps({"status":"unknown"})}}]})
        page.route("https://api.openai.com/**",gpt);click("ask")
        expect(page.locator("#fname")).to_have_value("自建食品A")
        assert models==["gpt-6.1-terra"]
        click("close");nav("settings")
        for suffix in ["6789",initial_label,"2345"]:
            page.locator(".key-row").filter(has_text=suffix).get_by_text("删除").click();click("deleteKey")
        page.reload();nav("settings");expect(page.locator(".key-row")).to_have_count(0)
        assert not page.evaluate('FoodDevice.hasKey("deepseek")||FoodDevice.hasKey("openai")')
        assert not errors,errors
        browser.close()
        print("PASS: empty initial key list, saved key migration, custom foods, Terra request and persistent deletion")

if __name__=="__main__":
    run()
