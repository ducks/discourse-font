"""Local single-user forum. Each successful write publishes a new font."""

import html
import io
import json
import os
import re
import sqlite3
import tempfile
from urllib.parse import urlsplit


def seed(boards):
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE boards (letter TEXT PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE topics (id INTEGER PRIMARY KEY, letter TEXT, title TEXT,
            author TEXT, body TEXT, replies INTEGER, likes INTEGER);
        CREATE TABLE replies (id INTEGER PRIMARY KEY, topic INTEGER, body TEXT);
    """)
    for key, (name, topics) in boards.items():
        db.execute("INSERT INTO boards VALUES (?, ?)", (key, name))
        for title, author, replies, likes, body in reversed(topics):
            db.execute(
                "INSERT INTO topics VALUES (NULL, ?, ?, ?, ?, ?, ?)",
                (key, title, author, body, replies, likes),
            )
    db.commit()
    data = db.serialize()
    db.close()
    return data


def snapshot(db):
    return {
        key: [
            name,
            db.execute(
                "SELECT title, author, replies, likes, body FROM topics WHERE letter=? ORDER BY id DESC LIMIT 3",
                (key,),
            ).fetchall(),
        ]
        for key, name in db.execute("SELECT letter, name FROM boards ORDER BY letter")
    }


def read(db, route):
    if route == "/latest.json":
        rows = db.execute(
            "SELECT id, letter, title, replies, likes FROM topics ORDER BY id DESC"
        )
        return {
            "topic_list": {
                "topics": [
                    dict(
                        id=i,
                        board=k,
                        title=t,
                        posts_count=r + 1,
                        like_count=l,
                    )
                    for i, k, t, r, l in rows
                ]
            }
        }
    match = re.fullmatch(r"/t/(\d{1,12})\.json", route)
    if match:
        topic = int(match[1])
        row = db.execute(
            "SELECT title, author, body FROM topics WHERE id=?", (topic,)
        ).fetchone()
        if row:
            posts = [
                (row[1], row[2]),
                *db.execute(
                    "SELECT 'you', body FROM replies WHERE topic=? ORDER BY id",
                    (topic,),
                ),
            ]
            return {
                "id": topic,
                "title": row[0],
                "post_stream": {
                    "posts": [
                        dict(
                            username=u,
                            raw=b,
                            cooked="<p>" + html.escape(b) + "</p>",
                        )
                        for u, b in posts
                    ]
                },
            }


def publish(db, data):
    if not isinstance(data, dict):
        raise ValueError("Invalid request")
    raw, title = data.get("raw"), data.get("title")
    topic, key = data.get("topic_id"), data.get("board")
    if not isinstance(raw, str) or not 1 <= len(raw.strip()) <= 2000:
        raise ValueError("Invalid topic or post")
    if topic is None:
        if (
            not isinstance(key, str)
            or not re.fullmatch("[A-Z]", key)
            or not isinstance(title, str)
            or not 1 <= len(title.strip()) <= 120
        ):
            raise ValueError("Invalid topic or post")
    elif type(topic) is not int or not 0 < topic < 10**12:
        raise ValueError("Invalid topic or post")
    with db:
        if topic is None:
            topic = db.execute(
                "INSERT INTO topics VALUES(NULL, ?, ?, 'you', ?, 0, 0)",
                (key, title.strip(), raw.strip()),
            ).lastrowid
        else:
            if not db.execute(
                "UPDATE topics SET replies=replies+1 WHERE id=?", (topic,)
            ).rowcount:
                raise LookupError("Topic not found")
            db.execute(
                "INSERT INTO replies VALUES(NULL, ?, ?)",
                (topic, raw.strip()),
            )
    return topic


def render(db, build):
    # SQLite serializes the previous image until the transaction commits.
    committed = db.serialize()
    buf = io.BytesIO()
    build(snapshot(db), buf, committed)
    return committed, buf.getvalue()


def save(path, previous, data):
    import fcntl

    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(data)
            tmp.flush()
            os.fsync(tmp.fileno())
            with path.open("rb") as current:
                fcntl.flock(current, fcntl.LOCK_EX)
                if (
                    not os.path.samestat(os.fstat(current.fileno()), path.stat())
                    or current.read() != previous
                ):
                    raise RuntimeError(
                        "Font changed on disk. Restart with the latest copy."
                    )
                os.replace(tmp.name, path)
        finally:
            if os.path.exists(tmp.name):
                os.unlink(tmp.name)


def serve(path, font, database, assets, build, port):
    from http.server import BaseHTTPRequestHandler, HTTPServer

    db = sqlite3.connect(":memory:")
    db.deserialize(database)
    page = assets["index.html"].replace(
        b'<script type="module" src="pages.js?v=topic"></script>',
        b'<script type="module" src="live.js"></script>',
    )

    class Handler(BaseHTTPRequestHandler):
        timeout = 4

        def send(self, body, mime="application/json", status=200):
            if not isinstance(body, bytes):
                body = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
            )
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            route = urlsplit(self.path).path
            if route == "/":
                return self.send(page, "text/html; charset=utf-8")
            if route in ("/caret.js", "/live.js"):
                return self.send(assets[route[1:]], "text/javascript")
            if route == "/Forum.ttf":
                return self.send(font, "font/ttf")
            result = read(db, route)
            if result is not None:
                return self.send(result)
            self.send_error(404)

        def do_POST(self):
            nonlocal font, database
            host = f"127.0.0.1:{self.server.server_port}"
            if (
                self.headers.get("Host") != host
                or self.headers.get("Origin") != "http://" + host
            ):
                return self.send_error(403)
            if self.path != "/posts.json":
                return self.send_error(404)
            size = self.headers.get("Content-Length", "")
            if (
                not re.fullmatch("[0-9]{1,5}", size)
                or int(size) > 16000
                or self.headers.get_content_type() != "application/json"
            ):
                return self.send_error(400)
            try:
                data = json.loads(self.rfile.read(int(size)))
            except (ValueError, RecursionError):
                return self.send_error(400)
            try:
                topic = publish(db, data)
            except ValueError:
                return self.send_error(422)
            except LookupError:
                return self.send_error(404)
            try:
                committed, updated = render(db, build)
                save(path, font, updated)
                font, database = updated, committed
            except Exception as error:
                db.deserialize(database)
                self.log_error("Failed to save font: %s", error)
                return self.send(
                    {"error": "Could not save the font. Check the server log."},
                    status=500,
                )
            self.send({"topic_id": topic}, status=201)

    with HTTPServer(("127.0.0.1", port), Handler) as server:
        print(f"Forum Alphabet at http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            db.close()
