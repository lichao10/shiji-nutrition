"""Exercise the mobile screens and provider fallback with an in-memory API double."""
import functools
import http.server
import os
from pathlib import Path
import threading
import tempfile
import base64
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=ROOT/"assets"))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page.set_default_timeout(5000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("""window.calls=[];window.FoodDevice={
      readData:()=>localStorage.state||"",writeData:s=>(localStorage.state=s,true),
      hasKey:()=>true,setKey:()=>true,identify:(id,p,h,img)=>{
      calls.push([p,h,!!img]);let draft={name:img?"麦当劳 巨无霸":"测试燕麦饮",amount:100,unit:"ml",n:{kcal:40,carb:5,protein:2,fat:1.3},units:{"盒":250},kind:"label",desc:"每100ml标签"};
      setTimeout(()=>aiReply(id,p==="deepseek",p==="deepseek"?JSON.stringify(draft):"HTTP 429"),5);}}""")
    page.goto(f"http://127.0.0.1:{server.server_port}")
    loc=page.locator
    def click(id):loc("#"+id).click()
    def nav(id):loc(f'[data-page="{id}"]').click()
    def search(text):
        nav("foods");loc("#sourceScope").select_option("all");loc("#query").fill(text)
    def pick(fid):loc(f'[data-food="{fid}"]').first.click()
    def state():return page.evaluate("JSON.parse(localStorage.state)")
    expect(loc("h1")).to_have_text("今日饮食")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    click("dayType");loc('[data-type="train"]').click()
    search("麦当劳");pick("170721");loc("#unit").select_option("中份");loc("#qty").fill("2");click("add")
    entry=next(iter(state()["days"].values()))["entries"][0]
    assert entry["qty"]==2 and entry["unit"]=="中份"
    assert abs(entry["n"]["kcal"]-2*117*page.evaluate('lookup.get("170721").n.kcal')/100)<1e-7
    search("盒装牛奶");pick("meal-milk");click("add")
    page.reload();expect(loc(".entry")).to_have_count(2)
    loc('[data-edit="0"]').click();loc("#qty").fill("0.5");click("add")
    assert "0.5" in loc('.entry:has([data-edit="0"])').inner_text()
    expect(loc("[data-edit]").first).to_have_attribute("data-edit","1")
    nav("plan");click("choose");loc("#query").fill("烤鸡胸肉（去皮熟重）");pick("171477");loc("#qty").fill("150");click("alternate")
    expect(loc("#takePlan")).to_be_visible();click("takePlan")
    assert len(next(iter(state()["days"].values()))["entries"])==3
    assert not page.evaluate("calls.length")
    search("测试标签");click("manual")
    loc("#basis").fill("100");loc("#baseUnit").select_option("ml");loc("#nkcal").fill("418.4");loc("#energyUnit").select_option("kJ")
    for k,v in [("carb","15"),("fat","2"),("protein","3")]:loc("#n"+k).fill(v)
    loc("summary").click();loc("#units").fill("中杯=500\n小杯=350");click("saveFood")
    loc("#unit").select_option("中杯");click("add")
    assert abs(next(iter(state()["days"].values()))["entries"][-1]["n"]["kcal"]-500)<1e-6
    search("ZXQ928T");loc("#searchForm button").click();click("ask")
    expect(loc("#fname")).to_have_value("测试燕麦饮");click("saveFood");loc("#unit").select_option("盒");click("add")
    assert page.evaluate("calls.map(c=>c[0])")==["openai","deepseek"]
    search("测试燕麦饮");loc(".foodrow").first.click();click("add")
    assert page.evaluate("calls.length")==2
    nav("settings");loc('[data-week="1"]').click();loc("#bodySettings summary").click();loc("#pheight").fill("178");loc("#pbodyfat").fill("18");click("estimate");click("applyEst")
    assert state()["profile"]["height"]==178 and 1 in state()["week"]
    nav("today");loc("#date").fill("2026-01-05")
    expect(loc(".entry")).to_have_count(0);expect(loc("#dayType")).to_contain_text("锻炼日")
    search("牛奶");pick("meal-milk");click("add")
    past=state()["days"]["2026-01-05"]["target"]
    nav("settings");click("restore");click("goalSave")
    assert state()["days"]["2026-01-05"]["target"]==past
    nav("today");loc("#date").fill(page.evaluate("today()"))
    # Real, decodable image exercises the image conversion and local match review.
    png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ5kAAAAASUVORK5CYII=")
    loc("#picture").set_input_files({"name":"label.png","mimeType":"image/png","buffer":png})
    expect(loc("#photoPreview")).to_be_visible();click("ask");expect(loc("#useDraft")).to_be_visible();pick("170720");click("add")
    assert page.evaluate("calls.slice(-2).every(c=>c[2])")
    loc('[data-edit="0"]').click();click("alternate")
    expect(loc("#sheetTitle")).to_be_hidden()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors,errors
    print("PASS: offline lookup, fractional servings, persistence, edit/delete, meal planning, kJ and cups, provider fallback, image review, weekly schedule and historical targets")
    browser.close()
server.shutdown()
