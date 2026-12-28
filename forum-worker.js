// Only load code from the shipped font. IndexedDB holds SQLite data alone.
const cdn = "https://cdn.jsdelivr.net/pyodide/v0.29.3/full/";
let py, storage, revision;

function openStorage() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("discourse-font-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("forum");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}

function database(bytes) {
  return new Promise((resolve, reject) => {
    const tx = storage.transaction("forum", bytes ? "readwrite" : "readonly");
    const store = tx.objectStore("forum");
    const req = store.get("current");
    let conflict = false;
    tx.onabort = () =>
      reject(
        conflict
          ? new Error("Another tab saved a post. Reload before writing.")
          : tx.error,
      );
    req.onsuccess = () => {
      if (!bytes) return;
      if (revision !== (req.result?.revision ?? 0)) {
        conflict = true;
        tx.abort();
        return;
      }
      store.put({ revision: revision + 1, bytes }, "current");
    };
    tx.oncomplete = () => {
      revision = (req.result?.revision ?? 0) + (bytes ? 1 : 0);
      resolve(req.result?.bytes);
    };
  });
}

async function start() {
  storage = await openStorage();
  const saved = await database();
  const response = await fetch("Forum.ttf?v=server1");
  if (!response.ok) throw new Error("Could not load the sample font.");
  const font = new Uint8Array(await response.arrayBuffer());
  importScripts(cdn + "pyodide.js");
  py = await loadPyodide({ indexURL: cdn });
  await py.loadPackage(["sqlite3", "fonttools"]);
  py.FS.writeFile("Forum.ttf", font);
  if (saved) py.FS.writeFile("saved.sqlite3", saved);
  py.runPython(`
import importlib, json, sqlite3, zipfile
from pathlib import Path

with zipfile.ZipFile("Forum.ttf") as package:
    Path("compiler.py").write_bytes(package.read("__main__.py"))
    Path("server.py").write_bytes(package.read("server.py"))

importlib.invalidate_caches()
import compiler, server
_, initial = compiler.load_font(Path("Forum.ttf"))
saved = Path("saved.sqlite3")
db = sqlite3.connect(":memory:")
db.deserialize(saved.read_bytes() if saved.exists() else initial)

def compile_forum():
    data, font = server.render(db, compiler.build)
    Path("next.sqlite3").write_bytes(data)
    Path("next.ttf").write_bytes(font)
`);
  if (!saved) return font;
  py.runPython("compile_forum()");
  return py.FS.readFile("next.ttf");
}

async function request(path, post) {
  if (path === "start") return { font: await start() };
  if (!post) {
    py.globals.set("route", path);
    return JSON.parse(py.runPython("json.dumps(server.read(db, route))"));
  }
  py.globals.set("payload", JSON.stringify(post));
  py.runPython("previous = db.serialize()");
  try {
    const topic_id = py.runPython(
      "topic = server.publish(db, json.loads(payload))\ncompile_forum()\ntopic",
    );
    const font = py.FS.readFile("next.ttf");
    await database(py.FS.readFile("next.sqlite3"));
    return { topic_id, font };
  } catch (error) {
    py.runPython("db.deserialize(previous)");
    throw error;
  }
}

// Serialize requests so no reader sees a change before IndexedDB commits it.
let pending = Promise.resolve();
onmessage = ({ data: { id, path, post } }) => {
  pending = pending.then(async () => {
    try {
      const result = await request(path, post);
      postMessage({ id, result }, result.font ? [result.font.buffer] : []);
    } catch (error) {
      console.error(error);
      postMessage({ id, error: error.message });
    }
  });
};
