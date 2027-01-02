import type { Color, PieceType } from "../core/chess/Chess.js";
import type { Theme } from "../core/storage/db.js";

export type PieceSet = "pixy" | "classic";
const preference = "stillpoint.pieces.v1";
export function piecePreference(): PieceSet {
  try { return localStorage.getItem(preference) === "classic" ? "classic" : "pixy"; }
  catch { return "pixy"; }
}
export function rememberPieces(set: PieceSet) {
  try { localStorage.setItem(preference, set); } catch { /* Session choice still applies. */ }
}

// Pixy • original silhouettes. The outer shape and values carry the chess
// information. Only the reflected light, metal and jewel change between worlds.
const finishes = {
  // ivory shade, midnight reflection, metal, jewel, jewel light
  redlight: ["#d5a291", "#71334f", "#edab50", "#bc133f", "#ff7480"],
  indigo:   ["#97b5d9", "#444798", "#74ddd8", "#125cb3", "#55fff3"],
  paper:    ["#beacd1", "#614e88", "#d5b0eb", "#8d409c", "#ffc0ee"],
  forest:   ["#9fbf9d", "#25615a", "#d7b566", "#027354", "#6af9ba"],
  ember:    ["#deaa79", "#7a4030", "#ee8d39", "#97340c", "#ffbe4b"],
  cosmos:   ["#a0b1e1", "#3c4b92", "#a6a1ff", "#4d32c3", "#9ebaff"],
} satisfies Record<Theme, string[]>;

function pixy(side: Color, type: PieceType, theme: Theme) {
  const [shade, reflection, metal, gem, shine] = finishes[theme];
  const white = side === "w";
  const ink = "#191422";
  const edge = white ? ink : "#fff1d4";
  const cut = white ? ink : "#f7ddb0";
  const light = white ? "#fff" : "#c5c8ed";
  const body = "url(#enamel)", gold = "url(#alloy)";
  const gradient = (id: string, colors: string[]) =>
    `<linearGradient id="${id}">${colors.map((c, i) =>
      `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  const path = (d: string, fill = body, stroke = edge, width = white ? 4.2 : 2.7) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const line = (d: string, color = cut, width = 3) => path(d, "none", color, width);
  const fill = (d: string, color: string) => path(d, color, "none", 0);
  const pearl = (x: number, y: number, r: number) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${body}" stroke="${edge}" stroke-width="${white ? 3.8 : 2.4}"/>`;
  const jewel = (x: number, y: number, size = 1) =>
    `<g transform="translate(${x} ${y}) scale(${size})">` +
    path("M0 -9 7 0 0 9 -7 0Z", white ? gem : shine, white ? ink : "#fed994", 1.8) +
    fill("M0 -7 0 1 -5 0Z", "#fff4d7") + fill("M0 7 0 1 5 0Z", white ? shade : gem) + "</g>";

  // The low, flared plinth belongs to every piece. The pawn has a smaller foot.
  const foot = (scale = 1) => `<g transform="translate(50 89) scale(${scale} 1) translate(-50 -89)">` +
    path("M23 73 Q50 68 77 73 L85 83 Q88 89 81 90 Q50 93 19 90 Q12 89 15 83Z") +
    fill("M19 83 Q50 79 81 83 L83 87 Q50 90 17 87Z", white ? shade : reflection) +
    line("M19 82 Q50 78 81 82", ink, 3) +
    line("M23 85 Q50 82 77 85", gold, 2.5) + "</g>";
  const stem = path("M34 44 Q37 60 24 70 Q20 74 26 76 Q50 72 74 76 Q80 74 76 70 Q63 60 66 44Z") +
    fill("M41 51 Q42 64 32 70 L42 69 Q47 64 46 51Z", white ? light : reflection) +
    fill("M57 50 Q56 62 66 70 L72 71 Q62 61 62 50Z", white ? shade : ink);

  function sculpture() {
    switch (type) {
      case "p":
        return foot(.82) +
          path("M40 51 Q43 61 29 71 Q25 76 31 76 Q50 73 69 76 Q75 76 71 71 Q57 61 60 51Z") +
          path("M36 48 Q50 45 64 48 Q70 52 64 56 Q50 53 36 56 Q30 52 36 48Z", gold, ink, 3.2) +
          pearl(50, 35, 16) +
          fill("M40 41 Q55 48 63 30 Q67 45 52 48 Q44 48 40 41", white ? shade : ink) +
          line("M41 33 Q42 27 49 26", light, 3.6);
      case "r":
        return foot() +
          path("M31 39 H69 L72 65 L79 72 Q81 77 75 76 Q50 72 25 76 Q19 77 21 72 L28 65Z") +
          line("M29 65 Q50 62 71 65", ink, 3.3) +
          path("M17 17 H31 V28 H41 V17 H59 V28 H69 V17 H83 V38 L72 46 Q50 42 28 46 L17 38Z") +
          line("M22 37 Q50 33 78 37", ink, 3.2) +
          path("M27 42 Q50 38 73 42 V49 Q50 45 27 49Z", gold, ink, 2.8) +
          jewel(50, 55, .78);
      case "b":
        return foot() + stem +
          pearl(50, 13, 6.6) +
          path("M49 16 Q28 28 28 41 Q28 54 50 56 Q72 54 72 41 Q72 31 62 24 L48 39 L44 35 L57 21 L52 16Z") +
          line("M34 42 Q33 34 42 28", light, 2.6) +
          path("M30 51 Q50 46 70 51 Q76 55 70 59 Q50 54 30 59 Q24 55 30 51Z", gold, ink, 3.2) +
          jewel(50, 56, .79);
      case "q":
        return foot() + stem +
          path("M13 26 L35 41 L30 17 L45 36 L50 11 L55 36 L70 17 L65 41 L87 26 L71 57 Q50 51 29 57Z") +
          [[13,25],[30,16],[50,10],[70,16],[87,25]].map(([x,y]) => pearl(x,y,5.1)).join("") +
          path("M29 50 Q50 43 71 50 L69 57 Q50 51 31 57Z", gold, ink, 3) +
          jewel(50, 49, 1.08);
      case "k":
        return foot() + stem +
          path("M45 6 H55 V14 H64 V23 H55 V33 H45 V23 H36 V14 H45Z") +
          path("M27 54 C1 29 28 16 50 35 C72 16 99 29 73 54 L66 59 Q50 54 34 59Z") +
          line("M26 39 Q24 29 36 34", light, 3.2) +
          line("M36 35 Q42 38 44 47 M64 35 Q58 38 56 47", cut, 2.8) +
          path("M29 50 Q50 44 71 50 Q76 55 70 60 Q50 54 30 60 Q24 55 29 50Z", gold, ink, 3) +
          jewel(50, 51);
      case "n":
        return foot() +
          path("M24 76 C24 65 43 62 46 44 L35 49 L25 59 Q15 59 13 50 L24 34 L25 29 L37 21 L35 10 L49 17 L59 10 L59 19 C75 25 84 42 84 67 L76 61 L79 76 Q50 72 24 76Z") +
          fill("M57 22 Q82 35 81 59 L72 50 L75 67 L68 61 Q72 38 57 22", white ? shade : reflection) +
          line("M58 21 Q75 38 68 70", ink, 3.7) +
          line("M52 24 Q66 39 61 58", white ? "#fff" : reflection, 4) +
          line("M46 44 Q52 42 53 36 M20 50 L23 48", cut, 3.2) +
          fill("M30 33 L42 29 L37 36 L32 36Z", white ? ink : shine) +
          path("M32 67 Q48 60 65 52 L66 59 L40 72Z", gold, ink, 2.6) +
          jewel(55, 62, .86);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
    <defs>${gradient("enamel", white
      ? [shade, "#fff4dc", "#fffef5", "#fff9ed", "#ffeed8", shade]
      : ["#100e1b", reflection, "#252135", "#110f1b", "#171325", reflection])}
    ${gradient("alloy", ["#965932", metal, "#fff3bc", metal, "#a76b44"])}</defs>
    <g stroke-linejoin="round" stroke-linecap="round">${sculpture()}</g></svg>`;
}

let theme: Theme = "redlight";
let set: PieceSet = "pixy";
const icons = new Map<string, string>();

function source(key: string, style: PieceSet) {
  if (style === "classic") return new URL(`pieces/${key}.svg`, document.baseURI).href;
  let src = icons.get(key);
  if (!src) {
    const svg = pixy(key[0] as Color, key[1].toLowerCase() as PieceType, theme);
    src = "data:image/svg+xml," + encodeURIComponent(svg);
    icons.set(key, src);
  }
  return src;
}

export function pieceImage(side: Color, type: PieceType, preview?: PieceSet) {
  const image = document.createElement("img");
  const key = side + type.toUpperCase();
  if (!preview) image.dataset.piece = key;
  image.src = source(key, preview ?? set);
  image.alt = "";
  image.draggable = false;
  image.decoding = "async";
  return image;
}

export function dressPieces(nextTheme: Theme, nextSet: PieceSet) {
  if (theme === nextTheme && set === nextSet) return;
  if (theme !== nextTheme) icons.clear();
  theme = nextTheme;
  set = nextSet;
  // Preserve the current selection, keyboard focus, promotion and live game.
  document.querySelectorAll<HTMLImageElement>("img[data-piece]").forEach(image => {
    image.src = source(image.dataset.piece!, set);
  });
}
