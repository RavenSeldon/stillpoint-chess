// Sets the saved colours before the first paint, so a light theme never flashes dark. ui.js does the rest.
try {
  const saved = JSON.parse(localStorage.getItem("arena.comfort") || "{}").theme;
  document.documentElement.dataset.palette = ["washi", "palace", "neon", "hours"].includes(saved) ? saved : ({ paper:"washi", ember:"washi", forest:"neon", cosmos:"palace" })[saved] || "redlight";
} catch { document.documentElement.dataset.palette = "redlight"; }
