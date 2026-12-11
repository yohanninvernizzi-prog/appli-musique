# Plan d'amélioration

Chaque lot est court et se termine par une version testée. Les lots qui touchent la base fournissent un script Supabase à lancer, comme les précédents. Rien n'est commencé sans votre accord.

## Lot 1 — Ne plus perdre ni fausser de fiches (bloquants techniques)

1. Corriger l'écran blanc après l'envoi d'une fiche (problème 1).
2. Ne plus jamais vider la file d'attente : en cas de PIN changé ou de profil désactivé, garder les actions et les renvoyer après reconnexion ; refuser l'ancien PIN hors ligne une fois le changement connu (problème 2).
3. Envois indépendants par agent : un lot en échec ne bloque plus les autres (problème 3).
4. Effacement en masse limité aux fiches de test ; suppression d'une fiche réelle remplacée par un archivage qui garde le contenu, l'auteur et le motif (problème 4).
5. Le serveur refuse les dates éloignées de plus d'un jour ; affichage de « reçue le … » dans le détail des fiches (problème 5).
6. Chargement agent : date imposée par le serveur, et plus aucune donnée nominative des collègues (problème 6).
7. Verrou d'une seconde après une validation (double tap) et rangement des passages par ordre chronologique (problème 12, partie technique).
8. Tests automatisés de la file d'attente et des fonctions SQL modifiées (problème 22).

Fichiers : `src/App.tsx`, `src/screens/agent.tsx`, `src/data/store.ts`, `src/data/remote.ts`, `src/screens/admin.tsx`, `src/screens/adminRef.tsx`, `src/domain/checklist.ts`, `supabase/schema.sql`, nouveaux tests.

**C'est terminé quand** : les scénarios reproduits par le testeur qualité (PIN changé hors ligne, profil désactivé, lot en échec, double tap, antidatage, lecture de l'historique d'un collègue, écran blanc) échouent tous à reproduire le problème dans les tests automatisés ; le script Supabase passe sur une copie de base ; le test multi-appareils existant reste vert.

## Lot 2 — Un appareil partagé fiable et une journée claire pour l'agent

1. Fermeture automatique de la session après inactivité et après l'envoi ; fiche de la veille ouverte seulement avec le code de son propriétaire, sinon clôturée « non signée » pour le responsable (problème 10).
2. Signature : tracé minimal exigé ; récapitulatif avec les essentielles sans réponse et confirmation avant l'envoi (problèmes 10 et 13).
3. Bandeau « Validé · Annuler » pendant 5 s (problème 12).
4. Retards affichés après la tournée et repliés ; vidanges réservées au responsable (problème 11).
5. Durées recalées sur les mesures ; temps restant et compteur limités au moment en cours ; groupes vides masqués (problèmes 9 et 26).
6. Message d'anomalie honnête, avec numéro d'astreinte configurable (problème 14, partie agent).

**C'est terminé quand** : à 6 h, la première tâche de la tournée est visible sans défiler ; le temps restant affiché correspond aux mesures à ±15 % ; une fiche ne part pas sans tracé réel ni sans réponse sur les essentielles ; un appareil laissé 15 min sans usage revient à l'accueil.

## Lot 3 — Le référentiel 2026 (avec vous)

À construire avec vous, à partir de FOND-METIER.md : liste « essentielles » selon le risque, pédiluves, désinfection avec temps de contact, légionelle, wellness du matin, produits réels avec dilution, suppression des doublons, rotation du fond, postes 1/2 rééquilibrés par étage. Fiche papier générée depuis le même référentiel.

**C'est terminé quand** : vous avez validé le tableau des tâches ; la journée type tient dans les heures disponibles à 0,8 ETP, avec les créneaux non couverts affichés ; la fiche papier et l'appli affichent exactement les mêmes tâches.

## Lot 4 — Pilotage du responsable

Anomalies ouvertes avec clôture (qui, quand, action) ; vue du jour centrée sur les essentielles ; jours passés figés ; vue semaine par zone et par agent ; ordre de la tournée modifiable dans l'appli ; contrôle de version de la base avec message clair ; modifications non perdues hors ligne.

**C'est terminé quand** : vous pouvez répondre en moins d'une minute à « le hammam a-t-il été fait chaque jour cette semaine ? » et à « quelles anomalies sont encore ouvertes ? ».

## Lot 5 — Sécurité et RGPD

Appareils inscrits par le responsable (fin du blocage à distance), jeton de session au lieu du PIN gardé sur l'appareil, session responsable non persistante, limites de taille, durée de conservation et purge, information des agents, chronométrage anonymisé.

**C'est terminé quand** : les attaques démontrées par le relecteur sécurité échouent sur une copie de base, et une notice d'information est affichée aux agents.

## Lot 6 — Fonctions prévues

Service worker (démarrage hors ligne), alertes e-mail d'anomalie, export PDF des fiches et d'une période, photos d'anomalie, accessibilité (contrastes, clavier, zoom).

**C'est terminé quand** : l'appli se rouvre sans réseau ; une anomalie déclenche un e-mail ; un PDF d'une période est lisible par un contrôleur.
