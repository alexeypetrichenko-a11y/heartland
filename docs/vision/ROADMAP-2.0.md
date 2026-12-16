# Heartland 2.0 — feuille de route J0 à J6

Cette feuille de route remplace la proposition en six étapes du 7 décembre. La [vision 2.0](GAME-VISION-2.0.md) et les cinq arbitrages sont acquis. **G1, G2 et le scrutin de pause à V1 sont validés le 16 décembre 2026. La clôture de J0 et l’autorisation de J1-A restent deux décisions distinctes, en attente.** La préparation d’une fiche ne déclenche aucun travail. Le chantier [UI/UX 2.0 & 3D EXPERIENCE](UI-UX-2.0-3D.md) se poursuit séparément. Le développement autorisé du jeu ne dépend pas de l’activation d’un agent.

Le [complément J0.2](J0-CONTRATS-J1.md) intègre les règles de temps, d’ordres, de pause, de sauvegarde et de rapport. Le [découpage en sept lots](J1-PLAN.md) et les [cas de déterminisme](J1-DETERMINISME.md) préparent la recette. Le [dossier de clôture](J0-CLOTURE.md) distingue les décisions acquises, les choix techniques proposés et les avis à recueillir.

## Les cinq contrats de J0

| Contrat | Décision acquise | Preuve recherchée |
| --- | --- | --- |
| C1 · Autorité | En insurrection, contrôle administratif et économique progressif province par province. Territoire contesté jusqu’à résolution politique ou militaire. | Une résolution définitive par crise. Sauvegarder pendant la contestation du dernier territoire sans défaite prématurée. |
| C2 · Patrimoine | Chaque territoire garde ses actifs et dettes. À l’indépendance, tous les actifs physiques centraux sur place sont transférés sans compensation. Le centre conserve intégralement ses actifs financiers et sa dette. | Avant et après le transfert puis la sécession, conserver valeurs, engagements et quantités physiques sans double compte. |
| C3 · Devise | Le nouvel État conserve sa monnaie ou crée monnaie et banque centrale. Les dettes existantes gardent leur devise initiale. | Équilibrer chaque change et rapprocher les bilans dans les deux variantes. |
| C4 · Échéance | Jour militaire, clôture tous les sept jours. Ordre modifiable et annulable avant exécution. Date ou condition simple pour les décisions essentielles. Revérifier les droits et motiver tout refus définitif. | Révoquer un mandat entre réception et exécution. Reprendre sans double débit ni double livraison. Vérifier les cinq automatiques et les rapports civils. |
| C5 · Fin | Durée illimitée par défaut. Plafond facultatif en temps simulé ou réel actif hors pauses et interruptions. | Scrutin de pause de 20 s à V1, majorité absolue, retour à la vitesse précédente si refus. Vérifier la priorité de fin dans H5. |

Le dossier cloud J0.2 d’Astra actualise les contrats et la préparation de J1. La présente PR en donne une synthèse publique. Le dossier antérieur J0.1 regroupait contrats, finances, reprise, recette et vérifications. Son compte rendu fait état de 20 cas examinés sur papier et de 8 contrôles transversaux. Les 74 tests ciblés alors cités portent sur le prototype existant. Cette synthèse ne livre pas ces annexes et ne qualifie pas les futurs moteurs. Rapprocher les annexes de la base après [#53](https://github.com/alexeypetrichenko-a11y/heartland/pull/53) et [#57](https://github.com/alexeypetrichenko-a11y/heartland/pull/57), consigner la revue financière de Claude et la validation finale du propriétaire. Ne transférer aucun contenu privé.

Les décisions du 16 décembre prévalent sur les hypothèses antérieures. La [revue financière](J0-REVUE-FINANCIERE.md) vérifie séparément le contrôle progressif (G1) et le transfert de propriété à l’indépendance (G2). Le scrutin de pause à V1 est acquis. L’intégration est réservée aux lots autorisés.

## Livrables, dépendances et recette

| Jalon | Entrée et responsabilité | Critère de sortie |
| --- | --- | --- |
| [J0 · Contrats](https://github.com/alexeypetrichenko-a11y/heartland/issues/59) | Astra et Claude, audit indépendant Heartland | États avant et après clôture, transfert et sécession cohérents. Réserves documentées et décision finale explicite du propriétaire. |
| [J1 · Horloge, ordres, sièges et reprise](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) | Après validation finale de J0 puis autorisation explicite de J1-A. Astra pilote, Claude vérifie les frontières comptables. | Même état aux cinq vitesses à date et entrées égales après pause et reprise. Un règlement tous les sept jours. Rapport de fin de mois hors clôture exact. Vote de pause, rotation et reconnexion sans effet répété. |
| [J2 · Territoires, budgets et monnaies](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) | Après le contrat temporel de J1. Claude pilote les comptes, Astra les acteurs et droits. | Deux fiscalités locales, transfert à total constant, ordre groupé et révocation, bilans rapprochés après sécession. Contrat de stocks documenté. |
| [J3 · Terre et logistique](https://github.com/alexeypetrichenko-a11y/heartland/issues/62) | Après J1 et le contrat de stocks J2. Astra pilote la terre, Claude le financement et les reçus. | Pertes et livraisons traçables. L’île épuise ses réserves puis reçoit uniquement ce qui franchit son port. Comparaison PC à la référence hebdomadaire. |
| [J4 · Tranche solo complète](https://github.com/alexeypetrichenko-a11y/heartland/issues/63) | Après J2 et J3. Astra pilote politique, IA et interface. Claude vérifie effets et rapports. | Deux groupes mobilisables, cinq demandes, trois réponses, engagements suivis, allié autonome, reconstruction avec un territoire et défaite à zéro après résolution définitive. |
| [J5 · Quatre puissances et réseau privé](https://github.com/alexeypetrichenko-a11y/heartland/issues/64) | Recette après J4. Astra pilote le réseau et la géographie, Claude les données et le score. | Deux amis reprennent la même campagne. Équipes inégales, déconnexion, ordre répété, refus d’alliance, victoire naturelle et classement à échéance. |
| [J6 · Qualification Windows et décision Steam](https://github.com/alexeypetrichenko-a11y/heartland/issues/67) | Après J5. Astra pilote la distribution, Claude contrôle les données, le propriétaire décide. | Installation propre, solo hors connexion, multijoueur, reprise après mise à jour, inventaire et licences vérifiés. Aucune publication automatique. |

Les fiches de la [file proposée](https://github.com/alexeypetrichenko-a11y/heartland/pull/58) expriment les dépendances à l’échelle des jalons complets. Pour J3, le prérequis technique est le contrat de stocks, la fiche attend la clôture de J2. Les études de réseau et d’installation peuvent commencer dès J1 autorisé. Le prototype web peut progresser en parallèle de J0 sans toucher aux moteurs. Les étapes de qualification et d’intégration restent distinctes.

## Exemples de vérification

- **Consolidation.** Centre 100, A 20, B 30. Un transfert de 15 du centre vers A donne 85, 35, 30. Total inchangé de 150, aucune recette extérieure.
- **Calendrier.** En pause au troisième jour, corriger un ordre militaire et saisir un ordre économique. Exécuter le premier au quatrième jour. Enregistrer une contestation puis une indépendance avant la clôture. Vérifier les droits sur le second ordre et rapprocher les comptes après reprise. Une semaine répartie sur deux mois doit redonner le total hebdomadaire.
- **Reprise.** Conserver identifiants de campagne, sièges, mandats, territoires, ordres, transactions et reçus. Distinguer équipe initiale, alliance et pouvoir délégué. Une autorité de simulation commune aux deux modes. Sauvegarder ensemble économie, politique et état militaire. Séparer journal complet et vues privées. Conserver les anciens lecteurs.
- **Échelle.** Dès J1, mesurer sur de grands mondes synthétiques le démarrage, la mémoire, la fluidité de la carte, le jour simulé, la clôture et la reprise à vitesse maximale. Le relevé économique Linux communiqué par Astra à 360 zones et 186 acteurs signale 382 secondes de création initiale et 2 493 ms au 95e percentile par semaine. Reproduire sur Windows distant avec carte et simulations avant toute conclusion sur le PC. Conserver seuils et références, notamment les huit cas de 156 semaines et la reprise à la semaine 52 de #53.
- **Équilibrage.** Suivre sur campagne longue les pénuries irréversibles, les réponses systématiquement gagnantes et les biais du score selon la taille de l’équipe. Distinguer les choix de calibrage des défauts de conservation ou de reprise.

## Première version et suites

La première version jouable vise les quatre puissances asymétriques, le solo, les campagnes privées, la gestion hybride, les premiers effets d’investissement et de recherche, la terre quotidienne, le ravitaillement maritime agrégé, les crises, les deux axes diplomatiques et les deux fins de partie. La formule du score doit être validée avant livraison des parties plafonnées. La diplomatie avancée, les missions aériennes et navales détaillées, la spécialisation des équipements et l’élargissement de la recherche restent dans la trajectoire.

Heartland assure les vérifications indépendantes, la CI et la préparation de la protection. Les essais PC se font dans le cloud. Respecter les [règles de revue](../../AGENTS.md), l’approbation du SHA exact et la décision humaine de fusion. Aucune tâche de cette feuille de route n’autorise un service, un achat, une modification du PC ou la diffusion de données restreintes.
