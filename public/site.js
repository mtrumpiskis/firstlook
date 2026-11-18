// Server-rendered pages: show company logos once they load, keep initials when they don't.
for (const img of document.querySelectorAll('.logo img')) {
  const done = () => img.classList.add('loaded');
  if (img.complete && img.naturalWidth) done();
  else {
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', () => img.remove(), { once: true });
  }
  if (img.complete && !img.naturalWidth) img.remove();
}
