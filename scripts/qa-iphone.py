"""Optional Playwright smoke test. Use only with a local DATA_SANDBOX=true build.

Run python scripts/qa-iphone.py 3000 after starting the isolated preview.
No production URLs, persistent browser profile or backend writes are used.
"""
import json
import shutil
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright


def exercise(browser, origin, width):
    ctx = browser.new_context(
        viewport={"width": width, "height": 844}, is_mobile=width == 390,
        has_touch=width == 390, timezone_id="Asia/Ho_Chi_Minh",
        reduced_motion="reduce", service_workers="block",
    )
    today = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date().isoformat()
    stamp = today + "T01:00:00.000Z"
    wallet = dict(id="demo", name="Ví QA", type="CASH", currency="VND", owner="FAMILY",
                  balance=800000, initialBalance=1000000, icon="Wallet", color="#00786a",
                  createdAt=stamp, updatedAt=stamp, isArchived=False)
    row = dict(id="legacy", walletId="demo", type="EXPENSE", amount=200000, date=today,
               note="Khoản cũ QA", source="MANUAL", member="FAMILY", categoryId="cat-food",
               phoneTradeId="old-id", flowType="RESALE", createdAt=stamp, updatedAt=stamp)
    state = dict(wallets=[wallet], transactions=[row], commonFundInitial=100000)
    book = dict(version=1, trades=[], quotes=[
        dict(id="quote", product="QA", buyer="QA", date=today, price=200000)
    ])
    unexpected = []

    def intercept(route):
        request = route.request
        if request.url.startswith(origin + "/") and request.method == "GET":
            path = request.url[len(origin):].split("?")[0]
            if path == "/api/notebook/notebook":
                return route.fulfill(json={"revision": 1, "data": book})
            if path == "/api/auth/session" or not path.startswith("/api/"):
                return route.continue_()
        unexpected.append(request.method)
        route.abort()

    ctx.route("**/*", intercept)
    seed = json.dumps(dict(version=0, state=state))
    ctx.add_init_script(f"""
        const key = 'familyfin-card-preview-v1';
        if (location.origin === '{origin}' && !localStorage.getItem(key))
          localStorage.setItem(key, JSON.stringify({seed}));
    """)
    page = ctx.new_page()
    page.set_default_timeout(10000)
    page.goto(origin)
    nav = page.locator("nav")
    expect(nav).to_be_visible()
    expect(page.get_by_text("Máy mua bán", exact=True)).to_have_count(0)
    hero = page.get_by_label("Số dư hiện tại", exact=True)
    expect(hero).to_contain_text("700.000")
    page.get_by_text("Gồm khoản ngoài gia đình", exact=True).first.click()
    expect(hero).to_contain_text("700.000")
    page.get_by_label("Tìm giao dịch", exact=True).fill(row["note"])
    page.get_by_text(row["note"], exact=True).first.click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_contain_text("Giao dịch liên kết cũ")
    for label in ("Sửa", "Xóa"):
        expect(dialog.get_by_role("button", name=label, exact=True)).to_have_count(0)
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    nav.get_by_text("Cài đặt", exact=True).click()
    expect(page.get_by_text("Dữ liệu lưu trữ cũ", exact=True)).to_have_count(0)
    page.get_by_text("Sao lưu và quản lý dữ liệu", exact=True).click()
    expect(page.get_by_text("Đã đồng bộ.", exact=True)).to_be_visible()
    with page.expect_download() as download:
        page.get_by_text("Xuất file JSON", exact=True).click()
    backup = json.loads(download.value.path().read_text(encoding="utf-8"))
    assert backup["notebook"] == book
    assert [tx["phoneTradeId"] for tx in backup["transactions"]] == ["old-id"]
    assert backup["wallets"][0]["balance"] == wallet["balance"]
    assert backup["commonFundInitial"] == state["commonFundInitial"]
    assert not unexpected, "Unexpected request outside the isolated test"
    ctx.close()
    print(f"PASS {width}×844 · archived entries, cash, reports and backup")


if __name__ == "__main__":
    url = f"http://127.0.0.1:{int(sys.argv[1])}"
    with sync_playwright() as playwright:
        check = playwright.request.new_context()
        session = check.get(url + "/api/auth/session", max_redirects=0)
        if session.status != 200 or session.json() != {"familyId": "PREVIEW-NOTEBOOK"}:
            sys.exit("Expected a local DATA_SANDBOX=true preview")
        check.dispose()
        chromium = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for size in (390, 1280):
            exercise(chromium, url, size)
        chromium.close()
