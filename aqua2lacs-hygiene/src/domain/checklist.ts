import { addDays } from "./dates";
import { carriesOver, isDue, previousDue } from "./recurrence";
import type { AppData, Completion, Moment, Post, Task, WorkMode, Zone } from "./types";

export interface ChecklistItem {
  task: Task;
  zone: Zone | undefined;
  moment: Moment | undefined;
  /** Jour où la tâche était prévue (antérieur au jour affiché si elle est en retard). */
  dueDate: string;
  late: boolean;
  bonus: boolean;
  /** Une case par passage attendu : la validation, ou null si pas encore fait. */
  passes: (Completion | null)[];
  doneCount: number;
  complete: boolean;
  /** Dernier « non fait » déclaré le jour affiché, s'il y en a un. */
  notDone: Completion | null;
  cancelled: boolean;
}

function occurrenceCompletions(data: AppData, taskId: string, dueDate: string, test: boolean): Completion[] {
  return data.completions.filter(
    (c) => c.taskId === taskId && c.dueDate === dueDate && !!c.test === test && !c.archived,
  );
}

function buildItem(data: AppData, task: Task, dueDate: string, day: string, test: boolean): ChecklistItem {
  const comps = occurrenceCompletions(data, task.id, dueDate, test);
  const passCount = Math.max(1, task.passes);
  const passes: (Completion | null)[] = Array.from({ length: passCount }, () => null);
  let notDone: Completion | null = null;
  let cancelled = false;
  // Les passages sont remplis dans l'ordre chronologique : deux agents qui valident en même temps
  // le « même » passage comptent bien pour deux passages.
  const done = comps.filter((c) => c.status === "done").sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  done.slice(0, passCount).forEach((c, i) => (passes[i] = c));
  for (const c of comps) {
    if (c.status === "cancelled") cancelled = true;
    else if (c.status === "not_done" && c.doneDate === day && (!notDone || c.at > notDone.at)) notDone = c;
  }
  const moment = data.moments.find((m) => m.id === task.momentId);
  const doneCount = passes.filter(Boolean).length;
  return {
    task,
    zone: data.zones.find((z) => z.id === task.zoneId),
    moment,
    dueDate,
    late: dueDate < day,
    bonus: moment?.bonus ?? false,
    passes,
    doneCount,
    complete: doneCount >= passCount,
    notDone,
    cancelled,
  };
}

export function isClosed(data: AppData, day: string): boolean {
  return data.settings.closedDays.includes(day);
}

/**
 * Checklist d'un jour : les tâches prévues ce jour-là, plus les tâches périodiques
 * dont la dernière échéance n'a pas été réalisée (affichées « en retard »).
 * `test` choisit l'univers : les validations réelles, ou celles des profils de test.
 */
export function buildChecklist(data: AppData, day: string, test = false): ChecklistItem[] {
  if (isClosed(data, day)) return [];
  const items: ChecklistItem[] = [];
  for (const task of data.tasks) {
    if (isDue(task, day, data.settings)) {
      const item = buildItem(data, task, day, day, test);
      if (!item.cancelled) items.push(item);
      continue;
    }
    if (!task.active || !carriesOver(task.recurrence)) continue;
    const prev = previousDue(task, day, data.settings);
    if (!prev) continue;
    const item = buildItem(data, task, prev, day, test);
    if (item.bonus || item.cancelled) continue;
    // En retard tant que ce n'est pas fait ; reste visible le jour du rattrapage.
    const caughtUpToday = item.passes.some((p) => p && p.doneDate === day);
    const caughtUpBefore = item.complete && !caughtUpToday;
    if (!caughtUpBefore) items.push(item);
  }
  const mo = (i: ChecklistItem) => i.moment?.order ?? 999;
  const zo = (i: ChecklistItem) => i.zone?.order ?? 999;
  // Dans chaque moment : d'abord les tâches essentielles, dans l'ordre de la tournée ; puis le reste, par zone.
  const es = (i: ChecklistItem) => (i.task.essential ? 0 : 1);
  return items.sort(
    (a, b) =>
      mo(a) - mo(b) ||
      es(a) - es(b) ||
      (es(a) === 0 ? 0 : zo(a) - zo(b)) ||
      a.task.order - b.task.order,
  );
}

/** Temps estimé restant (minutes) pour les tâches non terminées dont la durée est renseignée. */
export function remainingMinutes(items: ChecklistItem[]): number {
  let total = 0;
  for (const i of items) {
    if (i.bonus || i.complete || i.task.durationMin <= 0) continue;
    total += (i.task.durationMin * (i.passes.length - i.doneCount)) / i.passes.length;
  }
  return Math.round(total);
}

/** Organisation choisie par l'agent pour son service. */
export interface WorkContext {
  mode: WorkMode | null;
  post: Post;
}

/**
 * Tâche « de côté » pour cet agent : accessible, mais hors de sa progression.
 * Seul : les tâches non essentielles. À deux : les tâches des zones du poste du collègue.
 */
export function isSideFor(item: ChecklistItem, ctx: WorkContext): boolean {
  if (item.bonus) return false;
  if (ctx.mode === "solo") return !item.task.essential;
  if (ctx.mode === "duo") {
    const zonePost = item.zone?.post ?? 0;
    return zonePost !== 0 && zonePost !== ctx.post;
  }
  return false;
}

/** Heure locale « HH:MM ». */
export function hhmm(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Moment de la journée en cours à l'heure donnée (le dernier moment déjà commencé). */
export function currentMoment(moments: Moment[], time: string): Moment | null {
  const regular = moments.filter((m) => !m.bonus).sort((a, b) => a.startTime.localeCompare(b.startTime));
  let current: Moment | null = regular[0] ?? null;
  for (const m of regular) if (m.startTime <= time) current = m;
  return current;
}

/**
 * Tâches essentielles de l'agent, dans les moments déjà commencés, qui n'ont encore ni validation
 * ni motif « non fait ». Elles doivent recevoir une réponse avant l'envoi de la fiche.
 * Avec `sheetId`, seul un motif donné sur CETTE fiche compte : le motif d'un collègue ne vaut pas
 * réponse pour l'agent.
 */
export function unansweredEssentials(
  items: ChecklistItem[],
  ctx: WorkContext,
  time: string,
  sheetId?: string,
): ChecklistItem[] {
  const answered = (i: ChecklistItem) => (sheetId === undefined ? !!i.notDone : i.notDone?.sheetId === sheetId);
  return items.filter(
    (i) =>
      !i.bonus &&
      !i.late &&
      i.task.essential &&
      !isSideFor(i, ctx) &&
      !i.complete &&
      !answered(i) &&
      (i.moment?.startTime ?? "00:00") <= time,
  );
}

export interface Progress {
  done: number;
  total: number;
  ratio: number;
}

/** Progression de la journée, en passages, hors tâches bonus. */
export function progressOf(items: ChecklistItem[]): Progress {
  let done = 0;
  let total = 0;
  for (const i of items) {
    if (i.bonus) continue;
    total += i.passes.length;
    done += i.doneCount;
  }
  return { done, total, ratio: total === 0 ? 0 : done / total };
}

/** Nombre de jours ouverts consécutifs entièrement réalisés, en remontant depuis la veille de `day`. */
export function teamStreak(data: AppData, day: string, maxDays = 60): number {
  let streak = 0;
  for (let i = 1; i <= maxDays; i++) {
    const d = addDays(day, -i);
    if (isClosed(data, d)) continue;
    const items = buildChecklist(data, d).filter((x) => !x.bonus && !x.late);
    if (items.length === 0) break;
    if (items.every((x) => x.complete)) streak++;
    else break;
  }
  return streak;
}
