# Revue financière indépendante · J2 phase 1 quater

**Destinataire** — Claude, responsable de la validation financière indépendante et des contrats comptables définitifs. Ce dossier présente une expérience. Le propriétaire garde les arbitrages de gameplay et toute décision d’intégration.

[PR #78](https://github.com/alexeypetrichenko-a11y/heartland/pull/78) · [Mission #61](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) · [Rapport et empreintes](PHASE-1-QUATER.md) · [Avant](restore-before.ndjson) · [Après](restore-after.ndjson) · [Phase 1 ter](PHASE-1-TER.md) · [Phase 1 bis](PHASE-1-BIS.md)

## Partir d’une référence vérifiable

Relever le SHA de tête de la PR en brouillon. Utiliser une copie propre de cette révision et vérifier que les lignes `tested` des quatre journaux Windows donnent bien cette tête. Le SHA de l’événement GitHub peut différer. La base de la phase 1 quater est `35dec908f702aadc6cb1dba09144ebf8bde4958f`. Le répertoire concerné est `prototype/j2/`. Ne pas déduire une validation financière des résultats Windows.

Depuis la racine du dépôt sous Windows avec Node 24 ou ultérieur et les dépendances existantes du verrou, lancer les contrôles ci-dessous. Le banc a été exécuté avec Node 26.15.1. Les scripts Node du prototype n’installent aucun paquet.

```powershell
git rev-parse HEAD
git diff --name-status 35dec908f702aadc6cb1dba09144ebf8bde4958f..HEAD
node --version
node node_modules/typescript/bin/tsc -p prototype/j2/tsconfig.json
node --experimental-strip-types --test --test-reporter=spec "prototype/j2/*.test.ts"
node --experimental-strip-types prototype/j2/demo.ts
node --experimental-strip-types prototype/j2/fraction-study.ts
node --experimental-strip-types prototype/j2/campaigns-bis.ts 9 1 -
node --experimental-strip-types prototype/j2/campaigns-bis.ts 1 1000
node --experimental-strip-types prototype/j2/interaction-study.ts 1 532
node --experimental-strip-types prototype/j2/mutation-study.ts 1 20
```

Comparer les trois lignes du calcul des fractions à [fraction-study.ndjson](fraction-study.ndjson) et les dix lignes déterministes des campagnes à [campaigns-bis.ndjson](campaigns-bis.ndjson), indépendamment des fins de ligne. Pour isoler une graine, utiliser son numéro puis 1. L’argument supplémentaire `-` supprime les intentions économiques. Les transferts de mandat et changements de contrôle du scénario subsistent.

Comparer aussi les dix-neuf lignes de la campagne ciblée à [interaction-results.ndjson](interaction-results.ndjson). Pour isoler le plus grand cas, utiliser `node --experimental-strip-types prototype/j2/interaction-study.ts 532 1`. Une empreinte de série compare les résultats de la campagne complète ayant les mêmes bornes. Garder la graine et les bornes exactes pour la reproduction.

Comparer les 20 lignes de [mutation-results.ndjson](mutation-results.ndjson), puis isoler une graine en remplaçant `1 20` par son numéro et `1`. Les 161 tests historiques et les 51 nouveaux sont à lancer séparément des quatre tâches GitHub. Vérifier également les empreintes des fichiers avec la commande du [rapport](PHASE-1-QUATER.md).

## Restauration des ordres en priorité

### Reproduire sans le script privé

Dans une copie de la révision [21b973c](https://github.com/alexeypetrichenko-a11y/heartland/commit/21b973c2528462ad49838278e1d86804c6a9b62f) qui ajoute les tests avant correction, puis dans une copie de la tête, exécuter `node --experimental-strip-types --test prototype/j2/restoration.test.ts`. À la première révision, 15 témoins passent et 30 assertions de rejet échouent. À la tête, les 45 tests doivent passer. Contrôler le motif de chaque rejet. Une exception de programmation ou une erreur au premier pas serait un échec.

Construire ensuite votre propre contrôle hors de l’autorité. Partir de 100/20/30 U chez P/A/B, sans prélèvement. Simuler chaque vitesse, numéroter les demandes, conserver leur auteur, le jour confirmé et le jour dû avant toute altération. Rétablir **une nouvelle copie JSON** et une horloge au même instant pour chaque essai. Ne jamais modifier le témoin. Après refus, comparer l’image et le statut de l’horloge aux valeurs d’entrée.

| Moment | Modification unique | Résultat indépendant exigé |
| --- | --- | --- |
| D6 | Terminer le transfert de 15 U admis à D0 | Rejet de l’état prématuré |
| D6 | Déplacer D7 à D14 | Rejet du report sans révision |
| D6 | Déplacer D7 à D8 | Rejet immédiat de la date, sans attendre D8 |
| D6 | Placer la soumission à D7 | Rejet de la soumission future |
| D7 | Effacer les résultats, garder le reçu | Rejet du paiement sans résultat |
| D6 | Inverser les ordres de 80 U vers A et 60 U vers B | Rejet de la priorité inversée |

Sans mutation, vérifier le transfert simple depuis D6 puis D7. Il donne 85/35/30 U à D7, D8 et D14, avec un seul règlement. Pour la paire, A reçoit 80 U et B subit un refus pour fonds insuffisants. Exiger 20/100/30 U. Une simple vérification du total 150 U ne distingue pas la mauvaise répartition 40/20/90 U.

### Refaire la chaîne de décision sans les fonctions testées

1. Conserver hors de l’image le monde initial, les titulaires et délégataires, le livre d’ouverture, chaque demande originale datée, les changements territoriaux et les observations quotidiennes. Consigner séparément les reprises, les interruptions et les retraits de mandat. Un ancien état du banc sans preuves suffisantes doit être écarté.
2. Sur papier ou dans un calcul indépendant, classer les demandes par siège et identifiant, puis rejouer la séquence globale. Distinguer réception physique et décision après confirmation. Toute révision acceptée prend rang à son admission. Un conflit refusé ne change rien. Distinguer une annulation, un ordre en attente de seuil et un ordre exécuté.
3. Vérifier les versions au jour des actes et à l’exécution. Conserver les exclusions définitives lors des corrections. Contrôler le premier franchissement avec le solde de clôture en M et la première échéance hebdomadaire admissible. Le déclenchement survit au retour sous le seuil. Contrôler les deux sens de comparaison.
4. Pointer chaque cible indépendante contre son résultat. Un transfert forme un seul groupe ordonné. Un mandat perdu laisse un résultat sans reçu. Une insuffisance de fonds produit un reçu de refus sans écriture. Un paiement validé exige l’instruction, le résultat, le reçu et la pièce de même identité. Une décision fiscale s’applique le lendemain. Doubler une demande de paiement et vérifier une seule dépense.
5. Pour la graine 1 du [témoin](mutation-witness.ts), le transfert initial vers A est corrigé après la demande de B. B reçoit 56 U, P conserve 44 U et A conserve 20 U. À D21, B a aussi reçu 14 × 1 501 dix-millièmes, soit 88,1014 U au total. Le mouvement de 1 M à D7 puis son inverse à D14 sont distincts des comptes U. Vérifier les trois reprises D6, D7 et D14.
6. Modifier ensemble un refus et son résultat, puis une écriture et ses soldes. Contrôler les 1 400 rejets. Refaire séparément les 60 cas cohérents, dont un paiement réécrit jusque dans la demande. Seule la comparaison avec une pièce indépendante permet de contredire une histoire entièrement cohérente. Le rejeu interne réutilise les règles du prototype. Il ne valide ni leur justesse financière ni l’authenticité des sources.

## Reprendre les réserves antérieures

**Condition et rattrapage.** Pour deux provinces, 100 U de base quotidienne par province, taux demandé 15 %, condition P ≥ 50 M. Si P commence à 50 M et verse 1 M à D7, la demande après D7 reste en attente à D21. Si P commence à 49 M et reçoit 1 M de A à D7, la demande après D13 donne une décision D14 puis 210 U à D21. Comparer à jour et depuis D6. Les [preuves bis](preuves-bis.txt) couvrent aussi le plafond budgétaire, la substitution de catégorie et le blocage de D8 sur une base de 1 U. Avec deux provinces, la référence exacte donne 2,1 U à D14 dans ce dernier cas.

### Autorité à la frontière logique

Reconstituer P à 100 U et 50 M, A à 20 U et 1 M, B à 30 U. Deux provinces par territoire, base quotidienne de 100 U par province et taux nuls. Une fois D6 confirmé, rendre D7 dû. Nord passe sous administration et contrôle économique Q à D7, en conservant P au militaire. Dans une seconde variante, rétablir P et A au civil le même jour et résoudre explicitement la contestation. Le mandat territorial passe alors de v1 à v3.

Envoyer `same` après D7, sur A et B v1, avec regroupement indépendant et taux de revenu de 1 500 points de base. Faire les deux essais de date, à la prochaine clôture et au seuil P ≥ 50 M, aux cinq vitesses. Comparer D7 déjà confirmé avec D6 encore confirmé lors de la demande. Contrôler la résolution après rattrapage, les résultats des deux cibles à D14 puis la caisse à D21. A ne reçoit aucun droit. B doit recevoir 2 × 7 × 15 U et finir à 240 U dans les 20 paires. Le rejet de A doit persister même si le titulaire revient. Inverser le sens des transferts et retirer le droit d’une des deux parties pour vérifier qu’aucune jambe isolée n’est comptabilisée.

Refaire le calcul sur un ordre amendé, sur une annulation, puis sur deux versions de mandat et un budget au plafond. Vérifier la priorité des révisions, la date de prise d’effet des décisions et la différence entre un accusé provisoire et le résultat d’admission. Les scripts [grouped.test.ts](grouped.test.ts) et [admissions.test.ts](admissions.test.ts) donnent les entrées. Pour le calcul indépendant, reconstruire les droits dans l’ordre réel des changements sans utiliser le résultat des sondes comme entrée.

### Représentation des montants

Fixer le taux de A à 1 000 points de base et chaque assiette quotidienne à 10 U. Après D6, dupliquer l’état. Pour la première ligne fiscale en attente, remplacer une unité entière par zéro unité et 10 000 dix-millièmes. L’égalité de la valeur arithmétique ne rend pas cette écriture admissible. Vérifier séparément le rejet par `auditFiscal`, par `validateEconomy` et à la construction d’une autorité depuis cette copie. L’horloge ne doit pas avancer. Le témoin intact doit parvenir à D7 avec 34 U dans la caisse de A. Refaire aux cinq vitesses.

Contrôler les bornes 0 et 9 999, les restes négatifs ou fractionnaires, une valeur non finie, une unité hors plage et le maximum entier sûr plus un dix-millième. Déplacer la falsification du jour ouvert vers une semaine close, le solde d’ouverture ou la caisse courante. Altérer ensuite un reçu d’autorisation de 10 U, la pièce correspondante puis les deux ensemble. Vérifier que la décision d’origine peut encore les contredire lors de la restauration. Le livre seul ne prouve pas l’authenticité d’une falsification de toutes les pièces concordantes. Conserver les entrées externes hors du banc.

## Lecture des mesures

`checkpointUs` mesure la capture en mémoire, `resumeUs` la reprise en mémoire et `medianFullMs` la copie exhaustive en millisecondes. À 360 territoires et 156 semaines, les mesures historiques sont 23,4 µs, 34,4 µs et 17 112,578 ms, soit 17,11 s. Aucune valeur historique n’est remplacée. Le nouveau [banc de restauration](restore-bench.ts) isole la validation comptable, le contrôle des ordres et le coût complet depuis une copie détachée. Le dernier inclut le clonage, les deux validations et la protection des semaines. Ne pas additionner ces mesures indépendantes.

Pour vérifier les performances si la mémoire disponible le permet, lancer chaque couple dans son propre processus. Trois copies exhaustives sont chronométrées par couple. À 360 territoires sur trois années, le tas observé a dépassé 1,4 Gio. Le temps varie selon la charge.

```powershell
foreach ($semaines in 52,156) {
  foreach ($taille in 60,240,360) {
    node --expose-gc --experimental-strip-types prototype/j2/history-bench.ts $taille $semaines
    if ($LASTEXITCODE) { throw 'Échec du banc des historiques' }
    node --expose-gc --experimental-strip-types prototype/j2/restore-bench.ts $taille $semaines
    if ($LASTEXITCODE) { throw 'Échec de restauration' }
  }
}
```

## Construire une contre-preuve sans utiliser les calculs du prototype

1. **Rattachement.** Établir séparément un tableau par jour, province, catégorie, payeur, devise et bénéficiaire économique. Conserver les changements de contrôle datés, les versions, les votes acceptés et les entrées avant calcul. Appliquer le taux territorial en vigueur ce jour-là. Un vote à D7 ne concerne que D8 et les jours suivants. Pour deux taux acceptés à la même clôture, tester l’effet du dernier. Un refus ne modifie aucun taux.
2. **Temps et autorité.** Refaire A et B de la matrice avec une assiette quotidienne de 100 U dans chacune des deux provinces de A. À D21, attendre 0 U pour A et 210 U pour B quel que soit le retard. Soumettre une correction, annuler, retirer puis rendre le mandat. Vérifier la révision exécutée et le motif de refus. Tester un aller-retour du solde pendant une clôture et un seuil atteint sur un seul état confirmé.
3. **Caisse.** Vérifier séparément U et M pour chaque partie. Solde final = solde initial + impôts encaissés + ventes encaissées + transferts entrants − dépenses payées − transferts sortants. Un transfert 100/20/30 puis 15 de P à A donne 85/35/30 et 150 consolidé. Le témoin R3 démarre déjà à 85/35/30. Ne jamais lui appliquer ce transfert une seconde fois.
4. **Patrimoine et flux.** Partir de chaque pièce avec identité, quantité, unité, localisation, titulaire, débiteur, créancier, devise et date. Calculer les créances et dettes depuis un seul titre. Éliminer symétriquement les opérations dont les deux côtés appartiennent au périmètre. Refaire le calcul pour A seul, P avec B puis P avec A et B. Le témoin F2 consolidé donne caisse 150, physique 150, actifs financiers 162, actifs 312, dette 110 et net 202. Le PIB vient de la valeur ajoutée par site, une seule fois.
5. **Budget.** Par ministère, partie et devise, rapprocher autorisé, engagé, payé, disponible et exigible. Un engagement interne ouvert est éliminé seulement dans le périmètre commun. Vérifier plafond puis 1, paiements concurrents, ordre rejoué et compte destinataire plein. Un refus ne débite rien, ne consomme aucun titre et ne bloque pas la journée. Refaire les produits et cumuls en entiers de précision arbitraire.
6. **Précision.** Calculer en dix-millièmes sur les entrées brutes. Vérifier A exact, B report par payeur, site, catégorie, devise et bénéficiaire, puis C arrondi hebdomadaire au pair. Refaire les égalités à 0,5, 1,5, 2,5 et 3,5. Vérifier le report après changement de contrôle, le retour au titulaire initial, le refus d’encaissement et les écarts signés. Déterminer si ces reliquats constituent des créances ou d’autres obligations. Cette qualification n’est pas fixée.
7. **Falsification.** Copier le livre et permuter une ligne de 15 U du revenu vers les bénéfices tout en gardant 210 U. Retirer les catégories à zéro. Changer payeur, base et taux à produit constant, lieu, bénéficiaire, date et devise. Après chaque manipulation isolée, réclamer le rejet. Pour une modification coordonnée, remplacer aussi les sources, justificatifs et résidus concernés. Comparer à une référence conservée hors du livre. Une référence refabriquée à partir du livre examiné serait circulaire.
8. **Rejeu.** Comparer les pièces et les résultats des cinq vitesses, puis les branches avant et après clôture. L’accusé physique peut conserver une échéance encore inconnue. Vérifier les résultats logiques après rattrapage. Comparer le rapport incrémental au rapport complet et au calcul indépendant. Le partage de fonctions entre les deux rapports interdit de considérer leur seule égalité comme une preuve comptable indépendante.

## Conventions provisoires à contester

Les montants des tests, les assiettes et les coefficients sont synthétiques. Le banc solde les taxes avant les actes, exécute les révisions gagnantes par ordre d’admission et garde les autorisations ministérielles additives jusqu’à utilisation. Le paiement d’un engagement exige une demande explicite et des fonds pour la totalité. Une province contestée peut changer de bénéficiaire fiscal tout en gardant son barème territorial. Le mandat territorial complet exige le contrôle civil de toutes les provinces. La reprise du titulaire ne réactive pas son ancienne version. Ces choix techniques ne tranchent pas le gameplay.

## Avis attendu

La conservation exacte des dix-millièmes est la référence expérimentale privilégiée par le propriétaire. La règle financière définitive attend votre revue. Signaler séparément les décisions encore ouvertes sur les perceptions refusées, les reliquats, la priorité des ordres en concurrence et les droits en contrôle partiel.

Pour chaque écart, donner le SHA, la graine éventuelle, la première date divergente, la pièce ou l’ordre, la devise, le calcul indépendant attendu, l’observation, la gravité et les étapes minimales de reproduction. Séparer défaut technique, hypothèse financière et choix de gameplay. Préciser les limites des contrôles réalisés.

Se prononcer en particulier sur les bases et payeurs, le rattachement sous contrôle provisoire, les périmètres et éliminations, le statut des engagements, l’évaluation des actifs et des titres, la reconnaissance des refus fiscaux, la conservation des fractions et le traitement des reliquats. Toute acceptation doit nommer la révision examinée. L’intégration et les lots suivants restent hors de cette revue.
