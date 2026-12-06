"""Exercise version discovery and daily chart targets on the packaged desktop UI."""
import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
FEED="https://raw.githubusercontent.com/lichao10/shiji-nutrition/main/assets/version.json"

def run():
    local=json.loads((ROOT/"assets/version.json").read_text(encoding="utf-8"))
    parts=local["version"].split(".")
    parts[-1]=str(int(parts[-1])+1)
    next_version=".".join(parts)
    with sync_playwright() as runtime:
        browser=runtime.chromium.launch(channel="chrome")
        page=browser.new_page(viewport={"width":390,"height":844})
        calls=[]
        mode="new"
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        def answer(route):
            calls.append(route.request.method)
            assert "authorization" not in route.request.headers
            if mode=="offline":
                route.abort()
            elif mode=="invalid":
                route.fulfill(json={"version":"../../untrusted","versionCode":99,"changes":[]})
            else:
                current=mode=="current"
                route.fulfill(json={"version":local["version"] if current else next_version,"versionCode":local["versionCode"]+(0 if current else 1),
                                    "changes":["新版说明 <示例>"]})
        page.route(FEED,answer)
        page.goto((ROOT/"release/食记-电脑试玩.html").as_uri())
        expect(page.locator("#updateBanner")).to_contain_text(next_version)
        page.locator("#viewUpdate").click()
        expect(page.locator(".release-notes")).to_have_text("新版说明 <示例>")
        page.evaluate("window.open=(url)=>{window.lastOpened=url}")
        page.locator("#getUpdate").click()
        assert page.evaluate("window.lastOpened").endswith(f"/v{next_version}/Shiji-Desktop.html")
        page.locator("#close").click()
        page.evaluate("FoodDevice.openUpdate=(version,code)=>{window.installArgs=[version,code]}")
        page.locator("#viewUpdate").click()
        expect(page.locator("#getUpdate")).to_have_text("下载并安装")
        page.evaluate("window.lastOpened=null")
        page.locator("#getUpdate").click()
        assert page.evaluate("window.installArgs")==[next_version,local["versionCode"]+1]
        assert page.evaluate("window.lastOpened") is None
        page.evaluate("delete FoodDevice.openUpdate")
        page.locator("#close").click()
        page.locator("#dismissUpdate").click()
        page.reload()
        expect(page.locator("h1")).to_have_text("今日饮食")
        expect(page.locator("#updateBanner")).to_be_hidden()
        assert calls==["GET"]
        page.locator('[data-page="settings"]').click()
        page.locator("#checkUpdate").click()
        expect(page.locator("#sheetTitle")).to_contain_text(next_version)
        page.locator("#close").click()
        mode="current"
        page.locator("#checkUpdate").click()
        expect(page.locator("#updateStatus")).to_contain_text("最新")
        mode="offline"
        page.locator("#checkUpdate").click()
        expect(page.locator("#updateStatus")).to_contain_text("重试")
        mode="invalid"
        page.locator("#checkUpdate").click()
        expect(page.locator("#updateStatus")).to_contain_text("重试")
        expect(page.locator("#checkUpdate")).to_be_enabled()
        mode="current"
        page.evaluate("change(()=>state.updateCheck.date='2000-01-01')")
        with page.expect_response(FEED):
            page.reload()
        assert len(calls)==6
        expect(page.locator("h1")).to_have_text("今日饮食")
        colors=page.evaluate("""() => ['record','photo'].map(id=>getComputedStyle($(id)).backgroundColor)""")
        assert colors==["rgb(69, 77, 151)","rgb(224, 243, 233)"]
        page.evaluate("""() => change(()=>{
          for(const [iso,type] of [["2030-01-05","train"],["2030-01-06","rest"],["2030-01-07","rest"]]){
            const target=clone(preset[type]);
            target.kcal=type==="train"?2400:1850;
            state.days[iso]={type,target,entries:[logEntry(lookup.get("meal-milk"),1,"盒","breakfast")]};
          }
        })""")
        page.locator("#date").fill("2030-01-07")
        page.locator('[data-page="history"]').click()
        chart=page.locator("#trend")
        assert chart.locator("path[data-curve]").count()==4
        assert any("2,400" in s for s in chart.locator('[data-goal="kcal"] title').all_text_contents())
        assert any("1,850" in s for s in chart.locator('[data-goal="kcal"] title').all_text_contents())
        assert chart.locator(".goal-line").evaluate_all("(lines)=>lines.every(l=>l.getAttribute('y1')===l.getAttribute('y2') && l.hasAttribute('stroke-dasharray'))")
        chart.focus();page.keyboard.press("ArrowLeft")
        for key in ["kcal","fat","carb"]:
            page.locator(f'[data-metric="{key}"]').click()
            expect(chart.locator(f'[data-goal="{key}"]')).to_have_count(0)
        expect(page.locator("#historyDetail")).to_contain_text("2030-01-06")
        expect(chart.locator("path[data-curve]")).to_have_count(1)
        page.locator('[data-metric="protein"]').click()
        expect(chart).to_contain_text("选择下方指标")
        page.locator('[data-metric="fat"]').click()
        page.reload()
        page.locator('[data-page="history"]').click()
        expect(page.locator('[data-metric="fat"]')).to_have_attribute("aria-pressed","true")
        expect(page.locator('[data-metric="protein"]')).to_have_attribute("aria-pressed","false")
        assert "拖动曲线区域查看日期" not in page.locator("#main").inner_text()
        assert not errors,errors
        browser.close()
        print("PASS: daily/manual updates, retries, links, button roles and selectable chart targets")

if __name__=="__main__":
    run()
