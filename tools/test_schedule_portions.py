"""Run the release through temporary rest days, unit conversions, tags, colors and capture."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

RELEASE = Path(__file__).resolve().parents[1] / "release" / "食记-电脑试玩.html"


def nav(page, name):
    page.locator(f'[data-page="{name}"]').click()


def set_day(page, day, choice):
    page.locator("#date").fill(day)
    page.locator("#dayType").click()
    page.locator(f'[data-type="{choice}"]').click()


def check_schedule(page):
    nav(page, "settings")
    page.locator("#scheduleMode").select_option("cycle")
    page.locator("#cycleStart").fill("2030-01-01")
    page.locator("#scheduleSave").click()
    page.evaluate("""() => change(() => {
      state.days["2030-01-04"]={type:"rest",target:clone(preset.rest),scheduleSource:"auto",
        entries:[logEntry(lookup.get("meal-milk"),1,"盒","breakfast")]};
      state.days["2030-01-05"]={type:"rest",target:clone(preset.rest),scheduleSource:"manual",entries:[]};
    })""")
    nav(page, "today")

    def shifted_days():
        return page.evaluate('["2030-01-03","2030-01-04","2030-01-05","2030-01-06"].map(scheduled)')

    set_day(page, "2030-01-03", "rest")
    assert shifted_days() == ["train", "rest", "train", "train"]
    assert page.evaluate("viewDay().type") == "rest"
    for _ in range(2):
        set_day(page, "2030-01-03", "delay")
        assert shifted_days() == ["rest", "train", "rest", "train"]
    assert page.evaluate('state.days["2030-01-04"].target.kcal') == page.evaluate("preset.train.kcal")
    set_day(page, "2030-01-04", "delay")
    assert shifted_days() == ["rest", "rest", "train", "rest"]
    set_day(page, "2030-01-03", "auto")
    assert shifted_days() == ["train", "rest", "rest", "train"]
    assert page.evaluate('state.days["2030-01-05"].scheduleSource') == "manual"
    set_day(page, "2030-01-04", "auto")
    set_day(page, "2030-01-03", "delay")
    set_day(page, "2030-01-03", "rest")
    assert shifted_days() == ["train", "rest", "train", "train"]
    assert page.evaluate('state.days["2030-01-04"].entries[0].n.kcal') == 161
    nav(page, "settings")
    page.locator("#scheduleMode").select_option("week")
    page.locator('[data-week="1"]').click()
    page.locator("#scheduleSave").click()
    nav(page, "today")
    set_day(page, "2030-01-07", "delay")
    assert page.evaluate('scheduled("2030-01-08")') == "train"
    set_day(page, "2030-01-07", "auto")
    assert page.evaluate('scheduled("2030-01-08")') == "rest"


def create_food(page, name, unit, pack=False):
    nav(page, "foods")
    page.locator("#manual").click()
    page.locator("#fname").fill(name)
    page.locator("#baseUnit").select_option(unit)
    page.locator("#energyUnit").select_option("kcal")
    for field, value in {"kcal":60, "carb":4, "protein":3, "fat":3}.items():
        page.locator("#n"+field).fill(str(value))
    if pack:
        page.locator("#wholePack").check()
        page.locator("#packSize").fill("250")
        page.locator("#tagChoices .tag-add").click()
        page.locator("#tagChoices .tag-edit input").fill("专用货架")
        page.locator("#tagChoices [data-save]").click()
        expect(page.locator('#tagChoices [data-tag="专用货架"]')).to_have_attribute("aria-pressed", "true")
    page.locator("#saveFood").click()
    expect(page.locator("#sheetTitle")).to_have_text(name)


def check_foods(page):
    name = "测试纯牛奶"
    create_food(page, name, "g", pack=True)
    assert page.locator("#unit option").all_text_contents() == ["盒"]
    expect(page.locator("#preview")).to_contain_text("150")
    page.locator("#qty").fill("1.5")
    expect(page.locator("#add")).to_be_disabled()
    expect(page.locator("#alternate")).to_be_disabled()
    page.locator("#qty").fill("2")
    assert page.locator("#qty").evaluate("i=>i.checkValidity()")
    page.locator("#add").click()
    assert page.evaluate("viewDay().entries.at(-1).n.kcal") == 300

    nav(page, "foods")
    tag = page.locator('#searchTags [data-tag="专用货架"]')
    tag.click()
    expect(page.locator(".foodrow")).to_have_count(1)
    page.locator(".foodrow").click()
    page.locator("#qty").fill("2")
    page.locator("#alternate").click()
    expect(page.locator(".counter")).to_have_text("2 盒")
    page.locator("[data-limit]").click()
    page.locator("#max").fill("1.5")
    page.locator("#setMax").click()
    assert page.evaluate("basket[0].max") == 2
    page.locator("#max").fill("1")
    assert page.locator("#max").evaluate("i=>i.checkValidity()")
    page.locator("#setMax").click()
    page.locator("#takePlan").click()
    assert page.evaluate("viewDay().entries.at(-1).n.kcal") == 150

    nav(page, "foods")
    page.locator("#query").fill(name)
    page.locator(".foodrow").first.click()
    page.locator("#editPack").click()
    page.locator("#packSize").fill("300")
    page.locator("#savePack").click()
    expect(page.locator("#preview")).to_contain_text("180")
    page.locator("#close").click()
    nav(page, "today")
    page.locator('[data-edit="0"]').click()
    expect(page.locator("#preview")).to_contain_text("300")
    page.locator("#close").click()
    nav(page, "foods")
    tag.scroll_into_view_if_needed()
    box = tag.bounding_box()
    page.mouse.move(box["x"]+box["width"]/2, box["y"]+box["height"]/2)
    page.mouse.down()
    expect(page.locator("#searchTags [data-yes]")).to_be_visible()
    page.mouse.up()
    page.locator("#searchTags [data-yes]").click()
    page.reload()
    nav(page, "foods")
    expect(tag).to_have_count(0)
    assert page.evaluate('findFoods(localFoods,"专用货架").length') == 0
    assert page.evaluate("state.custom[0].tags") == []

    create_food(page, "测试一份食物", "份")
    page.locator("#qty").fill("0.5")
    expect(page.locator("#alternate")).to_be_disabled()
    page.locator("#qty").fill("3")
    page.locator("#alternate").click()
    expect(page.locator(".counter")).to_have_text("3 份")
    page.locator("[data-limit]").click()
    page.locator("#max").fill("0.75")
    page.locator("#setMax").click()
    expect(page.locator("#max")).to_be_visible()
    page.locator("#close").click()
    page.locator("#takePlan").click()
    assert page.evaluate("Number.isInteger(viewDay().entries.at(-1).qty)")


def check_colors(page):
    page.evaluate("""() => change(() => {
      state.days["2020-04-04"]={type:"rest", target:{kcal:1000,carb:100,protein:100,fat:100},
        entries:[{name:"测试餐",qty:1,unit:"份",n:{kcal:500,carb:70,protein:110,fat:110.1}}]};
    })""")
    page.locator("#date").fill("2020-04-04")
    def styles(selector):
        return page.locator(selector).evaluate_all("(els)=>els.map(x=>[x.dataset.band,x.style.backgroundColor])")
    def compare(expected):
        nav(page,"today")
        home = styles(".intake-badge")
        assert [band for band,color in home] == expected
        nav(page,"history")
        assert styles(".intake-cell") == home
        return home

    original = compare(["0","1","2","3"])
    nav(page,"settings")
    page.locator("#intakePrefs summary").click()
    page.locator("#intakeNear").fill("65")
    page.locator("#intakeExtra").fill("5")
    page.locator("#intakeColor3").fill("#661122")
    page.locator("#saveIntake").click()
    page.reload()
    page.locator("#date").fill("2020-04-04")
    assert compare(["0","2","3","3"])[3][1] == "rgb(102, 17, 34)"
    nav(page,"settings")
    page.locator("#intakePrefs summary").click()
    page.locator("#defaultIntake").click()
    assert compare(["0","1","2","3"]) == original


def check_camera(page):
    nav(page, "today")
    page.evaluate('FoodDevice.addKey("openai","test-local-camera")')
    page.locator("#photo").click()
    page.locator("#fromCamera").click()
    expect(page.locator("#shutter")).to_be_enabled()
    page.evaluate("window.testVideoTrack=cameraStream.getVideoTracks()[0]")
    page.locator("#shutter").click()
    expect(page.locator("#photoPreview")).to_be_visible()
    assert page.locator("#photoPreview").evaluate("img=>img.naturalWidth>0")
    assert page.evaluate('window.testVideoTrack.readyState') == "ended"
    expect(page.locator("#ask")).to_be_enabled()


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", args=[
            "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        page = browser.new_page(viewport={"width":390,"height":844}, offline=True)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(RELEASE.as_uri())
        expect(page.locator("h1")).to_have_text("今日饮食")
        check_schedule(page)
        check_foods(page)
        check_colors(page)
        check_camera(page)
        assert not errors, errors
        browser.close()
        print("PASS: schedule shifts, integer portions, package snapshots, tags, intake colors and camera preview")


if __name__ == "__main__":
    run()
