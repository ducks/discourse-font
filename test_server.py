"""Exercise the executable font from two otherwise empty folders."""

import json
import shutil
import subprocess
import sys
import tempfile
import zipfile
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from fontTools.ttLib import TTFont


@contextmanager
def running(path):
    with subprocess.Popen(
        [sys.executable, path.name, "serve", "--port", "0"],
        cwd=path.parent,
        stdout=subprocess.PIPE,
        text=True,
    ) as process:
        try:
            line = process.stdout.readline()
            assert line.startswith("Forum Alphabet at "), line
            yield line.split()[-1].rstrip("/")
        finally:
            process.terminate()
            process.wait(timeout=5)


def read(url):
    with urlopen(url, timeout=10) as response:
        return json.load(response)


def post(url, data, expected=201, origin=None):
    req = Request(
        url + "/posts.json",
        data=json.dumps(data).encode(),
        headers={"Origin": origin or url, "Content-Type": "application/json"},
    )
    try:
        with urlopen(req, timeout=10) as response:
            assert response.status == expected
            return json.load(response)["topic_id"]
    except HTTPError as error:
        assert error.code == expected, error


def verify(font):
    with tempfile.TemporaryDirectory() as root:
        a = Path(root) / "original" / "Forum.ttf"
        b = Path(root) / "copy" / "Saved.ttf"
        a.parent.mkdir()
        b.parent.mkdir()
        shutil.copyfile(font, a)
        title = "A post inside a font"
        with running(a) as url:
            post(url, {}, 403, "https://example.org")
            post(url, {"board": "A", "title": "empty", "raw": " "}, 422)
            post(url, {"topic_id": 999999, "raw": "missing"}, 404)
            assert a.read_bytes() == font.read_bytes()
            topic = post(
                url, {"board": "F", "title": title, "raw": "This is the original."}
            )
            post(url, {"topic_id": topic, "raw": "A reply <inside> the file."})
            with urlopen(url + "/Forum.ttf", timeout=10) as response:
                b.write_bytes(response.read())
            assert a.read_bytes() == b.read_bytes()
        assert list(b.parent.iterdir()) == [b]
        with zipfile.ZipFile(b) as archive:
            assert archive.testzip() is None
            assert json.loads(archive.read("boards.json"))["F"][1][0][:3] == [
                title,
                "you",
                1,
            ]
        with TTFont(font) as before, TTFont(b) as after:
            assert (
                before["glyf"]["postF1"].components
                != after["glyf"]["postF1"].components
            )
        with running(b) as url:
            assert (
                read(url + "/latest.json")["topic_list"]["topics"][0]["title"] == title
            )
            posts = read(f"{url}/t/{topic}.json")["post_stream"]["posts"]
            assert posts[1]["cooked"] == "<p>A reply &lt;inside&gt; the file.</p>"
            post(url, {"topic_id": topic, "raw": "One more after restart."})
            assert len(read(f"{url}/t/{topic}.json")["post_stream"]["posts"]) == 3
            b.write_bytes(font.read_bytes())
            post(url, {"topic_id": topic, "raw": "Reject stale server."}, 500)
            assert b.read_bytes() == font.read_bytes()
            assert len(read(f"{url}/t/{topic}.json")["post_stream"]["posts"]) == 3
        print("Downloaded font survived restart and accepted another reply.")


if __name__ == "__main__":
    verify(Path(sys.argv[1] if len(sys.argv) > 1 else "Forum.ttf"))
