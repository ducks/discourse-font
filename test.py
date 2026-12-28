import json
import string
import subprocess
import zipfile
from pathlib import Path

font = Path("Forum.ttf")
with zipfile.ZipFile(font) as z:
    assert z.testzip() is None
    boards = json.loads(z.read("boards.json"))
    assert set(boards) == set(string.ascii_uppercase)

def shape(keys):
    return subprocess.check_output(["hb-shape", str(font), keys, "--no-positions", "--no-clusters"], text=True).strip()

for key, (_, topics) in boards.items():
    assert shape(key) == f"[board{key}]"
    for i in range(1, len(topics) + 1):
        for cmd, state in [("", 0), ("l", 1), ("b", 2), ("lb", 3), ("bllb", 0)]:
            assert shape(f"{key}{i}{cmd}") == f"[post{key}{i}{state}]"
        assert shape(f"{key}{i}lbrhi") == f"[post{key}{i}draft|u104_0|u105_0]"
print("All 26 boards passed")
