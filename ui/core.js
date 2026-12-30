// Rules for scoring, repeating and carrying over. No screen code in here.
const Core = (() => {
  const pad = n => String(n).padStart(2, '0');
  const key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const date = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const shift = (k, n) => { const d = date(k); d.setDate(d.getDate() + n); return key(d); };
  const gap = (a, b) => Math.round((date(b) - date(a)) / 864e5);
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const empty = () => ({ version: 2, days: {}, repeats: [], log: {}, plan: [] });
  const range = (a, b) => { const l = []; for (let k = a; k <= b; k = shift(k, 1)) l.push(k); return l; };
  const list = (s, k) => s.days[k] || (s.days[k] = []);

  function score(items) {
    if (!items || !items.length) return null;
    let got = 0, all = 0;
    for (const t of items) { all += t.weight; got += t.got !== undefined ? t.got : t.done ? t.weight : 0; }
    return { got, all, pct: Math.round(got / all * 100) };
  }
  const due = (r, k) => r.days.includes(date(k).getDay()) && !(r.until && k >= r.until) && !(r.skip || []).includes(k);
  // Repeating tasks land on every matching day up to today, even days the app stayed closed.
  function fillRepeats(s, today) {
    for (const r of s.repeats) {
      for (const k of r.skip || []) if (s.days[k]) s.days[k] = s.days[k].filter(t => t.rep !== r.id || t.done);
      for (let k = shift(r.made, 1); k <= today; k = shift(k, 1)) {
        if (due(r, k) && !list(s, k).some(t => t.id === r.id + '@' + k)) list(s, k).push({ id: r.id + '@' + k, rep: r.id, title: r.title, weight: r.weight, done: false });
        r.made = k;
      }
    }
    s.repeats = s.repeats.filter(r => !r.until || shift(r.made, 1) < r.until);
  }
  // A one-off task whose latest copy is in the past and undone comes along to today.
  function carry(s, today) {
    const last = {};
    for (const k of Object.keys(s.days).sort()) s.days[k] = s.days[k].filter(t => {
      if (!t.chain) return true;
      // Finished on its own day on another device: a copy this device carried on meanwhile is not needed.
      const p = last[t.chain]; if (p && p[1].done && !p[1].dropped && !t.done && t.id.includes('@')) return false;
      last[t.chain] = [k, t]; return true;
    });
    for (const c in last) {
      const [k, t] = last[c];
      if (k < today && !t.done && !t.dropped) list(s, today).push({ id: c + '@' + today, chain: c, title: t.title, weight: t.weight, done: false, first: t.first || k });
    }
  }
  function sync(s, today) { fillRepeats(s, today); carry(s, today); }

  function add(s, k, title, weight, days, today) {
    if (days.length) {
      const r = { id: id(), title, weight, days, made: shift(k < today ? today : k, -1) };
      s.repeats.push(r);
      // Added on a past day: that day and today onward, never the days in between.
      if (k < today) list(s, k).push({ id: id(), rep: r.id, title, weight, done: false });
    } else {
      const i = id(), t = { id: i, chain: i, title, weight, done: false };
      if (k < today) t.dropped = true; // filling in an old day must not change today
      list(s, k).push(t);
    }
    sync(s, today);
  }
  function toggle(s, k, t, today) {
    t.done = !t.done; // every day stands on its own: no other day is touched
    if (k < today && t.chain) t.dropped = true;
    sync(s, today);
  }
  // Days from today on where the same one-off task is still open.
  const openCopies = (s, t, today) => t.chain ? Object.keys(s.days).filter(d => d >= today && s.days[d].some(x => x !== t && x.chain === t.chain && !x.done)).sort() : [];
  function clearCopies(s, t, today) { for (const d of openCopies(s, t, today)) s.days[d] = s.days[d].filter(x => x === t || x.chain !== t.chain || x.done); }
  // scope: 'day' (only this one), 'on' (this day and later), 'all' (every day, history too)
  function remove(s, k, t, today, scope = 'day') {
    const same = x => t.rep ? x.rep === t.rep : x.chain === t.chain;
    const r = t.rep && s.repeats.find(r => r.id === t.rep);
    if (scope === 'day') {
      if (r) r.skip = [...(r.skip || []), k]; // remembered in the rule, so other devices skip it too
      if (!t.soon) s.days[k] = s.days[k].filter(x => x !== t);
      if (t.chain && k >= today) for (const d in s.days) for (const x of s.days[d]) if (same(x)) x.dropped = true;
    } else {
      for (const d in s.days) if (scope === 'all' || d >= k) s.days[d] = s.days[d].filter(x => !same(x));
      if (r && scope === 'on' && k > today) r.until = k;
      else if (r) s.repeats = s.repeats.filter(x => x !== r);
    }
    sync(s, today);
  }
  function edit(s, k, t, title, weight, to, today) {
    t.title = title; t.weight = weight;
    const r = t.rep && s.repeats.find(r => r.id === t.rep);
    if (r) { r.title = title; r.weight = weight; }
    if (to && to !== k && t.chain) {
      if (!t.first && k < today) t.first = k;
      delete t.dropped; s.days[k] = s.days[k].filter(x => x !== t); list(s, to).push(t);
    }
    sync(s, today);
  }
  // Repeating tasks still to come on a future day.
  const upcoming = (s, k) => s.repeats.filter(r => k > r.made && due(r, k)).map(r => ({ id: r.id, rep: r.id, title: r.title, weight: r.weight, done: false, soon: true }));

  // ---- training, drinking and food, kept per day in s.log ----
  const PTS = 5; // one session, or one dry day
  const TYPES = ['gym', 'bjj'];
  const log = (s, k) => s.log[k] || (s.log[k] = {});
  const peek = (s, k) => s.log[k] || {};
  const sessions = (s, k) => peek(s, k).training || [];
  const drinks = (s, k) => peek(s, k).drinks || [];
  const count = (s, k) => drinks(s, k).reduce((a, d) => a + d.n, 0);
  function planned(s, k) {
    let p = null; for (const x of s.plan) if (x.from <= k) p = x;
    return p ? p.days[date(k).getDay()] || [] : [];
  }
  function setPlan(s, today, dow, type) {
    let p = s.plan[s.plan.length - 1];
    // A change starts today, so days already behind you keep the plan they had.
    if (!p || p.from !== today) { p = { from: today, days: p ? JSON.parse(JSON.stringify(p.days)) : {} }; s.plan.push(p); }
    const l = p.days[dow] || []; p.days[dow] = l.includes(type) ? l.filter(x => x !== type) : [...l, type];
  }
  const missing = (s, k) => planned(s, k).filter(t => !sessions(s, k).some(x => x.type === t));
  const drinkState = (s, k, today) => drinks(s, k).length ? 'drank' : peek(s, k).dry ? 'dry' : s.since && k >= s.since && !practice(s, k) && k < today ? 'open' : null;
  // Healthy eating, 1 to 5. His own rating wins, otherwise it follows the good / not good marks.
  function autoHealth(s, k) {
    const f = (peek(s, k).food || []).filter(x => typeof x.good === 'boolean');
    return f.length ? Math.round(1 + 4 * f.filter(x => x.good).length / f.length) : null;
  }
  const health = (s, k) => peek(s, k).health === 0 ? null : peek(s, k).health || autoHealth(s, k); // 0 means switched off by hand
  // Points on a day that can still be earned: open tasks and planned training.
  const openPoints = (s, k) => (s.days[k] || []).reduce((a, t) => a + (t.done ? 0 : t.weight), 0) + missing(s, k).length * PTS + undone(s, k).length * HABIT;
  function foodStats(s, today) {
    const bad = {};
    for (const k in s.log) if (k <= today && !practice(s, k)) for (const f of s.log[k].food || []) if (f.good === false) {
      const w = f.text.toLowerCase(), o = bad[w] || (bad[w] = { name: f.text, n: 0 }); o.n++;
    }
    return Object.values(bad).sort((a, b) => b.n - a.n);
  }
  // Sleep belongs to the day you woke up. It is tracked, not scored.
  const mins = t => { const m = /^(\d\d):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  function slept(s, k) { // minutes, or null
    const x = peek(s, k).sleep || {}, a = mins(x.bed), b = mins(x.wake);
    return a === null || b === null || a === b ? null : (b - a + 1440) % 1440;
  }
  function sleepStats(s, from, to) {
    const o = { n: 0, min: 0, q: 0, rated: 0, dry: { n: 0, q: 0 }, drank: { n: 0, q: 0 } };
    for (const k in s.log) if (k >= from && k <= to && !practice(s, k)) {
      const m = slept(s, k), q = (peek(s, k).sleep || {}).q; if (m) { o.n++; o.min += m; }
      if (!q) continue; o.rated++; o.q += q;
      const y = shift(k, -1), g = drinks(s, y).length ? o.drank : peek(s, y).dry ? o.dry : null; if (g) { g.n++; g.q += q; }
    }
    return o;
  }
  // Daily habits: did it or didn't, every day from the day the habit was added.
  const HABIT = 3;
  const habits = (s, k) => (s.habits || []).filter(h => h.from <= k && !(h.until && k >= h.until));
  const did = (s, k, h) => !!(peek(s, k).habits || {})[h.id];
  const undone = (s, k) => habits(s, k).filter(h => !did(s, k, h));
  function tickHabit(s, k, h) { const l = log(s, k); l.habits = l.habits || {}; if (l.habits[h.id]) delete l.habits[h.id]; else l.habits[h.id] = true; }
  function addHabit(s, title, today, hid = id()) { (s.habits = s.habits || []).push({ id: hid, title, from: today }); }
  // Stopping a habit keeps the days already behind you.
  function stopHabit(s, h, today) { if (h.from >= today) s.habits = s.habits.filter(x => x !== h); else h.until = today; }
  // Practice days, before the official start, can be filled in but never count.
  const practice = (s, k) => !!s.start && k < s.start;
  function dayScore(s, k) {
    if (practice(s, k)) return null;
    const l = [...(s.days[k] || []), ...sessions(s, k).map(() => ({ weight: PTS, done: true })), ...missing(s, k).map(() => ({ weight: PTS, done: false }))];
    if (drinks(s, k).length) l.push({ weight: PTS, done: false }); else if (peek(s, k).dry) l.push({ weight: PTS, done: true });
    for (const x of habits(s, k)) l.push({ weight: HABIT, done: did(s, k, x) });
    const h = health(s, k); if (h) l.push({ weight: PTS, got: h });
    return score(l);
  }
  const activeDays = s => [...new Set([...Object.keys(s.days), ...Object.keys(s.log)])];
  function drinkStats(s, today) {
    const o = { streak: 0, longest: 0, dry: 0, drank: 0, total: 0, last: null, open: 0, dow: [0, 0, 0, 0, 0, 0, 0], why: [], all: [] }, why = {};
    for (const k of Object.keys(s.log).sort()) {
      if (k > today) continue;
      if (drinks(s, k).length) {
        if (!practice(s, k)) o.drank++; o.streak = 0; o.last = k; o.total += count(s, k); o.dow[(date(k).getDay() + 6) % 7]++;
        for (const d of drinks(s, k)) { o.all.unshift({ k, ...d }); const w = (d.why || '').trim(); if (w) { const x = why[w.toLowerCase()] || (why[w.toLowerCase()] = { name: w, days: new Set() }); x.days.add(k); } }
      } else if (peek(s, k).dry && !practice(s, k)) { o.dry++; o.streak++; o.longest = Math.max(o.longest, o.streak); }
    }
    o.why = Object.values(why).map(w => ({ name: w.name, n: w.days.size })).sort((a, b) => b.n - a.n);
    if (s.since) for (let k = s.since; k < today; k = shift(k, 1)) if (drinkState(s, k, today) === 'open') o.open++;
    return o;
  }
  function month(s, m, today) {
    const o = { dry: 0, drank: 0, drinks: 0, gym: 0, bjj: 0, min: 0, missed: 0, rated: 0, health: 0 };
    for (let k = m + '-01'; k.startsWith(m) && k <= today; k = shift(k, 1)) {
      if (drinks(s, k).length) { o.drank++; o.drinks += count(s, k); }
      if (practice(s, k)) continue; // drinks are a record and always count, the rest starts on the start date
      if (!drinks(s, k).length && peek(s, k).dry) o.dry++;
      for (const t of sessions(s, k)) { o[t.type]++; o.min += t.min || 0; }
      const h = health(s, k); if (h) { o.rated++; o.health += h; }
      if (k < today) o.missed += missing(s, k).length;
    }
    return o;
  }
  function week(s, today) {
    const a = shift(today, -((date(today).getDay() + 6) % 7)), o = { done: 0, planned: 0 };
    for (let i = 0; i < 7; i++) { const k = shift(a, i); if (practice(s, k)) continue; if (k <= today) o.done += sessions(s, k).length; o.planned += k <= today ? sessions(s, k).length + missing(s, k).length : planned(s, k).length; }
    return o;
  }
  function slipping(s, month, today) {
    const m = {};
    for (const k in s.days) if (k.startsWith(month) && k < today && !practice(s, k)) for (const t of s.days[k]) if (!t.done) {
      const o = m[t.rep || t.chain] || (m[t.rep || t.chain] = { title: t.title, times: 0, lost: 0 });
      o.title = t.title; o.times++; o.lost += t.weight;
    }
    for (const k of activeDays(s).concat(s.plan.length ? range(s.plan[0].from, today) : []).filter((k, i, a) => a.indexOf(k) === i)) if (k.startsWith(month) && k < today && !practice(s, k)) for (const t of missing(s, k)) {
      const o = m['plan-' + t] || (m['plan-' + t] = { title: { gym: 'Gym', bjj: 'BJJ' }[t] + ' session', times: 0, lost: 0 }); o.times++; o.lost += PTS;
    }
    if ((s.habits || []).length) for (const k of range(month + '-01', month + '-31')) if (k < today && k.startsWith(month) && !practice(s, k)) for (const h of undone(s, k)) {
      const o = m['habit-' + h.id] || (m['habit-' + h.id] = { title: h.title, times: 0, lost: 0 }); o.times++; o.lost += HABIT;
    }
    return Object.values(m).sort((a, b) => b.lost - a.lost || b.times - a.times);
  }
  return { key, date, shift, gap, empty, score, sync, add, toggle, remove, edit, upcoming, slipping, openCopies, clearCopies, TYPES, log, peek, sessions, drinks, count, planned, setPlan, missing, drinkState, dayScore, autoHealth, health, openPoints, practice, slept, sleepStats, habits, did, undone, tickHabit, addHabit, stopHabit, foodStats, activeDays, drinkStats, month, week };
})();
if (typeof module !== 'undefined') module.exports = Core;
