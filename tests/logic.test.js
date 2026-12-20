const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/foods.js');
require('../js/logic.js');
require('../js/store.js');
const FA = globalThis.FA;

test('mondayKey devuelve el lunes de la semana', () => {
  assert.equal(FA.mondayKey(new Date(2026, 11, 19)), '2026-12-14'); // sábado
  assert.equal(FA.mondayKey(new Date(2026, 11, 14)), '2026-12-14'); // lunes
  assert.equal(FA.mondayKey(new Date(2026, 11, 20)), '2026-12-14'); // domingo
  assert.equal(FA.mondayKey(new Date(2026, 11, 21)), '2026-12-21'); // lunes siguiente
});

test('addDays cruza meses y años', () => {
  assert.equal(FA.addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(FA.addDays('2026-03-01', -1), '2026-02-28');
});

test('la semana nueva replica estructura, pesos y metas con reps vacías', () => {
  const S = FA.defaultState();
  const w1 = FA.ensureWeek(S, '2026-12-07');
  const ex = FA.newExercise('Press banca', { sets: 3, weight: 60, goal: 8 });
  w1.exercises.push(ex);
  ex.sets[1].weight = 65; // pesos distintos por serie
  ex.sets.forEach((s) => (s.reps = 8));

  const w2 = FA.ensureWeek(S, '2026-12-14');
  assert.equal(w2.exercises.length, 1);
  assert.equal(w2.exercises[0].id, ex.id);
  assert.deepEqual(w2.exercises[0].sets.map((s) => s.weight), [60, 65, 60]);
  assert.deepEqual(w2.exercises[0].sets.map((s) => s.goal), [8, 8, 8]);
  assert.ok(w2.exercises[0].sets.every((s) => s.reps === null));
  // no comparte referencias
  w2.exercises[0].sets[0].weight = 99;
  assert.equal(ex.sets[0].weight, 60);
});

test('exStats y weekTotals', () => {
  const ex = FA.newExercise('X', { sets: 3, weight: 10, goal: 10 });
  ex.sets[0].reps = 10; ex.sets[1].reps = 8;
  const s = FA.exStats(ex);
  assert.equal(s.reps, 18);
  assert.equal(s.goal, 30);
  assert.equal(s.volume, 180);
  assert.equal(s.setsDone, 2);
  assert.equal(s.hit, 1);
  assert.equal(s.bestReps, 10);
  const t = FA.weekTotals({ exercises: [ex] });
  assert.equal(t.reps, 18);
  assert.equal(t.setsTotal, 3);
});

test('compareExercise compara solo series completas en ambas semanas', () => {
  const prev = FA.newExercise('X', { sets: 3, weight: 10, goal: 10 });
  prev.sets.forEach((s, i) => (s.reps = [10, 9, 8][i]));
  const cur = { ...prev, sets: prev.sets.map((s) => ({ ...s, reps: null })) };
  cur.sets[0].reps = 11;
  cur.sets[1].reps = 10;
  const c = FA.compareExercise(cur, prev);
  assert.equal(c.n, 2);
  assert.equal(c.cur, 21);
  assert.equal(c.prev, 19);
  assert.equal(c.delta, 2);
  assert.ok(Math.abs(c.pct - (2 / 19) * 100) < 1e-9);
  cur.sets[0].reps = null; cur.sets[1].reps = null;
  assert.equal(FA.compareExercise(cur, prev), null);
});

test('compareWeeks agrega totales y progressHint sugiere subir', () => {
  const prevEx = FA.newExercise('X', { sets: 2, weight: 20, goal: 8 });
  prevEx.sets.forEach((s) => (s.reps = 8));
  const prev = { exercises: [prevEx] };
  const cur = FA.cloneWeek(prev, 'k');
  assert.equal(FA.progressHint(cur.exercises[0], prevEx), true);
  cur.exercises[0].sets[0].goal = 9;
  assert.equal(FA.progressHint(cur.exercises[0], prevEx), false);
  cur.exercises[0].sets.forEach((s) => (s.reps = 9));
  const r = FA.compareWeeks(cur, prev);
  assert.equal(r.total.cur, 18);
  assert.equal(r.total.prev, 16);
  assert.ok(r.total.pct > 12 && r.total.pct < 13);
});

test('BMR Mifflin-St Jeor', () => {
  assert.equal(FA.bmr({ sex: 'm', weight: 70, height: 175, age: 25 }), 1673.75);
  assert.equal(FA.bmr({ sex: 'f', weight: 60, height: 165, age: 30 }), 1320.25);
});

test('plan de volumen 70 → 80 kg', () => {
  const profile = { sex: 'm', age: 25, height: 175, activity: 1.55, goalWeight: 80, pace: 0.5 };
  const p = FA.computePlan(profile, 70);
  assert.equal(p.mode, 'volumen');
  assert.ok(p.target > p.tdee);
  assert.ok(p.delta > 400 && p.delta < 600);
  assert.ok(p.weeks > 18 && p.weeks < 22);
  assert.equal(p.protein, 140);
  // las calorías de macros coinciden con el objetivo (± redondeo)
  assert.ok(Math.abs(p.protein * 4 + p.carbs * 4 + p.fat * 9 - p.target) < 15);
});

test('plan de definición respeta piso calórico', () => {
  const profile = { sex: 'f', age: 40, height: 160, activity: 1.2, goalWeight: 50, pace: 1 };
  const p = FA.computePlan(profile, 70);
  assert.equal(p.mode, 'definicion');
  assert.ok(p.target >= 1200);
  assert.ok(p.weeklyChange < 0);
});

test('plan sin datos devuelve null y mantenimiento sin meta', () => {
  assert.equal(FA.computePlan({ sex: 'm', age: 25, height: 175, activity: 1.55 }, 0), null);
  const p = FA.computePlan({ sex: 'm', age: 25, height: 175, activity: 1.55, goalWeight: null, pace: 0.5 }, 70);
  assert.equal(p.mode, 'mantenimiento');
  assert.equal(p.delta, 0);
});

test('foodNutrition y sumEntries', () => {
  const huevo = FA.DEFAULT_FOODS.find((f) => f.id === 'huevo');
  const n = FA.foodNutrition(huevo, 100);
  assert.equal(n.kcal, 143);
  const half = FA.foodNutrition(huevo, 50);
  assert.equal(half.kcal, 72);
  const sum = FA.sumEntries([n, half]);
  assert.equal(sum.kcal, 215);
  assert.deepEqual(FA.sumEntries([]), { kcal: 0, p: 0, c: 0, f: 0 });
});

test('Store.normalize tolera respaldos incompletos y rechaza basura', () => {
  const s = FA.Store.normalize({ weeks: {} });
  assert.ok(s.foods.length > 10);
  assert.equal(s.profile.sex, 'm');
  assert.throws(() => FA.Store.normalize({}));
  assert.throws(() => FA.Store.importJSON('no es json'));
});

test('latestWeight', () => {
  const S = FA.defaultState();
  S.body['2026-12-01'] = { weight: 70 };
  S.body['2026-12-10'] = { weight: 71 };
  assert.equal(FA.latestWeight(S).weight, 71);
  assert.equal(FA.latestWeight(S, '2026-12-05').weight, 70);
  assert.equal(FA.latestWeight(S, '2026-11-01'), null);
});

test('bestSet: mayor peso y, con ese peso, más reps', () => {
  const ex = FA.newExercise('X', { sets: 4, weight: 60, goal: 8 });
  ex.sets[0].reps = 10; // 60x10
  ex.sets[1].weight = 65; ex.sets[1].reps = 6;
  ex.sets[2].weight = 65; ex.sets[2].reps = 8;
  assert.deepEqual(FA.bestSet(ex), { weight: 65, reps: 8 });
  assert.equal(FA.bestSet(FA.newExercise('Y')), null);
});

test('compareBest: peso arriba, reps arriba, igual y retroceso', () => {
  const c = FA.compareBest;
  assert.equal(c({ weight: 62.5, reps: 5 }, { weight: 60, reps: 9 }).status, 'up');
  assert.equal(c({ weight: 60, reps: 10 }, { weight: 60, reps: 9 }).text, '+1 rep');
  assert.equal(c({ weight: 60, reps: 9 }, { weight: 60, reps: 9 }).status, 'same');
  assert.equal(c({ weight: 60, reps: 7 }, { weight: 60, reps: 9 }).status, 'down');
  assert.equal(c({ weight: 55, reps: 12 }, { weight: 60, reps: 9 }).status, 'down');
  assert.equal(c(null, { weight: 1, reps: 1 }), null);
});

test('weekVerdict usa la última semana previa con datos', () => {
  const S = FA.defaultState();
  const w1 = FA.ensureWeek(S, '2026-11-30');
  const ex = FA.newExercise('Press', { sets: 2, weight: 60, goal: 8 });
  w1.exercises.push(ex); ex.sets.forEach((s) => (s.reps = 8));
  FA.ensureWeek(S, '2026-12-07'); // semana vacía en medio
  const w3 = FA.ensureWeek(S, '2026-12-14');
  w3.exercises[0].sets[0].reps = 9;
  const v = FA.weekVerdict(S, '2026-12-14');
  assert.equal(v.up, 1);
  assert.equal(v.status, 'up');
  assert.equal(v.items[0].prev.key, '2026-11-30');
});

test('Sync.decide: quién cambió desde la última sincronización', () => {
  require('../js/sync.js');
  const d = globalThis.FA.Sync.decide;
  assert.equal(d(5, null, 0), 'push');   // no hay archivo en Drive
  assert.equal(d(5, 5, 5), 'none');
  assert.equal(d(0, 9, 0), 'pull');      // dispositivo nuevo, Drive con datos
  assert.equal(d(9, 5, 5), 'push');      // solo cambió lo local
  assert.equal(d(5, 9, 5), 'pull');      // solo cambió Drive
  assert.equal(d(8, 9, 5), 'conflict');  // cambiaron ambos
});

test('parseDay reconoce días con acentos y texto extra', () => {
  assert.equal(FA.parseDay('Lunes'), 0);
  assert.equal(FA.parseDay('miércoles · pecho'), 2);
  assert.equal(FA.parseDay('SÁBADO'), 5);
  assert.equal(FA.parseDay('pecho'), null);
  assert.equal(FA.parseDay(''), null);
});

test('Store.normalize migra el campo day a dow', () => {
  const s = FA.Store.normalize({ weeks: { '2026-12-14': { key: '2026-12-14', exercises: [
    { id: 'a', name: 'A', day: 'Viernes', sets: [] }, { id: 'b', name: 'B', day: '', sets: [] } ] } } });
  const ex = s.weeks['2026-12-14'].exercises;
  assert.equal(ex[0].dow, 4);
  assert.equal(ex[1].dow, null);
  assert.equal('day' in ex[0], false);
});

test('dayStatus: done, partial, missed, pending, rest y none', () => {
  const S = FA.defaultState();
  const w = FA.ensureWeek(S, '2026-12-14'); // lunes 14
  const a = FA.newExercise('A', { sets: 2, dow: 0 }); // lunes
  const b = FA.newExercise('B', { sets: 2, dow: 2 }); // miércoles
  const c = FA.newExercise('C', { sets: 2, dow: 4 }); // viernes
  w.exercises.push(a, b, c);
  a.sets.forEach((s) => (s.reps = 8));      // lunes completo
  b.sets[0].reps = 8;                       // miércoles parcial
  const today = '2026-12-18';               // viernes (aún sin hacer)
  assert.equal(FA.dayStatus(S, '2026-12-14', today).status, 'done');
  assert.equal(FA.dayStatus(S, '2026-12-15', today).status, 'rest');
  assert.equal(FA.dayStatus(S, '2026-12-16', today).status, 'partial');
  assert.equal(FA.dayStatus(S, '2026-12-18', today).status, 'pending');
  assert.equal(FA.dayStatus(S, '2026-12-19', today).status, 'rest');
  assert.equal(FA.dayStatus(S, '2026-12-10', today).status, 'none');       // semana sin registro
  assert.equal(FA.dayStatus(S, '2026-12-21', today).status, 'pending');    // se proyecta la siguiente semana
  assert.equal(FA.dayStatus(S, '2026-12-23', '2026-12-25').status, 'none'); // semana sin registro ya pasada
  c.sets.forEach((s) => (s.reps = null));
  assert.equal(FA.dayStatus(S, '2026-12-18', '2026-12-19').status, 'missed');
});

test('monthCells, monthStats y streak', () => {
  const S = FA.defaultState();
  const w = FA.ensureWeek(S, '2026-12-14');
  const a = FA.newExercise('A', { sets: 1, dow: 0 }), b = FA.newExercise('B', { sets: 1, dow: 2 });
  w.exercises.push(a, b);
  a.sets[0].reps = 5; // lunes hecho, miércoles sin hacer
  const today = '2026-12-19';
  const cells = FA.monthCells(S, '2026-12', today);
  assert.equal(cells.filter(Boolean).length, 31);
  assert.equal(cells.findIndex((c) => c && c.day === 1), 1); // 1 dic 2026 es martes
  const st = FA.monthStats(cells, today);
  assert.deepEqual([st.planned, st.done, st.missed], [2, 1, 1]);
  assert.equal(FA.streak(S, today), 0); // el miércoles perdido corta la racha
  b.sets[0].reps = 5;
  assert.equal(FA.streak(S, today), 2);
});

test('un ejercicio con "from" no cuenta en el calendario antes de esa fecha', () => {
  const S = FA.defaultState();
  const w = FA.ensureWeek(S, '2026-12-14');
  w.exercises.push(FA.newExercise('A', { sets: 1, dow: 1, from: '2026-12-22' })); // martes desde el 22
  const today = '2026-12-20';
  assert.equal(FA.dayStatus(S, '2026-12-15', today).status, 'rest');    // martes ya pasado: no cuenta
  assert.equal(FA.dayStatus(S, '2026-12-22', today).status, 'pending'); // martes futuro: sí
  const c = FA.cloneWeek(w, '2026-12-21');
  assert.equal(c.exercises[0].from, '2026-12-22');
});

function pairFixture() {
  const S = FA.defaultState();
  const mk = (key, defs) => {
    const w = FA.ensureWeek(S, key);
    if (!w.exercises.length) {
      w.exercises.push(FA.newExercise('Press', { sets: 2, weight: 60, goal: 8, dow: 0 }));
      w.exercises.push(FA.newExercise('Remo', { sets: 2, weight: 50, goal: 8, dow: 0 }));
      w.exercises.push(FA.newExercise('Sentadilla', { sets: 2, weight: 80, goal: 8, dow: 2 }));
      w.exercises.push(FA.newExercise('Curl', { sets: 1, weight: 15, goal: 10, dow: 4 }));
    }
    defs(w);
    return w;
  };
  mk('2026-12-07', (w) => { // semana 1
    w.exercises[0].sets.forEach((s) => (s.reps = 8));  // Press 60x8
    w.exercises[1].sets.forEach((s) => (s.reps = 10)); // Remo 50x10
    w.exercises[2].sets.forEach((s) => (s.reps = 8));  // Sentadilla 80x8
    // Curl sin datos
  });
  mk('2026-12-14', (w) => { // semana 2
    w.exercises[0].sets[0].weight = 62.5; w.exercises[0].sets.forEach((s) => (s.reps = 6)); // Press sube peso
    w.exercises[1].sets.forEach((s) => (s.reps = 10)); // Remo igual
    w.exercises[2].sets.forEach((s) => (s.reps = 6));  // Sentadilla baja reps
    w.exercises[3].sets[0].reps = 12;                  // Curl solo en la semana 2
  });
  return S;
}

test('firstWeekKey y weekNumber usan la primera semana con datos', () => {
  const S = pairFixture();
  FA.ensureWeek(S, '2026-11-23'); // semana vacía anterior: no cuenta como semana 1
  assert.equal(FA.firstWeekKey(S), '2026-12-07');
  assert.equal(FA.weekNumber(S, '2026-12-07'), 1);
  assert.equal(FA.weekNumber(S, '2026-12-21'), 3);
});

test('comparePair agrupa por día y da veredicto por día y general', () => {
  const S = pairFixture();
  const p = FA.comparePair(S, '2026-12-07', '2026-12-14');
  assert.deepEqual(p.days.map((d) => d.name), ['Lunes', 'Miércoles', 'Viernes']);
  const lunes = p.days[0];
  assert.deepEqual(lunes.rows.map((r) => r.status), ['up', 'same']);
  assert.equal(lunes.status, 'up'); // 1 sube, 1 igual, 0 baja -> te fue bien
  assert.equal(p.days[1].status, 'down');
  assert.equal(p.days[2].rows[0].status, 'nodata'); // Curl sin datos en la semana 1
  assert.equal(p.counts.up, 1);
  assert.equal(p.status, 'same'); // 1 sube, 1 baja
  assert.deepEqual(p.improved.map((r) => r.name), ['Press']);
  assert.deepEqual(p.worse.map((r) => r.name), ['Sentadilla']);
});

test('weeklyComparisons: cada semana contra la anterior (2 vs 1, 3 vs 2, 4 vs 3)', () => {
  const S = pairFixture();                       // semanas 1 (7 dic) y 2 (14 dic)
  let list = FA.weeklyComparisons(S, '2026-12-16');
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].bNum, list[0].aNum, list[0].open], [2, 1, true]);
  FA.ensureWeek(S, '2026-12-21');                // semana 3
  FA.ensureWeek(S, '2026-12-28');                // semana 4
  list = FA.weeklyComparisons(S, '2026-12-30');
  assert.deepEqual(list.map((p) => [p.bNum, p.aNum, p.open]), [[2, 1, false], [3, 2, false], [4, 3, true]]);
  assert.equal(list[2].bHasData, false);         // la semana en curso aún está vacía
});

test('weeklyComparisons: la primera semana sola no genera comparativa', () => {
  const S = FA.defaultState();
  const w = FA.ensureWeek(S, '2026-12-14');
  w.exercises.push(FA.newExercise('A', { sets: 1, dow: 0 }));
  w.exercises[0].sets[0].reps = 5;
  assert.deepEqual(FA.weeklyComparisons(S, '2026-12-16'), []);
});

test('la semana nueva se crea vacía y editar un día no toca los demás', () => {
  const S = FA.defaultState();
  const w1 = FA.ensureWeek(S, '2026-12-14');
  const lun = FA.newExercise('Press', { sets: 3, weight: 60, goal: 8, dow: 0 });
  const mar = FA.newExercise('Remo', { sets: 3, weight: 50, goal: 10, dow: 1 });
  w1.exercises.push(lun, mar);
  lun.sets.forEach((s) => (s.reps = 8));   // se llena solo el lunes
  lun.sets.push({ weight: 60, goal: 8, reps: 8 }); // y se le agrega una serie
  assert.ok(mar.sets.every((s) => s.reps === null));
  assert.equal(mar.sets.length, 3);
  const w2 = FA.ensureWeek(S, '2026-12-21');
  w2.exercises.forEach((e) => assert.ok(e.sets.every((s) => s.reps === null)));
  assert.equal(w2.exercises[0].sets.length, 4);      // la estructura sí se replica
  w2.exercises[0].sets[0].reps = 9;                  // llenar la semana 2 no cambia la 1
  assert.equal(lun.sets[0].reps, 8);
});

test('buildDemoState: 3 semanas llenas + semana actual, con comparativas consecutivas', () => {
  const today = '2026-12-23'; // miércoles
  const S = FA.buildDemoState(today);
  const keys = FA.sortedWeekKeys(S);
  assert.equal(keys.length, 4);
  keys.slice(0, 3).forEach((k) => {
    const t = FA.weekTotals(S.weeks[k]);
    assert.equal(t.setsDone, t.setsTotal);           // semanas 1–3 completas
    assert.ok(S.weeks[k].exercises.length >= 10);
  });
  const cur = FA.weekTotals(S.weeks[keys[3]]);
  assert.ok(cur.setsDone > 0 && cur.setsDone < cur.setsTotal); // lunes y martes llenos, el resto vacío
  const list = FA.weeklyComparisons(S, today);
  assert.deepEqual(list.map((p) => [p.bNum, p.aNum]), [[2, 1], [3, 2], [4, 3]]);
  assert.ok(list[0].counts.up > 0 && list[1].counts.down > 0); // hay mejoras y retrocesos de ejemplo
});
