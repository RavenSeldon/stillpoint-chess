import type { LessonLanguage } from "../core/learning/languages.js";

type Study = {
  fen: string;
  mate: string;
  notes: Record<LessonLanguage, readonly [title: string, hint: string, why: string, context?: string]>;
};

/** Composed miniatures. A position with a special right says so before the first move. */
export const pixyStudies: readonly Study[] = [
  {
    fen: "7k/8/5K2/8/6Q1/8/8/8 w - - 0 37",
    mate: "g4g7",
    notes: {
      en: ["Crescent", "How close can the queen get while her king still protects her?", "The king on f6 guards g7. From there the queen checks and covers both h7 and g8."],
      zh: ["弯月", "后能靠得多近，又能得到己方王的保护？", "f6 的王保护 g7。后到 g7 将军，同时封住 h7 和 g8。"],
      fr: ["Croissant", "Jusqu’où la dame peut-elle s’approcher tout en restant protégée par son roi ?", "Le roi en f6 protège g7. De là, la dame donne échec et couvre h7 et g8."],
      nl: ["Maansikkel", "Hoe dichtbij kan de dame komen terwijl haar koning haar nog dekt?", "De koning op f6 dekt g7. Vanaf g7 geeft de dame schaak en dekt ze h7 en g8."],
    },
  },
  {
    fen: "8/4k3/7r/8/8/8/PPP5/1K6 b - - 1 20",
    mate: "h6h1",
    notes: {
      en: ["Event horizon", "Which rank can the white king never leave?", "White’s own pawns block every exit. The rook sweeps the entire first rank."],
      zh: ["事件视界", "白王被困在哪条横线上？", "白兵堵住了所有出口。黑车控制整条第一横线。"],
      fr: ["Horizon des événements", "Quelle rangée le roi blanc ne peut-il pas quitter ?", "Ses propres pions ferment toutes les issues. La tour contrôle toute la première rangée."],
      nl: ["Waarnemingshorizon", "Welke rij kan de witte koning niet verlaten?", "De eigen pionnen blokkeren elke uitweg. De toren bestrijkt de hele eerste rij."],
    },
  },
  {
    fen: "5rkr/5ppp/8/3N4/8/8/8/1K6 w - - 3 28",
    mate: "d5e7",
    notes: {
      en: ["Pulsar", "The knight has two checks. Which one dodges the pawn on g7?", "Both rooks and three pawns smother their own king. No piece can capture the knight on e7."],
      zh: ["脉冲星", "马有两种将军走法。哪种能避开 g7 的兵？", "两辆车和三个兵堵住了自己的王。没有棋子能吃掉 e7 的马。"],
      fr: ["Pulsar", "Le cavalier a deux échecs. Lequel évite le pion g7 ?", "Les deux tours et trois pions étouffent leur propre roi. Aucune pièce ne peut prendre le cavalier en e7."],
      nl: ["Pulsar", "Het paard kan op twee manieren schaak geven. Hoe ontwijk je de pion op g7?", "Twee torens en drie pionnen sluiten hun eigen koning in. Geen stuk kan het paard op e7 slaan."],
    },
  },
  {
    fen: "4k2r/8/4PKP1/4P1P1/1b6/8/8/8 b k - 0 39",
    mate: "e8g8",
    notes: {
      en: ["Binary star", "A rook check alone leaves g7 open. Can the king help in the same move?", "Castling brings the rook to f8 with check. The king on g8 covers g7 and the bishop guards e7.", "Black can still castle kingside."],
      zh: ["双星", "只用车将军会漏掉 g7。王能在同一步帮忙吗？", "短易位让车到 f8 将军。g8 的王控制 g7，象守住 e7。", "黑方仍可短易位。"],
      fr: ["Étoile double", "L’échec de la tour seule laisse g7 libre. Le roi peut-il aider dans le même coup ?", "Le petit roque place la tour en f8 avec échec. Le roi en g8 couvre g7 et le fou garde e7.", "Les Noirs peuvent encore faire le petit roque."],
      nl: ["Dubbelster", "Als alleen de toren schaak geeft, blijft g7 vrij. Kan de koning in dezelfde zet helpen?", "Door de korte rokade geeft de toren op f8 schaak. De koning op g8 dekt g7 en de loper bewaakt e7.", "Zwart mag nog kort rokeren."],
    },
  },
  {
    fen: "8/7B/7p/R2pP2k/8/7K/8/8 w - d6 0 43",
    mate: "e5d6",
    notes: {
      en: ["Eclipse", "How can both pawns leave the rook’s line in a single move?", "Capturing en passant removes the pawn on d5 and moves yours off e5. The rook now checks all the way from a5.", "Black just played d7–d5."],
      zh: ["日食", "怎样一步就让两个兵都离开车的攻击路线？", "吃过路兵拿掉 d5 的兵，自己的兵也离开了 e5。a5 的车隔着整条横线将军。", "黑方刚走了 d7–d5。"],
      fr: ["Éclipse", "Comment libérer la ligne de la tour des deux pions en un seul coup ?", "La prise en passant retire le pion d5 et déplace le vôtre hors de e5. La tour donne échec depuis a5.", "Les Noirs viennent de jouer d7–d5."],
      nl: ["Eclips", "Hoe krijg je beide pionnen in één zet uit de baan van de toren?", "Door en passant te slaan verdwijnt de pion op d5 en verlaat jouw pion e5. De toren geeft nu schaak vanaf a5.", "Zwart speelde net d7–d5."],
    },
  },
  {
    fen: "8/4NPBk/p4K2/8/8/8/8/8 w - - 0 63",
    mate: "f7f8n",
    notes: {
      en: ["Supernova", "Which new piece on f8 could check a king on h7?", "Only a knight checks from f8. The other knight guards g8 while the bishop and king cover the remaining exits."],
      zh: ["超新星", "在 f8 升变成什么棋子，才能将军 h7 的王？", "在 f8 只有马能将军。另一匹马守住 g8，象和王封住其余出口。"],
      fr: ["Supernova", "Quelle nouvelle pièce en f8 peut donner échec au roi en h7 ?", "Seul un cavalier donne échec depuis f8. L’autre cavalier garde g8, le fou et le roi bloquent les autres issues."],
      nl: ["Supernova", "Welk nieuw stuk op f8 kan de koning op h7 schaak geven?", "Alleen een paard geeft vanaf f8 schaak. Het andere paard dekt g8. De loper en koning sluiten de overige uitwegen af."],
    },
  },
];
