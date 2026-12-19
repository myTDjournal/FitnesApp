/* Gráficas SVG mínimas, sin librerías. Los colores se controlan por CSS (css/styles.css). */
(function (root) {
  'use strict';
  const FA = (root.FA = root.FA || {});
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n, d = 0) => Number(n).toLocaleString('es-MX', { maximumFractionDigits: d, minimumFractionDigits: 0 });

  /** Anillo de progreso. pct 0..1 (se limita visualmente a 1). */
  FA.ring = (pct, { size = 132, stroke = 12, label = '', sub = '', cls = '' } = {}) => {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const p = Math.max(0, Math.min(1, pct || 0));
    return `<div class="ring ${cls}" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
        <circle class="ring-bg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none"/>
        <circle class="ring-fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none"
          stroke-linecap="round" stroke-dasharray="${(c * p).toFixed(2)} ${c.toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})"/>
      </svg>
      <div class="ring-text"><strong>${esc(label)}</strong><span>${esc(sub)}</span></div></div>`;
  };

  /** Barras. items: [{label, value, partial?}] */
  FA.barChart = (items, { height = 190, unit = '', decimals = 0, emptyText = 'Sin datos todavía' } = {}) => {
    if (!items.length) return `<div class="chart-empty">${esc(emptyText)}</div>`;
    const W = 600, H = height, L = 8, R = 8, T = 24, B = 26;
    const max = Math.max(...items.map((i) => i.value), 1);
    const slot = (W - L - R) / items.length;
    const bw = Math.min(54, slot * 0.58);
    const step = Math.ceil(items.length / 8);
    let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" preserveAspectRatio="xMidYMid meet">`;
    out += `<line class="ch-axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
    items.forEach((it, i) => {
      const h = Math.max(it.value > 0 ? 3 : 0, ((H - T - B) * it.value) / max);
      const x = L + slot * i + (slot - bw) / 2;
      const y = H - B - h;
      out += `<rect class="ch-bar${it.partial ? ' partial' : ''}${i === items.length - 1 ? ' last' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="7"/>`;
      if (items.length <= 12 && it.value > 0)
        out += `<text class="ch-val" x="${(x + bw / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle">${fmt(it.value, decimals)}${unit}</text>`;
      if (i % step === 0 || i === items.length - 1)
        out += `<text class="ch-text" x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(it.label)}</text>`;
    });
    return out + '</svg>';
  };

  /** Línea con área. pts: [{label, value}] (value null se omite). */
  FA.lineChart = (pts, { height = 200, decimals = 1, unit = '', emptyText = 'Sin datos todavía', refLine = null } = {}) => {
    const data = pts.filter((p) => p.value != null);
    if (!data.length) return `<div class="chart-empty">${esc(emptyText)}</div>`;
    const W = 600, H = height, L = 44, R = 14, T = 14, B = 26;
    const vals = data.map((d) => d.value).concat(refLine != null ? [refLine] : []);
    let min = Math.min(...vals), max = Math.max(...vals);
    const pad = (max - min) * 0.18 || Math.max(1, Math.abs(max) * 0.05);
    min -= pad; max += pad;
    const xAt = (i) => (data.length === 1 ? (L + W - R) / 2 : L + ((W - L - R) * i) / (data.length - 1));
    const yAt = (v) => T + (H - T - B) * (1 - (v - min) / (max - min));
    let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" preserveAspectRatio="xMidYMid meet">`;
    for (let g = 0; g <= 3; g++) {
      const v = min + ((max - min) * g) / 3;
      const y = yAt(v);
      out += `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
      out += `<text class="ch-text" x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${fmt(v, decimals)}</text>`;
    }
    if (refLine != null) {
      const y = yAt(refLine);
      out += `<line class="ch-ref" x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    }
    const path = data.map((d, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(d.value).toFixed(1)}`).join(' ');
    if (data.length > 1)
      out += `<path class="ch-area" d="${path} L${xAt(data.length - 1).toFixed(1)},${H - B} L${xAt(0).toFixed(1)},${H - B} Z"/>`;
    out += `<path class="ch-line" d="${path}" fill="none"/>`;
    data.forEach((d, i) => {
      out += `<circle class="ch-dot" cx="${xAt(i).toFixed(1)}" cy="${yAt(d.value).toFixed(1)}" r="${data.length > 25 ? 2.5 : 4}"><title>${esc(d.label)}: ${fmt(d.value, decimals)}${unit}</title></circle>`;
    });
    const step = Math.ceil(data.length / 6);
    data.forEach((d, i) => {
      if (i % step === 0 || i === data.length - 1)
        out += `<text class="ch-text" x="${xAt(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(d.label)}</text>`;
    });
    return out + '</svg>';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FA;
})(typeof window !== 'undefined' ? window : globalThis);
