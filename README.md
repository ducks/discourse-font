# Forum Alphabet

[Try Forum Alphabet](https://ducks.github.io/discourse-font/) · [Download the font](https://ducks.github.io/discourse-font/Forum.ttf)

Inspired by [Shellvetica](https://eieio.games/shellvetica/). Each capital letter opens a different fictional forum.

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

To rebuild the sample from source, run `python3 forum.py`. The sample boards are fictional. DejaVu Sans outlines are used under the license included in the font name table and archive LICENSE.txt.
