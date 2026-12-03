import type { LessonLanguage } from "../core/learning/languages.js";
import type { ActivityKind, PracticeGoal, ReasonCode } from "../core/learning/policy.js";

export type PracticeCopy = {
  eyebrow: string;
  heading: string;
  intro: string;
  recommended: string;
  welcomeBack: string;
  duration: string;
  goal: string;
  goals: Record<PracticeGoal, string>;
  durations: Record<string, string>;
  begin: string;
  resume: string;
  skip: string;
  finish: string;
  leave: string;
  end: string;
  open: string;
  free: string;
  path: string;
  privacy: string;
  returnBoard: string;
  returnBoardReason: string;
  glance: string;
  weeklyActivities: string;
  dueOpeningLines: string;
  evidenceDetail: string;
  baselineDetail: string;
  backupReminder: string;
  session: string;
  progress: string;
  guidance: string;
  complete: string;
  noActivity: string;
  noActivityDetail: string;
  activityFinished: string;
  activitySkipped: string;
  storageError: string;
  kindTitles: Record<ActivityKind, string>;
  reasons: Record<ReasonCode, string>;
};

export const practiceCopy: Record<LessonLanguage, PracticeCopy> = {
  en: {
    eyebrow: "TODAY · YOUR PRACTICE", heading: "One useful move is enough.", intro: "A quiet next step, shaped by evidence on this device—not by a prediction of your potential.",
    recommended: "RECOMMENDED NEXT", welcomeBack: "RESUME YOUR PRACTICE", duration: "Practice length", goal: "Practice goal",
    goals: { adaptive: "Balanced next step", tactics: "Tactical seeing", openings: "Opening recall", visualization: "Board vision", calculation: "Calculation", endgames: "Endgames", study: "Master study", play: "Free play" },
    durations: { "5": "5 minutes", "15": "15 minutes", "30": "30 minutes", open: "Open-ended" },
    begin: "Begin this practice", resume: "Resume practice", skip: "Skip for now", finish: "Mark activity finished", leave: "Return to Today", end: "End session", open: "Open activity", free: "Free practice", path: "View learning path",
    privacy: "PRIVATE & OFFLINE-READY", returnBoard: "Return to your board", returnBoardReason: "Your practice position is still here. Continue when you are ready; there is no clock to beat unless you chose one.",
    glance: "Your practice, at a glance", weeklyActivities: "Learning activities this week", dueOpeningLines: "Opening lines due for review",
    evidenceDetail: "Recommendations use your local games and exercise history. You can inspect the evidence at any time.", baselineDetail: "Start with a gentle baseline. Stillpoint will explain its recommendations as your history grows.", backupReminder: "Everything stays on this device. Export a backup before clearing browser storage.",
    session: "CURRENT PRACTICE", progress: "Activity {current} of {total} · {duration} guide", guidance: "Duration guides composition only. There is no countdown; stop whenever you have had enough.",
    complete: "This practice is complete.", noActivity: "No suitable activity is currently available.", noActivityDetail: "The planned activity is no longer eligible. Nothing was presented or counted; you can choose free practice instead.",
    activityFinished: "Activity completed. The next choice was checked against your latest evidence.", activitySkipped: "Skipped without penalty. This choice will not be forced back immediately.", storageError: "The practice change could not be saved. No session advancement was confirmed.",
    kindTitles: { lesson: "A guided relationship", "lesson-review": "An independent lesson review", "mixed-assessment": "A mixed position", "familiar-practice": "Familiar-position practice", "personal-repair": "A decision from your game", opening: "Opening recall", visualization: "A short board-vision diagnostic", calculation: "Opening-sequence visualization", endgame: "An endgame objective", master: "A master decision", "free-play": "A focused free game" },
    reasons: {
      RESUME_ACTIVE: "Your existing position and assistance record are preserved. Continue that same activity.",
      DUE_RELEARNING: "This review needs a fresh independent response after earlier difficulty.", DUE_DELAYED: "This item is due. Retrieve it without help before adding new material.",
      WEAK_RETENTION: "A delayed response had difficulty. Revisit the same relationship independently; an immediate retry would not prove retention.",
      PERSONAL_RECURRENCE: "This verified relationship appears in more than one decision from your own games. Repair the original decision first.",
      PERSONAL_REPAIR: "This verified decision came from your own game. Revisit it without changing its original provenance.",
      PREREQUISITE_REPAIR: "A small prerequisite observation will make the next task easier to approach.", CONTINUE_UNIT: "Continue the instructional unit you already began, with guidance kept separate from independence.",
      ASSISTANCE_DEPENDENCE: "Several assessed responses used help. Revisit a small example before another independent response.",
      WEAK_TRANSFER: "Your familiar-position evidence is stronger than your observed-new evidence. Try one mixed position without a named theme.",
      SPARSE_EVIDENCE: "There is too little evidence here for a confident choice. Begin with one short, low-burden observation.",
      GOAL_PRACTICE: "This existing activity matches the goal you selected.", FAMILIAR_PRACTICE: "Use a familiar position for practice; this is not presented as new-position transfer.",
      ASSESSMENT_UNAVAILABLE: "No unfamiliar assessment family remains for this objective. Familiar practice is still available.",
      BALANCED_PRACTICE: "A useful existing activity adds variety without inventing a difficulty judgment.",
    },
  },
  zh: {
    eyebrow: "今日 · 你的修习", heading: "一步有用的棋，就足够。", intro: "下一步由这台设备上的实际证据支持，而不是对你潜能的预测。",
    recommended: "建议的下一步", welcomeBack: "继续你的修习", duration: "修习时长", goal: "修习目标",
    goals: { adaptive: "均衡的下一步", tactics: "战术观察", openings: "开局回忆", visualization: "棋盘视觉", calculation: "计算", endgames: "残局", study: "大师研习", play: "自由对弈" },
    durations: { "5": "5 分钟", "15": "15 分钟", "30": "30 分钟", open: "不限时" },
    begin: "开始这次修习", resume: "继续修习", skip: "暂时跳过", finish: "完成当前活动", leave: "返回今日", end: "结束本次修习", open: "打开活动", free: "自由练习", path: "查看学习路径",
    privacy: "私密 · 可离线使用", returnBoard: "返回你的棋盘", returnBoardReason: "你的练习局面仍在这里。准备好时继续即可；除非你自行选择了时限，否则无需赶时间。",
    glance: "你的修习概览", weeklyActivities: "本周学习活动", dueOpeningLines: "待复习开局线路",
    evidenceDetail: "建议来自本机的对局与练习历史，你可以随时查看证据。", baselineDetail: "从温和的基线开始。随着历史积累，Stillpoint 会解释每项建议。", backupReminder: "一切都保留在这台设备上。清除浏览器存储前，请先导出备份。",
    session: "当前修习", progress: "第 {current} 项，共 {total} 项 · 参考时长 {duration}", guidance: "时长只用于组合建议。没有倒计时；觉得足够时，随时可以停下。",
    complete: "这次修习已完成。", noActivity: "当前没有合适的活动。", noActivityDetail: "原计划的活动已不再符合条件。没有展示它，也没有计入记录；你可以改为自由练习。",
    activityFinished: "活动已完成。下一项已根据最新证据重新检查。", activitySkipped: "已跳过，不会受到惩罚；这个选择不会立即被反复推回。", storageError: "修习变更无法保存，本次会话推进尚未确认。",
    kindTitles: { lesson: "一层引导关系", "lesson-review": "一次独立课程复习", "mixed-assessment": "一个混合局面", "familiar-practice": "熟悉局面练习", "personal-repair": "你实际对局中的决策", opening: "开局回忆", visualization: "一次简短的棋盘视觉诊断", calculation: "开局序列可视化", endgame: "一个残局目标", master: "一个大师决策", "free-play": "一盘专注的自由对弈" },
    reasons: {
      RESUME_ACTIVE: "原有局面与帮助记录都已保留，继续同一项活动即可。",
      DUE_RELEARNING: "此前复习遇到困难，现在需要一次新的独立回应。", DUE_DELAYED: "这一项已经到期。先无辅助回忆，再添加新材料。",
      WEAK_RETENTION: "一次延迟回应遇到了困难。请独立重温同一层关系；立即重答不能证明保持。",
      PERSONAL_RECURRENCE: "这层已验证关系在你的对局中多次出现。先修复原始决策。",
      PERSONAL_REPAIR: "这个已验证决策来自你的实际对局。重温它，同时保留原来的出处。",
      PREREQUISITE_REPAIR: "先补齐一个简短的基础观察，会更容易接近下一项任务。", CONTINUE_UNIT: "继续已经开始的课程单元；引导完成仍与独立证据分开。",
      ASSISTANCE_DEPENDENCE: "数次测评回应使用了帮助。先重温一个小例子，再进行独立回应。",
      WEAK_TRANSFER: "你在熟悉局面中的证据强于新局面证据。尝试一个事先不命名主题的混合局面。",
      SPARSE_EVIDENCE: "这里的证据还太少，无法作出有把握的选择。先做一次简短、低负担的观察。",
      GOAL_PRACTICE: "这项现有活动符合你刚选择的目标。", FAMILIAR_PRACTICE: "使用熟悉局面继续练习，不把它宣称为新局面迁移。",
      ASSESSMENT_UNAVAILABLE: "这个目标已没有未接触的测评家族，但仍可进行熟悉局面练习。",
      BALANCED_PRACTICE: "一项现有活动带来适度变化，不虚构难度判断。",
    },
  },
  fr: {
    eyebrow: "AUJOURD’HUI · VOTRE PRATIQUE", heading: "Un seul coup utile suffit.", intro: "Une prochaine étape calme, fondée sur les preuves de cet appareil, sans prédire votre potentiel.",
    recommended: "PROCHAINE ÉTAPE", welcomeBack: "REPRENDRE VOTRE PRATIQUE", duration: "Durée de pratique", goal: "Objectif de pratique",
    goals: { adaptive: "Étape équilibrée", tactics: "Vision tactique", openings: "Rappel d’ouvertures", visualization: "Vision de l’échiquier", calculation: "Calcul", endgames: "Finales", study: "Étude de maîtres", play: "Jeu libre" },
    durations: { "5": "5 minutes", "15": "15 minutes", "30": "30 minutes", open: "Sans limite" },
    begin: "Commencer cette pratique", resume: "Reprendre la pratique", skip: "Passer pour le moment", finish: "Marquer l’activité terminée", leave: "Revenir à Aujourd’hui", end: "Terminer la session", open: "Ouvrir l’activité", free: "Pratique libre", path: "Voir le parcours",
    privacy: "PRIVÉ ET DISPONIBLE HORS LIGNE", returnBoard: "Revenir à votre échiquier", returnBoardReason: "Votre position est toujours là. Continuez quand vous êtes prêt ; aucune horloge ne vous presse sauf si vous en avez choisi une.",
    glance: "Votre pratique en un coup d’œil", weeklyActivities: "Activités d’apprentissage cette semaine", dueOpeningLines: "Lignes d’ouverture à réviser",
    evidenceDetail: "Les recommandations utilisent vos parties et votre historique local. Vous pouvez examiner les preuves à tout moment.", baselineDetail: "Commencez par une base en douceur. Stillpoint expliquera ses recommandations à mesure que votre historique s’enrichit.", backupReminder: "Tout reste sur cet appareil. Exportez une sauvegarde avant d’effacer le stockage du navigateur.",
    session: "PRATIQUE EN COURS", progress: "Activité {current} sur {total} · repère de {duration}", guidance: "La durée guide seulement la composition. Aucun compte à rebours ; arrêtez quand vous le souhaitez.",
    complete: "Cette pratique est terminée.", noActivity: "Aucune activité adaptée n’est disponible actuellement.", noActivityDetail: "L’activité prévue n’est plus admissible. Rien n’a été présenté ni compté ; vous pouvez choisir la pratique libre.",
    activityFinished: "Activité terminée. Le choix suivant a été vérifié avec vos dernières preuves.", activitySkipped: "Activité passée sans pénalité ; elle ne sera pas imposée à nouveau immédiatement.", storageError: "Le changement n’a pas pu être enregistré. La session n’a pas avancé.",
    kindTitles: { lesson: "Une relation guidée", "lesson-review": "Une révision de leçon autonome", "mixed-assessment": "Une position mixte", "familiar-practice": "Pratique sur position familière", "personal-repair": "Une décision de votre partie", opening: "Rappel d’ouverture", visualization: "Un court diagnostic visuel", calculation: "Visualisation d’une séquence d’ouverture", endgame: "Un objectif de finale", master: "Une décision de maître", "free-play": "Une partie libre attentive" },
    reasons: {
      RESUME_ACTIVE: "Votre position et les aides utilisées sont conservées. Poursuivez la même activité.",
      DUE_RELEARNING: "Cette révision demande une nouvelle réponse autonome après une difficulté.", DUE_DELAYED: "Cet élément est dû. Rappelez-le sans aide avant d’ajouter du nouveau contenu.",
      WEAK_RETENTION: "Une réponse différée a été difficile. Retrouvez cette relation sans aide ; une reprise immédiate ne prouve pas la rétention.",
      PERSONAL_RECURRENCE: "Cette relation vérifiée apparaît dans plusieurs décisions de vos parties. Corrigez d’abord la décision originale.",
      PERSONAL_REPAIR: "Cette décision vérifiée vient de votre partie. Revoyez-la sans modifier sa provenance.",
      PREREQUISITE_REPAIR: "Une courte observation préparatoire facilitera la tâche suivante.", CONTINUE_UNIT: "Poursuivez l’unité commencée ; le travail guidé reste distinct de l’autonomie.",
      ASSISTANCE_DEPENDENCE: "Plusieurs réponses évaluées ont utilisé une aide. Revoyez un petit exemple avant une réponse autonome.",
      WEAK_TRANSFER: "Vos preuves en positions familières dépassent celles en positions nouvelles. Essayez une position mixte sans thème nommé.",
      SPARSE_EVIDENCE: "Les preuves sont trop limitées pour un choix confiant. Commencez par une courte observation accessible.",
      GOAL_PRACTICE: "Cette activité existante correspond à votre objectif.", FAMILIAR_PRACTICE: "Pratiquez sur une position familière, sans la présenter comme un transfert nouveau.",
      ASSESSMENT_UNAVAILABLE: "Aucune famille d’évaluation inédite ne reste pour cet objectif. La pratique familière demeure disponible.",
      BALANCED_PRACTICE: "Cette activité existante apporte de la variété sans inventer un jugement de difficulté.",
    },
  },
  nl: {
    eyebrow: "VANDAAG · JOUW OEFENING", heading: "Eén nuttige zet is genoeg.", intro: "Een rustige volgende stap, gebaseerd op bewijs op dit apparaat—niet op een voorspelling van je mogelijkheden.",
    recommended: "AANBEVOLEN VOLGENDE STAP", welcomeBack: "HERVAT JE OEFENING", duration: "Oefenduur", goal: "Oefendoel",
    goals: { adaptive: "Evenwichtige volgende stap", tactics: "Tactisch zien", openings: "Openingen ophalen", visualization: "Bordvisie", calculation: "Berekening", endgames: "Eindspelen", study: "Meesterstudie", play: "Vrij spel" },
    durations: { "5": "5 minuten", "15": "15 minuten", "30": "30 minuten", open: "Onbeperkt" },
    begin: "Deze oefening beginnen", resume: "Oefening hervatten", skip: "Nu overslaan", finish: "Activiteit als voltooid markeren", leave: "Terug naar Vandaag", end: "Sessie beëindigen", open: "Activiteit openen", free: "Vrij oefenen", path: "Leerpad bekijken",
    privacy: "PRIVÉ EN OFFLINE BESCHIKBAAR", returnBoard: "Terug naar je bord", returnBoardReason: "Je oefenstelling is er nog. Ga verder wanneer je klaar bent; er is geen klok om te verslaan tenzij je er zelf een hebt gekozen.",
    glance: "Je oefening in één oogopslag", weeklyActivities: "Leeractiviteiten deze week", dueOpeningLines: "Openingslijnen om te herhalen",
    evidenceDetail: "Aanbevelingen gebruiken je lokale partijen en oefengeschiedenis. Je kunt het bewijs altijd bekijken.", baselineDetail: "Begin met een rustige basis. Stillpoint legt aanbevelingen uit naarmate je geschiedenis groeit.", backupReminder: "Alles blijft op dit apparaat. Exporteer een reservekopie voordat je browseropslag wist.",
    session: "HUIDIGE OEFENING", progress: "Activiteit {current} van {total} · richtlijn {duration}", guidance: "De duur stuurt alleen de samenstelling. Er is geen aftelling; stop wanneer je genoeg hebt gedaan.",
    complete: "Deze oefening is voltooid.", noActivity: "Er is momenteel geen geschikte activiteit beschikbaar.", noActivityDetail: "De geplande activiteit komt niet meer in aanmerking. Er is niets getoond of geteld; kies gerust vrije oefening.",
    activityFinished: "Activiteit voltooid. De volgende keuze is met je nieuwste bewijs gecontroleerd.", activitySkipped: "Zonder nadeel overgeslagen; deze keuze wordt niet onmiddellijk opnieuw opgedrongen.", storageError: "De oefenwijziging kon niet worden opgeslagen. De sessie is niet voortgezet.",
    kindTitles: { lesson: "Een begeleid verband", "lesson-review": "Een zelfstandige lesherhaling", "mixed-assessment": "Een gemengde stelling", "familiar-practice": "Oefening met een bekende stelling", "personal-repair": "Een beslissing uit je partij", opening: "Opening ophalen", visualization: "Een korte bordvisiediagnose", calculation: "Een openingsreeks verbeelden", endgame: "Een eindspeldoel", master: "Een meesterbeslissing", "free-play": "Een geconcentreerde vrije partij" },
    reasons: {
      RESUME_ACTIVE: "Je bestaande stelling en hulpregistratie blijven bewaard. Ga met dezelfde activiteit verder.",
      DUE_RELEARNING: "Deze herhaling vraagt na eerdere moeite een nieuwe zelfstandige reactie.", DUE_DELAYED: "Dit onderdeel is aan de beurt. Haal het zonder hulp op voordat je nieuw materiaal toevoegt.",
      WEAK_RETENTION: "Een vertraagde reactie ging moeizaam. Herzie hetzelfde verband zelfstandig; meteen opnieuw proberen bewijst geen behoud.",
      PERSONAL_RECURRENCE: "Dit geverifieerde verband komt in meerdere beslissingen uit je eigen partijen voor. Herstel eerst de oorspronkelijke beslissing.",
      PERSONAL_REPAIR: "Deze geverifieerde beslissing komt uit je eigen partij. Bekijk haar opnieuw met behoud van de oorspronkelijke herkomst.",
      PREREQUISITE_REPAIR: "Een korte basisobservatie maakt de volgende opgave toegankelijker.", CONTINUE_UNIT: "Ga verder met de begonnen les; begeleiding blijft gescheiden van zelfstandig bewijs.",
      ASSISTANCE_DEPENDENCE: "Meerdere beoordeelde reacties gebruikten hulp. Bekijk eerst een klein voorbeeld en reageer daarna zelfstandig.",
      WEAK_TRANSFER: "Je bewijs in bekende stellingen is sterker dan in nieuwe stellingen. Probeer een gemengde stelling zonder benoemd thema.",
      SPARSE_EVIDENCE: "Er is te weinig bewijs voor een zekere keuze. Begin met één korte, laagdrempelige observatie.",
      GOAL_PRACTICE: "Deze bestaande activiteit past bij het door jou gekozen doel.", FAMILIAR_PRACTICE: "Oefen met een bekende stelling; dit wordt niet als overdracht naar een nieuwe stelling gepresenteerd.",
      ASSESSMENT_UNAVAILABLE: "Voor dit doel blijft geen onbekende toetsfamilie over. Bekende oefening blijft beschikbaar.",
      BALANCED_PRACTICE: "Een bestaande activiteit zorgt voor afwisseling zonder een verzonnen moeilijkheidsoordeel.",
    },
  },
};

export function practiceText(template: string, values: Record<string, string | number>) {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

/** Small adjacent surfaces that share the practice policy but are not session controls. */
export const practiceExtraCopy: Record<LessonLanguage, { relatedLesson: string; relatedLessonDetail: string; legacyScope: string }> = {
  en: {
    relatedLesson: "Compare a related lesson",
    relatedLessonDetail: "Open an existing cued lesson while preserving this decision’s original game provenance. This is guided comparison, not neutral transfer evidence.",
    legacyScope: "Legacy scoped readiness: openings, stored mistakes, and other non-lesson records only. Lesson evidence is summarized separately above; this is not an overall learning score.",
  },
  zh: {
    relatedLesson: "比较相关课程局面",
    relatedLessonDetail: "打开一个有明确语境提示的现有课程，同时保留这个决策原来的对局出处。这是引导比较，不是中性迁移证据。",
    legacyScope: "旧版、限定范围的 readiness 指标：只涵盖开局、已存错着及其他非课程记录。课程证据在上方单独总结；这不是全部学习的综合分数。",
  },
  fr: {
    relatedLesson: "Comparer avec une leçon liée",
    relatedLessonDetail: "Ouvrir une leçon existante avec indice contextuel, en conservant la provenance originale de cette décision. Il s’agit d’une comparaison guidée, pas d’une preuve de transfert neutre.",
    legacyScope: "Ancienne disponibilité à portée limitée : ouvertures, erreurs conservées et autres registres hors leçons uniquement. Les preuves de leçons sont résumées séparément ci-dessus ; ce n’est pas un score global.",
  },
  nl: {
    relatedLesson: "Vergelijk een gerelateerde les",
    relatedLessonDetail: "Open een bestaande les met contextuele aanwijzing en behoud de oorspronkelijke partijherkomst van deze beslissing. Dit is begeleide vergelijking, geen neutraal overdrachtsbewijs.",
    legacyScope: "Oude, begrensde gereedheidsmaat: alleen openingen, bewaarde fouten en andere niet-lesregisters. Lesbewijs staat hierboven apart; dit is geen totaalscore voor al het leren.",
  },
};
