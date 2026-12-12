"""Diary shortcuts, date-specific meal planning, old WebView and narrow screen coverage."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def run():
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(channel="chrome")
        page = browser.new_page(offline=True, viewport={"width": 360, "height": 800})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(4000)
        # The old Android 11 WebView doesn't expose Element.replaceChildren.
        page.add_init_script("delete Element.prototype.replaceChildren")
        page.goto((ROOT / "release/食记-电脑试玩.html").as_uri())
        loc = page.locator
        expect(loc("h1")).to_have_text("今日饮食")
        today = loc("#date").input_value()
        loc("#prevDate").click()
        earlier = loc("#date").input_value()
        assert earlier < today
        loc('[data-meal="breakfast"]').click()
        loc('[data-food="sz-04cf4a5c6b0be2"]').click()
        expect(loc("#meal")).to_have_value("breakfast")
        loc('[data-qty="150"]').click()
        loc("#add").click()
        loc('[data-quick="0"]').click()
        expect(loc("#qty")).to_have_value("150")
        loc("#meal").select_option("snack")
        loc('[data-qty="50"]').click()
        loc("#add").click()
        loc("#resetDay").click()
        expect(loc("#date")).to_have_value(today)
        loc("#copyDay").click()
        expect(loc("#copyFrom")).to_have_value(earlier)
        loc("#toggleCopy").click()
        expect(loc("#copyConfirm")).to_be_disabled()
        loc("#copyItem0").check()
        loc("#copyConfirm").click()
        assert page.evaluate("viewDay().entries.map(e=>[e.meal,e.qty])") == [["breakfast", 150]]
        assert page.evaluate("new Set(Object.values(state.days).flatMap(d=>d.entries.map(e=>e.id))).size") == 3
        loc("#undo").click()
        expect(loc("[data-edit]")).to_have_count(0)
        loc("#copyDay").click()
        loc("#copyConfirm").click()
        loc('[data-edit="1"]').click()
        loc("#alternate").click()
        expect(loc("[data-edit]")).to_have_count(1)
        loc("#undo").click()
        expect(loc("[data-edit]")).to_have_count(2)
        loc("#planNow").click()
        loc("#choose").click()
        loc("#query").fill("盒装牛奶")
        loc('[data-food="meal-milk"]').click()
        expect(loc("#alternate")).to_have_class("primary")
        loc("#alternate").click()
        loc("#planMeal").select_option("dinner")
        loc("[data-limit]").click()
        loc("#max").fill("2")
        loc("#setMax").click()
        expect(loc("#planMeal")).to_have_value("dinner")
        loc("#prevDate").click()
        expect(loc(".candidate")).to_have_count(0)
        loc("#nextDate").click()
        expect(loc(".candidate")).to_have_count(1)
        expect(loc("#planMeal")).to_have_value("dinner")
        loc("#choose").click()
        loc('[data-food="sz-04cf4a5c6b0be2"]').click()
        expect(loc("#meal")).to_have_value("dinner")
        loc("#alternate").click()
        loc("#takePlan").click()
        assert page.evaluate("viewDay().entries.slice(2).map(e=>e.meal)") == ["dinner", "dinner"]
        loc("#undo").click()
        expect(loc("[data-edit]")).to_have_count(2)
        loc("#planNow").click()
        expect(loc(".candidate")).to_have_count(2)
        loc('[data-page="foods"]').click()
        loc("#sourceScope").select_option("favorites")
        loc("#query").fill("鸡蛋")
        loc("#searchAll").click()
        expect(loc("#sourceScope")).to_have_value("all")
        expect(loc("#query")).to_have_value("鸡蛋")
        expect(loc(".foodrow").first).to_contain_text("鸡蛋")
        page.reload()
        expect(loc("[data-edit]")).to_have_count(2)
        for width in [320, 390, 768, 900, 1280]:
            page.set_viewport_size({"width": width, "height": 840})
            for tab in ["today", "foods", "plan", "history", "settings"]:
                loc(f'[data-page="{tab}"]').click()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (tab, width)
                if tab == "settings":
                    loc('[data-jump="updatePanel"]').click()
                    expect(loc("#checkUpdate")).to_be_in_viewport()
        assert not errors, errors
        browser.close()
        print("PASS: meal shortcuts, portions, copy, undo, date drafts, search, 5 adaptive widths")


if __name__ == "__main__":
    run()
