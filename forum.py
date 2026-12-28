"""Run the local forum with serve or build a snapshot from public Discourse sites."""
import argparse
import html
import io
import json
import os
import string
import sys
import textwrap
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

LETTERS = string.ascii_uppercase
NAMES = "Astronomy Bread Cycling Databases Electronics Fonts Gardening Hardware Infrastructure Jazz Keyboards Linux Maps Networking Orchards Photography Quilting Radio Synths Trains Unix Vim Woodworking X11 Yarn Zines".split()
ITEMS = "telescope starter chain index sensor ligature planter fan server bass switch kernel compass router pear lens needle antenna oscillator sleeper shell macro chisel display spindle stapler".split()


def samples():
    boards = {}
    for key, name, item in zip(LETTERS, NAMES, ITEMS, strict=True):
        boards[key] = [name, [
            [f"Show us your {item} setup", "mira", 5, 8,
             f"I'm putting together a photo guide to {name.lower()}. What's the one detail of your {item} setup that everyone asks about?"],
            [f"First steps in {name.lower()}", "sam", 12, 4,
             f"Let's write a beginner's guide together. Which {item} mistakes could we help someone avoid on their first weekend?"],
            [f"{name} club / Saturday meetup", "jo", 3, 9,
             f"We booked the back room at the library for our {name.lower()} meetup. Bring a friend. Doors open at ten."],
        ]]
    return boards


def get(url):
    req = Request(url, headers={"Accept": "application/json", "User-Agent": "ForumFont/1"})
    with urlopen(req, timeout=15) as response:
        return json.load(response)


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def fetch(site):
    site = site.rstrip("/")
    url = urlsplit(site)
    if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise ValueError("Use a public http(s) site URL without credentials or query parameters")
    topics = get(site + "/latest.json")["topic_list"]["topics"]
    rows = []
    for topic in topics[:3]:
        post = get(f"{site}/t/{int(topic['id'])}.json")["post_stream"]["posts"][0]
        parser = PlainText()
        parser.feed(post["cooked"])
        rows.append([html.unescape(topic["title"]), post["username"], topic["posts_count"] - 1,
                     topic.get("like_count", 0), " ".join(parser.parts)])
    if not rows:
        raise ValueError("No public topics at " + site)
    return [url.netloc + url.path, rows]


def build(boards, out, database=None):
    if template:
        original = TTFont(io.BytesIO(template))
    else:
        folder = Path(os.environ["FORUM_FONTS"])
        fonts = [TTFont(folder / f"DejaVuSans{suffix}.ttf") for suffix in ("", "-Bold")]
        faces = [f.getGlyphSet() for f in fonts]
        maps = [f.getBestCmap() for f in fonts]
    glyphs, metrics, cmap, rules = {}, {}, {}, []
    alphabet = string.printable[:95] + "♥★•→"
    width = 9000

    def put(name, pen, advance):
        glyph = pen.glyph()
        glyphs[name] = glyph
        if glyph.isComposite():
            # All components use positive, axis-aligned scales. Reuse the
            # child bounds instead of flattening the entire screen per state.
            boxes = []
            for part in glyph.components:
                child, (sx, _, _, sy, x, y) = part.getComponentInfo()
                g = glyphs[child]
                if g.numberOfContours:
                    boxes.append((round(x + sx*g.xMin), round(y + sy*g.yMin),
                                  round(x + sx*g.xMax), round(y + sy*g.yMax)))
            glyph.xMin, glyph.yMin, glyph.xMax, glyph.yMax = (
                fn(values) for fn, values in zip((min, min, max, max), zip(*boxes))
            )
        else:
            glyph.recalcBounds(glyphs)
        metrics[name] = (advance, glyph.xMin)

    put(".notdef", TTGlyphPen(None), 0)
    for bold in (0, 1):
        for char in alphabet:
            name = f"u{ord(char)}_{bold}"
            if template:
                glyphs[name] = original["glyf"][name]
                metrics[name] = original["hmtx"][name]
            else:
                pen = TTGlyphPen(None)
                g = faces[bold][maps[bold][ord(char)]]
                g.draw(TransformPen(pen, (.125, 0, 0, .125, 0, 0)))
                put(name, pen, round(g.width / 8))
            if not bold:
                cmap[ord(char)] = name

    def label(s, x, y, size=216, bold=0, limit=8400):
        scale = size / 256
        clean = " ".join(s.split()).translate(str.maketrans("’‘“”–—", "''\"\"--"))
        for char in clean:
            if char not in alphabet:
                char = "?"
            n = f"u{ord(char)}_{bold}"
            if x + metrics[n][0] * scale > limit:
                break
            pen.addComponent(n, (scale, 0, 0, scale, round(x), y))
            x += metrics[n][0] * scale

    bar = TTGlyphPen(None)
    bar.moveTo((0, 0))
    for p in [(0, 14), (width-400, 14), (width-400, 0)]:
        bar.lineTo(p)
    bar.closePath()
    put("rule", bar, 0)

    def header(key, title, section):
        label(key, 200, 3710, 476, 1)
        label("/  " + title, 730, 3730, 330, 1, 6500)
        label(section, 7050, 3750, 192, 1, 8850)
        pen.addComponent("rule", (1, 0, 0, 1, 200, 3440))

    for key, (name, topics) in boards.items():
        home = "board" + key
        cmap[ord(key)] = home
        pen = TTGlyphPen(glyphs)
        header(key, name, "LATEST")
        label("TOPIC", 740, 3000, 165, 1)
        label("REPLIES", 7120, 3000, 165, 1)
        label("LIKES", 8190, 3000, 165, 1, 8900)
        for i, (title, author, replies, likes, body) in enumerate(topics, 1):
            y = 2460 - (i - 1) * 820
            label(str(i), 200, y, 300, 1)
            label(title, 740, y, 265, 1, 6960)
            label("@" + author, 740, y - 304, 194)
            label(str(replies), 7280, y, 230)
            label(str(likes), 8290, y, 230, limit=8950)
            pen.addComponent("rule", (1, 0, 0, .5, 200, y - 492))
        label("Type a topic number to open it", 200, -100, 204, 1)
        label("Backspace to go back", 6170, -100, 204, limit=8870)
        put(home, pen, width)
        for i, (title, author, replies, likes, body) in enumerate(topics, 1):
            base = f"post{key}{i}"
            rules.append(f"sub {home} u{48+i}_0 by {base}0;")
            pen = TTGlyphPen(glyphs)
            header(key, name, f"TOPIC 0{i}")
            label(title, 200, 2820, 338, 1, 8770)
            label("@" + author + f"   /   {replies} " + ("reply" if replies == 1 else "replies"), 200, 2390, 217)
            lines = textwrap.wrap(body, 58, max_lines=4, placeholder="...")
            for j, line in enumerate(lines):
                label(line, 200, 1840 - j * 335, 243, limit=8800)
            pen.addComponent("rule", (1, 0, 0, 1, 200, 540))
            put(base, pen, 0)
            for flags in range(4):
                state = base + str(flags)
                pen = TTGlyphPen(glyphs)
                pen.addComponent(base, (1, 0, 0, 1, 0, 0))
                label("[l] " + ("♥ Liked" if flags & 1 else "Like") + f"  {likes + (flags & 1)}", 200, 50, 232, 1)
                label("[b] " + ("★ Saved" if flags & 2 else "Bookmark"), 3180, 50, 232, 1)
                label("[r] Draft reply", 6440, 50, 232, 1, 8950)
                put(state, pen, width)
                for char, mask in [("l", 1), ("b", 2)]:
                    rules.append(f"sub {state} u{ord(char)}_0 by {base}{flags ^ mask};")
                rules.append(f"sub {state} u114_0 by {base}draft;")
            pen = TTGlyphPen(glyphs)
            pen.addComponent(base, (1, 0, 0, 1, 0, 0))
            label("Reply  →", 200, 0, 240, 1)
            put(base + "draft", pen, 1650)

    fb = FontBuilder(1000)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs, calcGlyphBounds=False)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=4200, descent=-420)
    fb.setupOS2(sTypoAscender=4200, sTypoDescender=-420, usWinAscent=4200, usWinDescent=420)
    names = (original if template else fonts[0])["name"]
    license = names.getDebugName(13)
    fb.setupNameTable(dict(familyName="Forum Alphabet", styleName="Regular",
                           fullName="Forum Alphabet Regular", psName="ForumAlphabet-Regular",
                           licenseDescription=license, copyright=names.getDebugName(0)))
    fb.setupPost()
    # The GSUB rules depend only on the number of topic slots per letter.
    if template and fb.font.getGlyphOrder() == original.getGlyphOrder():
        from fontTools.ttLib.tables.DefaultTable import DefaultTable
        fb.font["GSUB"] = DefaultTable("GSUB")
        fb.font["GSUB"].data = original.getTableData("GSUB")
    else:
        feature = "languagesystem DFLT dflt; languagesystem latn dflt; feature rlig {"
        feature += "".join("lookup step%d { %s } step%d;" % (i, " ".join(rules), i) for i in range(8))
        addOpenTypeFeaturesFromString(fb.font, feature + "} rlig;")
    fb.font["maxp"].recalc(fb.font)
    fb.font["hhea"].recalc(fb.font)
    fb.font.recalcBBoxes = False
    fb.save(out)
    with zipfile.ZipFile(out, "a", zipfile.ZIP_DEFLATED) as archive:
        for name, data in assets.items():
            archive.writestr(name, data)
        archive.writestr("boards.json", json.dumps(boards))
        archive.writestr("LICENSE.txt", license)
        if database is not None:
            archive.writestr("forum.sqlite3", database)


FILES = ["__main__.py", "server.py", "index.html", "caret.js", "live.js"]


def load_font(path):
    global template, assets
    template = path.read_bytes()
    with zipfile.ZipFile(io.BytesIO(template)) as archive:
        assets = {name: archive.read(name) for name in FILES}
        return json.loads(archive.read("boards.json")), archive.read("forum.sqlite3")


if __name__ == "__main__":
    from server import seed, serve

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sites", nargs="*", metavar="A=https://forum.example")
    parser.add_argument("-o", "--output", type=Path)
    parser.add_argument("--port", default=3000, type=int, help="Loopback port for serve")
    args = parser.parse_args()
    path = Path(sys.argv[0]).resolve()
    template = None
    if zipfile.is_zipfile(path):
        boards, database = load_font(path)
        if args.sites == ["serve"]:
            if args.output:
                parser.error("serve writes to the running font. Copy it first to make a separate forum.")
            serve(path, template, database, assets, build, args.port)
            sys.exit()
        if not args.output or args.output.resolve() == path:
            parser.error("Use -o New.ttf to build a separate snapshot, or serve to run the forum")
    else:
        boards = samples()
        assets = {name: path.with_name(name).read_bytes() for name in FILES[1:]}
        assets["__main__.py"] = path.read_bytes()
    for spec in args.sites:
        if "=" not in spec:
            parser.error("Use A=https://forum.example or run python3 Forum.ttf serve")
        letter, site = spec.split("=", 1)
        if letter not in LETTERS or len(letter) != 1:
            parser.error("Expected A through Z")
        boards[letter] = fetch(site)
    target = args.output or Path("Forum.ttf")
    if target.exists():
        parser.error(f"{target} already exists. Pick a new filename to protect stored posts.")
    build(boards, target, seed(boards))
