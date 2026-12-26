# J2 · Corrections et qualification de la phase 1 bis

> Archive de la phase 1 bis. Les valeurs d’origine sont conservées. Pour les règles d’admission, la validation des états et le sens des colonnes de temps, consulter la [phase 1 ter](PHASE-1-TER.md).

[PR #78 en brouillon](https://github.com/alexeypetrichenko-a11y/heartland/pull/78) · [Mission #61 ouverte](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) · [Mode d’emploi](README.md) · [Consignes pour Claude](REVUE-CLAUDE.md)

Le prototype reste autonome dans `prototype/j2/`. La base obligatoire de cette itération est [`c8e6eb784ceeb4298a8d0aa7d9fdd72a9623098a`](https://github.com/alexeypetrichenko-a11y/heartland/commit/c8e6eb784ceeb4298a8d0aa7d9fdd72a9623098a). Les six lots concernent exclusivement J2-A à J2-E. Le banc ne valide ni J1 ni les contrats financiers. Aucun moteur, Atlas, J1-D3, lecteur ou format de sauvegarde, dépendance, workflow ou protection n’a changé. Aucun raccordement au jeu, aucune publication jouable.

**Résultat du banc.** 42 tests initiaux inchangés et 60 nouveaux tests réussis sous Windows x64, Node 26.15.1. Le contrôle TypeScript isolé réussit. Les contrôles Windows du dépôt et le SHA final figurent dans la PR, séparément des tests J2. Les données de performance ci-dessous sont des observations locales. Les montants, calendriers synthétiques et barèmes servent aux tests.

## Matrice des anomalies

Les liens de gauche contiennent les sondes avant correction. Les liens de droite donnent la première révision corrigée. Les sorties filtrées sont conservées dans [preuves-bis.txt](preuves-bis.txt). Depuis une copie de la révision indiquée, exécuter `node --experimental-strip-types --test prototype/j2/nom.test.ts` en remplaçant le nom du fichier.

| Contrôle | Avant | Après |
| --- | --- | --- |
| A, P 50 M, P → A 1 M à D7, seuil ≥ 50, après D7 | [`e61b9d7`](https://github.com/alexeypetrichenko-a11y/heartland/commit/e61b9d7fe109df1078b462504ee35b24bbf00cfe) à jour en attente, retard D14 et 210 U | [`5808862`](https://github.com/alexeypetrichenko-a11y/heartland/commit/5808862789c5dfdba03bc9c710c18bb173a32407) les deux en attente, 0 U à D21 |
| B, P 49 M, A 1 M, A → P 1 M à D7, même seuil, après D13 | [`e61b9d7`](https://github.com/alexeypetrichenko-a11y/heartland/commit/e61b9d7fe109df1078b462504ee35b24bbf00cfe) à jour D14 et 210 U, retard D21 et 0 U | [`5808862`](https://github.com/alexeypetrichenko-a11y/heartland/commit/5808862789c5dfdba03bc9c710c18bb173a32407) les deux D14 et 210 U à D21 |
| Santé A, maximum entier sûr puis 1 | [`f22f0f5`](https://github.com/alexeypetrichenko-a11y/heartland/commit/f22f0f5ab1db29f792f6bf8efb3c974970d94a29) deux échecs à D6, annulation gelée | [`f093a88`](https://github.com/alexeypetrichenko-a11y/heartland/commit/f093a8840b782eaf3e2a2c4c0414610266868e61) première enveloppe conservée, seconde refusée, D14 confirmé |
| Transfert ou fournisseur au plafond, perception trop grande, patrimoine hors plage | [`f22f0f5`](https://github.com/alexeypetrichenko-a11y/heartland/commit/f22f0f5ab1db29f792f6bf8efb3c974970d94a29) exception ou imprécision potentielle, quatre sondes en échec avec le budget | [`f093a88`](https://github.com/alexeypetrichenko-a11y/heartland/commit/f093a8840b782eaf3e2a2c4c0414610266868e61) refus sans écriture partielle, engagements conservés et consolidation exacte |
| Revenu reclassé, lignes absentes et autres mutations | [`a88d526`](https://github.com/alexeypetrichenko-a11y/heartland/commit/a88d526f75943e2434188da90e96d0c8024caf3c) 195 + 15 accepté au lieu de 210 + 0, 11 substitutions acceptées sur 13 | [`814ead7`](https://github.com/alexeypetrichenko-a11y/heartland/commit/814ead7485692827b04b3033d5cc0632626a4be0) 13 sur 13 détectées, quatre tests supplémentaires de provenance |
| Vote de 15 % à D7, base quotidienne de 1 U | [`a9fc6e5`](https://github.com/alexeypetrichenko-a11y/heartland/commit/a9fc6e51f3616ada449ee2d5285c891ce59df983) D8 bloqué après acceptation | [`1582c39`](https://github.com/alexeypetrichenko-a11y/heartland/commit/1582c390bea238a24ecba3b4ad689930c51bb7e8) D14 confirmé, 2,1 U encaissées en mode exact |
| Coût de reprise | [Phase 1](QUALIFICATION.md) copie de plusieurs secondes | [`bf3a4f6`](https://github.com/alexeypetrichenko-a11y/heartland/commit/bf3a4f6cae7acb069d62f814c2581882892aa19b) partage des semaines et comparaison à la copie intégrale sur les mêmes données |
| Sonde de falsification coordonnée, graine 9 | [`a1d4888`](https://github.com/alexeypetrichenko-a11y/heartland/commit/a1d48882e4e19bb07db53a03d15dfc970b78c888) le faux payeur contredit le justificatif de W1 même sans ordre économique | [`554402d`](https://github.com/alexeypetrichenko-a11y/heartland/commit/554402d30969df8666cc59aebb2dd0680f3b88be) cette falsification incomplète reste rejetée, la variante coordonnée inclut toutes les pièces |
| Calcul direct via `start`, sans file d’autorité | [`183eb70`](https://github.com/alexeypetrichenko-a11y/heartland/commit/183eb70984f744cd4b85a5d955576bdd6e1c0bd0) mauvais montant, dépassement et fraction lèvent une exception | [`43e06ed`](https://github.com/alexeypetrichenko-a11y/heartland/commit/43e06edef949888c647021b3af53775dd0471a8a) refus métier ou perception exacte, trois sondes réussies |

## 1. Admission et temps J1

`after=N` signifie que le jour N est déjà dû. À D0, lire l’ouverture. Ensuite la première observation est le solde de **fin du jour N**. Le pilote utilise les jetons et le curseur de J1. Quand N est confirmé, la lecture est immédiate. En retard, l’accusé porte `due: null` et le calcul attend le candidat de N, après perception et exécution de tous les ordres échus. Le candidat, y compris les déclenchements, est publié avec la confirmation J1 seulement. Un abandon le laisse sans effet.

Si le seuil est faux, recommencer en fin de chaque journée suivante. Le premier résultat vrai fixe la prochaine clôture strictement postérieure selon `deadline` de J1. Un solde intermédiaire pendant une clôture ne suffit pas. Les seuils J1 portent sur M entiers. Comparer à un entier avec la partie entière pour ≥ et l’entier supérieur pour ≤ conserve le résultat exact même à 50,0001 M. Le scénario donne accès à l’indicateur de la puissance via son compte M à D0. Ouvrir un compte par transfert ne confère pas ce droit.

La file conserve l’accusé original d’une répétition. Pendant le rattrapage, son échéance et le curseur physique `admittedAt` peuvent différer d’une exécution à jour. Les ordres observés après rattrapage, les résultats et le livre doivent coïncider à droits et demandes identiques. Une correction de calendrier réinitialise l’observation sur la nouvelle frontière. Une modification de l’action conserve une échéance déjà acquise. Une intention conditionnelle plus ancienne, encore indéterminée pendant une fenêtre non calculée, reste gelée jusqu’au rattrapage. Une annulation sur la frontière d’admission est possible. Le transfert immédiat d’un mandat exige une frontière confirmée sans retard. Les versions sont revérifiées à l’échéance, même si le siège a retrouvé son mandat.

[Les 15 tests temporels](conditional.test.ts) couvrent les deux cas aux cinq vitesses, pauses, changements de vitesse, correction, annulation, reprise avec retard, plusieurs clôtures, pics transitoires et invalidation du mandat. Dans B, les deux provinces de A ont chacune 100 U de base par jour. De D15 à D21, sept jours × deux provinces × 15 U donnent 210 U.

## 2. Précision, refus et équilibre

- Chaque montant initial, instruction en unités entières, assiette et quantité respecte les limites d’un entier sûr. Le protocole refuse les demandes mal formées avant admission. Les données initiales ou observations structurellement invalides restent des erreurs de saisie à corriger. Une opération financière valide mais impossible reçoit un résultat métier.
- Le plafond d’un compte ou d’une ligne budgétaire est 9 007 199 254 740 991 unités. Comparer la demande à la place disponible avant addition. Vérifier le débit et le crédit avant paiement. Engagement cumulé ≤ autorisation et dépense cumulée ≤ engagement. Un paiement refusé laisse le titre exigible. Les autres cibles indépendantes continuent. Aucun changement de devise pour compenser un défaut de fonds.
- Pour chaque couple bénéficiaire et devise, le lot fiscal hebdomadaire est indivisible. Au-delà du plafond, `taxRefusals` garde le montant demandé et `numeric-limit`. Le livre conserve les observations, sans recette, sans consommation du report antérieur et sans réessai automatique. Le traitement ultérieur des impôts refusés reste à arbitrer.
- Les produits, valeurs physiques et cumuls de consolidation utilisent `bigint` avant toute opération risquée. Les colonnes hors plage ou fractionnaires sont des chaînes décimales exactes. Les nombres entiers sûrs restent des nombres JSON. Les quantités physiques, titres et contreparties restent détaillés. Le découvert, l’écrêtage, les paiements partiels et la compensation de devises ne sont pas utilisés.
- Le témoin historique `fixture()` sans choix de mode marque le calcul isolé `economicDay` comme strict, afin de préserver le retour en arrière original. Ce témoin n’a aucune file gelée. Pour un calcul direct normal, utiliser `start` ou choisir un mode dans `fixture`. L’autorité applique le chemin non bloquant. Les tests de données non finies portent sur l’API de calcul locale. De tels montants sont exclus du protocole et ne constituent pas un format d’échange.

## 3. Ce que le livre peut prouver

| Données disponibles | Contrôles possibles | Limite |
| --- | --- | --- |
| Témoin historique `openBook` | Sous-ensemble exact déclaré, par défaut revenu seul, cohérence arithmétique, unicité et caisse | Pas de reconstitution de pièces absentes |
| Livre de campagne et monde courant | Trois catégories, y compris les zéros, identifiant province/jour, copie préalable des entrées, politique D0 puis décisions appliquées à J+1, contrôle G1, version, payeur, devise, base, valeur ajoutée, montants, refus et résidus | Une falsification de toutes les références internes peut rester cohérente |
| `auditFiscal` avec entrées et décisions indépendantes | Recalcul depuis le monde initial, les données quotidiennes externes, les changements et le calendrier des décisions retenues, comparaison avec reçus, politique active et jours ouverts | La provenance de la référence relève du pilote de confiance. Aucun mécanisme d’authentification des archives |

Le contrôle externe reçoit les décisions effectivement acceptées, en ordre. Une décision refusée ne peut pas produire un nouveau taux. Plusieurs votes valides à la même clôture restent visibles, le dernier fixe le taux du lendemain. Le journal d’autorité et la légitimité des votes font l’objet de tests distincts. Un rapport `reconcile` porte sur les semaines closes. [Les tests de provenance](audit.test.ts) examinent aussi la période ouverte et les actes antidatés.

## 4. Fractions, clôtures et biais

Les bases sont entières et les taux en points de base. Un dix-millième d’unité suffit donc à représenter exactement le produit. A conserve ce montant dans la caisse. B paie la partie entière et reporte le reste. C arrondit une seule fois à l’unité la plus proche à la clôture, avec égalité vers l’entier pair. B et C regroupent séparément province, bénéficiaire, devise, catégorie et payeur. Un changement de contrôle ne transfère aucun reliquat.

Dans `adjustments`, les montants calculés et versés sont décimaux. Le report initial, le report final et l’écart d’arrondi sont en dix-millièmes. À unité commune, **versé + report final = calculé + report initial + écart signé** pour un règlement accepté. Un lot refusé conserve sa pièce de refus et ne participe pas aux flux de caisse.

[Mesures brutes](fraction-study.ndjson) sur 521 semaines de sept jours, deux provinces par territoire, un payeur fixe par site et catégorie. Aucun changement de taux dans cette mesure. La semaine supplémentaire après dix années de 52 semaines révèle les reliquats. Les montants du tableau sont en U.

| Base par province et jour | Taux | A exact | B encaissé | B report | C encaissé | Écart C − A |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 15 % | 1 094,10 | 1 094 | 0,10 | 1 042 | −52,10 |
| 1 | 1 % | 72,94 | 72 | 0,94 | 0 | −72,94 |
| 101 | 15 % | 110 504,10 | 110 504 | 0,10 | 110 452 | −52,10 |
| 10 001 | 15 % | 10 942 094,10 | 10 942 094 | 0,10 | 10 942 042 | −52,10 |
| **Ensemble** | | **11 053 765,24** | **11 053 764** | **1,24** | **11 053 536** | **−229,24** |

L’écart relatif pour 1 U à 15 % atteint 4,76 % avec C. À 1 %, le prélèvement hebdomadaire de 0,07 U par payeur ne produit aucune recette avec C. Ces bases constantes illustrent des biais possibles. La direction du biais dépend de la distribution des fractions. Les égalités et écarts de signes opposés sont testés séparément.

**Recommandation provisoire.** Garder A comme référence et candidat si les comptes acceptent des sous-unités. A conserve les montants et évite les reliquats orphelins. Les paiements ordonnés restent entiers. Retenir B comme solution de repli si les règlements doivent être entiers, après décision sur la durée, le bénéficiaire et la sortie des reliquats. Éviter C par défaut pour les petites bases récurrentes. Seuls le propriétaire et la revue financière de Claude peuvent arrêter la règle.

## 5. Historiques et coût de reprise

Une semaine close est un bloc figé en profondeur. Les écritures suivantes remplacent les parties modifiées. La racine courante, le journal et les semaines passées restent privés. `checkpoint()` capture cette racine et rend des fonctions de reprise et d’export. Le pilote capture en même temps le point J1 et le réinjecte à la reprise. La copie des comptes récents inclut la caisse courante, les jours ouverts et les dernières semaines demandées. `snapshot()` et `checkpoint().export()` restent des copies indépendantes exhaustives.

`statement(membres)` conserve un curseur pour un périmètre à la fois. Il vérifie l’identité des blocs figés, les données d’ouverture et la continuité territoriale, puis lit seulement les semaines ajoutées. Les stocks de fin sont matérialisés séparément. Après reprise, changement de périmètre ou échec, le prochain calcul repart de l’ouverture. `reconcile` reproduit le calcul complet sans réemployer le curseur. Les deux utilisent les mêmes règles comptables. L’oracle indépendant du lot 6 fournit une autre vérification. La copie de tableaux d’index, le contrôle du préfixe et les listes de pièces peuvent encore croître avec la durée.

[Protocole exécutable](history-bench.ts) · [Données brutes](history-results.ndjson). Un processus Node distinct par couple taille et durée, avec `--expose-gc`. Deux provinces par territoire. Une remise de 1 U et un ordre fiscal à cibles multiples par semaine. Solde central de 200 U pour tenir 156 semaines. Le chronométrage compare une capture de l’horloge et de la racine en mémoire à une capture de l’horloge et une copie détachée de tout l’état **sur une même campagne terminée**. Après dix essais d’échauffement, 101 captures et reprises, cinq consultations récentes et trois copies intégrales. Les deux premières mesures de temps sont en **microsecondes**, les quatre suivantes en **millisecondes**.

| Territoires | Semaines | Faits | Capture µs | Reprise µs | Copie ms | Semaine récente ms | Incrément ms | Intégral ms | Tas retenu Mio |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 52 | 43680 | 17,7 | 23,2 | 1270,544 | 20,642 | 16,69 | 869,597 | 27,483 |
| 240 | 52 | 174720 | 29,4 | 42,1 | 4700,595 | 86,105 | 44,767 | 2975,098 | 106,606 |
| 360 | 52 | 262080 | 36,2 | 45,2 | 6948,533 | 120,209 | 76,127 | 5402,478 | 162,221 |
| 60 | 156 | 131040 | 22,3 | 32,4 | 3502,116 | 20,982 | 13,814 | 2108,792 | 81,196 |
| 240 | 156 | 524160 | 23,7 | 35,1 | 16266,851 | 75,36 | 47,885 | 10073,735 | 320,697 |
| 360 | 156 | 786240 | 23,4 | 34,4 | 17112,578 | 70,532 | 61,486 | 7252,982 | 469,379 |

Capture, reprise, copie et lecture récente sont des médianes de répétitions sur un état par case. L’incrément est la médiane des lectures après chacune des clôtures. Le rapprochement intégral est une mesure unique par case avec comparaison exhaustive du rapport. Les valeurs dépendent de la charge de la machine. À 360 territoires sur 52 semaines, la réduction mesurée est de **99,99948 %** par rapport à la copie au même horizon. Les 5,24 s historiques avaient un autre contexte, antérieur aux justificatifs supplémentaires. Les temps proches de la résolution du minuteur ne justifient pas de prédiction fine.

Sur trois années à 360 territoires, 56 316 effets, 786 240 faits, 196 560 000 U de PIB, 24 373 440 U de recettes et 24 377 240 U de caisse finale. Les 156 transferts sont éliminés. Le relevé du tas atteint 1 479,182 Mio après copie, sans mesurer le pic système. Le coût de l’export, de la consultation et des historiques longs reste important. Le point mémoire ne survit pas à la perte du processus. Aucun branchement à J1-D3, aucune purge, aucun format durable et aucune garantie de fluidité.

## 6. Campagnes contradictoires

[Scénarios](scenarios.ts) · [Oracle sans import d’exécution](oracle.ts) · [Pilote](campaign-driver.ts) · [Comparaisons](campaign-review.ts) · [Résultats par centaine de graines](campaigns-bis.ndjson)

Les graines 1 à 1 000 déterminent barèmes, mandats, montants, assiettes, payeurs, devises, ordre de concurrence, dates de perte et de retour du contrôle. Chaque script dure 28 jours et suit la même trame. Les cinq vitesses J1 donnent 5 000 trajectoires, 140 000 jours, 20 000 clôtures, 2 500 admissions conditionnelles avec retard et autant à jour. Des interruptions ont lieu avant et après clôture, en mémoire et par copie détachée. Le générateur ne prétend pas explorer toutes les suites de commandes.

- 325 graines en A, 339 en B, 336 en C. 500 soumissions après D7 et 500 après D13. 500 déclenchements et 500 attentes.
- 29 000 intentions économiques avant décomposition par cible. Une annulation par graine. Sur un passage par graine, 30 500 résultats par cible ou paire indivisible, dont 15 192 effets appliqués, 3 000 mandats perdus, 1 568 dépassements de budget, 4 713 engagements inconnus, 4 538 insuffisances de fonds, 1 030 règlements déjà effectués et 459 échéances non atteintes.
- Les sommes de contrôle des caisses finales sur ces 1 000 mondes distincts sont 299 001,3206 U et 163 296,4107 M. Chaque trajectoire est comparée à l’oracle en dix-millièmes par compte et devise, y compris les refus, engagements, dettes, titres, actifs, éliminations, PIB, fiscalité et résidus. Les empreintes couvrent économie, ordres et rapport, sans les accusés physiques d’admission. Aucune divergence finale aux cinq vitesses.
- 1 000 mutations sur copies, 100 par famille. Le livre détecte les huit premières familles, soit 800 cas de payeur, ligne supprimée, permutation, caisse, produit dupliqué, créance dupliquée, bénéficiaire ou écriture répétée. Les 200 autres cas modifient aussi les justificatifs du PIB ou du payeur. L’audit externe les rejette. Le témoin est recomparé après mutation.
- La première exécution a arrêté la graine 9 à V1. Le réducteur a retiré toutes les intentions économiques. La substitution laissait le payeur dans les justifications de W1. La version corrigée vérifie explicitement ce refus, puis conserve l’attente initiale de cohérence interne en modifiant **toutes** les références au payeur sur la copie. Le témoin externe doit encore signaler la falsification. Aucune autre graine en échec lors de la campagne complète.

Le fichier de résultats donne dix empreintes SHA-256 de lots, chaque ligne regroupant 100 graines. Les totaux financiers sont en dix-millièmes. Pour rejouer une seule graine, passer son numéro puis 1 à `campaigns-bis.ts`. Un troisième argument restreint les intentions à une liste d’identifiants séparés par des virgules. Utiliser `-` pour reproduire le cas sans intention. En cas d’écart, la sortie d’erreur donne graine, vitesse, première ligne de l’erreur et liste réduite. La réduction cherche un minimum par suppression d’une intention, à données et changements territoriaux fixes. Elle ne garantit pas un minimum global.

## Décisions ouvertes

Le propriétaire doit confirmer le droit de lecture de M à l’ouverture, la règle de fixation du seuil, les droits sous contrôle partiel, les priorités concurrentes, la portée des mandats et le report des crédits. Le mode fractionnaire, les limites par compte, le devenir des perceptions refusées et des reliquats ainsi que les conditions de publication durable restent à décider. Claude conserve la revue financière indépendante. [Le protocole de revue](REVUE-CLAUDE.md) détaille les vérifications et les limites. Ni J2-F ni les lots suivants ne sont engagés.
