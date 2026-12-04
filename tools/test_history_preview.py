"""Regression coverage for old journals, cycles, the chart cursor and meal tracking and record display."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width":390,"height":844}, offline=True)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto((ROOT/"release/食记-电脑试玩.html").as_uri())
        expect(page.locator("h1")).to_have_text("今日饮食")
        assert page.evaluate("catalog.length") == 15704
        page.evaluate("""() => {
          const s=initial();s.week=[1,3,5];
          for (const [iso,qty] of [["2026-12-01",1],["2026-12-02",2],["2026-12-03",0.5],["2026-12-05",1.5]]) {
            s.days[iso]={type:"rest",target:clone(preset.rest),entries:[logEntry(lookup.get("meal-milk"),qty,"盒")]};
          }
          localStorage.setItem("shiji.preview.v1",JSON.stringify(s));
        }""")
        page.reload()
        nav=lambda tab: page.locator(f'[data-page="{tab}"]').click()
        nav("settings")
        expect(page.locator("#scheduleMode")).to_have_value("week")
        page.locator("#scheduleMode").select_option("cycle")
        page.locator("#cycleStart").fill("2026-11-29")
        page.locator("#scheduleSave").click()
        assert page.evaluate("""["2026-11-28","2026-11-29","2026-12-01","2026-12-02","2026-12-03"].map(scheduled)""")==["rest","train","train","rest","train"]
        assert page.evaluate('state.days["2026-12-01"].type')=="rest"
        page.locator('#cycleTrain').fill("1.5")
        page.locator("#scheduleSave").click()
        assert page.evaluate("currentSchedule().train")==3
        page.locator('[data-color="#665795"]').click()
        page.locator('#themePicker').fill("#913b65")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-accent","#913b65")
        nav("today")
        page.locator("#date").fill("2026-12-10")
        page.locator("#dayType").click()
        page.locator('[data-type="train"]').click()
        assert page.evaluate("viewDay().type")=="train"
        page.locator("#dayType").click()
        page.locator('[data-type="auto"]').click()
        expect(page.locator("#dayType")).to_contain_text("休息日")
        page.locator("#date").fill("2026-12-07")
        nav("history")
        chart=page.locator("#trend")
        assert chart.locator("path").count()==4
        assert all(" C " in p for p in chart.locator("path").evaluate_all("(els)=>els.map(x=>x.getAttribute('d'))"))
        assert page.locator("tbody tr").count()==4
        rect=chart.bounding_box()
        def screen_x(i):
            return rect["x"]+rect["width"]*(58+(624-58)*i/6)/640
        y=rect["y"]+rect["height"]*.46
        page.mouse.move(screen_x(0),y);page.mouse.down()
        page.mouse.move(screen_x(1),y,steps=5)
        expect(page.locator("#chartTip")).to_contain_text("322 千卡")
        page.mouse.up()
        expect(page.locator("#historyDetail")).to_contain_text("2026-12-02")
        expect(page.locator("#historyDetail")).to_contain_text("322")
        expect(page.locator("#historyDetail")).to_contain_text("餐单里的盒装牛奶")
        chart.focus();page.keyboard.press("ArrowRight");page.keyboard.press("ArrowRight")
        expect(page.locator("#historyDetail")).to_contain_text("当天尚无饮食记录")
        page.locator("#span").select_option("30")
        page.locator(".table-date").first.click()
        expect(page.locator("#historyDetail")).to_contain_text("2026-12-05")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#openDiary").click()
        expect(page.locator("#date")).to_have_value("2026-12-05")
        nav("foods")
        page.locator("#query").fill("沙县花生酱拌面")
        expect(page.locator(".foodrow").first).to_contain_text("示例配方")
        page.locator("#sourceScope").select_option("all")
        page.locator("#query").fill("三文鱼寿司卷")
        expect(page.locator('[data-food="survey-2708963"]')).to_be_visible()
        expect(page.locator("#chatImportFood")).to_have_count(0)
        nav("foods");page.locator("#query").fill("花生燕麦早餐杯"+"超长名称"*14)
        page.locator("#manual").click()
        expect(page.locator("#energyUnit")).to_have_value("kJ")
        assert {"g","ml","份","杯","碗","其他单位…"}.issubset(page.locator("#baseUnit option").all_text_contents())
        page.locator("#baseUnit").select_option("份")
        expect(page.locator("#basis")).to_have_value("1")
        for metric,value in {"kcal":"418.4","carb":"10","fat":"4","protein":"5"}.items():
            page.locator("#n"+metric).fill(value)
        page.locator("#saveFood").click()
        page.locator("#alternate").click()
        assert page.locator(".candidate strong").evaluate("e=>e.scrollWidth>e.clientWidth && getComputedStyle(e).textOverflow==='ellipsis'")
        page.locator("#planMeal").select_option("snack")
        page.locator("#takePlan").click()
        expect(page.locator(".meal-head").filter(has_text="加餐")).to_be_visible()
        assert abs(page.evaluate("viewDay().entries.at(-1).n.kcal")-100)<0.0001
        nav("history")
        toggle=page.locator(".dish-toggle:visible").first
        expect(toggle).to_have_attribute("aria-expanded","false")
        toggle.click();expect(toggle).to_have_attribute("aria-expanded","true")
        expect(page.locator(".dish-details:visible")).to_contain_text("加餐")
        toggle.click();expect(page.locator(".dish-details:visible")).to_have_count(0)
        assert not errors,errors
        browser.close()
        print("PASS: offline upgrade, 3/1 rotation, overrides, themes, actual daily totals, drag and keyboard, date gaps, table, food search, meal types, kJ, long names, and table expansion")

if __name__=="__main__":
    run()
