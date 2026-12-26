"""RAM の保存と、タブの間の引き継ぎ（docs/js/ui/saving.js）を Chrome で確かめる。リポジトリの一番上のフォルダで実行する：

    uv run --no-project --with playwright python tests/saving_test.py ROMファイル

docs/ を手元のサーバーで配る。外へは何も送らない。
"""

import sys

from offline_test import ROOT, Server, check, until
from playwright.sync_api import sync_playwright

# 見えないブラウザでは、どのタブにもフォーカスがあることになるので、代わりに切り替える
FOCUS = "window.focused = true; document.hasFocus = () => window.focused;"
# 手持ちの ROM の本体で動いている（ROM なしの内蔵の本体 BuiltinCore ではない）
READY = "window.g850?.core?.constructor.name === 'Core' && window.g850.core.cycles > 1500000"
ADDRESS = 0x4000  # 空の RAM（プログラムも変数もないあいだは、本体が使わない）


def turn(page, on):
    page.evaluate(f"() => {{ focused = {str(on).lower()}; dispatchEvent(new Event('{'focus' if on else 'blur'}')); }}")


def holds(value):
    return f"window.g850?.core?.dump({ADDRESS}, 1)[0] === {value}"


def put(page, value):
    page.evaluate(f"g850.core.write({ADDRESS}, new Uint8Array([{value}]))")


def main(play, rom):
    site = Server(ROOT / "docs")
    browser = play.chromium.launch(channel="chrome", headless=True)
    context = browser.new_context(locale="ja-JP")
    context.add_init_script(FOCUS)
    errors = []

    def open_page():
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://localhost:{site.port}/")
        return page

    first = open_page()
    until(first, "window.g850?.core?.cycles > 0")  # ROM なしで動き出す
    first.evaluate("document.querySelector('#btnRom').click()")
    until(first, "document.querySelector('#dlgRom').open")
    first.set_input_files("#romFile", rom)  # ページを読み直して起動する
    until(first, READY)
    put(first, 11)
    turn(first, False)
    second = open_page()
    until(second, f"{READY} && {holds(11)}")
    check(True, "次のタブが、前のタブの RAM を引き継ぐ")
    put(second, 22)
    turn(second, False)
    turn(first, True)
    until(first, holds(22))
    check(True, "前のタブに戻ると、RAM を引き継ぐ")
    second.close()
    put(first, 33)
    turn(first, False)
    until(first, "new Promise(done => setTimeout(() => done(true), 1000))")
    first.reload()
    until(first, f"{READY} && {holds(33)}")
    check(True, "開き直しても、RAM が残る")
    check(not errors, f"例外が出ていない {errors}")
    browser.close()
    site.stop()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        main(playwright, sys.argv[1])
