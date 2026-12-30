const C=require('./ui/core.js'),A=require('assert'),T='2026-12-30';
const get=(s,k)=>(s.days[k]||[]);
let s=C.empty();
C.add(s,T,'gym',3,[],T);C.add(s,T,'read',1,[],T);C.add(s,T,'mail',1,[],T);C.add(s,T,'big',5,[],T);
for(const t of get(s,T).slice(0,3))C.toggle(s,T,t,T);
A.equal(C.score(get(s,T)).pct,50);
C.sync(s,'2027-01-02');C.sync(s,'2027-01-02');
A.equal(get(s,'2027-01-02').length,1);A.equal(C.gap(get(s,'2027-01-02')[0].first,'2027-01-02'),3);A.equal(C.score(get(s,T)).pct,50);
// ticking or unticking a past day never touches another day
const big=get(s,T)[3],snap=()=>JSON.stringify(Object.entries(s.days).filter(([k])=>k!==T)),was=snap();C.toggle(s,T,big,'2027-01-02');A.equal(snap(),was);A.deepEqual(C.openCopies(s,big,'2027-01-02'),['2027-01-02']);C.toggle(s,T,big,'2027-01-02');A.equal(snap(),was);
{const c=JSON.parse(JSON.stringify(s)),b=c.days[T][3];C.toggle(c,T,b,'2027-01-02');C.clearCopies(c,b,'2027-01-02');C.sync(c,'2027-01-03');A.equal(get(c,'2027-01-02').length,0);A.equal(get(c,'2027-01-03').length,0);}
// deleting stops the carry but history keeps the miss
C.remove(s,'2027-01-02',get(s,'2027-01-02')[0],'2027-01-02');C.sync(s,'2027-01-05');A.equal(get(s,'2027-01-05').length,0);A.equal(C.score(get(s,T)).pct,50);
// moving to a future day: nothing carried until that day has passed
s=C.empty();C.add(s,T,'x',5,[],T);C.edit(s,T,get(s,T)[0],'x2',3,'2027-01-04',T);C.sync(s,'2027-01-03');A.equal(get(s,'2027-01-03').length,0);C.sync(s,'2027-01-06');A.equal(get(s,'2027-01-06')[0].title,'x2');
// repeats fill closed days, never carry, are not duplicated, stop on request
s=C.empty();C.add(s,T,'gym',3,[1,2,4,5],T);A.equal(get(s,T).length,0);A.equal(C.upcoming(s,'2026-12-31').length,1);
C.sync(s,'2027-01-05');C.sync(s,'2027-01-05');A.deepEqual(Object.keys(s.days).filter(k=>s.days[k].length).sort(),['2026-12-31','2027-01-01','2027-01-04','2027-01-05']);
A.equal(C.slipping(s,'2027-01','2027-01-05')[0].times,2);
C.remove(s,'2027-01-05',get(s,'2027-01-05')[0],'2027-01-05','on');C.sync(s,'2027-02-01');A.equal(Object.values(s.days).flat().length,3);
// delete scopes on a daily repeat
const D=[0,1,2,3,4,5,6],mk=()=>{const s=C.empty();C.add(s,'2027-01-01','d',1,D,'2027-01-01');C.add(s,'2027-01-01','other',1,D,'2027-01-01');C.sync(s,'2027-01-05');return s},on=s=>Object.keys(s.days).filter(k=>s.days[k].some(t=>t.title==='d')).map(k=>+k.slice(8)).sort((a,b)=>a-b);
const G=(s,k)=>get(s,k)[0],t5='2027-01-05';
s=mk();C.remove(s,'2027-01-03',G(s,'2027-01-03'),t5,'day');C.sync(s,'2027-01-06');A.deepEqual(on(s),[1,2,4,5,6]);
s=mk();C.remove(s,'2027-01-03',G(s,'2027-01-03'),t5,'on');C.sync(s,'2027-01-08');A.deepEqual(on(s),[1,2]);
s=mk();C.remove(s,'2027-01-03',G(s,'2027-01-03'),t5,'all');C.sync(s,'2027-01-08');A.deepEqual(on(s),[]);A.equal(get(s,'2027-01-08').length,1);
s=mk();C.remove(s,'2027-01-07',C.upcoming(s,'2027-01-07')[0],t5,'day');A.equal(C.upcoming(s,'2027-01-07').length,1);C.sync(s,'2027-01-08');A.deepEqual(on(s),[1,2,3,4,5,6,8]);
s=mk();C.remove(s,'2027-01-07',C.upcoming(s,'2027-01-07')[0],t5,'on');A.equal(C.upcoming(s,'2027-01-06').length,2);A.equal(C.upcoming(s,'2027-01-09').length,1);C.sync(s,'2027-01-09');A.deepEqual(on(s),[1,2,3,4,5,6]);A.equal(s.repeats.length,1);
s=C.empty();C.add(s,'2027-01-01','o',5,[],'2027-01-01');C.sync(s,'2027-01-03');C.remove(s,'2027-01-03',G(s,'2027-01-03'),'2027-01-03','all');C.sync(s,'2027-01-04');A.equal(Object.values(s.days).flat().length,0);
// adding to a past day changes only that day (a repeat also starts today)
s=C.empty();C.add(s,'2027-01-01','old',5,[],t5);A.deepEqual(Object.keys(s.days),['2027-01-01']);C.toggle(s,'2027-01-01',G(s,'2027-01-01'),t5);C.toggle(s,'2027-01-01',G(s,'2027-01-01'),t5);A.deepEqual(Object.keys(s.days),['2027-01-01']);
C.add(s,'2027-01-02','r',5,D,t5);A.deepEqual(Object.keys(s.days).sort(),['2027-01-01','2027-01-02',t5]);
// ticking one repeat leaves every other day's score alone
s=mk();C.toggle(s,'2027-01-03',G(s,'2027-01-03'),t5);A.deepEqual(['01','02','03','04','05'].map(d=>C.dayScore(s,'2027-01-'+d).pct),[0,0,50,0,0]);
// drinking and training in the score
s=C.empty();s.since='2027-01-01';A.equal(C.dayScore(s,'2027-01-01'),null);
C.setPlan(s,'2027-01-04',1,'gym');C.setPlan(s,'2027-01-04',2,'bjj');A.deepEqual(C.missing(s,'2027-01-04'),['gym']);A.deepEqual(C.planned(s,'2026-12-28'),[]);
C.log(s,'2027-01-04').training=[{id:'1',type:'gym',min:60}];C.log(s,'2027-01-04').drinks=[{id:'a',what:'Beer',n:3,why:'Bar'},{id:'b',what:'Wine',n:1,why:'bar'}];A.equal(C.dayScore(s,'2027-01-04').pct,50);
C.setPlan(s,'2027-01-11',1,'gym');A.deepEqual(C.planned(s,'2027-01-04'),['gym']);A.deepEqual(C.planned(s,'2027-01-11'),[]);A.deepEqual(C.planned(s,'2027-01-12'),['bjj']);
for(const d of ['01','02','05','06','08'])C.log(s,'2027-01-'+d).dry=true;
const q=C.drinkStats(s,'2027-01-09');A.deepEqual([q.streak,q.longest,q.dry,q.drank,q.total,q.open,q.last,q.why.length,q.why[0].n,q.dow[0]],[3,3,5,1,4,2,'2027-01-04',1,1,1]);
const mo=C.month(s,'2027-01','2027-01-09');A.deepEqual([mo.dry,mo.drank,mo.drinks,mo.gym,mo.bjj,mo.min,mo.missed],[5,1,4,1,0,60,1]);A.equal(C.slipping(s,'2027-01','2027-01-09')[0].title,'BJJ session');A.deepEqual(C.week(s,'2027-01-05'),{done:1,planned:2});
// healthy eating
s=C.empty();C.log(s,T).food=[{id:'1',text:'Kebab'},{id:'2',text:'x'}];A.equal(C.dayScore(s,T),null);
C.log(s,T).food=[{text:'Kebab',good:false},{text:'Eggs',good:true},{text:'Rice',good:true},{text:'?'}];A.equal(C.health(s,T),4);A.equal(C.dayScore(s,T).pct,80);
s.log[T].food[1].good=s.log[T].food[2].good=false;A.equal(C.health(s,T),1);s.log[T].health=3;A.equal(C.health(s,T),3);C.add(s,T,'a',5,[],T);A.deepEqual([C.dayScore(s,T).got,C.dayScore(s,T).all,C.openPoints(s,T)],[3,10,5]);A.equal(C.foodStats(s,T).length,3);A.deepEqual([C.month(s,'2026-12',T).rated,C.month(s,'2026-12',T).health],[1,3]);
// daily habits
s=C.empty();C.addHabit(s,'Stretch','2027-01-02');const hb=s.habits[0];A.equal(C.dayScore(s,'2027-01-01'),null);A.equal(C.dayScore(s,'2027-01-02').pct,0);
C.tickHabit(s,'2027-01-02',hb);A.deepEqual(['02','03'].map(d=>C.dayScore(s,'2027-01-'+d).pct),[100,0]);A.equal(C.slipping(s,'2027-01','2027-01-05')[0].times,2);
C.stopHabit(s,hb,'2027-01-05');A.equal(C.dayScore(s,'2027-01-05'),null);A.equal(C.dayScore(s,'2027-01-02').pct,100);
// sleep
s=C.empty();const sl=(d,bed,wake,q)=>C.log(s,'2027-01-'+d).sleep={bed,wake,q};
sl('02','23:30','07:15',4);sl('03','01:00','08:00',2);sl('04','22:00',undefined,5);C.log(s,'2027-01-01').dry=true;C.log(s,'2027-01-02').drinks=[{n:2}];
A.deepEqual(['02','03','04','05'].map(d=>C.slept(s,'2027-01-'+d)),[465,420,null,null]);
const z=C.sleepStats(s,'2027-01-01','2027-01-31');A.deepEqual([z.n,z.min,z.rated,z.q,z.dry.q,z.drank.q],[2,885,3,11,4,2]);C.log(s,'2027-01-02').drinks=[];A.equal(C.dayScore(s,'2027-01-02'),null);
// practice days before the official start
s=C.empty();s.since='2027-01-01';s.start='2027-01-04';C.addHabit(s,'Stretch','2027-01-01');C.setPlan(s,'2027-01-01',5,'gym');C.log(s,'2027-01-02').dry=true;C.log(s,'2027-01-03').drinks=[{n:2}];C.log(s,'2027-01-04').dry=true;C.log(s,'2027-01-02').health=2;
A.deepEqual(['01','02','03','04'].map(d=>C.dayScore(s,'2027-01-'+d)&&C.dayScore(s,'2027-01-'+d).pct),[null,null,null,63]);
{const q=C.drinkStats(s,'2027-01-05'),m=C.month(s,'2027-01','2027-01-05');A.deepEqual([q.dry,q.drank,q.streak,q.total,q.open,m.dry,m.drinks,m.missed,m.rated],[1,0,1,2,0,1,2,0,0]);A.deepEqual(C.slipping(s,'2027-01','2027-01-05').map(x=>x.times),[1]);}
A.equal(C.gap('2027-03-27','2027-03-29'),2);console.log('core ok');
