"""Older journals, recency, scope filtering and favorites in the desktop release."""
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 360, "height": 800}, offline=True)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto((ROOT / "release/食记-电脑试玩.html").as_uri())
        loc = page.locator
        expect(loc("h1")).to_have_text("今日饮食")

        def nav(tab):
            loc(f'[data-page="{tab}"]').click()

        page.evaluate("""() => {
          change(()=>{
            const milk=lookup.get("meal-milk");
            const egg=lookup.get("sz-04cf4a5c6b0be2");
            const apple=lookup.get("sz-7322d2b5a89f91");
            state.custom=[{...egg,id:"own-a",name:"自建早餐蛋",tags:["早餐"]},
                          {...milk,id:"own-b",name:"拍照的牛奶",source:"DeepSeek 估算 · 已核对"}];
            ensureDay().entries=[
              logEntry(milk,1,"盒","breakfast"),
              logEntry(egg,50,"g","lunch"),
              logEntry(apple,100,"g","breakfast")
            ];
          });
        }""")
        page.reload()
        assert loc("[data-edit]").evaluate_all("els=>els.map(el=>el.dataset.edit)") == ["2","1","0"]
        loc("[data-edit]").first.click()
        expect(loc("#sheetTitle")).to_have_text("苹果")
        loc("#qty").fill("150")
        loc("#add").click()
        assert page.evaluate("viewDay().entries.map(e=>e.qty)") == [1,50,150]
        nav("history")
        assert loc(".day-foods .spread").first.inner_text().startswith("早餐 · 苹果")
        assert loc(".dish-preview").first.inner_text().startswith("苹果、鸡蛋")
        assert loc(".dish-details p").first.text_content().startswith("早餐 苹果")
        nav("foods")
        expect(loc(".foodrow").first).to_have_attribute("data-food","sz-7322d2b5a89f91")
        loc("#results .favorite").first.click()
        expect(loc("#overlay")).to_be_hidden()
        scope = loc("#sourceScope")
        scope.select_option("custom")
        assert loc(".foodrow strong").all_text_contents() == ["自建早餐蛋","拍照的牛奶"]
        loc('#searchTags [data-tag="早餐"]').click()
        expect(loc(".foodrow")).to_have_count(1)
        loc(".foodrow").click()
        loc("#qty").fill("55")
        loc(".favorite-detail").click()
        expect(loc("#qty")).to_have_value("55")
        loc("#renameFood").click()
        loc("#newName").fill("改名早餐蛋")
        loc("#renameForm .primary").click()
        expect(loc(".favorite-detail")).to_have_attribute("aria-pressed","true")
        loc("#close").click()
        loc("#query").fill("")
        scope.select_option("all")
        loc("#query").fill("三文鱼寿司卷")
        loc('[data-favorite="survey-2708963"]').click()
        loc("#query").fill("")
        scope.select_option("favorites")
        page.reload()
        nav("foods")
        expect(scope).to_have_value("favorites")
        expect(loc(".foodrow")).to_have_count(3)
        expect(loc(".foodrow strong").first).to_have_text("苹果")
        loc("#query").fill("不存在XYZ99")
        loc("#searchForm button").click()
        expect(loc("#overlay")).to_be_hidden()
        loc("#query").fill("")
        loc('[data-favorite="survey-2708963"]').click()
        expect(loc(".foodrow")).to_have_count(2)
        loc('[data-food="own-a"]').click()
        loc("#alternate").click()
        loc("#takePlan").click()
        nav("foods")
        expect(loc(".foodrow").first).to_have_attribute("data-food","own-a")
        loc(".foodrow").first.click()
        loc("#removeFood").click()
        loc("#confirmFoodDelete").click()
        assert page.evaluate("state.favoriteIds") == ["sz-7322d2b5a89f91"]
        loc(".foodrow").click()
        loc(".favorite-detail").click()
        loc("#close").click()
        expect(loc("#results")).to_contain_text("点食物旁的")
        nav("today")
        loc("[data-edit]").first.click()
        expect(loc("#sheetTitle")).to_have_text("改名早餐蛋")
        loc("#alternate").click()
        assert page.evaluate("viewDay().entries.map(e=>e.qty)") == [1,50,150]
        # A newly entered backdated meal is the most recently used food.
        loc("#date").fill("2000-01-01")
        nav("foods")
        scope.select_option("local")
        loc('[data-food="sz-04cf4a5c6b0be2"]').click()
        loc("#add").click()
        nav("foods")
        expect(loc(".foodrow").first).to_have_attribute("data-food","sz-04cf4a5c6b0be2")
        expect(loc('[data-food="sz-04cf4a5c6b0be2"]')).to_have_count(1)
        nav("today")
        loc("[data-edit]").first.click()
        loc("#alternate").click()
        nav("foods")
        expect(loc(".foodrow").first).to_have_attribute("data-food","sz-7322d2b5a89f91")
        assert not errors, errors
        browser.close()
        print("PASS: newest first, old journal indices, custom scope, favorites, rename, plan and deletion")


if __name__ == "__main__":
    run()
