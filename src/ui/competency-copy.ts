import type { LessonLanguage } from "../core/learning/languages.js";
import type { CompetencyState, NextPracticeDirection } from "../core/learning/competencies.js";

const text = (template: string, values: Record<string, string | number>) => Object.entries(values)
  .reduce((result, [key, value]) => result.replaceAll(`{${key}}`, String(value)), template);

export type CompetencyCopy = {
  eyebrow: string;
  title: string;
  intro: string;
  evidenceStrength: string;
  strengths: { sparse: string; growing: string; "multi-context": string };
  states: Record<CompetencyState, string>;
  noEvidence: string;
  noIndependent: string;
  guidedEvidence: string;
  oneIndependent: string;
  independentPositions: string;
  retentionNotAssessed: string;
  retentionCurrent: string;
  transferLimited: string;
  transferFamily: string;
  transferFamilies: string;
  assessment: string;
  supply: string;
  supplyExhausted: string;
  supplyNotPlayable: string;
  reviewWeakened: string;
  historicalPeak: string;
  next: string;
  directions: Record<NextPracticeDirection, string>;
  why: string;
  counts: string;
  success: string;
  advancement: string;
  reinforcement: string;
  legacySeparation: string;
};

export const competencyCopy: Record<LessonLanguage, CompetencyCopy> = {
  en: {
    eyebrow: "COMPETENCY EVIDENCE · VERSION 2",
    title: "What your practice demonstrates",
    intro: "Provisional curriculum rules summarize observed evidence, not cognition or a calibrated rating. Two distinct positions establish independence; delayed review and different-family transfer remain separate.",
    evidenceStrength: "Evidence strength",
    strengths: { sparse: "Sparse evidence", growing: "Several independent positions", "multi-context": "Multiple evidence contexts" },
    states: { Unexplored: "Unexplored", Introduced: "Introduced", Recognized: "Recognized", Independent: "Independent", Retained: "Retained", Transferred: "Transferred", Integrated: "Integrated" },
    noEvidence: "No assessed observation yet.",
    noIndependent: "No independent success has been established yet.",
    guidedEvidence: "Guided or corrected work is recorded, but independence still needs a fresh response.",
    oneIndependent: "One independent observation so far.",
    independentPositions: "Independent application observed in {count} distinct positions.",
    retentionNotAssessed: "Delayed retention has not yet been assessed.",
    retentionCurrent: "Current delayed evidence: {current} review items; historical successes: {total}.",
    transferLimited: "Transfer evidence remains limited.",
    transferFamily: "Neutral observed-new success in 1 distinct authored family.",
    transferFamilies: "Neutral observed-new success in {count} distinct authored families.",
    assessment: "Assessment availability",
    supply: "{authored} authored · {eligible} eligible · {deliverable} currently playable.",
    supplyExhausted: "No unused assessment families are currently available; this is not evidence of weakness.",
    supplyNotPlayable: "Eligible authored positions exist, but no current delivery path can present one under the required response and novelty contract.",
    reviewWeakened: "A later delayed response weakened current retention; earlier independent and transfer evidence remain.",
    historicalPeak: "Historical peak: {state} under the earlier evidence definition.",
    next: "Next practice direction",
    directions: {
      "guided-practice": "Revisit a guided example, then try a fresh response.",
      "independent-application": "Apply the idea independently in another position.",
      "delayed-review": "Return after a meaningful delay for an unaided response.",
      "neutral-assessment": "Try a neutral mixed assessment when an eligible position is available.",
      "actual-play": "Look for the relationship during actual play; lessons alone do not establish integration.",
      maintain: "Keep practicing in varied contexts.",
      "assessment-unavailable": "Use existing practice; no new eligible assessment is currently playable.",
    },
    why: "Why this state?",
    counts: "Independent positions: {independent} · delayed review items: {retained} · transfer families: {transferred}.",
    success: "Observed capability",
    advancement: "Provisional evidence rule",
    reinforcement: "Useful practice",
    legacySeparation: "Lesson responses are summarized by competency above and are not added again to these opening and Blunder Bank totals.",
  },
  zh: {
    eyebrow: "能力证据 · 版本 2",
    title: "你的修习实际展示了什么",
    intro: "临时课程规则只总结观察到的证据，不推断内心认知，也不提供校准评级。两个不同局面可建立独立证据；延迟复习与跨家族迁移分别计算。",
    evidenceStrength: "证据强度",
    strengths: { sparse: "证据尚少", growing: "已有多个独立局面", "multi-context": "已有多种证据语境" },
    states: { Unexplored: "未探索", Introduced: "已接触", Recognized: "能识别", Independent: "能独立应用", Retained: "能保持", Transferred: "能迁移", Integrated: "已整合" },
    noEvidence: "尚无已测评的观察。",
    noIndependent: "尚未建立独立成功证据。",
    guidedEvidence: "引导或纠正后的练习已记录，但仍需新的回应来确认独立性。",
    oneIndependent: "目前有一次独立观察。",
    independentPositions: "已在 {count} 个不同局面中观察到独立应用。",
    retentionNotAssessed: "尚未测评延迟保持。",
    retentionCurrent: "当前延迟证据：{current} 个复习项；历史成功：{total} 个。",
    transferLimited: "迁移证据仍然有限。",
    transferFamily: "已在 1 个不同编写家族中取得中性、观察到的新局面成功。",
    transferFamilies: "已在 {count} 个不同编写家族中取得中性、观察到的新局面成功。",
    assessment: "测评可用性",
    supply: "已编写 {authored} 个 · 符合条件 {eligible} 个 · 当前可玩 {deliverable} 个。",
    supplyExhausted: "当前没有未使用的测评家族；这不代表能力不足。",
    supplyNotPlayable: "仍有符合条件的已编写局面，但当前没有交付路径能在所需回应与新颖性合同下呈现其中之一。",
    reviewWeakened: "后来的延迟回应削弱了当前保持证据；此前的独立与迁移证据仍然保留。",
    historicalPeak: "历史峰值：{state}（依据较早的证据定义）。",
    next: "下一步练习方向",
    directions: {
      "guided-practice": "重看一个引导示例，再尝试新的回应。",
      "independent-application": "在另一个局面中独立应用这个思路。",
      "delayed-review": "经过有意义的间隔后，再进行无辅助回应。",
      "neutral-assessment": "有符合条件的局面时，尝试一次中性混合测评。",
      "actual-play": "在实际对局中寻找这层关系；仅凭课程不能证明整合。",
      maintain: "继续在不同语境中练习。",
      "assessment-unavailable": "使用现有练习；当前没有可玩的新符合条件测评。",
    },
    why: "为什么是这个状态？",
    counts: "独立局面：{independent} · 延迟复习项：{retained} · 迁移家族：{transferred}。",
    success: "观察到的能力",
    advancement: "临时证据规则",
    reinforcement: "有益的练习",
    legacySeparation: "课程回应已在上方按能力总结，不会再次计入这里的开局与错着库总数。",
  },
  fr: {
    eyebrow: "PREUVES DE COMPÉTENCE · VERSION 2",
    title: "Ce que votre pratique démontre",
    intro: "Des règles provisoires résument les observations, sans inférer la cognition ni établir un classement calibré. Deux positions distinctes établissent l’indépendance ; révision différée et transfert entre familles restent distincts.",
    evidenceStrength: "Solidité des preuves",
    strengths: { sparse: "Preuves limitées", growing: "Plusieurs positions indépendantes", "multi-context": "Plusieurs contextes de preuve" },
    states: { Unexplored: "Inexploré", Introduced: "Présenté", Recognized: "Reconnu", Independent: "Indépendant", Retained: "Retenu", Transferred: "Transféré", Integrated: "Intégré" },
    noEvidence: "Aucune observation évaluée pour le moment.",
    noIndependent: "Aucune réussite indépendante n’est encore établie.",
    guidedEvidence: "Le travail guidé ou corrigé est consigné, mais l’indépendance exige une nouvelle réponse.",
    oneIndependent: "Une observation indépendante jusqu’ici.",
    independentPositions: "Application indépendante observée dans {count} positions distinctes.",
    retentionNotAssessed: "La rétention différée n’a pas encore été évaluée.",
    retentionCurrent: "Preuves différées actuelles : {current} éléments de révision ; réussites historiques : {total}.",
    transferLimited: "Les preuves de transfert restent limitées.",
    transferFamily: "Réussite neutre en position nouvelle observée dans 1 famille distincte.",
    transferFamilies: "Réussite neutre en position nouvelle observée dans {count} familles distinctes.",
    assessment: "Disponibilité de l’évaluation",
    supply: "{authored} écrites · {eligible} admissibles · {deliverable} actuellement jouables.",
    supplyExhausted: "Aucune famille d’évaluation inutilisée n’est disponible ; cela ne prouve aucune difficulté.",
    supplyNotPlayable: "Des positions admissibles existent, mais aucun parcours actuel ne peut en présenter une selon le contrat requis de réponse et de nouveauté.",
    reviewWeakened: "Une réponse différée ultérieure a affaibli la rétention actuelle ; les preuves indépendantes et de transfert antérieures demeurent.",
    historicalPeak: "Sommet historique : {state}, selon l’ancienne définition des preuves.",
    next: "Prochaine direction de pratique",
    directions: {
      "guided-practice": "Revoir un exemple guidé, puis essayer une nouvelle réponse.",
      "independent-application": "Appliquer l’idée indépendamment dans une autre position.",
      "delayed-review": "Revenir après un délai significatif pour répondre sans aide.",
      "neutral-assessment": "Essayer une évaluation mixte neutre lorsqu’une position admissible est disponible.",
      "actual-play": "Chercher cette relation en partie réelle ; les leçons seules ne prouvent pas l’intégration.",
      maintain: "Continuer à pratiquer dans des contextes variés.",
      "assessment-unavailable": "Utiliser les exercices existants ; aucune nouvelle évaluation admissible n’est actuellement jouable.",
    },
    why: "Pourquoi cet état ?",
    counts: "Positions indépendantes : {independent} · révisions différées : {retained} · familles de transfert : {transferred}.",
    success: "Capacité observée",
    advancement: "Règle provisoire de preuve",
    reinforcement: "Pratique utile",
    legacySeparation: "Les réponses aux leçons sont résumées par compétence ci-dessus et ne sont pas ajoutées une seconde fois aux totaux d’ouvertures et de la banque d’erreurs.",
  },
  nl: {
    eyebrow: "VAARDIGHEIDSBEWIJS · VERSIE 2",
    title: "Wat je oefening werkelijk laat zien",
    intro: "Voorlopige curriculumregels vatten waarnemingen samen, zonder cognitie te veronderstellen of een gekalibreerde rating te geven. Twee verschillende stellingen leveren onafhankelijk bewijs; vertraagde herhaling en overdracht tussen families blijven apart.",
    evidenceStrength: "Sterkte van bewijs",
    strengths: { sparse: "Beperkt bewijs", growing: "Meerdere onafhankelijke stellingen", "multi-context": "Meerdere bewijscontexten" },
    states: { Unexplored: "Onverkend", Introduced: "Geïntroduceerd", Recognized: "Herkend", Independent: "Onafhankelijk", Retained: "Behouden", Transferred: "Overgedragen", Integrated: "Geïntegreerd" },
    noEvidence: "Nog geen beoordeelde observatie.",
    noIndependent: "Er is nog geen onafhankelijk succes vastgesteld.",
    guidedEvidence: "Begeleid of gecorrigeerd werk is bewaard, maar onafhankelijkheid vraagt een nieuwe reactie.",
    oneIndependent: "Tot nu toe één onafhankelijke observatie.",
    independentPositions: "Onafhankelijke toepassing waargenomen in {count} verschillende stellingen.",
    retentionNotAssessed: "Vertraagd behoud is nog niet getoetst.",
    retentionCurrent: "Huidig vertraagd bewijs: {current} herhalingsitems; historische successen: {total}.",
    transferLimited: "Het bewijs van overdracht blijft beperkt.",
    transferFamily: "Neutraal succes in waargenomen nieuwe stellingen in 1 verschillende familie.",
    transferFamilies: "Neutraal succes in waargenomen nieuwe stellingen in {count} verschillende families.",
    assessment: "Beschikbaarheid van toetsing",
    supply: "{authored} geschreven · {eligible} in aanmerking komend · {deliverable} nu speelbaar.",
    supplyExhausted: "Er is geen ongebruikte toetsfamilie beschikbaar; dit is geen bewijs van zwakte.",
    supplyNotPlayable: "Er bestaan geschikte stellingen, maar geen huidig leveringspad kan er een tonen onder het vereiste reactie- en nieuwheidscontract.",
    reviewWeakened: "Een latere vertraagde reactie verzwakte het huidige behoud; eerdere onafhankelijke en overdrachtsbevindingen blijven bewaard.",
    historicalPeak: "Historische piek: {state} volgens de eerdere bewijsdefinitie.",
    next: "Volgende oefenrichting",
    directions: {
      "guided-practice": "Bekijk een begeleid voorbeeld opnieuw en probeer daarna een nieuwe reactie.",
      "independent-application": "Pas het idee onafhankelijk toe in een andere stelling.",
      "delayed-review": "Kom na een zinvolle tussenpoos terug voor een reactie zonder hulp.",
      "neutral-assessment": "Probeer een neutrale gemengde toets zodra een geschikte stelling beschikbaar is.",
      "actual-play": "Zoek het verband tijdens echt spel; lessen alleen bewijzen geen integratie.",
      maintain: "Blijf in uiteenlopende contexten oefenen.",
      "assessment-unavailable": "Gebruik bestaande oefeningen; er is nu geen nieuwe geschikte toets speelbaar.",
    },
    why: "Waarom deze status?",
    counts: "Onafhankelijke stellingen: {independent} · vertraagde herhalingsitems: {retained} · overdrachtsfamilies: {transferred}.",
    success: "Waargenomen vermogen",
    advancement: "Voorlopige bewijsregel",
    reinforcement: "Nuttige oefening",
    legacySeparation: "Lesreacties worden hierboven per vaardigheid samengevat en niet opnieuw opgeteld bij deze openings- en foutenbanktotalen.",
  },
};

export function competencyText(template: string, values: Record<string, string | number>) {
  return text(template, values);
}
