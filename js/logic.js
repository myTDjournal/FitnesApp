/* Lógica pura de FitnesApp (sin DOM): semanas, estadísticas, comparaciones y nutrición. */
(function (root) {
  'use strict';
  const FA = (root.FA = root.FA || {});

  /* ---------- Fechas ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  FA.dateKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  FA.parseKey = (k) => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  FA.addDays = (k, n) => {
    const d = FA.parseKey(k);
    d.setDate(d.getDate() + n);
    return FA.dateKey(d);
  };
  FA.todayKey = (now) => FA.dateKey(now || new Date());
  /** Lunes de la semana que contiene la fecha. */
  FA.mondayKey = (d) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return FA.dateKey(x);
  };
  FA.uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

  /* ---------- Estado inicial ---------- */
  FA.defaultState = () => ({
    v: 1,
    theme: 'auto', // 'auto' | 'light' | 'dark'
    updatedAt: 0, // marca de tiempo del último cambio hecho por el usuario (para sincronizar)
    profile: { sex: 'm', age: 25, height: 175, activity: 1.55, goalWeight: null, pace: 0.5 },
    weeks: {}, // { 'YYYY-MM-DD' (lunes): { key, exercises: [...] } }
    body: {}, // { 'YYYY-MM-DD': { weight } }
    foods: (FA.DEFAULT_FOODS || []).map((f) => ({ ...f })),
    meals: {}, // { 'YYYY-MM-DD': [ { id, name, grams, kcal, p, c, f } ] }
  });

  /* ---------- Semanas y ejercicios ---------- */
  FA.newExercise = (name, o = {}) => {
    const n = Math.max(1, o.sets || 3);
    return {
      id: FA.uid(),
      name,
      day: o.day || '',
      sets: Array.from({ length: n }, () => ({ weight: o.weight || 0, goal: o.goal || 10, reps: null })),
    };
  };

  /** Copia la estructura (ejercicios, series, pesos y metas) con las repeticiones vacías. */
  FA.cloneWeek = (prev, key) => ({
    key,
    exercises: prev.exercises.map((e) => ({
      id: e.id,
      name: e.name,
      day: e.day,
      sets: e.sets.map((s) => ({ weight: s.weight, goal: s.goal, reps: null })),
    })),
  });

  FA.sortedWeekKeys = (S) => Object.keys(S.weeks).sort();

  FA.prevWeek = (S, key) => {
    const ks = FA.sortedWeekKeys(S).filter((k) => k < key);
    return ks.length ? S.weeks[ks[ks.length - 1]] : null;
  };

  /** Garantiza que exista la semana `key`; si es nueva, replica la anterior vacía. */
  FA.ensureWeek = (S, key) => {
    if (!S.weeks[key]) {
      const prev = FA.prevWeek(S, key);
      S.weeks[key] = prev ? FA.cloneWeek(prev, key) : { key, exercises: [] };
    }
    return S.weeks[key];
  };

  FA.exStats = (ex) => {
    let reps = 0, goal = 0, volume = 0, done = 0, hit = 0, bestReps = 0, bestWeight = 0;
    ex.sets.forEach((s) => {
      goal += s.goal || 0;
      if (s.reps != null) {
        reps += s.reps;
        volume += (s.weight || 0) * s.reps;
        done++;
        if (s.reps >= s.goal) hit++;
        if (s.reps > bestReps || (s.reps === bestReps && (s.weight || 0) > bestWeight)) {
          bestReps = s.reps;
          bestWeight = s.weight || 0;
        }
      }
    });
    return {
      reps, goal, volume, setsDone: done, setsTotal: ex.sets.length, hit, bestReps, bestWeight,
      pct: goal ? reps / goal : 0,
    };
  };

  FA.weekTotals = (week) => {
    const t = { reps: 0, goal: 0, volume: 0, setsDone: 0, setsTotal: 0, hit: 0 };
    week.exercises.forEach((e) => {
      const s = FA.exStats(e);
      t.reps += s.reps; t.goal += s.goal; t.volume += s.volume;
      t.setsDone += s.setsDone; t.setsTotal += s.setsTotal; t.hit += s.hit;
    });
    t.pct = t.goal ? t.reps / t.goal : 0;
    return t;
  };

  /** Compara serie por serie, solo donde ambas semanas tienen repeticiones (comparación justa). */
  FA.compareExercise = (cur, prev) => {
    if (!prev) return null;
    let c = 0, p = 0, cv = 0, pv = 0, n = 0;
    cur.sets.forEach((s, i) => {
      const q = prev.sets[i];
      if (s.reps != null && q && q.reps != null) {
        c += s.reps; p += q.reps;
        cv += s.reps * (s.weight || 0); pv += q.reps * (q.weight || 0);
        n++;
      }
    });
    if (!n) return null;
    return {
      n, cur: c, prev: p, delta: c - p, pct: p ? ((c - p) / p) * 100 : null,
      volCur: cv, volPrev: pv, volDelta: cv - pv, volPct: pv ? ((cv - pv) / pv) * 100 : null,
    };
  };

  FA.compareWeeks = (cur, prev) => {
    const items = [];
    const tot = { n: 0, cur: 0, prev: 0, volCur: 0, volPrev: 0 };
    if (!prev) return { items, total: null };
    cur.exercises.forEach((e) => {
      const pe = prev.exercises.find((x) => x.id === e.id);
      const cmp = pe ? FA.compareExercise(e, pe) : null;
      items.push({ id: e.id, name: e.name, cmp });
      if (cmp) {
        tot.n += cmp.n; tot.cur += cmp.cur; tot.prev += cmp.prev;
        tot.volCur += cmp.volCur; tot.volPrev += cmp.volPrev;
      }
    });
    if (!tot.n) return { items, total: null };
    return {
      items,
      total: {
        ...tot, delta: tot.cur - tot.prev,
        pct: tot.prev ? ((tot.cur - tot.prev) / tot.prev) * 100 : null,
        volPct: tot.volPrev ? ((tot.volCur - tot.volPrev) / tot.volPrev) * 100 : null,
      },
    };
  };

  /** ¿Cumpliste todo la semana pasada y aún no subiste la meta? Sugerir progresión. */
  FA.progressHint = (cur, prev) => {
    if (!prev || !prev.sets.length) return false;
    const allHit = prev.sets.every((s) => s.reps != null && s.reps >= s.goal);
    const same =
      cur.sets.length === prev.sets.length &&
      cur.sets.every((s, i) => s.goal === prev.sets[i].goal && s.weight === prev.sets[i].weight);
    return allHit && same;
  };


  /* ---------- Mejor serie y veredicto de progresión ---------- */
  /** Mejor serie = el mayor peso usado y, con ese peso, el máximo de repeticiones. */
  FA.bestSet = (ex) => {
    let best = null;
    ex.sets.forEach((s) => {
      if (s.reps == null || s.reps <= 0) return;
      const w = s.weight || 0;
      if (!best || w > best.weight || (w === best.weight && s.reps > best.reps)) best = { weight: w, reps: s.reps };
    });
    return best;
  };

  /** Mejor serie más reciente anterior a la semana `key` para el ejercicio `id`. */
  FA.prevBest = (S, key, id) => {
    const ks = FA.sortedWeekKeys(S).filter((k) => k < key).reverse();
    for (const k of ks) {
      const ex = S.weeks[k].exercises.find((e) => e.id === id);
      const b = ex && FA.bestSet(ex);
      if (b) return { ...b, key: k };
    }
    return null;
  };

  /**
   * Compara la mejor serie actual con la anterior.
   * Más peso = progreso; mismo peso: más reps = progreso, menos = retroceso; menos peso = retroceso.
   */
  FA.compareBest = (cur, prev) => {
    if (!cur || !prev) return null;
    const dw = +(cur.weight - prev.weight).toFixed(2);
    const dr = cur.reps - prev.reps;
    let status, text;
    if (dw > 0) { status = 'up'; text = `+${dw} kg${dr ? ` (${dr > 0 ? '+' : ''}${dr} reps)` : ''}`; }
    else if (dw < 0) { status = 'down'; text = `${dw} kg`; }
    else if (dr > 0) { status = 'up'; text = `+${dr} rep${dr === 1 ? '' : 's'}`; }
    else if (dr < 0) { status = 'down'; text = `${dr} rep${dr === -1 ? '' : 's'}`; }
    else { status = 'same'; text = 'igual'; }
    return { status, text, dw, dr };
  };

  /** Resumen de progresión de una semana: cuántos ejercicios suben, igualan o bajan. */
  FA.weekVerdict = (S, key) => {
    const week = S.weeks[key];
    const out = { up: 0, same: 0, down: 0, items: [] };
    week.exercises.forEach((ex) => {
      const cur = FA.bestSet(ex);
      const prev = FA.prevBest(S, key, ex.id);
      const cmp = FA.compareBest(cur, prev);
      out.items.push({ id: ex.id, name: ex.name, cur, prev, cmp });
      if (cmp) out[cmp.status]++;
    });
    const n = out.up + out.same + out.down;
    out.n = n;
    out.status = !n ? null : out.down > out.up ? 'down' : out.up > 0 && out.down === 0 ? 'up' : out.up > out.down ? 'up' : 'same';
    return out;
  };

  /* ---------- Nutrición ---------- */
  FA.ACTIVITY = [
    { v: 1.2, label: 'Sedentario (poco o nada de ejercicio)' },
    { v: 1.375, label: 'Ligero (1–3 días/semana)' },
    { v: 1.55, label: 'Moderado (3–5 días/semana)' },
    { v: 1.725, label: 'Alto (6–7 días/semana)' },
    { v: 1.9, label: 'Muy alto (entrenas 2 veces al día)' },
  ];

  /** Mifflin-St Jeor. */
  FA.bmr = ({ sex, weight, height, age }) =>
    10 * weight + 6.25 * height - 5 * age + (sex === 'f' ? -161 : 5);

  const KCAL_PER_KG = 7700;
  const round10 = (x) => Math.round(x / 10) * 10;

  /**
   * Calorías sugeridas para ir de `weight` a `profile.goalWeight` a `pace` kg/semana.
   * Devuelve null si faltan datos.
   */
  FA.computePlan = (profile, weight, paceOverride) => {
    if (!weight || !profile.height || !profile.age) return null;
    const bmr = FA.bmr({ sex: profile.sex, weight, height: profile.height, age: profile.age });
    const tdee = bmr * profile.activity;
    const goal = profile.goalWeight || weight;
    const diff = goal - weight;
    const dir = Math.abs(diff) < 0.3 ? 0 : diff > 0 ? 1 : -1;
    const pace = paceOverride || profile.pace || 0.5;
    let target = tdee + (dir * pace * KCAL_PER_KG) / 7;
    let limited = false;
    const floor = Math.max(1200, bmr * 0.9);
    if (dir < 0 && target < floor) { target = floor; limited = true; }
    target = round10(target);
    const weeklyChange = ((target - tdee) * 7) / KCAL_PER_KG; // kg/semana reales (con signo)
    const weeks = dir && weeklyChange ? Math.abs(diff) / Math.abs(weeklyChange) : 0;
    const protein = Math.round((dir < 0 ? 2.2 : 2.0) * weight);
    const fat = Math.round(Math.max(0.8 * weight, (0.25 * target) / 9));
    const carbs = Math.max(0, Math.round((target - protein * 4 - fat * 9) / 4));
    return {
      mode: dir > 0 ? 'volumen' : dir < 0 ? 'definicion' : 'mantenimiento',
      bmr: Math.round(bmr), tdee: round10(tdee), target, delta: target - round10(tdee),
      diff, weeks, weeklyChange, protein, fat, carbs, limited, pace,
    };
  };

  FA.foodNutrition = (food, grams) => {
    const k = grams / 100;
    return {
      kcal: Math.round(food.kcal * k), p: +(food.p * k).toFixed(1),
      c: +(food.c * k).toFixed(1), f: +(food.f * k).toFixed(1),
    };
  };

  FA.sumEntries = (entries) =>
    (entries || []).reduce(
      (a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + (e.p || 0), c: a.c + (e.c || 0), f: a.f + (e.f || 0) }),
      { kcal: 0, p: 0, c: 0, f: 0 }
    );

  /** Último peso registrado en o antes de `key` (o el más reciente si no se da). */
  FA.latestWeight = (S, key) => {
    const ks = Object.keys(S.body).filter((k) => S.body[k].weight && (!key || k <= key)).sort();
    return ks.length ? { key: ks[ks.length - 1], weight: S.body[ks[ks.length - 1]].weight } : null;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FA;
})(typeof window !== 'undefined' ? window : globalThis);
