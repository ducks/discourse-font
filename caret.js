const board = document.querySelector("section");

function placeCaret(input) {
  const end = input.value.length;
  input.setSelectionRange(end, end);
}

board.addEventListener("focusin", (event) => {
  if (event.target.matches("input")) placeCaret(event.target);
});
board.addEventListener("beforeinput", (event) => {
  if (!event.target.matches("input")) return;
  if (event.inputType !== "insertText" || event.isComposing || !/^[A-Z]$/.test(event.data)) {
    return;
  }

  event.preventDefault();
  const input = document.getElementById(event.data);
  location.hash = input.id;
  input.focus({ preventScroll: true });
  placeCaret(input);
});

board.addEventListener("click", (event) => {
  if (event.target.closest("article")) return;
  const input = board.querySelector(":target") || board.querySelector("[autofocus]");
  input.focus({ preventScroll: true });
  // The board is one glyph. Keep text after the reply command editable.
  if (input.selectionStart === input.selectionEnd && !input.value.includes("r")) {
    placeCaret(input);
  }
});

if (board.contains(document.activeElement)) {
  placeCaret(document.activeElement);
}

function markBoard() {
  const active = board.querySelector(":target") || board.querySelector("[autofocus]");
  document.querySelector("nav [aria-current]")?.removeAttribute("aria-current");
  document.querySelector(`nav a[href="#${active.id}"]`)?.setAttribute("aria-current", "page");
}

markBoard();
window.addEventListener("hashchange", markBoard);
window.addEventListener("pageshow", markBoard);
