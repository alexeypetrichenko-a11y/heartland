# J1 · Décomposition technique et critères de passage

[Contrats J0.2](J0-CONTRATS-J1.md) · [Recette et déterminisme](J1-DETERMINISME.md) · [J0 #59](https://github.com/alexeypetrichenko-a11y/heartland/issues/59) · [J1 #60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60)

**Préparation uniquement. Aucun lot engagé.** La validation des choix de gameplay n’ouvre pas J1. Avant J1-A, consigner la validation finale de J0 par le propriétaire, puis son autorisation explicite du premier lot. Les lettres indiquent un ordre de travail et les dépendances, sans attribution ni démarrage automatique.

Les [pièces de clôture](J0-CLOTURE.md) identifient les avis et les deux décisions attendues. Les calculs G1 et G2 de la [fiche financière](J0-REVUE-FINANCIERE.md) servent à la revue sur papier. Leurs mécanismes ne font pas partie de J1-A.

## Premier lot proposé · J1-A

**Objectif.** Produire un calendrier vérifiable sans modifier le jeu. Astra coordonne, Codex réalise après autorisation, Claude contrôle la frontière économique et Heartland vérifie indépendamment.

**Entrées du futur banc.** Origine civile et phase hebdomadaire du scénario, temps monotone fourni par le test, commandes datées de vitesse et de pause, interruptions, éventuel plafond, siège hôte et siège invité fictifs. L’invité ne règle jamais la vitesse. Le banc reçoit des transitions datées fictives de début et de fin de scrutin avec leur résultat. Vérifier uniquement les effets temporels, dont V1, le retour à la vitesse précédente et la priorité du plafond. Le calcul des voix relève de J1-E.

**Sorties.** Suite de journées et marqueurs de clôture et de fin de mois, date confirmée, prochaine échéance, retard, fraction, temps actif et motif de fin. Un témoin en mémoire peut retenir ou refuser une confirmation. Il faut pouvoir restaurer ce témoin sans attendre une horloge réelle.

**Exclusions.** Aucun appel effectif aux moteurs, écriture de sauvegarde de production, interface, vote réel, transport réseau ni branchement d’Atlas. Les premières mesures sur grand monde isolent uniquement le coût de l’horloge. Les changements de contrôle et de propriété restent des faits fournis aux essais ultérieurs.

**Sortie attendue.** H1 à H5. Du 1er janvier au 31 mars 2028 inclus, les cinq vitesses donnent les mêmes 91 jours, 13 clôtures et trois fins de mois. Le contrôle négatif refuse un changement de vitesse par un invité. Un échec de confirmation de D7 laisse D6 et le temps dû disponibles. [H5](J1-DETERMINISME.md#h5-plafonds-et-vitesse-effective) distingue D6½ et D7 à 28 secondes selon l’instant d’ouverture du scrutin.

## Dépendances et livrables

| Lot | Prérequis | Livrable futur | Critère de passage |
| --- | --- | --- | --- |
| A · Horloge et calendrier | J0 validé et autorisation J1-A | Horloge isolée décrite ci-dessus | H1–H5, même suite de dates à horizon simulé égal et aucun jour omis |
| B · Autorité et ordres | A | Journal d’admission, siège, mandat, révision, déclencheur et résultat par opération | O1–O5, une révision gagnante, aucun effet après annulation ou refus |
| C · Journée et clôture | A, B | Faits quotidiens séparés de l’adaptateur hebdomadaire. Cas G1 et G2 synthétiques fournis au banc, vérification financière par Claude | R1–R3, sept journées et une clôture indivisible, aucun effet doublé |
| D · Stockage et reprise | B, C | Format versionné, journal, écriture exclusive, catalogues manuel et automatique | S1–S5, restaurations vérifiées, cinq automatiques au plus, anciens lecteurs préservés |
| E · Pauses et session | A, B pour le banc puis C, D pour la reprise | Préférences individuelles, scrutin, interruption, reconnexion et projections privées | P1–P5, 20 s à V1, majorité absolue, retour à la vitesse antérieure après refus, aucune voix dupliquée ni divulgation |
| F · Rapports et vues PC | C, D, E | Rapport civil dans Économie, avis et motifs par siège, interface de lecture testable sans Atlas | M1–M3 et A1–A3, lecture sans effet, aucun état caché révélé |
| G · Recette intégrée | A à F | Campagne témoin, mesures, comparaison aux références et audit indépendant | X1–X4, aucune divergence à entrées égales et bilan de performance complet |

J1 fournit des scénarios à plusieurs sièges avec délais, doublons et interruptions simulés. Le transport privé, le salon et la qualification d’une vraie campagne entre amis relèvent de J5. Les contrats d’admission, d’autorité et de reprise doivent pouvoir être réutilisés sans ajouter un second moteur.

## Interfaces existantes à préserver

Référence [main après #57](https://github.com/alexeypetrichenko-a11y/heartland/tree/d544050c5ce48d17c6f0795fb9407f7d9cf67bee). Les chemins désignent les points à analyser lors des lots autorisés.

| Point actuel | Risque | Contrainte d’intégration |
| --- | --- | --- |
| [Tour complet](../../src/game/advanceTurn.ts) et [passage de semaine](../../src/app/App.tsx) | Un appel quotidien du tour actuel multiplierait aussi IA, diplomatie et semaines. | Garder le parcours historique. Définir les cadences par responsabilité et tester séparément chaque compteur. |
| [Couplage jeu et économie](../../src/game/economyBridge.ts) et [session](../../economy-engine/src/integration/session.ts) | L’ouverture économique possède déjà une semaine calculée. | À D0, le compteur historique vaut déjà 1. Exclure les flux de cette ouverture des mois joués. À D7, le premier règlement joué fait avancer les compteurs du jeu et de l’économie à 2. Le [rapport historique](../../src/ui/weeklyReport.ts) désigne la semaine quittée, soit 1. Garder les taux antérieurs pour les faits antérieurs. |
| [Sauvegardes](../../src/game/saveFormat.ts), [stockage](../../src/game/localSaves.ts) et [reprise MIL-00R](../../src/game/recovery/integration.ts) | Une capture au milieu de la semaine peut faire diverger le contrôle actuel et le dernier bilan réglé. | Dans le futur format, conserver le dernier état commun et les transitions datées encore à rapprocher. Vérifier la cohérence par rejeu. Ne pas assouplir les invariants des versions historiques. |
| [Rapport hebdomadaire](../../src/ui/weeklyReport.ts) | Assimiler quatre semaines à un mois ou payer à la lecture. | Construire les périodes civiles depuis les faits et les stocks à date, sans déclencher le moteur. |

## Contrat de lecture pour Atlas 3D

La [PR #66](https://github.com/alexeypetrichenko-a11y/heartland/pull/66) reste isolée au commit `803351e0ccdef48e34c2ee483c5ef680aaa36a0c`. Le [chantier graphique](UI-UX-2.0-3D.md) peut préparer les écrans indépendamment. Aucun fichier du prototype n’est importé par cette proposition.

- **Temps.** Le [minuteur Atlas](https://github.com/alexeypetrichenko-a11y/heartland/blob/803351e0ccdef48e34c2ee483c5ef680aaa36a0c/prototype/atlas/main.tsx#L405-L439) fait avancer une semaine en 8, 4 ou 2 secondes. J1 expose la date validée, la prochaine échéance, cinq durées par jour, le retard, la pause effective et le scrutin. La caméra, le nombre d’images, un onglet masqué ou un formulaire ouvert ne peuvent commander la simulation commune.
- **Commandes.** La [session de démonstration](https://github.com/alexeypetrichenko-a11y/heartland/blob/803351e0ccdef48e34c2ee483c5ef680aaa36a0c/prototype/atlas/session.ts#L35-L48) regroupe les décisions à la semaine. Séparer brouillon local, envoi, accusé, révision active, date prévue et résultat par cible. Les exercices collectifs et crises fictives restent identifiés et sans effet.
- **Reprise.** Distinguer « Revenir à la session » dans le même onglet et la restauration durable. Après reconnexion, restituer une projection filtrée à jour avant toute nouvelle commande. Une génération invalide ne doit plus pouvoir écrire.
- **Économie.** Proposer un accès permanent à l’historique mensuel, distinct des courbes hebdomadaires. Filtrer données, événements, motifs et [exports](https://github.com/alexeypetrichenko-a11y/heartland/blob/803351e0ccdef48e34c2ee483c5ef680aaa36a0c/prototype/atlas/Reports.tsx#L380-L409) avant envoi au client. Les séquences d’affichage par siège ne révèlent aucune activité confidentielle.
- **Vérification.** Tester d’abord un lecteur fictif et une simulation sans carte. Après autorisation d’intégration seulement, vérifier clavier, souris, conservation de la caméra et reprise à 1366 × 768, 1920 × 1080 et 2560 × 1440 sur Windows distant. Séparer rendu accéléré et repli logiciel.

## Dossier de sortie de chaque lot

Indiquer le SHA, les modifications limitées au lot, les cas et entrées reproductibles, les résultats obtenus, la première divergence éventuelle, les mesures et les limites. Signaler les cas non exercés. Conserver anciennes sauvegardes, règles, tests, références, seuils et licences. Utiliser uniquement des données autorisées dans le cloud. Obtenir l’accord technique indépendant sur le SHA exact avant la décision humaine de fusion. Aucune exécution autonome ni publication de données privées.
