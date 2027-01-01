/** Local rehearsal only. A split room lets one real voter decide what comes next. */
import { STUDIES } from "../core/studies.js";

export const studyOptions = ["c", "d", "a", "b"].map((id) => ({
  key: "study:" + id, title: STUDIES[id].title,
}));

export function winningStudy(show, crowd) {
  if (show.mode !== "vote") return studyOptions[0].key;
  const votes = crowd.votes(show);
  return show.options[votes.indexOf(Math.max(...votes))];
}

// Plausible choices, including tempting moves that miss the point of the position.
const ideas = {
  "study:a": ["a2", "Ka2", "a2"],
  "study:b": ["axb6"],
  "study:c": ["b8=Q", "b8=N", "b8=R", "b8=Q", "b8=N", "b8=Q"],
  "study:d": ["Nf7+", "Qg8+", "Qf7", "Nf7+", "Qg8+", "Nf7+"],
};

export function audience(show) {
  if (show.mode === "vote") {
    return Array.from({ length: 12 }, (_, i) => ({ type: "vote", n: 1 + i % show.options.length }));
  }
  if (show.mode !== "moment" || show.step !== 0 || !ideas[show.key]) return [];
  const choices = ideas[show.key];
  return Array.from({ length: 12 }, (_, i) => ({ type: "idea", text: choices[i % choices.length] }));
}
