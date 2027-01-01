// Keep local preferences separate from earlier releases.
try {
  const saved = JSON.parse(localStorage.getItem("stillpoint.pixy.comfort.v1") || "{}").theme;
  document.documentElement.dataset.palette = ["grove", "redlight", "washi", "palace", "neon", "hours"].includes(saved) ? saved : "grove";
} catch { document.documentElement.dataset.palette = "grove"; }
