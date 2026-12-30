// Splits the log into small entries and joins them again, so two devices can each change
// different things without overwriting one another. No network and no screen code in here.
const Merge = (() => {
  const LISTS = ['training', 'drinks', 'food'];
  const str = v => JSON.stringify(sorted(v));
  function sorted(v) {
    if (Array.isArray(v)) return v.map(sorted);
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) if (v[k] !== undefined) o[k] = sorted(v[k]); return o; }
    return v;
  }
  // { "log/2027-01-04/food/abc": '{"id":"abc",...}', ... }
  function flatten(s) {
    const m = {}, put = (k, v) => { m[k] = str(v); };
    for (const f of ['start', 'since']) if (s[f]) put('meta/' + f, s[f]);
    for (const d in s.days) for (const t of s.days[d]) put(`day/${d}/${t.id}`, t);
    for (const r of s.repeats || []) put('rep/' + r.id, r);
    for (const h of s.habits || []) put('habit/' + h.id, h);
    for (const p of s.plan || []) put('plan/' + p.from, p);
    for (const d in s.log || {}) {
      const l = s.log[d];
      if (l.dry) put(`log/${d}/dry`, true);
      if (l.health !== undefined) put(`log/${d}/health`, l.health);
      if (l.sleep) put(`log/${d}/sleep`, l.sleep);
      for (const h in l.habits || {}) if (l.habits[h]) put(`log/${d}/habits/${h}`, true);
      for (const f of LISTS) for (const x of l[f] || []) put(`log/${d}/${f}/${x.id}`, x);
    }
    return m;
  }
  const DAY = /^\d{4}-\d\d-\d\d$/, SAFE = x => !!x && !['__proto__', 'constructor', 'prototype'].includes(x);
  // Changes one entry inside s. A null value removes it.
  function apply(s, key, v) {
    const [kind, a, b, c] = key.split('/');
    if (![a, b, c].every(x => x === undefined || SAFE(x))) return;
    const into = (list, same) => { const i = list.findIndex(same); if (v === null) { if (i >= 0) list.splice(i, 1); } else if (i >= 0) list[i] = v; else list.push(v); };
    if (kind === 'meta' && ['start', 'since'].includes(a)) { if (v !== null) s[a] = v; }
    else if (kind === 'day' && DAY.test(a)) into(s.days[a] || (s.days[a] = []), t => t.id === b);
    else if (kind === 'rep') into(s.repeats, r => r.id === a);
    else if (kind === 'habit') into(s.habits, h => h.id === a);
    else if (kind === 'plan') { into(s.plan, p => p.from === a); s.plan.sort((x, y) => x.from.localeCompare(y.from)); }
    else if (kind === 'log' && DAY.test(a)) {
      const l = s.log[a] || (s.log[a] = {});
      if (LISTS.includes(b)) into(l[b] || (l[b] = []), x => x.id === c);
      else if (b === 'habits') { l.habits = l.habits || {}; if (v) l.habits[c] = true; else delete l.habits[c]; }
      else if (['dry', 'health', 'sleep'].includes(b)) { if (v === null) delete l[b]; else l[b] = v; }
    }
  }
  // base: what both sides last agreed on. remote: what the server has now (null = removed).
  // Returns true if s changed. Entries changed only here are left for the next push.
  function pull(s, base, remote) {
    const mine = flatten(s); let changed = false;
    for (const k in remote) {
      const r = remote[k] === null ? null : str(remote[k]), m = k in mine ? mine[k] : null, b = k in base ? base[k] : undefined;
      base[k] = r;
      if (m === r) continue;
      let v = remote[k];
      let touched = b === undefined ? m !== null : m !== b; // changed on this device since last time
      if (touched && m && b && k.startsWith('rep/')) { // "filled in up to" moves by itself, that is no edit
        const bare = x => { const o = JSON.parse(x); delete o.made; return str(o); }, made = JSON.parse(m).made;
        if (bare(m) === bare(b)) { touched = false; if (v) v = { ...v, made: made > v.made ? made : v.made }; }
      }
      if (touched) {
        // Both sides have it but never agreed yet: things the app made by itself give way.
        const own = b === undefined && (k.startsWith('day/') ? !JSON.parse(m).done : !k.startsWith('log/'));
        if (!own) continue;
      }
      apply(s, k, v); changed = true;
      if (v === null && k.startsWith('rep/')) for (const d in s.days) // copies made here after the repeat was stopped there
        s.days[d] = s.days[d].filter(t => t.rep !== k.slice(4) || t.done || `day/${d}/${t.id}` in base);
    }
    return changed;
  }
  function changes(s, base) { // entries to send
    const mine = flatten(s), out = {};
    for (const k in mine) if (mine[k] !== base[k]) out[k] = mine[k];
    for (const k in base) if (base[k] !== null && !(k in mine) && !k.startsWith('meta/')) out[k] = null;
    return out;
  }
  return { flatten, apply, pull, changes };
})();
if (typeof module !== 'undefined') module.exports = Merge;
