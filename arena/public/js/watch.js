import { fieldView } from "./field.js";
import { connect, post } from "./net.js";
import { pathView } from "./path.js";
import { intermission, challenge, specs, icon } from "./arena-ui.js";
import { headline, drawRing, roll, Stage } from "./ring.js";
import { $, comfortPanel, h, region } from "./ui.js";

const net = connect("watch"), stage = new Stage($("stage"));
$("comfort").append(comfortPanel());
$("open-comfort").append(icon("settings"));
$("open-comfort").onclick = () => { const d = $("comfort").querySelector("details"); d.open = true; d.scrollIntoView({ block: "center" }); d.querySelector("summary").focus({ preventScroll: true }); };
intermission($("break-studies"));
challenge($("puzzle")); $("enlist").append(icon("arrow"));
net.on("state", status => {
  $("connection").toggleAttribute("data-live",status==="live");
  $("connection").textContent = status==="live" ? "Connected" : "Reconnecting";
  if (status !== "live") $("stage").hidden = true;
});
const paint = () => {
  const v = net.view; if (!v) return;
  const open=v.phase==="lobby";
  $("break-studies").hidden = open || v.config.size <= 8 || v.stage.mode !== "bracket" || v.phase === "finished";
  // Once play starts, the people come first. Puzzles and seat links follow.
  const live=!open&&v.config.size>8, bracketEl=$("bracket");
  if(live!==(bracketEl.nextElementSibling===$("beside"))){
    if(live)$("beside").before(bracketEl);else $("break-studies").after(bracketEl);
  }
  $("poster").hidden=!open || v.stage.mode!=="bracket";
  $("puzzle").hidden=!open; $("ring").hidden=open || v.config.size > 8;
  $("headline").textContent=headline(v,net.now()).title;
  $("total").textContent=open?v.entries+" entered · "+v.readyCount+" ready · "+v.config.size+" seats":v.seats.filter(s=>s.playing).length+" remaining";
  region($("name"),v.name,()=>v.name==="Last Board Standing"?["Last Board",h("br"),h("em","Standing")]:[v.name]);
  const {w,inc}=v.config.opener;
  region($("specs"),v.config,()=>specs(v.config.size,w===300000&&inc===3000?"5 + 3":"Rehearsal"));
  if(!open && v.config.size <= 8)drawRing($("ring"),v,net.now()); $("roll").textContent=v.config.size <= 8?roll(v):"";
};
net.on("view", (v) => {
  paint(); stage.render(v, (cmd) => net.send({ ...cmd, stageId: v.stage.id })); entry(v);
  if(v.config.size > 8) {
    if(v.phase==="lobby") {
      region($("bracket"),["large",v.id],()=>h(".panel",h("h2","The road to the crown"),
        h("p",v.config.size+" seats, up to "+(v.config.size/2)+" boards at once. If entry closes short, the draw uses the ready field. With an odd number, one person rests in wave one. Lose twice and your run ends. The unbeaten finalist has to lose twice, too."),
        h("p.quiet","Follow a name here after the draw. The stream shows confirmed results and shared positions from completed games.")));
    } else { delete $("bracket").dataset.sig; fieldView($("bracket"),v,{nominate:cmd=>net.send(cmd)}); }
  } else region($("bracket"), [v.id,v.config.size,v.phase,v.wave,v.champion,v.seats,v.bracket], () => pathView(v));
  region($("drawbody"), v.draw, () => [
    h("p", v.draw.seed ? "The secret below was locked in before anyone entered, and chat's word was added after entry closed. Hash the secret and you get the fingerprint. Sort the entrants by SHA-256 of secret|word|entrant and you get the seats." : "The pairings will come from a secret that is already locked in, plus a word from chat. This is the secret's fingerprint. The secret itself is published after the draw so you can check it."),
    h("p.code", `Fingerprint  ${v.draw.commit}`), v.draw.seed && [h("p.code", `Secret  ${v.draw.seed}`), h("p.code", `Word  ${v.draw.phrase}`), h("p.code", `Ready entrants  ${(v.draw.roster || v.draw.order).join(", ")}`), h("p.code", `Order  ${v.draw.order.join(", ")}`)],
  ]);
});
setInterval(paint, 1000);

function entry(v) {
  const compact=v.config.size > 8&&v.phase!=="lobby";
  $("entry").classList.toggle("hf-compact",compact);
  region($("entry"), [v.phase, v.config, v.id, v.inviteOnly], () => {
    if(compact)return h(".row",h("a",{href:"./play"},"My seat"),returnForm());
    if (v.phase !== "lobby") return [h("h2", "Watching is taking part"), h("p", "Follow the circle here. When the host shares a finished position, you can vote or offer a move without using chat."), h("p", h("a", { href: "./play" }, "I have a seat")), returnForm()];
    return [h("h2", "Take a seat"),
      v.config.pilot && h("p", "Two-wave playtest · We’ll pause after wave two. You can keep your games."),
      h("ul.facts", h("li", `${v.config.size} seats, two hearts each. Lose a match and you lose a heart.`), h("li", "Free to enter. Seats are drawn from everyone who is ready."), h("li", "Leave whenever you like. You don't owe a reason.")),
      h("form", { onsubmit: join }, h("label.field", { htmlFor: "alias" }, h("span", "Event name"), h("input#alias", { required: true, minLength: 2, maxLength: 24, autocomplete: "off" }), h("small", "Everyone will see this. It doesn't need to match your Twitch name.")),
        h("p", h("button", { type: "button", onclick: () => { $("alias").value = neutral(); } }, "Pick a neutral name for me")),
        h("label.field", { htmlFor: "code" }, h("span", v.inviteOnly ? "Invitation code" : "Invitation code, if you were given one"), h("input#code", { required: v.inviteOnly, autocomplete: "off", maxLength: 40 })),
        v.config.size > 8 && h("label.tick",
          h("input#no-spotlight", { type: "checkbox", "aria-labelledby": "privacy-label", "aria-describedby": "privacy-hint" }),
          h("span", h("span#privacy-label", "Keep me out of the spotlight"),
            h("small#privacy-hint", "Skip stream features. Your seat and results stay public. Change this any time in My seat."))),
        v.config.adultsOnly && h("label.tick", h("input#adult", { type: "checkbox", required: true }), h("span", "I'm 18 or over")),
        h("label.tick", h("input#agree", { type: "checkbox", required: true }), h("span", "I've read the ", h("a", { href: "./rules", target: "_blank" }, "player rules"))),
        h("p#why.error", { role: "alert" }), h("button.primary", "Take a seat")), returnForm()];
  });
}
const returnForm = () => h("details", h("summary", "Come back to my seat on this device"), h("form", { onsubmit: async (e) => { e.preventDefault(); const r = await post("/api/return", { key: $("rkey").value }); r.ok ? location.assign("./play") : ($("rwhy").textContent = r.message); } },
  h("label.field", { htmlFor: "rkey" }, h("span", "Return key"), h("input#rkey", { required: true, autocomplete: "off" })), h("p#rwhy.error", { role: "alert" }), h("button", "Open my seat")));
async function join(e) {
  e.preventDefault();
  const r = await post("/api/join", { alias: $("alias").value, code: $("code").value || undefined, adult: $("adult")?.checked, rules: $("agree").checked, noSpotlight: $("no-spotlight")?.checked });
  if (r.ok) location.assign("./play"); else $("why").textContent = r.message;
}
export function neutral() {
  const pick = (x) => x[crypto.getRandomValues(new Uint32Array(1))[0] % x.length];
  return `${pick(["Quiet", "Amber", "Tidal", "Mossy", "Lunar", "Paper", "Velvet", "Cedar", "Copper", "Misty"])} ${pick(["Lantern", "Heron", "Comet", "Pebble", "Otter", "Fern", "Harbour", "Sparrow", "Willow", "Kite"])}`;
}
