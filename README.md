# Forum Alphabet

[Try Forum Alphabet](https://ducks.github.io/discourse-font/) · [Download the font](https://ducks.github.io/discourse-font/Forum.ttf)

Inspired by [Shellvetica](https://eieio.games/shellvetica/). Each capital letter opens a different fictional forum.

## Run on GitHub Pages

[Run in browser](https://ducks.github.io/discourse-font/?run) starts your own copy. Select a board and press `n`. Type a title, press Enter, write your post, then press Enter to publish. Shift+Enter adds a line break and Escape cancels. Press `r` or click the reply box. Enter posts the reply, Shift+Enter adds a line break, and Escape returns focus to the topic. Reload to check it persisted, then click **Download forum**. The resulting TrueType font carries your SQLite database and can also run as a local server.

GitHub Pages serves static files. A worker loads Pyodide 0.29.3, fontTools and SQLite from jsDelivr and runs the Python code from the published font. It stores SQLite data in IndexedDB and recompiles the glyphs on your machine. Posts stay in this browser profile. Other visitors have separate copies. Private browsing or clearing site data can erase your copy, so download it before leaving. A stale tab must reload before it can overwrite another tab’s changes.

## Run a forum from a font

From this checkout on Linux or macOS, use a writable demo copy.

```sh
nix-shell --run 'make demo'
```

Open [the local forum](http://127.0.0.1:3799/). The server binds to loopback. It creates a local, single-user forum with a small subset of the Discourse JSON API.

1. Type `Fn` to start a topic on F. Publish a short post.
2. Type `rit travels` in the focused topic and press Enter. Check the discussion below the glyph.
3. Click **Download forum**. Stop the server with Ctrl+C.
4. Move just the downloaded file into an empty folder. From the same Nix shell, run `python3 Forum.ttf serve --port 3799` there. Open a fresh tab and type F1.

Every successful post replaces the running file with a newly compiled font containing the updated SQLite database. The three newest topics on each board get glyphs. The full local threads remain accessible through **All topics**. Imported and fictional reply counts may include replies that were never downloaded. Likes and bookmarks are temporary.

The server requires Python 3.11+ with SQLite serialization and fontTools. No separate asset directory or database is needed. The download contains executable code and **all** local posts. Only run trusted files and keep personal copies outside the public checkout. The demo reuses `local/Demo.ttf` on subsequent launches. Keep the tracked `Forum.ttf` for building and distributing clean samples.

## Offline reader

Open index.html in Chromium next to Forum.ttf. Click or type a capital letter to switch boards, then type a topic number. Each board keeps its own input while the page is open. The font renders the boards and handles commands. A small browser helper switches boards on uppercase input, highlights the active letter and positions the caret after the board glyph.

You can also select Forum Alphabet in a text editor with OpenType shaping. Use a large size with roughly five times normal line height. Type F for Fonts, F1 for a topic, F1lb to like and bookmark, or F1rhello to draft a reply. Backspace unwinds the commands. The text itself is the state. Eight command steps per board, then lowercase ASCII draft text. Uppercase letters start new boards.

## Refresh a board

The same file is a Python zip application with readable source in `__main__.py`. Only run copies you trust. Rendering the font does not execute Python. The build environment supplies Python, fontTools, DejaVu and HarfBuzz.

```sh
nix-shell
make test
python3 Forum.ttf M=https://meta.discourse.org -o Local.ttf
```

This reads up to three public topics from latest.json and their opening posts, then builds a new snapshot. Other letters keep their previous boards. Pass multiple letter assignments to combine sites. Open the result in a font viewer or change the demo font URL to Local.ttf. No login, background updates or writes. Likes, bookmarks and drafts are local simulations. Long posts are excerpted and characters outside the font repertoire appear as question marks.

To rebuild the clean sample from source, run `make -B` in the Nix shell. The sample boards are fictional. DejaVu Sans outlines are used under the license included in the font name table and archive LICENSE.txt.
