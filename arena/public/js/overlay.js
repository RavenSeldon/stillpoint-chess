import { broadcast } from "./field.js";
import { connect } from "./net.js";
import { drawRing, roll, Stage, where } from "./ring.js";
import { $, themeOf } from "./ui.js";
// Producer choices, set in the OBS address: /overlay?motion=off  /overlay?sound=on  /overlay?theme=washi
const choice = new URLSearchParams(location.search);
if (choice.get("motion") === "off") document.documentElement.dataset.still = "true";
const sound = choice.get("sound") === "on";
document.documentElement.dataset.palette = themeOf(choice.get("theme")); document.documentElement.dataset.large = "false"; document.documentElement.dataset.type = "serif";
const net = connect("watch"), stage = new Stage($("stage"));
function paint() {
  const v = net.view;
  if (!v || net.status !== "live") {
    $("name").textContent = "Stillpoint Arena";
    $("ring").hidden = $("stage").hidden = true;
    $("roll").textContent = v ? "Reconnecting · Waiting for a fresh update" : "Connecting to the room";
    return;
  }
  $("name").textContent = v.name;
  $("ring").hidden = v.stage.mode !== "bracket";
  const large = v.config.size > 8;
  $("ring").classList.toggle("ring", !large);
  if (large) {
    if (!$("ring").hidden) broadcast($("ring"), v, net.now(), { sound });
    $("roll").textContent = $("ring").hidden ? "" : v.phase === "finished" ? "Every result is at " + where(v) : v.phase === "lobby"
      ? (v.inviteOnly ? "Invited players" : "Free entry") + "   ·   Take a seat at " + where(v)
      : v.chatLive && v.thread?.open ? "Pick the story · !thread "+Math.min(42,v.seats.length)+"   ·   "+(v.chatReplies?"Find a seat · !seat "+Math.min(42,v.seats.length)+"   ·   ":"")+where(v)
      : "Pick a number and follow it at " + where(v);
  } else {
    drawRing($("ring"), v, net.now()); $("roll").textContent = roll(v);
  }
}
net.on("state", paint);
net.on("view", (v) => { paint(); stage.render(v); });
setInterval(paint, 1000);
