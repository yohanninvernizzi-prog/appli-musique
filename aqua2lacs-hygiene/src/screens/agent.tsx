import { useEffect, useMemo, useState } from "react";
import logo from "../assets/logo.webp";
import {
  abandonSheet,
  agentLabel,
  agentName,
  cancelTimer,
  canEdit,
  getTeam,
  loginAgent,
  logout,
  markNotDone,
  pauseTimer,
  refreshAgents,
  REMOTE,
  resumeTimer,
  sendSheet,
  setCompletionNote,
  setSheetMode,
  startTimer,
  stopTimer,
  timerElapsed,
  timerKey,
  type Timer,
  undoCompletion,
  useData,
  useSession,
  useSync,
  useTimer,
  validateTask,
} from "../data/store";
import {
  buildChecklist,
  currentMoment,
  hhmm,
  isClosed,
  isSideFor,
  progressOf,
  remainingMinutes,
  teamStreak,
  unansweredEssentials,
  type ChecklistItem,
  type WorkContext,
} from "../domain/checklist";
import { formatDayLong, formatDayShort, formatTime, today, weekdayOf } from "../domain/dates";
import { describeRecurrence } from "../domain/recurrence";
import { NOT_DONE_REASONS, type AppData, type Completion, type Post } from "../domain/types";
import { Btn, Empty, Field, Icon, Modal, PinPad, ProgressBar, Screen, SignaturePad, Toggle } from "../ui/components";
import { go } from "../ui/router";

// ───────── Accueil : choix du profil ─────────

export function Home() {
  const data = useData();
  const agents = data.agents.filter((a) => a.active);
  useEffect(() => {
    void refreshAgents();
  }, []);
  return (
    <div className="home">
      <img src={logo} alt="Aqua2Lacs, espace aquatique" className="home-logo" />
      <h1 className="home-title">Hygiène du centre</h1>
      <p className="home-sub">Qui prend son service ?</p>
      <div className="agent-grid">
        {agents.map((a) => (
          <button key={a.id} className="agent-tile" onClick={() => go(`/pin/${a.id}`)}>
            <span className="avatar">{a.firstName.trim()[0]?.toUpperCase()}</span>
            <span>{agentLabel(a)}</span>
            {a.test && <em className="tag warn">test</em>}
          </button>
        ))}
      </div>
      {agents.length === 0 && <p className="home-sub">Aucun profil. Le responsable doit en créer un.</p>}
      <button className="home-admin" onClick={() => go("/admin")}>
        <Icon name="lock" size={18} /> Espace responsable
      </button>
    </div>
  );
}

export function PinScreen({ agentId }: { agentId: string }) {
  const data = useData();
  const agent = data.agents.find((a) => a.id === agentId && a.active);
  if (!agent) {
    return (
      <Screen title="Profil introuvable" onBack={() => go("/", true)}>
        <Empty>Ce profil n'existe plus.</Empty>
      </Screen>
    );
  }
  return (
    <Screen title={`Bonjour ${agent.firstName}`} subtitle="Tape ton code à 4 chiffres" onBack={() => go("/", true)}>
      <PinPad
        onComplete={async (pin) => {
          const error = await loginAgent(agent.id, pin);
          if (!error) go("/jour", true);
          return error;
        }}
      />
      <ContactLine data={data} lead="Pas de code ou un problème ? Appelle" />
    </Screen>
  );
}

// ───────── Checklist du jour ─────────

/** Ligne « Urgent ? Appelle le … » avec les numéros réglés par le responsable (rien si aucun). */
export function ContactLine({ data, lead = "Urgent ? Appelle" }: { data: AppData; lead?: string }) {
  const { managerPhone, oncallPhone } = data.settings;
  if (!managerPhone && !oncallPhone) return null;
  const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;
  return (
    <p className="contact-line">
      {lead}{" "}
      {managerPhone && (
        <a href={tel(managerPhone)}>
          le responsable au <strong>{managerPhone}</strong>
        </a>
      )}
      {managerPhone && oncallPhone && " ou "}
      {oncallPhone && (
        <a href={tel(oncallPhone)}>
          l'astreinte technique au <strong>{oncallPhone}</strong>
        </a>
      )}
      .
    </p>
  );
}

/** Bouton de sortie en deux temps : un premier appui demande confirmation. */
function ChangeAgentButton() {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      className={`topbtn${armed ? " armed" : ""}`}
      onClick={() => {
        if (!armed) return setArmed(true);
        logout();
        go("/", true);
      }}
    >
      {armed ? "Confirmer ?" : "Changer d'agent"}
    </button>
  );
}

function cheer(done: number, total: number): string {
  if (total === 0) return "Rien d'essentiel à faire pour le moment.";
  if (done >= total) return "Tournée terminée ! Tu peux envoyer ta fiche ou continuer.";
  const ratio = done / total;
  if (ratio >= 0.75) return "Presque fini, encore un petit effort !";
  if (ratio >= 0.5) return "La moitié est faite, beau travail !";
  if (ratio > 0) return "C'est bien parti !";
  return "C'est parti !";
}

/** Le temps restant reste masqué tant que les durées des tâches ne sont pas validées par des mesures. */
const SHOW_REMAINING_TIME = false;

export function Today() {
  const data = useData();
  const session = useSession();
  const sync = useSync();
  const timer = useTimer();
  const day = today();
  const sheet = data.sheets.find((s) => s.id === session.sheetId);
  const staleSheet = !!sheet && sheet.date < day;
  const needsMode = !!sheet && !sheet.mode;
  const test = !!sheet?.test;

  useEffect(() => {
    // Fiche déjà envoyée (appli rouverte sans avoir touché « Terminer ») : on finit proprement le service.
    if (session.agentId && sheet?.sentAt) go("/merci", true);
    else if (!session.agentId || !sheet) go("/", true);
    else if (staleSheet) go("/recap", true);
    else if (needsMode) go("/mode", true);
  }, [session.agentId, sheet, staleSheet, needsMode]);

  const items = useMemo(() => buildChecklist(data, day, test), [data, day, test]);
  const time = hhmm();
  const now = currentMoment(data.moments, time);
  /** Tâches de l'agent dues à cette heure : celles des moments déjà commencés (hors retards). */
  const dueNow = (list: ChecklistItem[]) =>
    sheet
      ? list.filter(
          (i) =>
            !i.late &&
            !i.bonus &&
            !isSideFor(i, { mode: sheet.mode, post: sheet.post }) &&
            (i.moment?.startTime ?? "00:00") <= time,
        )
      : [];
  const [showAll, setShowAll] = useState(false);
  // Bloc ouvert au départ : le premier moment commencé qui n'est pas terminé, sinon le moment en cours.
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const firstOpen = dueNow(items).find((i) => !i.complete)?.task.momentId ?? now?.id;
    return firstOpen ? { [firstOpen]: true } : {};
  });
  const [openSide, setOpenSide] = useState<Record<string, boolean>>({});
  const [lateOpen, setLateOpen] = useState(false);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  // Tâches validées à l'instant : elles restent affichées un court moment, le temps de voir l'animation.
  const [popped, setPopped] = useState<string[]>([]);
  // Dernière validation : un bandeau permet de l'annuler pendant 5 secondes.
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo]);

  if (!session.agentId || !sheet || sheet.sentAt || staleSheet || needsMode) return null;

  const keyOf = (i: ChecklistItem) => `${i.task.id}@${i.dueDate}`;
  const ctx: WorkContext = { mode: sheet.mode, post: sheet.post };
  const solo = sheet.mode === "solo";
  const team = getTeam(data, session);
  const otherPost = sheet.post === 1 ? 2 : 1;
  const partner = team.find((t) => t.mode === "duo" && t.post === otherPost);
  const isSide = (i: ChecklistItem) => isSideFor(i, ctx);
  const sideLabel = solo
    ? "Si le temps le permet"
    : `Poste ${otherPost}${partner ? ` · ${partner.agentName}` : ""}`;
  // Le compteur principal porte sur ce qui est dû à cette heure, pas sur toute la journée.
  const nowMain = dueNow(items);
  const progress = progressOf(nowMain);
  const minutesLeft = remainingMinutes(nowMain);
  // En mode connecté, l'appareil ne connaît qu'une partie de l'historique : la série viendra du serveur.
  const streak = REMOTE ? 0 : teamStreak(data, day);
  const product = data.settings.productByWeekday[weekdayOf(day) - 1];
  const late = items.filter((i) => i.late);
  const lateMain = late.filter((i) => !isSide(i));
  const lateSide = late.filter(isSide);
  const detail = items.find((i) => keyOf(i) === detailKey) ?? null;
  const visible = (i: ChecklistItem) => showAll || !i.complete || popped.includes(keyOf(i));
  const moments = [...data.moments].sort((a, b) => a.order - b.order);
  const me = data.agents.find((a) => a.id === session.agentId);
  // Étude de temps : le profil chronomètre chaque tâche au lieu de la valider d'un tap.
  const timing = test && !!me?.timing;
  const activeTimer = timer && timer.sheetId === sheet.id ? timer : null;
  const timedItem = activeTimer ? (items.find((i) => timerKey(i) === activeTimer.key) ?? null) : null;

  const celebrate = (item: ChecklistItem, c: Completion) => {
    const key = keyOf(item);
    setPopped((list) => [...list, key]);
    setTimeout(() => setPopped((list) => list.filter((k) => k !== key)), 1600);
    setUndo({ id: c.id, name: item.task.name });
    if (navigator.vibrate) navigator.vibrate(30);
  };

  const tap = (item: ChecklistItem) => {
    if (timing) {
      startTimer(item);
      return;
    }
    const c = validateTask(item);
    if (c) celebrate(item, c);
  };

  const card = (item: ChecklistItem) => (
    <TaskCard
      key={keyOf(item)}
      item={item}
      data={data}
      popped={popped.includes(keyOf(item))}
      timing={timing}
      timed={activeTimer?.key === timerKey(item)}
      timerBusy={!!activeTimer}
      onTap={() => tap(item)}
      onOpen={() => setDetailKey(keyOf(item))}
    />
  );

  /** Liste de tâches avec un intertitre à chaque changement de zone. */
  const byZone = (list: ChecklistItem[]) => {
    let lastZone = "";
    return list.map((item) => {
      // Les tâches essentielles forment une tournée ordonnée : un seul intertitre, pas un par zone.
      const zoneName =
        item.task.essential && !item.bonus && !item.late ? "L'essentiel, dans l'ordre" : (item.zone?.name ?? "Autre");
      const header = zoneName !== lastZone ? <h3 className="zone-title">{zoneName}</h3> : null;
      lastZone = zoneName;
      return (
        <div key={keyOf(item)}>
          {header}
          {card(item)}
        </div>
      );
    });
  };

  /** Sous-liste repliable des tâches « de côté ». */
  const sideBlock = (key: string, list: ChecklistItem[]) => {
    if (list.length === 0) return null;
    const isOpen = !!openSide[key];
    return (
      <>
        <button className="side-title" onClick={() => setOpenSide({ ...openSide, [key]: !isOpen })} aria-expanded={isOpen}>
          <span className="group-name">{sideLabel}</span>
          <span>
            {list.filter((i) => i.complete).length}/{list.length}
          </span>
          <Icon name={isOpen ? "up" : "down"} size={18} />
        </button>
        {isOpen && byZone(list.filter(visible))}
      </>
    );
  };

  const lateVisible = lateMain.filter(visible).length + lateSide.filter(visible).length;

  return (
    <Screen
      title={`Bonjour ${me?.firstName ?? ""}`}
      subtitle={formatDayLong(day)}
      right={<ChangeAgentButton />}
      footer={
        <>
          {undo && (
            <div className="undo-bar" role="status">
              <span>
                ✓ <strong>{undo.name}</strong>
              </span>
              <button
                onClick={() => {
                  undoCompletion(undo.id);
                  setUndo(null);
                }}
              >
                Annuler
              </button>
            </div>
          )}
          {activeTimer && (
            <TimerBar
              timer={activeTimer}
              onStop={() => {
                const c = timedItem ? stopTimer(timedItem) : null;
                if (timedItem && c) celebrate(timedItem, c);
                else cancelTimer();
              }}
            />
          )}
          <Btn block onClick={() => go("/recap")}>
            Fin de service : signer ma fiche
          </Btn>
        </>
      }
    >
      {test && (
        <p className="banner-test">
          Profil de test : ce que tu valides ici ne compte pas et reste à part.
          {timing && " Touche ▶ pour lancer le chrono d'une tâche, puis « Terminer » quand elle est finie."}
        </p>
      )}

      <section className="hero">
        <div className="hero-row">
          <strong className="hero-count">
            {progress.done}/{progress.total}
          </strong>
          <span className="hero-cheer">
            <b>À faire jusqu'ici{now ? ` (${now.name.toLowerCase()})` : ""} · </b>
            {cheer(progress.done, progress.total)}
          </span>
        </div>
        <ProgressBar ratio={progress.ratio} />
        <div className="hero-chips">
          <button className="chip chip-mode" onClick={() => go("/mode")}>
            {solo ? "Seul : tâches essentielles" : `À deux : poste ${sheet.post}`} · <u>changer</u>
          </button>
          {SHOW_REMAINING_TIME && minutesLeft > 0 && (
            <span className="chip chip-product">
              Reste environ <strong>{minutesLeft} min</strong>
            </span>
          )}
          {product && (
            <span className="chip chip-product">
              Produit du jour : <strong>{product}</strong>
            </span>
          )}
          {streak >= 2 && <span className="chip chip-streak">🔥 {streak} jours complets d'affilée</span>}
          {REMOTE && (
            <span className={`chip ${sync.online && sync.pending === 0 ? "chip-sync" : "chip-offline"}`}>
              {sync.pending > 0
                ? `${sync.online ? "Envoi en cours" : "Hors ligne"} · ${sync.pending} en attente`
                : sync.online
                  ? "✓ À jour"
                  : "Hors ligne"}
            </span>
          )}
        </div>
      </section>

      {solo && team.length > 0 && (
        <div className="banner-info">
          <span>
            {team.map((t) => t.agentName).join(" et ")} {team.length > 1 ? "sont" : "est"} aussi en service.
          </span>
          <Btn small onClick={() => go("/mode")}>
            Passer à deux
          </Btn>
        </div>
      )}

      {isClosed(data, day) && <Empty>Centre fermé aujourd'hui : aucune tâche prévue.</Empty>}

      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={!showAll} className={!showAll ? "on" : ""} onClick={() => setShowAll(false)}>
          À faire
        </button>
        <button role="tab" aria-selected={showAll} className={showAll ? "on" : ""} onClick={() => setShowAll(true)}>
          Tout voir
        </button>
      </div>

      {moments.map((m) => {
        const all = items.filter((i) => !i.late && i.task.momentId === m.id);
        if (all.length === 0) return null;
        const main = all.filter((i) => !isSide(i));
        const side = all.filter(isSide);
        const shown = main.filter(visible);
        const done = main.filter((i) => i.complete).length;
        const isOpen = !!open[m.id];
        return (
          <section key={m.id} className={`group${m.bonus ? " group-bonus" : ""}`}>
            <button className="group-title" onClick={() => setOpen({ ...open, [m.id]: !isOpen })} aria-expanded={isOpen}>
              <span className="group-name">
                {m.name}
                {m.bonus && <small> · facultatif</small>}
                {!m.bonus && main.length === 0 && <small> · rien d'obligatoire</small>}
              </span>
              {main.length > 0 && (
                <span className={`group-count${done === main.length ? " full" : ""}`}>
                  {done}/{main.length}
                </span>
              )}
              <Icon name={isOpen ? "up" : "down"} size={20} />
            </button>
            {isOpen && main.length > 0 && shown.length === 0 && <p className="group-done">✓ Tout est fait ici.</p>}
            {isOpen && byZone(shown)}
            {isOpen && sideBlock(m.id, side)}
          </section>
        );
      })}

      {/* Retards : après la journée, repliés, pour ne pas passer avant la tournée. */}
      {lateVisible > 0 && (
        <section className="group group-late">
          <button className="group-title late-title" onClick={() => setLateOpen(!lateOpen)} aria-expanded={lateOpen}>
            <span className="group-name">
              <Icon name="alert" size={20} /> En retard
            </span>
            <span className="group-count">{lateMain.length + lateSide.length}</span>
            <Icon name={lateOpen ? "up" : "down"} size={20} />
          </button>
          {lateOpen && lateMain.filter(visible).map(card)}
          {lateOpen && sideBlock("late", lateSide)}
        </section>
      )}

      {detail && <TaskDetail item={detail} data={data} onClose={() => setDetailKey(null)} />}
    </Screen>
  );
}

// ───────── Seul ou à deux ─────────

export function ModeScreen() {
  const data = useData();
  const session = useSession();
  const sheet = data.sheets.find((s) => s.id === session.sheetId);
  const [duo, setDuo] = useState(false);

  useEffect(() => {
    if (session.agentId && sheet?.sentAt) go("/merci", true);
    else if (!session.agentId || !sheet) go("/", true);
  }, [session.agentId, sheet]);
  if (!session.agentId || !sheet || sheet.sentAt) return null;

  const team = getTeam(data, session);
  const zones = [...data.zones].sort((a, b) => a.order - b.order);
  const choose = (mode: "solo" | "duo", post: Post) => {
    setSheetMode(mode, post);
    go("/jour", true);
  };
  const leave = () => {
    if (duo) setDuo(false);
    else if (sheet.mode) go("/jour", true);
    else {
      logout();
      go("/", true);
    }
  };

  return (
    <Screen title={duo ? "Quel poste prends-tu ?" : "Comment travailles-tu ?"} onBack={leave}>
      {team.length > 0 && (
        <p className="banner-info">
          <span>
            {team.map((t) => t.agentName).join(" et ")} {team.length > 1 ? "sont" : "est"} déjà en service.
          </span>
        </p>
      )}
      {!duo ? (
        <div className="choices">
          <button className="choice" onClick={() => choose("solo", 0)}>
            <strong>Je suis seul</strong>
            <span>Seules les tâches essentielles te sont demandées. Le reste, si le temps le permet.</span>
          </button>
          <button className="choice" onClick={() => setDuo(true)}>
            <strong>Nous sommes deux</strong>
            <span>Toutes les tâches sont à faire, réparties en deux postes.</span>
          </button>
        </div>
      ) : (
        <div className="choices">
          {([1, 2] as const).map((p) => {
            const holder = team.find((t) => t.mode === "duo" && t.post === p);
            const names = zones.filter((z) => z.post === p).map((z) => z.name);
            return (
              <button key={p} className="choice" onClick={() => choose("duo", p)}>
                <strong>
                  Poste {p}
                  {holder && <em className="tag warn">déjà pris par {holder.agentName}</em>}
                </strong>
                <span>{names.length > 0 ? names.join(" · ") : "Aucune zone attribuée pour l'instant."}</span>
              </button>
            );
          })}
        </div>
      )}
    </Screen>
  );
}

/** Durée lisible : « 45 s », « 18 min », « 1 h 05 ». */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

/** Bandeau du chronomètre en cours : temps qui défile, pause, fin de tâche. */
function TimerBar({ timer, onStop }: { timer: Timer; onStop: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!timer.running) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [timer.running]);
  const total = Math.floor(timerElapsed(timer) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const clock =
    total >= 3600
      ? `${Math.floor(total / 3600)}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`
      : `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
  return (
    <div className={`timerbar${timer.running ? "" : " paused"}`} role="timer" aria-label={`Chronomètre : ${timer.taskName}`}>
      <div className="timerbar-head">
        <strong className="timerbar-clock">{clock}</strong>
        <span className="timerbar-name">
          {timer.running ? "" : "En pause · "}
          {timer.taskName}
        </span>
        <button className="linkbtn timerbar-cancel" onClick={cancelTimer}>
          Annuler
        </button>
      </div>
      <div className="btn-row">
        <Btn kind="secondary" onClick={timer.running ? pauseTimer : resumeTimer}>
          <Icon name={timer.running ? "pause" : "play"} /> {timer.running ? "Pause" : "Reprendre"}
        </Btn>
        <Btn kind="success" onClick={onStop}>
          <Icon name="check" /> Terminer
        </Btn>
      </div>
    </div>
  );
}

function TaskCard(props: {
  item: ChecklistItem;
  data: AppData;
  popped: boolean;
  /** Profil en étude de temps : le bouton lance le chronomètre. */
  timing: boolean;
  /** Cette tâche est celle en cours de chronométrage. */
  timed: boolean;
  /** Un chronomètre tourne déjà (sur cette tâche ou une autre). */
  timerBusy: boolean;
  onTap: () => void;
  onOpen: () => void;
}) {
  const { item, data } = props;
  const multi = item.passes.length > 1;
  const lastDone = [...item.passes].reverse().find(Boolean) ?? null;
  const cls = ["task", item.complete && "done", item.late && "late", props.popped && "pop", props.timed && "timed"]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls}>
      <button
        className="task-check"
        onClick={props.onTap}
        disabled={item.complete || (props.timing && props.timerBusy)}
        aria-label={
          item.complete
            ? `${item.task.name} : fait`
            : props.timing
              ? `Lancer le chrono : ${item.task.name}`
              : `Valider ${item.task.name}`
        }
      >
        {item.complete ? (
          <Icon name="check" size={34} />
        ) : props.timing ? (
          <span className="task-pass">
            <Icon name={props.timed ? "clock" : "play"} size={28} />
          </span>
        ) : multi ? (
          <span className="task-pass">
            {item.doneCount}/{item.passes.length}
          </span>
        ) : null}
      </button>
      <button className="task-body" onClick={props.onOpen}>
        <span className="task-name">{item.task.name}</span>
        {item.late && <span className="task-meta warn">Prévu le {formatDayShort(item.dueDate)}</span>}
        {lastDone && (
          <span className="task-meta ok">
            ✓ {agentName(data, lastDone.agentId)} à {formatTime(lastDone.at)}
            {lastDone.durationSec !== null ? ` · ${formatDuration(lastDone.durationSec)}` : ""}
            {multi && !item.complete ? ` · encore ${item.passes.length - item.doneCount} passage` : ""}
          </span>
        )}
        {!item.complete && item.notDone && (
          <span className="task-meta warn">
            Non fait : {item.notDone.reason} ({agentName(data, item.notDone.agentId)})
          </span>
        )}
        {!lastDone && !item.notDone && item.task.product && <span className="task-meta">{item.task.product}</span>}
        {(lastDone?.anomaly || item.notDone?.anomaly) && <span className="task-meta warn">⚠ Anomalie signalée</span>}
      </button>
      <span className="task-chevron" aria-hidden="true">
        <Icon name="chevron" size={18} />
      </span>
    </div>
  );
}

function TaskDetail({ item, data, onClose }: { item: ChecklistItem; data: AppData; onClose: () => void }) {
  const mine: Completion | null =
    [...item.passes].reverse().find((p): p is Completion => !!p && canEdit(p)) ??
    (item.notDone && canEdit(item.notDone) ? item.notDone : null);
  const [mode, setMode] = useState<"view" | "notdone">("view");
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState(mine?.comment ?? "");
  const [anomaly, setAnomaly] = useState(mine?.anomaly ?? false);
  const { task } = item;

  if (mode === "notdone") {
    return (
      <Modal title="Pourquoi pas fait ?" onClose={onClose}>
        <div className="reasons">
          {NOT_DONE_REASONS.map((r) => (
            <button
              key={r}
              className={`reason${reason === r ? " on" : ""}`}
              onClick={() => {
                setReason(r);
                if (r.includes("manquant")) setAnomaly(true);
              }}
            >
              {r}
            </button>
          ))}
        </div>
        <Field label="Commentaire (facultatif)">
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} />
        </Field>
        <Toggle checked={anomaly} onChange={setAnomaly} label="Signaler une anomalie" />
        {anomaly && <AnomalyHint data={data} />}
        <Btn
          block
          disabled={!reason}
          onClick={() => {
            markNotDone(item, reason, comment.trim(), anomaly);
            onClose();
          }}
        >
          Enregistrer
        </Btn>
      </Modal>
    );
  }

  return (
    <Modal title={task.name} onClose={onClose}>
      <p className="detail-zone">
        {item.zone?.name} · {item.moment?.name} · {describeRecurrence(task.recurrence)}
      </p>
      {item.late && <p className="detail-late">En retard : prévu le {formatDayLong(item.dueDate)}</p>}
      {task.description && <p className="detail-text">{task.description}</p>}
      <dl className="detail-list">
        {task.material && (
          <>
            <dt>Matériel</dt>
            <dd>{task.material}</dd>
          </>
        )}
        {task.product && (
          <>
            <dt>Produit</dt>
            <dd>{task.product}</dd>
          </>
        )}
        {task.durationMin > 0 && (
          <>
            <dt>Durée</dt>
            <dd>{task.durationMin} min</dd>
          </>
        )}
      </dl>

      {item.passes.some(Boolean) && (
        <ul className="pass-list">
          {item.passes.map((p, i) =>
            p ? (
              <li key={p.id}>
                <span>
                  ✓ {item.passes.length > 1 ? `Passage ${i + 1} : ` : ""}
                  {agentName(data, p.agentId)} à {formatTime(p.at)}
                </span>
                {canEdit(p) && (
                  <Btn kind="ghost" small onClick={() => undoCompletion(p.id)}>
                    Annuler
                  </Btn>
                )}
              </li>
            ) : null,
          )}
        </ul>
      )}
      {item.notDone && !item.complete && (
        <p className="detail-late">
          Non fait : {item.notDone.reason} ({agentName(data, item.notDone.agentId)})
          {item.notDone.comment ? ` — ${item.notDone.comment}` : ""}
        </p>
      )}

      {mine && (
        <div className="note-box">
          <Field label="Commentaire">
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              placeholder="Ex. : distributeur de savon cassé"
            />
          </Field>
          <Toggle checked={anomaly} onChange={setAnomaly} label="Signaler une anomalie" />
          {anomaly && <AnomalyHint data={data} />}
          <Btn
            kind="secondary"
            block
            disabled={comment.trim() === mine.comment && anomaly === mine.anomaly}
            onClick={() => {
              setCompletionNote(mine.id, comment.trim(), anomaly);
              onClose();
            }}
          >
            Enregistrer le commentaire
          </Btn>
        </div>
      )}

      {!item.complete && (
        <div className="detail-actions">
          <Btn
            kind="success"
            block
            onClick={() => {
              validateTask(item);
              onClose();
            }}
          >
            <Icon name="check" /> C'est fait
          </Btn>
          <Btn kind="secondary" block onClick={() => setMode("notdone")}>
            Pas fait…
          </Btn>
        </div>
      )}
    </Modal>
  );
}

/** Rappel affiché quand l'agent coche « anomalie » : personne n'est prévenu automatiquement. */
function AnomalyHint({ data }: { data: AppData }) {
  return (
    <div className="hint">
      Notée sur ta fiche : le responsable la verra à sa prochaine consultation, il n'est pas prévenu automatiquement.
      <ContactLine data={data} />
    </div>
  );
}

// ───────── Récapitulatif et signature ─────────

/** Motifs proposés en une touche pour une tâche essentielle non faite, avec un libellé court. */
const QUICK_REASONS: [reason: string, label: string][] = [
  ["Pas le temps", "Pas le temps"],
  ["Zone fermée", "Zone fermée"],
  ["Matériel manquant ou cassé", "Matériel"],
  ["Produit manquant", "Produit"],
];

export function Recap() {
  const data = useData();
  const session = useSession();
  const sheet = data.sheets.find((s) => s.id === session.sheetId);
  const me = data.agents.find((a) => a.id === session.agentId);
  const [signature, setSignature] = useState("");
  const [initials, setInitials] = useState(
    () => `${me?.firstName.trim()[0] ?? ""}${me?.lastName.trim()[0] ?? ""}`.toUpperCase(),
  );
  const [useInitials, setUseInitials] = useState(false);
  const [comment, setComment] = useState("");
  const [anomaly, setAnomaly] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [abandoning, setAbandoning] = useState(false);

  useEffect(() => {
    if (session.agentId && sheet?.sentAt) go("/merci", true);
    else if (!session.agentId || !sheet) go("/", true);
  }, [session.agentId, sheet]);
  if (!session.agentId || !sheet || sheet.sentAt) return null;

  const mine = data.completions.filter((c) => c.sheetId === sheet.id).sort((a, b) => a.at.localeCompare(b.at));
  const done = mine.filter((c) => c.status === "done");
  const notDone = mine.filter((c) => c.status === "not_done");
  const caughtUp = done.filter((c) => c.dueDate < c.doneDate);
  const anomalies = mine.filter((c) => c.anomaly);
  const stale = sheet.date < today();
  // Essentielles des moments déjà commencés, sans réponse : un motif est demandé avant l'envoi.
  // (Fiche de la veille : un motif saisi aujourd'hui est rattaché à cette fiche, on le compte aussi.)
  const answeredHere = new Set(notDone.map((c) => `${c.taskId}@${c.dueDate}`));
  const unanswered = unansweredEssentials(
    buildChecklist(data, sheet.date, sheet.test),
    { mode: sheet.mode, post: sheet.post },
    stale ? "23:59" : hhmm(),
    sheet.id,
  ).filter((i) => !answeredHere.has(`${i.task.id}@${i.dueDate}`));
  const signed = useInitials ? initials.trim().length >= 2 : signature !== "";
  const ready = signed && unanswered.length === 0;
  const blocker =
    unanswered.length > 0
      ? `Réponds aux ${unanswered.length} tâche${unanswered.length > 1 ? "s" : ""} en rouge`
      : !signed
        ? useInitials
          ? "Mets tes initiales en bas"
          : "Signe en bas avec ton doigt"
        : "";

  const send = () => {
    sendSheet(sheet.id, {
      signature: useInitials ? "" : signature,
      initials: useInitials ? initials.trim().toUpperCase() : "",
      comment: comment.trim(),
      anomaly,
    });
    go("/merci", true);
  };

  return (
    <Screen
      title="Ma fiche"
      subtitle={`${sheet.agentName} · ${formatDayLong(sheet.date)}`}
      onBack={stale ? undefined : () => go("/jour", true)}
      footer={
        <Btn block kind="success" disabled={!ready} onClick={() => setConfirming(true)}>
          {ready ? "Signer et envoyer ma fiche" : blocker}
        </Btn>
      }
    >
      {stale && (
        <p className="banner-warn">
          Ta fiche du {formatDayLong(sheet.date)} n'a pas été envoyée. Signe-la pour commencer un nouveau service.
        </p>
      )}

      {unanswered.length > 0 && (
        <section className="card card-danger">
          <h2>
            {unanswered.length} tâche{unanswered.length > 1 ? "s" : ""} essentielle{unanswered.length > 1 ? "s" : ""}{" "}
            sans réponse
          </h2>
          <p className="detail-zone">Pour chacune, touche la raison. Si tu l'as faite, reviens en arrière et valide-la.</p>
          {unanswered.length > 1 && (
            <Btn
              block
              kind="secondary"
              onClick={() => unanswered.forEach((i) => markNotDone(i, "Pas le temps", "", false))}
            >
              Pas le temps pour toutes
            </Btn>
          )}
          <ul className="unanswered">
            {unanswered.map((i) => (
              <li key={`${i.task.id}@${i.dueDate}`}>
                <strong>{i.task.name}</strong>
                <div className="reason-chips">
                  {QUICK_REASONS.map(([reason, label]) => (
                    <button key={reason} onClick={() => markNotDone(i, reason, "", reason.includes("manquant"))}>
                      {label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="stats">
        <div className="stat ok">
          <strong>{done.length}</strong>
          <span>faites</span>
        </div>
        <div className="stat warn">
          <strong>{notDone.length}</strong>
          <span>non faites</span>
        </div>
        <div className="stat">
          <strong>{caughtUp.length}</strong>
          <span>retards rattrapés</span>
        </div>
      </div>

      {done.length > 0 && (
        <section className="card">
          <h2>Mes tâches faites</h2>
          <ul className="recap-list">
            {done.map((c) => (
              <li key={c.id}>
                <span className="recap-time">{formatTime(c.at)}</span>
                <span>
                  {c.snapshot.taskName}
                  {c.dueDate < c.doneDate && <em className="tag warn">retard rattrapé</em>}
                  {c.comment && <small>« {c.comment} »</small>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {notDone.length > 0 && (
        <section className="card">
          <h2>Non faites</h2>
          <ul className="recap-list">
            {notDone.map((c) => (
              <li key={c.id}>
                <span className="recap-time">{formatTime(c.at)}</span>
                <span>
                  {c.snapshot.taskName}
                  <small>
                    {c.reason}
                    {c.comment ? ` — ${c.comment}` : ""}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {anomalies.length > 0 && (
        <div className="banner-warn">
          ⚠ {anomalies.length} anomalie{anomalies.length > 1 ? "s" : ""} notée{anomalies.length > 1 ? "s" : ""} sur ta
          fiche. Le responsable la verra à sa prochaine consultation : il n'est pas prévenu automatiquement.
          <ContactLine data={data} />
        </div>
      )}

      {mine.length === 0 && <Empty>Tu n'as validé aucune tâche pendant ce service.</Empty>}

      <section className="card">
        <h2>Un mot pour le responsable ?</h2>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={2}
          placeholder="Facultatif"
          aria-label="Commentaire général"
        />
        <Toggle checked={anomaly} onChange={setAnomaly} label="C'est une anomalie à signaler" />
      </section>

      <section className="card">
        <h2>Ma signature</h2>
        {useInitials ? (
          <Field label="Mes initiales">
            <input
              className="initials-input"
              value={initials}
              maxLength={4}
              onChange={(e) => setInitials(e.target.value.replace(/[^a-zA-ZÀ-ÿ]/g, ""))}
              autoCapitalize="characters"
              placeholder="Ex. : CD"
            />
          </Field>
        ) : (
          <SignaturePad onChange={setSignature} />
        )}
        <button className="linkbtn" onClick={() => setUseInitials(!useInitials)}>
          {useInitials ? "Signer au doigt à la place" : "Mettre mes initiales à la place"}
        </button>
      </section>

      <button className="linkbtn danger-link" onClick={() => setAbandoning(true)}>
        Abandonner cette fiche (ouverte par erreur, démonstration…)
      </button>

      {abandoning && (
        <Modal title="Abandonner ta fiche ?" onClose={() => setAbandoning(false)}>
          <p className="detail-text">
            À utiliser si tu n'étais pas en service : appli ouverte par erreur, démonstration, essai.{" "}
            {mine.length > 1 ? (
              <strong>
                Tes {mine.length} validations de cette fiche seront effacées et les tâches redeviendront « à faire ».
              </strong>
            ) : mine.length === 1 ? (
              <strong>Ta validation de cette fiche sera effacée et la tâche redeviendra « à faire ».</strong>
            ) : (
              <strong>Cette fiche est vide : elle sera simplement supprimée.</strong>
            )}{" "}
            Rien n'est envoyé au responsable.
          </p>
          <div className="detail-actions">
            <Btn
              kind="danger"
              block
              onClick={() => {
                abandonSheet();
                go("/", true);
              }}
            >
              Abandonner la fiche
            </Btn>
            <Btn kind="secondary" block onClick={() => setAbandoning(false)}>
              Garder ma fiche
            </Btn>
          </div>
        </Modal>
      )}

      {confirming && (
        <Modal title="Envoyer ta fiche ?" onClose={() => setConfirming(false)}>
          <p className="detail-text">
            {mine.length === 0 ? (
              <strong>Ta fiche est vide : tu n'as validé aucune tâche. </strong>
            ) : (
              <>
                <strong>
                  {done.length} tâche{done.length > 1 ? "s" : ""} faite{done.length > 1 ? "s" : ""}
                </strong>
                {notDone.length > 0 && `, ${notDone.length} non faite${notDone.length > 1 ? "s" : ""} avec un motif`}.{" "}
              </>
            )}
            Une fois envoyée, ta fiche ne peut plus être modifiée.
          </p>
          <div className="detail-actions">
            <Btn kind="success" block onClick={send}>
              Envoyer ma fiche
            </Btn>
            <Btn kind="secondary" block onClick={() => setConfirming(false)}>
              Revenir
            </Btn>
          </div>
        </Modal>
      )}
    </Screen>
  );
}

export function Thanks() {
  const session = useSession();
  const data = useData();
  const sync = useSync();
  const sheet = data.sheets.find((s) => s.id === session.sheetId);
  const count = data.completions.filter((c) => c.sheetId === sheet?.id && c.status === "done").length;
  const [left, setLeft] = useState(10);
  const finish = () => {
    logout();
    go("/", true);
  };
  // Appareil partagé : retour automatique à l'accueil, pour que le suivant n'agisse pas sous ce nom.
  useEffect(() => {
    if (left <= 0) {
      finish();
      return;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <div className="thanks">
      <div className="thanks-check">
        <Icon name="check" size={72} />
      </div>
      <h1>{sync.pending > 0 ? "Fiche enregistrée !" : "Fiche envoyée !"}</h1>
      {sync.pending > 0 && <p>Pas de réseau pour le moment : elle partira toute seule dès qu'il reviendra.</p>}
      <p>
        {count > 0
          ? `${count} tâche${count > 1 ? "s" : ""} validée${count > 1 ? "s" : ""}. Merci pour ton travail${sheet ? `, ${sheet.agentName.split(" ")[0]}` : ""} !`
          : "Merci, bonne fin de journée !"}
      </p>
      <Btn onClick={finish}>Terminer ({left})</Btn>
    </div>
  );
}
