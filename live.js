export async function mount(request) {
  const panel = document.createElement("article");
  const section = document.querySelector("section");
  section.append(panel);
  document.querySelector("main > p").innerHTML =
    "Press <b>n</b> to start a topic, or type a topic number to read. Press <b>r</b> to focus the reply box and <b>Enter</b> to post it. Likes and bookmarks are temporary.";
  const download = document.querySelector("footer a[download]");
  download.textContent = "Download forum ↓";
  download.title = "Includes the server and all local posts";
  document.querySelector("header small").replaceWith(download);
  document.querySelector("footer span").textContent =
    "This download includes all local posts";

  panel.innerHTML = `
    <style>
      article {padding:0 2%}
      section:has(#new-topic:not([hidden])) > input {display:none}
      section:has(#new-topic:not([hidden])) article > :is(div,details) {display:none}
      #new-topic {padding:1em 0}
      #new-topic textarea {border:0;border-bottom:1px solid #bcbcb0;padding:12px 0;resize:vertical}
      #new-topic [name=title] {resize:none;font-size:clamp(20px,3vw,32px);font-weight:bold}
      #new-topic button[type=button] {background:transparent;color:inherit}
      article summary {font-size:14px}
      article summary {cursor:pointer;font-weight:bold}
      article button {background:#162c24;color:#fff;border:0;padding:12px 20px;font:bold 15px system-ui;cursor:pointer}
      article button:disabled {opacity:.45}
      article textarea {color:inherit;display:block;width:100%;padding:12px;background:#fffcf4;font:inherit;margin:10px 0;border:1px solid}
      article li {white-space:pre-wrap;overflow-wrap:anywhere;padding:12px 0;border-top:1px solid #bcbcb0}
      article ol {padding:0;list-style:none}
      article details {margin:18px 0}
      article output {display:block;color:#a23916;font-weight:bold}
    </style>
    <output role="status"></output>
    <form id="new-topic" hidden>
      <strong></strong>
      <textarea name="title" rows="1" placeholder="Topic title" aria-label="Title" required maxlength="120"></textarea>
      <textarea name="raw" rows="5" placeholder="Write your opening post" aria-label="Opening post" required maxlength="2000"></textarea>
      <p>Enter to continue or publish · Shift+Enter for a new line · Esc to cancel</p>
      <button>Publish topic</button>
      <button type="button">Cancel</button>
    </form>
    <div hidden>
      <details>
        <summary>Full opening post</summary>
        <h2></h2>
        <p style="white-space:pre-wrap;overflow-wrap:anywhere"></p>
      </details>
      <ol></ol>
      <form id="reply">
        <textarea name="raw" rows="2" placeholder="Write a reply" aria-label="Reply" required maxlength="2000"></textarea>
        <button>Post reply</button> <small>Enter to post · Shift+Enter for a new line</small>
      </form>
    </div>
    <details><summary>All topics</summary><ol></ol></details>
  `;
  const status = panel.querySelector("output");
  const thread = panel.querySelector("div");
  const composer = panel.querySelector("#new-topic");
  const reply = panel.querySelector("#reply");
  const replyText = reply.elements.raw;
  const create = document.createElement("button");
  create.textContent = "New topic [n]";
  create.setAttribute("aria-keyshortcuts", "n");
  document.querySelector("#mode").prepend(create);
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
    thread.hidden = !topic;
    if (!topic) return;
    // A fast 1r can focus the editor before the posts arrive.
    reply.reset();
    thread.querySelector("ol").replaceChildren();
    thread.querySelector("details").hidden = true;
    try {
      const data = await read("/t/" + topic.id + ".json");
      if (current !== topic) return;
      thread.querySelector("h2").textContent = data.title;
      const [opening, ...replies] = data.post_stream.posts;
      thread.querySelector("details").open = !active().value[1];
      thread.querySelector("p").textContent =
        "@" + opening.username + "\n" + opening.raw;
      thread.querySelector("ol").replaceChildren(
        ...replies.map((post) => {
          const item = document.createElement("li");
          const author = document.createElement("strong");
          author.textContent = "@" + post.username;
          item.append(author, "\n" + post.raw);
          return item;
        }),
      );
      thread.querySelector("details").hidden = false;
    } catch (error) {
      status.textContent = error.message;
    }
  }

  function sync() {
    const input = active();
    const rows = topics.filter((t) => t.board === input.id);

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
    replyText.readOnly = true;
    status.textContent = "Saving and rebuilding the font…";
    panel.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      if (request) {
        const { topic_id } = await request("/posts.json", data);
        if (data.board) closeComposer();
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
      replyText.readOnly = false;
      panel.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  }

  const drafts = new Map();
  function openComposer() {
    if (saving || !composer.hidden) return;
    status.textContent = "";
    const key = active().id;
    composer.dataset.board = key;
    composer.querySelector("strong").textContent = "New topic on " + key;
    const draft = drafts.get(key);
    composer.elements.title.value = draft?.title ?? "";
    composer.elements.raw.value = draft?.raw ?? "";
    composer.hidden = false;
    composer.elements.title.focus();
  }

  function closeComposer(keepDraft = false) {
    const key = composer.dataset.board;
    if (keepDraft) drafts.set(key, Object.fromEntries(new FormData(composer)));
    else drafts.delete(key);
    composer.reset();
    composer.hidden = true;
    status.textContent = "";
    active().focus({ preventScroll: true });
  }

  create.onclick = openComposer;
  composer.querySelector("button[type=button]").onclick = () => closeComposer();
  composer.onkeydown = (event) => {
    if (event.isComposing || saving) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeComposer();
    } else if (event.key === "Enter" && event.target.matches("textarea")) {
      if (event.shiftKey && event.target === composer.elements.raw) return;
      event.preventDefault();
      if (event.target === composer.elements.title) {
        if (event.target.value.trim()) composer.elements.raw.focus();
      } else {
        composer.requestSubmit();
      }
    }
  };
  composer.onsubmit = (event) => {
    event.preventDefault();
    if (
      !composer.elements.title.value.trim() ||
      !composer.elements.raw.value.trim()
    ) {
      status.textContent = "Enter a title and an opening post.";
      return;
    }
    publish({
      board: composer.dataset.board,
      ...Object.fromEntries(new FormData(event.target)),
    });
  };
  replyText.onkeydown = (event) => {
    if (event.isComposing || event.shiftKey) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (!saving) reply.requestSubmit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      active().focus();
    }
  };
  reply.onsubmit = (event) => {
    event.preventDefault();
    if (current && replyText.value.trim()) {
      publish({ topic_id: current.id, raw: replyText.value });
    }
  };
  document.addEventListener("keydown", (event) => {
    if (
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      (!event.target.matches("section > input") &&
        event.target !== document.body)
    )
      return;
    if (event.key === "n") {
      event.preventDefault();
      openComposer();
    } else if (event.key === "r" && current) {
      event.preventDefault();
      replyText.focus();
    }
  });
  section.addEventListener("input", (event) => {
    if (event.target.matches("input")) sync();
  });
  window.addEventListener("hashchange", () => {
    if (!composer.hidden && composer.dataset.board !== active().id) {
      closeComposer(true);
    }
    sync();
  });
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
    if (topic)
      thread
        .querySelector("ol")
        .lastElementChild?.scrollIntoView({ block: "nearest" });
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
