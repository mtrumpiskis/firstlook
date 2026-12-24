// Counts one page view for the visitor counter (src/visits). No cookies,
// nothing stored in the browser; automated browsers are skipped.
try {
  if (!navigator.webdriver) {
    const source = new URLSearchParams(location.search).get('utm_source') || '';
    const body = JSON.stringify({ path: location.pathname, referrer: document.referrer, source });
    navigator.sendBeacon('/api/visits', new Blob([body], { type: 'application/json' }));
  }
} catch {
  // Counting must never break the page.
}
