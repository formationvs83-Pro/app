// Jours fériés français + fermetures école, côté client (miroir du backend)
function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const holidayCache = {};
export function joursFeriesFr(year) {
  if (holidayCache[year]) return holidayCache[year];
  const p = easter(year);
  const add = (base, days) => { const x = new Date(base); x.setDate(x.getDate() + days); return x; };
  const set = new Set([
    ymd(new Date(year, 0, 1)),
    ymd(new Date(year, 4, 1)),
    ymd(new Date(year, 4, 8)),
    ymd(new Date(year, 6, 14)),
    ymd(new Date(year, 7, 15)),
    ymd(new Date(year, 10, 1)),
    ymd(new Date(year, 10, 11)),
    ymd(new Date(year, 11, 25)),
    ymd(add(p, 1)),
    ymd(add(p, 39)),
    ymd(add(p, 50)),
  ]);
  holidayCache[year] = set;
  return set;
}

export function estFerme(d) {
  const y = d.getFullYear();
  if (joursFeriesFr(y).has(ymd(d))) return true;
  const month = d.getMonth() + 1;
  const day = d.getDate();
  if (month === 8 && day >= 17) return true;
  if (month === 12 && day >= 17) return true;
  return false;
}

export function isoDate(d) { return ymd(d); }

// Construit une grille de 6 semaines (42 cases) couvrant le mois, démarrant lundi
export function buildMonthGrid(year, month /* 0-based */) {
  const first = new Date(year, month, 1);
  let startOffset = (first.getDay() + 6) % 7; // lundi=0
  const start = new Date(year, month, 1 - startOffset);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push(d);
  }
  return cells;
}

export const MOIS_FR = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
export const JOURS_FR = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
