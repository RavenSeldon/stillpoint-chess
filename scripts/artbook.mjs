import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
// Standalone release attachment. No service worker or network access required.
// Keep the generated copy outside the Pages build and the trainer precache.
const art = [
  [
    "redlight",
    "Red Light",
    "#ff9887",
    "A black knight greets a single winged spark at the edge of a ruby eclipse.",
    "An ivory rook rises above a sea of clouds, surrounded by orbital rings.",
    "A lakeside dojo beneath red lanterns and cherry blossoms.",
    "A crimson queen under a golden eclipse.",
  ],
  [
    "indigo",
    "Neon Dao",
    "#65eee5",
    "A rain dragon curls around a glass rook above the harbour.",
    "A pink butterfly unfolds over a glass pawn in the rain.",
    "A neon dojo reflects in a canal beneath a curtain of pink flowers.",
    "A dark knight overlooks the electric city under a pink moon.",
  ],
  [
    "paper",
    "Lavender Paper",
    "#cdb1ff",
    "A paper crane dips its beak toward a bishop in the lavender hills.",
    "A folded rook stands beside waves of paper.",
    "Wisteria drapes the roof of a folded mountain temple.",
    "A violet paper knight stands beneath a fine golden crescent.",
  ],
  [
    "forest",
    "Forest Quiet",
    "#b8e59d",
    "A stag lowers its antlers to a mossy pawn beside a waterfall.",
    "A luminous moth hovers over a moss-covered rook.",
    "Stepping stones cross a stream toward a dojo under tall cedars.",
    "A kingfisher rests on the crown of an ivory queen.",
  ],
  [
    "ember",
    "Ember Study",
    "#ffbd82",
    "A fox sleeps beside a carved queen in an autumn library.",
    "An amber pawn glows on the pages of a book.",
    "A red bridge leads to a temple among the maple trees.",
    "An owl keeps watch beside an ivory king.",
  ],
  [
    "cosmos",
    "Cosmic Aletheia",
    "#a3cfff",
    "A whale of stars swims past a lapis king and a ringed planet.",
    "A celestial manta ray glides beside a golden pawn.",
    "A telescope at a domed observatory points into the Milky Way.",
    "A marble knight under the golden arcs of an astronomical dial.",
  ],
];
const data = (file) => readFileSync("public/" + file).toString("base64");
const label = ["Today", "Pixy Studies", "Opening Dojo", "Master Games"];
const section = art
  .map(([id, name, tint, ...descriptions], i) => {
    const paths =
      id === "redlight"
        ? ["eclipse", "rook", "grove", "queen"]
        : ["hero", "pixy", "openings", "masters"].map((k) => id + "/" + k);
    const scene = paths.map((path, j) => `
      <figure>
        <button type="button" aria-haspopup="dialog">
          <img decoding="async" loading="lazy" src="data:image/webp;base64,${data("art/" + path + ".webp")}" alt="${descriptions[j]}">
        </button>
        <figcaption>${label[j]}</figcaption>
      </figure>`).join("");
    return `
      <section tabindex="-1" id="${id}" style="--ink:${tint}">
        <h2><small>0${i + 1} / 06</small>${name}<a href="#top" aria-label="Back to themes">↑</a></h2>
        <div class="scenes">${scene}</div>
      </section>`;
  })
  .join("");
const links = art
  .map(([id, name, color]) => `<a style="--ink:${color}" href="#${id}">${name}</a>`)
  .join("");
const page = /* HTML */ `<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <title>Six worlds · Stillpoint</title>
      <style>
        @font-face {
          font-family: Fraunces;
          src: url(data:font/ttf;base64,${data("fonts/fraunces-regular.ttf")});
        }
        * {
          box-sizing: border-box;
        }
        html {
          color-scheme: dark;
          background: #100d14;
          color: #fff3e8;
          --ink: #ffad98;
          font:
            17px/1.5 system-ui,
            sans-serif;
        }
        body {
          margin: auto;
          width: min(92vw, 1200px);
          padding: clamp(20px, 4vw, 66px) 0;
        }
        h1,
        h2 {
          font:
            400 clamp(35px, 5vw, 70px)/1.07 Fraunces,
            Georgia,
            serif;
          letter-spacing: -0.045em;
          margin: 12px 0 16px;
        }
        h2 {
          font-size: clamp(26px, 4vw, 44px);
          color: var(--ink);
          display: flex;
          gap: 15px;
          align-items: center;
          flex-wrap: wrap;
        }
        small,
        figcaption {
          font: 14px/1.4 monospace;
          letter-spacing: 0.08em;
          color: var(--ink);
        }
        header p {
          color: #e4d8de;
          margin: 0 0 20px;
        }
        nav,
        footer {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
        }
        a,
        button {
          color: var(--ink);
          background: #191621;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 44px;
          padding: 9px 15px;
          border: 1px solid #544957;
          border-radius: 99px;
          font: inherit;
          cursor: pointer;
        }
        a:hover,
        button:hover {
          border-color: var(--ink);
        }
        :focus-visible {
          outline: 3px solid #fff;
          outline-offset: 4px;
        }
        section {
          padding: 24px 0;
          border-top: 1px solid #483946;
          margin-top: 32px;
        }
        h2 a {
          margin-left: auto;
          padding: 0;
          width: 44px;
          font: 22px system-ui;
        }
        .scenes {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
        }
        figure {
          margin: 0;
        }
        figure:first-child {
          grid-column: 1/-1;
        }
        figure button {
          overflow: hidden;
          padding: 0;
          display: block;
          width: 100%;
          border-radius: 13px;
        }
        img {
          display: block;
          width: 100%;
          height: auto;
          aspect-ratio: 3/1;
          object-fit: contain;
        }
        figcaption {
          padding: 7px 2px;
          color: #e4d8de;
        }
        dialog {
          border: 0;
          padding: 12px;
          width: 96vw;
          max-width: 96vw;
          background: #100d14;
          color: inherit;
          border-radius: 16px;
        }
        dialog::backdrop {
          background: #07060afa;
        }
        dialog img {
          max-height: 68vh;
        }
        dialog div {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          flex-wrap: wrap;
          margin-top: 12px;
        }
        body:has(dialog[open]) {
          overflow: hidden;
        }
        footer {
          font-size: 14px;
          color: #e4d8de;
        }
        details {
          width: 100%;
        }
        summary {
          cursor: pointer;
          min-height: 44px;
        }
        pre {
          white-space: pre-wrap;
        }
        @media (max-width: 720px) {
          .scenes {
            grid-template-columns: 1fr;
          }
          h2 small {
            width: 100%;
          }
          nav a {
            padding-inline: 12px;
          }
          section {
            margin-top: 14px;
          }
          dialog {
            padding: 7px;
          }
          dialog button {
            padding: 8px 10px;
          }
        }
      </style>
    </head>
    <body>
      <header id="top" tabindex="-1">
        <small>STILLPOINT　✦　FIRST LIGHT 2</small>
        <h1>Six worlds, one board.</h1>
        <p>
          Choose a theme or scroll at your own pace. Open any painting to see it
          on its own.
        </p>
        <nav aria-label="Jump to a world">${links}</nav>
      </header>
      <main>${section}</main>
      <footer>
        <p>
          Galactic Pixy Chess · Art direction by Ben Amuwo · Illustrations
          generated with OpenAI ImageGen
        </p>
        <details>
          <summary>Fraunces font licence</summary>
          <pre>
${readFileSync("public/fonts/OFL-Fraunces.txt", "utf8").replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</pre>
        </details>
      </footer>
      <dialog aria-label="Full painting">
        <img alt="" />
        <div>
          <button id="prev">Previous</button
          ><button id="close" autofocus>Close</button
          ><button id="next">Next</button>
        </div>
        <p aria-live="polite"></p>
      </dialog>
      <script>
        const d = document.querySelector("dialog"),
          photo = d.querySelector("img"),
          pictures = [...document.querySelectorAll("figure img")];
        let index = 0;
        function show(i) {
          index = (i + pictures.length) % pictures.length;
          const source = pictures[index];
          photo.src = source.src;
          photo.alt = source.alt;
          d.querySelector("p").textContent =
            index + 1 + " / " + pictures.length + "　" + source.alt;
        }
        pictures.forEach((img, i) => {
          img.parentElement.onclick = () => {
            show(i);
            d.showModal();
          };
        });
        document.querySelector("#close").onclick = () => d.close();
        document.querySelector("#prev").onclick = () => show(index - 1);
        document.querySelector("#next").onclick = () => show(index + 1);
        d.onkeydown = (e) => {
          if (e.key === "ArrowRight") show(index + 1);
          if (e.key === "ArrowLeft") show(index - 1);
        };
      </script>
    </body>
  </html>`;
mkdirSync("artifacts", { recursive: true });
const output = "artifacts/Stillpoint-Six-Worlds.html";
writeFileSync(output, page);
console.log(output);
