// Ask before a button that removes something. The server checks every request on its own.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-confirm]');
  if (b && !window.confirm(b.dataset.confirm)) e.preventDefault();
});
