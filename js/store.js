/* Persistencia local (localStorage) + respaldo en JSON. */
(function (root) {
  'use strict';
  const FA = (root.FA = root.FA || {});
  const KEY = 'fitnesapp.v1';

  FA.Store = {
    load() {
      const base = FA.defaultState();
      try {
        const raw = root.localStorage && root.localStorage.getItem(KEY);
        if (!raw) return base;
        return FA.Store.normalize(JSON.parse(raw));
      } catch (e) {
        console.warn('No se pudo leer el almacenamiento local', e);
        return base;
      }
    },
    save(S) {
      try {
        root.localStorage.setItem(KEY, JSON.stringify(S));
        return true;
      } catch (e) {
        console.warn('No se pudo guardar', e);
        return false;
      }
    },
    /** Completa campos faltantes para tolerar respaldos de versiones anteriores. */
    normalize(d) {
      const base = FA.defaultState();
      if (d && d.weeks && typeof d.weeks === 'object') {
        Object.keys(d.weeks).forEach((k) => (d.weeks[k].exercises || []).forEach((e) => {
          if (e.dow === undefined) e.dow = FA.parseDay(e.day); // migra el texto libre de versiones anteriores
          delete e.day;
        }));
      }
      if (!d || typeof d !== 'object' || typeof d.weeks !== 'object') throw new Error('Archivo no válido');
      return {
        v: 1,
        profile: { ...base.profile, ...(d.profile || {}) },
        weeks: d.weeks || {},
        body: d.body || {},
        foods: Array.isArray(d.foods) && d.foods.length ? d.foods : base.foods,
        meals: d.meals || {},
        updatedAt: Number(d.updatedAt) || 0,
        theme: ['auto', 'light', 'dark'].includes(d.theme) ? d.theme : 'auto',
      };
    },
    exportJSON(S) {
      return JSON.stringify(S, null, 2);
    },
    importJSON(text) {
      return FA.Store.normalize(JSON.parse(text));
    },
    clear() {
      try { root.localStorage.removeItem(KEY); } catch (e) { /* noop */ }
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FA;
})(typeof window !== 'undefined' ? window : globalThis);
