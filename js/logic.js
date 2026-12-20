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
      dow: o.dow == null ? null : o.dow, // día de la semana: 0 = lunes … 6 = domingo; null = sin día
      from: o.from || null, // fecha desde la que cuenta en el calendario (null = siempre)
      sets: Array.from({ length: n }, () => ({ weight: o.weight || 0, goal: o.goal || 10, reps: null })),
    };
  };

  /** Copia la estructura (ejercicios, series, pesos y metas) con las repeticiones vacías. */
  FA.cloneWeek = (prev, key) => ({
    key,
    exercises: prev.exercises.map((e) => ({
      id: e.id,
      name: e.name,
      dow: e.dow == null ? null : e.dow,
      from: e.from || null,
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



  /* ---------- Días y calendario ---------- */
  FA.DOW_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  FA.DOW_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  FA.dowOf = (key) => (FA.parseKey(key).getDay() + 6) % 7;

  /** "Miércoles · pecho" → 2. Devuelve null si no reconoce un día. */
  FA.parseDay = (text) => {
    const t = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const names = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
    const i = names.findIndex((n) => t.includes(n));
    return i < 0 ? null : i;
  };

  /** Ejercicios planeados ese día de la semana (0 = lunes). */
  FA.exercisesOnDay = (week, dow, key) => week.exercises.filter((e) => e.dow === dow && (!e.from || !key || key >= e.from));

  /**
   * Estado de un día para el calendario:
   *  rest = descanso (sin ejercicios) · done = todas las series llenas · partial = algunas
   *  missed = día pasado con rutina y nada registrado · pending = hoy/futuro por hacer · none = sin registro
   */
  FA.dayStatus = (S, key, todayKey) => {
    const wk = FA.mondayKey(FA.parseKey(key));
    let week = S.weeks[wk];
    let projected = false;
    if (!week) {
      if (wk <= FA.mondayKey(FA.parseKey(todayKey))) return { status: 'none', planned: 0 };
      // semana futura: se proyecta con la estructura de la última semana registrada
      const ks = FA.sortedWeekKeys(S).filter((k) => k < wk);
      week = ks.length ? S.weeks[ks[ks.length - 1]] : null;
      if (!week) return { status: 'none', planned: 0 };
      projected = true;
    }
    const exs = FA.exercisesOnDay(week, FA.dowOf(key), key);
    if (!exs.length) return { status: 'rest', planned: 0 };
    let total = 0, done = 0;
    exs.forEach((e) => e.sets.forEach((st) => { total++; if (!projected && st.reps != null) done++; }));
    let status;
    if (done === total) status = 'done';
    else if (done > 0) status = 'partial';
    else status = key < todayKey ? 'missed' : 'pending';
    return { status, planned: exs.length, total, done };
  };

  /** Celdas del mes (semanas de lunes a domingo). `month` = 'YYYY-MM'. */
  FA.monthCells = (S, month, todayKey) => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const last = new Date(y, m, 0);
    const cells = [];
    for (let i = 0; i < (first.getDay() + 6) % 7; i++) cells.push(null);
    for (let d = 1; d <= last.getDate(); d++) {
      const key = FA.dateKey(new Date(y, m - 1, d));
      cells.push({ key, day: d, today: key === todayKey, ...FA.dayStatus(S, key, todayKey) });
    }
    return cells;
  };

  /** Resumen del mes: días entrenados vs. planeados (hasta hoy). */
  FA.monthStats = (cells, todayKey) => {
    let planned = 0, done = 0, partial = 0, missed = 0;
    cells.forEach((c) => {
      if (!c || c.key > todayKey || !c.planned) return;
      if (c.status === 'done') { planned++; done++; }
      else if (c.status === 'partial') { planned++; partial++; }
      else if (c.status === 'missed') { planned++; missed++; }
      else if (c.status === 'pending') { /* hoy aún sin hacer: no cuenta como fallo */ }
    });
    return { planned, done, partial, missed, pct: planned ? done / planned : 0 };
  };

  /** Racha: días de entreno planeados completados seguidos (hoy pendiente no corta la racha). */
  FA.streak = (S, todayKey) => {
    let n = 0, key = todayKey;
    for (let i = 0; i < 180; i++) {
      const d = FA.dayStatus(S, key, todayKey);
      if (d.status === 'done') n++;
      else if (d.status === 'partial' || d.status === 'missed') break;
      else if (d.status === 'none') break;
      key = FA.addDays(key, -1);
    }
    return n;
  };


  /* ---------- Comparativas de 2 semanas (1 vs 2, 3 vs 4, …) ---------- */
  const utcDay = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };

  /** Semana 1 = la primera semana con repeticiones registradas (o la más antigua si no hay ninguna). */
  FA.firstWeekKey = (S) => {
    const ks = FA.sortedWeekKeys(S);
    if (!ks.length) return null;
    return ks.find((k) => FA.weekTotals(S.weeks[k]).setsDone > 0) || ks[0];
  };

  FA.weekNumber = (S, key) => {
    const f = FA.firstWeekKey(S);
    return f ? Math.round((utcDay(key) - utcDay(f)) / 7) + 1 : 1;
  };

  const verdictOf = (up, same, down) =>
    up + same + down === 0 ? 'nodata' : up > down ? 'up' : down > up ? 'down' : 'same';

  /**
   * Compara la semana A con la B por ejercicio (mejor serie: mayor peso y, con ese peso, más reps),
   * agrupado por día de la semana, con veredicto por día y general.
   */
  FA.comparePair = (S, aKey, bKey) => {
    const wa = S.weeks[aKey] || null, wb = S.weeks[bKey] || null;
    const exA = wa ? wa.exercises : [], exB = wb ? wb.exercises : [];
    const ids = exB.map((e) => e.id).concat(exA.filter((e) => !exB.some((x) => x.id === e.id)).map((e) => e.id));
    const rows = ids.map((id) => {
      const ea = exA.find((e) => e.id === id) || null, eb = exB.find((e) => e.id === id) || null;
      const a = ea ? FA.bestSet(ea) : null, b = eb ? FA.bestSet(eb) : null;
      const cmp = a && b ? FA.compareBest(b, a) : null; // cuánto cambió de A a B
      return {
        id, name: (eb || ea).name, dow: (eb || ea).dow == null ? null : (eb || ea).dow,
        a, b, cmp, status: cmp ? cmp.status : 'nodata',
      };
    });
    const days = [];
    [0, 1, 2, 3, 4, 5, 6, null].forEach((dow) => {
      const r = rows.filter((x) => x.dow === dow);
      if (!r.length) return;
      const c = { up: 0, same: 0, down: 0, nodata: 0 };
      r.forEach((x) => c[x.status]++);
      days.push({ dow, name: dow == null ? 'Sin día' : FA.DOW_NAMES[dow], rows: r, counts: c, status: verdictOf(c.up, c.same, c.down) });
    });
    const counts = { up: 0, same: 0, down: 0, nodata: 0 };
    rows.forEach((x) => counts[x.status]++);
    return {
      days, rows, counts,
      status: verdictOf(counts.up, counts.same, counts.down),
      improved: rows.filter((x) => x.status === 'up'),
      same: rows.filter((x) => x.status === 'same'),
      worse: rows.filter((x) => x.status === 'down'),
      nodata: rows.filter((x) => x.status === 'nodata'),
    };
  };

  /**
   * Comparativas semana con semana: la semana 2 contra la 1, la 3 contra la 2, etc.
   * La semana anterior es la base. `open` = la semana evaluada es la actual (se muestra completa);
   * las demás se archivan.
   */
  FA.weeklyComparisons = (S, todayKey) => {
    const first = FA.firstWeekKey(S);
    if (!first) return [];
    const cur = FA.mondayKey(FA.parseKey(todayKey));
    const keys = FA.sortedWeekKeys(S).filter((k) => k >= first && k <= cur);
    const out = [];
    for (let i = 1; i < keys.length; i++) {
      const a = keys[i - 1], b = keys[i];
      out.push({
        aKey: a, bKey: b, aNum: FA.weekNumber(S, a), bNum: FA.weekNumber(S, b),
        bExists: true, open: b === cur, bHasData: FA.weekTotals(S.weeks[b]).setsDone > 0,
        ...FA.comparePair(S, a, b),
      });
    }
    return out;
  };

  /* ---------- Ejemplo: 3 semanas ya llenas ---------- */
  FA.buildDemoState = (todayKey) => {
    const S = FA.defaultState();
    const cur = FA.mondayKey(FA.parseKey(todayKey));
    // [nombre, día (0=lunes), reps objetivo, semana1, semana2, semana3]; cada semana = [peso, [reps por serie]]
    const PLAN = [
      ['Press banca', 0, 8, [60, [8, 7, 6, 6]], [60, [8, 8, 7, 6]], [62.5, [7, 6, 6, 5]]],
      ['Press inclinado con mancuernas', 0, 10, [24, [10, 9, 8]], [24, [10, 10, 9]], [24, [10, 10, 10]]],
      ['Fondos', 0, 12, [0, [12, 10, 9]], [0, [12, 11, 10]], [0, [12, 12, 10]]],
      ['Dominadas', 1, 8, [0, [8, 6, 5, 5]], [0, [8, 7, 6, 5]], [0, [8, 7, 6, 6]]],
      ['Remo con barra', 1, 10, [50, [10, 10, 9]], [50, [10, 10, 10]], [55, [8, 8, 7]]],
      ['Curl de bíceps', 1, 12, [14, [12, 11, 10]], [14, [12, 11, 10]], [14, [11, 10, 10]]],
      ['Sentadilla', 3, 8, [80, [8, 8, 7, 7]], [82.5, [8, 7, 7, 6]], [82.5, [8, 8, 7, 6]]],
      ['Prensa de piernas', 3, 12, [140, [12, 12, 10]], [140, [12, 11, 10]], [150, [10, 10, 9]]],
      ['Peso muerto rumano', 3, 10, [70, [10, 10, 9]], [70, [9, 9, 9]], [70, [10, 10, 9]]],
      ['Press militar', 4, 8, [40, [8, 7, 6]], [40, [8, 8, 6]], [42.5, [7, 6, 6]]],
      ['Elevaciones laterales', 4, 15, [8, [15, 13, 12]], [8, [15, 14, 12]], [8, [15, 15, 13]]],
      ['Extensión de tríceps', 4, 12, [20, [12, 11, 10]], [20, [12, 12, 10]], [20, [12, 12, 11]]],
      ['Abdomen en polea', 5, 20, [0, [20, 18, 15]], [0, [20, 20, 16]], [0, [20, 20, 18]]],
    ];
    const ids = PLAN.map(() => FA.uid());
    [-21, -14, -7].forEach((off, w) => {
      const key = FA.addDays(cur, off);
      S.weeks[key] = {
        key,
        exercises: PLAN.map((pl, i) => {
          const [weight, reps] = pl[3 + w];
          return { id: ids[i], name: pl[0], dow: pl[1], from: null,
            sets: reps.map((r) => ({ weight, goal: pl[2], reps: r })) };
        }),
      };
    });
    // Semana actual: se crea vacía a partir de la anterior; los días que ya pasaron quedan llenos
    const week = FA.ensureWeek(S, cur);
    const todayDow = FA.dowOf(todayKey);
    week.exercises.forEach((e, i) => {
      if (e.dow != null && e.dow < todayDow) {
        const [, reps] = PLAN[i][5];
        e.sets.forEach((st, j) => { st.reps = Math.min(reps[j] + (j === 0 ? 1 : 0), st.goal + 2); });
      }
    });
    S.body[todayKey] = { weight: 72.4 };
    S.body[FA.addDays(todayKey, -7)] = { weight: 72.0 };
    S.body[FA.addDays(todayKey, -14)] = { weight: 71.6 };
    S.profile.goalWeight = 78;
    S.updatedAt = Date.now();
    return S;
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
