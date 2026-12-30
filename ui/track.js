// Training, no-booze and food parts of the day panel, plus the Stats view.
const TY = { gym: 'Gym', bjj: 'BJJ' }, MEALS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hm = m => { m = Math.round(m); return `${Math.floor(m / 60)}h` + (m % 60 ? ` ${m % 60}m` : ''); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let drinkForm = false, planOpen = false, habitEdit = false, openSession = null, foodText = '', meal = null;
function resetTrack() { drinkForm = false; openSession = null; foodText = ''; }
function icon(n) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#i-' + n); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); s.append(u); return s;
}
function drop(msg, f) { const b = JSON.stringify(S); act(f); toast(msg, b); }
const xBtn = (label, f) => el('button', { type: 'button', className: 'q', 'aria-label': 'Remove ' + label, onclick: f }, 'Remove');
const used = (get) => [...new Set(Object.keys(S.log).sort().reverse().flatMap(k => get(S.log[k])).filter(Boolean))].slice(0, 60);
const datalist = (id, l) => el('datalist', { id }, ...l.map(v => el('option', { value: v })));

function drawTrack() {
  $('track').replaceChildren(...(sel > today ? [trainingCard()] : [drinkCard(), habitCard(), sleepCard(), trainingCard(), foodCard()]));
}

function drinkCard() {
  const l = C.log(S, sel), list = l.drinks || [], st = C.drinkStats(S, today);
  if (drinkForm) return drinkEntry();
  if (list.length) return el('section', { className: 'booze drank' }, el('div', { className: 'top' }, icon('glass'), el('div', {}, el('strong', {}, plural(C.count(S, sel), 'drink')), el('small', {}, 'The rest of the day still counts.')), el('button', { className: 'q', onclick: () => drop('Drinks cleared', () => { delete l.drinks; }) }, 'Clear')),
    el('ul', {}, ...list.map(d => el('li', {}, el('span', {}, `${d.n} × ${d.what}`, d.why ? el('small', {}, d.why) : null), xBtn(d.what, () => drop('Drink removed', () => { l.drinks = list.filter(x => x !== d); }))))),
    el('button', { onclick: () => { drinkForm = true; drawTrack(); focusDrink(); } }, 'Add another'));
  if (l.dry) return el('section', { className: 'booze dry' }, el('button', { className: 'top', role: 'checkbox', 'aria-checked': true, title: 'Tap again to unselect', onclick: () => act(() => { delete l.dry; }) }, icon('dry'), el('div', {}, el('strong', {}, sel === today ? 'No drinks today' : 'No drinks this day'), el('small', {}, C.practice(S, sel) ? 'Practice day, not in your streak yet' : `${plural(st.streak, 'dry day')} since your last drink`)), tickMark(true)));
  return el('section', { className: 'booze' }, el('button', { className: 'big', onclick: () => act(() => { l.dry = true; }) }, icon('dry'), sel === today ? "I didn't drink today" : "I didn't drink this day"),
    el('button', { className: 'q', onclick: () => { drinkForm = true; drawTrack(); focusDrink(); } }, 'I had a drink'));
}
const focusDrink = () => { const i = document.querySelector('#dwhat'); if (i) i.focus(); };
function drinkEntry() {
  const what = el('input', { id: 'dwhat', maxLength: 80, placeholder: 'What was it?', 'aria-label': 'Drink' }), n = el('input', { type: 'number', min: 1, max: 99, value: 1, 'aria-label': 'How many' }), why = el('input', { maxLength: 200, placeholder: 'Where or why (optional)', 'aria-label': 'Where or why' });
  what.setAttribute('list', 'dl-what'); why.setAttribute('list', 'dl-why');
  const close = () => { drinkForm = false; drawTrack(); };
  return el('form', { className: 'booze', onkeydown: e => { if (e.key === 'Escape') close(); }, onsubmit: e => {
    e.preventDefault(); const w = what.value.trim(); if (!w) return what.focus();
    drinkForm = false; act(() => { const l = C.log(S, sel); delete l.dry; (l.drinks = l.drinks || []).push({ id: uid(), what: w, n: Math.min(99, Math.max(1, Math.round(+n.value) || 1)), why: why.value.trim() }); });
  } }, el('div', { className: 'chips' }, ...['Beer', 'Wine', 'Spirits', 'Cocktail'].map(x => el('button', { type: 'button', onclick: () => { what.value = x; n.focus(); n.select(); } }, x))),
    el('div', { className: 'row' }, what, n), el('div', { className: 'row' }, why),
    el('div', { className: 'row' }, el('button', { className: 'go' }, 'Save'), el('button', { type: 'button', onclick: close }, 'Cancel')),
    datalist('dl-what', used(l => (l.drinks || []).map(d => d.what))), datalist('dl-why', used(l => (l.drinks || []).map(d => d.why))));
}

const tickMark = on => el('span', { className: 'tick' + (on ? ' on' : '') }, on ? icon('tick') : '');
function habitCard() {
  const l = C.habits(S, sel), name = el('input', { maxLength: 80, placeholder: 'New daily habit', 'aria-label': 'New daily habit' });
  return el('section', {}, el('div', { className: 'hd' }, el('h3', {}, 'Every day'), el('button', { className: 'q', 'aria-expanded': habitEdit, onclick: () => { habitEdit = !habitEdit; drawTrack(); } }, habitEdit ? 'Close' : 'Edit list')),
    l.length ? null : el('p', { className: 'note' }, 'No daily habits on this day.'),
    ...l.map(h => { const on = C.did(S, sel, h), days = Array.from({ length: 7 }, (_, i) => C.shift(sel, i - 6)).filter(k => k >= h.from);
      return el('div', { className: 'habit' }, el('button', { className: 'hb' + (on ? ' on' : ''), role: 'checkbox', 'aria-checked': on, onclick: () => act(() => C.tickHabit(S, sel, h)) }, tickMark(on), el('span', {}, h.title, el('small', {}, on ? 'Did it' : sel < today ? "Didn't do it" : 'Not yet')),
        el('span', { className: 'wk', title: `${days.filter(k => C.did(S, k, h)).length} of the last ${plural(days.length, 'day')}` }, ...days.map(k => el('i', { className: C.did(S, k, h) ? 'on' : '' })))),
        habitEdit && !h.until ? el('button', { className: 'q', 'aria-label': 'Stop ' + h.title, onclick: () => drop('Habit stopped. Past days are kept.', () => C.stopHabit(S, h, today)) }, 'Stop') : null); }),
    habitEdit ? el('form', { className: 'row', onsubmit: e => { e.preventDefault(); const v = name.value.trim(); if (!v) return name.focus(); act(() => C.addHabit(S, v, today)); } }, name, el('button', { className: 'go' }, 'Add')) : null);
}
function sleepCard() {
  const x = C.peek(S, sel).sleep || {}, out = el('strong'), show = () => { const m = C.slept(S, sel); out.textContent = m ? hm(m) : ''; }; show();
  const put = (key, v) => { const l = C.log(S, sel), n = l.sleep = l.sleep || {}; if (v) n[key] = v; else delete n[key]; if (!Object.keys(n).length) delete l.sleep; };
  // Saving a time must not redraw the panel, or the field loses focus halfway through typing.
  const time = (key, name) => el('label', {}, name, el('input', { type: 'time', value: x[key] || '', onchange: e => { put(key, e.target.value); show(); save(); drawMonth(); } }));
  return el('section', {}, el('div', { className: 'hd' }, el('h3', {}, 'Sleep'), out, Object.keys(x).length ? el('button', { className: 'q', onclick: () => drop('Sleep cleared', () => { delete C.log(S, sel).sleep; }) }, 'Clear') : null), el('div', { className: 'health' }, el('div', { className: 'two' }, time('bed', 'Fell asleep'), time('wake', 'Woke up')),
    el('span', { id: 'sq', className: 'sq' }, 'How well did you sleep?'), pips(x.q, 'sq', n => put('q', x.q === n ? null : n))));
}
function pips(v, by, set) {
  return el('div', { className: 'pips', role: 'radiogroup', 'aria-labelledby': by }, ...[1, 2, 3, 4, 5].map(n => el('button', { type: 'button', role: 'radio', 'aria-checked': v === n, 'aria-label': n + ' out of 5', className: v >= n ? 'on' + (v >= 4 ? ' hot' : '') : '', style: v >= n ? 'background:' + heat((v - 1) * 25) : '', onclick: () => act(() => set(n)) }, String(n))));
}
function trainingCard() {
  const ses = C.sessions(S, sel), miss = C.missing(S, sel), future = sel > today;
  const log = t => { const x = { id: uid(), type: t }; openSession = x.id; act(() => { const l = C.log(S, sel); (l.training = l.training || []).push(x); }); };
  return el('section', {}, el('div', { className: 'hd' }, el('h3', {}, 'Training'), el('button', { className: 'q', 'aria-expanded': planOpen, onclick: () => { planOpen = !planOpen; drawTrack(); } }, planOpen ? 'Close plan' : 'Weekly plan')),
    planOpen ? planEditor() : null,
    future ? el('p', { className: 'note' }, C.planned(S, sel).length ? 'Planned: ' + C.planned(S, sel).map(t => TY[t]).join(' and ') : 'No training planned.')
      : el('div', { className: 'two' }, ...C.TYPES.map(t => { const m = miss.includes(t), x = ses.find(y => y.type === t); return el('button', { className: 'tr ' + t + (m ? ' plan' : '') + (x ? ' did' : ''), 'aria-pressed': !!x, title: x ? 'Tap again to unselect' : '', onclick: () => { if (x) drop(TY[t] + ' unselected', () => { const l = C.log(S, sel); l.training = l.training.filter(y => y.type !== t); }); else log(t); } }, icon(t), el('span', {}, x ? TY[t] + ' done' : 'Did ' + (t === 'gym' ? 'gym' : 'BJJ'), m ? el('small', {}, sel < today ? 'planned, not logged' : 'planned today') : null), tickMark(!!x)); })),
    ses.length ? el('ul', {}, ...ses.map(session)) : null);
}
function session(x) {
  const edit = openSession === x.id, sum = [x.min ? x.min + ' min' : '', x.hard, x.note].filter(Boolean).join(', ');
  const quiet = () => { save(); drawMonth(); }; // typing here must not redraw the panel under the cursor
  const li = el('li', { className: 'ses ' + x.type }, icon(x.type), el('span', {}, TY[x.type], sum && !edit ? el('small', {}, sum) : null),
    el('button', { className: 'q', onclick: () => { openSession = edit ? null : x.id; drawTrack(); } }, edit ? 'Close' : sum ? 'Edit' : 'Add details'),
    xBtn(TY[x.type], () => drop('Session removed', () => { const l = C.log(S, sel); l.training = l.training.filter(y => y !== x); })));
  if (!edit) return li;
  const hard = el('div', { className: 'seg', role: 'radiogroup', 'aria-label': 'How hard' });
  const drawHard = () => hard.replaceChildren(...['easy', 'medium', 'hard'].map(h => el('button', { type: 'button', role: 'radio', 'aria-checked': x.hard === h, onclick: () => { x.hard = x.hard === h ? '' : h; drawHard(); quiet(); } }, h[0].toUpperCase() + h.slice(1)))); drawHard();
  li.append(el('div', { className: 'det' }, el('div', { className: 'row' }, el('input', { type: 'number', min: 0, max: 999, value: x.min || '', placeholder: 'Minutes', 'aria-label': 'Minutes', onchange: e => { x.min = Math.min(999, Math.max(0, Math.round(+e.target.value) || 0)); quiet(); } }), hard),
    el('div', { className: 'row' }, el('input', { value: x.note || '', maxLength: 300, 'aria-label': 'Note', placeholder: x.type === 'gym' ? 'Upper, lower, what you lifted' : 'Techniques, rounds, how it went', onchange: e => { x.note = e.target.value.trim(); quiet(); } }))));
  return li;
}
function planEditor() {
  const now = S.plan[S.plan.length - 1];
  return el('div', { className: 'planbox' }, el('p', { className: 'note' }, 'Applies from today on. A planned session you skip costs 5 points.'),
    ...C.TYPES.map(t => el('div', { className: 'row' }, el('span', {}, TY[t]), el('div', { className: 'days' }, ...DN.map((n, i) => { const d = (i + 1) % 7, on = !!now && (now.days[d] || []).includes(t); return el('button', { 'aria-pressed': on, 'aria-label': `${TY[t]} on ${n}`, onclick: () => act(() => C.setPlan(S, today, d, t)) }, n); })))));
}

const lastMark = t => { // how this food was marked the last time
  for (const k of Object.keys(S.log).sort().reverse()) for (const f of S.log[k].food || []) if (typeof f.good === 'boolean' && f.text.toLowerCase() === t.toLowerCase()) return f.good;
};
function healthMeter() {
  const l = C.peek(S, sel), v = C.health(S, sel), own = l.health;
  return el('div', { className: 'health' }, el('div', { className: 'hd' }, el('span', { id: 'hq' }, sel === today ? 'How healthy was today?' : 'How healthy was this day?'), el('strong', {}, v ? v + ' out of 5' : 'Not rated')),
    pips(v, 'hq', n => { const x = C.log(S, sel); if (v !== n) x.health = n; else if (C.autoHealth(S, sel)) x.health = 0; else delete x.health; }),
    el('small', {}, own === 0 ? 'Not rated. ' : own ? 'Your own rating. ' : v ? 'Worked out from your foods. Tap a number to set it yourself.' : 'Mark your foods, or tap a number.',
      own !== undefined ? el('button', { type: 'button', className: 'link', onclick: () => act(() => { delete C.log(S, sel).health; }) }, C.autoHealth(S, sel) ? 'Use my food marks instead' : 'Clear it') : null));
}
function foodCard() {
  const food = C.peek(S, sel).food || [], h = new Date().getHours(), m = meal || (h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner');
  const inp = el('input', { id: 'food', maxLength: 300, value: foodText, placeholder: 'What did you eat?', 'aria-label': 'Food', oninput: e => { foodText = e.target.value; } });
  inp.setAttribute('list', 'dl-food');
  const add = good => {
    const v = inp.value.trim(); if (!v) return inp.focus(); foodText = '';
    const x = { id: uid(), meal: m, text: v }; if (good === undefined) good = lastMark(v); if (good !== undefined) x.good = good;
    act(() => { const l = C.log(S, sel); (l.food = l.food || []).push(x); }); $('food').focus();
  };
  const mark = (f, g) => el('button', { type: 'button', className: 'mk ' + (f.good === g ? (g ? 'good' : 'bad') : ''), 'aria-pressed': f.good === g, 'aria-label': `${f.text}: ${g ? 'good' : 'not good'}`, onclick: () => act(() => { if (f.good === g) delete f.good; else f.good = g; }) }, g ? 'Good' : 'Not good');
  return el('section', {}, el('h3', {}, 'Food'), healthMeter(), el('form', { autocomplete: 'off', onsubmit: e => { e.preventDefault(); add(); } },
    el('div', { className: 'seg', role: 'radiogroup', 'aria-label': 'Meal' }, ...Object.entries(MEALS).map(([k, n]) => el('button', { type: 'button', role: 'radio', 'aria-checked': k === m, onclick: () => { meal = k; drawTrack(); $('food').focus(); } }, n))),
    el('div', { className: 'row' }, inp), el('div', { className: 'row addf' }, el('button', { type: 'button', className: 'good', onclick: () => add(true) }, 'Add as good'), el('button', { type: 'button', className: 'bad', onclick: () => add(false) }, 'Add as not good')),
    datalist('dl-food', used(l => (l.food || []).map(f => f.text)))),
    ...Object.keys(MEALS).filter(k => food.some(f => f.meal === k)).map(k => el('div', { className: 'meal' }, el('h4', {}, MEALS[k]), el('ul', {}, ...food.filter(f => f.meal === k).map(f => el('li', {}, el('span', {}, f.text), mark(f, true), mark(f, false), el('button', { type: 'button', className: 'q x', 'aria-label': 'Remove ' + f.text, title: 'Remove', onclick: () => drop('Food removed', () => { const l = C.log(S, sel); l.food = l.food.filter(x => x !== f); }) }, '×')))))));
}

function bars(rows, series, top) { // rows: [label, ...values]
  const max = top || Math.max(1, ...rows.map(r => r.slice(1).reduce((a, b) => a + b, 0)));
  return el('div', { className: 'bars' }, ...rows.map(r => { const sum = r.slice(1).reduce((a, b) => a + b, 0), tip = r[0] + ': ' + series.map((s, i) => `${r[i + 1]} ${s[1]}`).join(', ');
    return el('div', { className: 'col', title: tip }, el('span', { className: 'v' }, sum || ''), el('div', { className: 'stack', style: `height:${sum / max * 110}px` }, ...series.map((s, i) => r[i + 1] ? el('i', { style: `flex:${r[i + 1]};background:var(--${s[0]})` }) : null)), el('span', { className: 'l' }, r[0])); }));
}
function drawStats() {
  const d = C.drinkStats(S, today), bad = C.foodStats(S, today), sl = C.sleepStats(S, today.slice(0, 8) + '01', today), all = C.sleepStats(S, '0', today), avgq = o => { const n = o.rated === undefined ? o.n : o.rated; return n ? `${(o.q / n).toFixed(1)} of 5` : 'no ratings'; }, w = C.week(S, today), months = Array.from({ length: 6 }, (_, i) => { const [y, m] = today.split('-').map(Number); return C.key(new Date(y, m - 6 + i, 1, 12)).slice(0, 7); });
  const M = months.map(m => [fmt(m + '-01', { month: 'short' }), C.month(S, m, today)]), cur = M[5][1], logged = d.dry + d.drank;
  const fact = (v, n) => el('div', {}, el('dt', {}, n), el('dd', {}, v)), hrs = cur.min ? (cur.min / 60).toFixed(1).replace('.0', '') + ' h' : 'no times yet';
  $('stats').replaceChildren(
    el('section', {}, el('div', { className: 'hero' }, icon('dry'), el('div', {}, el('strong', {}, plural(d.streak, 'dry day')), el('p', {}, d.last ? 'since your last drink on ' + fmt(d.last, { day: 'numeric', month: 'long', year: 'numeric' }) : 'and no drinks logged so far'))),
      el('dl', {}, fact(plural(d.longest, 'day'), 'Longest dry run'), fact(logged ? `${d.dry} of ${logged} days` : 'none yet', 'Dry, out of days logged'), fact(cur.drinks, 'Drinks this month'), fact(d.open, 'Days not logged'))),
    el('div', { className: 'charts' },
      el('section', {}, el('h2', {}, 'Drinks per month'), bars(M.map(([n, m]) => [n, m.drinks]), [['drank', 'drinks']])),
      el('section', {}, el('h2', {}, 'Which days you drink'), bars(DN.map((n, i) => [n, d.dow[i]]), [['drank', 'days with a drink']]))),
    el('div', { className: 'charts' },
      el('section', {}, el('h2', {}, 'Training per month'), bars(M.map(([n, m]) => [n, m.gym, m.bjj]), [['gym', 'gym'], ['bjj', 'BJJ']]), el('div', { className: 'keys' }, el('b', { style: 'background:var(--gym)' }), 'Gym', el('b', { style: 'background:var(--bjj)' }), 'BJJ')),
      el('section', {}, el('h2', {}, 'Training now'), el('dl', { className: 'tall' }, fact(w.planned ? `${w.done} of ${w.planned}` : w.done, 'Sessions this week'), fact(cur.gym + cur.bjj, 'Sessions this month'), fact(hrs, 'Time this month'), fact(cur.missed, 'Planned but missed this month')))),
    el('div', { className: 'charts' },
      el('section', {}, el('h2', {}, 'Healthy eating, monthly average out of 5'), bars(M.map(([n, m]) => [n, m.rated ? Math.round(m.health / m.rated * 10) / 10 : 0]), [['soft', 'out of 5']], 5)),
      el('section', {}, el('h2', {}, 'Not good, most often'), bad.length ? el('ul', { className: 'plain' }, ...bad.slice(0, 5).map(x => el('li', {}, el('span', {}, x.name), el('small', {}, plural(x.n, 'time'))))) : el('p', { className: 'note' }, 'Foods you mark as not good are counted here.'))),
    el('div', { className: 'charts' },
      el('section', {}, el('h2', {}, 'Average hours of sleep'), bars(months.map((m, i) => { const z = C.sleepStats(S, m + '-01', m + '-31'); return [M[i][0], z.n ? Math.round(z.min / z.n / 6) / 10 : 0]; }), [['soft', 'hours a night']])),
      el('section', {}, el('h2', {}, 'How well you sleep'), el('dl', { className: 'tall' }, fact(avgq(sl), 'This month'), fact(avgq(all), 'All time'), fact(avgq(all.dry), 'Night after a dry day'), fact(avgq(all.drank), 'Night after drinking')))),
    el('section', {}, el('h2', {}, 'Every day, this month'), el('ul', { className: 'plain' }, ...(S.habits || []).filter(h => !h.until || h.until > today.slice(0, 7)).map(h => {
      const ks = Array.from({ length: +today.slice(8) }, (_, i) => today.slice(0, 8) + String(i + 1).padStart(2, '0')).filter(k => !C.practice(S, k) && C.habits(S, k).includes(h) && (k < today || C.did(S, k, h)));
      return el('li', {}, el('span', {}, h.title), el('small', {}, ks.length ? `done ${ks.filter(k => C.did(S, k, h)).length} of ${plural(ks.length, 'day')}` : 'nothing to count yet')); }))),
    el('div', { className: 'charts' },
      el('section', {}, el('h2', {}, 'Where and why'), d.why.length ? el('ul', { className: 'plain' }, ...d.why.slice(0, 8).map(x => el('li', {}, el('span', {}, x.name), el('small', {}, plural(x.n, 'day'))))) : el('p', { className: 'note' }, 'Fill in "where or why" when you log a drink and the most common ones show here.')),
      el('section', {}, el('h2', {}, 'Every drink logged'), d.all.length ? el('ul', { className: 'plain scroll' }, ...d.all.map(x => el('li', {}, el('button', { className: 'q', onclick: () => go(x.k) }, fmt(x.k, { day: 'numeric', month: 'short', year: 'numeric' })), el('span', {}, `${x.n} × ${x.what}`, x.why ? el('small', {}, x.why) : null)))) : el('p', { className: 'note' }, 'None yet. To add past ones, open that day in the calendar and choose "I had a drink".'))));
}
