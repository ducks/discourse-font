export async function mount(request) {
  const panel = document.createElement("article");
  document.querySelector("main > p").replaceWith(panel);
  const download = document.querySelector("footer a[download]");
  download.textContent = "Download forum ↓";
  download.title = "Includes the server and all local posts";
  document.querySelector("header small").replaceWith(download);
  document.querySelector("footer span").textContent =
    "This download includes all local posts";

  panel.innerHTML = `
    <style>
      article {margin:24px 0}
      article summary {cursor:pointer;font-weight:bold}
      article button {background:#162c24;color:#fff;border:0;padding:12px 20px;font:bold 15px system-ui;cursor:pointer}
      article button:disabled {opacity:.45}
      article textarea {display:block;width:100%;padding:12px;background:#fffcf4;font:inherit;margin:10px 0;border:1px solid}
      article li {white-space:pre-wrap;overflow-wrap:anywhere;padding:12px 0;border-top:1px solid #bcbcb0}
      article ol {padding:0;list-style:none}
      article details {margin:18px 0}
      article output {display:block;color:#a23916;font-weight:bold}
    </style>
    <p>Type a capital letter and a topic number to read. Type <b>r</b> and a lowercase reply, then press <b>Enter</b> to save it in this file. Likes and bookmarks are temporary.</p>
    <output role="status"></output>
    <details>
      <summary>New topic</summary>
      <form id="new-topic">
        <textarea name="title" rows="1" placeholder="Title" aria-label="Title" required maxlength="120"></textarea>
        <textarea name="raw" rows="3" placeholder="Opening post" aria-label="Opening post" required maxlength="2000"></textarea>
        <button>Publish topic</button>
      </form>
    </details>
    <div hidden>
      <h2></h2>
      <ol></ol>
      <form id="reply">
        <textarea name="raw" rows="2" placeholder="Write a reply" aria-label="Reply" required maxlength="2000"></textarea>
        <button>Post reply</button>
      </form>
    </div>
    <details><summary>All topics</summary><ol></ol></details>
  `;
  const status = panel.querySelector("output");
  const thread = panel.querySelector("div");
  const section = document.querySelector("section");
  const active = () =>
    section.querySelector(":target") || section.querySelector("[autofocus]");
  let topics = [];
  let current;
  let saving = false;

  async function read(path) {
    if (request) return request(path);
    const response = await fetch(path);
    if (!response.ok) throw new Error("The local forum could not be loaded.");
    return response.json();
  }

  async function show(topic) {
    if (current === topic) return;
    current = topic;
    thread.hidden = true;
    if (!topic) return;
    try {
      const data = await read("/t/" + topic.id + ".json");
      if (current !== topic) return;
      thread.querySelector("h2").textContent = data.title;
      thread.querySelector("ol").replaceChildren(
        ...data.post_stream.posts.map((post) => {
          const item = document.createElement("li");
          const author = document.createElement("strong");
          author.textContent = "@" + post.username;
          item.append(author, "\n" + post.raw);
          return item;
        }),
      );
      thread.querySelector("form").reset();
      thread.hidden = false;
    } catch (error) {
      status.textContent = error.message;
    }
  }

  function sync() {
    const input = active();
    const rows = topics.filter((t) => t.board === input.id);
    panel.querySelector("summary").textContent = "New topic on " + input.id;
    const list = panel.lastElementChild;
    list.querySelector("summary").textContent =
      "All topics on " + input.id + " (" + rows.length + ")";
    list.querySelector("ol").replaceChildren(
      ...rows.map((topic) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.textContent = topic.title;
        button.onclick = () => {
          const slot = rows.indexOf(topic) + 1;
          input.value = input.id + (slot <= 3 ? slot : "");
          list.open = false;
          show(topic);
        };
        item.append(button);
        return item;
      }),
    );
    return show(rows[Number(input.value[1]) - 1]);
  }

  async function publish(data) {
    if (saving) return;
    saving = true;
    status.textContent = "Saving and rebuilding the font…";
    panel.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      if (request) {
        const { topic_id } = await request("/posts.json", data);
        panel.querySelector("#new-topic").reset();
        panel.querySelector("details").open = false;
        await refresh(topic_id);
        return;
      }
      const response = await fetch("/posts.json", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok)
        throw new Error("Could not save. Check the post and the server log.");
      const { topic_id } = await response.json();
      sessionStorage.setItem("openTopic", String(topic_id));
      location.reload();
    } catch (error) {
      status.textContent = error.message.startsWith("Another tab")
        ? error.message
        : "Save failed. Check your text and browser storage.";
    } finally {
      saving = false;
      panel.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  }

  panel.querySelector("#new-topic").onsubmit = (event) => {
    event.preventDefault();
    publish({
      board: active().id,
      ...Object.fromEntries(new FormData(event.target)),
    });
  };
  panel.querySelector("#reply").onsubmit = (event) => {
    event.preventDefault();
    if (current)
      publish({ topic_id: current.id, raw: event.target.elements.raw.value });
  };
  section.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || !current) return;
    const draft = event.target.value.match(/^[A-Z][123][lb]*r(.+)$/);
    if (draft) publish({ topic_id: current.id, raw: draft[1] });
  });
  section.addEventListener("input", sync);
  window.addEventListener("hashchange", sync);
  async function refresh(openTopic) {
    topics = (await read("/latest.json")).topic_list.topics;
    const topic = topics.find((t) => t.id === openTopic);

    if (topic) {
      location.hash = topic.board;
      const slot =
        topics.filter((t) => t.board === topic.board).indexOf(topic) + 1;
      active().value = topic.board + (slot <= 3 ? slot : "");
      status.textContent = "Saved in the font.";
      active().focus({ preventScroll: true });
    }
    await sync();
    if (topic && current !== topic) await show(topic);
    window.scrollTo(0, 0);
  }
  try {
    const openTopic = request
      ? null
      : Number(sessionStorage.getItem("openTopic"));
    if (!request) sessionStorage.removeItem("openTopic");
    await refresh(openTopic);
  } catch (error) {
    status.textContent = error.message;
  }
}

if (document.querySelector('script[src="live.js"]')) mount();
