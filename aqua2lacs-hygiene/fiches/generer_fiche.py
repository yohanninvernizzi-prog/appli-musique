"""Fiche d'hygiène journalière Aqua2Lacs (A4 recto-verso) : génère le HTML à imprimer en PDF."""
import base64
import sys

logo = base64.b64encode(open(sys.argv[1], "rb").read()).decode()
out = sys.argv[2]

# (tâche, consigne, jours, minutes indicatives, nombre de cases)
TOURNEE = [
    ("Salle de pause", "coup de propre : rangement, table, évier", "lun–ven", 4, 1),
    ("Personnel : poubelles + sanitaires", "vider les poubelles, WC et lavabo", "lun–ven", 3, 1),
    ("Accueil : poubelles + sanitaire", "tous les sacs ; WC, miroir, lavabo microfibre ; brosse à tremper (désinfectant) ; rouleau", "", 4, 1),
    ("Déchaussage : poubelles + bancs", "bancs, miroirs, lavabo, plan à langer à la microfibre", "", 3, 1),
    ("Vestiaires 1 et 2 : poubelles + casiers", "casiers, bancs, traces sur les cabines", "", 9, 1),
    ("Vestiaires publics : sanitaires + poubelles", "WC et dessous, brosse, papier, lavabos ; brosse à tremper", "", 9, 1),
    ("Aspirateur : locaux du personnel", "salle de pause, vestiaires, couloir", "lun–ven", 8, 1),
    ("Aspirateur : accueil + sas", "hall, banque, boutique, 2 sas, tapis ; déplacer le mobilier", "", 11, 1),
    ("Aspirateur : déchaussage", "sèche-cheveux, angles, sous les bancs, pédiluve", "", 5, 1),
    ("Aspirateur : vestiaires", "bien passer SOUS les bancs des cabines", "", 10, 1),
    ("Aspirateur : sanitaires + douches", "sous les bancs, bondes d'évacuation", "", 9, 1),
    ("Autolaveuse SC400 : accueil → douches", "plusieurs passages sur les traces ; brosse aux endroits inaccessibles", "", 28, 1),
    ("Robot du bassin", "retirer, rincer au local, relancer un cycle si non passé la nuit", "", None, 1),
    ("Tour des plages : autolaveuse SC650", "vider les poubelles, ramasser pansements, cheveux, objets perdus", "", None, 1),
    ("Robot wellness", "mise en service", "", None, 1),
]

AVANT_SUITE = [
    ("Douches", "sols, colonnes, murs ; siphons soulevés et brossés (désincrustant) ; niveau de savon", "", 1),
    ("Accueil : surfaces de contact", "poignées des 2 portes du sas, tripode, comptoir, tables, fauteuils (désinfectant)", "", 1),
    ("Déchaussage : faïence murale", "retirer les marques et le calcaire", "", 1),
    ("Bassins : banquettes + faïences", "produit puis rinçage ; pulvérisateur + brosse (désincrustant)", "", 1),
    ("Bassins : transats", "microfibre désinfectante", "", 1),
    ("Bassins : vitres pataugeoire + pentaglisse", "", "", 1),
    ("Bassins : rebords, contremarches, échelles", "", "", 1),
    ("Ligne d'eau", "bassin sportif, pataugeoire, wellness (Ovisol)", "lun", 1),
    ("Toboggan : plage, pédiluve, inox, escalier", "autolaveuse + brosse + jet ; garde-corps inox ; escalier jet + brossage", "", 1),
    ("Wellness : inox", "garde-corps jacuzzi, cols de cygne (pierre à inox)", "", 1),
]

MATINEE = [
    ("Locaux du personnel", "salle de pause, WC, couloir : aspirateur + autolaveuse", "sam, dim", 1),
    ("Déchaussage : sol et pédiluves", "curage des marques (Rubout) ; caniveaux brosse + jet", "", 1),
    ("Portes et encadrements", "2 entrées fitness, vestiaires fitness, portes battantes aquatiques", "", 1),
    ("Casiers : haut des blocs", "intérieur, extérieur et dessus (escabeau)", "", 1),
    ("Douches + sanitaires en profondeur", "parois, charnières, VMC, encadrements ; calcaire", "", 1),
    ("Plages : autolaveuse complète", "en déplaçant les transats ; brosse aux endroits inaccessibles", "", 1),
    ("Plages : désinfection au jet", "brosser les traces que le jet n'élimine pas ; siphons des bassins", "", 1),
    ("Bassins : vitres, menuiseries, inox", "microfibre à hauteur d'homme ; inox à la pierre", "", 1),
    ("Toboggan : caniveaux + escalier", "caniveaux ; marches au mini mono ; rambardes", "", 1),
    ("Bureau MNS + infirmerie", "aspirateur, autolaveuse, vitres, poubelles", "", 1),
    ("Sanitaire bassin", "nettoyer puis laisser la porte ouverte pour ventiler", "", 1),
    ("Wellness : vitres + thé", "vitres et menuiseries ; thé et eau détox avec l'affiche", "", 1),
    ("Vestiaires scolaires", "si non faits la veille après 16 h", "lun–ven", 1),
]

APREM = [
    ("Accueil", "aspirateur ou autolaveuse, papiers, feuilles ; portes et tripodes", "", 2),
    ("Sanitaire accueil", "propreté, papier, sacs", "", 2),
    ("Déchaussage", "autolaveuse ou raclette : retirer l'eau, effacer les traces", "", 2),
    ("Vestiaires", "autolaveuse ou aspirateur (limiter le jet), traces, déchets, sacs", "", 2),
    ("Sanitaires H/F/BB", "WC complets, papier ; jet ou autolaveuse au sol", "", 2),
    ("Douches", "jet, vider les bondes, traces, niveau de savon", "", 2),
    ("Plages bassins : allées", "autolaveuse sans déplacer le mobilier", "", 1),
    ("Wellness : allées + tisanerie", "autolaveuse ; bonde, thé, verres ; inox galerie", "", 1),
    ("Vestiaires scolaires", "après 16 h : aspirateur, autolaveuse, bancs, cabines", "lun–ven", 1),
    ("Salle de réunion / massage", "aspirateur, autolaveuse, vitres, mobilier, rangement", "jeu", 1),
    ("Personnel : vestiaire + bureaux", "sol, douches, miroir ; aspirateur, poubelles", "", 1),
]

FERMETURE = [
    ("Wellness : plage + jacuzzi", "poubelles, transats et jacuzzi désinfectés, verres", "soir *", 1),
    ("Wellness : tisanerie", "placards, bondes du thé, bac, verres au lave-vaisselle", "soir *", 1),
    ("Wellness : sols + douches", "autolaveuse ; faïence et colonnes : calcaire", "soir *", 1),
    ("Hammam", "jet + brossage banquettes (désincrustant) ; vitre, poignée", "soir *", 1),
    ("Sauna", "aspirateur + frange, JAMAIS d'eau ; vitre, poignée", "soir *", 1),
    ("Fontaine à glace", "tuyau, bac, faïence", "mar", 1),
    ("Fitness : sols + sanitaire", "aspirateur + autolaveuse ; rebords, recharges, poubelles", "mar, mer, ven", 1),
    ("Fitness : machines + petit matériel", "poussière, traces, graissage", "ven", 1),
    ("Bébés nageurs : mise en place", "plan à langer sur transat, 2 totems", "sam", 1),
    ("Machine rincée + rechargée", "pour le collègue suivant, avec le produit du jour", "", 1),
]

PERIODIQUES = [
    ("Pataugeoire : vidange + nettoyage", "", "1er lundi", 1),
    ("Jacuzzi : vidange + désinfection, avec sa plage", "", "1er lundi", 1),
    ("Vitres du toboggan", "", "1er week-end", 1),
    ("Vitres de la salle fitness", "", "1er week-end", 1),
]


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def rows(items, numbered=False):
    html = []
    for i, it in enumerate(items, 1):
        if numbered:
            name, consigne, days, minutes, boxes = it
        else:
            name, consigne, days, boxes = it
            minutes = None
        box = '<span class="box"></span>' * boxes
        num = f'<span class="num">{i}</span>' if numbered else ""
        cons = f' <span class="c">· {esc(consigne)}</span>' if consigne else ""
        dcell = f'<span class="day">{esc(days)}</span>' if days else ""
        tcell = f"{minutes} min" if minutes else ("" if not numbered else "–")
        cols = (
            f'<td class="b">{box}</td><td class="t">{num}<b>{esc(name)}</b>{cons}</td>'
            f'<td class="d">{dcell}</td>'
        )
        if numbered:
            cols += f'<td class="m">{tcell}</td>'
        cols += '<td class="i"></td><td class="h"></td>'
        html.append(f"<tr>{cols}</tr>")
    return "\n".join(html)


def section(title, sub, items, cls="", numbered=False):
    head = '<th class="b"></th><th class="t">Tâche · consigne</th><th class="d">Jours</th>'
    if numbered:
        head += '<th class="m">Temps</th>'
    head += '<th class="i">Initiales</th><th class="h">Heure</th>'
    return f"""
<section class="sec {cls}">
  <h2>{title}<small>{sub}</small></h2>
  <table class="{'numbered' if numbered else ''}">
    <thead><tr>{head}</tr></thead>
    <tbody>
{rows(items, numbered)}
    </tbody>
  </table>
</section>"""


days_boxes = "".join(f'<span class="dbox">{d}</span>' for d in ["L", "M", "Me", "J", "V", "S", "D"])
produit = "".join(
    f"<td><b>{d}</b><br>{p}</td>"
    for d, p in [
        ("Lun", "Désincrustant"), ("Mar", "Dégraissant"), ("Mer", "Désinfectant"), ("Jeu", "Désincrustant"),
        ("Ven", "Dégraissant"), ("Sam", "Désinfectant"), ("Dim", "Désinfectant"),
    ]
)

html = f"""<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Fiche d'hygiène journalière Aqua2Lacs</title>
<style>
@page {{ size: A4; margin: 9mm 9mm 8mm; }}
:root {{ --petrol:#075e86; --blue:#2caae1; --soft:#e4f3fa; --orange:#c2570c; --ink:#0c2a38; --muted:#4c6875; --line:#b9ccd6; }}
* {{ box-sizing: border-box; }}
body {{ margin:0; font-family: Inter, "DejaVu Sans", Arial, sans-serif; color: var(--ink); font-size: 7.9pt; line-height: 1.22; }}
.page {{ page-break-after: always; display:flex; flex-direction:column; gap: 2.4mm; }}
.page:last-child {{ page-break-after: auto; }}
header {{ display:flex; gap:4mm; align-items:center; border-bottom: 0.6mm solid var(--petrol); padding-bottom: 2mm; }}
header img {{ width: 27mm; border-radius: 2mm; }}
header h1 {{ margin:0; font-size: 14pt; color: var(--petrol); letter-spacing: 0.01em; }}
header .sub {{ color: var(--muted); font-size: 7.6pt; margin-top: 0.6mm; }}
.meta {{ margin-left:auto; display:grid; grid-template-columns: auto 1fr; gap: 1.6mm 2mm; align-items:end; font-size: 8pt; min-width: 86mm; }}
.meta .l {{ color: var(--muted); font-weight: 600; }}
.meta .f {{ border-bottom: 0.25mm solid var(--ink); height: 4.6mm; }}
.dbox {{ display:inline-block; min-width: 6.2mm; text-align:center; border: 0.25mm solid var(--ink); border-radius: 1mm; margin-right: 0.8mm; padding: 0.3mm 0; font-weight: 700; font-size: 7.4pt; }}
.prod {{ width:100%; border-collapse: collapse; font-size: 7pt; text-align:center; }}
.prod td {{ border: 0.25mm solid var(--line); padding: 0.6mm 0.4mm; }}
.prod td:first-child {{ background: var(--soft); font-weight:700; color: var(--petrol); text-align:left; padding-left: 1.5mm; width: 25mm; }}
.sec h2 {{ margin:0 0 0.8mm; font-size: 9.2pt; color:#fff; background: var(--petrol); padding: 1.1mm 2mm; border-radius: 1.2mm; display:flex; justify-content:space-between; align-items:baseline; gap: 3mm; }}
.sec.orange h2 {{ background: var(--orange); }}
.sec.teal h2 {{ background: #0e7f7a; }}
.sec h2 small {{ font-weight: 500; font-size: 7.2pt; opacity: 0.95; }}
table {{ width:100%; border-collapse: collapse; table-layout: fixed; }}
th {{ font-size: 6.4pt; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 700; text-align:left; padding: 0 1mm 0.4mm; }}
td {{ border-top: 0.2mm solid var(--line); padding: 0.62mm 1mm; vertical-align: middle; }}
tbody tr:nth-child(even) td {{ background: #f4f9fb; }}
.b {{ width: 11mm; white-space: nowrap; }}
.box {{ display:inline-block; width: 3.6mm; height: 3.6mm; border: 0.35mm solid var(--ink); border-radius: 0.6mm; margin-right: 0.9mm; vertical-align: middle; background:#fff; }}
.t b {{ font-weight: 700; }}
.c {{ color: var(--muted); }}
.num {{ display:inline-block; width: 4.2mm; height: 4.2mm; line-height: 4.2mm; border-radius: 50%; background: var(--petrol); color:#fff; font-size: 6.4pt; font-weight: 700; text-align:center; margin-right: 1.4mm; vertical-align: middle; }}
.d {{ width: 21mm; }}
.day {{ display:inline-block; background: #fff1d6; color: #7a4a00; border-radius: 1mm; padding: 0.2mm 1mm; font-weight: 700; font-size: 6.8pt; }}
.m {{ width: 11mm; text-align:right; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }}
.i {{ width: 14mm; border-left: 0.2mm solid var(--line); }}
.h {{ width: 12mm; border-left: 0.2mm solid var(--line); }}
.note {{ font-size: 7pt; color: var(--muted); margin: 0.6mm 0 0; }}
.two {{ display:grid; grid-template-columns: 1fr 1fr; gap: 3mm; }}
.box-area {{ border: 0.25mm solid var(--line); border-radius: 1.2mm; padding: 1.4mm 2mm; }}
.box-area h3 {{ margin: 0 0 1mm; font-size: 8pt; color: var(--petrol); }}
.lines div {{ border-bottom: 0.2mm solid var(--line); height: 5mm; }}
.sign {{ display:grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }}
.sign div {{ border: 0.25mm solid var(--line); border-radius: 1.2mm; height: 13mm; padding: 1mm 1.6mm; font-size: 7pt; color: var(--muted); font-weight: 600; }}
.rules {{ margin: 0; padding-left: 4mm; font-size: 7.2pt; }}
.rules li {{ margin-bottom: 0.3mm; }}
footer {{ margin-top:auto; font-size: 6.4pt; color: var(--muted); display:flex; justify-content:space-between; }}
</style></head><body>

<div class="page">
  <header>
    <img src="data:image/jpeg;base64,{logo}" alt="Aqua2Lacs">
    <div>
      <h1>Fiche d'hygiène journalière</h1>
      <div class="sub">Une case cochée = tâche faite. Initiales et heure à chaque ligne.</div>
    </div>
    <div class="meta">
      <span class="l">Date</span><span class="f"></span>
      <span class="l">Jour</span><span>{days_boxes}</span>
      <span class="l">Agent matin</span><span class="f"></span>
      <span class="l">Agent après-midi</span><span class="f"></span>
    </div>
  </header>

  <table class="prod"><tr><td>Produit du jour<br><span style="font-weight:500;color:var(--muted)">machine / jet</span></td>{produit}</tr></table>

  {section("1 · Avant l'ouverture : la tournée", "Arrivée 6 h en semaine, 7 h le week-end · dans cet ordre", TOURNEE, numbered=True)}
  <p class="note">Temps indicatifs mesurés au chronomètre (médiane + 15 %), environ 1 h 50 pour les étapes 1 à 12. Le week-end, les étapes 1, 2 et 7 sont faites en matinée.</p>

  {section("2 · Avant l'ouverture : bassins, douches, toboggan", "Avant le premier public de la zone", AVANT_SUITE)}
  {section("Tâches périodiques", "Noter la date dans « Heure »", PERIODIQUES)}

  <footer><span>Aqua2Lacs · fiche provisoire en attendant le protocole 2026</span><span>Recto 1/2</span></footer>
</div>

<div class="page">
  {section("3 · Matinée", "Entretien en profondeur", MATINEE)}
  {section("4 · Après-midi", "Au moins 2 passages : une case par passage", APREM, cls="orange")}
  {section("5 · Fermeture", "* wellness : le soir, quand un agent est présent", FERMETURE, cls="teal")}

  <div class="two">
    <div class="box-area">
      <h3>Anomalies · matériel cassé · produit manquant</h3>
      <div class="lines"><div></div><div></div><div></div><div></div></div>
    </div>
    <div class="box-area">
      <h3>Règles d'or</h3>
      <ul class="rules">
        <li>Brosse WC : toujours à tremper avec du désinfectant.</li>
        <li>Sauna : JAMAIS d'eau sur le bois.</li>
        <li>Fin de poste : machine rincée et rechargée.</li>
        <li>Acide puis rinçage, puis désinfectant : jamais mélangés.</li>
        <li>Insister là où on ne regarde pas : sous les bancs, bondes, angles.</li>
        <li>Dégradation constatée : nettoyer et signaler.</li>
      </ul>
    </div>
  </div>

  <div class="sign">
    <div>Signature agent matin</div>
    <div>Signature agent après-midi</div>
    <div>Visa responsable</div>
  </div>

  <footer><span>Fiche à remettre au responsable en fin de journée</span><span>Verso 2/2</span></footer>
</div>
</body></html>"""
open(out, "w", encoding="utf-8").write(html)
print("ok", len(html))
