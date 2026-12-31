// A cover that cannot be found leaves an empty binding in its place.
const drop = (i) => i.remove();
for (const i of document.querySelectorAll('.cover img')) { if (i.complete && !i.naturalWidth) drop(i); else i.addEventListener('error', () => drop(i)); }

// Ask before a button that removes something. The server checks every request on its own.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-confirm]');
  if (b && !window.confirm(b.dataset.confirm)) e.preventDefault();
});
