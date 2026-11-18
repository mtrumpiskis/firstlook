// firstlook about page: fills the live numbers from /api/summary.
// Values go in with textContent only. If the API is down the static
// fallbacks in the HTML stay.

const fmt = new Intl.NumberFormat('en-GB');

function ago(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(mins) || mins < 0) return null;
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  return hours < 48 ? `${hours} h ago` : null;
}

function set(name, value) {
  const node = document.querySelector(`[data-stat="${name}"]`);
  if (node && value) node.textContent = value;
}

try {
  const res = await fetch('/api/summary');
  if (res.ok) {
    const s = await res.json();
    if (s.companies > 0) set('companies', fmt.format(s.companies));
    if (s.total > 0) {
      set('total', fmt.format(s.total));
      document.querySelector('[data-stat-box="total"]')?.removeAttribute('hidden');
    }
    if (s.updatedAt) set('updated', ago(s.updatedAt));
  }
} catch {
  // Offline or API down: keep the fallbacks.
}
