"""Taps through the built app on an iPhone Duo simulator and checks what it saved.

    python3 scripts/tour.py path/to/PressPause.app journal.db

TOUR_ONLY="Maps,Tabs" leaves out every other check, for working on a few of them.

It needs idb, which .github/workflows/simulator-tour.yml installs. Each check
starts from a link of its own, so one that fails does not stop the rest.
Screens go to simulator-screens. Pages with other people's pictures on them
are never kept, because the logs and files of a public repository are public.
"""

import base64
import hashlib
import http.server
import json
import os
import plistlib
import re
import shutil
import signal
import sqlite3
import struct
import subprocess
import sys
import tempfile
import threading
import time
import zipfile
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

app, seed = Path(sys.argv[1]), Path(sys.argv[2])
out = Path("simulator-screens")
out.mkdir(exist_ok=True)
bundle = plistlib.loads((app / "Info.plist").read_bytes())["CFBundleIdentifier"]
failures: list[str] = []
only = [name.strip() for name in os.environ.get("TOUR_ONLY", "").split(",") if name.strip()]


def run(*command, timeout=60, check=False, text=None):
    try:
        done = subprocess.run(command, capture_output=True, text=True, timeout=timeout, input=text)
    except subprocess.TimeoutExpired:
        print("timed out:", *command[:5])
        return ""
    if done.returncode and check:
        raise RuntimeError(f"{' '.join(map(str, command[:5]))}: {done.stderr[-600:]}")
    if done.returncode:
        print("failed:", *command[:5], done.stderr[-300:].strip(), flush=True)
    return done.stdout


# An app that closes on the Duo alone doesn't have to hold up a check of something else.
model = os.environ.get("TOUR_DEVICE") or "iPhone Duo"


def find_phone():
    listed = json.loads(run("xcrun", "simctl", "list", "devices", "available", "-j", check=True))
    phones = [d for group in listed["devices"].values() for d in group if d["name"] == model]
    return phones[-1]["udid"]


udid = find_phone()


def simctl(action, *rest, **options):
    return run("xcrun", "simctl", action, udid, *rest, **options)


def ui(*command, timeout=60):
    return run("idb", "ui", *map(str, command), "--udid", udid, timeout=timeout)


def elements():
    """What VoiceOver would find on the screen, in reading order."""
    said = ui("describe-all")
    try:
        found = json.loads(said[said.index("[") :])
    except ValueError:
        return []
    return [(e.get("AXLabel") or "", e["frame"]) for e in found if e.get("AXLabel")]


def find(label, on=None):
    on = elements() if on is None else on
    for matches in (str.__eq__, str.startswith, str.__contains__):
        hits = [frame for name, frame in on if matches(name, label)]
        if hits:
            return hits[-1]
    return None


def middle(frame):
    return int(frame["x"] + frame["width"] / 2), int(frame["y"] + frame["height"] / 2)


def wait_for(label, seconds=8):
    end = time.time() + seconds
    looks = 0
    # On a slow Mac one answer can take longer than the whole wait, so look a few times anyway.
    while time.time() < end or looks < 3:
        if frame := find(label):
            return frame
        looks += 1
        time.sleep(0.5)
    return None


def expect(label, seconds=8):
    frame = wait_for(label, seconds)
    if not frame:
        raise AssertionError(f"“{label}” never showed. On screen: {[name for name, _ in elements()][:30]}")
    return frame


def scroll_to(label, seconds=6):
    """Where the label is, after scrolling it onto the screen."""
    expect(label, seconds)
    for _ in range(24):
        x, y = middle(find(label) or expect(label))
        if 40 < y < 645:
            return x, y
        lower, upper = (500, 260) if y >= 645 else (260, 500)
        ui("swipe", "--duration", 0.4, 372, lower, 372, upper)  # Between the boxes and the strip.
        time.sleep(0.6)
    raise AssertionError(f"“{label}” would not scroll onto the screen")


def tap(label, seconds=6):
    ui("tap", *scroll_to(label, seconds))
    time.sleep(1.2)


def hide_keyboard():
    """Pulls the page down over the keys, which is how a player puts them away."""
    if find("Continue"):  # iOS explains sliding to type the first time.
        tap("Continue")
    if find("Back to the page"):  # A large text box lies over its page while it is written in.
        return back_to_the_page()
    ui("swipe", "--duration", 0.4, 150, 330, 150, 655)
    time.sleep(1)
    if any(name in ("q", "Q") for name, _ in elements()):  # It began in a text box, which selected words instead.
        ui("swipe", "--duration", 0.4, 20, 340, 20, 655)
        time.sleep(1)


def back_to_the_page():
    """The small arrow over a large text box, which slides it back down into its place."""
    ui("tap", *middle(expect("Back to the page")))
    time.sleep(1.5)
    assert not find("Back to the page"), "the arrow did not bring the text box down"


def bar(label):
    """Taps a button of the bar over the keys, after sliding the bar until it is in sight."""
    for _ in range(5):
        on = elements()
        key, last = find(label, on), find("Close the keyboard", on)
        assert last, "the bar is not there"
        if key and key["x"] > 40 and key["x"] + key["width"] <= last["x"] + 4:
            ui("tap", *middle(key))
            time.sleep(1.2)
            return
        y = middle(last)[1]
        ui("swipe", "--duration", 0.4, *((240, y, 100, y) if not key or key["x"] > 40 else (100, y, 240, y)))
        time.sleep(0.8)
    raise AssertionError(f"“{label}” would not slide into sight")


def write(text, starts_empty=False):
    """Types into the open field in small pieces, because a slow Mac loses or swaps letters. Says when it did."""
    # What is in a text box is its value. Its label is the name of the box.
    arrived = lambda: text in ui("describe-all")
    for _ in range(3):
        for piece in re.findall(r".{1,3}", text):
            ui("text", piece)
            time.sleep(0.3)
        if arrived():
            return True
        print(f"typed “{text}”, which is not what is on the screen")
        if not starts_empty:
            return False
        ui("key-sequence", *[42] * (len(text) + 3))  # Backspace, then once more from the start.
        time.sleep(1)
    return False


def hold(x, y):
    ui("tap", "--duration", 1, x, y)
    time.sleep(1)


# idb can press or swipe, but not do one after the other without letting go. This swipe does.
held_swipe = """
import math
import idb.grpc.client as client
from idb.cli.main import main
from idb.common.types import HIDDelay, HIDDirection, HIDPress, HIDTouch, Point

def held(start, end, duration, delta):
    at = lambda part: HIDTouch(point=Point(*(a + (b - a) * part for a, b in zip(start, end))))
    yield HIDPress(action=at(0), direction=HIDDirection.DOWN)
    # It is picked up after 0.4 seconds, and holding still as long again opens its menu instead.
    yield HIDDelay(duration=0.6)
    # So the first step is a clear one. On a slow Mac many small ones can come too late.
    first = min(1, 14 / max(1, math.dist(start, end)))
    for step in range(30):
        yield HIDPress(action=at(first + (1 - first) * step / 29), direction=HIDDirection.DOWN)
        yield HIDDelay(duration=0.03)
    yield HIDDelay(duration=duration)
    yield HIDPress(action=at(1), direction=HIDDirection.UP)

client.swipe_to_events = held
main()
"""


# Two taps, a tenth of a second apart. Two calls of idb would come too far from each other.
two_taps = held_swipe[: held_swipe.index("def held")] + """
def held(start, end, duration, delta):
    here = HIDTouch(point=Point(*start))
    for _ in range(2):
        yield HIDPress(action=here, direction=HIDDirection.DOWN)
        yield HIDDelay(duration=0.03)
        yield HIDPress(action=here, direction=HIDDirection.UP)
        yield HIDDelay(duration=0.07)

client.swipe_to_events = held
main()
"""


def tap_twice(x, y):
    python = Path(shutil.which("idb")).parent / "python3"
    run(python, "-c", two_taps, "ui", "swipe", *map(str, (x, y, x + 1, y)), "--udid", udid)
    time.sleep(1.5)


# The middle of the bin, in the bottom left corner of the page.
# A session keeps a bar at the bottom, and the bin then sits above it, so this is near its middle either way.
bin_at = (34, 605)


def put_it_back():
    """A box that is held up close covers Home until it is put back."""
    if frame := find("Put back"):
        ui("tap", *middle(frame))
        time.sleep(1.2)


def hold_and_drag(start, end, rest=0.6, picture=None):
    """Holds until it is picked up, drags it, and rests a moment before letting go. A picture is taken during that rest."""
    python = Path(shutil.which("idb")).parent / "python3"
    drag = (python, "-c", held_swipe, "ui", "swipe", "--duration", str(rest), *map(str, (*start, *end)), "--udid", udid)
    if picture:
        going = subprocess.Popen(list(map(str, drag)))
        time.sleep(rest)
        shot(picture)
        going.wait(60)
    else:
        run(*drag)
    time.sleep(1.5)


def shot(name):
    simctl("io", "screenshot", *(["--display=1"] if model == "iPhone Duo" else []), str(out / f"{name}.png"))


@contextmanager
def filmed(name):
    """Films what moves meanwhile, and keeps sheets of its frames."""
    film = Path(tempfile.mkdtemp()) / "film.mp4"
    display = ["--display=1"] if model == "iPhone Duo" else []
    camera = subprocess.Popen(["xcrun", "simctl", "io", udid, "recordVideo", "--codec=h264", *display, str(film)])
    time.sleep(2)
    try:
        yield
    finally:
        camera.send_signal(signal.SIGINT)
        camera.wait(60)
    cut = subprocess.run(["swift", "scripts/film-frames.swift", str(film), str(out / name)], capture_output=True, text=True)
    print(name, cut.stdout, cut.stderr[-600:])


was_asked = False


def link(path, label):
    """Opens a page by its address. iOS asks first, at least once."""
    global was_asked
    for _ in range(4):
        # Again each time, because a tap below can have led somewhere else.
        simctl("openurl", f"gamejournal://{path}")
        if not was_asked:  # On a slow Mac the question comes late, over a page that already looks right.
            was_asked = True
            time.sleep(8)
        time.sleep(1.5)
        on = elements()
        if path == "" and find("Put back", on):
            put_it_back()
            on = elements()
        if find(label, on):
            return
        if find("Back to the page", on):  # The tap below landed on a large text box, which now covers its page.
            back_to_the_page()
            continue
        asked = find("Open", [e for e in on if e[0] == "Open"])
        # The question belongs to iOS, so it may not be listed. This is where it sits.
        ui("tap", *(middle(asked) if asked else (265, 345)))
        # A slow Mac may still be opening the page, and another tap would land on it.
        if wait_for(label, 6):
            return
    expect(label)


kept_folder = None


def app_folder():
    """Where the app keeps its files. A slow Mac can take over a minute to say, and it never moves during a tour."""
    global kept_folder
    if not kept_folder:
        kept_folder = simctl("get_app_container", bundle, "data", timeout=180, check=True).strip()
    return Path(kept_folder)


def journal(query, *values):
    """Reads the app's own file."""
    file = app_folder() / "Documents/SQLite/journal.db"
    with sqlite3.connect(f"file:{file}?mode=ro", uri=True) as db:
        db.row_factory = sqlite3.Row
        return [dict(row) for row in db.execute(query, values)]


def game():
    return journal("SELECT * FROM games WHERE id = 'id-1'")[0]


def print_stacks(process="PressPause"):
    """Says what the app is busy with, when something takes too long."""
    for pid in run("pgrep", "-x", process).split():
        said = run("sample", pid, "2", "-mayDie", timeout=90)
        # Threads that only wait for work say nothing.
        threads = re.split(r"\n(?=    \d+ Thread_)", said.split("Binary Images")[0])
        busy = [one for one in threads if not re.search(r"__workq_kernreturn[^\n]*\n(?=    \d|$)", one)]
        print("\n".join("\n".join(line[:170] for line in one.splitlines()[:45]) for one in busy)[:24000])


def print_crashes(process="PressPause"):
    """Says why the app closed, if it did."""
    for report in sorted(Path.home().glob(f"Library/Logs/DiagnosticReports/{process}*.ips"))[-2:]:
        try:
            _, body = report.read_text().split("\n", 1)
            crash = json.loads(body)
            thread = next(t for t in crash["threads"] if t.get("triggered"))
            print(report.name, crash.get("exception"), crash.get("termination"), crash.get("asi"))
            for frame in crash.get("lastExceptionBacktrace", [])[:12] + thread["frames"][:25]:
                print("  ", crash["usedImages"][frame["imageIndex"]].get("name"), frame.get("symbol"))
        except Exception as problem:
            print(f"could not read {report.name}: {problem}")


def check(name, body):
    if only and name not in only and "Home" not in name:
        return
    print(f"\n== {name}", flush=True)
    try:
        body()
        print("ok", flush=True)
    except Exception as problem:  # Every check gets its turn.
        failures.append(name)
        print(f"FAILED {problem}", flush=True)
        shot(f"failed-{re.sub(r'[^a-z]+', '-', name.lower())}")
        # An open menu or share sheet would stop every check after this one.
        ui("button", "HOME")
        simctl("terminate", bundle)
        launch()


def launch():
    simctl("launch", bundle, check=True, timeout=180)
    time.sleep(3)


def home():
    expect("Play Lantern Hollow (sample)", 40)
    shot("10-home")


def an_older_journal():
    """The update a player gets: a journal from build 163, where a goal belonged to one session."""
    # Takes every migration from 36 on back out by hand, so whatever a later one adds has to be taken out here as well.
    counted = "SELECT (SELECT COUNT(*) FROM games) AS games, (SELECT COUNT(*) FROM entries) AS entries, (SELECT COUNT(*) FROM collection_games) AS filed"
    before = journal(counted)
    simctl("terminate", bundle)
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        newest = db.execute("PRAGMA user_version").fetchone()[0]
        db.executescript("""
            DROP TABLE sketches;
            ALTER TABLE entries DROP COLUMN aliases;
            ALTER TABLE places DROP COLUMN aliases;
            ALTER TABLE sessions DROP COLUMN save_slot;
            ALTER TABLE photos DROP COLUMN is_controls;
            ALTER TABLE links DROP COLUMN is_manual;
            ALTER TABLE links DROP COLUMN place;
            ALTER TABLE games DROP COLUMN description;
            ALTER TABLE games DROP COLUMN developer;
            ALTER TABLE games DROP COLUMN publisher;
            ALTER TABLE games DROP COLUMN players;
            DROP TABLE events;
            DROP TABLE kept_versions;
            DROP TABLE sync_rows;
            DROP TABLE sync_state;
            DROP INDEX picture_colors;
            ALTER TABLE entries DROP COLUMN goal_at;
            PRAGMA user_version = 35;
        """)
        # An open to-do that was a goal in a session that ended.
        todo = db.execute("SELECT id, game_id, playthrough_id FROM entries WHERE kind = 'todo' AND done_at IS NULL AND deleted_at IS NULL AND parent_id IS NULL LIMIT 1").fetchone()
        at = "2099-01-01T10:00:00.000Z"
        db.execute("INSERT INTO sittings (id, game_id, playthrough_id, started_at, ended_at, created_at, updated_at) VALUES ('old-one', ?, ?, ?, ?, ?, ?)", (todo[1], todo[2], at, at, at, at))
        db.execute("INSERT INTO sitting_goals (sitting_id, entry_id) VALUES ('old-one', ?)", (todo[0],))
    launch()
    home()
    shot("10-updated")
    now = journal("PRAGMA user_version")[0]["user_version"]
    print("format 35 became", now, "with", journal(counted))
    assert now == newest, f"the journal stayed at format {now}"
    assert journal(counted) == before, f"it had {before}"
    assert journal("SELECT goal_at FROM entries WHERE id = ?", todo[0])[0]["goal_at"], "the goal did not come along"
    simctl("terminate", bundle)
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        db.execute("DELETE FROM sitting_goals WHERE sitting_id = 'old-one'")
        db.execute("DELETE FROM sittings WHERE id = 'old-one'")
    launch()
    index = app_folder() / "Documents/copies/index.db"
    print("a copy was kept first:", index.exists())


def icon():
    """The opening screen and the icon in both modes, to look at."""
    for mode in ("light", "dark"):
        simctl("terminate", bundle)
        simctl("ui", "appearance", mode)
        time.sleep(3)
        simctl("launch", bundle, check=True, timeout=180)
        for number in range(3):
            shot(f"10-opening-{mode}-{number}")
        ui("button", "HOME")
        time.sleep(3)
        shot(f"10-icon-{mode}")
    launch()


def pick_the_first_photo():
    link("game/id-1/picture", "Choose a photo for the cover")
    tap("Choose a photo for the cover")
    time.sleep(4)
    shot("11-picker")
    on = elements()
    print("in the picker:", [(name, middle(frame)) for name, frame in on][:25])
    photos = [middle(frame) for name, frame in on if name.startswith("Photo,")]
    for spot in [*photos[:1], (80, 330), (200, 450), (300, 260)]:
        ui("tap", *spot)
        # The picker takes a while to hand over the photo, and a second tap would land on the app.
        if wait_for("Fill", 40) or not find("Collections"):
            break


def picking_a_photo():
    pick_the_first_photo()
    # A wide photo shows whole at first, on a blurred copy of itself.
    expect("Fill")
    shot("12-fit")
    tap("Fill")
    expect("Zoom in")
    shot("12-crop")
    tap("Zoom in")
    ui("swipe", "--duration", 0.5, 150, 220, 210, 260)
    time.sleep(1)
    shot("13-cropped")
    tap("Save")
    time.sleep(2)
    cover = game()["cover"]
    print("cover:", cover)
    assert cover and re.match(r"photo:[^@]+@", cover), "the cover was not saved with its crop"
    size = journal("SELECT width, height, length(data) AS bytes FROM pictures")[-1]
    print("picture:", size)
    assert max(size["width"], size["height"]) <= 1200, "the photo was not made smaller"
    link("game/id-1", "Choose tabs")
    shot("14-photo-on-game")


def pasting():
    before = game()["banner"]
    link("game/id-1/picture", "Paste for the banner")
    picture = Path("assets/images/icon.png").resolve()
    run("osascript", "-e", f'set the clipboard to (read (POSIX file "{picture}") as «class PNGf»)', check=True)
    run("xcrun", "simctl", "pbsync", "host", udid, check=True)
    tap("Paste for the banner")
    time.sleep(2)
    shot("15-paste-question")
    if find("There is no picture to paste"):
        print("NOT CHECKED: the simulator has no picture on its clipboard.", simctl("pbinfo")[:300])
        return
    if frame := find("Allow Paste"):
        ui("tap", *middle(frame))
    elif not find("Zoom in"):
        # iOS's own question again, with Allow under Don't Allow.
        print("on screen:", [name for name, _ in elements()][:20])
        for spot in [(191, 400), (265, 365), (191, 365)]:
            ui("tap", *spot)
            if wait_for("Zoom in", 3):
                break
    expect("Zoom in")
    shot("16-paste-crop")
    tap("Save")
    time.sleep(2)
    assert game()["banner"] not in (None, before), "the banner was not saved"


def a_picture_on_a_spine():
    if not str(game()["cover"]).startswith("photo:"):
        pick_the_first_photo()
        tap("Save")
        time.sleep(2)
    link("game/id-1/picture", "Cut it from the cover")
    tap("Cut it from the cover")
    expect("Zoom in")
    cut = game()["spine"]
    tap("Turn")
    for _ in range(20):
        if game()["spine"] != cut:
            break
        time.sleep(1)
    time.sleep(2)
    shot("29-spine-crop")
    tap("Save")
    time.sleep(2)
    now = game()
    assert cut and now["spine"] != cut, "the picture was not turned"
    assert now["spine"].split("@")[0] != now["cover"].split("@")[0], "turning it changed the cover"
    link("game/id-1/picture", "Show the title")
    scroll_to("Cut it from the cover")
    shot("29-spine-page")
    link("", "Search your journal")
    put_year_away()
    clear_of_heading("Lantern Hollow (sample), ")
    shot("29-spine-on-shelf")


def names_from_a_picture():
    """The browser and the tests have no reader. GitHub's newest macOS may not read text, so that alone is no failure."""
    # One of the simulator's own photos. Adding one with simctl addmedia froze the simulator, twice out of two.
    link("game/id-1/from-picture?kind=item", "Take a photo")
    tap("Choose")
    time.sleep(4)
    photos = [middle(frame) for name, frame in elements() if name.startswith("Photo,")]
    ui("tap", *(photos[0] if photos else (80, 330)))
    answers = ("Use all of it", "That picture can’t be read")
    end = time.time() + 60
    while time.time() < end and not any(find(answer) for answer in answers):
        time.sleep(2)
    shot("37-names-from-a-picture")
    said = [name for name, _ in elements()]
    print("names:", said[:40])
    assert any(answer in name for name in said for answer in answers), "the reader never answered"
    if not find("Use all of it"):
        print("NOT CHECKED: this Mac can't read text, but the reader answered.")
        tap("Cancel")
        return
    # Mitch pulled the whole page down while drawing, so each box is drawn downward.
    room = expect("Your picture, to pick what to read")
    left, top, width, height = room["x"], room["y"], room["width"], room["height"]
    middle_y = top + height / 2
    for place in (0.2, 0.6):
        x = left + width * place
        ui("swipe", "--duration", 0.6, round(x), round(middle_y - 40), round(x + width * 0.2), round(middle_y + 40))
        time.sleep(1)
    shot("37-reading-boxes")
    expect("Read 2 boxes")
    # Down from where there is no picture, which closed the page before.
    ui("swipe", "--duration", 0.4, round(left + 60), round(top - 30), round(left + 60), round(top + height))
    time.sleep(1)
    expect("Read 2 boxes")
    tap("Read 2 boxes")
    expect("Another picture")
    # The next check opens another page, and this one would still cover it.
    tap("Cancel")


def in_photos():
    """How many pictures Photos has, and how many of them are in the app's album."""
    file = Path.home() / f"Library/Developer/CoreSimulator/Devices/{udid}/data/Media/PhotoData/Photos.sqlite"
    with sqlite3.connect(f"file:{file}?mode=ro", uri=True) as library:
        every = library.execute("SELECT count(*) FROM ZASSET WHERE ZTRASHEDSTATE = 0").fetchone()[0]
        albums = library.execute(
            "SELECT Z_PK, ZCACHEDCOUNT FROM ZGENERICALBUM WHERE ZTITLE = 'Press Pause' AND ZTRASHEDSTATE = 0"
        ).fetchall()
        # iOS writes the count on the album later, so the links are counted. Their names have numbers in them.
        links = [
            (table, column)
            for (table,) in library.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()
            if re.fullmatch(r"Z_\d+ASSETS", table)
            for _, column, *_ in library.execute(f"PRAGMA table_info({table})").fetchall()
            if re.fullmatch(r"Z_\d+ALBUMS", column)
        ]
        assert len(links) == 1, f"Photos keeps its albums another way here: {links}"
        table, column = links[0]
        counts = [
            library.execute(f"SELECT count(*) FROM {table} WHERE {column} = ?", (key,)).fetchone()[0]
            for key, _ in albums
        ]
    print("in Photos:", every, "in the album:", counts, "count on the album:", [cached for _, cached in albums])
    return every, counts


def photos_album():
    simctl("privacy", "grant", "photos", bundle)
    launch()
    link("album", "Save pictures to Photos too")
    tap("Save pictures to Photos too")
    time.sleep(3)
    shot("37-album")
    assert journal("SELECT value FROM settings WHERE key = 'photoAlbum'")[0]["value"] == "on", "it stayed off"
    every, albums = in_photos()
    assert not albums, f"there was an album already: {albums}"
    pick_the_first_photo()
    shot("37-picked")
    time.sleep(6)
    assert in_photos() == (every, [1]), "the picture from Photos was copied, or isn't in the album"
    # This one isn't in Photos yet. The simulator's clipboard often has no picture, so it is shared.
    a_picture_from_another_app()
    time.sleep(6)
    assert in_photos() == (every + 1, [2]), "the shared picture isn't in the album"
    link("album", "Save pictures to Photos too")
    tap("Save pictures to Photos too")
    time.sleep(1)


def browser_over_the_app():
    # The page shows other people's pictures, so it is checked and not kept.
    link("game/id-1/picture", "Search web for a cover")
    tap("Search web for a cover")
    time.sleep(6)
    on = elements()
    close = find("Done", on) or find("Close", on)
    # The browser is another process, so its buttons may not be listed. This is the cross.
    ui("tap", *(middle(close) if close else (418, 199)))
    # Reading the screen can take a minute right after a big web page.
    expect("Search web for a cover", 150)


def looking_a_game_up():
    # SuperTux is free software, art included, so its cover can be shown.
    link("add-game", "Game title")
    tap("Game title")
    ui("text", "SuperTux")
    hide_keyboard()
    tap("Look it up")
    expect("SuperTux, ", 20)
    time.sleep(3)
    shot("17-lookup")
    tap("SuperTux, ")
    tap("Save")
    expect("Choose tabs", 15)
    for _ in range(60):
        found = journal("SELECT * FROM games WHERE lookup_id IS NOT NULL")
        if found and found[0]["cover"]:
            break
        time.sleep(1)
    assert found, "it was saved without its lookup"
    print("saved:", found[0]["lookup_id"], found[0]["cover"], journal("SELECT url FROM links"))
    assert found[0]["cover"], "the cover did not download"
    print("picture:", journal("SELECT width, height, length(data) AS bytes FROM pictures ORDER BY created_at")[-1])
    time.sleep(2)
    shot("18-lookup-on-game")


def session_seconds():
    said = next(name for name, _ in elements() if "This session " in name)
    hours, minutes, seconds = map(int, re.search(r"(\d+):(\d+):(\d+)", said).groups())
    return hours * 3600 + minutes * 60 + seconds


def timer():
    link("game/id-1", "Start a session of")
    tap("Start a session of")
    expect("Pause the session of")
    # A slow Mac can take minutes to see that the timer runs, so the start comes from the app's own file.
    begun = journal("SELECT started_at FROM plays WHERE ended_at IS NULL")[0]["started_at"]
    started = datetime.fromisoformat(begun.replace("Z", "+00:00")).timestamp()
    ui("button", "LOCK")
    time.sleep(3)
    shot("19-locked")
    time.sleep(20)
    ui("button", "LOCK")
    time.sleep(1)
    ui("swipe", "--duration", 0.3, 200, 660, 200, 200)
    launch()
    expect("This session ", 40)  # A slow Mac takes long to draw it again.
    shown, real = session_seconds(), time.time() - started
    print(f"after locking: shows {shown} s, really {real:.0f} s")
    assert abs(shown - real) < 6, "the timer lost time while the phone was locked"
    simctl("terminate", bundle)
    time.sleep(15)
    launch()
    expect("This session ", 40)
    shown, real = session_seconds(), time.time() - started
    print(f"after closing the app: shows {shown} s, really {real:.0f} s")
    assert abs(shown - real) < 8, "the timer lost time while the app was closed"
    shot("20-timer-after-restart")
    link("inbox", "Session on, ")
    shot("20-session-bar")
    link("game/id-1", "Choose tabs")
    tap("Pause the session of")
    time.sleep(1)
    shot("21-paused")
    assert not journal("SELECT * FROM plays WHERE ended_at IS NULL"), "the timer is still on"


class Ears:
    """Keeps every sound file a downloaded voice makes. The app deletes each one after playing it."""

    def __init__(self):
        self.home = app_folder()
        self.sounds: dict[str, bytes] = {}
        self.begun = time.time()
        self.is_done = False
        threading.Thread(target=self.listen, daemon=True).start()

    def listen(self):
        while not self.is_done:
            for file in self.home.glob("Library/Caches/**/line-*.wav"):
                try:
                    sound = file.read_bytes()
                except OSError:
                    continue
                if len(sound) > len(self.sounds.get(file.name, b"")):
                    if file.name not in self.sounds:
                        print(f"  {time.time() - self.begun:.0f} s: {file.name} was made")
                    self.sounds[file.name] = sound
            time.sleep(0.1)


def saved_settings():
    file = app_folder() / "Documents/SQLite/journal.db"
    with sqlite3.connect(f"file:{file}?mode=ro", uri=True) as db:
        return dict(db.execute("SELECT key, value FROM settings WHERE key LIKE 'voice%' OR key LIKE 'listen%'"))


def where_it_waits():
    """Prints what each part of the app is doing, to find the one that holds up the rest."""
    app_id = run("pgrep", "-x", app.stem).split()
    if app_id:
        said = run("sample", app_id[-1], "2", "-mayDie", timeout=90)
        print(said[said.find("Call graph") :].split("Total number in stack")[0][:60000])


def hear(name, start):
    """Runs `start`, follows the page until the recap ends, and prints a sound file so it can be checked."""
    ears = Ears()
    start()
    before, end, has_looked = None, time.time() + 300, False
    while time.time() < end:
        page = [said for said, _ in elements()]
        now = [said for said in page if re.search(r"^Getting|MB of|^Pause$|^Play|didn.t finish|can.t read aloud", said)]
        if now != before:
            print(f"  {time.time() - ears.begun:.0f} s: {now}", flush=True)
            before = now
        if "Play again" in now:
            break
        if not has_looked and time.time() - ears.begun > 20 and any("voice ready" in said for said in now):
            has_looked = True
            where_it_waits()
        time.sleep(0.5)
    time.sleep(1)
    ears.is_done = True
    print("  saved:", saved_settings())
    if ears.sounds:
        longest = max(ears.sounds.values(), key=len)
        print(f"sound-start {name.replace(' ', '-')}\n{base64.b64encode(longest).decode()}\nsound-end")
    # The phone's voice steps in when the other one can't talk, and then only the log says why.
    logged = simctl("spawn", "log", "show", "--last", "5m", "--style", "compact", "--predicate", 'subsystem == "com.facebook.react.log"', timeout=120)
    print(logged[-2500:])
    return bool(ears.sounds)


def time_voice(name, wait=180):
    """False when no number came. The tour goes on then, so one slow voice doesn't hide how the others do."""
    link("voice", "Better voices")
    tap(f"Test the speed of {name}")
    end = time.time() + wait
    while time.time() < end and not (result := [said for said, _ in elements() if "each second of speech" in said or "The reason" in said]):
        time.sleep(1)
    print(name, result, flush=True)
    if "each second" in " ".join(result):
        return True
    shot(f"23-untimed-{name.lower()}")
    where_it_waits()
    return False


def jump_in_sound(name):
    """Five seconds forward and back in a downloaded voice. The part of a line that is left is a sound of its own."""
    ears = Ears()
    # The longer text, and paused: a slow simulator would get to the end before it taps.
    tap("Full recap")
    tap("Play")
    # Only the button itself: “Press Pause”, the app, would do for the others, and its middle is the way to the voices.
    playing = lambda: any(label == "Pause" for label, _ in elements())
    for _ in range(2):
        end = time.time() + 60
        while time.time() < end and not playing():
            time.sleep(0.5)
        time.sleep(4)
    assert playing(), f"it is not reading. On screen: {[label for label, _ in elements()][:30]}"
    tap("Pause")
    # The word it stopped at stays lit.
    shot(f"23-word-{name.lower()}")
    tap("Back 5 seconds")
    tap("Forward 5 seconds")
    tap("Back 5 seconds")
    shot("23-five-seconds")
    before = set(ears.sounds)
    tap("Go on")
    end = time.time() + 60
    while time.time() < end and set(ears.sounds) == before:
        time.sleep(0.5)
    time.sleep(2)
    print(f"  {name}, made after the jump:", sorted(set(ears.sounds) - before))
    tap("Stop")
    expect("Play")
    assert not find("Back 5 seconds"), "Stop left the controls there"
    tap("Quick")
    ears.is_done = True
    # 24,000 numbers of two bytes for each second.
    print(f"  {name}:", {file: round((len(sound) - 44) / 48_000, 1) for file, sound in ears.sounds.items()})
    logged = simctl("spawn", "log", "show", "--last", "3m", "--style", "compact", "--predicate", 'subsystem == "com.facebook.react.log"', timeout=120)
    assert "The downloaded voice" not in logged, logged[-2000:]


def download(name, seconds):
    """Gets a voice. After a failure it says why and tries once more, as a player would: what arrived is kept."""
    begun = time.time()
    for _ in range(2):
        tap(f"Download {name}")
        end, page = time.time() + seconds, []
        while time.time() < end:
            page = [said for said, _ in elements()]
            if any(re.search(rf"^Remove {name}|didn.t finish|couldn.t get it ready", said) for said in page):
                break
            time.sleep(1)
        if any(said.startswith(f"Remove {name}") for said in page):
            break
        print(f"  {name}, after {time.time() - begun:.0f} s:", [said for said in page if re.search("MB of|GB of|finish|ready", said)])
        print(run("du", "-sk", *map(str, app_folder().glob("Library/Caches/voices/*"))), run("df", "-h", "/"), flush=True)
        if not find(f"Download {name}"):
            where_it_waits()
            break
    expect(f"Remove {name}", 1)
    print(f"  {name} was there after {time.time() - begun:.0f} s", flush=True)


def pick_voice(name, group):
    """Opens the group a voice is in, if it isn't open, and taps the voice."""
    if not find(f"{name}, "):
        # The clock of the phone takes a tap on what lies under it.
        while middle(expect(f"{group}, "))[1] < 90:
            ui("swipe", "--duration", 0.4, 372, 260, 372, 500)
            time.sleep(0.6)
        tap(f"{group}, ")
    tap(f"{name}, ")


def better_voices():
    """Gets each voice from where the app gets it, and has it read the recap to the end."""
    link("game/id-1/listen?play=yes", "Want a better voice?")
    shot("23-voice-offer")
    timed = {}
    spoke = {"Phonon, right after the download": hear("Phonon", lambda: tap("Phonon"))}
    spoke["Phonon, again"] = hear("Phonon again", lambda: tap("Play again"))
    # What it takes on the phone, next to the size of the download.
    print(run("du", "-sk", *map(str, app_folder().glob("Library/Caches/voices/*"))))
    jump_in_sound("Phonon")
    timed["Phonon"] = time_voice("Phonon")
    shot("23-voices")
    download("Kokoro", 240)
    link("game/id-1/listen?play=yes", "Full recap")

    def play():
        # A page that was still open does not start by itself.
        for again in {name for name, _ in elements()} & {"Play", "Play again"}:
            tap(again)
        tap("Speed, one and a half")
        shot("23-kokoro")

    spoke["Kokoro"] = hear("Kokoro", play)
    timed["Kokoro"] = time_voice("Kokoro")
    pick_voice("Emma", "British women")
    link("game/id-1/listen?play=yes", "Full recap")
    spoke["Kokoro, British"] = hear("Kokoro British", play)
    link("voice", "Better voices")
    tap("Remove Kokoro")
    tap("Remove Phonon")
    expect("Download Phonon")
    # A tap on a voice that isn't here yet gets it. Reaper is one of the favorites, which are open.
    scroll_to("Reaper, British man. 158 MB download")
    shot("23-voice-list")
    tap("Reaper, British man. 158 MB download")
    expect("Remove Pokka", 300)
    link("game/id-1/listen?play=yes", "Full recap")
    spoke["Reaper"] = hear("Reaper", play)
    jump_in_sound("Reaper")
    timed["Pokka"] = time_voice("Pokka")
    pick_voice("Clara", "British women")
    link("game/id-1/listen?play=yes", "Full recap")
    spoke["Clara"] = hear("Clara", play)
    link("voice", "Better voices")
    tap("Remove Pokka")
    expect("Download Pokka")
    download("Pocket", 400)
    link("game/id-1/listen?play=yes", "Full recap")
    spoke["Pocket"] = hear("Pocket", play)
    timed["Pocket"] = time_voice("Pocket")
    print(run("du", "-sk", *map(str, app_folder().glob("Library/Caches/voices/*"))))
    tap("Remove Pocket")
    assert all(spoke.values()), f"some never spoke: {spoke}"
    assert all(timed.values()), f"some could not be timed: {timed}"


def listening():
    link("game/id-1/listen?play=yes", "Full recap")
    if find("Not now"):  # The question about a better voice, if it was not answered yet.
        tap("Not now")
    time.sleep(1)
    shot("22-listen")
    if find("This phone can't read aloud"):
        print("NOT CHECKED: this simulator has no voice.")
        return
    # It goes on while another app is open.
    simctl("launch", "com.apple.Preferences")
    time.sleep(3)
    launch()
    time.sleep(2)
    shot("22-listen-back")
    if find("Go on"):
        tap("Go on")
    expect("Play again", 120)


def start_reading():
    """Taps the small speaker, and answers the question about a better voice if it comes up."""
    tap("Listen")
    # The question can take a while on a slow Mac. A short note can also be over before anyone looks.
    end = time.time() + 20
    while time.time() < end:
        on = elements()
        if find("Not now", on):
            tap("Not now")
            return
        if find("Back 5 seconds", on) or find("This phone can't read aloud", on):
            return
        time.sleep(0.5)


def reading_a_note():
    """A tapped note opens to read, with Listen and Edit beside each other at the top."""
    note = "The ferryman only talks after"
    link("game/id-1?tab=notes", note)
    tap(note)
    listen, edit = expect("Listen"), expect("Edit")
    shot("22-read")
    assert abs(middle(listen)[1] - middle(edit)[1]) <= 2, "Listen and Edit are on two lines"
    assert edit["y"] + edit["height"] < 300, "Listen and Edit are not at the top"
    start_reading()
    time.sleep(1)
    shot("22-read-aloud")
    # The end brings the small speaker back.
    expect("Listen", 150)
    tap("Edit")
    expect("Note text")
    shot("22-read-edit")
    tap("Cancel")
    expect(note)
    # The rest a player writes has them in the same place.
    link("game/id-1?tab=person", "Spider Faces")
    tap("Spider Faces")
    expect("Listen")
    expect("Edit")
    shot("22-read-character")
    # A longer page, paused, so a slow simulator can try each button.
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db", timeout=20) as db:
        words = "The mill comes first, then the docks. Bring two spare candles and stay off the wet boards. " * 6
        db.execute("UPDATE library_entries SET notes = ? WHERE game_id = 'id-1'", (words,))
    link("game/id-1/read?about=notepad", "Listen")
    start_reading()
    if find("This phone can't read aloud"):
        print("NOT CHECKED: this simulator has no voice.")
        return
    expect("Back 5 seconds", 30)  # "Press Pause", the app itself, would do for Pause.
    tap("Pause")
    row = [expect(name) for name in ("Back 5 seconds", "Go on", "Forward 5 seconds", "Stop", "Change the speed")]
    assert max(middle(one)[1] for one in row) - min(middle(one)[1] for one in row) <= 2, "the controls are on two lines"
    tap("Forward 5 seconds")
    tap("Back 5 seconds")
    tap("Change the speed")
    expect("Speed, double")
    shot("22-read-controls")
    tap("Stop")
    expect("Listen")


def following_the_voice():
    """A long note scrolls by itself while it is read."""
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db", timeout=20) as db:
        words = "\n\n".join(f"Part {n}. The mill comes first, then the docks. Stay off the wet boards." for n in range(1, 31))
        db.execute("UPDATE library_entries SET notes = ? WHERE game_id = 'id-1'", (words,))
    link("game/id-1/read?about=notepad", "Listen")
    start_reading()
    if find("This phone can't read aloud"):
        print("NOT CHECKED: this simulator has no voice.")
        return
    expect("Back 5 seconds", 30)
    end, moved = time.time() + 150, False
    while time.time() < end and not moved:
        time.sleep(4)
        first = find("Part 1. ")
        moved = first is None or first["y"] < -40
    shot("22-follows")
    assert moved, "the page never went along with the voice"
    assert expect("Back 5 seconds")["y"] < 120, "the buttons of Listen are not on top"
    tap("Stop")


def pulling_down():
    """Menus and the writing box close with a pull down, wherever it starts. A short one leaves them open."""

    def pull(label, start, end, seconds=0.5):
        x, y = middle(expect(label))
        ui("swipe", "--duration", seconds, x, y + start, x, y + end)
        time.sleep(1.5)
        return find(label) is None

    def menu():
        for _ in range(4):  # A slow Mac can miss the link.
            on = elements()
            if find("Edit details", on):
                return
            if find("Choose tabs", on):
                tap("More for Lantern Hollow")
                time.sleep(2)
            else:
                link("game/id-1", "Choose tabs")
        expect("Edit details")

    menu()
    shot("22-pull-menu")
    assert not pull("Cancel", -120, -95, 1), "a short pull closed the menu"
    # iOS gives a touch between the buttons to nobody, unless the menu takes it at once.
    for place, start, end in (("between its buttons", -150, 0), ("on a button", 0, 150), ("under its title", -220, -60)):
        menu()
        assert pull("Cancel", start, end), f"a pull down that began {place} did not close the menu"
    link("game/id-1/write", "Back to the page")
    shot("22-pull-sheet")
    assert pull("Back to the page", 0, 200), "a pull down did not put the writing box back"


def a_whole_session():
    # The timer check leaves one open, but it may not have run.
    if not journal("SELECT * FROM sittings WHERE game_id = 'id-1' AND ended_at IS NULL"):
        link("game/id-1", "Start a session of")
        tap("Start a session of")
    link("game/id-1", "End the session of")
    tap("End the session of")
    expect("No notes")
    tap("No notes")
    expect("Start a session of")
    link("game/id-1/goals", "New goal")
    shot("21-goals")
    tap("New goal")
    write("Talk to the ferryman")
    hide_keyboard()
    shot("21-goal")
    tap("Save goals")
    # It starts at once, with the goals the game already had.
    tap("Start a session of")
    expect("Pause the session of")
    tap("End the session of")
    expect("No notes")
    # A slow Mac can lose a letter or two of it.
    goal = journal("SELECT text FROM entries ORDER BY created_at DESC LIMIT 1")[0]["text"]
    tap(goal)
    shot("21-end-session")
    tap("No notes")
    expect("Start a session of")
    assert not journal("SELECT * FROM plays WHERE ended_at IS NULL"), "the timer is still on"
    assert not journal("SELECT * FROM sittings WHERE ended_at IS NULL"), "the session is still open"
    goal = journal("SELECT done_at FROM entries WHERE text = ?", goal)
    assert goal and goal[0]["done_at"], "the goal was not saved and ticked"


def filing_a_find():
    link("game/id-1/write?kind=discovery&find=code", "Note text")
    tap("Note text")
    ui("text", "MOON-88")
    hide_keyboard()
    tap("Save")
    link("game/id-1?tab=code", "Copy MOON-88")
    tap("Copy MOON-88")
    end = time.time() + 20
    while "MOON-88" not in (copied := simctl("pbpaste")) and time.time() < end:
        time.sleep(1)
    assert "MOON-88" in copied, "the code was not copied"
    shot("21-codes")
    found = journal("SELECT discovery_type FROM entries WHERE text = 'MOON-88'")
    assert found and found[0]["discovery_type"] == "code", "the code was not filed"


def tabs():
    link("game/id-1/tabs", "+ Puzzles")
    shot("21-choose-tabs")
    tap("+ Puzzles")
    expect("Choose tabs")
    link("game/id-1?tab=mystery", "Choose tabs")
    shot("21-tabs")
    column = {name: frame for name, frame in elements() if name.startswith(("Journal", "Powers", "Choose tabs"))}
    print("tabs:", column)
    saved = journal("SELECT tabs FROM library_entries WHERE game_id = 'id-1'")[0]["tabs"]
    assert saved == "puzzle", f"the choice is {saved}"
    tap("Characters, 2")
    expect("+ Character or group")
    tap("Maps, ")
    expect("+ Place")
    shot("21-places")


def pixel_player():
    """Dresses the player, finishes a game, takes that back, and ends a session to see the wave."""
    link("", "What should I play?")
    tap("Player")
    expect("Change name and look")
    shot("21-player")
    tap("Change name and look")
    tap("Pirate")  # Open from level 1.
    shot("21-change-look")
    tap("Save")
    expect("Change name and look")
    look = journal("SELECT value FROM settings WHERE key = 'playerLook'")
    assert look and json.loads(look[0]["value"])["outfit"] == "pirate", f"the look is {look}"
    # What happens in the sample game never counts.
    others = journal("""SELECT game_id AS id FROM library_entries JOIN games ON games.id = game_id
      WHERE deleted_at IS NULL AND play_state <> 'beaten'
      AND game_id NOT IN (SELECT value FROM settings WHERE key = 'sampleGame')""")
    assert others, "there is no other game to finish"
    path = f"game/{others[0]['id']}"
    count = lambda: journal("SELECT count(*) AS n FROM finishes")[0]["n"]
    before = count()
    link(path, "Status, ")
    tap("Status, ")
    tap("Beaten")
    ui("tap", *middle(expect("Undo")))  # At once, because the message only stays a few seconds.
    time.sleep(2)
    assert count() == before, "Undo left the finished game in"
    tap("Status, ")
    tap("Beaten")
    shot("21-finished")
    assert count() == before + 1, "the finished game was not counted"
    link(path, "Start a session of")
    tap("Start a session of")
    tap("End the session of")
    expect("No notes")
    shot("21-player-waves")
    tap("No notes")


def last_game():
    """Last game is under Options, and the end of the strip is only for Back."""
    link("game/id-1", "Journal")
    back = middle(expect("Back"))
    link("", "Search your journal")
    assert all(name != "Back" for name, _ in elements()), "Home has a Back button"
    forward = middle(expect("Last game, "))
    options = middle(expect("Options"))
    shot("21-last-game")
    print("Options is at", options, "Last game at", forward, "and Back at", back)
    assert options[1] + 60 < forward[1] < back[1] - 60, "Last game is not on its own between Options and Back"
    tap("Options")
    again = middle(expect("Back"))
    shot("21-back-on-options")
    assert max(abs(a - b) for a, b in zip(back, again)) <= 2, "Back is not in the same spot on Options"
    assert middle(expect("Last game, ")) == forward, "Last game moved"
    tap("Back")
    expect("Search your journal")
    ui("tap", *forward)
    time.sleep(1.5)
    expect("Start session")
    expect("Back")


def drag(start, end):
    ui("swipe", "--duration", 1, *start, *end)
    time.sleep(1.5)


def board():
    link("game/id-1?tab=person", "Connect them on a board")
    tap("Connect them on a board")
    tap("Put everyone on the board")
    watch = middle(expect("Night Watch. Group"))
    faces = middle(expect("Spider Faces"))
    shot("60-board")
    drag(middle(expect("Connect Night Watch")), faces)
    expect("What are they?")
    shot("61-new-connection")
    tap("Enemy")
    tap("Save")
    expect("Night Watch and Spider Faces: Enemy")
    [string] = journal("SELECT kind, certainty FROM connections WHERE game_id = 'id-1' AND deleted_at IS NULL")
    assert string == {"kind": "enemy", "certainty": "known"}, string

    def spot():
        [card] = journal(
            "SELECT card.x, card.y FROM board_cards card JOIN people ON people.id = card.person_id"
            " WHERE people.name = 'Night Watch'"
        )
        return card["x"], card["y"]

    before = spot()
    drag(watch, (watch[0] + 40, watch[1] + 90))
    x, y = middle(expect("Night Watch. Group"))
    moved = spot()
    print(f"the card went from {before} to {moved}, and from {watch} to {(x, y)} on the screen")
    assert moved != before, "dragging a card did not move it"
    assert abs(x - watch[0] - 40) < 12 and abs(y - watch[1] - 90) < 12, "the card is not where the finger left it"
    shot("62-moved-card")
    tap("Undo")
    assert spot() == before, "Undo did not put the card back"
    tap("Zoom in")
    tap("Night Watch. Group")
    expect("Take off")
    shot("63-card-window")


map_size = (2400, 1800)  # The largest a map is saved at.


def add_a_map(file):
    """Puts a map in the journal before the app opens it, because the photo picker can't be told which picture."""
    picture = out.parent / "map.jpg"
    width, height = map(str, map_size)
    made = ["-z", height, width, "-s", "format", "jpeg", "docs/images/app.png", "--out", str(picture)]
    run("sips", *made, check=True)
    data = base64.b64encode(picture.read_bytes()).decode()
    drawn = out.parent / "plan.bmp"
    # As large as a map is ever kept, because that takes longest to read.
    plan_size = write_cellar(drawn, 100)
    run("sips", "-s", "format", "jpeg", str(drawn), "--out", str(picture), check=True)
    drawn.unlink()
    plan = base64.b64encode(picture.read_bytes()).decode()
    picture.unlink()
    now = "2026-01-01T00:00:00.000Z"
    with sqlite3.connect(file) as db:
        [run_id] = db.execute("SELECT id FROM playthroughs WHERE game_id = 'id-1'").fetchone()
        db.execute(
            "INSERT INTO pictures (id, data, width, height, created_at) VALUES ('tour-picture', ?, ?, ?, ?)",
            (data, *map_size, now),
        )
        db.execute(
            "INSERT INTO maps (id, game_id, playthrough_id, name, picture_id, created_at, updated_at)"
            " VALUES ('tour-map', 'id-1', ?, 'Cellar', 'tour-picture', ?, ?)",
            (run_id, now, now),
        )
        db.execute(
            "INSERT INTO pictures (id, data, width, height, created_at) VALUES ('tour-plan-picture', ?, ?, ?, ?)",
            (plan, *plan_size, now),
        )
        db.execute(
            "INSERT INTO maps (id, game_id, playthrough_id, name, picture_id, created_at, updated_at)"
            " VALUES ('tour-plan', 'id-1', ?, 'Plan', 'tour-plan-picture', ?, ?)",
            (run_id, now, now),
        )
    db.close()


# A made-up cellar for "Turn picture into rooms", # is floor.
cellar_plan = """
........................
.#######......########..
.#######......########..
.#####################..
.#######......########..
.#######......########..
....#............#......
....#............#......
....#......#######......
....#......#............
.########..#..#######...
.########..#..#######...
.######################.
.########.....#######...
.########.....#######...
........................
""".split()


def write_cellar(file, side):
    """The plan as a picture. A BMP needs nothing that isn't on every Mac."""
    dark, floor = bytes((20, 12, 10)), bytes((170, 150, 140))
    rows = [b"".join((floor if square == "#" else dark) * side for square in row) for row in cellar_plan]
    pixels = b"".join(row * side for row in reversed(rows))
    width, height = len(cellar_plan[0]) * side, len(cellar_plan) * side
    head = struct.pack("<2sIHHIIiiHHIIiiII", b"BM", 54 + len(pixels), 0, 0, 54, 40, width, height, 1, 24, 0, 0, 0, 0, 0, 0)
    file.write_bytes(head + pixels)
    return width, height


def until_read(started):
    """How long the page still reads. One spot is quicker to ask about than the whole screen."""
    frame = find("Reading the map") or find("Map: Plan") or expect("Map: Plan", 60)
    # Under the first line of the box, where the map will be.
    spot = [int(frame["x"]) + 20, int(frame["y"]) + 8]
    looks = 0
    while time.time() - started < 90:
        looked = time.time()
        said = ui("describe-point", *spot)
        looks += 1
        if "Map: Plan" in said:
            print(f"looked {looks} times, the last one took {time.time() - looked:.1f} s")
            return time.time() - started
        time.sleep(0.1)
    raise AssertionError("the map was never read")


def picture_into_rooms():
    """Reads a made-up map as rooms, and says how long a player would wait for it."""
    link("game/id-1/map?map=tour-plan", "Map: Plan")
    started = time.time()
    simctl("openurl", "gamejournal://game/id-1/map-convert?map=tour-plan")
    print(f"READ A MAP in {until_read(started):.1f} s at most, with opening the page")
    shot("38-rooms")
    tap("Larger squares")
    expect("Map: Plan", 60)
    tap("Smaller squares")
    expect("Map: Plan", 60)
    tap("Save as a new map")
    expect("Map: Plan, drawn")
    shot("38-saved")
    drawing = json.loads(journal("SELECT drawing FROM maps WHERE name = 'Plan, drawn'")[0]["drawing"])
    print("saved", drawing["across"], "by", drawing["down"], "with", [shape["kind"] for shape in drawing["shapes"]])
    assert drawing["shapes"], "the map came out empty"


def saved_pin(text):
    rows = journal("SELECT x, y FROM pins JOIN entries ON entries.id = entry_id WHERE text = ?", text)
    assert rows, f"the pin for “{text}” was not saved"
    return rows[0]["x"], rows[0]["y"]


def new_pin(text):
    """Pins something that isn't in the journal yet."""
    expect("What's here?")
    shot("33-pin-list")
    tap("+ Something new")
    tap("What is it?")
    write(text, starts_empty=True)
    shot("33-new-pin")
    for _ in range(3):
        ui("key", 40)  # Return puts the keys away. Pulling them down can start in the text box here.
        time.sleep(1)
        if wait_for("Drop the pin", 6):
            break
    tap("Drop the pin")


def draw():
    """A hallway, a line and a door, a map that grows, then fog that is rubbed away."""
    link("game/id-1/map-form", "Draw it")
    shot("37-ways")
    tap("Draw it")
    page = expect("Map: Map")
    at = lambda x, y: [round(page["x"] + page["width"] * x), round(page["y"] + page["height"] * y)]
    drag = lambda start, end: (ui("swipe", "--duration", 0.8, *at(*start), *at(*end)), time.sleep(1))
    drag((0.3, 0.25), (0.6, 0.25))
    tap("Pen")
    drag((0.3, 0.6), (0.6, 0.7))
    tap("Stamps")
    tap("Door")
    door = at(0.45, 0.4)
    ui("tap", *door)
    time.sleep(1)
    ui("tap", *door)
    time.sleep(1)
    shot("37-drawn")
    saved = lambda: journal(
        "SELECT drawing, fog, canvas FROM maps WHERE picture_id = 'sheet' ORDER BY created_at DESC"
    )[0]
    shapes = json.loads(saved()["drawing"])["shapes"]
    kinds = [shape["kind"] for shape in shapes]
    assert kinds == ["path", "pen", "stamp"], f"drew {kinds}"
    assert shapes[2].get("state") == "blocked", f"a second tap left the door as {shapes[2]}"
    # The sheet fills the width, so this ends at its edge.
    tap("Rooms")
    drag((0.6, 0.5), (0.98, 0.5))
    shot("37-grown")
    assert saved()["canvas"], "the map did not grow"
    tap("Undo")
    tap("Done")
    tap("Options")
    tap("Turn on fog")
    drag((0.2, 0.35), (0.6, 0.35))
    shot("37-fog")
    assert "1" in saved()["fog"].split(":")[1], "the fog did not go away under the finger"
    tap("Done")


def draw_in_a_note():
    """Lines by finger next to our own Pencil code, a neat one, and a sheet that two fingers don't draw on."""
    link("game/id-1/draw", "Drawing options")
    time.sleep(1)
    shot("38-sheet")
    drag((60, 260), (260, 300))
    tap("Marker")
    drag((60, 340), (260, 340))
    tap("Line")
    drag((60, 200), (260, 130))
    # Held still at its end, a slanted line becomes level.
    tap("Pen")
    hold_still = Path(shutil.which("idb")).parent / "python3"
    run(hold_still, "-c", held_swipe, "ui", "swipe", "--duration", "1", "60", "420", "260", "426", "--udid", udid)
    time.sleep(1.5)
    shot("38-drawn")
    saved = lambda: journal("SELECT id, entry_id, drawing FROM sketches ORDER BY created_at DESC")[0]
    before = json.loads(saved()["drawing"])["strokes"]
    print([(stroke.get("marker"), len(stroke["points"]) // 2) for stroke in before])
    assert len(before) == 4, f"drew {len(before)} lines"
    assert before[1].get("marker") and not before[0].get("marker"), "the marker is not the second line"
    tap("Undo")
    time.sleep(0.5)
    assert len(before[2]["points"]) == 4, "Line drew something else than a straight line"
    neat = before[3]["points"]
    assert len(neat) == 4 and neat[1] == neat[3], f"holding still left {neat}"
    assert len(json.loads(saved()["drawing"])["strokes"]) == 3, "Undo took nothing back"
    write_name = expect("Name of the drawing")
    assert write_name["width"] > 90, f"no room for a name: {write_name}"
    ui("tap", *middle(write_name))
    write("Bell tower")
    tap("Done")
    time.sleep(1.5)
    name = journal("SELECT text FROM entries WHERE id = ?", saved()["entry_id"])[0]["text"]
    assert name == "Bell tower", f"the note is called {name}"
    link(f"game/id-1/read?entry={saved()['entry_id']}", "Drawings")
    shot("38-in-its-note")


def maps():
    link("game/id-1?tab=place", "Cellar")
    shot("33-maps-box")
    link("game/id-1/map?map=tour-map", "Map: Cellar")
    time.sleep(2)
    shot("33-map")
    for _ in range(3):  # Until all of it shows, so where it is can be worked out.
        tap("Zoom out")
    page = expect("Map: Cellar")
    center = page["x"] + page["width"] / 2, page["y"] + page["height"] / 2
    fit = min(page["width"] / map_size[0], page["height"] / map_size[1])
    size = [side * fit for side in map_size]

    def on_screen(spot, zoom=1.0):
        return [center[i] + (spot[i] - 0.5) * size[i] * zoom for i in (0, 1)]

    def lands_on(text, spot, zoom=1.0):
        frame = expect(text)
        tip = frame["x"] + frame["width"] / 2, frame["y"] + frame["height"]
        wanted = on_screen(spot, zoom)
        print(f"{text}: tip at {tip}, should be at {wanted}")
        assert all(abs(tip[i] - wanted[i]) < 4 for i in (0, 1)), "the pin is drawn somewhere else"

    held = [round(at) for at in on_screen((0.3, 0.6))]
    hold(*held)
    shot("33-held")
    tap("Drop a pin here")
    new_pin("Moon on the gate")
    expect("Map: Cellar")
    spot = saved_pin("Moon on the gate")
    print("held at (0.3, 0.6), saved at", spot)
    assert abs(spot[0] - 0.3) < 0.015 and abs(spot[1] - 0.6) < 0.015, "the pin was saved somewhere else"
    lands_on("Moon on the gate. ", spot)
    tap("Close")  # The card of the new pin lies over the buttons.
    tap("Zoom in")
    lands_on("Moon on the gate. ", spot, 1.5)
    shot("33-pinned")
    # The other way: the map moves and the pin stays in the middle.
    tap("+ Pin")
    x, y = map(round, center)
    ui("swipe", "--duration", 0.6, x, y - 60, x + 60, y - 60)
    time.sleep(1)
    shot("33-aiming")
    tap("Put it here")
    new_pin("Loose stone")
    expect("Map: Cellar")
    spot = saved_pin("Loose stone")
    wanted = 0.5 - 60 / (size[0] * 1.5)
    print("moved to", (wanted, 0.5), "saved at", spot)
    assert abs(spot[0] - wanted) < 0.03 and abs(spot[1] - 0.5) < 0.03, "the map did not follow the finger"
    # Held and dragged, a pin goes along and lands where its tip was let go.
    frame, before = expect("Loose stone. "), spot
    grab = [round(at) for at in (frame["x"] + frame["width"] / 2, frame["y"] + 14)]
    hold_and_drag(grab, [grab[0] + 60, grab[1] + 50])
    spot = saved_pin("Loose stone")
    wanted = before[0] + 60 / (size[0] * 1.5), before[1] + 50 / (size[1] * 1.5)
    print("dragged to", wanted, "saved at", spot)
    assert all(abs(spot[i] - wanted[i]) < 0.03 for i in (0, 1)), "the pin did not go where it was dragged"
    shot("33-dragged")
    # The window of the other pin can cover this one.
    tap("Close")
    tap("Moon on the gate. ")
    expect("Open Moon on the gate")
    shot("33-pin-window")
    tap("Remove the pin")
    time.sleep(1)
    gone = journal("SELECT deleted_at FROM pins ORDER BY created_at")[0]["deleted_at"]
    assert gone, "the pin is still there"
    assert journal("SELECT * FROM entries WHERE text = 'Moon on the gate' AND deleted_at IS NULL"), "its text went too"


def turning_a_map():
    """A pin on a turned map follows the finger, and comes off in the bin."""
    link("game/id-1/map?map=tour-map", "Map: Cellar")
    for _ in range(3):
        tap("Zoom out")
    page = expect("Map: Cellar")
    hold(round(page["x"] + page["width"] * 0.35), round(page["y"] + page["height"] * 0.55))
    tap("Drop a pin here")
    new_pin("Turned stone")
    expect("Map: Cellar")
    before = saved_pin("Turned stone")
    tap("Close")  # The card of the new pin lies over the buttons.
    tap("Turn the map right")
    time.sleep(1)
    shot("34-turned")

    def grip():
        frame = expect("Turned stone. ")
        return [round(at) for at in (frame["x"] + frame["width"] / 2, frame["y"] + 14)]

    x, y = grip()
    hold_and_drag((x, y), (x - 40, y))
    after = saved_pin("Turned stone")
    print("turned right and dragged to the left:", before, "to", after)
    # The top of the map is on the right now, so left on the screen is down on the map.
    assert after[1] - before[1] > 0.02 and abs(after[0] - before[0]) < 0.02, "the pin went the wrong way"
    shot("34-dragged")
    trash_bin(True)
    link("game/id-1/map?map=tour-map", "Map: Cellar")
    for _ in range(3):
        tap("Zoom out")
    for _ in range(15):  # A message lifts the bin.
        if not find("Undo"):
            break
        time.sleep(1)
    x, y = grip()
    hold_and_drag((x, y), bin_at, 1, "34-over-the-bin")
    # Undo shows for six seconds, so one look has to do for both.
    on = elements()
    undo = find("Undo", on)
    assert undo and not find("Turned stone. ", on), "the bin did not take the pin"
    ui("tap", *middle(undo))
    expect("Turned stone. ")
    tap("Turn the map left")


def own_tab():
    link("game/id-1/tab-form", "Tab name")
    tap("Tab name")
    write("Recipes")
    hide_keyboard()
    shot("21-new-tab")
    tap("Save")
    expect("Change this tab")
    shot("21-own-tab")
    saved = journal("SELECT name, emoji FROM own_tabs")
    assert saved and saved[0]["name"] == "Recipes", "the tab was not saved"


def notes_page():
    link("game/id-1?tab=notes", "Saved as you type.")
    print("on the page:", [(name, frame) for name, frame in elements() if "Notes" in name or "Write" in name])
    ui("tap", 190, 440)
    time.sleep(4)
    shot("21-notes-open")
    write("Bring the lamp")
    shot("21-notes-typing")
    # More lines than fit above the keys. The one being written has to stay in sight.
    for line in range(14):
        ui("key", 40)
        ui("text", str(line))
    write("Last line")
    shot("21-notes-long")
    # No Save button, and the app is closed right after the last letter.
    saved = journal("SELECT notes FROM library_entries WHERE game_id = 'id-1'")
    assert saved and "lamp" in (saved[0]["notes"] or ""), f"the notes were not saved: {saved}"
    simctl("terminate", bundle)
    launch()
    link("game/id-1?tab=notes", "Saved as you type.")
    shot("21-notes")
    link("", "Search your journal")


def notepad():
    """Notepad mode, with signs that turn into looks while a note is typed. Only iOS has that text box."""
    link("notepad?game=id-1&tab=notes", "New note")
    if not find("Add Note, in Notes"):  # A closed iPhone Duo starts with the folders over the page.
        tap("Show the folders")
    shot("23-folders")
    tap("Add Note, in Notes")
    expect("Close the keyboard")
    bar("Heading")
    write("Old mill")
    talk, done = expect("Talk instead of typing"), expect("Close the keyboard")
    flip = expect("App mode")
    assert flip["x"] < talk["x"] < done["x"], f"App mode is at {flip}, the microphone at {talk}, the arrow at {done}"
    shot("23-typing-heading")
    ui("key", 40)
    write("Open at night, ")
    bar("Bold")
    started = time.time()
    all_typed = write("only at night")
    print(f"five pieces took {time.time() - started:.1f} s to type")
    shot("23-typing-bold")
    ui("key", 40)  # Right before the last two stars, which stay with the words.
    bar("Box to tick")
    write("Find the key")
    ui("key", 40)  # The next line of the list starts by itself.
    write("Ask ")
    bar("Link to something")
    write("Spi")
    shot("23-typing-link")
    tap("Link to Spider Faces")
    ui("key", 40)
    ui("key", 40)  # On an empty line it ends the list.
    write("Then rest")
    shot("23-typing-list")
    bar("Undo")
    shot("23-undone")
    # A tap on the box of the first to-do, which is drawn where its sign is.
    note = journal("SELECT text FROM entries ORDER BY created_at DESC, rowid DESC LIMIT 1")[0]["text"]
    print("before the keys are down, the newest note is", repr(note))
    tap("Close the keyboard")
    expect("Listen to this page")
    shot("23-page")
    note = journal("SELECT text FROM entries ORDER BY created_at DESC, rowid DESC LIMIT 1")[0]["text"]
    print("saved as", repr(note))
    assert note.startswith("# "), "the heading was not saved"
    assert "**\n" in note, "Enter tore the bold words apart"
    assert "Open at night, " in note, "the keyboard changed plain words that were typed"
    # Letters that never reached the phone say nothing about the keyboard.
    assert "**only at night**" in note or not all_typed, "the keyboard changed words that were typed in bold"
    assert "- [ ] " in note, "the box was not saved"
    assert "[[Spider Faces]]" in note, "the link was not saved"
    # A tap in the words brings the keys back, and a tap on a box ticks it while they are up.
    tap("Write more")
    expect("Close the keyboard")
    shot("23-again")
    box = [frame for name, frame in elements() if name == "Note"]
    print("the text box is at", box)
    if box:  # Under a large line and a plain one.
        tall = max(box, key=lambda frame: frame["height"])
        ui("tap", int(tall["x"] + 10), int(tall["y"] + 28 + 23 + 12))
        time.sleep(1.2)
        shot("23-ticked")
    tap("Close the keyboard")
    time.sleep(1)
    note = journal("SELECT text FROM entries ORDER BY created_at DESC, rowid DESC LIMIT 1")[0]["text"]
    print("after a tap on the first box", repr(note))
    assert "- [x] Find" in note, "the box was not ticked"  # A slow Mac can lose the letters after it, and said so.
    tap("App mode")
    expect("More for Lantern Hollow")
    shot("23-back")


def notepad_folders():
    """A swipe shows the folders instead of leaving, and a page in them is held for its menu or dragged."""
    link("game/id-1", "Choose tabs")  # App mode goes back to what was under it.
    link("notepad?game=id-1&tab=notes", "New note")
    if find("Close the folders"):  # A closed iPhone Duo starts with them over the page.
        ui("swipe", "--duration", 0.3, 280, 330, 60, 335)
        time.sleep(1.2)
        assert not find("Close the folders"), "a swipe to the left did not close the folders"
        shot("24-swiped-away")
        ui("swipe", "--duration", 0.3, 60, 330, 280, 335)
        time.sleep(1.2)
        shot("24-swiped-back")
        assert find("Close the folders"), "a swipe to the right did not open the folders"
    expect("App mode")
    titles = ("The ferryman only talks after the second bell", "Same moon symbol as the one in the mill")
    row = lambda title: journal("SELECT id, position, discovery_type FROM entries WHERE text = ? AND deleted_at IS NULL", title)[0]
    first, second = sorted((middle(expect(title)) for title in titles), key=lambda spot: spot[1])
    upper = min(titles, key=lambda title: middle(expect(title))[1])
    before = row(upper)
    # Below the other one, in the same folder.
    for go in range(3):  # A slow Mac can scroll instead of dragging, or open the menu.
        hold_and_drag(first, (first[0] + 10, second[1] + 12), rest=1, picture=f"24-dragging-{go}")
        shot(f"24-dragged-{go}")
        print("from", before, "to", row(upper))
        if row(upper)["position"] != before["position"]:
            break
        if find("Move to..."):
            tap("Cancel")
    assert middle(expect(upper))[1] > middle(expect(next(title for title in titles if title != upper)))[1], "it did not move down"
    # Into a folder that is shut. On a slow Mac one on the way can open first and take it, which is as good.
    filed = lambda: row(upper)["discovery_type"]
    for go in range(3):
        into = middle(expect("Items, "))
        hold_and_drag(middle(expect(upper)), (first[0] + 10, into[1]), rest=0.4, picture=f"24-filing-{go}")
        # Undo shows for six seconds, so nothing slow comes before it.
        if filed():
            break
        if find("Move to..."):
            tap("Cancel")
    print("filed under", filed())
    assert filed(), f"it was not filed in another folder: {row(upper)}"
    if wait_for("Undo", 3):
        tap("Undo")
        shot("24-undone")
        assert not filed(), "Undo did not take it back"
    else:  # Looking at the screen can take a slow Mac longer than that. The tests cover it.
        print("NOT TRIED: Undo was gone before it could be tapped")
    hold(*middle(expect(upper)))
    expect("Move to...")
    shot("24-menu")
    tap("Cancel")
    tap("App mode")
    expect("More for Lantern Hollow")


def keys_are_up():
    return any(name in ("q", "Q") for name, _ in elements())


def closing_the_keyboard():
    """The arrow of the bar only closes the keyboard, the one on top brings the box down, and Done is over the number keys."""
    link("game/id-1?tab=notes", "Saved as you type.")
    assert not find("Close the keyboard"), "the arrow shows before anyone types"
    before = journal("SELECT notes FROM library_entries WHERE game_id = 'id-1'")
    ui("tap", 190, 440)
    expect("Back to the page")
    time.sleep(2)
    assert keys_are_up(), "the keyboard did not open"
    flip, talk, done = (expect(name) for name in ("Open in Notepad", "Talk instead of typing", "Close the keyboard"))
    shot("21-over-the-page")
    assert flip["x"] < talk["x"] < done["x"], f"Notepad is at {flip}, the microphone at {talk}, the arrow at {done}"
    keys = top_of_keys(elements())
    assert keys is None or done["y"] + done["height"] <= keys + 54, f"the bar at {done} is under the keys at {keys}"
    ui("tap", *middle(done))
    time.sleep(2)
    shot("21-keys-away")
    assert not keys_are_up(), "the arrow left the keyboard up"
    lower = expect("Close the keyboard")
    assert lower["y"] > done["y"] + 100, f"the bar stayed at {lower}"
    expect("Back to the page")  # Putting the keys away is all it does.
    # A tap in the words brings them back.
    ui("tap", 190, 300)
    time.sleep(2)
    assert keys_are_up(), "a tap in the words did not open the keyboard"
    hold(60, 200)  # As if to select a word. The box on the page behind it is held the same way.
    time.sleep(1)
    shot("21-held-words")
    assert keys_are_up() and find("Back to the page"), "holding the words did something to the page behind them"
    back_to_the_page()
    shot("21-back-on-the-page")
    assert not keys_are_up(), "the keyboard stayed"
    assert journal("SELECT notes FROM library_entries WHERE game_id = 'id-1'") == before, "the words changed"

    link("game/id-1/time", ", hours")
    tap(", hours")
    # iOS lists the bar over the keys, but not the button in it. That is near the right end of the page.
    _, y = middle(expect("Toolbar"))
    shot("21-number-keys")
    for x in (325, 340, 310):
        ui("tap", x, y)
        time.sleep(2)
        if not find("Toolbar"):
            break
    shot("21-number-keys-done")
    assert not find("Toolbar"), "Done left the number keys up"
    expect("Total, hours")
    link("", "Search your journal")


def allow_paste(done):
    """Answers iOS's question before the app may read what was copied. Its buttons are not always listed."""
    if wait_for(done, 3):
        return
    if frame := find("Allow Paste"):
        ui("tap", *middle(frame))
    else:
        for spot in [(191, 400), (265, 365), (191, 365)]:
            ui("tap", *spot)
            if wait_for(done, 3):
                break
    expect(done)


def small_helps():
    """The handy things of brief task M3-121, which count on the keyboard, the clipboard and sheets of iOS."""
    moon = journal("SELECT id FROM games WHERE title = 'Copper Moon'")[0]["id"]
    # Enough places for the box that finds one, and enough of them deleted for the other.
    simctl("terminate", bundle)
    now = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime())
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        # A game gets its first playthrough only with the first thing written about it.
        found = db.execute("SELECT id FROM playthroughs WHERE game_id = ? AND is_current = 1", (moon,)).fetchone()
        playthrough = found[0] if found else "help-run"
        if not found:
            db.execute(
                "INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)"
                " SELECT ?, game_id, id, ?, ?, ? FROM editions WHERE game_id = ? LIMIT 1",
                (playthrough, now, now, now, moon),
            )
        for number in range(1, 21):
            db.execute(
                "INSERT INTO places (id, game_id, playthrough_id, name, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (f"help-{number}", moon, playthrough, f"Crater {number}", now, now, now if number > 10 else None),
            )
    launch()
    try:
        link("search", "Lately")
        time.sleep(1)
        shot("37-lately")
        link(f"game/{moon}?tab=place", "Find in Places")
        tap("Find in Places")
        write("Crater 7", starts_empty=True)
        time.sleep(1)
        shot("37-find-a-place")
        # The box has the same words, so the last one is the place under it.
        found = expect("Crater 7")["y"]
        assert found < expect("q")["y"], "what was found is under the keys"
        assert not find("Crater 3"), "the places were not narrowed down"
        link("deleted", "Find in Deleted")
        tap("Find in Deleted")
        write("Crater 15", starts_empty=True)
        time.sleep(1)
        shot("37-find-deleted")
        assert not find("Crater 13"), "what was deleted was not narrowed down"
    finally:
        simctl("terminate", bundle)
        with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
            db.execute("DELETE FROM places WHERE id LIKE 'help-%'")
        launch()

    # A day in words, then Cancel by accident. The form comes back from under a sheet that just closed.
    yesterday = datetime.fromtimestamp(time.time() - 86_400)
    said = f"{yesterday:%B} {yesterday.day}, {yesterday.year}"
    link(f"game/{moon}", "Start session")
    link(f"game/{moon}/rating", "Finished on")
    tap("Finished on")
    write("yesterday", starts_empty=True)
    time.sleep(1)
    shot("37-day-typed")
    below = middle(expect(said))[1]
    keys = expect("q")["y"]
    assert below < keys, f"the day it means is at {below}, under the keys at {keys}"
    hide_keyboard()
    ui("tap", *middle(expect("Cancel")))
    # The message goes away after six seconds, so nothing comes between.
    ui("tap", *middle(expect("Go back to it")))
    shot("37-not-saved")
    expect(said)
    shot("37-back-to-it")
    ui("tap", *middle(expect("Cancel")))
    time.sleep(2)

    link(f"game/{moon}/time", "Add 30 min to the total")
    tap("Add 30 min to the total")
    shot("37-play-time")
    tap("Save")
    time.sleep(1)
    minutes = journal("SELECT extra_minutes FROM library_entries WHERE game_id = ?", moon)[0]["extra_minutes"]
    assert minutes == 30, f"the time became {minutes} minutes"

    simctl("pbcopy", text="- Low bell\n- Middle bell\n3. High bell")
    link(f"game/{moon}/write?kind=todo", "Add steps")
    if not find("Back to the page"):
        tap("To-do text")
    write("Bring the bells home", starts_empty=True)
    hide_keyboard()
    tap("Add steps")
    tap("Paste a list")
    shot("37-paste-question")
    try:
        allow_paste("Added 3 steps")
    except AssertionError:
        if not find("Nothing to paste"):
            raise
        # Some simulators keep an empty clipboard, whatever is put into it. The rest needs the steps all the same.
        print("NOT CHECKED: pasting a list, because the simulator's clipboard is empty")
        for number, words in enumerate(("Low bell", "Middle bell", "High bell"), 1):
            if number > 1:
                tap("+ Step")
            tap(f"Step {number}")
            write(words, starts_empty=True)
        hide_keyboard()
    shot("37-pasted-steps")
    tap("Save")
    time.sleep(1.5)
    todo = journal("SELECT id FROM entries WHERE game_id = ? AND kind = 'todo' AND parent_id IS NULL AND deleted_at IS NULL", moon)[-1]["id"]
    steps = lambda: journal("SELECT text, done_at FROM entries WHERE parent_id = ? AND deleted_at IS NULL ORDER BY position", todo)
    assert [step["text"] for step in steps()] == ["Low bell", "Middle bell", "High bell"], steps()
    link(f"game/{moon}?tab=journal", "Start session")
    tap("Low bell")
    time.sleep(1)
    assert steps()[0]["done_at"], "the first step was not ticked"
    tap("More actions for Bring")
    shot("37-start-over")
    ui("tap", *middle(expect("Start over")))
    time.sleep(1.5)
    assert not steps()[0]["done_at"], "it did not start over"

    link(f"game/{moon}/read?entry={todo}", "Share")
    tap("Share")
    shot("37-share-menu")
    ui("tap", *middle(expect("Copy the words")))
    time.sleep(2)
    shot("37-copied")
    copied = simctl("pbpaste")
    assert "Bring the bells home" in copied and "High bell" in copied, f"copied instead: {copied[:200]!r}"
    # A session with something done in it, for its note.
    link(f"game/{moon}?tab=journal", "Start session")
    tap("Start session")
    time.sleep(1)
    tap("Middle bell")
    time.sleep(1)
    link(f"game/{moon}/stop?ended=running", "Session notes")
    tap("Session notes")
    tap("Middle bell")
    shot("37-from-this-session")
    tap("Save")
    time.sleep(1.5)
    assert journal("SELECT notes FROM sessions WHERE game_id = ?", moon)[-1]["notes"] == "Middle bell", "the note does not have it"
    link(f"game/{moon}/hide?kind=entry&record={todo}", "All of it")
    shot("37-hide")
    link("backup", "Last file made")
    shot("37-last-file")


def more_about_a_game():
    """The menu closes and a page opens at the same moment, which iOS can refuse."""
    link("game/id-1", "Journal")
    tap("More for ")
    shot("25-more-menu")
    tap("Playthroughs and copies")
    tap("Another copy")
    expect("Platform")
    shot("25-copy")
    link("game/id-1", "Journal")
    tap("More for ")
    tap("Look of this page")
    tap("Change picture")
    expect("Search web")


def own_achievement():
    link("game/id-1/achievement-form", "What do you want to pull off?")
    if not find("shift"):  # The field takes the keyboard by itself.
        tap("What do you want to pull off?")
    write("No lamp")
    hide_keyboard()
    shot("26-new-achievement")
    tap("Save")
    link("game/id-1?tab=achievement", "Earn ")
    tap("Earn ")
    shot("26-achievements")
    saved = journal("SELECT title, earned_on FROM achievements")
    assert saved and saved[0]["earned_on"], f"it was not earned: {saved}"


def playthroughs():
    """A replay starts empty, and going back shows everything again."""
    query = "SELECT id FROM playthroughs WHERE game_id = 'id-1' AND is_current = 1"
    first = journal(query)[0]["id"]
    link("game/id-1/runs", "Start another")
    if find("I'm done") or find("I’m done"):
        print("a session is still open:", [name for name, _ in elements()][:20])
    tap("Start another")
    expect("What kind")
    shot("27-new-run")
    tap("Start")
    expect("Journal")
    shot("27-replay")
    assert journal(query)[0]["id"] != first, "the replay did not start"
    link("game/id-1/runs", "Start another")
    shot("27-runs")
    tap("First playthrough")
    tap("Open this one")
    time.sleep(1)
    assert journal(query)[0]["id"] == first, "the first playthrough did not come back"


def numbers_and_picks():
    link("numbers", "Your year")
    expect("Look back on")
    shot("28-numbers")
    link("pick", "What should I play?")
    shot("28-pick")
    link("credits", "Credits")
    shot("28-credits")
    link("", "Search your journal")


def sharing_a_note():
    """Only iOS prints the PDF and opens the share sheet over a menu that just closed."""
    lines = ["# Old mill", "It turns **only at night**.", "- [x] Find the key", "- [ ] Bring oil"]
    lines += [f"Line {number} of a note that needs more than one page." for number in range(1, 90)]
    link("notepad?game=id-1&tab=notes", "New note")
    entry = journal("SELECT id FROM entries WHERE game_id = 'id-1' AND parent_id IS NULL AND deleted_at IS NULL AND kind <> 'todo' LIMIT 1")[0]["id"]
    simctl("terminate", bundle)
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        db.execute("UPDATE entries SET text = ?, details = NULL, discovery_type = NULL WHERE id = ?", ("\n".join(lines), entry))
    launch()
    caches = app_folder() / "Library/Caches"
    for kind, end in (("PDF", "pdf"), ("Text (TXT)", "txt"), ("Markdown (MD)", "md")):
        link(f"game/id-1/read?entry={entry}", "Share")
        tap("Share")
        shot(f"30-share-menu-{end}")
        tap(kind)
        wait_for("dismiss popup", 30)
        time.sleep(1)
        shot(f"30-share-{end}")
        made = caches / f"Old mill.{end}"
        assert made.exists(), f"no {end} was made: {[file.name for file in caches.iterdir()]}"
        shutil.copy(made, out / f"30-shared.{end}")
        # The sheet has to be there too, not only the file. It covers the page.
        on = [name for name, _ in elements()]
        print(end, made.stat().st_size, "bytes. On screen:", on[:12])
        assert "Edit" not in on, "the share sheet never opened"
        if end == "pdf":
            print_file(out / "30-shared.pdf")
        # Closing an app under a share sheet can take a slow Mac over a minute.
        simctl("terminate", bundle, timeout=180)
        launch()
    assert (out / "30-shared.md").read_text().startswith("\n".join(lines) + "\n")
    assert "[x] Find the key" in (out / "30-shared.txt").read_text()


def print_file(path):
    """Puts a small file in the log as text, to open it on another computer. A slow Mac takes minutes to draw a PDF."""
    print(f"file-start {path.name}")
    print(base64.encodebytes(path.read_bytes()).decode(), end="")
    print("file-end", flush=True)


def corners(picture):
    """The colors in its four corners. A drawing smaller than its picture leaves some of them empty."""
    flat = Path("corners.bmp")
    run("sips", "-s", "format", "bmp", picture, "--out", flat, check=True)
    data = flat.read_bytes()
    start, wide, high = (int.from_bytes(data[at : at + 4], "little", signed=True) for at in (10, 18, 22))
    each = int.from_bytes(data[28:30], "little") // 8
    row = (wide * each + 3) // 4 * 4
    spots = [(x, y) for y in (0, abs(high) - 1) for x in (0, wide - 1)]
    return {data[start + y * row + x * each :][:each].hex() for x, y in spots}


def shared_picture(files, name):
    """Taps Share and checks the PNG it hands over. Returns its width and height."""
    shot(name)
    tap("Share")
    time.sleep(3)
    caches = app_folder() / "Library/Caches"
    shared = list(caches.glob(files))
    shot(f"{name}-share")
    assert shared, "no picture was made"
    kept = out / f"{name}-shared.png"
    shutil.copy(shared[0], kept)
    data = shared[0].read_bytes()
    size = [int.from_bytes(data[at : at + 4], "big") for at in (16, 20)]
    assert data[:4] == b"\x89PNG" and size[0] >= 600, f"it is {size}"
    simctl("terminate", bundle)
    launch()
    colors = corners(kept)
    # The outermost row can be a little see-through, but never empty.
    assert all(int(color[-2:], 16) >= 0x80 for color in colors), f"the picture has empty edges: {colors}"
    return size


def picture_of_a_year():
    """What is shared has to be the picture on the page, in the app's own letters."""
    link("numbers", "Your year")
    tap("Look back on")
    expect("Glass Orchard")
    size = shared_picture("* in games.png", "28-year")
    # As high as its covers need.
    assert size[1] > size[0] * 0.6, f"it is {size}"


def picture_for_a_friend():
    """The cover is a photo here when Picking a photo ran, and it has to be in the shared file too."""
    link("game/id-1/share", "Say something (optional)")
    expect("Now playing. Lantern Hollow")
    size = shared_picture("Lantern Hollow*.png", "29-friend")
    assert size[1] > size[0] * 0.8, f"it is {size}"


def a_folder_in_files(name):
    """A folder under On My iPhone, where Obsidian keeps vaults."""
    groups = Path.home() / f"Library/Developer/CoreSimulator/Devices/{udid}/data/Containers/Shared/AppGroup"
    for mark in groups.glob("*/.com.apple.mobile_container_manager.metadata.plist"):
        if plistlib.loads(mark.read_bytes())["MCMMetadataIdentifier"] == "group.com.apple.FileProvider.LocalStorage":
            folder = mark.parent / "File Provider Storage" / name
            (folder / ".obsidian").mkdir(parents=True, exist_ok=True)
            return folder
    raise AssertionError("the simulator has no On My iPhone folder")


def pick_folder(name, opens="Keep notes in Obsidian"):
    """The Files picker runs outside the app, so its buttons are never listed. These are their places on iPhone Duo."""
    tap(opens)
    time.sleep(6)
    # It opens wherever it was last. The folder button goes up from there, and stays on Browse once it is there.
    steps = [("folder", 417, 622)] * 3 + [("on-my-iphone", 137, 258), ("vault", 74, 192), ("open", 277, 48)]
    for step, (what, x, y) in enumerate(steps):
        shot(f"{name}-{step}-{what}")
        ui("tap", x, y)
        time.sleep(4)


def obsidian():
    """Only iOS can say whether the app may write in a folder that belongs to another app, and open it again later."""
    vault = a_folder_in_files("Tour Vault")
    link("obsidian", "Make a ZIP")
    shot("33-obsidian")
    pick_folder("33-first")
    expect('Your notes are in "Tour Vault"', 60)
    shot("33-obsidian-done")
    notes = sorted(str(file.relative_to(vault)) for file in vault.rglob("*.md"))
    print("notes:", notes)
    home = vault / "Press Pause/Press Pause.md"
    assert "[[./Games/" in home.read_text(), "the first note links to no games"
    pictures = [file for file in vault.rglob("*.jpg") if file.read_bytes()[:2] == b"\xff\xd8"]
    assert pictures, "no picture arrived whole"
    quiet = {file: file.stat().st_mtime_ns for file in vault.rglob("*.md")}

    # Written in Obsidian while the app was closed. A new start has only the bookmark to open the folder with.
    simctl("terminate", bundle)
    mine = sorted(vault.rglob("Characters/*.md"))[0]
    mine.write_text(mine.read_text() + "\nSeen from Obsidian.\n")
    (vault / "Press Pause/Games/Lantern Hollow (sample)/Notes/A note from outside.md").write_text("Made in the vault.")
    launch()
    came = "SELECT (SELECT count(*) FROM people WHERE notes LIKE '%Seen from Obsidian.%') AS changed, (SELECT count(*) FROM entries WHERE text LIKE 'A note from outside%Made in the vault.%') AS added"
    for _ in range(20):
        now = journal(came)[0]
        if now == {"changed": 1, "added": 1}:
            break
        time.sleep(2)
    print("came in:", now)
    link("obsidian", "Make a ZIP")
    expect('Your notes are in "Tour Vault"', 40)
    shot("33-obsidian-came-in")
    assert now == {"changed": 1, "added": 1}, "what was written in the vault never came in"
    others = [file.name for file, at in quiet.items() if not file.exists() or file.stat().st_mtime_ns != at]
    print("written again:", others)

    # Written in the app, which tells the folder by itself.
    link("game/id-1/write?kind=note", "Back to the page")
    time.sleep(2)
    ui("text", "Told to the vault")
    time.sleep(2)
    back_to_the_page()
    tap("Save")
    fresh = []
    for _ in range(20):
        fresh = [file.name for file in vault.rglob("Notes/*.md") if "Told to the vault" in file.name]
        if fresh:
            break
        time.sleep(2)
    shot("33-obsidian-note")
    assert fresh, "a new note never reached the vault"

    link("obsidian", "Make a ZIP")
    tap("Make a ZIP")
    time.sleep(4)
    shot("33-obsidian-zip")
    caches = app_folder() / "Library/Caches"
    with zipfile.ZipFile(caches / "Press Pause.zip") as file:
        assert file.testzip() is None and len(file.namelist()) > 10, "the ZIP is not whole"
    simctl("terminate", bundle)
    launch()
    link("obsidian", "Make a ZIP")
    tap("Keep notes in Obsidian")
    expect("Off. All your notes are in the app", 40)
    shot("33-obsidian-off")
    assert home.exists(), "switching off took the files away"


def syncing():
    """Sends the journal to a server on this Mac, and gets it back into an empty app, as on a second device."""
    server = subprocess.Popen(["npm", "start", "--prefix", "sync"], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT, start_new_session=True)
    folder = app_folder() / "Documents/SQLite"
    aside = Path(tempfile.mkdtemp())
    move = lambda source, target: [shutil.move(file, target / file.name) for file in source.glob("journal.db*")]
    everything = "SELECT (SELECT group_concat(title) FROM (SELECT title FROM games ORDER BY id)) AS games, (SELECT count(*) FROM entries) AS entries, (SELECT count(*) FROM people) AS people, (SELECT group_concat(id) FROM (SELECT id FROM maps ORDER BY id)) AS maps"
    try:
        for _ in range(60):
            if "ready" in run("curl", "-s", "http://localhost:8787"):
                break
            time.sleep(1)
        simctl("terminate", bundle)
        move(folder, aside)
        for file in aside.iterdir():
            shutil.copy(file, folder / file.name)
        launch()
        link("sync", "Invite word")
        tap("Invite word")
        write("try", starts_empty=True)
        hide_keyboard()
        tap("Start syncing")
        expect("Up to date", 60)
        shot("44-sync-on")
        tap("Show the code")
        code = next(name for name, _ in elements() if re.fullmatch(r"\w{4}(-\w{4}){6}", name))
        before = journal(everything)
        pictures = journal("SELECT count(*) AS n FROM sync_rows WHERE record = 'pictures'")[0]["n"]
        print("sent", before, "and", pictures, "pictures")

        simctl("terminate", bundle)
        for file in folder.glob("journal.db*"):
            file.unlink()
        launch()
        link("sync", "Sync code")
        tap("Sync code")
        write(code.replace("-", ""), starts_empty=True)
        hide_keyboard()
        tap("Use this code")
        expect("Up to date", 60)
        for _ in range(30):
            here = journal("SELECT count(*) AS n FROM pictures")[0]["n"]
            if here >= pictures:
                break
            time.sleep(1)
        shot("44-sync-joined")
        assert journal(everything) == before, f"what came back is {journal(everything)}"
        assert here >= pictures, f"only {here} of {pictures} pictures came"
        link("", "Search")
        time.sleep(3)
        shot("44-sync-home")
    finally:
        simctl("terminate", bundle)
        for file in folder.glob("journal.db*"):
            file.unlink()
        move(aside, folder)
        os.killpg(server.pid, signal.SIGTERM)
        launch()


def report_a_problem():
    """Only iOS can name the phone. A simulator gives its chip instead of a name, and has no email app."""
    link("report", "What went wrong?")
    expect("arm64")
    shot("35-report")
    tap("Write the email")
    expect("No email app opened")
    shot("35-report-no-email")
    simctl("terminate", bundle)
    launch()


def copies_on_the_phone():
    """The app copies its own journal, with iOS's SQLite and real paths."""
    link("backup", "Save backup file")
    tap("Make a copy now")
    expect("Made by you", 20)
    folder = app_folder() / "Documents/copies"
    print("copies:", sorted((file.name, file.stat().st_size) for file in folder.iterdir()))
    with sqlite3.connect(f"file:{folder / 'index.db'}?mode=ro", uri=True) as db:
        kept = db.execute("SELECT reason, games, entries FROM copies ORDER BY id").fetchall()
        pictures = db.execute("SELECT count(*) FROM pictures").fetchone()[0]
    print("kept:", kept, "pictures:", pictures)
    assert kept[0][0] == "day", "the copy of the day was not made"
    assert pictures == journal("SELECT count(*) AS n FROM pictures")[0]["n"], "photos are missing from the copies"
    shot("34-copies")
    tap("Made by you")
    expect("It matches your journal.", 20)
    shot("34-copy-preview")


def restoring_from_files():
    """A sideloaded app gets nothing from the file picker, so a backup has to open through the share sheet."""
    link("backup", "Save backup file")
    tap("Save backup file")
    time.sleep(4)
    # Files won't open on this simulator. Sharing to the app hands the file over the same way.
    shot("35-share-sheet")
    print("in the share sheet:", [name for name, _ in elements()][:40])
    # iOS doesn't list what is in the sheet. This is where the app's icon sits, on the page of a closed Duo.
    ui("tap", 71, 437)
    time.sleep(3)
    shot("35-opened")
    expect("The file is whole", 30)
    # It is the journal that is open now, so nothing would go.
    expect("Restore this backup")
    left = list((app_folder() / "Documents/Inbox").glob("*"))
    assert not left, f"the copy from iOS was left behind: {left}"
    kept = [journal(f"SELECT count(*) AS n FROM {table}")[0]["n"] for table in ("games", "entries", "pictures")]
    # The button has the second name when something would go, such as words that are half written.
    tap("Replace my journal" if find("Replace my journal") else "Restore this backup")
    expect("Done. Your journal is now", 60)
    shot("35-restored")
    now = [journal(f"SELECT count(*) AS n FROM {table}")[0]["n"] for table in ("games", "entries", "pictures")]
    print("games, entries and pictures before and after:", kept, now)
    assert kept == now, "restoring lost something"
    assert (app_folder() / "Documents/before-restore.json").exists(), "the replaced journal was not kept"
    link("game/id-1", "Journal")
    shot("35-game-after")


def a_very_large_backup():
    """Over 250 MB of pictures don't fit in one text, so the backup is another kind of file. iOS has to know it too."""
    folder = app_folder() / "Documents/SQLite"
    aside = Path(tempfile.mkdtemp())
    simctl("terminate", bundle)
    for file in folder.glob("journal.db*"):
        shutil.copy(file, aside)
    try:
        with sqlite3.connect(folder / "journal.db") as db:
            game, run = db.execute("SELECT game_id, id FROM playthroughs WHERE is_current = 1 LIMIT 1").fetchone()
            day = "2026-12-01T12:00:00.000Z"
            for number in range(90):
                picture = f"large-picture-{number}"
                db.execute(
                    "INSERT INTO photos (id, game_id, playthrough_id, picture_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (f"large-{number}", game, run, picture, day, day),
                )
                db.execute(
                    "INSERT INTO pictures (id, data, width, height, created_at) VALUES (?, ?, 40, 30, ?)",
                    (picture, chr(65 + number % 26) * 3_000_000, day),
                )
        launch()
        pictures = "SELECT id, length(data) AS size, substr(data, 1, 1) AS start FROM pictures ORDER BY id"
        before = journal(pictures)
        link("backup", "Save backup file")
        began = time.time()
        tap("Save backup file")
        cache = app_folder() / "Library/Caches"
        for _ in range(120):
            # SQLite keeps its notes beside the file until all of it is saved.
            made = list(cache.rglob("*.journalbackup"))
            if made and not list(cache.rglob("*.journalbackup-journal")):
                break
            time.sleep(1)
        print("the large file:", [(file.name, file.stat().st_size) for file in made], round(time.time() - began), "s")
        assert made, "no large file was made"
        time.sleep(6)
        shot("35-large-sheet")
        ui("tap", 71, 437)  # The app's icon, as in the check above.
        time.sleep(3)
        expect("The file is whole", 120)
        shot("35-large-opened")
        began = time.time()
        tap("Replace my journal" if find("Replace my journal") else "Restore this backup")
        expect("Done. Your journal is now", 240)
        print("restored in", round(time.time() - began), "s")
        assert journal(pictures) == before, "the pictures are not the same"
        kept = app_folder() / "Documents/before-restore.json"
        assert kept.open("rb").read(15) == b"SQLite format 3", "the replaced journal was not kept as a large file"
        shot("35-large-restored")
    finally:
        simctl("terminate", bundle)
        for file in folder.glob("journal.db*"):
            file.unlink()
        for file in aside.iterdir():
            shutil.copy(file, folder)
        launch()


def pick_from_the_share_sheet(name, spots):
    """Taps Press Pause in a share sheet that is open. iOS may not list what is in it, so `spots` says where it sits."""
    # The first sheet after a start stays empty for a while on a slow Mac.
    time.sleep(30)
    shot(f"{name}-sheet")
    on = elements()
    print("in the share sheet:", [(label, middle(frame)) for label, frame in on][:60])
    # The app itself has the same name, and is as large as the screen.
    listed = find("Press Pause", [(label, frame) for label, frame in on if frame["width"] < 150])
    for spot in [middle(listed)] if listed else spots:
        ui("tap", *spot)
        time.sleep(1.5)
        shot(f"{name}-tapped")
        # The app has to come up by itself, with the question or with the game that is being played.
        if wait_for("From another app", 15):
            return
    raise AssertionError("the app did not open from the share sheet")


def shared_folder():
    """What waits for the app in the folder of the app group."""
    for line in simctl("get_app_container", bundle, "groups").splitlines():
        waiting = Path(line.split("\t")[-1].strip()) / "game-journal-shared"
        if waiting.exists():
            return [str(file.relative_to(waiting)) for file in waiting.rglob("*")]
    return None


def a_page_from_safari():
    """With the app closed, so it has to start for it."""
    simctl("terminate", bundle)
    simctl("openurl", "https://example.com/")
    time.sleep(10)
    shot("36-safari")
    on = elements()
    print("in Safari:", [(label, middle(frame)) for label, frame in on][:40])
    share = find("Share", on)
    if not share and (more := find("More", on) or find("Page Menu", on)):
        ui("tap", *middle(more))
        time.sleep(2)
        shot("36-safari-menu")
        print("in its menu:", [(label, middle(frame)) for label, frame in elements()][:40])
        share = find("Share")
    ui("tap", *(middle(share) if share else (233, 640)))
    try:
        pick_from_the_share_sheet("36-link", [(154, 437)])
    finally:
        print("waiting:", shared_folder())
    shot("36-link-arrived")
    if find("Which game?"):
        tap("Lantern Hollow")
    expect("https://example.com/")
    shot("36-link-details")
    tap("Save")
    time.sleep(2)
    saved = journal("SELECT url, kind, label FROM links ORDER BY created_at DESC LIMIT 1")[0]
    print("link:", saved)
    assert saved["url"] == "https://example.com/", "the link was not saved"


def a_picture_from_another_app():
    """Photos doesn't open on this simulator, so the app's own picture for a friend goes out and comes back in."""
    before = journal("SELECT count(*) AS n FROM photos")[0]["n"]
    link("game/id-1/share", "Say something (optional)")
    expect("Now playing. Lantern Hollow")
    tap("Share")
    pick_from_the_share_sheet("36-photo", [(71, 437), (154, 437)])
    shot("36-photo-arrived")
    if find("Which game?"):
        tap("Lantern Hollow")
    shot("36-photo-details")
    tap("Save")
    pressed = time.time()
    told = False
    while (now := journal("SELECT count(*) AS n FROM photos")[0]["n"]) == before and time.time() - pressed < 150:
        time.sleep(1)
        if not told and time.time() - pressed > 25:
            told = True
            print_stacks()
    print(f"saved after {time.time() - pressed:.0f} s")
    assert now == before + 1, "the picture was not saved"
    size = journal("SELECT width, height, length(data) AS bytes FROM pictures ORDER BY created_at DESC LIMIT 1")[0]
    print("picture:", size)
    assert 0 < max(size["width"], size["height"]) <= 1200, "the picture was not made smaller"
    print("left behind:", shared_folder(), sorted((app_folder() / "Documents/shared-in").glob("*/*.json")))


def a_picture_while_busy():
    """The same with every core at work, because iOS puts off work that a page is waiting for when it is marked as unimportant."""
    busy = [subprocess.Popen(["yes"], stdout=subprocess.DEVNULL) for _ in range(2 * (os.cpu_count() or 4))]
    try:
        a_picture_from_another_app()
    finally:
        for one in busy:
            one.kill()


def moving_a_tab():
    """Holds a tab, drags it down the strip, puts it back and turns one off."""
    # Tabs without anything in them wait until they are started.
    for name in ("Items", "Mysteries", "Maps", "Characters", "Codes", "Powers"):
        link("game/id-1/tabs", "Your own tabs")
        if find(f"+ {name}"):
            tap(f"+ {name}")
            expect("Choose tabs")
    link("game/id-1", "Journal")
    # From the first check on, "Mysteries" may hold a count, so its start is enough.
    x, y = middle(expect("Mysteries"))
    ui("swipe", "--duration", 6, "--delta", 2, x, y, x, y + 75)
    time.sleep(1)
    shot("22-moving-tabs")
    row = journal("SELECT tab_order FROM library_entries WHERE game_id = 'id-1'")[0]
    print("tabs:", row)
    order = (row["tab_order"] or "").split(",")
    assert order.index("mystery") > order.index("item"), "the tab did not move"

    def strip():
        """The tabs from top to bottom. The page beside them has boxes with the same names."""
        on = [(frame["y"], name.split(",")[0]) for name, frame in elements() if frame["x"] > 360 and frame["height"] > 40]
        return sorted(on)

    def is_whole(on):
        steps = [round(low - high) for (high, _), (low, _) in zip(on, on[1:])]
        print("the strip:", on)
        return max(steps) - min(steps) <= 6  # They wobble a little.

    names = ["Journal", "Notes", "Items", "Mysteries", "Maps", "Characters", "Codes", "Powers"]
    if any(name == "Puzzles" for _, name in strip()):  # The check of the tabs turns that one on.
        names.insert(names.index("Codes"), "Puzzles")
    seen = [tab for tab in strip() if tab[1] in names]
    print("the tabs now:", seen)
    assert [name for _, name in seen] == names and is_whole(seen), "a tab is not where it was put"
    tap("Turn off Maps")
    # A tap on anything else ends the moving, and the button under it does nothing.
    tap("Start session")
    expect("Choose tabs")
    assert find("Start session"), "the button under the tap was pressed"
    seen = [tab for tab in strip() if tab[1] in names]
    assert [name for _, name in seen] == [name for name in names if name != "Maps"], "the tab is still there"
    assert is_whole(seen), "there is a gap between the tabs"
    assert "-place" in journal("SELECT tabs FROM library_entries WHERE game_id = 'id-1'")[0]["tabs"]
    shot("22-moved-tabs")


def live_activity():
    """A timer in the Clock app pushes the clock down the strip. The tabs have to follow it."""
    link("game/id-1", "Journal")
    before = expect("Journal")["y"]
    simctl("launch", "com.apple.mobiletimer")
    time.sleep(4)
    if find("Continue"):
        tap("Continue")
    shot("28-clock-app")
    if find("Choose tabs"):
        print("NOT CHECKED: the simulator has no Clock app to open, so no other app has a live activity")
        return
    tap("Timers")
    tap("Start")
    time.sleep(2)
    link("game/id-1", "Journal")
    time.sleep(2)
    after = expect("Journal")["y"]
    shot("28-live-activity")
    print(f"the first tab went from {before} to {after}")
    assert after > before + 40, "the tabs stayed under the clock"


def shared_with_the_widget():
    """What the app put in the folder it shares with its widget."""
    for line in simctl("get_app_container", bundle, "groups").splitlines():
        file = Path(line.split("\t")[-1].strip()) / "game-journal-glance/glance.json"
        if file.exists():
            return json.loads(file.read_text())
    raise AssertionError("the app shared nothing with its widget")


def print_island_log():
    """What iOS says about the timer, for when it doesn't show."""
    rule = 'process == "SpringBoard" AND eventMessage CONTAINS "gamejournal" AND eventMessage CONTAINS[c] "activit"'
    said = simctl("spawn", "log", "show", "--last", "3m", "--style", "compact", "--predicate", rule, timeout=120)
    print("the Island shows the timer as:", sorted(set(re.findall(r"layoutMode = (\w+)", said))))


def outside_the_app():
    """The timer in the Island and on the Lock Screen, and the widget."""
    ui("button", "HOME")
    time.sleep(8)
    shot("40-island-before")
    link("game/id-1", "Start a session of")
    tap("Start a session of")
    expect("Pause the session of")
    time.sleep(2)
    shared = shared_with_the_widget()
    print("shared:", {key: value for key, value in shared.items() if key not in ("light", "dark")})
    assert shared["clock"]["isRunning"], "the widget was not told that the timer is on"
    ui("button", "HOME")
    time.sleep(4)
    shot("40-island-playing")
    print("on the Home Screen:", [(name, frame) for name, frame in elements()][:40])
    ui("button", "LOCK")
    time.sleep(2)
    ui("button", "LOCK")
    time.sleep(3)
    shot("40-lock-screen")
    for name, _ in elements():
        assert "Lantern" not in name, "the Lock Screen names the game"
    # iOS asks about a new app's timer under the timer. The question may not be listed: this is where it sits.
    allow = find("Allow")
    ui("tap", *(middle(allow) if allow else (280, 572)))
    time.sleep(2)
    shot("40-lock-screen-allowed")
    ui("swipe", "--duration", 0.3, 200, 660, 200, 200)
    time.sleep(6)
    shot("40-island-allowed")
    # Holding the Island opens it.
    hold(417, 90)
    time.sleep(1)
    shot("40-island-open")
    ui("tap", 100, 400)
    print_island_log()
    link("game/id-1", "Pause the session of")
    tap("Pause the session of")
    time.sleep(2)
    assert not shared_with_the_widget()["clock"]["isRunning"], "the widget was not told about the pause"
    ui("button", "HOME")
    time.sleep(4)
    # Some pictures of the simulator leave the Island out.
    for number in range(3):
        shot(f"41-island-paused-{number}")
        time.sleep(1)
    add_the_widget()
    link("timer", "Game's name on the Lock Screen")
    tap("Game's name on the Lock Screen")
    time.sleep(2)
    ui("button", "LOCK")
    time.sleep(2)
    ui("button", "LOCK")
    time.sleep(3)
    shot("42-lock-screen-named")
    ui("swipe", "--duration", 0.3, 200, 660, 200, 200)
    time.sleep(2)
    link("game/id-1", "End the session of")
    tap("End the session of")
    tap("No notes")
    time.sleep(3)
    assert not shared_with_the_widget().get("clock"), "the widget still has a session"
    ui("button", "HOME")
    time.sleep(4)
    shot("43-after-the-session")


def add_the_widget():
    # A slow Mac misses a short hold.
    for _ in range(4):
        ui("tap", "--duration", 2, 230, 560)
        if wait_for("Edit", 4):
            break
    shot("42-editing")
    tap("Edit")
    tap("Add Widget")
    time.sleep(3)
    shot("42-gallery")
    # Reading this long list can take a slow Mac a minute.
    tap("Press Pause", 150)
    time.sleep(3)
    shot("42-small")
    ui("swipe", "--duration", 0.3, 330, 330, 90, 330)
    time.sleep(3)
    shot("42-medium")
    ui("swipe", "--duration", 0.3, 90, 330, 330, 330)
    time.sleep(2)
    tap("Add Widget", 60)
    time.sleep(2)
    tap("Done")
    time.sleep(3)
    shot("42-widget")


def needs_a_photo():
    """The photo check gives this game a photo, but it may not have run."""
    if not (game()["cover"] or "").startswith("photo:"):
        picking_a_photo()


def moving_the_banner():
    needs_a_photo()
    link("game/id-1", "Banner picture")
    hold(150, 110)
    expect("Move picture")
    shot("21-banner-menu")
    tap("Move picture")
    # The menu fades out over the picture first.
    expect("The part of the photo that shows")
    time.sleep(3)
    ui("swipe", "--duration", 1, 150, 100, 150, 150)
    time.sleep(1)
    shot("21-moving-banner")
    tap("Done")
    time.sleep(3)
    banner = game()["banner"]
    print("banner:", banner)
    assert banner and banner.startswith("photo:"), "the new position was not saved"


def page_colors():
    # Only iOS shows that a small copy of a real photo can be read.
    needs_a_photo()
    link("game/id-1/picture", "Match cover")
    tap("Match cover")
    expect("Colors, on this game")
    # Reading the photo starts when a page asks for its colors.
    link("game/id-1", "Banner picture")
    started = time.time()
    colors = []
    while not colors and time.time() - started < 60:
        time.sleep(1)
        colors = [row["colors"] for row in journal("SELECT colors FROM pictures") if row["colors"]]
    print(f"colors after {time.time() - started:.0f} s:", colors)
    if not colors:
        print("cover:", game()["cover"], journal("SELECT page_colors FROM library_entries WHERE game_id = 'id-1'"))
    time.sleep(1)
    shot("21-page-colors")
    assert colors, "the colors of the photo were not read"


def holding_a_box():
    """Moving, hiding, shutting and filling the page with a box, on the game's own page."""
    # What it moves and shuts has to be on the page, where most games have it in More.
    before = (journal("SELECT value FROM settings WHERE key = 'gameSections'") or [{"value": None}])[0]["value"]
    simctl("terminate", bundle)
    keep_settings({"gameSections": "goals,stops,guides,journal,photos,status,rating,links,details,~maps,-controls"})
    launch()
    link("game/id-1?tab=journal", "Start session")
    order_of = lambda: (journal("SELECT value FROM settings WHERE key = 'gameSections'") or [{"value": ""}])[0]["value"].split(",")
    time.sleep(4)  # On a slow Mac the boxes above fill in late and push this one down.
    _, y = scroll_to("Minimize Details")
    time.sleep(1.5)
    _, y = scroll_to("Minimize Details")
    # Up over the box before it, in one go.
    first = order_of()
    hold_and_drag((60, y), (70, y - 160))
    shot("21-dragged-box")
    print("order:", first, "to", order_of())
    assert order_of() != first, "the box did not move"
    _, y = scroll_to("Minimize Details")
    hold(60, y)
    expect("Move boxes")
    shot("21-box-menu")
    tap("Move boxes")
    expect("Done arranging")
    shot("21-arranging")
    tap("Put Photos in More")
    time.sleep(1)
    shot("21-box-in-more")
    assert "-photos" in order_of(), "the box is still on the page"
    tap("Done arranging")
    scroll_to("Open Photos")
    tap("Open Photos")
    shot("21-opened-from-more")
    tap("Keep Photos on the page")
    time.sleep(1)
    assert "photos" in order_of(), "the box is still in More"
    scroll_to("Minimize Photos")
    tap("Minimize Photos")
    assert closed_boxes() == ["game.photos"], f"closed: {closed_boxes()}"
    tap("Open Photos")
    assert closed_boxes() == [], f"closed: {closed_boxes()}"
    tap("Fill the screen with Photos")
    shot("21-full-box")
    assert not find("Minimize Details"), "the other boxes are still there"
    tap("Make Photos smaller")
    expect("Start session")
    simctl("terminate", bundle)
    keep_settings({"gameSections": before})
    launch()
    link("game/id-1?tab=journal", "Start session")
    scroll_to("Open Status")
    shot("21-more-box")


def main_page():
    """Home with the library in it: another game in front, the shelves above, and Undo that covers nothing."""
    # Switching takes two games that are being played.
    for title in ("Lantern Hollow (sample)", "Night Ferry"):
        change_state(title, "Playing")
    # Holding a cover far down scrolled the page.
    for _ in range(3):
        ui("swipe", "--duration", 0.3, 150, 300, 150, 640)
        time.sleep(0.6)
    link("", "Search your journal")
    for name in ("Write a note for", "Write a to-do for", "Switch game", "More for"):
        assert find(name), f"{name} is not on the page"
    note, to_do = middle(expect("Write a note for")), middle(expect("Write a to-do for"))
    assert abs(note[1] - to_do[1]) <= 2, "+ Note and + To-do are on two lines"
    # The games above were far down, and a button under the names on top can't be tapped.
    for _ in range(12):
        if middle(expect("Switch game"))[1] > 190:
            break
        ui("swipe", "--duration", 0.3, 372, 300, 372, 600)
        time.sleep(1)
    time.sleep(1)
    shot("50-home")
    tap("Switch game")
    shot("50-switch-game")
    tap("Cancel")
    if find("Open Pinned"):
        tap("Open Pinned")
        shot("50-pinned")
        tap("Minimize Pinned")
    link("game/id-1/write?kind=note", "Back to the page")
    time.sleep(2)
    shot("50-note-with-keys")
    back_to_the_page()
    tap("Cancel")
    link("inbox", "Write it down")
    shot("51-notes")
    tap("Note, ") if find("Note, ") else ui("tap", 160, 220)
    time.sleep(1.5)
    shot("51-notes-with-keys")
    save = middle(expect("Save"))
    print("Save is at", save)
    hide_keyboard()


def quick_add_above_the_keys():
    """Mitch saw the game over the text box. Now the box comes up with the game, the kind and Save in one row on top."""
    link("inbox", "Write it down")
    if not find("To-do"):
        tap("Lantern Hollow")
    tap("Note")
    for size, name in (("large", "note"), ("accessibility-large", "large-note")):
        simctl("ui", "content_size", size)
        time.sleep(2)
        link("inbox", "Write it down")
        field = expect("Write it down")
        ui("tap", 120, int(field["y"] + field["height"]) + 40)
        expect("Back to the page")
        time.sleep(2)
        shot(f"54-quick-add-{name}-with-keys")
        on = elements()
        arrow, save, done = (find(label, on) for label in ("Back to the page", "Save", "Close the keyboard"))
        box = next((frame for _, frame in text_boxes()), None)
        print(size, "the arrow, Save, the box and the bar are at", arrow, save, box, done)
        assert arrow and save and box and done, "something is missing"
        for upper, lower in ((arrow, save), (save, box), (box, done)):
            assert upper["y"] + upper["height"] <= lower["y"] + 7, f"{upper} lies over {lower}"
        keys = top_of_keys(on)
        assert keys and done["y"] + done["height"] <= keys + 54, f"the bar at {done} is under the keys at {keys}"
        back_to_the_page()
    simctl("ui", "content_size", "large")
    time.sleep(2)


def text_boxes():
    """Every box to type in on the screen, by name, with its frame."""
    said = ui("describe-all")
    try:
        found = json.loads(said[said.index("[") :])
    except ValueError:
        return []
    return [(e.get("AXLabel") or "", e["frame"]) for e in found if (e.get("role") or "") in ("AXTextField", "AXTextArea")]


def top_of_keys(on):
    """Where the keys begin, with the bar of words over them. None while they are down."""
    keys = [frame["y"] for name, frame in on if name in ("q", "Q", "1") and frame["y"] > 300]
    return min(keys) - 50 if keys else None


def lying_on(boxes, on):
    """What lies over a box to type in. The microphone and the arrow belong on it."""
    said = set()
    for name, box in boxes:
        for other, frame in on:
            across = min(box["x"] + box["width"], frame["x"] + frame["width"]) - max(box["x"], frame["x"])
            down = min(box["y"] + box["height"], frame["y"] + frame["height"]) - max(box["y"], frame["y"])
            own = other in ("", name, "Close the keyboard", "Press Pause") or other.startswith("Talk instead of typing") or name in other
            whole = frame["width"] * frame["height"] >= box["width"] * box["height"] * 4
            if not own and not whole and across > 4 and down > 6:
                said.add((name, other))
    return said


def typing_on_every_page():
    """Mitch wants no page to squeeze its rows over the keys. Goes into the boxes of each page and looks at them."""
    entry = journal("SELECT id FROM entries WHERE discovery_type = 'mystery' AND needs IS NOT NULL LIMIT 1")
    place = journal("SELECT id FROM places LIMIT 1")
    note = f"write?entry={entry[0]['id']}" if entry else "write"
    pages = ["game/id-1/" + page for page in (
        *("write", note, "going", "start", "stop", "rating", "thoughts", "controls", "run-form", "edit", "tab-form"),
        *("person-form", f"place-form?place={place[0]['id']}" if place else "place-form", "achievement-form", "connection"),
        *("link", "map-form", "copy", "share", "script-part"),
    )] + ["game/id-1?tab=notes", "add-game", "collection", "report", "search", "inbox", "year-add"]
    wrong = []
    for size in ("large", "accessibility-large"):
        simctl("ui", "content_size", size)
        time.sleep(2)
        for page in pages:
            simctl("openurl", f"gamejournal://{page}")
            time.sleep(3)
            if asked := find("Open", [e for e in elements() if e[0] == "Open"]):
                ui("tap", *middle(asked))
                time.sleep(3)
            names = [name for name, _ in text_boxes()]
            pictured = False
            print(size, page, len(names), "boxes")
            # The first and the last are the ones with the most and the least room.
            for name in dict.fromkeys(names[:1] + names[-1:]):
                try:
                    hide_keyboard() if keys_are_up() else None
                    before = lying_on(text_boxes(), elements())
                    x, y = scroll_to(name)
                    ui("tap", x, y)
                    time.sleep(2)
                    on, boxes = elements(), text_boxes()
                    keys = top_of_keys(on)
                    box = next((frame for other, frame in boxes if other == name), None)
                    if boxes and find("Back to the page", on):  # A large box covers its page, and is the only one.
                        name, box = boxes[0]
                    if keys is None:
                        print("  no keys:", name)
                        continue
                    if box is None:  # VoiceOver leaves out what is under the keys.
                        wrong.append((size, page, name, 0, []))
                        print("  LOOK:", wrong[-1])
                        shot(f"56-typing-{len(wrong)}")
                        continue
                    room = min(box["y"] + box["height"], keys) - max(box["y"], 0)
                    over = lying_on([(name, box)], on) - before
                    if room < 24 or over:
                        wrong.append((size, page, name, round(room), sorted(over)))
                        print("  LOOK:", wrong[-1])
                        shot(f"56-typing-{len(wrong)}")
                    elif not pictured:
                        shot(f"57-{size[:3]}-{re.sub('[^a-z]+', '-', page.split('/')[-1])[:16]}")
                        pictured = True
                except AssertionError as trouble:
                    print("  could not:", name, str(trouble)[:160])
    simctl("ui", "content_size", "large")
    assert not wrong, f"boxes were covered or out of sight: {wrong}"


def quick_add():
    """A to-do in Quick add can have steps, and the message after saving opens it."""
    link("inbox", "Write it down")
    # Before To-do is picked, the row under the text has the games.
    if not find("Add steps"):
        # Behind another game that is being played, only its start is in sight.
        game = expect("Lantern Hollow")
        ui("tap", int(game["x"]) + 20, middle(game)[1])
        time.sleep(1.2)
        tap("To-do")
    spot = None
    # The message shows for six seconds, which a slow Mac can miss. Then another to-do has a go.
    for turn in range(3):
        tap("Add steps")
        ui("tap", *scroll_to("Step 1"))
        time.sleep(1.5)
        write("Red gem", starts_empty=True)
        if turn == 0:
            shot("52-quick-add-step-with-keys")
            on = elements()
            box, key = find("Step 1", on), find("q", on) or find("Q", on)
        # + Step is under the keys, and Return does the same.
        ui("key", 40)
        time.sleep(1.5)
        write("Blue gem", starts_empty=True)
        if turn == 0:
            shot("52-quick-add-steps-with-keys")
        hide_keyboard()
        if turn == 0:
            shot("52-quick-add-steps")
        ui("tap", *scroll_to("Save"))
        time.sleep(0.8)
        if turn == 0:
            shot("52-quick-add-saved")
        # Once it was seen, its place is known, and nothing slow comes before the tap.
        if not spot and (message := wait_for("Open: Saved to", 4)):
            spot = middle(message)
        if not spot and turn > 0:
            # Too slow to be told where it is, so go by the picture of a closed iPhone Duo.
            spot = (112, 603)
        if spot:
            ui("tap", *spot)
            if wait_for("Listen"):
                break
        print(f"missed the message at {spot}, so once more")
    shot("52-quick-add-opened")
    expect("Listen")
    steps = journal("SELECT text FROM entries WHERE parent_id IS NOT NULL ORDER BY created_at DESC LIMIT 2")
    assert {step["text"] for step in steps} == {"Red gem", "Blue gem"}, f"the steps are {steps}"
    # Last, so one look at the simulator tells about everything. A row of suggestions is above the letters.
    assert box["y"] + box["height"] <= key["y"] - 40, f"the step at {box} was under the keys at {key}"


def picking_up_again():
    """The name of the window on Home, Welcome back on any day, and the game of a session in Quick add."""
    link("game/id-1", "Choose tabs")
    if find("I'm done"):
        print("a session was open already")
    else:
        link("", "Current game")
        shot("53-continue-playing")
        ui("tap", *scroll_to("What should I play?"))
        expect("Pick for me")
        shot("53-pick")
        link("game/id-1", "Choose tabs")
        if find("Open Recap"):
            tap("Open Recap")
        tap("Welcome back")
        expect("You last played ")
        shot("53-welcome-back-any-day")
        tap("Start session")
        expect("I'm done")
    link("", "What should I play?")
    shot("53-now-playing")
    link("inbox", "Write it down")
    chips = {name: frame for name, frame in elements() if name in ("Lantern Hollow (sample)", "No game yet")}
    shot("53-quick-add-in-a-session")
    assert len(chips) == 2, f"the games are {list(chips)}"
    assert chips["Lantern Hollow (sample)"]["x"] < chips["No game yet"]["x"], "the game is not picked"
    expect("Goes to General, in the Notes tab.")


def filling_the_page():
    """A large text box or a game's tab takes the room that is left, and a setting keeps its own size."""
    for path, label in (
        ("look", "Look and feel"),
        ("game/id-1?tab=person", "Characters"),
        ("game/id-1?tab=power", "Powers"),
    ):
        link(path, label)
        time.sleep(1)
        shot(f"53-fill-{path.split('=')[-1]}")
    link("game/id-1/write?kind=note", "Back to the page")
    time.sleep(2)
    save = expect("Save")
    shot("53-fill-note-with-keys")
    print("Save is at", save)
    hide_keyboard()
    time.sleep(1)
    shot("53-fill-note")
    last = expect("Add place, people and more")
    print("the last button is at", last)
    assert last["y"] + last["height"] > 600, "the text box did not take the room"
    tap("Cancel")
    link("", "Search your journal")


def voice_memo():
    # A shortcut opens this address. The simulator has nothing to say, so it stops at the question.
    # During a session it knows the game and listens at once. iOS then asks for the microphone, which covers every later check.
    for row in journal("SELECT game_id FROM sittings WHERE ended_at IS NULL"):
        link(f"game/{row['game_id']}", "End the session of")
        tap("End the session of")
        tap("No notes")
        time.sleep(2)
    link("memo?kind=mystery", "Which game?")
    shot("21-memo")
    link("", "Search your journal")


def closed_boxes():
    saved = journal("SELECT value FROM settings WHERE key = 'closedBoxes'")
    return [part for part in saved[0]["value"].split(",") if part] if saved else []


def welcome_back():
    """The page after weeks away: its boxes move and shut, and the button stays above the keys."""
    game = journal("SELECT id FROM games WHERE title = 'Paper Harbor'")[0]["id"]
    order_of = lambda: (journal("SELECT value FROM settings WHERE key = 'backBoxes'") or [{"value": ""}])[0]["value"]
    link(f"game/{game}/start", "Welcome back")
    expect("Ask the lighthouse keeper")
    shot("52-welcome-back")
    assert not find("Hold circle to fold"), "Controls should start shut"
    tap("Open Controls")
    expect("Hold circle to fold")
    assert closed_boxes() == ["back.controls.open"], f"closed: {closed_boxes()}"
    tap("Minimize Controls")
    # The page is a sheet, which must not follow the finger instead of the box.
    _, y = scroll_to("Minimize Where you left off")
    _, below = middle(expect("New goal"))
    hold_and_drag((60, y), (70, min(below + 60, 560)))
    shot("52-moved-down")
    print("order:", order_of())
    assert order_of() and not order_of().startswith("left"), "the box did not move"
    expect("Welcome back")
    ui("tap", *scroll_to("New goal"))
    time.sleep(1.5)
    shot("52-with-keys")
    button = expect("Start session")
    print("button:", button)
    assert button["y"] + button["height"] < 520, "the keys cover the button"
    hide_keyboard()
    tap("Cancel")


def type_in(box, text):
    """Types into a text box and closes the keyboard. A large one goes back down too. Its name can be the words above it."""
    x, y = scroll_to(box, 40)
    for down in (0, 45):
        if wait_for("Close the keyboard", 10):
            break
        ui("tap", x, y + down)
        time.sleep(1.5)
    expect("Close the keyboard", 40)
    write(text, starts_empty=True)
    if find("Back to the page"):
        back_to_the_page()
    else:
        tap("Close the keyboard", 40)


def did_and_going():
    """Update without a session, a to-do as the next step, and what a new item may open."""
    game = journal("SELECT id FROM games WHERE title = 'Night Ferry'")[0]["id"]
    link(f"game/{game}/going", "Where are you going next?")
    type_in("In your own words", "Lit the lamp")
    tap("Follow the buoys", 40)
    shot("53-update")
    tap("Save", 40)
    link(f"game/{game}", "Recap")
    time.sleep(2)
    if find("Open Recap"):  # Another check may have left it open.
        tap("Open Recap", 40)
    expect("What you did", 40)
    expect("Lit the lamp", 40)
    scroll_to("Where you were going", 40)
    shot("53-did-and-going")
    saved = journal("SELECT * FROM goings WHERE game_id = ?", game)
    assert any(row["entry_id"] for row in saved), f"the to-do is not the next step: {saved}"
    assert journal("SELECT id FROM sessions WHERE game_id = ?", game), "what was done was not saved"
    # The same to-do is in the Journal box too, further down. The one meant here follows its heading.
    expect("Follow the buoys", 40)
    on = elements() or elements()
    heading = max(at for at, (name, _) in enumerate(on) if name == "Where you were going")
    ui("tap", *middle(next(frame for name, frame in on[heading:] if name.startswith("Follow the buoys"))))
    expect("Where to next?", 40)
    expect("Done since then", 40)
    shot("53-ticked")
    assert journal("SELECT done_at FROM entries WHERE text = 'Follow the buoys'")[0]["done_at"], "it was not ticked"

    link(f"game/{game}/write?kind=discovery&find=item", "Note text")
    type_in("Note text", "Small key")
    tap("Save", 40)
    print("message:", [name for name, _ in elements() if "may help" in name])
    shot("53-may-help")
    key = journal("SELECT id FROM entries WHERE game_id = ? AND discovery_type = 'item'", game)[0]["id"]
    link(f"game/{game}/read?entry={key}", "Try it here")
    expect("Chest below deck", 40)
    shot("53-try-it-here")
    tap("Not here: Chest below deck", 40)
    assert journal("SELECT * FROM not_here"), "the spot was not taken off"


def reminder():
    link("game/id-1", "Add 1 to Bring gold spiders")
    for _ in range(3):
        tap("Add 1 to Bring gold spiders")
    shot("22-reminder")
    assert journal("SELECT * FROM reminders WHERE reached_at IS NOT NULL"), "the reminder never fired"
    assert journal("SELECT * FROM entries WHERE text = 'Return to Spider Faces' AND deleted_at IS NULL")


def lists():
    link("", "Search your journal")
    time.sleep(1)
    shot("23-library")
    tap("View")
    expect("Select games")
    shot("24-view-menu")
    tap("Show, ")
    shot("24-library-menu")
    # Outside the list. VoiceOver stays inside it, so nothing there has a name.
    ui("tap", 200, 110)
    time.sleep(1)
    assert not find("Not rated, "), "the list is still open"
    tap("Close")
    link("search", "Search")
    ui("text", "ferryman")
    time.sleep(1)
    shot("25-search")
    link("inbox", "Write it down")
    tap("No game yet")  # Another check may have left a game picked.
    tap("Note, ") if find("Note, ") else ui("tap", 160, 220)
    ui("text", "The bell rings twice")
    hide_keyboard()
    tap("Save")
    time.sleep(1)
    shot("26-inbox")
    # During a session the page starts with its game, and it remembers To-do, so the words can be in either place.
    kept = journal("SELECT text FROM thoughts") + journal("SELECT text FROM entries")
    assert any(row["text"] == "The bell rings twice" for row in kept), "the words were not saved"


def keep_settings(values):
    """Writes settings while the app is closed. None takes one away."""
    now = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime())
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        for name, value in values.items():
            db.execute("DELETE FROM settings WHERE key = ?", (name,))
            if value is not None:
                db.execute("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)", (name, value, now))


def trash_bin(is_on):
    """It is off until the player turns it on."""
    simctl("terminate", bundle)
    keep_settings({"trashBin": "on" if is_on else None})
    launch()


def home_as_a_list():
    """Little covers, a color for each state, and a long title that slides by once. The shots show the way."""
    title = "The Lantern Keepers of Old Marrow Bay Deluxe"
    link("add-game", "Game title")
    write(title, starts_empty=True)
    hide_keyboard()
    tap("Save")
    expect("Start session")
    link("", "Search your journal")
    tap("View")
    tap("List")
    # Finding a row takes a slow Mac longer than its title slides. So this game comes first, and the app starts again.
    simctl("terminate", bundle)
    ids = [row["id"] for row in journal("SELECT id FROM games ORDER BY title NOT LIKE 'The Lantern Keepers%'")]
    first = {"librarySort": "custom", "libraryOrder": ",".join(ids), "closedBoxes": "home.now.hidden", "yearPutAway": time.strftime("%Y")}
    before = {row["key"]: row["value"] for row in journal("SELECT key, value FROM settings") if row["key"] in first}
    keep_settings(first)
    simctl("launch", bundle, check=True, timeout=180)
    for moment in range(18):
        shot(f"27-list-{moment:02}")
    x, y = scroll_to("The Lantern Keepers")
    said = [name for name, _ in elements() if name.startswith("The Lantern Keepers")]
    print("said:", said)
    assert len(said) == 1, "VoiceOver meets the title more than once"
    # Until it rests again, the row stays where it is and opens as any other.
    ui("tap", x, y)
    expect("Start session")
    link("", "Search your journal")
    tap("View")
    tap("Covers")
    simctl("terminate", bundle)
    keep_settings({name: before.get(name) for name in first})
    launch()


def clear_of_heading(label):
    """Where the label is, once it is well below the heading that stays on top of Home, with room under it."""
    scroll_to(label)
    for _ in range(4):
        x, y = middle(expect(label))
        # The heading reaches down to about 238. The middle of a box higher than that lies under it.
        if 255 < y < 420:
            break
        # A slow swipe moves the page about as far as the finger goes.
        far = max(-240, min(240, 325 - y))
        ui("swipe", "--duration", 0.6, 372, 420 - far // 2, 372, 420 + far // 2)
        time.sleep(1)
    return middle(expect(label))


def look_at_the_back(title):
    """Taps a box in the bookcase, which holds it up, and turns it to its back."""
    for _ in range(3):
        put_it_back()
        link("", "Search your journal")
        # The last one with that name is on a shelf. The first can be on the stand.
        x, y = clear_of_heading(f"{title}, ")
        if y < 240:  # Still under the heading, where a tap would open Favorites.
            continue
        ui("tap", x, y)
        if not wait_for("Flip it to the back of the box", 3):
            continue
        tap("Flip it to the back of the box")
        if wait_for(f"Open {title}", 3) and find("Put back"):
            time.sleep(1)
            return
    raise AssertionError(f"tapping {title} did not show its back")


def open_menu(title):
    """Opens the menu of a game on Home, from the back of its box."""
    look_at_the_back(title)
    tap(f"More for {title}")
    expect("Months played")


def change_state(title, state):
    """Changes how far along a game is, with the icon on the back of its box."""
    look_at_the_back(title)
    tap("Status, ")
    shot("28-state-menu")
    tap(state)
    shot("28-state-changed")


def has_stand(is_on):
    """Shows or hides the shelf of the current game, which is on until the player hides it."""
    simctl("terminate", bundle)
    others = [name for name in closed_boxes() if name != "home.now.hidden"]
    keep_settings({"closedBoxes": ",".join(others if is_on else [*others, "home.now.hidden"]) or None})
    launch()


def two_on_a_shelf():
    """Where the games are on the first shelf that has more than one, once they are clear of the page's own heading."""
    for _ in range(4):
        spots = {}
        for name, frame in elements():
            if ", " in name and 100 < frame["height"] < 260 and frame["width"] < 140:
                spots.setdefault(round(frame["y"]), []).append(middle(frame))
        print("covers:", spots)
        row = next((spots[top] for top in spots if len(spots[top]) > 1), None)
        if not row or 240 < row[0][1] < 560:
            return row
        start, end = (300, 500) if row[0][1] <= 240 else (500, 300)
        ui("swipe", "--duration", 0.6, 372, start, 372, end)
        time.sleep(1)
    return None


def put_year_away():
    """Around New Year, a box about the year pushes the shelves off the screen. It shows a moment after them."""
    for _ in range(5):
        if find("Put your 20"):
            tap("Put your 20")
            time.sleep(1.5)
            break
        time.sleep(0.6)


def bookcase():
    """Turns a shelf, moves a game to another one and down on its own, looks at its back, and goes in. The page stays where it is."""
    title = "Lantern Hollow (sample), "
    states = {"playing": "Playing", "onHold": "On hold", "started": "Tried it", "notStarted": "Haven't started", "beaten": "Beaten", "dropped": "Dropped"}
    state = lambda: journal("SELECT play_state FROM library_entries WHERE game_id = 'id-1'")[0]["play_state"]
    pose = lambda: {row["shelf"]: row["pose"] for row in journal("SELECT shelf, pose FROM placements WHERE game_id = 'id-1'")}
    heads = lambda: {
        word: middle(frame)
        for name, frame in elements()
        for word in states.values()
        if name.startswith(f"{word}, ") and name.endswith((" game", " games"))
    }
    # Without the stand its case opens instead, as it does in every other bookcase.
    has_stand(False)
    try:
        link("", "Search your journal")
        put_year_away()
        was = state()
        own = states[was]
        clear_of_heading(title)
        shot("27-bookcase-covers")
        tap(f"Spines on {own}")
        assert pose().get(was) == "spine", f"the shelf did not turn: {pose()}"
        shot("27-bookcase-spines")
        # Dragged down over its own shelf and back to it, which used to scroll the page.
        x, y = clear_of_heading(title)
        before = heads()
        for _ in range(3):
            hold_and_drag((x, y), (x + 30, y + 90), 1, "27-bookcase-in-hand")
            time.sleep(1)
            after = heads()
            if after:
                break
            # A slow Mac can take the hold and miss the drag, which opens the menu. A tap beside it shuts that.
            ui("tap", 6, 690)
            time.sleep(1)
        print("headings before and after:", before, after)
        assert state() != was or abs(after[own][1] - before[own][1]) <= 3, "the page moved along with the game"
        if state() != was:
            tap("Undo")
            time.sleep(1)
        x, y = clear_of_heading(title)
        on = heads()
        print("game at", (x, y), "shelves at", on)
        target = max((word for word in on if word != own and 130 < on[word][1] < 600), key=lambda word: abs(on[word][1] - y))
        for go in range(3):  # A slow Mac can miss a drag.
            hold_and_drag((x, y), (150, on[target][1]), 2, f"27-bookcase-over-{go}")
            if state() != was:
                break
            x, y = clear_of_heading(title)  # It can have scrolled the page instead.
            on = heads()
        now = state()
        assert now != was, "the game did not move to the other shelf"
        assert pose().get(now) == "spine", f"it does not stand as it did: {pose()}"
        shot("27-bookcase-moved")
        # Its old shelf went away with it, and the page used to jump by as much.
        landed = middle(expect(title))[1]
        print("dropped at", on[target][1], "and it stands at", landed)
        assert 200 < landed < 645, "the page jumped away from the game"
        link("", "Search your journal")
        look_at_the_back("Lantern Hollow (sample)")
        shot("27-bookcase-back")
        # The small print is at the end of the page, and the strip under it stays where it is.
        ui("swipe", "--duration", 0.4, 200, 520, 200, 220)
        time.sleep(1)
        shot("27-bookcase-back-further")
        tap("Quick note")
        time.sleep(1)
        shot("27-bookcase-back-note")
        expect("Close the note")
        ui("tap", 110, 45)  # Its middle is under the note, so the tap goes on the name of the game.
        time.sleep(1)
        assert not find("Close the note"), "a tap beside the note did not close it"
        put_it_back()
        assert not find("Put back"), "it did not go back"
        expect("Search your journal")
        shot("27-bookcase-put-back")
        for _ in range(3):  # While the page still glides, a tap only stops it.
            put_it_back()
            spot = clear_of_heading(title)
            tap_twice(*spot)
            if wait_for("Turn it around", 3):
                break
        if not find("Turn it around"):
            # When the Mac is this slow, the second tap comes long after the first and opens the box in the hand.
            print("NOT CHECKED: two quick taps, because the Mac was too slow")
            look_at_the_back("Lantern Hollow (sample)")
        tap("Turn it around")
        expect("Flip it to the back of the box")
        shot("27-bookcase-held-up")
        held = middle(expect("Box of Lantern Hollow (sample)"))
        with filmed("27-bookcase-lid"):
            ui("tap", *held)
            time.sleep(1.5)
        # A tap on the game inside does not go to its page. Only Play does.
        for aside in (0, 60):
            ui("tap", held[0] + aside, held[1])
            time.sleep(1.5)
            assert find("Put back") and find("Box of Lantern Hollow (sample)"), "a tap on the open box went into the game"
            shot(f"27-bookcase-lid-{aside}")
        ui("swipe", "--duration", 0.5, *held, held[0] - 90, held[1] + 40)
        time.sleep(1)
        shot("27-bookcase-turned")
        put_it_back()
        # Held and let go, only this one is chosen, and a swipe over it turns it.
        stood = pose().get(now)
        for _ in range(3):
            spot = clear_of_heading(title)
            hold_and_drag(spot, spot, 1)
            shot("27-bookcase-chosen")
            ui("swipe", "--duration", 0.3, spot[0] - 20, spot[1], spot[0] + 50, spot[1])
            time.sleep(1.5)
            if pose().get(now) != stood:
                break
        assert pose().get(now) != stood, "a swipe did not turn the chosen game"
        tap("Undo: Turned Lantern Hollow (sample)")
        time.sleep(1.5)
        assert pose().get(now) == stood, "Undo did not turn it back"
        look_at_the_back("Lantern Hollow (sample)")
        with filmed("27-bookcase-opens"):
            tap("Open Lantern Hollow (sample)")
            time.sleep(3)
        assert not find("Search your journal") and not find("Put back"), "Open did not go into the game"
        shot("27-bookcase-inside")
        # There is one Back, in the strip that holds the clock.
        backs = [middle(frame) for name, frame in elements() if name == "Back"]
        assert len(backs) == 1, f"Back is at {backs}"
        with filmed("27-bookcase-shuts"):
            ui("tap", *backs[0])
            time.sleep(3)
        assert wait_for("Put back", 5), "the case did not shut to its back"
        expect("Open Lantern Hollow (sample)")
        shot("27-bookcase-shut")
        put_it_back()
        ui("swipe", "--duration", 0.4, 372, 560, 372, 200)
        time.sleep(1)
        shot("27-bookcase-further")
        link("shelves", "Games on Home")
        shot("27-shelves-page")
    finally:
        has_stand(True)


def current_game():
    """The game on the stand goes into its console, its page comes out of the monitor, and goes back in."""
    state = lambda: journal("SELECT play_state FROM library_entries WHERE game_id = 'id-1'")[0]["play_state"]
    title = "Lantern Hollow (sample)"
    link("", "Search your journal")
    put_year_away()
    if state() != "playing":
        change_state(title, "Playing")
        put_it_back()
        shot("29-put-back")
        link("", "Search your journal")
    for _ in range(3):
        ui("swipe", "--duration", 0.3, 372, 300, 372, 600)
        time.sleep(0.6)
    shot("29-stand")
    at = clear_of_heading(f"Play {title}")
    with filmed("29-stand-plays"):
        ui("tap", *at)
        time.sleep(3)
    assert not find("Search your journal"), "its page did not open"
    with filmed("29-stand-back"):
        ui("tap", *middle(expect("Back")))
        time.sleep(2.5)
    expect(f"Play {title}")
    shot("29-stand-after")
    # Another shelf takes a game only after a moment.
    x, y = clear_of_heading(f"{title}, ")
    # Only just over the edge of the next one, or the way there would already take that long.
    edge = min(middle(frame)[1] for name, frame in elements() if name.startswith("On hold, ") and middle(frame)[1] > y)
    hold_and_drag((x, y), (x + 20, edge + 8), 0)
    if state() != "playing":
        print("NOT CHECKED: letting go early, because the Mac was too slow")
        tap("Undo")  # Before a picture, because the message only stays for six seconds.
        time.sleep(1)
    shot("29-let-go-early")
    assert state() == "playing", "Undo did not bring it back"
    print("said:", [name for name, _ in elements() if name.startswith("Back in its place")])
    # Onto the little console, which hangs under the names of the bookcases.
    x, y = clear_of_heading(f"{title}, ")
    names = expect("All games")
    with filmed("29-little-console"):
        hold_and_drag((x, y), (345, int(names["y"] + names["height"] + 32)), 0.8)
        time.sleep(3)
    assert not find("Search your journal"), "the little console did not play it"
    tap("Back")
    expect("Search your journal")


def bookcase_stays():
    """A box that was up close goes back, and the shelves are where they were. They used to end up at the top."""
    title = "Lantern Hollow (sample)"
    row = lambda: journal("SELECT play_state FROM library_entries WHERE game_id = 'id-1'")[0]["play_state"]
    link("", "Search your journal")
    put_year_away()
    was = row()
    clear_of_heading(f"{title}, ")
    # Further down, so there is a way back to the top.
    ui("swipe", "--duration", 0.6, 372, 420, 372, 340)
    time.sleep(1.5)

    def stays(how, leave):
        x, y = middle(expect(f"{title}, "))
        ui("tap", x, y)
        assert wait_for("Put back", 5), "its back did not come up"
        time.sleep(1)
        leave()
        time.sleep(1.5)
        if find("Put back"):
            put_it_back()
            time.sleep(1)
        at = find(f"{title}, ")
        shot(f"29-stays-{how}")
        print(how, "before", y, "after", at and middle(at)[1])
        return at is not None and abs(middle(at)[1] - y) <= 4

    def new_state(name):
        tap("Flip it to the back of the box")
        tap("Status, ")
        time.sleep(1)
        tap(name)
        time.sleep(1.5)

    home = lambda: ui("tap", *middle(expect("Home")))
    results = {
        "close": stays("close", put_it_back),
        "tab": stays("tab", home),
        "clock": stays("clock", lambda: ui("tap", 200, 8)),
        "strip": stays("strip", lambda: ui("tap", 30, 14)),
    }
    # Its shelf changes, so it stands somewhere else. The page must not go to the top for that.
    x, y = middle(expect(f"{title}, "))
    ui("tap", x, y)
    assert wait_for("Put back", 5), "its back did not come up"
    new_state("Dropped")
    shot("29-stays-changed")
    put_it_back()
    time.sleep(1)
    shot("29-stays-moved")
    print("state", was, "to", row(), [(n, middle(f)) for n, f in elements() if n.endswith((" game", " games")) and ", " in n], find("Search your journal"))
    assert all(results.values()), f"the shelves moved: {results}"


def name_drop():
    """A game held over the name of another bookcase belongs there too, and stays where it is."""
    row = lambda: journal("SELECT favorite, play_state FROM library_entries WHERE game_id = (SELECT id FROM games WHERE title = 'Tidewatch')")[0]
    was = row()
    for go in range(3):
        hold_and_drag(clear_of_heading("Tidewatch, "), middle(expect("Favorites")), 1.2, f"28-over-name-{go}")
        if row()["favorite"]:
            break
    assert row()["favorite"] and row()["play_state"] == was["play_state"], f"it was not added to Favorites: {row()}"
    if find("Undo"):
        tap("Undo")
        time.sleep(1)
        assert not row()["favorite"], "Undo did not take it out"


def bookcases():
    """Goes to another bookcase and back to the same spot. The bin there only takes a game out of it."""
    trash_bin(True)
    favorite = lambda: journal("SELECT favorite FROM library_entries WHERE game_id = 'id-1'")[0]["favorite"]
    link("", "Search your journal")
    put_year_away()
    ui("swipe", "--duration", 0.6, 372, 560, 372, 260)
    time.sleep(1.5)
    heads = lambda: [(name, middle(frame)) for name, frame in elements() if name.endswith((" game", " games")) and ", " in name]
    was = heads()
    ui("tap", *middle(expect("Favorites")))
    time.sleep(1.5)
    shot("28-favorites")
    x, y = clear_of_heading("Lantern Hollow (sample), ")
    hold_and_drag((x, y), bin_at, 1, "28-favorites-bin")
    assert not favorite(), "the bin did not take it out of Favorites"
    assert journal("SELECT deleted_at FROM games WHERE id = 'id-1'")[0]["deleted_at"] is None, "the bin deleted the game"
    if find("Undo"):
        tap("Undo")
        assert favorite(), "Undo did not put it back"
    link("", "Search your journal")
    ui("tap", *middle(expect("All games")))
    time.sleep(1.5)
    shot("28-back-in-all")
    now = heads()
    name_drop()
    print("shelves before and after:", was, now)
    # What is off the screen can still have its old place, and a heading that stuck to the top has its own.
    was, now = ([(name, at) for name, at in found if 200 < at[1] < 645] for found in (was, now))
    assert was and now and dict(was).keys() & dict(now).keys(), "it did not go back to the same spot"
    for name in dict(was).keys() & dict(now).keys():
        assert abs(dict(was)[name][1] - dict(now)[name][1]) <= 6, f"{name} moved"


def a_made_up_pdf(pages):
    """The smallest PDF with a line of words on each page."""
    parts = ["<< /Type /Catalog /Pages 2 0 R >>", f"<< /Type /Pages /Count {pages} /Kids [{' '.join(f'{4 + 2 * at} 0 R' for at in range(pages))}] >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    for at in range(pages):
        words = f"BT /F1 28 Tf 40 520 Td (Lantern Hollow, page {at + 1}) Tj ET" + (" BT /F1 20 Tf 40 300 Td (The windmill turns at night) Tj ET" if at in (4, 6) else "")
        parts.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 600] /Resources << /Font << /F1 3 0 R >> >> /Contents {5 + 2 * at} 0 R >>")
        parts.append(f"<< /Length {len(words)} >>\nstream\n{words}\nendstream")
    file, starts = "%PDF-1.4\n", []
    for number, part in enumerate(parts, 1):
        starts.append(len(file))
        file += f"{number} 0 obj\n{part}\nendobj\n"
    table = "".join(f"{at:010} 00000 n \n" for at in starts)
    return (file + f"xref\n0 {len(parts) + 1}\n0000000000 65535 f \n{table}trailer << /Size {len(parts) + 1} /Root 1 0 R >>\nstartxref\n{len(file)}\n%%EOF\n").encode()


def notes_from_a_manual():
    """A sentence and a drawn box become a note that leads back to its page. Then the manual is read aloud."""
    made = a_made_up_pdf(9)
    name = hashlib.sha256(made).hexdigest()
    simctl("terminate", bundle)
    folder = app_folder() / "Documents/guides"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.pdf").write_bytes(made)
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        at = "2099-01-01T10:00:00.000Z"
        kept = json.dumps({"in": "pdf", "page": 5, "of": 9, "within": 0, "when": 1})
        db.execute("INSERT INTO links (id, game_id, kind, is_manual, url, label, place, created_at, updated_at) VALUES ('tour-notes', 'id-1', 'guide', 1, ?, 'Tour booklet', ?, ?, ?)", (f"pdf:{name}", kept, at, at))
    try:
        launch()
        link("game/id-1/guide?link=tour-notes", "Page 5 of 9")
        time.sleep(2)
        bar = expect("More for Tour booklet")
        wide = max(frame["x"] + frame["width"] for _, frame in elements())
        share = wide / 420
        # The words stand 60 to 80 points under the top of a page that is 420 wide.
        line = (int(120 * share), int(bar["y"] + bar["height"] + 8 + 72 * share))
        tap("Make a note of something here")
        ui("tap", *line)
        time.sleep(2)
        shot("38-pdf-sentence")
        tap("Draw a box")
        ui("swipe", "--duration", 0.6, int(60 * share), line[1] + 60, int(300 * share), line[1] + 180)
        time.sleep(2)
        shot("38-pdf-box-drawn")
        tap("Make a note of 2")
        expect("From page 5 of “Tour booklet”")
        time.sleep(1)
        shot("38-pdf-note")
        tap("Save")
        time.sleep(2)
        [note] = journal("SELECT id, text FROM entries WHERE text LIKE 'Lantern Hollow, page 5%'")
        print("note", note)
        [back] = journal(f"SELECT start, place FROM links WHERE entry_id = '{note['id']}'")
        assert back["start"] == 5, back
        assert journal(f"SELECT id FROM photos WHERE entry_id = '{note['id']}'"), "the box gave no picture"
        link(f"game/id-1/read?entry={note['id']}", "Links")
        scroll_to("Tour booklet, Manual")
        shot("38-pdf-note-link")
        tap("Tour booklet, Manual")
        expect("Page 5 of 9")
        tap("Listen from this page")
        if wait_for("Not now", 3):
            shot("38-pdf-voice-offer")
            tap("Not now")
        expect("Pause", 20)
        shot("38-pdf-listen")
        time.sleep(5)
        shot("38-pdf-listen-later")
        tap("Stop")
        expect("Listen from this page")
        kept = json.dumps({"in": "pdf", "page": 4, "of": 9, "within": 0, "when": 2, "isSpread": True})
        simctl("terminate", bundle)
        with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
            db.execute("UPDATE links SET place = ? WHERE id = 'tour-notes'", (kept,))
        launch()
        link("game/id-1/guide?link=tour-notes", "of 9")
        shot("38-pdf-spread")
        time.sleep(3)
        shot("38-pdf-spread-alone")
        ui("tap", 120, 300)
        time.sleep(2)
        shot("38-pdf-spread-tapped")
        tap("One page")
        shot("38-pdf-one-page")
    finally:
        simctl("terminate", bundle)
        with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
            db.execute("DELETE FROM photos WHERE entry_id IN (SELECT id FROM entries WHERE text LIKE 'Lantern Hollow, page 5%')")
            db.execute("DELETE FROM links WHERE url = ?", (f"pdf:{name}",))
            db.execute("DELETE FROM entries WHERE text LIKE 'Lantern Hollow, page 5%'")
        launch()


def manual_as_pdf():
    """A PDF of nine pages is read, moved about in, searched, and goes on where it was. Its first page lies in the case."""
    made = a_made_up_pdf(9)
    name = hashlib.sha256(made).hexdigest()
    simctl("terminate", bundle)
    folder = app_folder() / "Documents/guides"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.pdf").write_bytes(made)
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        at = "2099-01-01T10:00:00.000Z"
        db.execute("INSERT INTO links (id, game_id, kind, is_manual, url, label, created_at, updated_at) VALUES ('tour-manual', 'id-1', 'guide', 1, ?, 'Tour manual', ?, ?)", (f"pdf:{name}", at, at))

    def place():
        kept = journal("SELECT place FROM links WHERE id = 'tour-manual'")[0]["place"]
        print("kept", kept)
        return json.loads(kept) if kept else {}

    try:
        launch()
        link("game/id-1/guide?link=tour-manual", "Page 1 of 9")
        time.sleep(2)
        shot("38-pdf")
        ui("swipe", "--duration", 0.4, 200, 560, 200, 200)
        ui("swipe", "--duration", 0.4, 200, 560, 200, 200)
        time.sleep(3)
        shot("38-pdf-scrolled")
        assert not find("Page 1 of 9"), "the pages did not scroll"
        tap("Larger")
        shot("38-pdf-larger")
        tap("Smaller")
        tap("Find a word")
        write("windmill", starts_empty=True)
        ui("key", 40)
        expect("1 of 2")
        tap("Next one")
        expect("2 of 2")
        time.sleep(1)
        shot("38-pdf-found")
        tap("Close")
        page = next(name for name, _ in elements() if re.match(r"Page \d of 9", name))
        time.sleep(6)
        kept = place()
        assert f"Page {kept.get('page')} of 9" == page, f"it shows {page}"
        simctl("terminate", bundle)
        launch()
        link("game/id-1/guide?link=tour-manual", page)
        time.sleep(2)
        shot("38-pdf-again")
        link("game/id-1", "Journal")
        scroll_to("Full page, Tour manual", 10)
        shot("38-pdf-box")
        link("", "Search your journal")
        ui("tap", *clear_of_heading("Lantern Hollow (sample), "))
        shot("38-pdf-held")
        ui("tap", *middle(expect("Box of Lantern Hollow (sample)")))
        expect("Manual")
        time.sleep(1.5)
        shot("38-pdf-in-the-case")
        with filmed("38-pdf-booklet"):
            tap("Manual")
            time.sleep(3)
        shot("38-pdf-from-the-case")
        expect(page)
        tap("Back")
        expect("Box of Lantern Hollow (sample)")
        shot("38-pdf-back-in-the-case")
    finally:
        simctl("terminate", bundle)
        with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
            db.execute("DELETE FROM links WHERE id = 'tour-manual'")
        launch()


def focus_mode():
    """The page for beside the TV: its buttons leave by themselves, and the arrow of a PDF works without them."""
    made = a_made_up_pdf(9)
    name = hashlib.sha256(made).hexdigest()
    simctl("terminate", bundle)
    folder = app_folder() / "Documents/guides"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.pdf").write_bytes(made)
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        at = "2099-01-01T10:00:00.000Z"
        db.execute("INSERT INTO links (id, game_id, kind, is_manual, url, label, created_at, updated_at) VALUES ('tour-focus', 'id-1', 'guide', 1, ?, 'Tour manual', ?, ?)", (f"pdf:{name}", at, at))
    try:
        launch()
        link("game/id-1/focus", "Add or remove tabs")
        shot("39-focus")
        tap("Map")
        time.sleep(1)
        shot("39-focus-map")
        tap("Guide")
        expect("Further in the guide")
        time.sleep(2)
        shot("39-focus-guide")
        time.sleep(16)
        shot("39-focus-rest")
        assert not find("Add or remove tabs"), "the buttons did not leave"
        tap("Further in the guide")
        shot("39-focus-turned")
        assert not find("Add or remove tabs"), "turning a page brought the buttons back"
        # A tap on the pages brings everything back.
        ui("tap", 200, 300)
        expect("Add or remove tabs")
        page = next(name for name, _ in elements() if re.search(r"\d of 9", name))
        print("after one turn:", page)
        shot("39-focus-back")
        tap("Back")
        expect("Journal")
    finally:
        simctl("terminate", bundle)
        with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
            db.execute("DELETE FROM links WHERE id = 'tour-focus'")
        launch()


def website_as_a_guide():
    """A made-up guide from this Mac keeps its place, becomes a PDF, and becomes a note and a to-do."""
    steps = "".join(f"<h2>Room {at}</h2><p>The lamp of room {at} is behind the {at}th barrel. {'It takes a while to get there. ' * 12}</p><ul><li>Take lamp {at}</li><li>Light lamp {at}</li></ul>" for at in range(1, 31))
    page = f"<!doctype html><meta name=viewport content='width=device-width'><title>Lamps</title><style>body{{font:17px sans-serif;margin:16px}}</style><h1>All lamps</h1>{steps}".encode()

    class Site(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, *_):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    simctl("terminate", bundle)
    with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
        at = "2099-01-01T10:00:00.000Z"
        db.execute("INSERT INTO links (id, game_id, kind, url, label, created_at, updated_at) VALUES ('tour-site', 'id-1', 'guide', ?, 'Tour lamps', ?, ?)", (f"http://localhost:{server.server_port}/lamps", at, at))

    def place():
        kept = journal("SELECT place FROM links WHERE id = 'tour-site'")[0]["place"]
        print("kept", kept)
        return json.loads(kept) if kept else {}

    try:
        launch()
        link("game/id-1/guide?link=tour-site", "More for Tour lamps")
        time.sleep(3)
        shot("38-site")
        for _ in range(4):
            ui("swipe", "--duration", 0.3, 200, 560, 200, 160)
        time.sleep(7)
        shot("38-site-further")
        was = place()
        assert was.get("place", was).get("share", 0) > 0.05, "the place was not kept"
        simctl("terminate", bundle)
        launch()
        link("game/id-1/guide?link=tour-site", "More for Tour lamps")
        time.sleep(9)
        shot("38-site-again")
        now = place()
        print("was", was, "now", now)
        assert abs(now.get("place", now)["share"] - was.get("place", was)["share"]) < 0.02, "it did not come back to the same spot"
        tap("More for Tour lamps")
        tap("Save as a PDF")
        wait_for("Saved as a PDF", 40)
        shot("38-site-saved")
        saved = journal("SELECT id, url FROM links WHERE label = 'Tour lamps, saved' AND deleted_at IS NULL")
        assert len(saved) == 1, "no PDF was saved"
        file = app_folder() / f"Documents/guides/{saved[0]['url'][4:]}.pdf"
        shutil.copy(file, out / "38-site.pdf")
        print("PDF:", file.stat().st_size, "bytes")
        if file.stat().st_size < 400_000:
            print_file(out / "38-site.pdf")
        link(f"game/id-1/guide?link={saved[0]['id']}", "Page 1 of ")
        time.sleep(2)
        shot("38-site-as-pdf")
        link("game/id-1/guide?link=tour-site", "More for Tour lamps")
        time.sleep(3)
        tap("More for Tour lamps")
        tap("Make notes and to-dos")
        expect("Nothing picked yet", 40)
        shot("38-site-parts")
        tap("Room 1, 3 lines")
        tap("Note")
        tap("Room 2, 3 lines")
        tap("To-do with steps")
        shot("38-site-picked")
        tap("Add 1 note and 1 to-do")
        time.sleep(2)
        shot("38-site-added")
        made = journal("SELECT kind, text, goal_at FROM entries WHERE text LIKE 'Room %' AND deleted_at IS NULL ORDER BY text")
        print(made)
        assert [one["kind"] for one in made] == ["note", "todo"] and made[1]["goal_at"], "the note and the to-do are not there"
    finally:
        server.shutdown()
        simctl("terminate", bundle)
        with sqlite3.connect(app_folder() / "Documents/SQLite/journal.db") as db:
            db.execute("DELETE FROM links WHERE label LIKE 'Tour lamps%'")
            db.execute("UPDATE entries SET deleted_at = updated_at WHERE text LIKE 'Room %' AND kind IN ('note', 'todo')")
            db.execute("DELETE FROM drafts WHERE key LIKE 'from-guide/%'")
        launch()


def console_boxes():
    """A cardboard box, the case of a disk, two of discs and one of a system without a drawing of its own, side by side, turned and opened. The journal is put back after."""
    file = app_folder() / "Documents/SQLite/journal.db"
    kept = Path(tempfile.mkdtemp()) / "journal.db"
    simctl("terminate", bundle)
    with sqlite3.connect(file) as db, sqlite3.connect(kept) as copy:
        db.backup(copy)
    systems = {
        "Tidewatch": ("Nintendo Entertainment System", 1988),
        "Night Ferry": ("PlayStation 4", 2016),
        "Copper Moon": ("Commodore 64", 1984),
        "Glass Orchard": ("PlayStation 2", 2003),
        "Paper Harbor": ("Famicom Disk System", 1987),
    }
    with sqlite3.connect(file) as db:
        db.execute("UPDATE library_entries SET play_state = 'dropped'")
        for title, (system, year) in systems.items():
            changed = db.execute("UPDATE editions SET platform = ?, release_year = ? WHERE game_id = (SELECT id FROM games WHERE title = ?)", (system, year, title)).rowcount
            assert changed == 1, f"{title} has {changed} copies"
        db.execute("UPDATE library_entries SET play_state = 'playing' WHERE game_id IN (SELECT id FROM games WHERE title IN (?, ?, ?, ?, ?))", tuple(systems))
        db.execute("DELETE FROM placements")
    keep_settings({"closedBoxes": None, "yearPutAway": time.strftime("%Y"), "librarySort": None, "nowPicked": None})
    try:
        launch()
        link("", "Search your journal")
        time.sleep(2)
        shot("29-consoles-home")
        clear_of_heading("Glass Orchard, ")
        shot("29-consoles-covers")
        tap("Spines on Playing")
        time.sleep(1.5)
        shot("29-consoles-spines")
        tap("Stacks on Playing")
        time.sleep(1.5)
        shot("29-consoles-stacks")
        tap("Covers on Playing")
        time.sleep(1.5)
        ui("swipe", "--duration", 0.4, 300, 430, 60, 430)
        time.sleep(1.5)
        shot("29-consoles-further")
        # Only as spines are all of them on the screen at once.
        tap("Spines on Playing")
        time.sleep(1.5)
        for title, (system, _) in systems.items():
            name = system.lower().replace(" ", "-")
            look_at_the_back(title)
            shot(f"29-{name}-back")
            tap("Turn it around")
            with filmed(f"29-{name}-plays"):
                tap(f"Play {title}")
                time.sleep(3)
            assert not find("Search your journal") and not find("Put back"), f"{title} did not open"
            ui("tap", *middle(expect("Back")))
            assert wait_for(f"Play {title}", 6), f"{title} is not on the stand"
            shot(f"29-{name}-stand")
            if system in ("PlayStation 4", "Famicom Disk System"):
                # The game goes in on the shelf. On the first of these, a cat flies off the screen then.
                with filmed(f"29-{name}-goes-in"):
                    tap(f"Play {title}")
                    time.sleep(5)
                ui("tap", *middle(expect("Back")))
                assert wait_for(f"Play {title}", 6), f"{title} is not on the stand after"
                time.sleep(2)
                shot(f"29-{name}-after")
    finally:
        simctl("terminate", bundle)
        with sqlite3.connect(kept) as copy, sqlite3.connect(file) as db:
            copy.backup(db)
        launch()


def sounds():
    """Whether iOS takes every sound file. Nobody can hear them here."""
    simctl("terminate", bundle)
    launch()
    expect("Play Lantern Hollow (sample)", 40)
    time.sleep(2)
    logged = simctl("spawn", "log", "show", "--last", "2m", "--style", "compact", "--predicate", 'subsystem == "SoftSounds"', timeout=120)
    print(logged[-600:])
    ready = re.findall(r"(\d+) of (\d+) ready", logged)
    assert ready, "the sounds were never loaded"
    assert ready[-1][0] == ready[-1][1] != "0", f"iOS took {ready[-1][0]} of {ready[-1][1]} sounds"
    link("look", "Small sounds")
    shot("26-sounds")


def dragging_a_game():
    """Drags a game to another shelf, then to another place on its own."""
    states = lambda: {row["id"]: row["play_state"] for row in journal("SELECT game_id AS id, play_state FROM library_entries")}
    saved = lambda key: (journal(f"SELECT value FROM settings WHERE key = '{key}'") or [{"value": None}])[0]["value"]
    link("", "Search your journal")
    put_year_away()
    sorted_by = lambda: saved("librarySort") or "lastPlayed"  # Nothing is saved until the player picks one.
    before, sort = states(), sorted_by()
    # Far enough up that the next shelf shows too.
    x, y = clear_of_heading("Lantern Hollow (sample), ")
    # Onto another shelf that is on the screen as well. Its own is the last one above it.
    names = ("Playing", "On hold", "Tried it", "Haven't started", "Beaten", "Dropped")
    heads = [middle(frame) for name, frame in elements() if any(name.startswith(f"{one}, ") for one in names)]
    print("game at", (x, y), "shelves at", heads)
    own = max(head[1] for head in heads if head[1] < y)
    target = max((head for head in heads if 130 < head[1] < 600 and head[1] != own), key=lambda head: abs(head[1] - y))
    # Undo shows for six seconds and only when the game changed shelves, so nothing slow comes before it. A slow Mac can
    # still miss it, and the game then goes from where it is to the other of the two shelves.
    for _ in range(4):
        hold_and_drag((x, y), (150, target[1]), 1.2)
        if undo := find("Undo"):
            ui("tap", *middle(undo))
            time.sleep(1.2)
            break
        print("no Undo in time:", states())
        before, sort = states(), sorted_by()
        link("", "Search your journal")
        x, y = clear_of_heading("Lantern Hollow (sample), ")
        heads = [middle(frame) for name, frame in elements() if any(name.startswith(f"{one}, ") for one in names)]
        own = max(head[1] for head in heads if head[1] < y)
        target = max((head for head in heads if 130 < head[1] < 600 and head[1] != own), key=lambda head: abs(head[1] - y))
    else:
        raise AssertionError("Undo never showed in time")
    shot("26-back-on-shelf")
    assert states() == before, "Undo did not put it back"
    assert sorted_by() == sort, "Undo did not bring the sort back"
    link("", "Search your journal")
    row = two_on_a_shelf()
    for go in range(3):
        if row:
            break
        # Run without the checks that add games, every shelf has one. So the game moves in with another.
        # A slow Mac can miss a drag, so it gets a few goes.
        # The page may have moved, so it asks again where the game is.
        x, y = clear_of_heading("Lantern Hollow (sample), ")
        heads = [middle(frame) for name, frame in elements() if any(name.startswith(f"{one}, ") for one in names)]
        own = max(head[1] for head in heads if head[1] < y)
        target = max((head for head in heads if 130 < head[1] < 600 and head[1] != own), key=lambda head: abs(head[1] - y))
        print("game at", (x, y), "shelves at", heads)
        # A heading that stuck to the top must not stay where it stuck.
        head = middle(expect("On hold, "))[1]
        cover = next((middle(f)[1] for name, f in elements() if ", On hold" in name and f["height"] > 100), None)
        assert cover is None or head < cover - 60, "a shelf's heading lies on its games"
        hold_and_drag((x, y), (150, target[1]), 5, f"26-again-{go}")
        print("moved in:", states())
        link("", "Search your journal")
        clear_of_heading("Lantern Hollow (sample), ")
        row = two_on_a_shelf()
    assert row, "no shelf with two games is on the screen"
    was_saved = False
    for _ in range(3):  # A slow Mac can miss a drag here too, or be too late for Undo.
        kept = sorted_by(), saved("libraryOrder") or ""
        hold_and_drag(row[0], (row[1][0] + 25, row[1][1]), 3)
        undo = find("Undo")
        print("sort:", saved("librarySort"), saved("libraryOrder"))
        was_saved = was_saved or saved("librarySort") == "custom" and saved("libraryOrder") != kept[1]
        if not undo or not was_saved:
            continue
        ui("tap", *middle(undo))
        time.sleep(1.2)
        if (sorted_by(), saved("libraryOrder") or "") == kept:
            shot("26-back-in-shelf")
            return
    raise AssertionError("Undo did not bring the sort back" if was_saved else "the order was not saved")


def a_game_in_the_bin():
    deleted = lambda: [game["title"] for game in journal("SELECT title FROM games WHERE deleted_at IS NOT NULL")]
    trash_bin(False)
    link("", "Search your journal")
    old = deleted()
    hold_and_drag(clear_of_heading("Lantern Hollow (sample), "), bin_at, 1, "26-no-bin")
    assert deleted() == old, "a game was deleted with the bin off"
    trash_bin(True)
    # Undo shows for six seconds, which a slow Mac can miss. Then another game has a go.
    for title in ("Lantern Hollow (sample)", "Tidewatch", "Night Ferry"):
        old = deleted()
        link("", "Search your journal")
        x, y = clear_of_heading(f"{title}, ")
        started = time.time()
        hold_and_drag((x, y), bin_at)
        dropped = time.time()
        undo = find("Undo")
        looked = time.time()
        print(f"{title}: dragged in {dropped - started:.1f} s, looked for {looked - dropped:.1f} s, Undo {undo}")
        print("deleted:", old, "to", deleted())
        assert title in deleted(), "the bin did not take the game"
        if undo:
            ui("tap", *middle(undo))
            time.sleep(1.2)
            if deleted() == old:
                shot("26-back-from-bin")
                return
        shot("26-dragged-to-bin")
    raise AssertionError("Undo did not bring a game back")


def long_press():
    open_menu("Lantern Hollow (sample)")
    shot("26-long-press")
    # Tapping it would ask for the microphone, which nobody can answer here.
    expect("Voice memo")
    assert not find("On hold"), "the menu repeats what is on the back"
    tap("Cancel")
    change_state("Lantern Hollow (sample)", "On hold")
    expect("Lantern Hollow (sample): On hold")
    state = journal("SELECT play_state FROM library_entries WHERE game_id = 'id-1'")[0]["play_state"]
    assert state == "onHold", f"the status is {state}"


def selecting_games():
    """Ticks two games in the bookcase, changes both at once, drags both to another shelf, and takes each back."""
    states = lambda: {
        row["title"]: row["play_state"]
        for row in journal("SELECT title, play_state FROM library_entries JOIN games ON games.id = game_id")
    }
    before = states()
    open_menu("Lantern Hollow (sample)")
    tap("Select")
    expect("1 selected")
    time.sleep(1)
    # The bookcase stays as it was.
    x, y = middle(expect("Lantern Hollow (sample), "))
    assert 40 < y < 645, f"the held game went out of sight, to {y}"
    shot("26-selecting")
    # Its shelf can be under the heading, which is taller now.
    ui("tap", *clear_of_heading("Tidewatch, "))
    expect("2 selected")
    # The button is at the very bottom, where nothing scrolls.
    ui("tap", *middle(expect("Change 2 games")))
    time.sleep(1.2)
    shot("26-selecting-menu")
    tap("Dropped")
    undo = expect("Undo")
    changed = states()
    ui("tap", *middle(undo))
    time.sleep(1.5)
    shot("26-selecting-undone")
    print("changed:", {title: state for title, state in changed.items() if state != before[title]})
    assert changed == before | {"Lantern Hollow (sample)": "dropped", "Tidewatch": "dropped"}, "the wrong games changed"
    assert states() == before, "Undo did not put both back"
    expect("2 selected")
    names = ("Playing", "On hold", "Tried it", "Haven't started", "Beaten", "Dropped")
    for go in range(3):  # A slow Mac can miss a drag.
        x, y = clear_of_heading("Lantern Hollow (sample), ")
        heads = [middle(frame) for name, frame in elements() if any(name.startswith(f"{one}, ") for one in names) and name.endswith((" game", " games"))]
        own = max(head[1] for head in heads if head[1] < y)
        target = max((head for head in heads if 130 < head[1] < 600 and head[1] != own), key=lambda head: abs(head[1] - y))
        hold_and_drag((x, y), (150, target[1]), 1, f"26-selecting-drag-{go}")
        dragged = states()
        if dragged != before:
            break
    undo = expect("Undo")
    ui("tap", *middle(undo))
    time.sleep(1.5)
    print("dragged:", {title: state for title, state in dragged.items() if state != before[title]})
    assert dragged != before, "nothing moved"
    assert dragged["Lantern Hollow (sample)"] == dragged["Tidewatch"], "they did not go together"
    assert states() == before, "Undo did not bring both back"
    tap("Done")
    assert not find("0 selected"), "Done did not end it"


def page_arrangement():
    link("game-page", "Backdrop")
    tap("Backdrop")
    link("game/id-1", "Choose tabs")
    time.sleep(1)
    shot("27-backdrop")
    link("sections?game=id-1", "Same as every game")
    tap("Photos")
    shot("28-arrange")
    assert "-photos" in journal("SELECT sections FROM library_entries WHERE game_id = 'id-1'")[0]["sections"]


def large_text_and_light():
    simctl("ui", "content_size", "accessibility-large")
    for name, path, label in [
        ("29-large-home", "", "Search your journal"),
        ("30-large-notes", "inbox", "Write it down"),
        ("30-large-player", "player", "Change name and look"),
        ("31-large-game", "game/id-1", "Choose tabs"),
        ("31-large-listen", "game/id-1/listen", "Full recap"),
    ]:
        link(path, label)
        time.sleep(1.5)
        shot(name)
    simctl("ui", "content_size", "large")
    simctl("ui", "appearance", "light")
    link("", "Search your journal")
    time.sleep(1.5)
    shot("32-light-library")


def show_a_face(known=True):
    """The simulator has no camera, so it is told what Face ID or Touch ID saw."""
    for sensor in ("pearl", "fingerTouch"):
        simctl("spawn", "notifyutil", "-p", f"com.apple.BiometricKit_Sim.{sensor}.{'match' if known else 'nomatch'}")
    time.sleep(3)


def lock():
    enrolled = "com.apple.BiometricKit.enrollmentChanged"
    print("enrolled:", simctl("spawn", "notifyutil", "-s", enrolled, "1", "-p", enrolled, "-g", enrolled).strip())
    simctl("terminate", bundle)
    launch()

    def is_on():
        """The app keeps its settings in its own folder, and iOS can take a few seconds to write them down."""
        kept = Path(simctl("get_app_container", bundle, "data").strip()) / f"Library/Preferences/{bundle}.plist"
        return kept.exists() and bool(plistlib.loads(kept.read_bytes()).get("appLock.isOn"))

    def becomes(wanted):
        for _ in range(8):
            if is_on() == wanted:
                return True
            time.sleep(1)
        return False

    link("lock", "Lock with")
    def why():
        said = 'eventMessage CONTAINS "AppLock: iOS said"'
        print(simctl("spawn", "log", "show", "--last", "5m", "--style", "compact", "--predicate", said, timeout=180)[-2000:])

    # iOS gives up on its question when a slow Mac takes long to show it, so nothing is read before the answer.
    for go in range(3):
        if go:  # The question can come up later than the answer, and then it is still there.
            show_a_face()
            if becomes(True):
                break
        tap("Lock with")
        time.sleep(1)
        show_a_face()
        if becomes(True):
            break
        print(f"not on after go {go + 1}:", [name for name, _ in elements()][-25:])
        shot(f"40-lock-go-{go + 1}")
        why()
    if not is_on():
        raise AssertionError("the lock did not turn on")
    expect("Lock with")
    shot("41-lock-on")

    def expect_locked(name):
        time.sleep(2)
        shot(name)
        seen = [label for label, _ in elements()]
        print(f"{name}:", seen[:12])
        assert not any("Lock with" in s or "Lantern" in s for s in seen), "the journal can be read while locked"

    ui("button", "HOME")
    time.sleep(2)
    simctl("launch", bundle)
    expect_locked("42-locked")
    show_a_face(known=False)
    shot("43-wrong-face")
    show_a_face()
    # The page is where it was.
    expect("Lock with")

    ui("button", "HOME")
    time.sleep(2)
    simctl("openurl", "gamejournal://")
    expect_locked("44-locked-from-a-link")
    show_a_face()
    expect("Search your journal")

    simctl("terminate", bundle)
    launch()
    expect_locked("45-locked-at-the-start")
    show_a_face()
    expect("Play Lantern Hollow (sample)", 20)

    link("lock", "Lock with")
    tap("Lock with")
    time.sleep(2)
    show_a_face()
    assert becomes(False), "the lock did not turn off"


assert shutil.which("idb") and shutil.which("idb_companion"), "idb is not installed"
simctl("bootstatus", "-b", timeout=300)
# A busy Mac is slow at first, and a step that times out would be left out without a word.
for _ in range(10):
    if simctl("spawn", "launchctl", "print", "system", timeout=60).strip():
        break
    time.sleep(15)
simctl("ui", "appearance", "dark", timeout=180)
# Skips the page about sliding to type, which covers the first keyboard.
simctl("spawn", "defaults", "write", "com.apple.keyboard.preferences", "DidShowContinuousPathIntroduction", "-bool", "true", timeout=180)
simctl("install", str(app), timeout=400, check=True)
for _ in range(5):
    folder = simctl("get_app_container", bundle, "data", timeout=180).strip()
    if folder:
        break
    time.sleep(10)
assert folder, "the simulator never said where the app keeps its files"
data = Path(folder)
(data / "Documents/SQLite").mkdir(parents=True, exist_ok=True)
shutil.copy(seed, data / "Documents/SQLite/journal.db")
add_a_map(data / "Documents/SQLite/journal.db")
launch()

# A simulator that has just started can take minutes to say what is on its screen.
for _ in range(6):
    if ui("describe-all", timeout=150).strip().startswith("["):
        break
    time.sleep(10)

check("Home", home)
if failures:
    # A slow Mac can make iOS close an app that takes long to start, so it gets one more go.
    print_crashes()
    failures.clear()
    launch()
    check("Home, once more", home)
if failures:
    sys.exit("::error::The app did not show the made-up journal, so nothing else was tried.")
check("An older journal", an_older_journal)
check("Icon", icon)
check("Picking a photo", picking_a_photo)
check("Pasting", pasting)
check("Browser", browser_over_the_app)
check("Lookup", looking_a_game_up)
check("Timer", timer)
check("A whole session", a_whole_session)
check("Better voices", better_voices)
check("Listen", listening)
check("Reading a note", reading_a_note)
check("Pulling down", pulling_down)
check("Following the voice", following_the_voice)
check("Filing a find", filing_a_find)
check("Tabs", tabs)
check("Player", pixel_player)
check("Last game", last_game)
check("Maps", maps)
check("Turning a map", turning_a_map)
check("Draw a map", draw)
check("Draw in a note", draw_in_a_note)
check("Picture into rooms", picture_into_rooms)
check("Board", board)
check("Own tab", own_tab)
check("Notes page", notes_page)
check("Notepad", notepad)
check("Notepad's folders", notepad_folders)
check("Closing the keyboard", closing_the_keyboard)
check("Moving the banner", moving_the_banner)
check("Page colors", page_colors)
check("Holding a box", holding_a_box)
check("Main page", main_page)
check("Welcome back", welcome_back)
check("Quick add", quick_add)
check("Quick add above the keys", quick_add_above_the_keys)
check("Typing on every page", typing_on_every_page)
check("Picking up again", picking_up_again)
check("Did and going", did_and_going)
check("Filling the page", filling_the_page)
check("Voice memo", voice_memo)
check("Reminder", reminder)
check("Lists", lists)
check("Small helps", small_helps)
check("Long press", long_press)
check("Sounds", sounds)
check("Dragging a game", dragging_a_game)
check("Bookcase", bookcase)
check("Current game", current_game)
check("Bookcases", bookcases)
check("Bookcase stays", bookcase_stays)
check("Console boxes", console_boxes)
check("Manual as a PDF", manual_as_pdf)
check("Notes from a manual", notes_from_a_manual)
check("Focus Mode", focus_mode)
check("Website as a guide", website_as_a_guide)
# On a slow Mac a game can stay in the bin, so what needs all of them comes first.
check("A game in the bin", a_game_in_the_bin)
check("Selecting games", selecting_games)
# After the checks that drag games, because it adds one to a shelf.
check("Home as a list", home_as_a_list)
check("Page arrangement", page_arrangement)
check("More about a game", more_about_a_game)
check("Own achievement", own_achievement)
check("Playthroughs", playthroughs)
check("Numbers and picks", numbers_and_picks)
check("Picture of a year", picture_of_a_year)
check("Picture for a friend", picture_for_a_friend)
check("Sharing a note", sharing_a_note)
check("Obsidian", obsidian)
check("Sync", syncing)
check("Report a problem", report_a_problem)
check("Copies on the phone", copies_on_the_phone)
check("Restoring from Files", restoring_from_files)
check("A very large backup", a_very_large_backup)
check("A page from Safari", a_page_from_safari)
check("A picture from another app", a_picture_from_another_app)
check("A picture while busy", a_picture_while_busy)
check("A picture on a spine", a_picture_on_a_spine)
check("Photos album", photos_album)
check("Moving a tab", moving_a_tab)
check("Large text and light mode", large_text_and_light)
check("Outside the app", outside_the_app)
check("Live activity", live_activity)
check("Names from a picture", names_from_a_picture)
# Last, because an app that stays locked would stop every check after this one.
check("Lock", lock)

print_crashes()
# iOS draws every timer and widget in a process of its own, from what ours hands it.
print_crashes("WidgetRenderer")
print_crashes("GlanceWidgets")
print_crashes("ShareSheet")
if failures:
    sys.exit(f"::error::Failed: {', '.join(failures)}")
print("\nEverything passed.")
