import { connect, post } from "./net.js";
import { mountSeat } from "./play.js";
import { h } from "./ui.js";
const root = document.getElementById("seat"), net = connect("player");
function noSeat(title, message) {
  document.body.classList.remove("shielded");
  document.title = "Stillpoint Arena";
  root.replaceChildren(h("h1", title), h("p", message), h("p", h("a", { href: "./" }, "Go to the room")));
}
net.on("refused", () => noSeat("No seat in this browser", "Take a seat in the room, or use your return key there if you started on another device."));
net.on("view", v => {
  if (v.me) return;
  net.close();
  noSeat("Your seat has been released", "You can still watch. To enter an invitation-only room again, ask the host privately for a new code.");
});
mountSeat(root, net, { returnKey: () => post("/api/return-key") });
