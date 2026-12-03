import test from "node:test";
import assert from "node:assert/strict";
import { translateText } from "../../dist/assets/ui/localization.js";

const explanation = "The pawn occupies the center and opens diagonals for the queen and the f1 bishop.";

test("static interface and course dictionaries cover every supported locale", () => {
  for (const language of ["zh", "fr", "nl"]) {
    for (const source of [
      "PRACTICE AGAINST THE ENGINE",
      "Recent practice game restored",
      "That move is not legal in the imagined position. Recalculate the sequence.",
      "Rapid 15+10",
      "Best move, SAN or UCI",
      explanation,
      "The pawn occupies the center and opens diagonals for the queen and f1 bishop.",
    ]) assert.notEqual(translateText(source, language), source, `${language}: ${source}`);
  }
});

test("composed feedback recursively translates explanations, scores, and goals", () => {
  const sources = [
    `Correct: e4. ${explanation}`,
    "Opponent played e5. Black claims matching central space and opens paths for the queen and f8 bishop.",
    "Best · estimated −0.34 percentage points · 82% estimated move accuracy. Preferred e4 (+0.34 pawns); after d5: +0.10 pawns.",
    "Flag fall · Objective not met: Promote your pawn or checkmate.",
    "Correct. The final rook delivers mate: the position was prepared long before the last move.",
    "Recovered recent practice · Engine played e5",
  ];
  for (const language of ["zh", "fr", "nl"]) {
    for (const source of sources) {
      const translated = translateText(source, language);
      assert.notEqual(translated, source, `${language}: ${source}`);
      assert.ok(!translated.includes("pawns"), `${language} score: ${translated}`);
      assert.ok(!translated.includes("Engine played"), `${language} recovery: ${translated}`);
      assert.ok(!translated.includes("Promote your pawn"), `${language} goal: ${translated}`);
    }
  }
});

test("multi-sentence verdicts and readable activity labels do not leak English", () => {
  const independent = "Correct: Qxf7#. Independent transfer is confirmed in this observed-new position.";
  const assisted = "Correct: Qh4#. Assisted completion recorded; independent reassessment is still needed.";
  for (const language of ["zh", "fr", "nl"]) {
    for (const source of [independent, assisted]) {
      const translated = translateText(source, language);
      assert.notEqual(translated, source, `${language}: ${source}`);
      assert.ok(!translated.includes("Independent transfer"), `${language}: ${translated}`);
      assert.ok(!translated.includes("Assisted completion"), `${language}: ${translated}`);
      assert.ok(!translated.includes("observed-new position"), `${language}: ${translated}`);
    }
    for (const source of ["Coordinate Blitz · e4", "Square Color · a1", "Knight Path · b1–f6", "Opening · Italian Game", "Transfer test · mate in one"]) {
      assert.notEqual(translateText(source, language), source, `${language}: ${source}`);
    }
  }
});

test("competency counts, hint levels, and repair prompts translate dynamically", () => {
  const sources = [
    "Hint 3 of 5",
    "4 evidence · 65% confidence",
    "Observed: 2 independent · 1 delayed · 1 observed-new transfer.",
    "A relevant destination is highlighted: f7. Which piece could use it?",
    "The relevant piece begins on d8. Choose its destination.",
    "Ask a concrete question: can you verify a mate in one here?",
  ];
  for (const language of ["zh", "fr", "nl"]) {
    for (const source of sources) {
      const translated = translateText(source, language);
      assert.notEqual(translated, source, `${language}: ${source}`);
      assert.ok(!translated.includes("confidence"), `${language}: ${translated}`);
      assert.ok(!translated.includes("Which piece"), `${language}: ${translated}`);
      assert.ok(!translated.includes("Choose its destination"), `${language}: ${translated}`);
      assert.ok(!translated.includes("concrete question"), `${language}: ${translated}`);
    }
  }
  assert.equal(translateText("Hint 3 of 5", "zh"), "提示 3/5");
  assert.equal(translateText("4 evidence · 65% confidence", "fr"), "4 données · 65 % de confiance");
});


test("coach memory counts and SAN controls translate dynamically", () => {
  const sources = [
    "2/3 moves reviewed · Partial · 1 measured blunder",
    "Show line through Nf3",
    "Estimated mean move accuracy 87% across 4 measured moves · 1 measured blunder.",
    "Remembered partial review · 2 of 3 moves. Saved comparisons and alternatives reopened without rerunning Stockfish.",
  ];
  for (const language of ["zh", "fr", "nl"]) {
    for (const source of sources) {
      const translated = translateText(source, language);
      assert.notEqual(translated, source, `${language}: ${source}`);
      assert.ok(!translated.includes("moves reviewed"), `${language}: ${translated}`);
      assert.ok(!translated.includes("Show line"), `${language}: ${translated}`);
    }
    assert.ok(translateText(sources[1], language).includes("Nf3"));
  }
});

test("absolute-pin coaching and motif-credit limits translate dynamically", () => {
  const sources = [
    "Coach is reviewing Nf3. You can make your next move when ready.",
    "Transfer test · absolute pin",
    "Qh5 is a successful engine-equivalent decision, but it does not demonstrate the target absolute pin. No motif-specific transfer credit is claimed.",
    "Qh5 is a successful engine-equivalent decision, but it does not demonstrate the target absolute pin. No motif-specific competency credit is claimed.",
  ];
  for (const language of ["zh", "fr", "nl"]) {
    for (const source of sources) {
      const translated = translateText(source, language);
      assert.notEqual(translated, source, `${language}: ${source}`);
      assert.ok(!translated.includes("absolute pin"), `${language}: ${translated}`);
      assert.ok(!translated.includes("Coach is reviewing"), `${language}: ${translated}`);
      assert.ok(!translated.includes("credit is claimed"), `${language}: ${translated}`);
    }
  }
});


test("v2 competency definitions and evidence copy are complete in all four locales", async () => {
  const { competencies } = await import("../../dist/assets/core/learning/competencies.js");
  const { competencyCopy, competencyText } = await import("../../dist/assets/ui/competency-copy.js");
  for (const language of ["en", "zh", "fr", "nl"]) {
    const copy = competencyCopy[language];
    assert.ok(copy.intro.length > 40, language);
    assert.ok(copy.legacySeparation.length > 30, language);
    assert.ok(!competencyText(copy.independentPositions, { count: 2 }).includes("{count}"));
    for (const definition of competencies) {
      for (const source of [definition.name, definition.description, definition.successCriteria, definition.advancementEvidence, definition.reinforcement]) {
        if (language !== "en") assert.notEqual(translateText(source, language), source, `${language}: ${source}`);
      }
    }
  }
});


test("living-practice dictionaries have identical complete shapes in all four locales", async () => {
  const { practiceCopy, practiceExtraCopy, practiceText } = await import("../../dist/assets/ui/practice-copy.js");
  const { practiceGoals } = await import("../../dist/assets/core/learning/policy.js");
  const shape = (value) => Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
    item && typeof item === "object" ? shape(item) : typeof item,
  ]));
  const strings = (value) => Object.values(value).flatMap((item) => item && typeof item === "object" ? strings(item) : [item]);
  for (const language of ["en", "zh", "fr", "nl"]) {
    const copy = practiceCopy[language];
    assert.deepEqual(shape(copy), shape(practiceCopy.en), language);
    assert.deepEqual(shape(practiceExtraCopy[language]), shape(practiceExtraCopy.en), language);
    assert.deepEqual(Object.keys(copy.goals), [...practiceGoals], language);
    for (const text of [...strings(copy), ...strings(practiceExtraCopy[language])]) {
      assert.equal(typeof text, "string", language);
      assert.ok(text.trim().length > 0, language);
    }
    const progress = practiceText(copy.progress, { current: 2, total: 3, duration: copy.durations["15"] });
    assert.ok(!/\{(?:current|total|duration)\}/.test(progress), `${language}: ${progress}`);
    if (language !== "en") {
      for (const key of ["heading", "intro", "begin", "resume", "guidance", "storageError", "returnBoard", "glance", "backupReminder"]) {
        assert.notEqual(copy[key], practiceCopy.en[key], `${language}: ${key}`);
      }
      assert.notEqual(practiceExtraCopy[language].relatedLesson, practiceExtraCopy.en.relatedLesson, language);
    }
  }
});
