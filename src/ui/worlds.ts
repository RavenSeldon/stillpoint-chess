import type { LessonLanguage } from "../core/learning/languages.js";
import { themeIds, type Theme } from "../core/storage/db.js";
import { boardKeys, type BlindTier } from "./board.js";
import { pieceImage, type PieceSet } from "./pieces.js";

export const worldNames: Record<Theme, string> = {
  redlight: "Red Light", indigo: "Neon Dao", paper: "Lavender Paper",
  forest: "Forest Quiet", ember: "Ember Study", cosmos: "Cosmic Aletheia",
};

export const worldCopy = {
  en: {
    pieces: "Chess pieces", classic: "Classic",
    themes: "Themes", title: "Choose a theme", close: "Close", keys: "Board controls",
    largeText: "Larger text", reduceMotion: "Reduce motion", quiet: "Quiet view",
    art: {
      redlight: "A winged light brushes a black knight beneath a red eclipse.",
      indigo: "A dragon made of rain curls around a neon rook above the harbour.",
      paper: "A paper crane dips toward a folded bishop among lavender mountains.",
      forest: "A white stag and a mossy stone pawn share a clearing by a waterfall.",
      ember: "A fox dozes on a stack of books beside a walnut queen in autumn light.",
      cosmos: "A whale of stardust glides past a lapis king and a ringed planet.",
    },
  },
  fr: {
    pieces: "Pièces", classic: "Classique",
    themes: "Thèmes", title: "Choisir un thème", close: "Fermer", keys: "Commandes de l’échiquier",
    largeText: "Agrandir le texte", reduceMotion: "Réduire les animations", quiet: "Vue sobre",
    art: {
      redlight: "Une lumière ailée effleure un cavalier noir sous une éclipse rouge.",
      indigo: "Un dragon de pluie s’enroule autour d’une tour de néon au-dessus du port.",
      paper: "Une grue en papier se penche vers un fou en origami dans des montagnes lavande.",
      forest: "Un cerf blanc et un pion de pierre couvert de mousse se côtoient près d’une cascade.",
      ember: "Un renard sommeille sur des livres près d’une dame en noyer dans la lumière d’automne.",
      cosmos: "Une baleine de poussière d’étoiles glisse près d’un roi en lapis-lazuli et d’une planète à anneaux.",
    },
  },
  nl: {
    pieces: "Schaakstukken", classic: "Klassiek",
    themes: "Thema’s", title: "Kies een thema", close: "Sluiten", keys: "Bordbediening",
    largeText: "Grotere tekst", reduceMotion: "Minder beweging", quiet: "Rustige weergave",
    art: {
      redlight: "Een gevleugeld lichtje raakt een zwart paard onder een rode zonsverduistering.",
      indigo: "Een draak van regen krult om een neontoren boven de haven.",
      paper: "Een papieren kraanvogel buigt naar een gevouwen loper tussen de lavendelkleurige bergen.",
      forest: "Een wit hert staat naast een bemoste stenen pion bij een waterval.",
      ember: "Een vos dut op een stapel boeken naast een dame van walnotenhout in het herfstlicht.",
      cosmos: "Een walvis van sterrenstof zweeft langs een koning van lapis lazuli en een planeet met ringen.",
    },
  },
  zh: {
    pieces: "棋子样式", classic: "经典",
    themes: "主题", title: "选择主题", close: "关闭", keys: "棋盘操作",
    largeText: "放大文字", reduceMotion: "减少动态效果", quiet: "清静模式",
    art: {
      redlight: "红色日蚀下，带翅的微光轻触一枚黑马。",
      indigo: "港湾上方，雨水化成的龙盘绕着霓虹闪烁的车。",
      paper: "淡紫色的群山间，一只纸鹤向折纸象俯身。",
      forest: "瀑布旁的林间空地上，白鹿静立在长满苔藓的石兵身边。",
      ember: "秋光中，狐狸在一摞书上打盹，身旁是胡桃木雕成的后。",
      cosmos: "星尘化作的鲸游过青金石雕成的王与一颗带光环的行星。",
    },
  },
} satisfies Record<LessonLanguage, { art: Record<Theme, string> } & Record<string, unknown>>;

type Display = { theme: Theme; largeText: boolean; reduceMotion: boolean; quiet: boolean; pieces: PieceSet };

// The game can be re-rendered by the engine while this native dialog is open.
// Keep the dialog outside the game tree and never rebuild a board to change its colours.
export function chooseWorld(language: LessonLanguage, display: Display, blind: BlindTier,
  change: (preferences: Display) => void, onClose: () => void) {
  const copy = worldCopy[language];
  const dialog = document.createElement("dialog");
  dialog.className = "world-dialog";
  dialog.setAttribute("aria-labelledby", "world-heading");
  dialog.setAttribute("translate", "no");
  const cards = themeIds.map(theme =>
    `<button type="button" data-world="${theme}" aria-pressed="${display.theme === theme}">
      <span class="world-picture" aria-hidden="true"></span>
      <span class="world-name">${worldNames[theme]}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.6"/></svg>
    </button>`).join("");
  const controls = (["quiet", "largeText", "reduceMotion"] as const).map(key =>
    `<label><input type="checkbox" name="${key}" ${display[key] ? "checked" : ""}>${copy[key]}</label>`
  ).join("");
  dialog.innerHTML = `<header><h2 id="world-heading">${copy.title}</h2>
      <button type="button" class="world-close" aria-label="${copy.close}" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="1.8" d="m5 5 14 14M5 19 19 5"/></svg>
      </button></header>
    <div class="world-options">${cards}</div>
    <fieldset class="piece-options"><legend>${copy.pieces}</legend></fieldset>
    <div class="world-comfort">${controls}</div>
    <details><summary>${copy.keys}</summary><p>${boardKeys(language, blind)}</p></details>`;
  dialog.querySelector<HTMLButtonElement>(".world-close")!.onclick = () => dialog.close();
  const pieces = dialog.querySelector("fieldset")!;
  for (const style of ["pixy", "classic"] as const) {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "pieces";
    radio.value = style;
    radio.checked = display.pieces === style;
    radio.onchange = () => {
      if (!radio.checked) return;
      display.pieces = style;
      change(display);
    };
    const sample = document.createElement("span");
    sample.setAttribute("aria-hidden", "true");
    sample.append(pieceImage("w", "n", style), pieceImage("b", "q", style));
    label.append(radio, sample, style === "pixy" ? "Pixy" : copy.classic);
    pieces.append(label);
  }
  const choices = dialog.querySelectorAll<HTMLButtonElement>("[data-world]");
  function describePreviews() {
    choices.forEach(button => {
      if (display.quiet) button.removeAttribute("aria-description");
      else button.setAttribute("aria-description", copy.art[button.dataset.world as Theme]);
    });
  }
  describePreviews();
  choices.forEach(button => {
    button.onclick = () => {
      display.theme = button.dataset.world as Theme;
      change(display);
      dialog.close();
    };
  });
  for (const key of ["quiet", "largeText", "reduceMotion"] as const) {
    const field = dialog.querySelector<HTMLInputElement>(`[name="${key}"]`)!;
    field.onchange = () => {
      display[key] = field.checked;
      if (key === "quiet") describePreviews();
      change(display);
    };
  }
  dialog.onclose = () => {
    dialog.remove();
    onClose();
  };
  document.body.append(dialog);
  dialog.showModal();
}
