import type { LessonLanguage } from "../core/learning/languages.js";

export type CourseUnitId = "safety" | "fork" | "pin" | "mixed";
export type CourseCopy = {
  nav: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  choose: string;
  begin: string;
  resume: string;
  continue: string;
  exit: string;
  endAttempt: string;
  ended: string;
  step: string;
  of: string;
  observation: string;
  instruction: string;
  experiment: string;
  application: string;
  assessment: string;
  reflection: string;
  startObserving: string;
  readExplanation: string;
  tryYourself: string;
  reset: string;
  experimentHelp: string;
  compare: string;
  responseRecorded: string;
  seeReflection: string;
  retry: string;
  hint: string;
  reveal: string;
  answer: string;
  immediateGain: string;
  noImmediateGain: string;
  captureTask: string;
  neutralTask: string;
  moveTask: string;
  sanLabel: string;
  sanPlaceholder: string;
  submitMove: string;
  experimentBadge: string;
  assessmentBadge: string;
  noIndependentCredit: string;
  correct: string;
  incorrect: string;
  invalidMove: string;
  unverified: string;
  alternative: string;
  recaptureAvailable: string;
  recaptureFound: string;
  legalExperiment: string;
  moveLimit: string;
  resumeTitle: string;
  storageError: string;
  saving: string;
  unitComplete: string;
  reviewEligible: string;
  courseComplete: string;
  continuation: string;
  noBestMoveClaim: string;
  captureLoss: string;
  captureGain: string;
  captureBalanced: string;
  alternativeDetail: string;
  phaseTitles: { first: string; contrast: string; apply: string; neutral: string };
  units: Record<CourseUnitId, { name: string; description: string }>;
  explanations: Record<Exclude<CourseUnitId, "mixed">, string>;
  hints: Record<Exclude<CourseUnitId, "mixed">, string>;
  targetFeedback: Record<Exclude<CourseUnitId, "mixed">, string>;
};

export const courseCopy: Record<LessonLanguage, CourseCopy> = {
  en: {
    nav: "Lessons", eyebrow: "GUIDED COURSE · AT YOUR PACE", title: "See one relationship clearly", subtitle: "A calm board, one useful question, and time to test what you notice.", choose: "Choose a short unit", begin: "Begin lesson", resume: "Resume lesson", continue: "Continue", exit: "Save & exit", endAttempt: "End this attempt", ended: "Attempt ended. Its recorded response and review state are preserved.", step: "Step", of: "of",
    observation: "Observe", instruction: "Understand", experiment: "Experiment", application: "Apply", assessment: "Assess", reflection: "Reflect", startObserving: "Start with the board", readExplanation: "Read the explanation", tryYourself: "Try it yourself", reset: "Return to the starting position", experimentHelp: "Play legal moves for either side. Test a capture, a recapture, or a refutation; then return to the start. Nothing here counts as independent assessment.", compare: "Reflect on this experiment", responseRecorded: "Your response is recorded.", seeReflection: "See the reflection", retry: "Try another response", hint: "Show a hint", reveal: "Reveal the answer", answer: "Answer", immediateGain: "Yes, it gains material", noImmediateGain: "No, not after a recapture",
    captureTask: "Consider {move}. Does this capture gain material after accounting for an immediate legal recapture?", neutralTask: "Find a concrete tactical relationship. Its type is not named.", moveTask: "Choose a move, then examine the concrete relationship it creates.", sanLabel: "Move in algebraic notation", sanPlaceholder: "For example, e4", submitMove: "Play move", experimentBadge: "Free exploration · no independent credit", assessmentBadge: "Your response · no answer hints", noIndependentCredit: "Exploration is for looking, not for proving independent recall.", correct: "Objective completed", incorrect: "This response does not complete the narrow objective", invalidMove: "That is not a legal move in this position. Try a legal move or use the board.", unverified: "This legal move has no verified observation for this objective. It is not being called bad chess.", alternative: "Verified alternative observation", recaptureAvailable: "The moved piece can be captured. Can you find a legal reply on its destination square?", recaptureFound: "Recapture found: {move}. The board now shows the consequence.", legalExperiment: "Legal move: {move}. What can the other side do now?", moveLimit: "This short experiment allows four plies. Return to the start to try another line.", resumeTitle: "Your position and assistance are saved", storageError: "The lesson could not be saved. Your last action was not confirmed. Check browser storage and try again.", saving: "Saving…", unitComplete: "Unit complete", reviewEligible: "This response is in the local review history. Later review still requires a fresh response; exploration alone does not establish recall.", courseComplete: "You have completed this short unit. Return whenever you want to look again.", continuation: "Continuation to examine", noBestMoveClaim: "This is a narrow, rules-verified observation, not a claim about the best move or the whole game.", captureLoss: "After {move} {reply}, the initial mover loses {points} material points net.", captureGain: "{move} gains {points} material points, with no immediate legal recapture in the authored position.", captureBalanced: "After {move} {reply}, the net material change is zero.", alternativeDetail: "You demonstrated the verified alternative relationship named here. That does not complete the hidden target objective.", phaseTitles: { first: "Attacked and defended pieces", contrast: "Compare the consequence", apply: "Apply what you noticed", neutral: "Position study" },
    units: {
      safety: { name: "Attacked and defended pieces", description: "Look past the capture and discover whether a legal recapture changes the result." },
      fork: { name: "Fork geometry", description: "Create two attacks, then inspect the reply instead of assuming a gain." },
      pin: { name: "Absolute-pin geometry", description: "Trace the line to the king and distinguish it from pressure on a queen." },
      mixed: { name: "Mixed practice", description: "One position at a time. No tactical family is named before your response." },
    },
    explanations: {
      safety: "A capture is only the beginning of the question. Look at the destination square and ask which opposing piece can legally recapture there. A loose piece has no such immediate answer; a defended piece does.",
      fork: "A fork is concrete double-attack geometry. Name both targets, then ask whether the opponent can capture, escape, or give a forcing reply. The geometry alone never proves material gain.",
      pin: "An absolute pin ties a piece to its own king along a real line. Pressure against a queen is different: the piece may still be legally free to move.",
    },
    hints: {
      safety: "After the displayed capture, list legal opposing moves that land on the same square.",
      fork: "After your candidate move, name two enemy pieces that are attacked at the same time.",
      pin: "Trace outward from the king. Which piece stands on the same line, and which move would create that line?",
    },
    targetFeedback: {
      safety: "{move} completes the capture-safety observation. The decisive check is the legal reply on the destination square.",
      fork: "{move} creates the verified double attack. The continuation is something to examine, not a promise that both targets are lost.",
      pin: "{move} establishes the verified relationship to the king. No material gain is inferred from the pin alone.",
    },
  },
  zh: {
    nav: "课程", eyebrow: "引导课程 · 依你的节奏", title: "看清一层棋局关系", subtitle: "一方安静的棋盘，一个有用的问题，以及检验观察的时间。", choose: "选择一个短单元", begin: "开始课程", resume: "继续课程", continue: "继续", exit: "保存并退出", endAttempt: "结束本次尝试", ended: "本次尝试已结束，已记录的回应与复习状态均已保留。", step: "第", of: "步，共",
    observation: "观察", instruction: "理解", experiment: "实验", application: "应用", assessment: "测评", reflection: "反思", startObserving: "从棋盘开始", readExplanation: "阅读讲解", tryYourself: "亲自试一试", reset: "回到起始局面", experimentHelp: "可以为双方走合法着法。检验吃子、回吃或反驳，然后回到起点。这里的一切都不计为独立测评。", compare: "反思这次实验", responseRecorded: "你的回应已记录。", seeReflection: "查看反思", retry: "尝试另一个回应", hint: "显示提示", reveal: "揭示答案", answer: "答案", immediateGain: "是，可以赢得子力", noImmediateGain: "否，回吃后不能赢子",
    captureTask: "考虑 {move}。计入对方立即的合法回吃后，这次吃子能赢得子力吗？", neutralTask: "找出一个具体的战术关系，本步不会透露其类型。", moveTask: "选择一步棋，再检查它形成的具体关系。", sanLabel: "用代数记谱法输入着法", sanPlaceholder: "例如 e4", submitMove: "走出此步", experimentBadge: "自由探索 · 不计独立信用", assessmentBadge: "你的回应 · 不作答案提示", noIndependentCredit: "探索用于观察，不能证明独立回忆。", correct: "目标已完成", incorrect: "这个回应尚未完成当前的具体目标", invalidMove: "这不是当前局面中的合法着法。请尝试合法着法，或直接在棋盘上操作。", unverified: "这步合法棋没有针对当前目标的已验证观察，我们不会因此断言它是一步坏棋。", alternative: "已验证的替代观察", recaptureAvailable: "落到该格的棋子可以被吃掉。你能找到一步落在同一格的合法回应吗？", recaptureFound: "找到回吃：{move}。棋盘现在显示其后果。", legalExperiment: "合法着法：{move}。另一方现在可以怎样回应？", moveLimit: "这段短实验最多走四步。回到起点即可尝试另一条变化。", resumeTitle: "你的局面与帮助记录均已保存", storageError: "课程无法保存，刚才的操作尚未确认。请检查浏览器存储后重试。", saving: "正在保存……", unitComplete: "单元完成", reviewEligible: "这次回应已写入本地复习记录。之后的复习仍需要新的回应；仅凭探索不能证明回忆。", courseComplete: "你已完成这个短单元。想再次观察时，随时可以回来。", continuation: "继续检查的变化", noBestMoveClaim: "这里只确认由规则验证的具体观察，并不主张某步是全局最佳或能决定整局。", captureLoss: "在 {move} {reply} 之后，先走的一方净损失 {points} 分子力。", captureGain: "{move} 赢得 {points} 分子力，当前局面没有立即的合法回吃。", captureBalanced: "在 {move} {reply} 之后，净子力变化为零。", alternativeDetail: "你展示了这里确认的替代关系，但这不等于完成了原先未公开的目标。", phaseTitles: { first: "受攻击与受保护的棋子", contrast: "比较后续结果", apply: "应用你的观察", neutral: "局面研究" },
    units: {
      safety: { name: "受攻击与受保护的棋子", description: "不要只看吃子本身，去发现合法回吃是否会改变结果。" },
      fork: { name: "击双的几何关系", description: "同时形成两个攻击，再检查对方回应，而不是预设必然得子。" },
      pin: { name: "绝对牵制", description: "沿着直线看清与王的关系，并区分它与对后的压力。" },
      mixed: { name: "混合练习", description: "每次研究一个局面。在你回应之前，不会透露战术类别。" },
    },
    explanations: {
      safety: "吃子只是问题的开始。观察落点格，追问对方哪个棋子能合法地在那里回吃。松子没有这样的立即回应，受保护的棋子则有。",
      fork: "击双是具体的双重攻击几何关系。说出两个目标，再询问对方能否吃子、逃脱或走出强制性回应。仅有几何关系不能证明必然得子。",
      pin: "绝对牵制让一个棋子沿真实线路与自己的王相连。对后的压力不同：被牵制的棋子仍可能在规则上自由移动。",
    },
    hints: {
      safety: "在展示的吃子之后，列出能走到同一格的所有对方合法着法。",
      fork: "走出候选着法后，说出同时受到攻击的两个对方棋子。",
      pin: "从王向外看：哪个棋子位于同一条线上，哪一步能形成这条线？",
    },
    targetFeedback: {
      safety: "{move} 完成了这次吃子安全观察。关键是检查落点格上的合法回应。",
      fork: "{move} 形成了已验证的双重攻击。后续变化需要继续检验，并不意味着两个目标都必然丢失。",
      pin: "{move} 建立了已验证的与王相连的关系。不能仅凭牵制推断得子。",
    },
  },
  fr: {
    nav: "Leçons", eyebrow: "COURS GUIDÉ · À VOTRE RYTHME", title: "Voir clairement une relation", subtitle: "Un échiquier apaisé, une question utile et le temps de tester ce que vous remarquez.", choose: "Choisir une courte unité", begin: "Commencer la leçon", resume: "Reprendre la leçon", continue: "Continuer", exit: "Enregistrer et quitter", endAttempt: "Terminer cette tentative", ended: "Tentative terminée. La réponse enregistrée et l’état de révision sont conservés.", step: "Étape", of: "sur",
    observation: "Observer", instruction: "Comprendre", experiment: "Expérimenter", application: "Appliquer", assessment: "Évaluer", reflection: "Réfléchir", startObserving: "Commencer par l’échiquier", readExplanation: "Lire l’explication", tryYourself: "Essayer vous-même", reset: "Revenir à la position initiale", experimentHelp: "Jouez des coups légaux pour les deux camps. Testez une capture, une reprise ou une réfutation, puis revenez au départ. Rien ici ne compte comme évaluation indépendante.", compare: "Réfléchir à cette expérience", responseRecorded: "Votre réponse est enregistrée.", seeReflection: "Voir la réflexion", retry: "Essayer une autre réponse", hint: "Afficher un indice", reveal: "Révéler la réponse", answer: "Réponse", immediateGain: "Oui, elle gagne du matériel", noImmediateGain: "Non, pas après une reprise",
    captureTask: "Considérez {move}. Cette capture gagne-t-elle du matériel en tenant compte d’une reprise légale immédiate ?", neutralTask: "Trouvez une relation tactique concrète. Son type n’est pas nommé.", moveTask: "Choisissez un coup, puis examinez la relation concrète qu’il crée.", sanLabel: "Coup en notation algébrique", sanPlaceholder: "Par exemple, e4", submitMove: "Jouer le coup", experimentBadge: "Exploration libre · aucun crédit indépendant", assessmentBadge: "Votre réponse · aucun indice de solution", noIndependentCredit: "L’exploration sert à observer, pas à prouver un rappel indépendant.", correct: "Objectif accompli", incorrect: "Cette réponse n’accomplit pas l’objectif précis", invalidMove: "Ce coup n’est pas légal dans cette position. Essayez un coup légal ou utilisez l’échiquier.", unverified: "Ce coup légal n’a aucune observation vérifiée pour cet objectif. Il n’est pas qualifié de mauvais coup.", alternative: "Observation alternative vérifiée", recaptureAvailable: "La pièce déplacée peut être prise. Pouvez-vous trouver une réponse légale sur sa case d’arrivée ?", recaptureFound: "Reprise trouvée : {move}. L’échiquier en montre maintenant la conséquence.", legalExperiment: "Coup légal : {move}. Que peut faire l’autre camp maintenant ?", moveLimit: "Cette courte expérience permet quatre demi-coups. Revenez au départ pour essayer une autre variante.", resumeTitle: "Votre position et votre aide sont enregistrées", storageError: "La leçon n’a pas pu être enregistrée. Votre dernière action n’est pas confirmée. Vérifiez le stockage du navigateur et réessayez.", saving: "Enregistrement…", unitComplete: "Unité terminée", reviewEligible: "Cette réponse figure dans l’historique local de révision. Une révision ultérieure exigera une nouvelle réponse ; l’exploration seule ne prouve pas le rappel.", courseComplete: "Vous avez terminé cette courte unité. Revenez quand vous voulez l’observer à nouveau.", continuation: "Suite à examiner", noBestMoveClaim: "Il s’agit d’une observation précise vérifiée par les règles, et non d’une affirmation sur le meilleur coup ou toute la partie.", captureLoss: "Après {move} {reply}, le premier camp perd {points} points de matériel nets.", captureGain: "{move} gagne {points} points de matériel, sans reprise légale immédiate dans la position étudiée.", captureBalanced: "Après {move} {reply}, la variation matérielle nette est nulle.", alternativeDetail: "Vous avez démontré la relation alternative vérifiée indiquée ici. Cela n’accomplit pas l’objectif cible qui était masqué.", phaseTitles: { first: "Pièces attaquées et défendues", contrast: "Comparer la conséquence", apply: "Appliquer votre observation", neutral: "Étude de position" },
    units: {
      safety: { name: "Pièces attaquées et défendues", description: "Regardez au-delà de la capture et découvrez si une reprise légale change le résultat." },
      fork: { name: "Géométrie de la fourchette", description: "Créez deux attaques, puis examinez la réponse au lieu de présumer un gain." },
      pin: { name: "Géométrie du clouage absolu", description: "Suivez la ligne jusqu’au roi et distinguez ce lien d’une pression sur la dame." },
      mixed: { name: "Exercice mixte", description: "Une position à la fois. Aucune famille tactique n’est nommée avant votre réponse." },
    },
    explanations: {
      safety: "Une capture n’est que le début de la question. Regardez la case d’arrivée et demandez quelle pièce adverse peut légalement y reprendre. Une pièce en prise n’a pas de réponse immédiate de ce type ; une pièce défendue en a une.",
      fork: "Une fourchette est une géométrie concrète de double attaque. Nommez les deux cibles, puis demandez si l’adversaire peut capturer, s’échapper ou jouer une réponse forcée. La géométrie seule ne prouve jamais un gain matériel.",
      pin: "Un clouage absolu lie une pièce à son propre roi sur une ligne réelle. La pression contre une dame est différente : la pièce peut rester légalement libre de bouger.",
    },
    hints: {
      safety: "Après la capture indiquée, énumérez les coups adverses légaux qui aboutissent sur la même case.",
      fork: "Après votre coup candidat, nommez deux pièces adverses attaquées simultanément.",
      pin: "Partez du roi et suivez la ligne. Quelle pièce s’y trouve, et quel coup créerait cette ligne ?",
    },
    targetFeedback: {
      safety: "{move} accomplit l’observation de sécurité de la capture. Le contrôle décisif est la réponse légale sur la case d’arrivée.",
      fork: "{move} crée la double attaque vérifiée. La suite doit être examinée ; elle ne promet pas la perte des deux cibles.",
      pin: "{move} établit la relation vérifiée avec le roi. Aucun gain matériel n’est déduit du seul clouage.",
    },
  },
  nl: {
    nav: "Lessen", eyebrow: "BEGELEIDE CURSUS · IN JOUW TEMPO", title: "Zie één verband helder", subtitle: "Een rustig bord, één nuttige vraag en tijd om te toetsen wat je opmerkt.", choose: "Kies een korte les", begin: "Les beginnen", resume: "Les hervatten", continue: "Doorgaan", exit: "Opslaan en afsluiten", endAttempt: "Deze poging beëindigen", ended: "Poging beëindigd. De vastgelegde reactie en herhalingsstatus blijven bewaard.", step: "Stap", of: "van",
    observation: "Observeren", instruction: "Begrijpen", experiment: "Experimenteren", application: "Toepassen", assessment: "Toetsen", reflection: "Reflecteren", startObserving: "Begin bij het bord", readExplanation: "Lees de uitleg", tryYourself: "Zelf proberen", reset: "Terug naar de beginstelling", experimentHelp: "Speel legale zetten voor beide partijen. Toets een slagzet, een hernieuwde slag of een weerlegging en ga daarna terug naar het begin. Niets hiervan telt als onafhankelijke toetsing.", compare: "Reflecteer op dit experiment", responseRecorded: "Je reactie is vastgelegd.", seeReflection: "Bekijk de reflectie", retry: "Probeer een andere reactie", hint: "Toon een hint", reveal: "Antwoord onthullen", answer: "Antwoord", immediateGain: "Ja, dit wint materiaal", noImmediateGain: "Nee, niet na een terugslag",
    captureTask: "Bekijk {move}. Wint deze slagzet materiaal als je een onmiddellijke legale terugslag meerekent?", neutralTask: "Vind een concreet tactisch verband. Het type wordt niet genoemd.", moveTask: "Kies een zet en onderzoek het concrete verband dat daardoor ontstaat.", sanLabel: "Zet in algebraïsche notatie", sanPlaceholder: "Bijvoorbeeld e4", submitMove: "Speel de zet", experimentBadge: "Vrije verkenning · geen onafhankelijk bewijs", assessmentBadge: "Jouw reactie · geen antwoordhints", noIndependentCredit: "Verkennen is bedoeld om te kijken, niet om onafhankelijke herinnering te bewijzen.", correct: "Doel bereikt", incorrect: "Deze reactie bereikt het precieze doel niet", invalidMove: "Dit is geen legale zet in deze stelling. Probeer een legale zet of gebruik het bord.", unverified: "Voor deze legale zet is geen observatie voor dit doel geverifieerd. We noemen de zet daarom geen slechte zet.", alternative: "Geverifieerde alternatieve observatie", recaptureAvailable: "Het verplaatste stuk kan worden geslagen. Vind je een legale reactie op het aankomstveld?", recaptureFound: "Terugslag gevonden: {move}. Het bord toont nu het gevolg.", legalExperiment: "Legale zet: {move}. Wat kan de andere partij nu doen?", moveLimit: "Dit korte experiment staat vier halve zetten toe. Ga terug naar het begin om een andere variant te proberen.", resumeTitle: "Je stelling en gebruikte hulp zijn opgeslagen", storageError: "De les kon niet worden opgeslagen. Je laatste actie is niet bevestigd. Controleer de browseropslag en probeer opnieuw.", saving: "Opslaan…", unitComplete: "Les voltooid", reviewEligible: "Deze reactie staat in de lokale herhalingsgeschiedenis. Latere herhaling vraagt nog steeds een nieuwe reactie; alleen verkennen bewijst geen herinnering.", courseComplete: "Je hebt deze korte les voltooid. Kom gerust terug om opnieuw te kijken.", continuation: "Te onderzoeken voortzetting", noBestMoveClaim: "Dit is een precieze, door de regels geverifieerde observatie, geen bewering over de beste zet of de hele partij.", captureLoss: "Na {move} {reply} verliest de eerste partij netto {points} materiaalpunten.", captureGain: "{move} wint {points} materiaalpunten en er is geen onmiddellijke legale terugslag in de bestudeerde stelling.", captureBalanced: "Na {move} {reply} is de netto materiaalverandering nul.", alternativeDetail: "Je hebt het hier genoemde alternatieve verband aangetoond. Daarmee bereik je niet het verborgen hoofddoel.", phaseTitles: { first: "Aangevallen en verdedigde stukken", contrast: "Vergelijk het gevolg", apply: "Pas je observatie toe", neutral: "Stellingsonderzoek" },
    units: {
      safety: { name: "Aangevallen en verdedigde stukken", description: "Kijk verder dan de slagzet en ontdek of een legale terugslag het resultaat verandert." },
      fork: { name: "Vorkgeometrie", description: "Creëer twee aanvallen en onderzoek daarna het antwoord in plaats van winst aan te nemen." },
      pin: { name: "Absolute pinning", description: "Volg de lijn naar de koning en onderscheid dit van druk op de dame." },
      mixed: { name: "Gemengde oefening", description: "Eén stelling tegelijk. Voor je reactie wordt geen tactische familie genoemd." },
    },
    explanations: {
      safety: "Een slagzet is pas het begin van de vraag. Kijk naar het aankomstveld en vraag welk vijandelijk stuk daar legaal kan terugslaan. Een los stuk heeft zo’n onmiddellijk antwoord niet; een verdedigd stuk wel.",
      fork: "Een vork is concrete geometrie van een dubbele aanval. Noem beide doelen en vraag daarna of de tegenstander kan slaan, ontsnappen of een dwingend antwoord kan geven. De geometrie alleen bewijst nooit materiaalwinst.",
      pin: "Een absolute pinning bindt een stuk langs een echte lijn aan de eigen koning. Druk op een dame is anders: dat stuk mag volgens de regels mogelijk nog steeds bewegen.",
    },
    hints: {
      safety: "Noem na de getoonde slagzet de legale vijandelijke zetten die op hetzelfde veld eindigen.",
      fork: "Noem na je kandidaat-zet twee vijandelijke stukken die tegelijk worden aangevallen.",
      pin: "Volg de lijn vanaf de koning. Welk stuk staat op die lijn en welke zet zou die lijn vormen?",
    },
    targetFeedback: {
      safety: "{move} voltooit de observatie van slagveiligheid. De beslissende controle is het legale antwoord op het aankomstveld.",
      fork: "{move} creëert de geverifieerde dubbele aanval. De voortzetting moet worden onderzocht en belooft niet dat beide doelen verloren gaan.",
      pin: "{move} vormt het geverifieerde verband met de koning. Uit de pinning alleen volgt geen materiaalwinst.",
    },
  },
};

export function courseText(template: string, values: Record<string, string | number>) {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}
