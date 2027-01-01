import { BRACKETS } from "../core/bracket.js";

const shades = ["Copper","Sable","Amber","Silver","Velvet","Jade","Coral","Quiet","Misty","Dusk","Cobalt","River"];
const creatures = ["Kite","Otter","Pangolin","Manta","Hare","Orca","Stag","Owl","Ibex","Heron"];
export const rivals = ["Nova","Kitsune","Midas","Vesper","Onyx","Sol","Oracle","Raja",
  ...shades.flatMap(word => creatures.map(species => word+" "+species)),
  ...["Aspen","Garnet","Ice","Indigo","Flint","Golden","Frost","Ash","Snow","Moon","Delta","Ocean","Opal","Sky","Storm","Forest"]
    .flatMap(word=>["Falcon","Ray","Raven","Badger","Orca","Viper","Bison","Lynx"].map(animal=>word+" "+animal))];

// Keep the previous field in order and extend it with 31 × 24 distinct rivals.
for (const colour of "Pearl Pine Sage Solar Lunar Azure Ruby Violet Red White Green Arctic Alpine Blue Lava Bronze Marble Onyx Rust Glass Star Dawn Plum Sun Honey Jet Wind Dune Moss Wild Bright".split(" "))
  for (const animal of "Octopus Kestrel Finch Vole Pika Carp Wren Koala Goose Ibis Oryx Stoat Crab Quail Tern Gecko Shark Crane Spider Seal Moth Eel Turtle Puffin".split(" "))
    rivals.push(colour+" "+animal);

// The broadcast rehearsal deliberately scripts results. No calls to the
// authority and no inference from live games. Each wave uses the real graph.
export function exhibition(size = 100) {
  const names = rivals.slice(0,size);
  [names[0], names[7]]=[names[7], names[0]];
  const field = BRACKETS[size], last = field.matches.at(-1)[1], seats = names.map((alias,i) => ({
    id:"seat"+(i+1), slot:i+1, alias, hearts:2, playing:true
  }));
  const resolved = new Map(seats.map(s=>["S:"+s.slot,s]));
  const matches = [], frames = [];
  const frame = wave => frames.push({
    id:"exhibition"+size, config:{size}, wave, phase:wave===last?"finished":"running",
    seats:seats.map(s=>({...s})), bracket:matches.slice(), champion:wave===last?"Raja":null
  });
  for (const [node,wave,...from] of field.matches) {
    if (wave > frames.length+1) frame(wave-1);
    const [a,b] = from.map(ref=>resolved.get(ref));
    const has = name => [a,b].find(s=>s.alias===name);
    const winner = (wave===1 && has("Kitsune")) || has("Raja") || has("Kitsune") ||
      ((a.slot*13+b.slot*7+wave*5)%11 < 5 ? a : b);
    const loser = winner===a?b:a;
    loser.hearts--; loser.playing=loser.hearts>0;
    resolved.set("W:"+node,winner); resolved.set("L:"+node,loser);
    matches.push({node,wave,from,status:"sealed",winner:winner.id,
      slots:[a,b].map(({id,alias})=>({id,alias}))});
  }
  frame(last);
  return frames;
}

// Background practice boards follow short, legal mating lines. On a human's
// board the opponent always calculates its own reply to the actual position.
const lines = [
  "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7",
  "f2f3 e7e5 g2g4 d8h4",
  "e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6 f3e5 g4d1 c4f7 e8e7 c3d5",
  "e2e4 e7e5 g1f3 b8c6 f1c4 c6d4 f3e5 d8g5 e5f7 g5g2 h1f1 g2e4 c4e2 d4f3"
];
export const miniatures = lines.map(line=>line.split(" "));
