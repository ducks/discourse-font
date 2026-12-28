const mode = document.querySelector("#mode");
const switcher = document.createElement("a");
window.addEventListener("hashchange", () => {
  switcher.hash = location.hash;
});

function link(label, search, text) {
  switcher.href = search + location.hash;
  switcher.textContent = label;
  mode.replaceChildren(switcher, text);
}

async function run() {
  link("Back to reader", "./", "Starting Python and SQLite in this browser…");
  const worker = new Worker("forum-worker.js");
  const pending = new Map();
  let next = 0;
  let face, url;
  worker.onmessage = ({ data: { id, result, error } }) => {
    const job = pending.get(id);
    pending.delete(id);
    if (error) job.reject(new Error(error));
    else job.resolve(result);
  };
  worker.onerror = () => {
    for (const job of pending.values())
      job.reject(new Error("Browser worker failed."));
    pending.clear();
  };
  async function request(path, post) {
    const result = await new Promise((resolve, reject) => {
      const id = ++next;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, path, post });
    });
    if (result.font) {
      const replacement = await new FontFace("SavedForum", result.font).load();
      if (face) document.fonts.delete(face);
      face = replacement;
      document.fonts.add(face);
      document
        .querySelectorAll("section input")
        .forEach((input) => (input.style.fontFamily = "SavedForum"));
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([result.font], { type: "font/ttf" }));
      const download = document.querySelector("a[download]");
      download.href = url;
      download.download = "Forum.ttf";
    }
    return result;
  }
  await request("start");
  const { mount } = await import("./live.js");
  link(
    "Back to reader",
    "./",
    "Posts stay in this browser. Download the font to keep a copy.",
  );
  await mount(request);
  const create = document.createElement("button");
  create.textContent = "New topic";
  create.onclick = () => {
    const form = document.querySelector("#new-topic");
    form.closest("details").open = true;
    form.elements.title.focus();
    form.scrollIntoView({ block: "center" });
  };
  mode.prepend(create);
}

if (location.search === "?run") {
  run().catch((error) => {
    console.error(error);
    link(
      "Back to reader",
      "./",
      "Could not start. Check browser storage and access to jsDelivr, then reload.",
    );
  });
} else {
  link(
    "Run in browser",
    "?run",
    "Create topics and replies in your own copy of the font.",
  );
}
