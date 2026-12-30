// Where the log is saved: the Windows app keeps it in its folder, the phone keeps it in the browser.
const APP = location.hostname === '127.0.0.1' && !new URLSearchParams(location.search).has('phone');
const api = APP ? (p, o = {}) => fetch('/api/' + p, { ...o, headers: { 'X-DayScore': '1', ...o.headers } }) : async (p, o = {}) => {
  const K = 'dayscore', rev = localStorage.getItem(K + '-rev') || '', now = () => String(Date.now()) + Math.random();
  const out = (b, status = 200, h = {}) => new Response(b, { status, headers: h });
  if (p === 'data' && o.method === 'PUT') {
    if (o.headers['X-Rev'] !== rev) return out('changed elsewhere', 409);
    const n = now(); try { localStorage.setItem(K, o.body); localStorage.setItem(K + '-rev', n); } catch { return out('This phone has no room left to save.', 500); }
    return out('', 200, { 'X-Rev': n });
  }
  if (p === 'data') { const b = localStorage.getItem(K); if (b) { try { JSON.parse(b); } catch { return out('damaged', 422); } } return b ? out(b, 200, { 'X-Rev': rev }) : out(null, 204, { 'X-Rev': rev }); }
  if (p === 'clear') { localStorage.setItem(K, '{"version":2,"days":{}}'); localStorage.setItem(K + '-rev', now()); return out(''); }
  return out('not here', 404);
};
