# Panel GMAO hygiène — Aqua2Lacs — 11 décembre 2026

Neuf relecteurs simulés ont examiné l'appli (version démo testée en vrai sur téléphone 390×844 et tablette 1024×1366), son code, sa base de données et son référentiel de tâches. Chaque constat technique gardé ci-dessous a été vérifié dans le code ou reproduit par un test.

## Notes et verdicts

| Relecteur | Note | Verdict |
|---|---:|---|
| Agent d'hygiène sur le terrain | 6/10 | avec réserves |
| Inspecteur ARS / contrôle sanitaire | 4/10 | avec réserves |
| Directeur d'exploitation | 4/10 | avec réserves |
| Testeur qualité | 4/10 | avec réserves |
| Ergonomie et accessibilité | 5/10 | avec réserves |
| Sécurité et RGPD | 4/10 | avec réserves |
| Nouvel agent / remplaçant | 4/10 | avec réserves |
| Expert hygiène (métier) | 3/10 | **rejetterait** |
| Expert efficience | 4/10 | avec réserves |
| **Moyenne** | **4,2/10** | |

Ce qui tient, selon plusieurs relecteurs : une validation en une touche avec de gros boutons (28 touches pour un service complet), le verrouillage des fiches envoyées par la base, la copie des libellés à chaque validation, le PIN vérifié par le serveur, aucune clé secrète dans le dépôt, aucune dépendance vulnérable.

Légende des relecteurs : TER terrain · ARS inspecteur · DIR directeur · QA testeur · UX ergonomie · SEC sécurité/RGPD · NOV nouvel agent · HYG expert hygiène · EFF expert efficience.

---

## Bloquants

**1. Écran blanc définitif après l'envoi d'une fiche** — DIR
Si l'agent ferme l'appli après l'envoi sans toucher « Terminer », l'accueil et la checklist se renvoient l'un à l'autre en boucle. Plus personne ne peut se connecter sur l'appareil.
Où : `src/App.tsx:75`, `src/screens/agent.tsx:130`. Correction : dans la checklist, si la fiche est déjà envoyée, fermer la session au lieu de revenir à l'accueil.

**2. Des fiches signées peuvent être perdues sans trace** — QA
Si le responsable change le PIN d'un agent, ou désactive son profil, pendant que des validations attendent d'être envoyées, la file d'attente est vidée sans rien envoyer. Hors ligne, l'ancien PIN reste accepté sur l'appareil, ce qui aggrave le problème. Reproduit : 6 actions en attente → 0, aucune fiche reçue.
Où : `src/data/store.ts` (flushOutbox : `outbox.slice(count)` avant le test d'erreur ; connexion hors ligne). Correction : ne jamais jeter la file ; la garder « en attente de reconnexion » et la renvoyer après la nouvelle connexion de l'agent.

**3. Un seul envoi en échec bloque les fiches de tous les agents de l'appareil** — QA
Où : `src/data/store.ts` (flushOutbox : `if (res.error) return false` sur le premier lot). Correction : traiter chaque agent séparément et signaler les lots en échec.

**4. Tout l'historique peut être effacé en deux appuis** — ARS, DIR, SEC
« Effacer toutes les fiches » supprime définitivement les fiches réelles ; une fiche envoyée peut aussi être supprimée avec un motif de 3 lettres. Le journal ne garde que des nombres, sans le contenu ni l'auteur.
Où : `src/screens/adminRef.tsx` (Réglages), `supabase/schema.sql` (`admin_wipe`, `admin_delete_sheet`). Correction : limiter l'effacement en masse aux fiches de test ; remplacer la suppression d'une fiche réelle par un archivage (fiche masquée mais conservée, avec qui, quand, pourquoi).

**5. Les heures et dates des fiches viennent du téléphone, sans contrôle** — ARS, SEC
Une fiche peut être créée le 11/12 en se disant du 15/10 (reproduit). L'heure de réception par le serveur existe en base mais n'est jamais affichée.
Où : `supabase/schema.sql` (`agent_sync`), `src/data/remote.ts`, `src/screens/admin.tsx`. Correction : le serveur refuse une date éloignée de plus d'un jour de la sienne ; afficher « reçue le … » à côté de l'heure du téléphone, avec un repère en cas d'écart.

**6. Un agent peut lire tout l'historique nominatif de ses collègues** — SEC
La fonction de chargement accepte n'importe quelle date et renvoie toutes les validations de ce jour, avec nom, commentaire, motif et durée. Reproduit.
Où : `supabase/schema.sql` (`agent_pull`). Correction : date imposée par le serveur ; pour les collègues, ne renvoyer que « fait / pas fait ».

**7. N'importe qui sur Internet peut bloquer la connexion de tous les agents** — SEC
La liste des profils est publique ; 5 codes faux bloquent un profil 5 minutes ; un script peut le faire en continu. Le code à 4 chiffres peut aussi être trouvé en quelques jours.
Où : `supabase/schema.sql` (`list_agents`, `a2l_check_pin`). Correction : n'autoriser que les appareils inscrits par le responsable (jeton d'appareil) ; blocage progressif.

**8. Le référentiel ne protège plus les zones à risque** — HYG
- Les douches (sols pieds nus) ne sont plus désinfectées chaque jour en mode essentiel (tâche « Douches : sols, colonnes, murs » passée en non essentielle).
- Le désinfectant passé à l'autolaveuse n'a aucun temps de contact : la désinfection n'en est pas une.
- Les 4 pédiluves n'ont ni vidange, ni brossage, ni détartrage.
- Rien sur la légionelle : pas de purge des points d'eau peu utilisés, pas de détartrage des pommeaux.
- Le wellness (hammam, sauna, spa) n'est fait que le soir « si un agent est présent », alors que le protocole 2025 disait matin et soir.
Où : `src/domain/seed.ts`, `supabase/2026-11-tournee-matin.sql`. Correction : voir FOND-METIER.md.

**9. Les durées et la charge sont fausses** — EFF, TER, NOV, DIR
Les durées de la tournée sont environ 3 fois trop longues (277 min prévues contre environ 86 min mesurées). L'agent seul voit « Reste environ 6 h » à 6 h. 83 % des tâches du jour n'ont aucune durée, donc l'appli ne peut pas servir à dimensionner l'effectif.
Où : `src/domain/seed.ts:292-317`, `supabase/2026-11-tournee-matin.sql`, `src/domain/checklist.ts` (temps restant). Correction : appliquer les médianes mesurées + 15 % ; calculer le temps restant sur le moment en cours seulement.

**10. Sur un appareil partagé, on agit et on signe au nom d'un autre** — UX, NOV, SEC
- La session d'un agent ne se ferme jamais toute seule.
- Le lendemain, l'appareil s'ouvre sur la fiche non envoyée d'un collègue, sans redemander de code : l'agent suivant doit la signer ou ne peut pas commencer.
- Un simple point sur la zone de signature suffit à « signer ».
Où : `src/screens/agent.tsx` (fiche de la veille, écran Merci), `src/ui/components.tsx` (signature), `src/data/store.ts`. Correction : fermeture automatique après inactivité et après l'envoi ; fiche de la veille ouverte seulement avec le code de son propriétaire, sinon clôturée « non signée » ; tracé minimal exigé.

---

## Importants

**11. La tournée n'est pas sur le premier écran le matin** — TER, UX, NOV
Le bloc « En retard » (vidanges pataugeoire et jacuzzi…) s'affiche en premier, non repliable ; la tournée commence hors écran. Un novice risque de commencer par une vidange.
Où : `src/screens/agent.tsx` (section En retard). Correction : retards après la tournée, repliés ; vidanges réservées au responsable.

**12. Une validation par erreur passe inaperçue et se défait difficilement** — TER, UX, NOV, QA
Une touche valide ; la tâche disparaît en 1,6 s ; annuler demande 5 manipulations. Un double tap valide 2 passages d'un coup (reproduit). Deux agents qui valident le même passage en même temps n'en comptent qu'un.
Où : `src/screens/agent.tsx` (TaskCard), `src/data/store.ts` (validateTask), `src/domain/checklist.ts`. Correction : bandeau « Validé · Annuler » 5 s ; verrou d'1 s après une validation ; ranger les passages par ordre chronologique.

**13. On peut envoyer une fiche vide ou incomplète sans avertissement** — UX, NOV, TER, QA
Correction : avant l'envoi, lister les essentielles sans réponse et demander un motif (une touche « Pas le temps pour toutes ») ; confirmer l'envoi.

**14. Les anomalies n'ont aucun suivi** — ARS, DIR, NOV
Pas de statut « traitée », de « par qui », « quand », ni de liste des anomalies ouvertes : elles disparaissent de la vue du jour à minuit. Le message « Signaler au responsable » laisse croire qu'il est prévenu, alors que les alertes ne sont pas encore développées. Une anomalie déclarée puis « réglée » par l'agent avant l'envoi est effacée.
Correction : liste des anomalies ouvertes jusqu'à clôture par le responsable ; message honnête avec un numéro d'astreinte ; ne jamais effacer une anomalie.

**15. Le passé est recalculé avec le référentiel du jour** — DIR, QA, ARS
Désactiver une tâche, changer la période ou déclarer un jour fermé réécrit les jours précédents (reproduit : 78 → 68 tâches non réalisées). Les échéances annulées par le responsable disparaissent sans motif ni trace.
Correction : figer chaque jour la liste des tâches dues ; motif obligatoire et liste des annulations.

**16. Les produits sont génériques et contradictoires** — HYG, TER, NOV, ARS
« Désinfectant », « Désincrustant », « Ovisol », « Rubout »… alors que les bidons réels sont SANICID 500, ACTI'SURF, TERA CLEAN PRO, TERA DESCALER, CIF ANTI-CAL. Pas de dilution, de temps de contact, d'EPI. Le « produit du jour » contredit les tâches. Le produit utilisé n'est pas enregistré avec la validation.
Correction : un référentiel produits (nom, dilution, temps de contact, rinçage, EPI) lié aux tâches et copié dans chaque validation.

**17. Doublons et charge déséquilibrée** — EFF
Plages (4 tâches pour le même geste), espace personnel (tâches de la tournée et anciennes tâches actives ensemble), casiers (3 fois), inox (5 fois par jour), machine rincée (2 fois). À deux, le poste 1 porte toute la tournée et le poste 2 environ 15 minutes d'essentiel. La tournée change 5 fois d'étage avant l'ouverture.
Où : `src/domain/seed.ts`. Correction : voir FOND-METIER.md.

**18. Le responsable ne peut pas piloter** — DIR, EFF
- La vue du jour compte toutes les tâches, même en mode seul : tous les jours sont « rouges ».
- Pas de vue semaine, par agent ou par zone ; pas de taux de « non fait » par tâche.
- L'ordre de la tournée n'est modifiable que par script SQL.
- Au-delà de 70 jours, la vue du jour affiche à tort « 0 fiche reçue ».
- Un seul compte responsable, sans « mot de passe oublié ».

**19. Les modifications du responsable sont perdues hors ligne** — DIR
Où : `src/data/store.ts` (adminWrite). Correction : file d'attente ou état « non enregistré » explicite.

**20. L'appli ne démarre pas sans réseau** — TER, UX
Pas de service worker : une appli fermée ne se rouvre pas dans un local sans Wi-Fi ; l'état « hors ligne » est peu visible. Correction : service worker, bandeau hors ligne fixe.

**21. Données personnelles et chronométrage** — SEC
- PIN en clair sur l'appareil, et empreinte hors ligne cassable en quelques millisecondes.
- La session responsable reste ouverte sur un appareil partagé.
- Aucune durée de conservation ni purge, aucune information des agents.
- Le chronométrage nominatif d'une agente (7 matinées) relève d'un contrôle de l'activité : information individuelle préalable et, le cas échéant, consultation du CSE à vérifier ; anonymiser les profils de chronométrage.
- Taille des données non limitée (une signature de 20 Mo acceptée).

**22. Aucun test automatisé de la synchronisation ni des fonctions SQL** — QA
Les bugs 2, 3, 12 sont passés inaperçus. Correction : tests du magasin avec un faux serveur, tests des fonctions SQL.

**23. Accessibilité** — UX
Contrastes insuffisants (bordures 1,4:1, texte blanc sur turquoise 3,3:1, focus 2,6:1), fenêtre de détail non utilisable au clavier, débordement à 200 % de zoom, plusieurs boutons sous 48 px (dont « Annuler » du chronomètre, collé à « Terminer »).

**24. Aide et vocabulaire** — NOV
Aucune aide intégrée ; « 0/2 », « Matinée 0/0 », « essentielles », « poste 1 » ne sont expliqués nulle part ; un remplaçant sans profil est bloqué ; pas de motif « pas formé » ou « matériel introuvable ».

**25. Maintenance pour un non-développeur** — DIR
Mises à jour de la base par scripts SQL à copier-coller ; en cas de base pas à jour, le message dit « Vérifiez le réseau ». La fiche papier est un second référentiel séparé (le robot wellness en est retiré mais reste essentiel dans l'appli). Correction : contrôle de version de la base avec message clair ; fiche papier générée depuis le référentiel de l'appli.

---

## Mineurs

26. Compteurs contradictoires (37 à l'accueil, « il reste 61 » au récapitulatif) ; groupes vides « 0/0 » — TER, UX, NOV.
27. Déconnexion en une touche, icône ambiguë — TER, UX, DIR.
28. Initiales et commentaire au clavier avec des gants — TER.
29. Écran qui se met en veille pendant l'autolaveuse (pas de maintien d'écran allumé) — TER.
30. Tâches « plusieurs jours par semaine » jamais reportées en retard ; retards perdus après 62 jours — QA.
31. Deux envois peuvent tourner en parallèle à la connexion — QA.
32. Fiche oubliée la veille : pas de rappel ni de clôture — TER, QA.
33. Identité limitée à « Prénom + initiale » ; profil « test » attribuable à un vrai agent — ARS.
34. Image de signature non vérifiée (pixel espion possible) — SEC.
35. Bascule scolaire/vacances manuelle et rétroactive — DIR.

## Écarté ou nuancé après vérification

- « Le premier compte connecté devient responsable » (SEC) : vrai dans le code, mais sur votre projet les inscriptions sont fermées et le compte responsable est déjà pris (vérifié le 13/11). Risque à traiter seulement pour une réinstallation.
- Photos, alertes e-mail et export PDF : non développés, donc pas des bugs. Priorités proposées par les relecteurs : alertes d'anomalie (DIR), export PDF (ARS, DIR), photos (TER).
