// Talks to the server: sign in, fetch what is new, send what changed. Everything sent is encrypted first.
const Sync = (() => {
  let st = null, busyNow = false, again = false, timer, note = '';
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('dayscore-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function kv(mode, f) { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
  const keep = () => kv('readwrite', s => s.put(st, 'state'));
  const uid = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');

  class Quiet extends Error { } // offline: not a problem, try later
  async function call(path, o = {}) {
    let r;
    try { r = await fetch(CLOUD.url + path, { ...o, headers: { apikey: CLOUD.key, 'Content-Type': 'application/json', ...o.headers } }); } catch { throw new Quiet('Offline. It will sync when you are back online.'); }
    const text = await r.text(); let b = null; try { b = text ? JSON.parse(text) : null; } catch { }
    if (!r.ok) { const e = new Error((b && (b.msg || b.message || b.error_description)) || 'The server answered ' + r.status); e.status = r.status; e.code = b && (b.error_code || b.code); throw e; }
    return b;
  }
  const take = s => { st.token = s.access_token; st.refresh = s.refresh_token; st.until = Date.now() + (s.expires_in - 60) * 1000; };
  async function token() {
    if (Date.now() < st.until) return st.token;
    try { take(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: st.refresh }) })); } catch (e) {
      if (e.status === 400 || e.status === 401 || e.status === 403) { st.expired = true; await keep(); throw new Error('Please sign in again.'); }
      throw e;
    }
    await keep(); return st.token;
  }

  async function connect(email, password, create) {
    email = email.trim().toLowerCase();
    const v = await Vault.open(email, password), body = JSON.stringify({ email, password: v.login });
    let s;
    try { s = await call(create ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', { method: 'POST', body }); } catch (e) {
      if (e.code === 'invalid_credentials' || e.status === 400 && !create) throw new Error('Wrong email or password.');
      if (e.code === 'signup_disabled') throw new Error('New accounts are switched off in Supabase.');
      throw e;
    }
    if (!s.access_token) throw new Error('Account made, but Supabase wants the email confirmed first. Confirm it, then sign in.');
    const same = st && st.email === email && st.expired;
    st = same ? { ...st, expired: false } : { email, base: {}, cursor: 0, tag: uid() };
    st.data = v.data; st.names = v.names; take(s);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    await keep(); await run();
  }
  async function leave() {
    const t = st && st.token; clearTimeout(timer); st = null; note = '';
    await kv('readwrite', s => s.delete('state'));
    if (t) call('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }).catch(() => { });
  }

  // Never merge under someone's fingers: wait until no field is in use and no Undo is on offer.
  const idle = async () => { while (Sync.busy()) await new Promise(r => setTimeout(r, 700)); };
  async function once() {
    const auth = { Authorization: 'Bearer ' + await token() };
    const s = Sync.data(); if (!s) return;
    // The saved log is not the one we synced before (new folder, old backup): compare from zero, delete nothing.
    if (s.tag !== st.tag) { st.base = {}; st.cursor = 0; }
    for (; ;) {
      const from = Math.max(0, st.cursor - 50);
      const rows = await call(`/rest/v1/entries?select=id,data,seq&seq=gt.${from}&order=seq&limit=500`, { headers: auth });
      const remote = {};
      for (const r of rows) { let e; try { e = await Vault.unlock(st, r); } catch { throw new Error('An entry could not be decrypted, so nothing was changed.'); } remote[e[0]] = e[1]; }
      await idle(); if (!st) return;
      const now = Sync.data(), fresh = now.tag !== st.tag;
      if (fresh && Object.keys(st.base).length) return void (again = true); // log was swapped while we waited
      now.tag = st.tag;
      if (Merge.pull(now, st.base, remote) || fresh) await Sync.changed();
      const top = rows.length ? rows[rows.length - 1].seq : 0, more = rows.length === 500 && top > st.cursor;
      st.cursor = Math.max(st.cursor, top); await keep(); if (!more) break;
    }
    const out = Object.entries(Merge.changes(Sync.data(), st.base));
    for (let i = 0; i < out.length; i += 200) {
      const part = out.slice(i, i + 200), rows = await Promise.all(part.map(([k, v]) => Vault.lock(st, k, v)));
      await call('/rest/v1/entries?on_conflict=user_id,id', { method: 'POST', headers: { ...auth, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) });
      if (!st) return;
      for (const [k, v] of part) st.base[k] = v; await keep();
    }
  }
  async function run() {
    if (!st || st.expired) return; if (busyNow) { again = true; return; }
    busyNow = true; Sync.status();
    try {
      do { again = false; navigator.locks ? await navigator.locks.request('dayscore-sync', async () => { const f = await kv('readonly', s => s.get('state')); if (!f) { st = null; return; } st = f; await once(); }) : await once(); } while (again && st);
      if (st) { st.at = Date.now(); await keep(); } note = '';
    } catch (e) { note = e.message; if (!(e instanceof Quiet)) console.warn(e); }
    busyNow = false; Sync.status();
  }
  const soon = (ms = 2500) => { if (!st) return; clearTimeout(timer); timer = setTimeout(run, ms); };
  async function start() {
    try { st = await kv('readonly', s => s.get('state')) || null; } catch { st = null; }
    addEventListener('online', () => soon(300)); addEventListener('focus', () => soon(300));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(300); });
    setInterval(() => { if (!document.hidden) soon(0); }, 60000);
    if (st) run(); Sync.status();
  }
  const info = () => st ? { email: st.email, at: st.at, expired: st.expired, note, busy: busyNow } : null;
  // busy, data, changed and status are filled in by app.js
  return { start, connect, leave, run, soon, info, tag: () => st && st.tag, busy: () => false, data: () => null, changed: async () => { }, status: () => { } };
})();
