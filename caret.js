const board = document.querySelector("section");

function placeCaret(input) {
  const end = input.value.length;
  input.setSelectionRange(end, end);
}

board.addEventListener("focusin", (event) => placeCaret(event.target));
board.addEventListener("click", (event) => {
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
