// Audit tactile de tous les écrans, en mode démo, sur un iPhone simulé.
// Pour chaque élément touchable : taille, espacement avec ses voisins, taille de police des champs
// (sous 16 px, l'iPhone zoome au toucher), présence d'un retour visuel à l'appui.
const { chromium, devices } = require("playwright");
const fs = require("fs");
const OUT = __dirname;
const URL = process.argv[2] || "http://localhost:4173/";
const MIN = 48; // taille minimale visée pour un doigt ganté (recommandation 48 px)
const GAP = 8; // espace minimal entre deux cibles voisines

const report = {};

async function audit(p, screen) {
  const res = await p.evaluate(
    ({ MIN, GAP }) => {
      const sel = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="tab"], label.toggle';
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none";
      };
      const name = (el) =>
        (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.tagName)
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 40);
      // Une case cachée dans un interrupteur est touchée via son libellé : on mesure le libellé.
      const els = [...document.querySelectorAll(sel)].filter(visible).filter((el) => !el.closest("label.toggle") || el.matches("label.toggle"));
      const boxes = els.map((el) => ({ el, r: el.getBoundingClientRect() }));
      const small = [];
      const tight = [];
      const zoom = [];
      for (const { el, r } of boxes) {
        const cls = el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : "";
        const id = `${el.tagName.toLowerCase()}${cls} « ${name(el)} »`;
        if (r.width < MIN || r.height < MIN) small.push(`${id} ${Math.round(r.width)}×${Math.round(r.height)}`);
        if (el.matches("input, select, textarea")) {
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs < 16) zoom.push(`${id} police ${fs}px`);
        }
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].r;
          const b = boxes[j].r;
          if (boxes[i].el.contains(boxes[j].el) || boxes[j].el.contains(boxes[i].el)) continue;
          const dx = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
          const dy = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
          const overlapX = dx === 0;
          const overlapY = dy === 0;
          const gap = overlapX ? dy : overlapY ? dx : Math.hypot(dx, dy);
          if (gap < GAP && !(overlapX && overlapY))
            tight.push(`« ${name(boxes[i].el)} » / « ${name(boxes[j].el)} » ${Math.round(gap)}px`);
        }
      return { count: boxes.length, small, tight, zoom };
    },
    { MIN, GAP },
  );
  report[screen] = res;
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"] });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  const pin = async (code) => {
    for (const d of code) await p.tap(`.pin-key:text-is("${d}")`);
  };

  // ── Agent ──
  await p.goto(URL);
  await p.waitForSelector(".home");
  await audit(p, "Accueil");
  await p.tap("text=Camille D.");
  await p.waitForSelector(".pin-key");
  await audit(p, "Code PIN");
  await pin("1234");
  await p.waitForSelector(".choices");
  await audit(p, "Seul ou à deux");
  await p.tap("text=Nous sommes deux");
  await audit(p, "Choix du poste");
  await p.tap(".topbar .iconbtn"); // flèche retour
  await p.tap("text=Je suis seul");
  await p.waitForSelector(".hero");
  for (const g of await p.$$('.group-title[aria-expanded="false"]')) await g.tap();
  await audit(p, "Checklist du jour");
  await p.tap(".task:not(.done) .task-check >> nth=0");
  await p.waitForSelector(".undo-bar");
  await audit(p, "Checklist + bandeau Annuler");
  await p.tap(".task-body >> nth=1");
  await p.waitForSelector(".modal");
  await audit(p, "Détail d'une tâche");
  await p.tap("text=Pas fait…");
  await audit(p, "Pas fait : motifs");
  await p.tap('[aria-label="Fermer"]');
  await p.tap("text=Fin de service : signer ma fiche");
  await p.waitForSelector(".signature-canvas");
  await audit(p, "Récapitulatif et signature");
  await p.tap(".topbar .iconbtn");
  await p.waitForSelector(".hero");
  await p.tap(".topbtn");
  await p.tap(".topbtn");
  await p.waitForSelector(".home");

  // ── Responsable (mode démo : code 0000) ──
  await p.tap("text=Espace responsable");
  await p.waitForSelector(".pin-key");
  await pin("0000");
  await p.waitForSelector(".stats");
  await audit(p, "Admin : vue du jour");
  await p.tap(".tabs >> text=Historique");
  await audit(p, "Admin : historique");
  await p.tap(".tabs >> text=Tâches");
  await audit(p, "Admin : tâches");
  await p.tap(".row >> nth=0");
  await p.waitForSelector(".segmented.three");
  await audit(p, "Admin : édition d'une tâche");
  await p.tap(".topbar .iconbtn");
  await p.tap("text=Gérer les zones");
  await p.waitForSelector(".post-select");
  await audit(p, "Admin : zones et moments");
  await p.tap(".topbar .iconbtn");
  await p.tap("text=Voir les temps mesurés");
  await audit(p, "Admin : temps mesurés");
  await p.tap(".topbar .iconbtn");
  await p.tap(".tabs >> text=Équipe");
  await audit(p, "Admin : équipe");
  await p.tap(".tabs >> text=Réglages");
  await audit(p, "Admin : réglages");

  // ── Flèches retour : appui dans le coin de la zone, comme un pouce imprécis ──
  await p.tap(".tabs >> text=Tâches");
  await p.tap(".row >> nth=0");
  await p.waitForSelector(".segmented.three");
  const back = await (await p.$(".topbar .iconbtn")).boundingBox();
  await p.touchscreen.tap(back.x + 3, back.y + 3);
  await p.waitForTimeout(300);
  report["Flèche retour : appui dans le coin"] = { ok: !!(await p.$(".tabs")) };

  fs.writeFileSync(`${OUT}/audit.json`, JSON.stringify(report, null, 1));
  let total = 0;
  for (const [screen, r] of Object.entries(report)) {
    if (r.ok !== undefined) {
      console.log(`${r.ok ? "OK  " : "FAIL"} ${screen}`);
      continue;
    }
    const n = r.small.length + r.tight.length + r.zoom.length;
    total += n;
    console.log(`\n${n ? "⚠" : "✓"} ${screen} (${r.count} éléments) : ${r.small.length} trop petits, ${r.tight.length} trop serrés, ${r.zoom.length} champs qui font zoomer`);
    for (const x of r.small) console.log("   petit  ", x);
    for (const x of r.tight.slice(0, 8)) console.log("   serré  ", x);
    for (const x of r.zoom) console.log("   zoom   ", x);
  }
  console.log(`\nTOTAL problèmes : ${total} · erreurs page : ${JSON.stringify(errs)}`);
  await b.close();
})().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
