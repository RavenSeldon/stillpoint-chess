import type { Theme } from "../core/storage/db.js";
import { worldCopy, worldNames } from "./worlds.js";
import type { LessonLanguage } from "../core/learning/languages.js";

export const redCopy = {
  en: {
    quiet: "Quiet view", show: "Show artwork", menu: "Menu",
    pixy: "Pixy Studies", intro: "Six skies. Find mate in one move.", goal: "Six mates in one",
    dojo: "Learn a line", masters: "12 games · 1858–2020", gallery: "Explore", series: "Galactic Pixy Chess",
  },
  zh: {
    quiet: "清静模式", show: "显示插画", menu: "菜单",
    pixy: "Pixy 棋题", intro: "六片星空，一步将死。", goal: "六道一步杀",
    dojo: "练习开局", masters: "12 局 · 1858–2020", gallery: "探索", series: "星河 Pixy 国际象棋",
  },
  fr: {
    quiet: "Vue sobre", show: "Afficher les illustrations", menu: "Menu",
    pixy: "Études de Pixy", intro: "Six ciels. Faites mat en un coup.", goal: "Six mats en un coup",
    dojo: "Apprendre une ligne", masters: "12 parties · 1858–2020", gallery: "Explorer", series: "Échecs galactiques Pixy",
  },
  nl: {
    quiet: "Rustige weergave", show: "Toon illustraties", menu: "Menu",
    pixy: "Pixy-studies", intro: "Zes sterrenhemels. Zet mat in één zet.", goal: "Zes keer mat in één",
    dojo: "Leer een variant", masters: "12 partijen · 1858–2020", gallery: "Ontdek", series: "Galactisch Pixy-schaak",
  },
} as const;

const paths: Record<string, string> = {
  today: "M2 17h20M6 21h12M5 14a7 7 0 0 1 14 0M12 2v2M3 6l2 2m14 0 2-2M2 13h1m18 0h1",
  path: "M6 20h3c6 0 6-8 0-8H8c-5 0-5-8 0-8h4M17 1l1.6 3.6L22 6l-3.4 1.4L17 11l-1.5-3.6L12 6l3.5-1.4Z M6 20a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  course: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  play: "M5 18c0-5 5-4 6-9l-5 3-3-3 6-5V2c8 0 11 6 10 16ZM4 21h16M9 7h.4",
  pixy: "M11 12Q10 5 2 4q1 7 9 8zM13 12q1-7 9-8-1 7-9 8zM10 14q-6 0-6 6 6-1 6-6zM14 14q6 0 6 6-6-1-6-6zM12 10v6M12 2v3m-1.5-1.5h3",
  openings: "M2 4q10 3 20 0M3 10h18M7 6l-1 15M17 6l1 15M12 6v4M4 21h4m8 0h4",
  visualize: "M1.5 12Q12 -3 22.5 12 12 27 1.5 12ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  endgames: "M5 21h14M6 18l3-6H7m10 0h-2l3 6H6M9 12a5 5 0 1 1 6 0",
  blunders: "M3 4v6h6M3.5 10a9 9 0 1 1 1 8M12 7v6l3 2",
  masters: "M5 17 2 6l6 5 4-8 4 8 6-5-3 11ZM6 21h12",
  settings: "M3 6h4m4 0h10M3 18h10m4 0h4M3 12h11m4 0h3M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  arrow: "M3 12h17m-7-7 7 7-7 7",
  moon: "M19 16A10 10 0 0 1 8 3a9.5 9.5 0 1 0 11 13ZM17 2v7m-3.5-3.5h7",
  star: "M12 1Q12 12 1 12q11 0 11 11 0-11 11-11Q12 12 12 1Z",
  palette: "M12 3a9 9 0 1 0 0 18c1.7 0 2.4-1.5 1.5-2.8-1.4-2-.2-3.7 1.9-3.7h1.9C23.8 14.5 21.3 3 12 3ZM6.8 12.5a.65.65 0 1 1 1.3 0 .65.65 0 0 1-1.3 0m2-4.2a.65.65 0 1 1 1.3 0 .65.65 0 0 1-1.3 0m4.7-.8a.65.65 0 1 1 1.3 0 .65.65 0 0 1-1.3 0m3.1 3.1a.65.65 0 1 1 1.3 0 .65.65 0 0 1-1.3 0",
  spark: "M10 2Q11 10 19 12Q11 13 10 22Q9 13 1 12Q9 11 10 2ZM19 2v6m-3-3h6m-3 11v4m-2-2h4",
  compass: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M16.5 7.5l-2.8 6.2-6.2 2.8 2.8-6.2z",
  undo: "M9 4 3 10l6 6M3 10h12a6 6 0 0 1 0 12h-2",
  restart: "M3 4v6h6M3.4 10a9 9 0 1 1 1.5 7",
  flip: "M4 7h16l-4-4M20 17H4l4 4",
  flag: "M5 22V4m0 1c5-6 9 4 16-1v10c-7 5-11-5-16 1",
  draw: "M4 9h16M4 15h16",
  archive: "M3 3h18v5H3zM5 8v13h14V8M10 12h4",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2",
  copy: "M8 8h13v13H8zM16 5V3H3v13h2",
  download: "M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6",
  upload: "M12 15V2M7 7l5-5 5 5M4 15v6h16v-6",
  delete: "M3 6h18m-12 0V3h6v3M5 6l1.5 15h11L19 6m-9 4v7m4-7v7",
  skip: "M5 5l10 7-10 7zM19 5v14",
  exit: "M10 3H4v18h6M9 12h12m-5-5 5 5-5 5",
  menu: "M3 6h18M3 12h18M3 18h18",
};
export function emblem(id: string) {
  return `<svg class="rl-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`;
}

// Glyphs describe the action, independent of the current language.
const actionIcons: Record<string, string> = {
  "today-start": "spark", "today-skip": "skip", "today-end": "exit",
  "practice-return": "path", "practice-skip": "skip", "practice-end": "exit",
  "new-game": "play", "beginner-e4": "endgames", "flip-board": "flip",
  "takeback": "undo", "resign": "flag", "claim-draw": "draw", "peek": "visualize", "analyze-game": "path",
  "export-pgn": "download", "copy-pgn": "copy", "export-backup": "download",
  "clear-data": "delete", "install-app": "download", "blunder-delete": "delete",
  "walk-mode": "course", "drill-mode": "compass", "study-mode": "course", "guess-mode": "compass",
  "reset-opening": "restart", "opening-restart": "restart", "start-endgame": "endgames",
  "reset-endgame": "restart", "blunder-retry": "restart", "transfer-retry": "restart",
  "opening-hint": "spark", "blunder-hint": "spark", "transfer-hint": "spark",
  "blunder-archive": "archive", "blunder-restore": "undo", "blunder-defer": "clock",
  "master-reveal": "visualize", "sprint-start": "spark",
};
export function actionIcon(id: string) {
  const icon = actionIcons[id];
  return icon ? emblem(icon) : "";
}

// A display preference, independent of saved games and learning evidence.
const artKey = "stillpoint.first-light.quiet-art";
export function quietArt() {
  try { return localStorage.getItem(artKey) === "yes"; } catch { return false; }
}
export function setQuietArt(quiet: boolean) {
  try { localStorage.setItem(artKey, quiet ? "yes" : "no"); } catch { /* This tab still changes. */ }
}
export function artSwitch(language: LessonLanguage, quiet: boolean) {
  const copy = redCopy[language];
  return `<button type="button" id="quiet-art" translate="no">${emblem(quiet ? "today" : "moon")}<span>${quiet ? copy.show : copy.quiet}</span></button>`;
}
export function redHeading(language: LessonLanguage, quiet: boolean, theme: Theme, heading: string, play: string) {
  const copy = redCopy[language];
  const world = worldCopy[language];
  const [first, second] = worldNames[theme].split(" ");
  return `<header class="red-hero">
    <div class="red-identity">
      <div class="red-edition" translate="no"><i></i>First Light 2<i></i></div>
      <div class="red-title" translate="no">${first} <em>${second}</em></div>
      ${quiet ? "" : `<span role="img" translate="no" class="sr-only" aria-label="${world.art[theme]}"></span>`}
      <div class="red-series" translate="no">${emblem("pixy")}${copy.series}</div>
      <h1>${heading}</h1>
      <div class="red-actions"><button type="button" class="btn primary" data-portal="play">${play}${emblem("arrow")}</button>
      <button type="button" id="themes" aria-haspopup="dialog" translate="no" class="btn">${emblem("palette")}${world.themes}</button></div>
    </div>
  </header>`;
}
export function portals(language: LessonLanguage) {
  const copy = redCopy[language];
  const rooms = [["pixy",copy.pixy,copy.goal],["openings","Opening Dojo",copy.dojo],["masters","Master Games",copy.masters]];
  return `<section class="red-rooms" aria-label="${copy.gallery}">${rooms.map(([id,title,desc]) =>
    `<button class="red-portal" type="button" data-portal="${id}">
      <span><strong>${title}</strong><small translate="no">${desc}</small></span>${emblem("arrow")}
    </button>`).join("")}</section>`;
}
