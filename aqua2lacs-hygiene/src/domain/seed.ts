import { hashPin } from "./pin";
import type { AppData, Moment, Recurrence, Task, Zone } from "./types";

/**
 * Données de départ : référentiel tiré du protocole d'hygiène Aqua2Lacs 2025
 * (fiche de synthèse + protocole journalier). Tout est modifiable dans l'espace responsable.
 */

const ZONES: [string, string][] = [
  ["acc", "Accueil & SAS"],
  ["sanacc", "Sanitaire accueil"],
  ["dech", "Déchaussage & pédiluves"],
  ["vest", "Vestiaires"],
  ["cas", "Casiers"],
  ["san", "Sanitaires H/F/BB"],
  ["dou", "Douches"],
  ["bas", "Bassins & plages"],
  ["tob", "Toboggan & escalier"],
  ["well", "Wellness"],
  ["ham", "Hammam / Sauna"],
  ["fit", "Fitness"],
  ["scol", "Scolaire & réunion"],
  ["ann", "Locaux annexes"],
  ["perso", "Espace personnel"],
  ["ext", "Extérieur"],
  ["mach", "Machines & produits"],
];

const MOMENTS: Moment[] = [
  { id: "avant", name: "Avant l'ouverture", startTime: "06:00", order: 0, bonus: false },
  { id: "matin", name: "Matinée", startTime: "09:00", order: 1, bonus: false },
  { id: "aprem", name: "Après-midi", startTime: "12:00", order: 2, bonus: false },
  { id: "ferm", name: "Fermeture", startTime: "19:00", order: 3, bonus: false },
  { id: "bonus", name: "Temps creux", startTime: "00:00", order: 4, bonus: true },
];

interface SeedOpts {
  mat?: string;
  prod?: string;
  passes?: number;
  rec?: Recurrence;
}

type SeedTask = [zone: string, moment: string, name: string, description: string, opts?: SeedOpts];

const DAILY: Recurrence = { type: "daily" };
const FIRST_MONDAY: Recurrence = { type: "monthly_nth", nth: 1, weekday: 1 };
const FIRST_SATURDAY: Recurrence = { type: "monthly_nth", nth: 1, weekday: 6 };

const TASKS: SeedTask[] = [
  // ───────── Avant l'ouverture ─────────
  ["acc", "avant", "Accueil & SAS : aspirateur et surfaces",
    "Aspirateur : SAS, tapis, zone accueil, arrière-comptoir, boutique (déplacer le mobilier). Toiles d'araignée à hauteur d'homme. Poignées et surfaces de contact des deux portes du SAS. Désinfection tripode, comptoir, tables et fauteuils.",
    { mat: "Aspirateur (local déchaussage), microfibre", prod: "Désinfectant" }],
  ["acc", "avant", "Accueil : changer tous les sacs poubelles", "Changer TOUS les sacs poubelles de l'accueil."],
  ["acc", "avant", "Autolaveuse entrée, sanitaire et déchaussage",
    "Autolaveuse sur l'ensemble de l'espace entrée, du sanitaire accueil et de la zone de déchaussage.",
    { mat: "Autolaveuse" }],
  ["sanacc", "avant", "Sanitaire accueil",
    "Aspirateur puis autolaveuse. WC, miroir et lavabo à la microfibre. Brosse WC propre, à laisser tremper dans le WC avec du désinfectant. Changer le rouleau.",
    { mat: "Aspirateur, autolaveuse, microfibre", prod: "Désinfectant" }],
  ["dech", "avant", "Zone déchaussage : aspirateur",
    "Insister autour des sèche-cheveux, dans les angles et sous les bancs. Déplacer les chaises bébés. Aspirer le pédiluve et le retour du plan à langer.",
    { mat: "Aspirateur" }],
  ["dech", "avant", "Zone déchaussage : désinfection des surfaces",
    "Microfibre sur les bancs, miroirs, lavabo, poignées des portes fitness, portes battantes aquatiques, plan à langer. Faïence murale : retirer les marques et traces de calcaire.",
    { mat: "Microfibre", prod: "Désinfectant" }],
  ["vest", "avant", "Vestiaires fitness",
    "Aspirateur partout, bien passer SOUS les bancs des cabines. Autolaveuse + brosse aux endroits inaccessibles (plusieurs passages pour les traces). Bondes d'évacuation après la machine. Cabines : bancs et parois intérieur/extérieur. Changer les sacs poubelles.",
    { mat: "Aspirateur, autolaveuse, mini mono" }],
  ["vest", "avant", "Vestiaires généraux",
    "Aspirateur partout, insister SOUS les bancs et sur les bondes. Autolaveuse + brosse aux endroits inaccessibles (plusieurs passages pour les traces). Cabines : bancs et parois intérieur/extérieur. Changer les sacs poubelles.",
    { mat: "Aspirateur, autolaveuse, mini mono" }],
  ["scol", "avant", "Vestiaires scolaires + couloir",
    "Aspirateur (sous les bancs, bondes). Autolaveuse + brosse aux endroits inaccessibles. Microfibre sur les bancs et parois des cabines, casiers si besoin.",
    { mat: "Aspirateur, autolaveuse, microfibre" }],
  ["san", "avant", "Sanitaires H/F/BB",
    "Aspirateur + autolaveuse (sous les bancs, bondes). WC et dessous, brosse, dérouleur papier (recharger). Brosse à tremper dans le WC avec désinfectant. Microfibre sur parois et portes. Changer les sacs poubelles.",
    { mat: "Aspirateur, autolaveuse, mini mono, microfibre", prod: "Désinfectant" }],
  ["dou", "avant", "Douches : sols, colonnes, murs",
    "Nettoyage des sols en profondeur, des colonnes et des murs. Contrôler le niveau de savon.",
    { mat: "Mini mono ou brosse, autolaveuse" }],
  ["dou", "avant", "Douches : siphons",
    "Soulever les siphons, les brosser au désincrustant.",
    { mat: "Brosse", prod: "Désincrustant" }],
  ["bas", "avant", "Robot du bassin",
    "Retirer le robot et le rincer dans le local. Relancer un cycle s'il n'est pas passé dans la nuit."],
  ["bas", "avant", "Tour des plages et poubelles",
    "Vider les poubelles. Retirer les déchets : pansements, pelotes de cheveux, objets perdus."],
  ["bas", "avant", "Banquettes et faïences",
    "Laver banquettes et faïences au produit puis rincer. Nettoyer les traces et dégradations.",
    { mat: "Pulvérisateur, brosse", prod: "Désincrustant" }],
  ["bas", "avant", "Transats",
    "Nettoyage des transats à la microfibre désinfectante.",
    { mat: "Microfibre", prod: "Désinfectant" }],
  ["bas", "avant", "Vitres pataugeoire et pentaglisse", "Nettoyage des vitres de la pataugeoire et du pentaglisse."],
  ["bas", "avant", "Ligne d'eau",
    "Ligne d'eau du bassin sportif, de la pataugeoire et du wellness.",
    { prod: "Ovisol" }],
  ["bas", "avant", "Rebords, contremarches et échelles",
    "Rebords et contremarches du tour du bassin, bords des échelles."],
  ["tob", "avant", "Plage toboggan et pédiluve",
    "Autolaveuse + brosse et jet aux endroits inaccessibles.",
    { mat: "Autolaveuse, brosse, jet" }],
  ["tob", "avant", "Inox toboggan",
    "Barrière inox d'accès à l'escalier et garde-corps du toboggan.",
    { prod: "Pierre à inox" }],
  ["tob", "avant", "Escalier du toboggan",
    "Jet + brossage si traces. Nettoyer les bondes d'évacuation.",
    { mat: "Jet, brosse", prod: "Désincrustant (pulvérisation)" }],
  ["well", "avant", "Mise en service du robot wellness", "Mettre le robot en service."],
  ["well", "avant", "Inox wellness",
    "Garde-corps du jacuzzi et cols de cygne.",
    { prod: "Pierre à inox" }],

  // ───────── Matinée ─────────
  ["dech", "matin", "Curage des marques au sol",
    "Brossage et curage des marques au sol, avec produit et brosse manuelle ou mécanique.",
    { mat: "Brosse", prod: "Rubout" }],
  ["dech", "matin", "Caniveaux des pédiluves",
    "Nettoyage et désinfection des caniveaux des pédiluves.",
    { mat: "Brosse et jet", prod: "Désincrustant" }],
  ["dech", "matin", "Portes et encadrements",
    "Portes et encadrements : 2 entrées fitness, vestiaires fitness, portes battantes aquatiques."],
  ["cas", "matin", "Casiers",
    "Tous les casiers, intérieur et extérieur, y compris le HAUT des blocs.",
    { mat: "Escabeau, microfibre" }],
  ["dou", "matin", "Douches et sanitaires en profondeur",
    "Parois intérieur/extérieur des douches, WC et cabines. Charnières, bouches VMC, encadrements de portes."],
  ["dou", "matin", "Faïence des douches",
    "Brossage à la microfibre des parois en faïence. Retirer les marques de calcaire.",
    { mat: "Microfibre" }],
  ["bas", "matin", "Autolaveuse sur toute la plage",
    "Autolaveuse sur l'ensemble de la plage en déplaçant les transats. Brosse aux endroits inaccessibles à la machine.",
    { mat: "Autolaveuse, brosse" }],
  ["bas", "matin", "Désinfection des plages au jet",
    "Désinfection au jet, brossage des traces que le jet n'élimine pas.",
    { mat: "Jet, brosse", prod: "Désinfectant" }],
  ["bas", "matin", "Siphons des bassins", "Nettoyage de tous les siphons autour des bassins."],
  ["bas", "matin", "Vitres et menuiseries des bassins",
    "Vitres et bords de menuiseries à hauteur d'homme, à la microfibre.",
    { mat: "Microfibre" }],
  ["bas", "matin", "Inox des bassins",
    "Garde-corps de la pataugeoire et cols de cygne.",
    { prod: "Pierre à inox" }],
  ["tob", "matin", "Caniveaux du pédiluve toboggan",
    "Nettoyage et désinfection des caniveaux.",
    { mat: "Brosse et jet" }],
  ["tob", "matin", "Escalier : marches et rambardes",
    "Mini mono et brosse sur les marches et contremarches. Désinfecter rambardes, barrières et poignées.",
    { mat: "Mini mono, brosse", prod: "Désinfectant" }],
  ["well", "matin", "Vitres et menuiseries wellness", "Vitres et bords de menuiseries du wellness."],
  ["ann", "matin", "Bureau MNS et infirmerie", "Aspirateur, autolaveuse, vitres, poubelles."],
  ["ann", "matin", "Sanitaire bassin",
    "Nettoyer, puis laisser la porte ouverte pour ventiler au cours de la matinée."],
  ["perso", "matin", "Salle de pause",
    "Nettoyage complet : aspirateur, autolaveuse, table, meubles, lavabo."],
  ["perso", "matin", "WC du personnel",
    "Nettoyage complet. Laisser la brosse dans le WC avec du désinfectant.",
    { prod: "Désinfectant" }],
  ["perso", "matin", "Couloir du personnel", "Sol : aspirateur, autolaveuse, balai."],
  ["well", "matin", "Thé et eau détox",
    "Préparer le thé et l'eau détox selon l'ouverture du wellness. Mettre en place au wellness avec l'affiche du thé servi."],

  // ───────── Après-midi ─────────
  ["acc", "aprem", "Accueil : passage de propreté",
    "Aspirateur ou autolaveuse. Ramasser papiers et feuilles, éliminer les dégradations. Surfaces de contact : portes et tripodes.",
    { passes: 2 }],
  ["sanacc", "aprem", "Sanitaire accueil : contrôle", "S'assurer de la propreté du sanitaire.", { passes: 2 }],
  ["dech", "aprem", "Déchaussage : eau et traces",
    "Autolaveuse ou raclette pour retirer l'eau et effacer les traces de dégradation.",
    { mat: "Autolaveuse, raclette", passes: 2 }],
  ["vest", "aprem", "Vestiaires : passage de propreté",
    "Autolaveuse ou aspirateur selon la fréquentation (limiter le jet). Traces sur les parois, poussière des charnières, déchets au sol, sacs poubelles si besoin.",
    { passes: 2 }],
  ["san", "aprem", "Sanitaires H/F/BB : passage de propreté",
    "WC et dessous, brosse, papier (recharger si besoin). Autolaveuse ou jet au sol selon la fréquentation.",
    { passes: 2 }],
  ["dou", "aprem", "Douches : passage de propreté",
    "Jet, vider les bondes d'évacuation, traces de dégradation, niveau de savon.",
    { mat: "Jet", passes: 2 }],
  ["bas", "aprem", "Plages : allées fréquentées",
    "Autolaveuse dans les allées fréquentées sans déplacer le mobilier. Banquettes en cas de dégradation. Au moins une fois, plus selon le besoin.",
    { mat: "Autolaveuse" }],
  ["well", "aprem", "Plage wellness : allées fréquentées",
    "Autolaveuse dans les allées fréquentées sans déplacer le mobilier. Au moins une fois, plus selon le besoin.",
    { mat: "Autolaveuse" }],
  ["well", "aprem", "Tisanerie",
    "Vider la bonde d'évacuation, recharger en thé, rotation des verres au lave-vaisselle."],
  ["well", "aprem", "Inox galerie et banquettes", "Inox de la galerie et des banquettes.", { prod: "Pierre à inox" }],
  ["scol", "aprem", "Vestiaires scolaires entre les groupes",
    "Passage dans les vestiaires scolaires entre deux groupes, si besoin."],
  ["scol", "aprem", "Salle de réunion / massage",
    "Aspirateur et autolaveuse, vitres, mobilier (tables, chaises), rangement du matériel.",
    { rec: { type: "weekdays", days: [4] } }],
  ["perso", "aprem", "Vestiaire du personnel", "Sol, parois, douches et miroir."],
  ["perso", "aprem", "Bureaux", "Aspirateur, serpillière, poubelles, poussière des rebords de fenêtres."],

  // ───────── Fermeture ─────────
  ["well", "ferm", "Plage wellness",
    "Vider les poubelles, désinfecter transats et jacuzzi, petits déchets au sol, ramasser les verres oubliés.",
    { prod: "Désinfectant" }],
  ["well", "ferm", "Tisanerie : nettoyage complet",
    "Tisanerie extérieur et intérieur des placards, bondes d'évacuation du thé (x2), rinçage du bac de collecte des verres, lavage des verres au lave-vaisselle."],
  ["well", "ferm", "Autolaveuse plages et douches wellness", "Autolaveuse sur les plages et les douches du wellness.", { mat: "Autolaveuse" }],
  ["well", "ferm", "Douches wellness",
    "Sol et blocs douches, élimination des traces. Faïence murale, colonnes et carrelage : retirer le calcaire en profondeur."],
  ["ham", "ferm", "Hammam",
    "Jet + brossage des banquettes. Vitre, porte et poignée à la microfibre.",
    { mat: "Jet, brosse, microfibre", prod: "Désincrustant" }],
  ["ham", "ferm", "Sauna",
    "Aspirateur et frange uniquement : JAMAIS d'eau sur le bois. Vitre, porte et poignée à la microfibre, retirer les déchets.",
    { mat: "Aspirateur, frange, microfibre" }],
  ["ham", "ferm", "Fontaine à glace", "Tuyau, bac et faïence.", { rec: { type: "weekdays", days: [2] } }],
  ["fit", "ferm", "Fitness : sols",
    "Aspirateur + autolaveuse en déplaçant les machines.",
    { mat: "Aspirateur, autolaveuse", rec: { type: "weekdays", days: [2, 3, 5] } }],
  ["fit", "ferm", "Fitness : surfaces, recharges et sanitaire",
    "Rebords de fenêtres, tablettes, poubelles. Recharger papier et produit désinfectant. Sanitaire complet.",
    { rec: { type: "weekdays", days: [2, 3, 5] } }],
  ["fit", "ferm", "Fitness : machines et petit matériel",
    "Poussière, traces, graissage.",
    { rec: { type: "weekdays", days: [5] } }],
  ["mach", "ferm", "Machine rincée et rechargée",
    "Fin de poste : machine rincée ET rechargée pour la personne suivante, avec le produit du jour."],

  // ───────── Temps creux (facultatif) ─────────
  ["acc", "bonus", "Chasse aux toiles d'araignée", "À hauteur d'homme, avec le manche de l'aspirateur."],
  ["acc", "bonus", "Plinthes et bords de menuiseries", "À l'aspirateur."],
  ["acc", "bonus", "Vitres du SAS et rebords", "Vitres du SAS, rebords, haut du distributeur de boissons, local boutique."],
  ["acc", "bonus", "Bac à jouets et mobilier d'accueil", "Bac à jouets, fauteuils, tables."],
  ["acc", "bonus", "Poignées et surfaces de contact", "Désinfection des poignées de portes et surfaces de contact.", { prod: "Désinfectant" }],
  ["vest", "bonus", "Calcaire sur faïences et affiches", "Traces de calcaire sur les faïences murales et les affiches."],
  ["vest", "bonus", "Hauts de cabines, charnières, bouches VMC", "Nettoyage et désinfection."],
  ["cas", "bonus", "Haut des blocs casiers", "Avec l'escabeau.", { mat: "Escabeau" }],
  ["bas", "bonus", "Inox à la pierre", "Garde-corps, cols de cygne, galerie.", { prod: "Pierre à inox" }],
  ["bas", "bonus", "Tour des plages", "Pansements, cheveux, verres et objets oubliés."],
  ["san", "bonus", "Contrôle des niveaux", "Savon des douches, papier WC, sacs poubelles."],
  ["dou", "bonus", "Bondes d'évacuation", "À vider et nettoyer."],
  ["san", "bonus", "Brosses WC à tremper", "Mettre les brosses à tremper avec du désinfectant.", { prod: "Désinfectant" }],
  ["vest", "bonus", "Traces sur parois et banquettes", "Traces de dégradation sur les parois et banquettes."],
  ["ext", "bonus", "Tour extérieur", "Déchets, cendriers, poubelles, feuilles. Déneiger si besoin."],
  ["ext", "bonus", "Sortir les bacs verts 750 L", "Sortir les bacs verts."],

  // ───────── Périodiques ─────────
  ["bas", "matin", "Vidange et nettoyage de la pataugeoire", "Vidange complète puis nettoyage.", { rec: FIRST_MONDAY }],
  ["well", "matin", "Vidange et désinfection du jacuzzi", "Vidange et désinfection du jacuzzi et de sa plage.", { prod: "Désinfectant", rec: FIRST_MONDAY }],
  ["tob", "matin", "Vitres du toboggan", "Nettoyage des vitres du toboggan.", { rec: FIRST_SATURDAY }],
  ["fit", "ferm", "Vitres de la salle fitness", "Nettoyage des vitres de la salle fitness.", { rec: FIRST_SATURDAY }],
];

/** Présélection des tâches essentielles (à faire même seul). À ajuster par le responsable. */
export const ESSENTIAL_NAMES = new Set([
  "Accueil : changer tous les sacs poubelles",
  "Autolaveuse entrée, sanitaire et déchaussage",
  "Sanitaire accueil",
  "Vestiaires fitness",
  "Vestiaires généraux",
  "Vestiaires scolaires + couloir",
  "Sanitaires H/F/BB",
  "Douches : sols, colonnes, murs",
  "Robot du bassin",
  "Tour des plages et poubelles",
  "Mise en service du robot wellness",
  "Accueil : passage de propreté",
  "Sanitaire accueil : contrôle",
  "Vestiaires : passage de propreté",
  "Sanitaires H/F/BB : passage de propreté",
  "Douches : passage de propreté",
  "Plage wellness",
  "Hammam",
  "Sauna",
  "Machine rincée et rechargée",
  "Vidange et nettoyage de la pataugeoire",
  "Vidange et désinfection du jacuzzi",
]);

/** Répartition à deux par défaut : poste 1 = accueil et vestiaires, poste 2 = bassins et bien-être. */
export const ZONE_POSTS: Record<string, 0 | 1 | 2> = {
  acc: 1, sanacc: 1, dech: 1, vest: 1, cas: 1, san: 1, dou: 1, scol: 1, perso: 1, fit: 1,
  bas: 2, tob: 2, well: 2, ham: 2, ann: 2, ext: 2,
  mach: 0,
};

const WEEKDAYS: Recurrence = { type: "weekdays", days: [1, 2, 3, 4, 5] };

/**
 * Tournée du matin d'un agent seul, dans l'ordre réellement pratiqué au centre.
 * Les durées sont des estimations (surfaces des plans, cadences non mesurées).
 */
const ROUTE: [id: string, zone: string, name: string, description: string, minutes: number, extra?: Partial<Task>][] = [
  ["r01", "perso", "Salle de pause : coup de propre", "Rangement rapide, table, évier.", 10, { recurrence: WEEKDAYS }],
  ["r02", "perso", "Personnel : poubelles et sanitaires", "Vider les poubelles. WC et lavabo du personnel.", 10,
    { recurrence: WEEKDAYS, product: "Désinfectant" }],
  ["r03", "sanacc", "Accueil : poubelles et sanitaires",
    "Changer les sacs poubelles de l'accueil. WC, miroir et lavabo à la microfibre, brosse à tremper avec du désinfectant, rouleau.",
    23, { product: "Désinfectant", material: "Microfibre" }],
  ["r04", "dech", "Déchaussage : poubelles et bancs", "Vider les poubelles. Bancs de déchaussage à la microfibre.", 13,
    { material: "Microfibre", product: "Désinfectant" }],
  ["r05", "vest", "Vestiaires 1 et 2 : poubelles et casiers",
    "Vider les poubelles. Casiers, bancs et traces sur les cabines.", 32, { material: "Microfibre" }],
  ["r06", "san", "Vestiaires publics : sanitaires et poubelles",
    "WC et dessous, brosse, dérouleur papier (recharger), lavabos. Brosse à tremper avec du désinfectant. Vider les poubelles.",
    47, { product: "Désinfectant" }],
  ["r07", "perso", "Aspirateur : locaux du personnel", "Salle de pause, vestiaires, couloir.", 18,
    { recurrence: WEEKDAYS, material: "Aspirateur" }],
  ["r08", "acc", "Aspirateur : accueil et sas", "Hall, banque d'accueil, boutique, les deux sas et les tapis.", 25,
    { material: "Aspirateur" }],
  ["r09", "dech", "Aspirateur : déchaussage", "Autour des sèche-cheveux, angles, sous les bancs, pédiluve.", 8,
    { material: "Aspirateur" }],
  ["r10", "vest", "Aspirateur : vestiaires", "Tous les vestiaires publics, bien passer sous les bancs des cabines.", 21,
    { material: "Aspirateur" }],
  ["r11", "san", "Aspirateur : sanitaires et douches", "Sanitaires et douches publiques, bondes d'évacuation.", 17,
    { material: "Aspirateur" }],
  ["r12", "acc", "Autolaveuse : de l'accueil aux douches",
    "Accueil, sanitaire accueil, déchaussage, vestiaires, sanitaires et douches. En fin de passage : machine vidée, rincée et rechargée.",
    53, { material: "Autolaveuse Nilfisk SC400 (local des scolaires)" }],
];

/** Ajustements des tâches d'origine pour s'accorder avec la tournée ci-dessus. */
const OVERRIDES: Record<string, Partial<Task>> = {
  t1: {
    name: "Accueil & SAS : surfaces de contact",
    description:
      "Toiles d'araignée à hauteur d'homme. Poignées et surfaces de contact des deux portes du SAS. Désinfection tripode, comptoir, tables et fauteuils.",
    material: "Microfibre",
  },
  // Remplacées par les étapes de la tournée.
  t2: { active: false },
  t3: { active: false },
  t4: { active: false },
  t5: { active: false },
  t7: { active: false },
  t8: { active: false },
  t10: { active: false },
  t9: {
    momentId: "aprem",
    essential: true,
    recurrence: WEEKDAYS,
    durationMin: 40,
    description:
      "Après 16 h, à la fin du temps scolaire (sinon en cours de matinée). Aspirateur (sous les bancs, bondes). Autolaveuse + brosse aux endroits inaccessibles. Microfibre sur les bancs et parois des cabines, casiers si besoin.",
  },
  t11: { essential: false },
  t13: { order: -88, durationMin: 10 },
  t14: {
    name: "Tour des plages à l'autolaveuse",
    description:
      "Vider les poubelles et retirer les déchets (pansements, cheveux, objets perdus), puis autolaveuse sur les plages.",
    material: "Autolaveuse Nilfisk SC650",
    order: -87,
    durationMin: 40,
  },
};

export const DEMO_AGENT_PIN = "1234";
export const DEMO_ADMIN_PIN = "0000";

export function seedData(): AppData {
  const zones: Zone[] = ZONES.map(([id, name], order) => ({ id, name, order, post: ZONE_POSTS[id] ?? 0 }));
  const tasks: Task[] = TASKS.map(([zoneId, momentId, name, description, o = {}], i) => ({
    id: `t${i + 1}`,
    name,
    zoneId,
    momentId,
    description,
    material: o.mat ?? "",
    product: o.prod ?? "",
    durationMin: 0,
    photoRequired: false,
    passes: o.passes ?? 1,
    recurrence: o.rec ?? DAILY,
    period: "all",
    active: true,
    draft: false,
    essential: ESSENTIAL_NAMES.has(name),
    order: i,
    createdOn: "2026-01-01",
  }));
  const blank = tasks[0];
  const allTasks: Task[] = [
    ...tasks.map((t) => ({ ...t, ...OVERRIDES[t.id] })),
    ...ROUTE.map(([id, zoneId, name, description, durationMin, extra = {}], i) => ({
      ...blank,
      id,
      zoneId,
      momentId: "avant",
      name,
      description,
      material: "",
      product: "",
      durationMin,
      passes: 1,
      recurrence: DAILY,
      essential: true,
      // Ordre négatif : la tournée passe avant les autres tâches du même moment.
      order: -100 + i,
      ...extra,
    })),
  ];
  return {
    version: 1,
    zones,
    moments: MOMENTS,
    tasks: allTasks,
    agents: [
      { id: "demo1", firstName: "Camille", lastName: "Démo", pinHash: hashPin(DEMO_AGENT_PIN), active: true, test: false, timing: false },
      { id: "demo2", firstName: "Alex", lastName: "Essai", pinHash: hashPin(DEMO_AGENT_PIN), active: true, test: false, timing: false },
    ],
    completions: [],
    sheets: [],
    settings: {
      productByWeekday: [
        "Désincrustant",
        "Dégraissant",
        "Désinfectant",
        "Désincrustant",
        "Dégraissant",
        "Désinfectant",
        "Désinfectant",
      ],
      closedDays: [],
      activePeriod: "scolaire",
      adminPinHash: hashPin(DEMO_ADMIN_PIN),
      notifyEmail: "",
      managerPhone: "",
      oncallPhone: "",
    },
    team: [],
    deletions: [],
  };
}
