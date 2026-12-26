"""Offline macro-only diary entries and their effects on daily totals."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as runtime:
    browser = runtime.chromium.launch(channel="chrome")
    page = browser.new_page(offline=True, viewport={"width":320,"height":780})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((Path(__file__).resolve().parents[1]/"release/食记-电脑试玩.html").as_uri())
    loc = page.locator
    loc("#directMacros").click()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    expect(loc("#saveMacros")).to_be_disabled()
    loc("#direct-fat").fill("-1")
    expect(loc("#saveMacros")).to_be_disabled()
    loc("#direct-fat").fill("10")
    expect(loc("#macroEnergy")).to_have_text("90 千卡")
    loc("#direct-carb").fill("50")
    expect(loc("#macroEnergy")).to_have_text("290 千卡")
    loc("#direct-protein").fill("20")
    loc("#meal").select_option("dinner")
    expect(loc("#macroEnergy")).to_have_text("370 千卡")
    loc("#saveMacros").click()
    page.reload()
    expect(loc(".meal-head")).to_contain_text("晚餐")
    assert page.evaluate("remain().kcal") == 1830
    assert page.evaluate("state.custom.length===0 && recentEntries().size===0")
    loc("[data-edit]").click()
    loc("#direct-protein").fill("")
    loc("#direct-fat").fill("10.5")
    expect(loc("#macroEnergy")).to_have_text("294.5 千卡")
    loc("#saveMacros").click()
    assert page.evaluate("viewDay().entries[0].n")==dict(carb=50,protein=0,fat=10.5,kcal=294.5)
    loc("#undo").click()
    loc('[data-page="history"]').click()
    expect(loc("#historyDetail")).to_contain_text("370")
    expect(loc(".day-foods")).to_contain_text("碳水 50 g")
    loc('[data-page="today"]').click()
    loc("#nextDate").click()
    loc("#copyDay").click()
    loc("#copyConfirm").click()
    loc("[data-edit]").click()
    expect(loc("#macroEnergy")).to_have_text("370 千卡")
    loc("#deleteMacros").click()
    expect(loc("[data-edit]")).to_have_count(0)
    loc("#undo").click()
    assert page.evaluate("remain().kcal") == 1830
    assert not errors, errors
    browser.close()
    print("PASS: macro-only entry, kcal, blanks, validation, meal, edits, undo, history, copy, deletion")