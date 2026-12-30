const $ = i => document.getElementById(i), C = Core;
const W = { 1: 'Small', 3: 'Matters', 5: 'Critical' };
const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const now = () => C.key(new Date());
let S, rev = '', folder = '', today = now(), sel = today, view = today.slice(0, 7), mode = 'score', weight = 3, reps = [], editing = null, undo = null, toastT;

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) k === 'style' ? e.style.cssText = props[k] : k.includes('-') || k === 'role' ? e.setAttribute(k, props[k]) : e[k] = props[k];
  e.append(...kids.filter(x => x != null)); return e;
}
const fmt = (k, o) => C.date(k).toLocaleDateString('en-GB', o);

// Thermal ramp: cold violet at 0%, white-hot at 100%.
const RAMP = [[0, 47, 42, 102], [.25, 106, 44, 140], [.5, 184, 50, 128], [.75, 240, 101, 63], [.9, 255, 171, 61], [1, 255, 233, 163]];
function heat(p) {
  p /= 100; let i = 1; while (RAMP[i][0] < p) i++;
  const a = RAMP[i - 1], b = RAMP[i], f = (p - a[0]) / (b[0] - a[0]);
  return `rgb(${[1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * f))})`;
}

function alertBar(msg, ...btns) { $('alert').hidden = !msg; $('alert').replaceChildren(...(msg ? [msg, ...btns] : [])); }

// Older versions gave this built-in habit a different id on every PC. One id keeps it single after syncing.
function sameStretch() {
  const h = S.habits.find(h => h.title === 'Morning stretching' && h.id !== 'stretch'); if (!h || S.habits.some(h => h.id === 'stretch')) return;
  for (const k in S.log) { const l = S.log[k].habits; if (l && l[h.id]) { l.stretch = true; delete l[h.id]; } }
  h.id = 'stretch';
}
async function load() {
  let r;
  try { r = await api('data'); } catch { return alertBar('Day Score is no longer running. Close this window and open the app again.'); }
  rev = r.headers.get('X-Rev') || ''; try { folder = JSON.parse(r.headers.get('X-Folder')); } catch { folder = ''; }
  if (r.status === 422) { S = null; alertBar('The data file is damaged, so nothing was opened or changed. Restore a backup to carry on.'); $('data').hidden = false; return drawData(); }
  if (!r.ok) { S = null; return alertBar('Could not read the data file: ' + await r.text()); }
  S = r.status === 204 ? C.empty() : await r.json();
  S.repeats = S.repeats || []; alertBar('');
  const before = JSON.stringify(S); S.version = 2; S.log = S.log || {}; S.plan = S.plan || []; if (!S.habits) C.addHabit(S, 'Morning stretching', today, 'stretch'); sameStretch(); S.since = S.since || today; S.start = S.start || (today < '2027-01-04' ? '2027-01-04' : today); C.sync(S, today); draw();
  if (JSON.stringify(S) !== before) save();
}
let saving = false, again = false;
async function save() {
  if (saving) { again = true; return; }
  saving = true;
  try {
    do {
      again = false;
      const r = await api('data', { method: 'PUT', body: JSON.stringify(S), headers: { 'X-Rev': rev } });
      if (r.status === 409) { again = false; saving = false; await load(); toast('The data file changed outside this window, so it was reloaded. Your last change was not saved.'); return; }
      if (!r.ok) throw new Error(await r.text());
      rev = r.headers.get('X-Rev'); alertBar('');
    } while (again);
    Sync.soon();
  } catch (e) { alertBar('Your last change is not saved yet. ' + (e.message === 'Failed to fetch' ? 'Day Score is no longer running.' : e.message) + ' ', el('button', { onclick: save }, 'Try again')); }
  saving = false;
}
function act(f) { undo = null; $('toast').hidden = true; f(); draw(); save(); }
function toast(msg, back, extra) {
  clearTimeout(toastT); undo = back; $('toast').hidden = false;
  $('toast').replaceChildren(msg, extra || (back ? el('button', { onclick: () => { S = JSON.parse(undo); $('toast').hidden = true; undo = null; draw(); save(); } }, 'Undo') : ''));
  toastT = setTimeout(() => $('toast').hidden = true, 8000);
}
const items = k => [...(S.days[k] || []), ...(k > today ? C.upcoming(S, k) : [])];
const missedCritical = k => k < today && !C.practice(S, k) && ((S.days[k] || []).some(t => t.weight === 5 && !t.done) || C.missing(S, k).length > 0);
function go(k) { sel = k; resetTrack(); show('day'); if (mode === 'stats') mode = 'score'; view = k.slice(0, 7); editing = null; draw(); }

function describe(k) {
  const s = k <= today && C.dayScore(S, k), d = C.drinkState(S, k, today), n = C.count(S, k);
  return [fmt(k, { weekday: 'long', day: 'numeric', month: 'long' }) + (s ? `: ${s.pct}%` : ''), ...C.sessions(S, k).map(t => TY[t.type]),
    d === 'dry' ? 'no drinks' : d === 'drank' ? plural(n, 'drink') : d === 'open' ? 'drinking not logged' : '', ...(k <= today ? C.habits(S, k).filter(h => C.did(S, k, h)).map(h => h.title) : []), C.health(S, k) ? `food ${C.health(S, k)} out of 5` : '', missedCritical(k) ? 'missed something critical' : ''].filter(Boolean).join(', ');
}
function cell(k, big) {
  const past = k <= today, s = past ? C.dayScore(S, k) : null, plan = past ? 0 : items(k).length + C.planned(S, k).length;
  const ses = C.sessions(S, k), types = C.TYPES.filter(t => ses.some(x => x.type === t)), miss = k < today ? C.missing(S, k) : [], d = C.drinkState(S, k, today);
  let cls = '', bg = '', main = '', icons = [], cold = false;
  if (mode === 'score') {
    if (s) { cls = ' s' + (s.pct >= 68 ? ' hot' : ''); bg = heat(s.pct); main = el('span', { className: 'p' }, s.pct + '%'); }
    icons = [...types, d === 'dry' ? 'dry' : d === 'drank' ? 'glass' : '', past && C.habits(S, k).length && !C.undone(S, k).length ? 'tick' : ''].filter(Boolean); cold = missedCritical(k);
    if (!s && plan) main = el('span', { className: 'pl' }, plan + ' planned');
    if (big && d === 'open') icons.push('ask');
  } else if (mode === 'training') {
    if (types.length) { cls = ' s'; bg = types.length > 1 ? 'linear-gradient(135deg,var(--gym) 50%,var(--bjj) 50%)' : `var(--${types[0]})`; main = el('span', { className: 'w' }, types.map(t => TY[t]).join(' + ')); icons = types; }
    else if (miss.length) main = el('span', { className: 'pl' }, 'Missed ' + miss.map(t => TY[t]).join(', '));
    else if (!past || k === today) main = el('span', { className: 'pl' }, C.missing(S, k).map(t => TY[t]).join(', '));
    cold = miss.length > 0 && !C.practice(S, k);
  } else if (mode === 'sleep') {
    const q = (C.peek(S, k).sleep || {}).q, m = C.slept(S, k);
    if (q) { cls = ' s' + (q >= 4 ? ' hot' : ''); bg = heat((q - 1) * 25); }
    if (q || m) main = el('span', { className: 'w' }, [m ? hm(m) : '', q ? q + '/5' : ''].filter(Boolean).join(', '));
  } else if (mode === 'food') {
    const h = past ? C.health(S, k) : null;
    if (h) { cls = ' s' + (h >= 4 ? ' hot' : ''); bg = heat((h - 1) * 25); main = el('span', { className: 'p' }, h + '/5'); }
    else if (past && (C.peek(S, k).food || []).length) main = el('span', { className: 'pl' }, 'Not rated');
  } else {
    if (d === 'dry') { cls = ' s'; bg = 'var(--dry)'; icons = ['dry']; main = el('span', { className: 'w' }, 'Dry'); }
    else if (d === 'drank') { cls = ' s'; bg = 'var(--drank)'; icons = ['glass']; main = el('span', { className: 'w' }, plural(C.count(S, k), 'drink')); }
    else if (d === 'open') { cls = ' open'; main = el('span', { className: 'pl' }, 'Not logged'); }
  }
  return el('button', {
    className: 'c' + cls + (k === today ? ' now' : '') + (k === sel ? ' sel' : ''),
    style: bg ? 'background:' + bg : '', title: describe(k), 'aria-label': describe(k), 'aria-pressed': k === sel, onclick: () => go(k)
  }, big ? el('span', { className: 'n' }, String(+k.slice(8))) : null,
    big ? el('span', { className: 'ft' }, main || '', el('span', { className: 'ic' }, ...icons.map(i => i === 'ask' ? el('span', { className: 'ask' }, '?') : icon(i)))) : null,
    cold ? el('i', { className: 'cold' }) : null);
}
function draw() { if (S) { drawTabs(); drawMonth(); if (mode === 'stats') drawStats(); else { drawYear(); drawLegend(); } drawDay(); drawSlip(); if (!$('data').hidden) drawData(); } }
function drawTabs() {
  $('tabs').replaceChildren(...Object.entries({ score: 'Score', training: 'Training', drinking: 'Drinking', food: 'Food', sleep: 'Sleep', stats: 'Stats' }).map(([m, n]) => el('button', { role: 'radio', 'aria-checked': mode === m, onclick: () => { mode = m; draw(); } }, n)));
  $('calview').hidden = mode === 'stats'; $('stats').hidden = mode !== 'stats'; $('prev').hidden = $('next').hidden = mode === 'stats';
}
function drawLegend() {
  const key = (c, n) => [el('b', { style: 'background:var(--' + c + ')' }), el('span', {}, n)];
  $('legend').replaceChildren(...(mode === 'score' ? [el('span', {}, '0%'), el('i'), el('span', {}, '100%'), el('b', { className: 'dot' }), el('span', {}, 'missed something critical')]
    : mode === 'sleep' ? [el('span', {}, '1, slept badly'), el('i'), el('span', {}, '5, slept great')]
    : mode === 'food' ? [el('span', {}, '1, not healthy'), el('i'), el('span', {}, '5, very healthy')]
    : mode === 'training' ? [...key('gym', 'Gym'), ...key('bjj', 'BJJ'), el('b', { className: 'dot' }), el('span', {}, 'missed a planned session')]
      : [...key('dry', 'Dry'), ...key('drank', 'Had a drink'), el('b', { className: 'hatch' }), el('span', {}, 'not logged')]));
}
function drawMonth() {
  if (mode === 'stats') { $('month').textContent = 'Stats'; $('avg').textContent = ''; return; }
  $('month').textContent = fmt(view + '-01', { month: 'long', year: 'numeric' });
  const first = view + '-01', lead = (C.date(first).getDay() + 6) % 7, n = new Date(+view.slice(0, 4), +view.slice(5), 0).getDate();
  $('grid').replaceChildren(...Array.from({ length: lead }, () => el('span')), ...Array.from({ length: n }, (_, i) => cell(C.shift(first, i), true)));
  const sl = C.sleepStats(S, view + '-01', view + '-31');
  const m = C.month(S, view, today), v = Array.from({ length: n }, (_, i) => C.shift(first, i)).filter(k => k < today).map(k => C.dayScore(S, k)).filter(Boolean);
  $('avg').textContent = mode === 'sleep' ? [sl.n ? 'Average ' + hm(sl.min / sl.n) : '', sl.rated ? `slept ${(sl.q / sl.rated).toFixed(1)} out of 5` : ''].filter(Boolean).join(', ') : mode === 'food' ? (m.rated ? `Average ${(m.health / m.rated).toFixed(1)} out of 5 over ${plural(m.rated, 'rated day')}` : '') : mode === 'training' ? (m.gym || m.bjj || m.missed ? `${m.gym} gym, ${m.bjj} BJJ` + (m.missed ? `, ${m.missed} missed` : '') : '')
    : mode === 'drinking' ? (m.dry + m.drank ? `${plural(m.dry, 'dry day')}, ${plural(m.drank, 'day')} with a drink` : '')
      : v.length ? `Average ${Math.round(v.reduce((a, s) => a + s.pct, 0) / v.length)}% over ${plural(v.length, 'finished day')}` : '';
}
function drawYear() {
  const y = view.slice(0, 4); $('yr').textContent = y;
  const f = y + '-01-01', lead = (C.date(f).getDay() + 6) % 7, out = Array.from({ length: lead }, () => el('span'));
  for (let k = f; k.startsWith(y); k = C.shift(k, 1)) { const c = cell(k, false); c.tabIndex = -1; out.push(c); }
  $('year').replaceChildren(...out);
}
function drawDay() {
  const rel = { [today]: 'Today, ', [C.shift(today, -1)]: 'Yesterday, ', [C.shift(today, 1)]: 'Tomorrow, ' }[sel] || '';
  $('day').textContent = rel + fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' });
  const all = items(sel), s = sel > today ? C.score([...all, ...C.planned(S, sel).map(() => ({ weight: 5 }))]) : C.dayScore(S, sel), sort = l => l.sort((a, b) => b.weight - a.weight || (a.first || '9').localeCompare(b.first || '9'));
  const left = sort(all.filter(t => !t.done)), done = sort(all.filter(t => t.done)), past = sel < today;
  $('score').replaceChildren(...(C.practice(S, sel) ? [el('p', {}, `Practice day. Scores start on ${fmt(S.start, { weekday: 'long', day: 'numeric', month: 'long' })}.`)] : !s ? [] : sel > today ? [el('p', {}, `${s.all} points planned`)] : [
    el('div', { className: 'bar' }, el('i', { style: `width:${s.pct}%;background:${heat(s.pct)}` })),
    el('p', {}, el('strong', {}, s.pct + '%'), ` ${s.got} of ${s.all} points` + rest(s, past))]));
  drawTrack();
  const out = [];
  if (left.length) out.push(el('h3', { className: 'left' }, past ? 'Not done' : sel > today ? 'Planned' : 'Still to do'), el('ul', {}, ...left.map(row)));
  if (done.length) out.push(el('h3', {}, 'Done'), el('ul', {}, ...done.map(row)));
  if (!all.length) out.push(el('p', { className: 'none' }, 'No tasks for this day.'));
  $('list').replaceChildren(...out);
}
function rest(s, past) {
  const lost = s.all - s.got; if (!lost) return '';
  if (past) return `, ${lost} lost`;
  const open = C.openPoints(S, sel), gone = lost - open;
  return (open ? `, ${open} still open` : '') + (gone ? `, ${gone} not earned` : '');
}
function row(t) {
  if (editing === t.id) return editRow(t);
  const late = t.first && !t.done ? C.gap(t.first < S.start ? S.start : t.first, sel) : 0;
  const bits = [W[t.weight]]; if (t.rep) bits.push('repeats'); if (late > 0) bits.push(late + (late > 1 ? ' days late' : ' day late'));
  const box = el('input', { type: 'checkbox', checked: t.done, disabled: sel > today, 'aria-label': t.title, onchange: () => {
    act(() => C.toggle(S, sel, t, today));
    const also = t.done && sel < today ? C.openCopies(S, t, today) : [];
    if (also.length) toast(`Ticked for ${fmt(sel, { day: 'numeric', month: 'long' })} only. A copy is still open on ${fmt(also[0], { day: 'numeric', month: 'long' })}.`, null, el('button', { onclick: () => act(() => C.clearCopies(S, t, today)) }, 'Remove that copy'));
  } });
  return el('li', { className: `w${t.weight}${t.done ? ' done' : ''}${late > 2 ? ' old' : ''}` }, el('label', {}, box, el('span', {}, t.title, el('small', {}, bits.join(', ')))),
    el('button', { className: 'q', 'aria-label': 'Edit ' + t.title, onclick: () => { editing = t.id; drawDay(); document.querySelector('.ed input').focus(); } }, 'Edit'));
}
function seg(box, get, set) {
  box.replaceChildren(...[1, 3, 5].map(n => el('button', { type: 'button', role: 'radio', 'aria-checked': get() === n, onclick: () => { set(n); seg(box, get, set); } }, `${W[n]} ${n}`)));
  return box;
}
function editRow(t) {
  let w = t.weight;
  const title = el('input', { value: t.title, maxLength: 200, 'aria-label': 'Task name' }), day = t.chain && !t.done ? el('input', { type: 'date', value: sel, min: today < sel ? today : sel, 'aria-label': 'Move to day' }) : null;
  const close = () => { editing = null; drawDay(); };
  const kill = (scope, msg) => { const b = JSON.stringify(S); editing = null; act(() => C.remove(S, sel, t, today, scope)); toast(msg, b); };
  const copies = Object.values(S.days).flat().filter(x => t.rep ? x.rep === t.rep : x.chain === t.chain).length;
  const d = fmt(sel, { day: 'numeric', month: 'long' }), opt = (name, note, scope, msg) => el('button', { type: 'button', className: 'opt', onclick: () => kill(scope, msg) }, name, el('small', {}, note));
  const ask = () => {
    f.replaceChildren(el('p', {}, `Delete "${t.title}" from`), ...(t.rep ? [
      opt(`Only ${d}`, 'Other days stay as they are.', 'day', `Deleted from ${d}`),
      opt(`${d} and every day after`, 'Stops the repeat. Earlier days keep their scores.', 'on', `Deleted from ${d} onward`)
    ] : [opt(sel < today ? `Only ${d}` : 'My list', sel < today ? 'Other days stay as they are.' : 'It stops carrying over. Days you missed it still count.', 'day', 'Task deleted')]),
      opt('Every day, past ones too', 'As if it never existed. Old scores will change.', 'all', 'Deleted from every day'),
      el('div', { className: 'row' }, el('button', { type: 'button', onclick: close }, 'Cancel')));
    f.querySelector('.opt').focus();
  };
  const f = el('form', { onsubmit: e => { e.preventDefault(); const v = title.value.trim(); if (!v) return title.focus(); editing = null; act(() => C.edit(S, sel, t, v, w, day && day.value, today)); } },
    title, seg(el('div', { className: 'seg', role: 'radiogroup', 'aria-label': 'Importance' }), () => w, n => w = n),
    day ? el('label', { className: 'mv' }, 'Move to ', day) : null,
    el('div', { className: 'row' }, el('button', { className: 'go' }, 'Save'), el('button', { type: 'button', onclick: close }, 'Cancel'),
      el('button', { type: 'button', className: 'del', onclick: () => t.rep || copies > 1 ? ask() : kill('day', 'Task deleted') }, 'Delete')));
  f.onkeydown = e => { if (e.key === 'Escape') close(); };
  return el('li', { className: 'ed' }, f);
}
function drawSlip() {
  const l = C.slipping(S, view, today).slice(0, 5);
  $('slip').hidden = !l.length;
  $('slip').replaceChildren(el('h3', {}, 'Slipped most in ' + fmt(view + '-01', { month: 'long' })), el('ol', {}, ...l.map(o => el('li', {}, el('span', {}, o.title), el('small', {}, `missed ${o.times === 1 ? 'once' : o.times + ' times'}, ${o.lost} point${o.lost > 1 ? 's' : ''} lost`)))));
}
async function drawData() {
  let l = []; if (APP) try { l = await (await api('backups')).json(); } catch { }
  const pick = el('select', { 'aria-label': 'Backup' }, ...l.map(n => el('option', { value: n }, fmt(n.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' }) + (n.includes('restore') ? ' (before restore)' : n.includes('clear') ? ' (before clearing)' : ''))));
  let sure = false;
  const btn = el('button', { onclick: async () => {
    if (!sure) { sure = true; btn.textContent = 'Replace current data?'; return; }
    const r = await api('restore?name=' + encodeURIComponent(pick.value), { method: 'POST' });
    if (!r.ok) return toast(await r.text());
    editing = null; await load(); toast('Backup restored');
  } }, 'Restore');
  let sureAll = false;
  const wipe = el('button', { className: 'del', onclick: async () => {
    if (!sureAll) { sureAll = true; wipe.textContent = Sync.info() ? 'Clear on every synced device?' : 'Clear every day, habit and plan?'; return; }
    const r = await api('clear', { method: 'POST' });
    if (!r.ok) return toast(await r.text());
    editing = null; resetTrack(); const tag = Sync.tag(); await load(); if (tag) { S.tag = tag; await save(); } toast(!APP ? 'Everything cleared.' : 'Everything cleared. A backup was saved, so you can restore it here.');
  } }, 'Clear everything');
  let rem = null; if (APP) try { rem = await (await api('reminder')).json(); } catch { }
  const setRem = async time => {
    const r = await api('reminder', { method: 'POST', body: JSON.stringify({ time }) });
    toast(!r.ok ? 'Windows did not accept the reminder: ' + await r.text() : time ? `Reminder set for ${time} on this PC` : 'Reminder turned off'); drawData();
  };
  const at = el('input', { type: 'time', value: rem && rem.time || '21:30', 'aria-label': 'Reminder time', onchange: e => { if (rem && rem.time && e.target.value) setRem(e.target.value); } });
  const start = !S ? null : el('div', { className: 'set' }, el('label', {}, 'Scores count from ', el('input', { type: 'date', value: S.start, onchange: e => { if (e.target.value) { const b = JSON.stringify(S), v = e.target.value; act(() => { S.start = v; }); toast('Scores now count from ' + fmt(v, { day: 'numeric', month: 'long' }), b); } } })),
    rem ? el('label', {}, el('input', { type: 'checkbox', checked: !!rem.time, onchange: e => setRem(e.target.checked ? at.value || '21:30' : '') }), 'Remind me in the evening if the day is not filled in, at ', at,
      rem.time ? el('button', { type: 'button', onclick: async () => { const r = await api('reminder/test', { method: 'POST' }); toast(r.ok ? 'A pop-up should appear in a few seconds' : 'Windows could not run it: ' + await r.text()); } }, 'Test it') : null) : null);
  $('data').replaceChildren(...(start ? [start] : []), syncCard(), ...(!APP ? [el('div', { className: 'row' }, el('button', { onclick: saveCopy }, 'Save a copy'), wipe)] : [el('p', {}, 'Saved in ', el('code', {}, folder)), el('div', { className: 'row' }, el('button', { onclick: () => api('folder', { method: 'POST' }) }, 'Open folder'),
    ...(l.length ? [pick, btn] : [el('span', {}, 'Backups start on your second day.')]), wipe)]));
}
function drawForm() {
  seg($('w'), () => weight, n => weight = n);
  $('r').replaceChildren(...DN.map((n, i) => { const d = (i + 1) % 7; return el('button', { type: 'button', 'aria-pressed': reps.includes(d), 'aria-label': n, onclick: () => { reps = reps.includes(d) ? reps.filter(x => x !== d) : [...reps, d]; drawForm(); } }, n); }));
}
$('add').onsubmit = e => {
  e.preventDefault(); const v = $('t').value.trim(); if (!v || !S) return $('t').focus();
  const land = reps.length && sel >= today && !reps.includes(C.date(sel).getDay()), old = reps.length && sel < today;
  act(() => C.add(S, sel, v, weight, reps, today)); $('t').value = ''; if (old) toast('Added to this day, and repeating from today on. The days in between are not changed.'); if (land) toast('Repeat added. It starts on the next day you picked.');
  reps = []; drawForm(); $('t').focus();
};
const step = n => { const [y, m] = view.split('-').map(Number); view = C.key(new Date(y, m - 1 + n, 1, 12)).slice(0, 7); draw(); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('today').onclick = () => go(today);
$('menu').onclick = () => { const h = $('data').hidden = !$('data').hidden; $('menu').setAttribute('aria-expanded', !h); if (!h) drawData(); };
document.onkeydown = e => {
  if (!S || e.target.closest('input,select,form') || e.ctrlKey || e.altKey || e.metaKey) return;
  const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (n) { e.preventDefault(); go(C.shift(sel, n)); } else if (e.key === 'n') { e.preventDefault(); $('t').focus(); } else if (e.key === 't') go(today);
};
$('dow').replaceChildren(...DN.map(n => el('span', {}, n)));
function tick() { const k = now(); if (k === today || !S) return; const f = sel === today; today = k; C.sync(S, today); if (f) go(today); else draw(); save(); }
setInterval(tick, 30000); addEventListener('focus', tick);

// ---- syncing ----
let syncing = false, newAcc = false;
function saveCopy() {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })), download: `day-score-${today}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function syncText() {
  const i = Sync.info(); if (!i) return '';
  return i.note || (i.busy ? 'Syncing...' : i.at ? 'Synced at ' + new Date(i.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Not synced yet');
}
function syncCard() {
  const i = Sync.info(), box = el('div', { className: 'set', id: 'sync' });
  if (i && !i.expired) { box.append(el('p', {}, 'Syncing as ' + i.email + '. ', el('span', { id: 'syncat' }, syncText())), el('div', { className: 'row' }, el('button', { onclick: () => Sync.run() }, 'Sync now'), el('button', { onclick: async () => { await Sync.leave(); drawData(); toast('Signed out. Everything stays on this device.'); } }, 'Sign out'))); return box; }
  const mail = el('input', { type: 'email', autocomplete: 'username', required: true, placeholder: 'Email', 'aria-label': 'Email', value: i ? i.email : '' }), pw = el('input', { type: 'password', autocomplete: newAcc ? 'new-password' : 'current-password', required: true, placeholder: 'Sync password', 'aria-label': 'Sync password' });
  const pw2 = newAcc ? el('input', { type: 'password', autocomplete: 'new-password', required: true, placeholder: 'Same password again', 'aria-label': 'Same password again' }) : null, msg = el('p', { className: 'note', role: 'alert' }), go = el('button', { className: 'go' }, newAcc ? 'Create account' : 'Sign in');
  box.append(el('strong', {}, i ? 'Please sign in again' : 'Sync your phone and PCs'), el('form', { onsubmit: async e => {
    e.preventDefault(); if (syncing) return;
    if (newAcc && pw.value.length < 14) return msg.textContent = 'Use at least 14 characters. Four or five random words work well.';
    if (newAcc && pw.value !== pw2.value) return msg.textContent = 'The two passwords are not the same.';
    syncing = true; go.disabled = true; msg.textContent = 'Working on it, this takes a few seconds.';
    try { await Sync.connect(mail.value, pw.value, newAcc); newAcc = false; syncing = false; document.activeElement.blur(); drawData(); toast('This device is syncing'); } catch (x) { msg.textContent = x.message; }
    syncing = false; go.disabled = false;
  } }, el('div', { className: 'row' }, mail), el('div', { className: 'row' }, pw), pw2 ? el('div', { className: 'row' }, pw2) : null, el('div', { className: 'row' }, go, el('button', { type: 'button', onclick: () => { newAcc = !newAcc; drawData(); } }, newAcc ? 'I have an account' : 'Create an account')), msg),
    el('p', { className: 'note' }, newAcc ? 'This password also encrypts your log. Nobody can reset it, so keep it in a password manager.' : 'Your log is encrypted on this device before it is sent.'));
  return box;
}
Sync.data = () => S;
Sync.busy = () => {
  const f = document.activeElement; if (saving || editing || drinkForm || (undo && !$('toast').hidden)) return true;
  return !!f && f.matches('input:not([type=checkbox]),select') && !f.closest('#sync') && (f.type !== 'text' || f.value !== '' || !!f.closest('#track'));
};
Sync.changed = async () => { C.sync(S, today); draw(); await save(); };
Sync.status = () => {
  const i = Sync.info(), t = $('syncat'); if (t) t.textContent = syncText();
  if (i && i.expired && !$('data').hidden && !syncing && !$('sync').querySelector('form')) drawData();
  document.body.classList.toggle('signin', !!(i && i.expired));
};

// ---- phone: one section at a time ----
let part = 'day';
function show(p) {
  part = p; document.body.dataset.part = p; if (p === 'stats') mode = 'stats'; else if (p === 'cal' && mode === 'stats') mode = 'score';
  if (matchMedia('(max-width:900px)').matches) { $('data').hidden = p !== 'set'; scrollTo(0, 0); if (p === 'set') drawData(); }
  $('tabbar').replaceChildren(...Object.entries({ day: 'Day', cal: 'Calendar', stats: 'Stats', set: 'Settings' }).map(([k, n]) => el('button', { 'aria-current': k === p ? 'page' : 'false', onclick: () => { if (k === 'day' && part === 'day') go(today); show(k); draw(); } }, n)));
}
$('dprev').onclick = () => go(C.shift(sel, -1)); $('dnext').onclick = () => go(C.shift(sel, 1));
if (APP) new EventSource('/api/alive');
else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
show('day'); drawForm(); load().then(() => Sync.start());
