"""Optional dashboard smoke test with Chrome and Playwright."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

server = ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler)
thread = Thread(target=server.serve_forever, daemon=True)
thread.start()
with sync_playwright() as p:
    browser=p.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":1366,"height":900})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_default_timeout(15000)
    page.goto(os.getenv("IDENTITY_TEST_URL",f"http://127.0.0.1:{server.server_port}/"))
    expect(page.locator("#samples button")).to_have_count(4)
    expect(page.locator("#totals a")).to_have_count(4)
    expect(page.locator("[data-route]")).to_have_count(7)
    page.locator("#samples button").first.click()
    expect(page.locator("#panel-explorer")).to_be_visible()
    expect(page.locator(".case-option")).to_have_count(9)
    expect(page.locator(".candidate-card")).to_have_count(50)
    page.locator('[data-candidate-mode="selected"]').click()
    expect(page.locator(".candidate-card")).to_have_count(6)
    page.click('[data-route="golden"]')
    expect(page.locator("#goldResults table")).to_be_visible()
    if os.getenv("IDENTITY_TEST_URL"):
        page.select_option("#coverage","full")
        expect(page.locator("#scope")).to_contain_text("Full recorded test index",timeout=60000)
    if os.getenv("IDENTITY_SHOTS"):
        page.screenshot(path="generated_data/golden.png")
    page.fill("#goldSearch","GR-308234508")
    expect(page.locator("#goldResults tbody tr")).to_have_count(1, timeout=30000)
    page.locator("#goldResults .textLink").first.click()
    expect(page.locator("#profile")).to_contain_text("7 records",timeout=30000)
    page.click('[data-tabid="proof"]')
    expect(page.locator("#subBody")).to_contain_text("Evidence score")
    page.click("#toGraph")
    expect(page.locator("#map [data-node]")).to_have_count(8,timeout=30000)
    if os.getenv("IDENTITY_SHOTS"):
        page.screenshot(path="generated_data/graph.png")
    page.select_option("#graphMode","Evidence")
    page.click("#watch")
    page.click("#pauseMap")
    page.click("#stepNext")
    expect(page.locator("#stepCopy")).to_contain_text("Recorded matches")
    page.click("#resetMap")
    with page.expect_download() as info:
        page.click("#saveSVG")
    assert info.value.suggested_filename.endswith(".svg")
    with page.expect_download() as png:
        page.click("#savePNG")
    assert png.value.suggested_filename.endswith(".png")
    page.click("#graphProfile")
    page.click("#backList")
    page.fill("#goldSearch","")
    for width in (1366, 390, 320):
        page.set_viewport_size({"width":width,"height":850})
        for route in ("overview","golden","graph","pipeline","evaluation","evidence","explorer"):
            if width < 840:
                page.click("#toggleNav")
            page.click(f'[data-route="{route}"]')
            expect(page.locator("#panel-"+route)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth") <= width, (route,width)
        print("Dashboard verified at",width)
    assert not errors,errors
    browser.close()
server.shutdown()
server.server_close()
