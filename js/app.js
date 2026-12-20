/* Arranque, estado y eventos. Las vistas están en views.js. */
(function () {
  'use strict';
  const FA = window.FA;
  let S = FA.Store.load();
  const ui = {
    tab: 'resumen', weekKey: null, currentKey: null, today: null,
    day: null, calMonth: null, metric: 'reps', nutTab: 'hoy', nutDate: null, foodQuery: '',
  };
  const $app = document.getElementById('app');
  const $nav = document.getElementById('nav');

  let realS = null; // datos reales mientras se ve el ejemplo
  let backupUi = null;
  const save = (touch) => {
    if (ui.demo) return true; // el ejemplo nunca se guarda
    if (touch) { S.updatedAt = Date.now(); if (FA.Sync) FA.Sync.changed(); }
    return FA.Store.save(S);
  };
  function applyTheme() {
    const t = S.theme || 'auto';
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', dark ? '#000000' : '#f2f2f7'));
  }
  const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; };

  function refreshDates() {
    const now = new Date();
    const wasCurrent = ui.weekKey === ui.currentKey;
    ui.today = FA.todayKey(now);
    ui.currentKey = FA.mondayKey(now);
    FA.ensureWeek(S, ui.currentKey);
    if (!ui.weekKey || wasCurrent || !S.weeks[ui.weekKey]) ui.weekKey = ui.currentKey;
    if (!ui.nutDate || ui.nutDate > ui.today) ui.nutDate = ui.today;
    if (ui.day == null) ui.day = FA.dowOf(ui.today);
    if (!ui.calMonth) ui.calMonth = ui.today.slice(0, 7);
    save();
  }

  /* ---------- Render con foco preservado ---------- */
  const VIEWS = {
    resumen: FA.viewResumen, entreno: FA.viewEntreno, progreso: FA.viewProgreso,
    nutricion: FA.viewNutricion, ajustes: FA.viewAjustes,
  };
  function render() {
    applyTheme();
    const a = document.activeElement;
    let keep = null;
    if (a && a.dataset && a.dataset.fid) {
      keep = { fid: a.dataset.fid, value: a.value, s: a.selectionStart, e: a.selectionEnd };
    }
    FA.demoMode = !!ui.demo;
    const banner = ui.demo
      ? '<div class="demo-banner"><span><b>Modo ejemplo</b>: 3 semanas ya llenas. Tus datos reales no se tocan.</span><button data-action="demo-exit">Salir</button></div>' : '';
    $app.innerHTML = banner + VIEWS[ui.tab](S, ui);
    $nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.action === 'tab:' + ui.tab));
    if (keep) {
      const el = $app.querySelector('[data-fid="' + keep.fid + '"]');
      if (el) {
        el.focus({ preventScroll: true });
        if (el.value !== keep.value) el.value = keep.value;
        try { el.setSelectionRange(keep.s, keep.e); } catch (e) { /* tipos sin selección */ }
      }
    }
  }
  const commit = () => { save(true); render(); };

  /* ---------- Helpers de datos ---------- */
  const viewedEx = (id) => FA.ensureWeek(S, ui.weekKey).exercises.find((e) => e.id === id);
  const forEachEx = (id, fn, fromKey) =>
    Object.keys(S.weeks).forEach((k) => {
      if (fromKey && k < fromKey) return;
      S.weeks[k].exercises.forEach((e) => { if (e.id === id) fn(e); });
    });

  function loadDemo() {
    const w = FA.ensureWeek(S, ui.currentKey);
    const demo = [
      { name: 'Press banca', dow: 0, sets: 4, weight: 60, goal: 8 },
      { name: 'Sentadilla', dow: 2, sets: 3, weight: 80, goal: 10 },
      { name: 'Peso muerto', dow: 4, sets: 3, weight: 100, goal: 6 },
    ];
    demo.forEach((d) => {
      if (!w.exercises.some((e) => e.name === d.name)) w.exercises.push(FA.newExercise(d.name, d));
    });
    ui.weekKey = ui.currentKey;
    ui.day = 0;
    ui.tab = 'entreno';
    commit();
  }

  /* ---------- Acciones (clic) ---------- */
  const actions = {
    tab([t]) { ui.pickedFuture = false; ui.tab = t; render(); window.scrollTo(0, 0); },
    week([d]) {
      const ks = FA.sortedWeekKeys(S);
      ui.pickedFuture = false;
      const i = ks.indexOf(ui.weekKey) + Number(d);
      if (i >= 0 && i < ks.length && ks[i] <= ui.currentKey) { ui.weekKey = ks[i]; render(); }
    },
    day([d]) { ui.pickedFuture = false; ui.day = d === 'x' ? 'x' : Number(d); render(); },
    cal([d]) {
      const [y, m] = ui.calMonth.split('-').map(Number);
      const dt = new Date(y, m - 1 + Number(d), 1);
      ui.calMonth = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
      render();
    },
    goday([key]) {
      let wk = FA.mondayKey(FA.parseKey(key));
      ui.pickedFuture = wk > ui.currentKey ? key : null;
      if (ui.pickedFuture) wk = ui.currentKey; // un día futuro usa la rutina semanal (la semana en curso)
      else { FA.ensureWeek(S, wk); save(); } // un día pasado sin registro se abre para llenarlo
      ui.weekKey = wk; ui.day = FA.dowOf(key); ui.tab = 'entreno';
      render(); window.scrollTo(0, 0);
    },
    'scroll-add'() {
      const f = document.getElementById('add-ex');
      if (!f) return;
      f.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => { const i = f.querySelector('input[name=name]'); if (i) i.focus({ preventScroll: true }); }, 350);
    },
    nut([t]) { ui.nutTab = t; render(); },
    nutday([d]) {
      const k = FA.addDays(ui.nutDate, Number(d));
      if (k <= ui.today) { ui.nutDate = k; render(); }
    },
    theme([t]) { S.theme = t; commit(); },
    'theme-toggle'() {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark' ||
        (!document.documentElement.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
      S.theme = dark ? 'light' : 'dark';
      commit();
    },
    metric([m]) { ui.metric = m; render(); },
    sex([v]) { S.profile.sex = v; commit(); },
    pace([v]) { S.profile.pace = parseFloat(v); commit(); },
    'add-set'([id]) {
      const e = viewedEx(id); if (!e) return;
      const l = e.sets[e.sets.length - 1] || { weight: 0, goal: 10 };
      e.sets.push({ weight: l.weight, goal: l.goal, reps: null });
      commit();
    },
    'del-set'([id]) {
      const e = viewedEx(id);
      if (e && e.sets.length > 1) { e.sets.pop(); commit(); }
    },
    'bump-goal'([id]) {
      const e = viewedEx(id);
      if (e) { e.sets.forEach((s) => { s.goal = (s.goal || 0) + 1; }); commit(); }
    },
    'del-ex'([id]) {
      const e = viewedEx(id);
      if (!e || !confirm('¿Eliminar "' + e.name + '" de esta semana en adelante? El historial anterior se conserva.')) return;
      Object.keys(S.weeks).forEach((k) => {
        if (k >= ui.weekKey) S.weeks[k].exercises = S.weeks[k].exercises.filter((x) => x.id !== id);
      });
      commit();
    },
    'del-meal'([id]) {
      S.meals[ui.nutDate] = (S.meals[ui.nutDate] || []).filter((m) => m.id !== id);
      commit();
    },
    'del-food'([id]) {
      const f = S.foods.find((x) => x.id === id);
      if (f && confirm('¿Quitar "' + f.name + '" de tu lista? Las comidas ya registradas no cambian.')) {
        S.foods = S.foods.filter((x) => x.id !== id);
        commit();
      }
    },
    'load-demo': loadDemo,
    'demo-enter'() {
      if (ui.demo) return;
      realS = S;
      backupUi = { tab: ui.tab, weekKey: ui.weekKey, day: ui.day, calMonth: ui.calMonth, nutDate: ui.nutDate };
      ui.demo = true;
      S = FA.buildDemoState(ui.today);
      ui.weekKey = ui.currentKey; ui.day = FA.dowOf(ui.today); ui.calMonth = ui.today.slice(0, 7); ui.tab = 'resumen';
      render(); window.scrollTo(0, 0);
    },
    'demo-exit'() {
      if (!ui.demo) return;
      ui.demo = false;
      S = realS; realS = null;
      Object.assign(ui, backupUi || {});
      refreshDates(); render(); window.scrollTo(0, 0);
    },
    'sync-login'() { FA.Sync.signIn(); },
    'sync-now'() { FA.Sync.syncNow({ interactive: true }); },
    'sync-logout'() { if (confirm('¿Cerrar sesión? Tus datos se quedan en este dispositivo y en tu Drive.')) { FA.Sync.signOut(); render(); } },
    export() {
      const blob = new Blob([FA.Store.exportJSON(S)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'fitnesapp-respaldo-' + ui.today + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    reset() {
      if (ui.demo) return alert('Sal del ejemplo primero.');
      if (!confirm('Esto borra TODOS tus datos de este dispositivo. ¿Continuar?')) return;
      if (FA.Sync) FA.Sync.signOut(); // para no vaciar el Drive por accidente
      FA.Store.clear();
      S = FA.defaultState();
      ui.weekKey = null;
      refreshDates();
      ui.tab = 'resumen';
      render();
    },
  };

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const [name, ...args] = el.dataset.action.split(':');
    if (actions[name]) actions[name](args, el);
  });

  /* ---------- Entradas (input) ---------- */
  const inputs = {
    'ex-name'(el) { forEachEx(el.dataset.ex, (e) => { e.name = el.value; }); },
    'ex-dow'(el) { forEachEx(el.dataset.ex, (e) => { e.dow = el.value === '' ? null : Number(el.value); }, ui.weekKey); },
    'set-weight'(el) {
      const e = viewedEx(el.dataset.ex); const n = num(el.value);
      if (e) e.sets[el.dataset.idx].weight = isNaN(n) ? 0 : Math.max(0, n);
    },
    'set-goal'(el) {
      const e = viewedEx(el.dataset.ex); const n = parseInt(el.value, 10);
      if (e) e.sets[el.dataset.idx].goal = isNaN(n) ? 0 : Math.max(0, Math.min(999, n));
    },
    'set-reps'(el) {
      const e = viewedEx(el.dataset.ex); const n = parseInt(el.value, 10);
      if (e) e.sets[el.dataset.idx].reps = el.value.trim() === '' || isNaN(n) ? null : Math.max(0, Math.min(999, n));
    },
    'body-weight'(el) {
      const n = num(el.value);
      if (isNaN(n) || n <= 0) delete S.body[el.dataset.date];
      else S.body[el.dataset.date] = { weight: n };
    },
    profile(el) {
      const n = num(el.value);
      S.profile[el.dataset.key] = isNaN(n) ? (el.dataset.key === 'goalWeight' ? null : S.profile[el.dataset.key]) : n;
    },
    'food-query'(el) { ui.foodQuery = el.value; },
    import(el) {
      if (ui.demo) { alert('Sal del ejemplo primero.'); el.value = ''; return; }
      const f = el.files && el.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const next = FA.Store.importJSON(String(r.result));
          if (!confirm('Importar reemplaza los datos actuales de este dispositivo. ¿Continuar?')) return;
          S = next; S.updatedAt = Date.now(); ui.weekKey = null; refreshDates(); save(true); render();
          alert('Respaldo importado.');
        } catch (err) { alert('No se pudo importar: ' + err.message); }
      };
      r.readAsText(f);
      el.value = '';
    },
  };
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    const h = el.dataset && inputs[el.dataset.input];
    if (!h) return;
    h(el);
    if (el.dataset.input === 'import') return;
    // el buscador no necesita guardar; el resto sí
    if (el.dataset.input !== 'food-query') save(true);
    render();
  });

  /* ---------- Formularios ---------- */
  const forms = {
    'add-exercise'(fd) {
      const name = String(fd.get('name') || '').trim();
      if (!name) return;
      const w = FA.ensureWeek(S, ui.weekKey);
      w.exercises.push(FA.newExercise(name, {
        sets: parseInt(fd.get('sets'), 10) || 3,
        weight: Math.max(0, num(fd.get('weight')) || 0),
        goal: parseInt(fd.get('goal'), 10) || 10,
        dow: fd.get('dow') === '' || fd.get('dow') == null ? null : Number(fd.get('dow')),
        from: (() => { // día futuro elegido en el calendario: cuenta desde esa fecha
          const d = fd.get('dow');
          return ui.pickedFuture && d !== '' && Number(d) === FA.dowOf(ui.pickedFuture) ? ui.pickedFuture : null;
        })(),
      }));
    },
    'add-meal'(fd) {
      const food = S.foods.find((f) => f.id === fd.get('food'));
      const amount = num(fd.get('amount'));
      if (!food || isNaN(amount) || amount <= 0) return;
      let grams = amount, label = food.name;
      if (fd.get('unit') === 'pza') {
        if (!food.piece) { alert('"' + food.name + '" no tiene peso por pieza; usa gramos.'); return; }
        grams = amount * food.piece;
        label = food.name + ' × ' + amount;
      }
      const n = FA.foodNutrition(food, grams);
      (S.meals[ui.nutDate] = S.meals[ui.nutDate] || []).push({ id: FA.uid(), name: label, grams: Math.round(grams), ...n });
    },
    'quick-kcal'(fd) {
      const kcal = num(fd.get('kcal'));
      if (isNaN(kcal) || kcal <= 0) return;
      (S.meals[ui.nutDate] = S.meals[ui.nutDate] || []).push({
        id: FA.uid(), name: String(fd.get('name') || '').trim() || 'Calorías', grams: 0, kcal: Math.round(kcal), p: 0, c: 0, f: 0,
      });
    },
    'add-food'(fd) {
      const name = String(fd.get('name') || '').trim();
      const kcal = num(fd.get('kcal'));
      if (!name || isNaN(kcal)) return;
      const f = { id: FA.uid(), name, kcal, p: num(fd.get('p')) || 0, c: num(fd.get('c')) || 0, f: num(fd.get('f')) || 0 };
      const piece = num(fd.get('piece'));
      if (piece > 0) f.piece = piece;
      S.foods.push(f);
    },
  };
  document.addEventListener('submit', (ev) => {
    const form = ev.target.closest('[data-form]');
    if (!form) return;
    ev.preventDefault();
    const h = forms[form.dataset.form];
    if (h) { h(new FormData(form)); commit(); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const before = ui.today;
      refreshDates();
      if (before !== ui.today) render();
    }
  });

  /* ---------- Inicio ---------- */
  refreshDates();
  render();
  if (FA.Sync) {
    FA.Sync.init({
      get: () => (ui.demo ? realS : S),
      apply(data, at) {
        if (ui.demo) { realS = FA.Store.normalize(data); realS.updatedAt = at; return; }
        S = FA.Store.normalize(data);
        S.updatedAt = at;
        ui.weekKey = null;
        refreshDates();
        FA.Store.save(S);
      },
      onChange: () => { if (ui.tab === 'ajustes' || ui.tab) render(); },
    });
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.__FA = { get state() { return S; }, ui }; // útil para depurar en consola
})();
