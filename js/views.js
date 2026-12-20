/* Vistas: cada función devuelve HTML (string). Sin estado propio; app.js las pinta. */
(function (root) {
  'use strict';
  const FA = (root.FA = root.FA || {});

  /* ---------- Utilidades de formato ---------- */
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, d = 0) => Number(n).toLocaleString('es-MX', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const shortDay = (k) => { const d = FA.parseKey(k); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  const longDay = (k) =>
    FA.parseKey(k).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  const weekLabel = (k) => {
    const a = FA.parseKey(k), b = FA.parseKey(FA.addDays(k, 6));
    return a.getMonth() === b.getMonth()
      ? `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}`
      : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
  };
  FA.fmt = fmt; FA.esc = esc; FA.shortDay = shortDay; FA.weekLabel = weekLabel;

  const chip = (pct, text) => {
    if (pct == null || !isFinite(pct)) return `<span class="chip flat">${text || 'nuevo'}</span>`;
    const cls = pct > 0.05 ? 'up' : pct < -0.05 ? 'down' : 'flat';
    const arrow = cls === 'up' ? '▲' : cls === 'down' ? '▼' : '●';
    return `<span class="chip ${cls}">${arrow} ${text}</span>`;
  };
  const pctText = (p) => (p == null ? '—' : (p > 0 ? '+' : '') + fmt(p, 1) + '%');
  const seg = (items, active, actionPrefix) =>
    `<div class="seg">${items
      .map(([v, l]) => `<button class="${v === active ? 'on' : ''}" data-action="${actionPrefix}:${v}">${l}</button>`)
      .join('')}</div>`;
  const bar = (pct, cls = '') =>
    `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(1, pct)) * 100}%"></i></div>`;
  const themeIcon = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>';
  const header = (eyebrow, title, right = '') =>
    `<header class="page-head"><div><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1></div>${right}<div class="head-actions"><button class="pill" data-action="${FA.demoMode ? 'demo-exit' : 'demo-enter'}">${FA.demoMode ? 'Salir del ejemplo' : 'Ejemplo'}</button><button class="theme-btn" data-action="theme-toggle" aria-label="Cambiar entre modo claro y oscuro">${themeIcon}</button></div></header>`;
  const VTXT = { up: 'Vas bien', same: 'Sin cambio', down: 'Vas bajando' };
  const vchip = (c) => (c ? `<span class="chip ${c.status === 'same' ? 'flat' : c.status}">${c.status === 'up' ? '▲' : c.status === 'down' ? '▼' : '●'} ${esc(c.text)}</span>` : '');
  const bestTxt = (b) => (b ? `${b.weight ? fmt(b.weight, 2) + ' kg × ' : ''}${b.reps}${b.weight ? '' : ' reps'}` : '—');


  /* ---------- Calendario de entrenos ---------- */
  function calendarCard(S, ui) {
    const [y, m] = ui.calMonth.split('-').map(Number);
    const title = new Date(y, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    const cells = FA.monthCells(S, ui.calMonth, ui.today);
    const st = FA.monthStats(cells, ui.today);
    const streak = FA.streak(S, ui.today);
    const hasPlan = Object.keys(S.weeks).some((k) => S.weeks[k].exercises.some((e) => e.dow != null));
    let html = `<section class="card"><div class="card-head"><h2 class="cal-title">${title}</h2>
      <div class="cal-nav"><button class="icon-btn small" data-action="cal:-1" aria-label="Mes anterior">‹</button>
      <button class="icon-btn small" data-action="cal:1" aria-label="Mes siguiente">›</button></div></div>`;
    html += '<div class="cal">' + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<span class="cal-h">${d}</span>`).join('');
    cells.forEach((c) => {
      if (!c) { html += '<span></span>'; return; }
      const cls = `cal-cell st-${c.status}${c.today ? ' today' : ''}`;
      html += `<button class="${cls}" data-action="goday:${c.key}" aria-label="${c.key}">${c.day}</button>`;
    });
    html += `</div><div class="legend"><span><i class="dot done"></i>Entrenado</span><span><i class="dot partial"></i>Parcial</span>
      <span><i class="dot missed"></i>Sin entrenar</span><span><i class="dot pending"></i>Por hacer</span><span><i class="dot rest"></i>Descanso</span></div>
      <p class="foot">${!hasPlan ? 'Toca cualquier día para agregarle ejercicios; el calendario se irá llenando con lo que registres. ' : ''}${st.planned ? `Este mes: <b>${st.done}</b> de <b>${st.planned}</b> días de entreno completados (${Math.round(st.pct * 100)}%)` : 'Aún no hay días de entreno cumplidos o vencidos este mes'}${streak ? ` · racha de ${streak} día${streak === 1 ? '' : 's'}` : ''}. Toca un día para abrirlo o agregarle ejercicios.</p></section>`;
    return html;
  }

  /* ============ RESUMEN ============ */
  FA.viewResumen = (S, ui) => {
    const cur = S.weeks[ui.currentKey];
    const prev = FA.prevWeek(S, ui.currentKey);
    const t = FA.weekTotals(cur);
    const cmp = prev ? FA.compareWeeks(cur, prev) : { items: [], total: null };
    const hasEx = cur.exercises.length > 0;

    let html = header(longDay(ui.today), 'Resumen');

    // --- Semana ---
    if (!hasEx) {
      html += `<section class="card empty"><h2>Empieza tu primera semana</h2>
        <p>Agrega tus ejercicios con sus series y pesos una sola vez; cada semana nueva se crea sola, vacía y lista para llenar.</p>
        <div class="row"><button class="btn primary" data-action="tab:entreno">Ir a Entreno</button>
        <button class="btn" data-action="load-demo">Cargar rutina de ejemplo</button></div></section>`;
      html += calendarCard(S, ui);
    } else {
      const delta = cmp.total
        ? chip(cmp.total.pct, `${cmp.total.delta > 0 ? '+' : ''}${cmp.total.delta} reps vs semana pasada`)
        : '<span class="chip flat">Primera semana registrada</span>';
      html += `<section class="card hero">
        <div class="hero-ring">${FA.ring(t.pct, { label: Math.round(t.pct * 100) + '%', sub: 'de la meta' })}</div>
        <div class="hero-body">
          <p class="eyebrow">Semana ${weekLabel(ui.currentKey)}</p>
          <div class="big">${fmt(t.reps)}<small> / ${fmt(t.goal)} reps</small></div>
          <p class="muted">${t.setsDone} de ${t.setsTotal} series hechas · ${t.hit} con meta cumplida</p>
          ${delta}
        </div></section>`;

      const vd = FA.weekVerdict(S, ui.currentKey);
      if (vd.n) {
        const msg = vd.status === 'up' ? 'Tu progresión va bien' : vd.status === 'down' ? 'Tu progresión va baja' : 'Tu progresión va estable';
        html += `<section class="card verdict ${vd.status}"><div class="v-ico">${vd.status === 'up' ? '▲' : vd.status === 'down' ? '▼' : '●'}</div>
          <div><strong>${msg}</strong><span class="muted">${vd.up} suben · ${vd.same} igual · ${vd.down} bajan, según tu mejor serie vs la semana anterior</span></div></section>`;
      }
      html += calendarCard(S, ui);
      html += `<section class="card"><div class="card-head"><h2>Por ejercicio</h2>
        <button class="link" data-action="tab:entreno">Registrar</button></div><div class="list">`;
      cur.exercises.forEach((e) => {
        const s = FA.exStats(e);
        const bi = vd.items.find((i) => i.id === e.id) || {};
        const c = (cmp.items.find((i) => i.id === e.id) || {}).cmp;
        html += `<div class="li"><div class="li-main"><div class="li-title">${esc(e.name)}</div>
          ${bar(s.pct, s.pct >= 1 ? 'ok' : '')}
          <div class="li-sub">${s.reps} / ${s.goal} reps · ${s.setsDone}/${s.setsTotal} series${bi.cur ? ' · mejor ' + bestTxt(bi.cur) : ''}</div></div>
          <div class="li-end">${bi.cmp ? vchip(bi.cmp) : c ? chip(c.pct, pctText(c.pct)) : ''}</div></div>`;
      });
      html += '</div></section>';

      const keys = FA.sortedWeekKeys(S).slice(-8);
      const items = keys.map((k) => ({
        label: shortDay(k), value: FA.weekTotals(S.weeks[k]).reps, partial: k === ui.currentKey,
      }));
      html += `<section class="card"><div class="card-head"><h2>Repeticiones por semana</h2></div>
        ${FA.barChart(items)}<p class="foot">La última barra es la semana en curso.</p></section>`;
    }

    // --- Nutrición hoy ---
    const meals = S.meals[ui.today] || [];
    const sum = FA.sumEntries(meals);
    const lw = FA.latestWeight(S);
    const plan = lw ? FA.computePlan(S.profile, lw.weight) : null;
    html += `<section class="card"><div class="card-head"><h2>Nutrición de hoy</h2>
      <button class="link" data-action="tab:nutricion">Abrir</button></div>
      <div class="split">
        <div><p class="eyebrow">Calorías</p><div class="big">${fmt(sum.kcal)}<small>${plan ? ' / ' + fmt(plan.target) + ' kcal' : ' kcal'}</small></div>
          ${plan ? bar(sum.kcal / plan.target, sum.kcal > plan.target * 1.05 ? 'warn' : '') : ''}</div>
        <div><p class="eyebrow">Peso</p><div class="big">${lw ? fmt(lw.weight, 1) : '—'}<small> kg</small></div>
          <p class="muted">${lw ? 'Registrado el ' + shortDay(lw.key) : 'Aún sin registro'}</p></div>
      </div>
      ${plan ? `<p class="muted">Meta: ${plan.mode === 'mantenimiento' ? 'mantener' : plan.mode === 'volumen' ? 'volumen' : 'definición'} · proteína ${sum.p ? fmt(sum.p) : 0}/${plan.protein} g</p>` : '<p class="muted">Registra tu peso y completa tu perfil en Nutrición → Plan para ver tu meta.</p>'}
    </section>`;
    return html;
  };

  /* ============ ENTRENO ============ */
  FA.viewEntreno = (S, ui) => {
    const week = FA.ensureWeek(S, ui.weekKey);
    const prev = FA.prevWeek(S, ui.weekKey);
    const t = FA.weekTotals(week);
    const isCur = ui.weekKey === ui.currentKey;
    const nav = `<div class="week-nav">
      <button class="icon-btn" data-action="week:-1" aria-label="Semana anterior" ${FA.prevWeek(S, ui.weekKey) ? '' : 'disabled'}>‹</button>
      <div class="week-title"><strong>${weekLabel(ui.weekKey)}</strong><span>${isCur ? 'Esta semana' : 'Semana anterior'}</span></div>
      <button class="icon-btn" data-action="week:1" aria-label="Semana siguiente" ${isCur ? 'disabled' : ''}>›</button></div>`;

    let html = header('Registro semanal', 'Entreno') + nav;

    html += `<section class="card stats">
      <div><span>Reps</span><strong>${fmt(t.reps)}<small>/${fmt(t.goal)}</small></strong></div>
      <div><span>Series</span><strong>${t.setsDone}<small>/${t.setsTotal}</small></strong></div>
      <div><span>Volumen</span><strong>${fmt(t.volume)}<small> kg</small></strong></div>
      <div class="wide">${bar(t.pct, t.pct >= 1 ? 'ok' : '')}</div></section>`;

    // Barra de días (L M X J V S D) con el estado de cada uno
    const dayBtn = (i) => {
      const k = FA.addDays(ui.weekKey, i);
      const st = FA.dayStatus(S, k, ui.today);
      return `<button class="daybtn ${ui.day === i ? 'on' : ''} ${k === ui.today ? 'today' : ''}" data-action="day:${i}" aria-label="${FA.DOW_NAMES[i]}">
        <span>${FA.DOW_SHORT[i]}</span><b>${FA.parseKey(k).getDate()}</b><i class="dot ${st.status}"></i></button>`;
    };
    html += `<div class="daybar">${[0, 1, 2, 3, 4, 5, 6].map(dayBtn).join('')}</div>`;
    if (week.exercises.some((e) => e.dow == null))
      html += `<button class="daynone ${ui.day === 'x' ? 'on' : ''}" data-action="day:x">Sin día asignado (${week.exercises.filter((e) => e.dow == null).length})</button>`;

    const dayEx = week.exercises.filter((e) => (ui.day === 'x' ? e.dow == null : e.dow === ui.day));
    const dTot = dayEx.reduce((a, e) => { const x = FA.exStats(e); a.done += x.setsDone; a.total += x.setsTotal; return a; }, { done: 0, total: 0 });
    const dayTitle = ui.day === 'x' ? 'Sin día asignado' : FA.DOW_NAMES[ui.day];
    const dayDate = typeof ui.day === 'number' ? ' · ' + shortDay(ui.pickedFuture || FA.addDays(ui.weekKey, ui.day)) : '';
    html += `<div class="day-head"><h2>${dayTitle}<small>${dayDate}</small></h2>
      <button class="btn small primary" data-action="scroll-add">+ Ejercicio</button></div>`;
    if (ui.pickedFuture && typeof ui.day === 'number')
      html += `<p class="muted note">Es un día futuro: lo que agregues será tu rutina de cada ${FA.DOW_NAMES[ui.day].toLowerCase()} y aparecerá en el calendario.</p>`;
    if (dayEx.length) html += `<p class="muted note">${dayEx.length} ejercicio${dayEx.length === 1 ? '' : 's'} · ${dTot.done}/${dTot.total} series</p>`;

    if (!week.exercises.length)
      html += `<section class="card empty"><h2>Sin ejercicios</h2><p>Agrega el primero abajo, o carga una rutina de ejemplo para ver cómo funciona.</p>
        <button class="btn" data-action="load-demo">Cargar rutina de ejemplo</button></section>`;
    else if (!dayEx.length)
      html += `<section class="card empty"><h2>${ui.day === 'x' ? 'Nada sin asignar' : 'Día de descanso'}</h2>
        <p>${ui.day === 'x' ? 'Todos tus ejercicios tienen día.' : 'No hay ejercicios para este día.'}</p>
        ${ui.day === 'x' ? '' : '<button class="btn primary" data-action="scroll-add">Agregar ejercicio a este día</button>'}</section>`;

    dayEx.forEach((ex) => {
      const st = FA.exStats(ex);
      const pex = prev && prev.exercises.find((e) => e.id === ex.id);
      const cmp = pex ? FA.compareExercise(ex, pex) : null;
      const hint = pex && FA.progressHint(ex, pex);
      const bcur = FA.bestSet(ex), bprev = FA.prevBest(S, ui.weekKey, ex.id), bcmp = FA.compareBest(bcur, bprev);
      html += `<section class="card ex">
        <div class="ex-head">
          <input class="ex-name" data-input="ex-name" data-ex="${ex.id}" data-fid="n-${ex.id}" value="${esc(ex.name)}" aria-label="Nombre del ejercicio">
          <select class="ex-dow" data-input="ex-dow" data-ex="${ex.id}" aria-label="Día del ejercicio">
            <option value="" ${ex.dow == null ? 'selected' : ''}>Sin día</option>
            ${FA.DOW_NAMES.map((n, i) => `<option value="${i}" ${ex.dow === i ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </div>
        <div class="ex-meta"><span>${st.reps}/${st.goal} reps</span>${cmp ? chip(cmp.pct, `${cmp.delta > 0 ? '+' : ''}${cmp.delta} vs sem. ant.`) : ''}</div>
        <div class="set-grid"><div class="set-row head"><span>Serie</span><span>Peso (kg)</span><span>Meta</span><span>Reps</span><span>Ant.</span><span></span></div>`;
      ex.sets.forEach((s, i) => {
        const ok = s.reps != null && s.reps >= s.goal;
        const low = s.reps != null && s.reps < s.goal;
        const ph = pex && pex.sets[i] && pex.sets[i].reps != null ? pex.sets[i].reps : '';
        html += `<div class="set-row">
          <span class="set-n">${i + 1}</span>
          <input class="num" inputmode="decimal" data-input="set-weight" data-ex="${ex.id}" data-idx="${i}" data-fid="w-${ex.id}-${i}" value="${s.weight || ''}" placeholder="0" aria-label="Peso serie ${i + 1}">
          <input class="num" inputmode="numeric" data-input="set-goal" data-ex="${ex.id}" data-idx="${i}" data-fid="g-${ex.id}-${i}" value="${s.goal || ''}" placeholder="0" aria-label="Meta serie ${i + 1}">
          <input class="num reps ${ok ? 'ok' : low ? 'low' : ''}" inputmode="numeric" data-input="set-reps" data-ex="${ex.id}" data-idx="${i}" data-fid="r-${ex.id}-${i}" value="${s.reps == null ? '' : s.reps}" aria-label="Repeticiones serie ${i + 1}">
          <span class="set-prev" title="Repeticiones de la semana anterior">${ph === '' ? '–' : ph}</span>
          <span class="set-status ${ok ? 'ok' : low ? 'low' : ''}">${ok ? '✓' : low ? '–' : ''}</span></div>`;
      });
      html += `</div>`;
      html += `<div class="best"><span>Mejor serie <b>${bestTxt(bcur)}</b></span>
        <span class="prev">${bprev ? 'Antes: ' + bestTxt(bprev) + ' (' + weekLabel(bprev.key) + ')' : 'Sin semana anterior para comparar'}</span>
        ${bcmp ? vchip(bcmp) + `<b>${VTXT[bcmp.status]}</b>` : ''}</div>`;
      if (hint)
        html += `<p class="hint">La semana pasada cumpliste todas las metas. Sube +1 rep o más peso.
          <button class="link" data-action="bump-goal:${ex.id}">Subir meta +1 rep</button></p>`;
      html += `<div class="ex-actions">
        <button class="btn small" data-action="add-set:${ex.id}">+ Serie</button>
        <button class="btn small" data-action="del-set:${ex.id}" ${ex.sets.length <= 1 ? 'disabled' : ''}>− Serie</button>
        <button class="btn small danger" data-action="del-ex:${ex.id}">Eliminar</button></div></section>`;
    });

    html += `<form class="card form" id="add-ex" data-form="add-exercise"><h2>Nuevo ejercicio</h2>
      <label class="field"><span>Nombre</span><input name="name" required placeholder="Ej. Press banca" autocomplete="off"></label>
      <div class="grid3">
        <label class="field"><span>Series</span><input name="sets" type="number" min="1" max="12" value="3" inputmode="numeric"></label>
        <label class="field"><span>Peso (kg)</span><input name="weight" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>Repeticiones</span><input name="goal" type="number" min="1" max="100" value="10" inputmode="numeric"></label>
      </div>
      <label class="field"><span>Día</span><select name="dow">
        <option value="" ${typeof ui.day === 'number' ? '' : 'selected'}>Sin día</option>
        ${FA.DOW_NAMES.map((n, i) => `<option value="${i}" ${ui.day === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="btn primary block" type="submit">Agregar ejercicio</button>
      <p class="foot">Lo que agregues aquí se replica automáticamente en las semanas siguientes, con las repeticiones vacías.</p></form>`;
    return html;
  };


  /* ---------- Comparativas de 2 semanas ---------- */
  const PV = { up: 'Te fue bien', same: 'Sin cambios', down: 'Te fue mal', nodata: 'Sin datos' };
  const pchip = (st, text) => {
    const cls = st === 'up' ? 'up' : st === 'down' ? 'down' : 'flat';
    return `<span class="chip ${cls}">${st === 'up' ? '▲' : st === 'down' ? '▼' : '●'} ${esc(text)}</span>`;
  };
  const pcounts = (c) => `${c.up}↑ ${c.same}= ${c.down}↓`;

  function pairBody(p) {
    let h = `<div class="pair-weeks"><div><b>Semana ${p.aNum}</b><span>${weekLabel(p.aKey)}</span></div>
      <i>vs</i><div><b>Semana ${p.bNum}</b><span>${p.bExists ? weekLabel(p.bKey) : 'aún sin registro'}</span></div></div>`;
    if (!p.rows.length) return h + '<p class="muted">Todavía no hay ejercicios en estas semanas.</p>';
    p.days.forEach((d) => {
      h += `<div class="pday"><div class="pday-head"><strong>${d.name}</strong>${p.bExists ? pchip(d.status, PV[d.status]) : ''}</div>
        <div class="ptable"><div class="ptr th"><span>Ejercicio</span><span>Sem ${p.aNum}</span><span>Sem ${p.bNum}</span><span>Resultado</span></div>`;
      d.rows.forEach((r) => {
        h += `<div class="ptr"><span class="pn">${esc(r.name)}</span><span>${r.a ? bestTxt(r.a) : '—'}</span><span>${r.b ? bestTxt(r.b) : '—'}</span>
          <span>${r.cmp ? vchip(r.cmp) : '<span class="muted">—</span>'}</span></div>`;
      });
      h += '</div></div>';
    });
    if (!p.bExists) return h + '<p class="muted">Aquí ves tu mejor serie de la semana ' + p.aNum + '. Los rasgos generales aparecen cuando empiece la semana ' + p.bNum + '.</p>';
    // Rasgos generales
    const names = (arr, f) => arr.map((r) => `<b>${esc(r.name)}</b>${f ? ' (' + esc(f(r)) + ')' : ''}`).join(', ');
    const n = p.rows.length - p.counts.nodata;
    const headline = !n ? 'Aún no hay datos en ambas semanas para comparar.'
      : p.status === 'up' ? `En general te fue bien: mejoraste en ${p.counts.up} de ${n} ejercicios.`
      : p.status === 'down' ? `En general te fue mal: retrocediste en ${p.counts.down} de ${n} ejercicios.`
      : `En general te mantuviste: ${p.counts.up} mejoraron y ${p.counts.down} retrocedieron de ${n}.`;
    h += `<div class="pgeneral"><div class="pday-head"><strong>Rasgos generales</strong>${pchip(p.status, PV[p.status])}</div><p>${headline}</p><ul>`;
    if (p.improved.length) h += `<li class="up">Mejoraste en: ${names(p.improved, (r) => r.cmp.text)}.</li>`;
    if (p.same.length) h += `<li>Sin cambio en: ${names(p.same)}.</li>`;
    if (p.worse.length) h += `<li class="down">Retrocediste en: ${names(p.worse, (r) => r.cmp.text)}.</li>`;
    if (p.nodata.length) h += `<li class="muted">Falta registrar: ${names(p.nodata)}.</li>`;
    return h + '</ul></div>';
  }

  function comparativas(S, ui) {
    const list = FA.weeklyComparisons(S, ui.today);
    const first = FA.firstWeekKey(S);
    if (!list.length) {
      return first ? `<section class="card"><div class="card-head"><h2>Comparativa semana con semana</h2></div>
        <p class="muted">Esta es tu <b>semana 1</b>: es la base. Cuando registres la semana 2 verás aquí cómo te fue contra la 1, y así cada semana contra la anterior.</p></section>` : '';
    }
    const open = list.filter((p) => p.open).reverse();
    const archived = list.filter((p) => !p.open).reverse();
    const curEmpty = open.length && !open[0].bHasData;
    let h = '';
    open.forEach((p) => {
      if (!p.bHasData) {
        h += `<section class="card"><div class="card-head"><h2>Semana ${p.bNum} en curso</h2>${pchip('same', 'Por registrar')}</div>
          <p class="muted">Se compara con la semana ${p.aNum} en cuanto llenes tus series. Mientras tanto, abajo tienes el resultado de la semana anterior.</p></section>`;
        return;
      }
      h += `<section class="card pair"><div class="card-head"><h2>Semana ${p.bNum} vs ${p.aNum}</h2>${pchip(p.status, PV[p.status])}</div>
        <p class="foot top">La semana ${p.aNum} es la base. Se compara tu mejor serie (el mayor peso y, con ese peso, el máximo de repeticiones) de cada ejercicio. La semana ${p.bNum} sigue en curso: los resultados cambian mientras registras.</p>
        ${pairBody(p)}</section>`;
    });
    if (archived.length) {
      h += `<div class="arch-title"><h2>Semanas anteriores</h2><span class="muted">${archived.length}</span></div>`;
      archived.forEach((p, i) => {
        h += `<details class="arch" ${i === 0 && curEmpty ? 'open' : ''}><summary><div class="arch-main"><b>Semana ${p.bNum} vs ${p.aNum}</b><small>${weekLabel(p.bKey)}</small></div>
          <div class="arch-end">${pchip(p.status, PV[p.status])}<small>${pcounts(p.counts)}</small></div></summary>
          <div class="arch-body">${pairBody(p)}</div></details>`;
      });
    }
    return h;
  }

  /* ============ PROGRESO ============ */
  FA.viewProgreso = (S, ui) => {
    const keys = FA.sortedWeekKeys(S);
    let html = header('Semana contra semana', 'Progreso');
    if (keys.length === 0 || !keys.some((k) => FA.weekTotals(S.weeks[k]).setsDone > 0)) {
      return html + `<section class="card empty"><h2>Aún no hay datos para comparar</h2>
        <p>Registra repeticiones en Entreno. Después de la segunda semana verás aquí si tus repeticiones suben.</p></section>`;
    }
    html += comparativas(S, ui);
    const metric = ui.metric; // 'reps' | 'vol'
    const last = keys.slice(-10);
    const val = (k) => { const t = FA.weekTotals(S.weeks[k]); return metric === 'reps' ? t.reps : Math.round(t.volume); };
    const items = last.map((k) => ({ label: shortDay(k), value: val(k), partial: k === ui.currentKey }));
    html += `<section class="card"><div class="card-head"><h2>Totales por semana</h2>
      ${seg([['reps', 'Reps'], ['vol', 'Volumen']], metric, 'metric')}</div>
      ${FA.barChart(items, { unit: metric === 'vol' ? '' : '' })}
      <p class="foot">${metric === 'reps' ? 'Suma de repeticiones de todos los ejercicios.' : 'Volumen = peso × repeticiones (kg).'}</p></section>`;

    // Tabla semana vs semana (comparación justa serie a serie)
    html += `<section class="card"><div class="card-head"><h2>Cada semana vs la anterior</h2></div><div class="table">
      <div class="tr th"><span>Semana</span><span>Reps</span><span>Volumen</span><span>Cambio</span></div>`;
    keys.slice(-12).reverse().forEach((k) => {
      const w = S.weeks[k], t = FA.weekTotals(w), p = FA.prevWeek(S, k);
      const c = p ? FA.compareWeeks(w, p).total : null;
      html += `<div class="tr"><span>${weekLabel(k)}${k === ui.currentKey ? ' <em>actual</em>' : ''}</span>
        <span>${fmt(t.reps)}<i>/${fmt(t.goal)}</i></span><span>${fmt(t.volume)}</span>
        <span>${c ? chip(c.pct, pctText(c.pct)) : '<span class="muted">—</span>'}</span></div>`;
    });
    html += `</div><p class="foot">El cambio compara solo las series que llenaste en ambas semanas, para que una semana incompleta no distorsione el resultado.</p></section>`;

    // Por ejercicio
    const ids = [];
    keys.forEach((k) => S.weeks[k].exercises.forEach((e) => { if (!ids.includes(e.id)) ids.push(e.id); }));
    const latestWeek = S.weeks[keys[keys.length - 1]];
    html += `<section class="card"><div class="card-head"><h2>Por ejercicio</h2></div><div class="list">`;
    ids.forEach((id) => {
      const hist = keys.map((k) => ({ k, ex: S.weeks[k].exercises.find((e) => e.id === id) })).filter((h) => h.ex);
      const name = (latestWeek.exercises.find((e) => e.id === id) || hist[hist.length - 1].ex).name;
      const series = hist.slice(-8).map((h) => ({ label: shortDay(h.k), value: FA.exStats(h.ex).reps, partial: h.k === ui.currentKey }));
      // Última comparación con datos en ambas semanas
      let cmp = null;
      for (let i = hist.length - 1; i > 0 && !cmp; i--) cmp = FA.compareExercise(hist[i].ex, hist[i - 1].ex);
      const bcur = FA.bestSet(S.weeks[keys[keys.length - 1]].exercises.find((e) => e.id === id) || hist[hist.length - 1].ex);
      const bcmp = bcur ? FA.compareBest(bcur, FA.prevBest(S, keys[keys.length - 1], id)) : null;
      const trend = hist.slice(-6).map((h) => { const b = FA.bestSet(h.ex); return b ? bestTxt(b) : '—'; }).join(' → ');
      html += `<div class="li col"><div class="li-row"><div class="li-title">${esc(name)}</div>${bcmp ? vchip(bcmp) : cmp ? chip(cmp.pct, pctText(cmp.pct)) : ''}</div>
        ${FA.barChart(series, { height: 120 })}
        <div class="li-sub">Mejor serie por semana: ${esc(trend)}</div></div>`;
    });
    return html + '</div></section>';
  };

  /* ============ NUTRICIÓN ============ */
  const macroBar = (label, val, goal, cls) =>
    `<div class="macro"><div class="macro-top"><span>${label}</span><strong>${fmt(val)}${goal ? ' / ' + fmt(goal) : ''} g</strong></div>${bar(goal ? val / goal : 0, cls)}</div>`;

  FA.viewNutricion = (S, ui) => {
    const tabs = seg([['hoy', 'Hoy'], ['plan', 'Plan'], ['alimentos', 'Alimentos']], ui.nutTab, 'nut');
    let html = header('Peso, calorías y comida', 'Nutrición') + tabs;
    if (ui.nutTab === 'plan') return html + nutPlan(S, ui);
    if (ui.nutTab === 'alimentos') return html + nutFoods(S, ui);
    return html + nutToday(S, ui);
  };

  function nutToday(S, ui) {
    const d = ui.nutDate;
    const isToday = d === ui.today;
    const meals = S.meals[d] || [];
    const sum = FA.sumEntries(meals);
    const lw = FA.latestWeight(S, d);
    const plan = lw ? FA.computePlan(S.profile, lw.weight) : null;
    const target = plan ? plan.target : 0;
    const w = S.body[d] && S.body[d].weight;

    let html = `<div class="week-nav">
      <button class="icon-btn" data-action="nutday:-1" aria-label="Día anterior">‹</button>
      <div class="week-title"><strong>${isToday ? 'Hoy' : longDay(d)}</strong><span>${isToday ? longDay(d) : ''}</span></div>
      <button class="icon-btn" data-action="nutday:1" aria-label="Día siguiente" ${isToday ? 'disabled' : ''}>›</button></div>`;

    html += `<section class="card"><div class="split">
      <div class="center">${FA.ring(target ? sum.kcal / target : 0, { label: fmt(sum.kcal), sub: target ? 'de ' + fmt(target) + ' kcal' : 'kcal', cls: sum.kcal > target * 1.05 && target ? 'warn' : '' })}</div>
      <div class="macros">
        ${macroBar('Proteína', sum.p, plan && plan.protein, '')}
        ${macroBar('Carbohidratos', sum.c, plan && plan.carbs, 'alt')}
        ${macroBar('Grasa', sum.f, plan && plan.fat, 'alt2')}
      </div></div>
      ${plan ? `<p class="foot">${target - sum.kcal >= 0 ? 'Te faltan ' + fmt(target - sum.kcal) + ' kcal' : 'Pasaste tu meta por ' + fmt(sum.kcal - target) + ' kcal'} · objetivo calculado en Plan.</p>` : '<p class="foot">Registra tu peso y completa Plan para ver tu meta diaria.</p>'}
    </section>`;

    html += `<section class="card"><div class="card-head"><h2>Peso del día</h2></div>
      <label class="field inline"><span>Peso (kg)</span>
      <input inputmode="decimal" data-input="body-weight" data-date="${d}" data-fid="bw-${d}" value="${w || ''}" placeholder="${lw ? fmt(lw.weight, 1) : '0.0'}"></label></section>`;

    html += `<section class="card"><div class="card-head"><h2>Comidas</h2></div>`;
    if (!meals.length) html += '<p class="muted">Aún no registras nada este día.</p>';
    else {
      html += '<div class="list">';
      meals.forEach((m) => {
        html += `<div class="li"><div class="li-main"><div class="li-title">${esc(m.name)}</div>
          <div class="li-sub">${m.grams ? fmt(m.grams) + ' g · ' : ''}P ${fmt(m.p, 1)} · C ${fmt(m.c, 1)} · G ${fmt(m.f, 1)}</div></div>
          <div class="li-end"><strong>${fmt(m.kcal)}</strong> <span class="muted">kcal</span>
          <button class="icon-btn small" data-action="del-meal:${m.id}" aria-label="Quitar">×</button></div></div>`;
      });
      html += '</div>';
    }
    const foods = S.foods.slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));
    html += `<form class="form tight" data-form="add-meal">
      <label class="field"><span>Alimento</span><select name="food">${foods.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></label>
      <div class="grid2"><label class="field"><span>Cantidad</span><input name="amount" required inputmode="decimal" placeholder="150"></label>
      <label class="field"><span>Unidad</span><select name="unit"><option value="g">gramos</option><option value="pza">piezas / porciones</option></select></label></div>
      <button class="btn primary block" type="submit">Agregar</button></form>
      <form class="form tight" data-form="quick-kcal"><p class="eyebrow">Calorías rápidas (sin alimento de la lista)</p>
      <div class="grid2"><label class="field"><span>Descripción</span><input name="name" placeholder="Ej. Comida fuera"></label>
      <label class="field"><span>kcal</span><input name="kcal" required inputmode="numeric" placeholder="600"></label></div>
      <button class="btn block" type="submit">Agregar calorías</button></form></section>`;

    // Gráficas
    const days = Array.from({ length: 7 }, (_, i) => FA.addDays(ui.today, i - 6));
    const kitems = days.map((k) => ({ label: shortDay(k), value: FA.sumEntries(S.meals[k]).kcal, partial: k === ui.today }));
    html += `<section class="card"><div class="card-head"><h2>Calorías · 7 días</h2></div>${FA.barChart(kitems, { height: 170 })}</section>`;
    const wk = Object.keys(S.body).filter((k) => S.body[k].weight).sort().slice(-60);
    const wpts = wk.map((k) => ({ label: shortDay(k), value: S.body[k].weight }));
    let wnote = '';
    if (wk.length >= 2) {
      const diff = S.body[wk[wk.length - 1]].weight - S.body[wk[0]].weight;
      wnote = `<p class="foot">${diff > 0 ? '+' : ''}${fmt(diff, 1)} kg desde el ${shortDay(wk[0])}.</p>`;
    }
    html += `<section class="card"><div class="card-head"><h2>Peso corporal</h2></div>
      ${FA.lineChart(wpts, { unit: ' kg', emptyText: 'Registra tu peso para ver la tendencia', refLine: S.profile.goalWeight || null })}${wnote}
      ${S.profile.goalWeight ? '<p class="foot">La línea punteada es tu peso meta.</p>' : ''}</section>`;
    return html;
  }

  function nutPlan(S, ui) {
    const p = S.profile;
    const lw = FA.latestWeight(S);
    const weight = lw ? lw.weight : 0;
    const plan = FA.computePlan(p, weight);
    let html = `<section class="card form"><div class="card-head"><h2>Tu perfil</h2></div>
      <div class="field"><span>Sexo</span>${seg([['m', 'Hombre'], ['f', 'Mujer']], p.sex, 'sex')}</div>
      <div class="grid3">
        <label class="field"><span>Edad</span><input inputmode="numeric" data-input="profile" data-key="age" data-fid="p-age" value="${p.age || ''}"></label>
        <label class="field"><span>Estatura (cm)</span><input inputmode="decimal" data-input="profile" data-key="height" data-fid="p-height" value="${p.height || ''}"></label>
        <label class="field"><span>Peso (kg)</span><input inputmode="decimal" data-input="body-weight" data-date="${ui.today}" data-fid="p-weight" value="${S.body[ui.today] && S.body[ui.today].weight || (lw ? lw.weight : '')}" placeholder="0"></label>
      </div>
      <label class="field"><span>Actividad</span><select data-input="profile" data-key="activity">
        ${FA.ACTIVITY.map((a) => `<option value="${a.v}" ${a.v === p.activity ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
      <label class="field"><span>Peso meta (kg)</span><input inputmode="decimal" data-input="profile" data-key="goalWeight" data-fid="p-goal" value="${p.goalWeight || ''}" placeholder="Ej. 80"></label>
      <div class="field"><span>Ritmo</span>${seg([['0.25', 'Suave'], ['0.5', 'Moderado'], ['0.75', 'Rápido']], String(p.pace), 'pace')}
      <p class="foot">${p.pace} kg por semana</p></div></section>`;

    if (!plan) return html + `<section class="card empty"><h2>Faltan datos</h2><p>Escribe tu peso, edad y estatura para calcular tus calorías.</p></section>`;

    const modeTxt = { volumen: 'Volumen (subir de peso)', definicion: 'Definición (bajar grasa)', mantenimiento: 'Mantenimiento' }[plan.mode];
    html += `<section class="card"><p class="eyebrow">${modeTxt}</p>
      <div class="big">${fmt(plan.target)}<small> kcal al día</small></div>
      <p class="muted">${plan.mode === 'mantenimiento' ? 'Para mantener tu peso actual.' : `${plan.delta > 0 ? '+' : ''}${fmt(plan.delta)} kcal respecto a tu mantenimiento (${fmt(plan.tdee)} kcal).`}</p>
      ${plan.mode !== 'mantenimiento' ? `<p>De <strong>${fmt(weight, 1)} kg</strong> a <strong>${fmt(p.goalWeight, 1)} kg</strong>: unas <strong>${fmt(plan.weeks, 0)} semanas</strong> (~${fmt(plan.weeks / 4.345, 1)} meses) a ${fmt(Math.abs(plan.weeklyChange), 2)} kg/semana.</p>` : ''}
      ${plan.limited ? '<p class="warn-text">Ajusté la meta a un mínimo seguro; para bajar más rápido, alarga el plazo.</p>' : ''}
      <div class="macros-row">
        <div><strong>${plan.protein} g</strong><span>Proteína</span></div>
        <div><strong>${plan.carbs} g</strong><span>Carbohidratos</span></div>
        <div><strong>${plan.fat} g</strong><span>Grasa</span></div></div></section>`;

    html += `<section class="card"><div class="card-head"><h2>Compara ritmos</h2></div><div class="table">
      <div class="tr th"><span>Ritmo</span><span>kcal/día</span><span>Tiempo</span></div>`;
    [[0.25, 'Suave'], [0.5, 'Moderado'], [0.75, 'Rápido']].forEach(([pc, l]) => {
      const x = FA.computePlan(p, weight, pc);
      html += `<div class="tr"><span>${l} <i>${pc} kg/sem</i></span><span>${fmt(x.target)}</span><span>${x.weeks ? fmt(x.weeks, 0) + ' sem' : '—'}</span></div>`;
    });
    html += `</div><p class="foot">Metabolismo basal ${fmt(plan.bmr)} kcal (Mifflin-St Jeor) · gasto diario estimado ${fmt(plan.tdee)} kcal. Son estimaciones: ajusta según cómo responde tu peso cada 2–3 semanas. Para subir de peso, 0.25–0.5 kg/semana limita la grasa ganada.</p></section>`;
    return html;
  }

  function nutFoods(S, ui) {
    const q = (ui.foodQuery || '').toLowerCase();
    const list = S.foods.filter((f) => f.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    let html = `<section class="card"><label class="field"><span>Buscar</span>
      <input type="search" data-input="food-query" data-fid="fq" value="${esc(ui.foodQuery || '')}" placeholder="Pollo, arroz, yogur…"></label>
      <p class="foot">Valores aproximados por 100 g. Pueden variar según marca y preparación.</p>
      <div class="table foods"><div class="tr th"><span>Alimento</span><span>kcal</span><span>P</span><span>C</span><span>G</span><span></span></div>`;
    list.forEach((f) => {
      html += `<div class="tr"><span>${esc(f.name)}${f.piece ? `<i>1 pza ≈ ${f.piece} g</i>` : ''}</span><span><strong>${fmt(f.kcal)}</strong></span>
        <span>${fmt(f.p, 1)}</span><span>${fmt(f.c, 1)}</span><span>${fmt(f.f, 1)}</span>
        <span><button class="icon-btn small" data-action="del-food:${f.id}" aria-label="Eliminar ${esc(f.name)}">×</button></span></div>`;
    });
    if (!list.length) html += '<p class="muted pad">Sin resultados.</p>';
    html += `</div></section>
      <form class="card form" data-form="add-food"><h2>Agregar alimento</h2>
        <p class="foot">Valores por cada 100 g.</p>
        <label class="field"><span>Nombre</span><input name="name" required autocomplete="off" placeholder="Ej. Queso panela"></label>
        <div class="grid2"><label class="field"><span>kcal</span><input name="kcal" required inputmode="decimal"></label>
        <label class="field"><span>Proteína (g)</span><input name="p" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>Carbohidratos (g)</span><input name="c" inputmode="decimal" placeholder="0"></label>
        <label class="field"><span>Grasa (g)</span><input name="f" inputmode="decimal" placeholder="0"></label></div>
        <label class="field"><span>Gramos por pieza (opcional)</span><input name="piece" inputmode="decimal" placeholder="Ej. 50"></label>
        <button class="btn primary block" type="submit">Guardar alimento</button></form>`;
    return html;
  }

  /* ============ AJUSTES ============ */
  FA.viewAjustes = (S) => {
    const nWeeks = Object.keys(S.weeks).length;
    return header('Datos y respaldo', 'Ajustes') + `
    <section class="card"><div class="card-head"><h2>Apariencia</h2>
      ${seg([['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']], S.theme || 'auto', 'theme')}</div>
      <p class="muted">Automático sigue el modo de tu teléfono.</p></section>
    ${FA.Sync ? FA.Sync.card() : ''}
    <section class="card"><div class="card-head"><h2>Respaldo manual</h2></div>
      <p class="muted">Tus datos viven en este dispositivo. Descarga un respaldo para pasarlos a tu computadora o al celular, o para no perderlos.</p>
      <div class="row"><button class="btn primary" data-action="export">Descargar respaldo</button>
      <label class="btn">Importar respaldo<input type="file" accept="application/json,.json" data-input="import" hidden></label></div>
      <p class="foot">${nWeeks} semana${nWeeks === 1 ? '' : 's'} registrada${nWeeks === 1 ? '' : 's'} · ${S.foods.length} alimentos</p></section>
    <section class="card"><div class="card-head"><h2>Rutina de ejemplo</h2></div>
      <p class="muted">Agrega Press banca, Sentadilla y Peso muerto a la semana actual para probar la app.</p>
      <button class="btn" data-action="load-demo">Cargar ejemplo</button></section>
    <section class="card"><div class="card-head"><h2>Borrar todo</h2></div>
      <p class="muted">Elimina entrenos, peso, comidas y alimentos personalizados de este dispositivo.</p>
      <button class="btn danger" data-action="reset">Borrar todos los datos</button></section>
    <p class="foot center">FitnesApp · v0.1</p>`;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FA;
})(typeof window !== 'undefined' ? window : globalThis);
