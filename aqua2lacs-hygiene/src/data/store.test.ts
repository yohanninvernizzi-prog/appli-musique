/**
 * Tests de la file d'attente et de la synchronisation, avec un faux serveur Supabase
 * qui reproduit les réponses des fonctions agent_pull et agent_sync de supabase/schema.sql.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const mem: Record<string, string> = {};
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (k in mem ? mem[k] : null),
    setItem: (k: string, v: string) => {
      mem[k] = v;
    },
    removeItem: (k: string) => {
      delete mem[k];
    },
  };
  const server = {
    online: true,
    pins: {} as Record<string, string>,
    active: {} as Record<string, boolean>,
    sheets: new Map<string, Record<string, unknown>>(),
    completions: new Map<string, Record<string, unknown>>(),
    failSyncFor: "",
    syncCalls: 0,
  };
  return { mem, server };
});

vi.mock("./remote", async (importOriginal) => {
  const real = await importOriginal<typeof import("./remote")>();
  const { seedData } = await import("../domain/seed");
  const seed = seedData();
  const s = h.server;
  // Comme a2l_check_pin : un profil désactivé ne se connecte plus mais peut encore envoyer.
  const check = (agent: string, pin: string, allowInactive = false) =>
    (s.active[agent] || allowInactive) && s.pins[agent] === pin ? "ok" : "bad_pin";
  const supabase = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      // Comme supabase-js : une coupure réseau ne lève pas d'exception, elle renvoie une erreur de statut 0.
      if (!s.online) return { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 };
      const agent = String(args.p_agent);
      if (fn === "agent_pull") {
        const st = check(agent, String(args.p_pin));
        if (st !== "ok") return { data: { error: st }, error: null };
        return {
          data: {
            zones: seed.zones.map(real.zoneToRow),
            moments: seed.moments.map(real.momentToRow),
            tasks: seed.tasks.map(real.taskToRow),
            agents: Object.keys(s.pins).map((id) => ({
              id,
              first_name: id,
              last_name: "",
              active: s.active[id],
              is_test: false,
              timing: false,
            })),
            settings: real.settingsToRow(seed.settings),
            completions: [...s.completions.values()],
            sheets: [...s.sheets.values()].filter((x) => x.agent_id === agent && !x.sent_at),
            team: [],
          },
          error: null,
          status: 200,
        };
      }
      if (fn === "agent_sync") {
        s.syncCalls++;
        if (s.failSyncFor === agent) return { data: null, error: { message: "500" }, status: 500 };
        const st = check(agent, String(args.p_pin), true);
        if (st !== "ok") return { data: { error: st }, error: null, status: 200 };
        const ops = args.p_ops as { kind: string; row?: Record<string, unknown>; id?: string }[];
        const results = ops.map((op) => {
          if (op.kind === "sheet") {
            if (s.sheets.get(String(op.row!.id))?.sent_at) return { outcome: "locked" };
            s.sheets.set(String(op.row!.id), op.row!);
          } else if (op.kind === "completion") s.completions.set(String(op.row!.id), op.row!);
          else if (op.kind === "delete_completion") s.completions.delete(String(op.id));
          else s.sheets.delete(String(op.id));
          return { outcome: "ok" };
        });
        return { data: { results }, error: null, status: 200 };
      }
      return { data: null, error: null };
    },
  };
  return { ...real, REMOTE: true, supabase };
});

let store: typeof import("./store");
let checklist: typeof import("../domain/checklist");
let dates: typeof import("../domain/dates");

beforeAll(async () => {
  store = await import("./store");
  checklist = await import("../domain/checklist");
  dates = await import("../domain/dates");
});

beforeEach(async () => {
  const s = h.server;
  s.online = true;
  s.failSyncFor = "";
  s.pins = { a1: "1111", a2: "2222" };
  s.active = { a1: true, a2: true };
  s.sheets.clear();
  s.completions.clear();
  store.logout();
  await store.syncNow();
});

const outbox = () => JSON.parse(h.mem["a2l-hygiene-outbox-v1"] ?? "[]") as { agentId: string }[];
const items = () => checklist.buildChecklist(store.getData(), dates.today(), false);
const openItem = (passes = 1) => items().find((i) => !i.complete && !i.late && i.passes.length === passes)!;
const doneOnServer = (agent: string) =>
  [...h.server.completions.values()].filter((c) => c.agent_id === agent && c.status === "done").length;

/** Connecte un agent, choisit « seul », valide n tâches hors ligne et signe sa fiche. */
async function workOffline(agent: string, pin: string, n: number) {
  expect(await store.loginAgent(agent, pin)).toBeNull();
  store.setSheetMode("solo", 0);
  h.server.online = false;
  for (let i = 0; i < n; i++) expect(store.validateTask(openItem())).not.toBeNull();
  const sheetId = store.getData().sheets.find((s) => s.agentId === agent && !s.sentAt)!.id;
  store.sendSheet(sheetId, { signature: "", initials: "XX", comment: "", anomaly: false });
  return sheetId;
}

describe("file d'attente", () => {
  it("code changé pendant le service : rien n'est perdu, tout part après reconnexion", async () => {
    const sheetId = await workOffline("a1", "1111", 3);
    h.server.pins.a1 = "9999";
    h.server.online = true;
    await store.syncNow();
    expect(doneOnServer("a1")).toBe(0);
    expect(outbox().filter((q) => q.agentId === "a1").length).toBeGreaterThan(0);
    expect(store.getData().sheets.length).toBeGreaterThan(0);

    // Hors ligne, l'ancien code n'ouvre plus l'appli une fois le changement connu.
    h.server.online = false;
    expect(await store.loginAgent("a1", "1111")).toMatch(/code a changé/);

    h.server.online = true;
    expect(await store.loginAgent("a1", "9999")).toBeNull();
    await store.syncNow(); // la reconnexion ouvre une nouvelle fiche, envoyée elle aussi
    expect(doneOnServer("a1")).toBe(3);
    expect(h.server.sheets.get(sheetId)?.sent_at).toBeTruthy();
    expect(outbox().filter((q) => q.agentId === "a1")).toHaveLength(0);
  });

  it("profil désactivé pendant le service : ses actions sont quand même envoyées", async () => {
    const sheetId = await workOffline("a1", "1111", 2);
    h.server.active.a1 = false;
    h.server.online = true;
    await store.syncNow();
    expect(doneOnServer("a1")).toBe(2);
    expect(h.server.sheets.get(sheetId)?.sent_at).toBeTruthy();
    expect(outbox()).toHaveLength(0);
  });

  it("un envoi en échec pour un agent ne bloque pas les autres", async () => {
    await workOffline("a1", "1111", 1);
    store.logout();
    h.server.failSyncFor = "a1"; // le serveur refuse les envois de a1 (erreur 500)
    h.server.online = true;
    await workOffline("a2", "2222", 2);
    h.server.online = true;
    await store.syncNow();
    expect(doneOnServer("a2")).toBe(2);
    expect(doneOnServer("a1")).toBe(0);
    expect(outbox().every((q) => q.agentId === "a1")).toBe(true);

    h.server.failSyncFor = "";
    await store.syncNow();
    expect(doneOnServer("a1")).toBe(1);
    expect(outbox()).toHaveLength(0);
  });

  it("deux envois simultanés ne perdent ni ne doublent rien", async () => {
    await workOffline("a1", "1111", 3);
    h.server.online = true;
    const calls = h.server.syncCalls;
    await Promise.all([store.syncNow(), store.loginAgent("a1", "1111"), store.syncNow()]);
    await store.syncNow();
    expect(doneOnServer("a1")).toBe(3);
    expect(outbox()).toHaveLength(0);
    // Un seul envoi de la file à la fois.
    expect(h.server.syncCalls - calls).toBeLessThanOrEqual(2);
  });
});

describe("appareil partagé", () => {
  it("après 15 minutes sans activité, le code est redemandé et la fiche est retrouvée", async () => {
    expect(await store.loginAgent("a1", "1111")).toBeNull();
    store.setSheetMode("solo", 0);
    const sheetId = store.getData().sheets.find((s) => s.agentId === "a1" && !s.sentAt)!.id;
    expect(store.validateTask(openItem())).not.toBeNull();
    store.noteActivity();
    expect(store.lockIfIdle(Date.now() + 5 * 60 * 1000)).toBe(false);
    expect(store.lockIfIdle(Date.now() + store.IDLE_LIMIT_MS + 1000)).toBe(true);
    expect(store.getData().sheets.some((s) => s.id === sheetId)).toBe(true);
    expect(await store.loginAgent("a1", "1111")).toBeNull();
    const reopened = store.getData().sheets.find((s) => s.agentId === "a1" && !s.sentAt)!;
    expect(reopened.id).toBe(sheetId);
  });
});

describe("abandon de fiche", () => {
  it("l'agent abandonne sa fiche non signée : fiche et validations effacées, rien d'envoyé", async () => {
    expect(await store.loginAgent("a1", "1111")).toBeNull();
    store.setSheetMode("solo", 0);
    const sheetId = store.getData().sheets.find((s) => s.agentId === "a1" && !s.sentAt)!.id;
    expect(store.validateTask(openItem())).not.toBeNull();
    await store.syncNow();
    expect(doneOnServer("a1")).toBe(1);
    expect(h.server.sheets.has(sheetId)).toBe(true);

    store.abandonSheet();
    expect(JSON.parse(h.mem["a2l-hygiene-session-v1"]).agentId).toBeNull();
    await store.syncNow();
    expect(doneOnServer("a1")).toBe(0);
    expect(h.server.sheets.has(sheetId)).toBe(false);
    expect(store.getData().sheets.some((s) => s.id === sheetId)).toBe(false);
    expect(outbox()).toHaveLength(0);
  });
});

describe("validation", () => {
  it("un double tap ne valide qu'un passage", async () => {
    expect(await store.loginAgent("a1", "1111")).toBeNull();
    store.setSheetMode("solo", 0);
    const item = openItem(2);
    expect(store.validateTask(item)).not.toBeNull();
    const again = items().find((i) => i.task.id === item.task.id && i.dueDate === item.dueDate)!;
    expect(store.validateTask(again)).toBeNull();
    expect(items().find((i) => i.task.id === item.task.id)!.doneCount).toBe(1);
  });
});
