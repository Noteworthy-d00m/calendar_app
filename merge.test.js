const C = require('./ui/core.js'), M = require('./ui/merge.js'), V = require('./ui/vault.js'), A = require('assert');
const J = x => JSON.parse(JSON.stringify(x)), T = '2027-01-05';
// a pretend server and two devices
const server = {}, mk = () => ({ s: { ...C.empty(), habits: [], since: '2027-01-04', start: '2027-01-04' }, base: {} });
const sync = d => { const ch = M.pull(d.s, d.base, J(server)); if (ch) C.sync(d.s, T); const out = M.changes(d.s, d.base); for (const k in out) { server[k] = JSON.parse(out[k]); d.base[k] = out[k]; } return ch; };
const same = (a, b) => A.deepEqual(M.flatten(a.s), M.flatten(b.s));
const pc = mk(), ph = mk(), log = (d, k) => C.log(d.s, k);
A.deepEqual(M.changes(pc.s, M.flatten(pc.s)), {});
// different things on the same day, both survive
log(pc, T).food = [{ id: 'f1', meal: 'lunch', text: 'Rice', good: true }]; log(ph, T).training = [{ id: 't1', type: 'bjj' }]; log(ph, T).dry = true;
sync(pc); sync(ph); sync(pc); same(pc, ph); A.equal(log(pc, T).training.length, 1); A.equal(log(ph, T).food.length, 1); A.equal(log(pc, T).dry, true);
A.deepEqual(M.changes(pc.s, pc.base), {}); A.equal(sync(pc), false);
// unticking and removing travel too
delete log(ph, T).dry; log(ph, T).food = []; sync(ph); sync(pc); same(pc, ph); A.equal(log(pc, T).dry, undefined); A.equal(log(pc, T).food.length, 0);
// an edit here beats an older removal there, and an edit is not lost
log(pc, T).training[0].min = 60; log(ph, T).training = []; sync(ph); sync(pc); sync(ph); same(pc, ph); A.equal(log(ph, T).training[0].min, 60);
// both devices make the same repeats and carried tasks on their own: no doubles
C.add(pc.s, '2027-01-04', 'Old', 3, [], '2027-01-04'); C.add(pc.s, '2027-01-04', 'Daily', 1, [0, 1, 2, 3, 4, 5, 6], '2027-01-04'); sync(pc); sync(ph);
C.sync(pc.s, '2027-01-06'); C.sync(ph.s, '2027-01-06'); sync(pc); sync(ph); sync(pc); same(pc, ph);
A.deepEqual(pc.s.days['2027-01-06'].map(t => t.title).sort(), ['Daily', 'Old']);
// finished on one device while the other, offline, carried it on
{ const a = mk(), b = mk(), sv = {}; const sy = (d, t) => { if (M.pull(d.s, d.base, J(sv))) C.sync(d.s, t); const o = M.changes(d.s, d.base); for (const k in o) { sv[k] = JSON.parse(o[k]); d.base[k] = o[k]; } };
  C.add(a.s, '2027-01-04', 'Tax', 3, [], '2027-01-04'); sy(a, '2027-01-04'); sy(b, '2027-01-04'); C.toggle(a.s, '2027-01-04', a.s.days['2027-01-04'][0], '2027-01-04'); C.sync(b.s, '2027-01-05'); A.equal(b.s.days['2027-01-05'].length, 1);
  sy(a, '2027-01-04'); sy(b, '2027-01-05'); sy(a, '2027-01-05'); same(a, b); A.equal((a.s.days['2027-01-05'] || []).length, 0); }
// deleted on one device, untouched automatic copy on the other: stays deleted
C.sync(pc.s, '2027-01-07'); C.sync(ph.s, '2027-01-07'); const t = pc.s.days['2027-01-07'].find(x => x.title === 'Daily'); C.remove(pc.s, '2027-01-07', t, '2027-01-07', 'day'); sync(pc); sync(ph); sync(pc); same(pc, ph); A.equal(ph.s.days['2027-01-07'].filter(x => x.title === 'Daily').length, 0);
// a new, empty device gets everything and deletes nothing
const nw = mk(), before = J(server); sync(nw); same(nw, pc); A.deepEqual(server, before);
// hostile names are ignored
M.apply(nw.s, 'log/2027-01-05/habits/__proto__', true); M.apply(nw.s, 'day/__proto__/x', { id: 'x' }); A.equal({}.x, undefined);
(async () => {
  const a = await V.open('Me@x.com ', 'correct horse battery', 1000), b = await V.open('me@x.com', 'correct horse battery', 1000), c = await V.open('me@x.com', 'wrong horse battery!', 1000);
  A.equal(a.login, b.login); A.notEqual(a.login, c.login); A.ok(a.login.length < 72);
  const r = await V.lock(a, 'log/2027-01-05/drinks/q', '{"what":"Rakia ë"}'); A.ok(!Buffer.from(r.data, 'base64').toString('latin1').includes('Rakia')); A.equal(r.id.length, 64);
  A.deepEqual(await V.unlock(b, r), ['log/2027-01-05/drinks/q', { what: 'Rakia ë' }]); await A.rejects(V.unlock(c, r)); await A.rejects(V.unlock(b, { ...r, id: 'x' + r.id.slice(1) }));
  A.equal((await V.lock(a, 'k', 'true')).data.length, (await V.lock(a, 'k', null)).data.length); A.notEqual((await V.lock(a, 'k', 'true')).data, (await V.lock(a, 'k', 'true')).data);
  console.log('merge and encryption ok');
})();
