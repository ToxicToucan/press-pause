"""Taps through the built app on an Android emulator and checks what happens.

    python3 scripts/android-tour.py path/to/PressPause.apk journal.db

TOUR_ONLY="Home,Back" leaves out every other check. It needs an emulator that is running and that
allows adb root, which .github/workflows/android-build.yml starts. Screens go to android-screens.
"""

import io
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

apk, seed = Path(sys.argv[1]), Path(sys.argv[2])
app = "com.toxictoucan.gamejournal"
out = Path("android-screens")
out.mkdir(exist_ok=True)
only = [name.strip() for name in os.environ.get("TOUR_ONLY", "").split(",") if name.strip()]
failures: list[str] = []


def adb(*command, timeout=60, binary=False):
    try:
        done = subprocess.run(["adb", *map(str, command)], capture_output=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        print("timed out:", *command[:6], flush=True)
        return b"" if binary else ""
    if done.returncode and not binary:
        print("failed:", *command[:6], done.stderr.decode()[-300:].strip(), flush=True)
    return done.stdout if binary else done.stdout.decode(errors="replace")


def shell(command, **options):
    return adb("shell", command, **options)


def elements():
    """What TalkBack would find on the screen, as (words, left, top, right, bottom)."""
    for _ in range(3):
        said = adb("exec-out", "uiautomator dump /dev/tty 2>/dev/null", timeout=30)
        if "<hierarchy" in said:
            break
        time.sleep(0.5)
    else:
        return []
    found = []
    for node in ET.fromstring(said[said.index("<hierarchy") : said.rindex(">") + 1].split("UI hier")[0]).iter("node"):
        words = node.get("content-desc") or node.get("text") or node.get("hint")
        if words:
            found.append((words, *map(int, re.findall(r"\d+", node.get("bounds")))))
    return found


def find(label):
    on = elements()
    for matches in (str.__eq__, str.startswith, str.__contains__):
        hits = [box for words, *box in on if matches(words, label)]
        if hits:
            return hits[-1]
    return None


def wait_for(label, seconds=10):
    end = time.time() + seconds
    while True:
        if box := find(label):
            return box
        if time.time() > end:
            return None
        time.sleep(0.4)


def expect(label, seconds=10):
    box = wait_for(label, seconds)
    if not box:
        raise AssertionError(f"“{label}” never showed. On screen: {[words for words, *_ in elements()][:40]}")
    return box


def size():
    return tuple(map(int, re.findall(r"(\d+)x(\d+)", shell("wm size"))[-1]))


def middle(box):
    left, top, right, bottom = box
    return (left + right) // 2, (top + bottom) // 2


def swipe(x1, y1, x2, y2, ms=400):
    shell(f"input swipe {x1} {y1} {x2} {y2} {ms}")
    time.sleep(0.8)


def bring(label, seconds=10):
    """Scrolls until it is well on the screen, and gives its box."""
    first = wait_for(label, seconds)
    width, height = size()
    for turn in range(24):
        box = first if turn == 0 and first else find(label)
        if box and 0.06 * height < middle(box)[1] < 0.85 * height:
            return box
        # Down the page first, then back up.
        up = middle(box)[1] >= 0.85 * height if box else turn < 10
        swipe(12, height * (6 if up else 4) // 10, 12, height * (4 if up else 6) // 10)
    return expect(label, 1)


def tap(label, seconds=10, scrolls=True):
    """Leave `scrolls` out for what stands still at the bottom, or the page under it moves instead."""
    box = bring(label, seconds) if scrolls else expect(label, seconds)
    # A page that just opened can still move, and then the tap would land on something else.
    for _ in range(8):
        time.sleep(0.3)
        now = find(label)
        if now == box:
            break
        box = now or box
    x, y = middle(box)
    shell(f"input tap {x} {y}")
    time.sleep(1.2)


def back():
    shell("input keyevent KEYCODE_BACK")
    time.sleep(1.2)


def keys_are_up():
    return "mInputShown=true" in shell("dumpsys input_method")


def type_words(words):
    shell("input text '" + words.replace(" ", "%s") + "'")
    time.sleep(0.8)


def screen(name):
    picture = Image.open(io.BytesIO(adb("exec-out", "screencap", "-p", binary=True))).convert("RGB")
    picture.thumbnail((1000, 1000))
    picture.save(out / f"{name}.jpg", quality=68)


def open_page(path, waits=2.5):
    shell(f"am start -W -a android.intent.action.VIEW -d 'gamejournal://{path}' {app}")
    time.sleep(waits)


def stop():
    shell(f"am force-stop {app}")


def put_journal(journal=seed):
    """Starts with the made-up journal, whatever a check before did to it."""
    stop()
    shell("cmd statusbar collapse")
    folder = f"/data/data/{app}/files/SQLite"
    shell(f"mkdir -p {folder} && rm -f {folder}/*")
    adb("push", journal, f"{folder}/journal.db")
    shell(f"chown -R $(stat -c %u:%g /data/data/{app}) /data/data/{app}/files && restorecon -R /data/data/{app}/files")


def is_running():
    return bool(shell(f"pidof {app}").strip())


def check(name, run):
    if only and name not in only:
        return
    shell("logcat -c")
    try:
        put_journal()
        run()
        if not is_running():
            raise AssertionError("the app closed by itself")
        print(f"ok      {name}", flush=True)
    except Exception as problem:  # noqa: BLE001, one that fails does not stop the rest
        failures.append(name)
        print(f"FAILED  {name}: {problem}", flush=True)
        screen(f"failed-{name.lower().replace(' ', '-')}")
    finally:
        shell("wm size reset")
        shell("wm density reset")
        log = shell("logcat -d -v brief AndroidRuntime:E ReactNativeJS:W DEBUG:F '*:S'")
        lines = [line for line in log.splitlines() if line.strip() and not line.startswith("-----")]
        for line in dict.fromkeys(lines[:60]):
            print("    ", line[:300], flush=True)


def first_start():
    shell(f"pm clear {app}")
    shell(f"monkey -p {app} -c android.intent.category.LAUNCHER 1")
    time.sleep(6)
    screen("01-first-start")


def home():
    open_page("", 5)
    screen("02-home")
    width, height = size()
    swipe(12, height * 7 // 10, 12, height * 3 // 10)
    screen("03-home-lower")
    swipe(12, height * 7 // 10, 12, height * 3 // 10)
    screen("04-home-lowest")


def held_up():
    open_page("", 5)
    tap("Glass Orchard", 3)
    time.sleep(1)
    screen("05-held-up")
    back()
    assert is_in_front(), "Back left the app while a box was held up"
    screen("06-put-back")


def is_in_front():
    return app in shell("dumpsys activity activities | grep -m1 topResumedActivity")


def game_page():
    open_page("game/id-1", 4)
    screen("07-game")
    width, height = size()
    for turn in range(2):
        swipe(12, height * 8 // 10, 12, height * 2 // 10)
        screen(f"08-game-{turn}")


def writing_a_note():
    open_page("game/id-1/write", 4)
    screen("09-note-form")
    print("     keys are up:", keys_are_up())
    print(shell("dumpsys input_method | grep -E 'mInputShown|mCurMethodId|HardKeyboard|mImeWindowVis' | head"))
    print(shell("dumpsys window InputMethod | grep -E 'mFrame|isVisible|frame=' | head"))
    type_words("Weird door")
    screen("10-note-typed")
    if keys_are_up():
        back()
    screen("11-note-keys-gone")
    tap("Save")
    bring("Weird door", 3)
    screen("12-note-saved")


def quick_add():
    open_page("inbox", 4)
    screen("13-quick-add")
    print("     on screen:", [words for words, *_ in elements()][:40])
    tap("Note")
    screen("14-quick-add-open")
    type_words("Second key")
    screen("15-quick-add-typed")
    back()
    screen("16-quick-add-back-once")
    back()
    screen("17-quick-add-back-twice")
    assert is_in_front(), "two times Back left the app"
    assert find("Write it down"), "two times Back did not close the box"
    assert not keys_are_up(), "the keyboard came back after the box closed"
    tap("Note")
    assert keys_are_up(), "a second tap did not open the box"


def notepad():
    open_page("notepad", 4)
    screen("18-notepad")


def markdown():
    """The words get their looks while they are typed, and Enter goes on with a list."""
    open_page("inbox", 4)
    tap("Note")
    type_words("# The gate")
    shell("input keyevent KEYCODE_ENTER")
    type_words("It is **shut** and ==rusty==")
    shell("input keyevent KEYCODE_ENTER")
    type_words("- [ ] Find the key")
    shell("input keyevent KEYCODE_ENTER")
    type_words("Oil it")
    screen("22-markdown")
    said = " ".join(words for words, *_ in elements())
    assert "- [ ] Oil it" in said, f"Enter did not go on with the list: {said[:400]}"
    left, top, *_ = expect("# The gate")
    print("     box starts at", left, top)
    shell("input keyevent KEYCODE_ENTER")
    shell("input keyevent KEYCODE_ENTER")
    type_words("Done")
    screen("23-markdown-list-ended")


def session():
    open_page("game/id-1", 4)
    tap("Start session")
    # A page with a running clock is never still, so uiautomator can't read it from here on.
    time.sleep(2)
    screen("24-session")
    if find("Allow"):  # It asks once, when the first session starts.
        tap("Allow")
    shell("cmd statusbar expand-notifications")
    time.sleep(1.5)
    screen("25-notification")
    shell("cmd statusbar collapse")
    notices = shell("dumpsys notification --noredact").split("NotificationRecord(")
    notice = next((one for one in notices if f"pkg={app}" in one), "")
    assert "Lantern Hollow" in notice, "there is no notification"
    assert "android.showChronometer=Boolean (true)" in notice, "the notification has no running clock"
    print("     flags:", re.findall(r"flags=\S+", notice)[:1])


def lock():
    shell("locksettings set-pin 1234")
    try:
        open_page("lock", 4)
        screen("26-lock-page")
        tap("Lock with")
        time.sleep(1)
        screen("27-lock-asks")
        enter_pin()
        shell("input keyevent KEYCODE_HOME")
        time.sleep(1.5)
        shell("input keyevent KEYCODE_APP_SWITCH")
        time.sleep(2)
        screen("28-lock-recent-apps")
        shell("input keyevent KEYCODE_HOME")
        time.sleep(1)
        open_page("", 3)
        for _ in range(3):  # Puts the question away, so the page under it shows.
            if find("Unlock"):
                break
            back()
        screen("29-locked")
        expect("Unlock")
        tap("Unlock")
        enter_pin()
        assert not find("Unlock"), "the PIN did not open the app"
        screen("29-unlocked")
    finally:
        shell("locksettings clear --old 1234")
        shell(f"run-as {app} true; rm -f /data/data/{app}/shared_prefs/appLock.xml")


def enter_pin():
    shell("input text 1234")
    shell("input keyevent KEYCODE_ENTER")
    time.sleep(2)


def sharing_in():
    open_page("", 4)
    shell(
        f"am start -W -a android.intent.action.SEND -t text/plain "
        f"--es android.intent.extra.TEXT 'https://example.com/guide' "
        f"--es android.intent.extra.SUBJECT 'A guide to the gate' {app}"
    )
    expect("A guide to the gate", 8)
    screen("40-shared-link")
    tap("Cancel")  # It waits for an answer, also after the app was closed.
    assert not find("A guide to the gate"), "Cancel did not put it away"


def widget():
    """Puts the widget on the Home Screen the way a person would, from the menu of the app's icon."""
    open_page("game/id-1", 4)
    shell("input keyevent KEYCODE_HOME")
    time.sleep(2)
    width, height = size()
    swipe(width // 2, height * 8 // 10, width // 2, height * 2 // 10, 300)
    time.sleep(1)
    x, y = middle(expect("Press Pause"))
    shell(f"input swipe {x} {y} {x} {y} 1200")
    time.sleep(1.5)
    screen("41-icon-menu")
    expect("Voice memo", 3)
    tap("Widgets")
    time.sleep(2)
    screen("42-widget-list")
    x, y = width // 2, height * 76 // 100
    shell(f"input motionevent DOWN {x} {y}")
    time.sleep(1.2)
    for part in range(1, 6):
        shell(f"input motionevent MOVE {x} {y - part * height * 8 // 100}")
        time.sleep(0.2)
    screen("43-widget-lifted")
    shell(f"input motionevent UP {x} {y - 5 * height * 8 // 100}")
    time.sleep(3)
    shell("input keyevent KEYCODE_HOME")
    time.sleep(2)
    screen("44-widget")
    print("     on screen:", [words for words, *_ in elements()][:30])


def dragging():
    open_page("", 5)
    x, y = middle(bring("Glass Orchard", 3))
    shell(f"input motionevent DOWN {x} {y}")
    time.sleep(0.6)
    screen("19-lifted")
    for step in range(1, 6):
        shell(f"input motionevent MOVE {x + step * 20} {y - step * 40}")
    time.sleep(0.3)
    screen("20-dragged")
    shell(f"input motionevent UP {x + 100} {y - 200}")
    time.sleep(1.5)
    screen("21-dropped")


pages = [
    ("more", "options"), ("look", "look"), ("timer", "timer"), ("lock", "lock"), ("voice", "voice"),
    ("backup", "backup"), ("obsidian", "obsidian"), ("spreadsheet", "spreadsheet"), ("voice-memos", "voice-memos"),
    ("player", "player"), ("numbers", "numbers"), ("game/id-1/timeline", "timeline"), ("game/id-1/board", "board"),
    ("game/id-1/start", "welcome-back"), ("game/id-1/listen", "listen"), ("search", "search"), ("add-game", "add-game"),
    ("privacy", "privacy"), ("about", "about"), ("game/id-1/share", "share"),
]


def every_page():
    for path, name in pages:
        open_page(path, 2.5)
        screen(f"30-{name}")
        if find("Something went wrong"):
            raise AssertionError(f"{path} stopped working")
        if not is_running():
            raise AssertionError(f"{path} closed the app")


def write_pdf(path, pages=9):
    """A manual with words that can be found, written by hand so nothing has to be installed for it."""
    kids = " ".join(f"{4 + 2 * at} 0 R" for at in range(pages))
    parts = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        f"<< /Type /Pages /Kids [{kids}] /Count {pages} >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    for at in range(1, pages + 1):
        lines = [f"BT /F1 28 Tf 40 520 Td (Chapter {at}) Tj ET"]
        lines += [f"BT /F1 12 Tf 40 {490 - 20 * line} Td (Line {line} of chapter {at} is about the lamp.) Tj ET" for line in range(1, 20)]
        lines.append(f"BT /F1 12 Tf 40 505 Td ({'The ferryman waits here.' if at in (4, 7) else 'Nobody waits here.'}) Tj ET")
        words = "\n".join(lines)
        parts.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R >> >> /Contents {3 + 2 * at} 0 R >>")
        parts.append(f"<< /Length {len(words)} >>\nstream\n{words}\nendstream")
    text, starts = "%PDF-1.4\n", []
    for number, part in enumerate(parts, 1):
        starts.append(len(text))
        text += f"{number} 0 obj\n{part}\nendobj\n"
    table = "".join(f"{start:010} 00000 n \n" for start in starts)
    size = len(parts) + 1
    path.write_text(f"{text}xref\n0 {size}\n0000000000 65535 f \n{table}trailer\n<< /Size {size} /Root 1 0 R >>\nstartxref\n{len(text)}\n%%EOF\n")


files = f"/data/data/{app}/files"
long_page = "https://en.m.wikipedia.org/wiki/Strategy_guide"


def put_guides():
    """The made-up journal with a website, a video and a manual in it."""
    name = "ab" * 32
    with tempfile.TemporaryDirectory() as folder:
        journal = Path(folder) / "journal.db"
        shutil.copy(seed, journal)
        db = sqlite3.connect(journal)
        for id, manual, url, label in (
            ("tour-site", 0, long_page, "Tour site"),
            ("tour-video", 0, "https://www.youtube.com/watch?v=jNQXAC9IVRw", "Tour video"),
            ("tour-pdf", 1, f"pdf:{name}", "Tour manual"),
        ):
            at = "2026-01-01T10:00:00.000Z"
            db.execute(
                "INSERT INTO links (id, game_id, kind, is_manual, url, label, created_at, updated_at)"
                " VALUES (?, 'id-1', 'guide', ?, ?, ?, ?, ?)",
                (id, manual, url, label, at, at),
            )
        db.commit()
        db.close()
        put_journal(journal)
        pdf = Path(folder) / "manual.pdf"
        write_pdf(pdf)
        shell(f"mkdir -p {files}/guides")
        adb("push", pdf, f"{files}/guides/{name}.pdf")
        shell(f"chown -R $(stat -c %u:%g /data/data/{app}) {files} && restorecon -R {files}")


def read_journal(question):
    """Asks a copy of the journal on the phone. The app has to be stopped."""
    with tempfile.TemporaryDirectory() as folder:
        copy = Path(folder) / "journal.db"
        for end in ("", "-wal"):
            Path(f"{copy}{end}").write_bytes(adb("exec-out", f"cat {files}/SQLite/journal.db{end}", binary=True))
        db = sqlite3.connect(copy)
        rows = db.execute(question).fetchall()
        db.close()
        return rows


def website_guide():
    """A website comes back to the same spot of the same page."""
    put_guides()
    open_page("game/id-1/guide?link=tour-site", 8)
    expect("More for Tour site")
    screen("60-site")
    width, height = size()
    for _ in range(4):
        swipe(width // 2, height * 7 // 10, width // 2, height * 3 // 10)
    time.sleep(7)
    screen("61-site-further")
    back()
    time.sleep(2)
    stop()
    place = read_journal("SELECT place FROM links WHERE id = 'tour-site'")[0][0]
    print("    place kept:", place, flush=True)
    if not place or "/wiki/Strategy_guide" not in place or '"share":0,' in place:
        raise AssertionError("the place in the website was not kept")
    open_page("game/id-1/guide?link=tour-site", 10)
    screen("62-site-again")


def website_as_pdf():
    """The website that is open becomes a PDF of its own."""
    put_guides()
    open_page("game/id-1/guide?link=tour-site", 8)
    tap("More for Tour site")
    tap("Save as a PDF")
    # The message with "Open it" is gone before uiautomator has read a page this long.
    time.sleep(25)
    stop()
    saved = read_journal("SELECT id, label FROM links WHERE url LIKE 'pdf:%' AND id != 'tour-pdf'")
    print("     saved:", saved, flush=True)
    assert saved, "the website did not become a PDF"
    open_page(f"game/id-1/guide?link={saved[0][0]}", 5)
    expect("1 of ", 20)
    screen("63-site-as-pdf")


def video_guide():
    put_guides()
    open_page("game/id-1/guide?link=tour-video", 8)
    expect("More for Tour video")
    screen("64-video")


def pdf_guide():
    """The pages, a page by number, larger pages, a word that is found, and the place the next time."""
    put_guides()
    open_page("game/id-1/guide?link=tour-pdf", 4)
    expect("1 of 9")
    screen("65-pdf")
    width, height = size()
    swipe(width // 2, height * 7 // 10, width // 2, height * 2 // 10, 250)
    time.sleep(2)
    if find("1 of 9") and not find("2 of 9"):
        raise AssertionError("the pages did not scroll")
    tap("Page ", scrolls=False)
    type_words("6")
    tap("Go")
    expect("6 of 9")
    tap("Larger", scrolls=False)
    tap("Larger", scrolls=False)
    time.sleep(1.5)
    screen("66-pdf-larger")
    tap("Smaller", scrolls=False)
    tap("Smaller", scrolls=False)
    tap("Find a word", scrolls=False)
    type_words("ferryman")
    shell("input keyevent KEYCODE_ENTER")
    expect("2 of 2")  # The one on page 7 comes first from page 6.
    screen("67-pdf-found")
    tap("Next one")
    expect("1 of 2")
    tap("Close")
    expect("4 of 9")
    back()
    time.sleep(2)
    stop()
    open_page("game/id-1/guide?link=tour-pdf", 5)
    expect("4 of 9")
    back()
    screen("68-manual-window")


def wide():
    """About the size of a folding phone that is open."""
    shell("wm size 2076x2152")
    shell("wm density 390")
    open_page("", 6)
    screen("50-open-home")
    open_page("game/id-1", 4)
    screen("51-open-game")


adb("root")
adb("wait-for-device")
time.sleep(3)
adb("install", "-r", apk, timeout=300)
shell(f"pm grant {app} android.permission.POST_NOTIFICATIONS")
shell("settings put secure show_ime_with_hard_keyboard 1")

check("First start", first_start)
check("Home", home)
check("Held up", held_up)
check("Game page", game_page)
check("Writing a note", writing_a_note)
check("Quick add", quick_add)
check("Notepad", notepad)
check("Markdown", markdown)
check("Session", session)
check("Lock", lock)
check("Sharing in", sharing_in)
check("Dragging", dragging)
check("Widget", widget)
check("Every page", every_page)
check("Website guide", website_guide)
check("Website as PDF", website_as_pdf)
check("Video guide", video_guide)
check("PDF guide", pdf_guide)
check("Wide", wide)

print(f"{len(failures)} failed: {', '.join(failures)}" if failures else "All fine", flush=True)
sys.exit(1 if failures else 0)
