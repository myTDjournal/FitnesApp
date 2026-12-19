/* Alimentos base: valores aproximados por 100 g (tablas tipo USDA).
   `piece` = gramos de una pieza/porción típica (opcional). */
(function (root) {
  'use strict';
  const FA = (root.FA = root.FA || {});

  FA.DEFAULT_FOODS = [
    { id: 'huevo', name: 'Huevo entero', kcal: 143, p: 12.6, c: 0.7, f: 9.5, piece: 50 },
    { id: 'clara', name: 'Clara de huevo', kcal: 52, p: 10.9, c: 0.7, f: 0.2, piece: 33 },
    { id: 'pollo', name: 'Pechuga de pollo (cocida)', kcal: 165, p: 31, c: 0, f: 3.6 },
    { id: 'res', name: 'Carne de res magra (cocida)', kcal: 217, p: 26, c: 0, f: 12 },
    { id: 'atun', name: 'Atún en agua', kcal: 116, p: 26, c: 0, f: 0.8, piece: 120 },
    { id: 'salmon', name: 'Salmón (cocido)', kcal: 206, p: 22, c: 0, f: 12 },
    { id: 'arroz', name: 'Arroz blanco (cocido)', kcal: 130, p: 2.7, c: 28, f: 0.3 },
    { id: 'arroz-crudo', name: 'Arroz blanco (crudo)', kcal: 365, p: 7.1, c: 80, f: 0.7 },
    { id: 'pasta', name: 'Pasta (cocida)', kcal: 158, p: 5.8, c: 31, f: 0.9 },
    { id: 'avena', name: 'Avena (cruda)', kcal: 389, p: 16.9, c: 66, f: 6.9 },
    { id: 'cereal', name: 'Cereal de hojuelas', kcal: 357, p: 7.5, c: 84, f: 0.4, piece: 40 },
    { id: 'yogur', name: 'Yogur natural', kcal: 61, p: 3.5, c: 4.7, f: 3.3, piece: 125 },
    { id: 'yogur-griego', name: 'Yogur griego natural', kcal: 59, p: 10, c: 3.6, f: 0.4, piece: 150 },
    { id: 'leche', name: 'Leche entera', kcal: 61, p: 3.2, c: 4.8, f: 3.3, piece: 244 },
    { id: 'pan', name: 'Pan integral', kcal: 252, p: 12.5, c: 43, f: 3.5, piece: 30 },
    { id: 'tortilla', name: 'Tortilla de maíz', kcal: 218, p: 5.7, c: 44, f: 2.9, piece: 30 },
    { id: 'papa', name: 'Papa (cocida)', kcal: 87, p: 1.9, c: 20, f: 0.1 },
    { id: 'camote', name: 'Camote (cocido)', kcal: 90, p: 2, c: 21, f: 0.2 },
    { id: 'frijol', name: 'Frijoles negros (cocidos)', kcal: 132, p: 8.9, c: 23.7, f: 0.5 },
    { id: 'platano', name: 'Plátano', kcal: 89, p: 1.1, c: 22.8, f: 0.3, piece: 120 },
    { id: 'manzana', name: 'Manzana', kcal: 52, p: 0.3, c: 13.8, f: 0.2, piece: 180 },
    { id: 'brocoli', name: 'Brócoli', kcal: 34, p: 2.8, c: 6.6, f: 0.4 },
    { id: 'aguacate', name: 'Aguacate', kcal: 160, p: 2, c: 8.5, f: 14.7, piece: 150 },
    { id: 'aceite', name: 'Aceite de oliva', kcal: 884, p: 0, c: 0, f: 100, piece: 14 },
    { id: 'cacahuate', name: 'Crema de cacahuate', kcal: 588, p: 25, c: 20, f: 50, piece: 32 },
    { id: 'almendra', name: 'Almendras', kcal: 579, p: 21, c: 22, f: 50, piece: 28 },
    { id: 'whey', name: 'Proteína en polvo (whey)', kcal: 400, p: 80, c: 8, f: 6, piece: 30 },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = FA;
})(typeof window !== 'undefined' ? window : globalThis);
