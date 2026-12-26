# J2 · Phase 1 ter · Ordres groupés et intégrité des montants

[PR #78 en brouillon](https://github.com/alexeypetrichenko-a11y/heartland/pull/78) · [Mission #61 ouverte](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) · [Preuves brutes](preuves-ter.txt) · [Revue autonome de Claude](REVUE-CLAUDE.md)

Base obligatoire vérifiée sur GitHub et localement, [`f8f5eb555080899bddd2a3ca4db2fca1b3e85a75`](https://github.com/alexeypetrichenko-a11y/heartland/commit/f8f5eb555080899bddd2a3ca4db2fca1b3e85a75). Les changements sont limités à `prototype/j2/`. La tête finale et les preuves des quatre contrôles Windows figurent dans la PR. Le banc n’engage ni J2-F ni une intégration dans le jeu.

## Résultats avant et après

Les sondes ont été exécutées sur la base avant toute correction, puis conservées sans changer leurs attentes. Pour les reproduire, depuis `prototype/j2/` de la révision considérée, exécuter `node --experimental-strip-types --test --test-reporter=spec grouped.test.ts subunits.test.ts`.

| Contre-épreuve | Avant, [`84c31c1`](https://github.com/alexeypetrichenko-a11y/heartland/commit/84c31c1553fe151495bcc2b78a8c7e4dd77b0736) | Après |
| --- | --- | --- |
| Perte de Nord à D7, A v1 + B v1, prochaine clôture ou seuil ≥ 50 M | 10 divergences sur 10, B finit à 30 ou 240 U | [`97c0f5b`](https://github.com/alexeypetrichenko-a11y/heartland/commit/97c0f5bc3d07be73a45f61f27e8632769c79b51a) 10 paires identiques, B à 240 U |
| Perte puis retour et résolution à D7, A désormais v3, mêmes ordres v1 | 10 divergences sur 10, même écart | [`97c0f5b`](https://github.com/alexeypetrichenko-a11y/heartland/commit/97c0f5bc3d07be73a45f61f27e8632769c79b51a) 10 paires identiques, aucun retour des droits v1 |
| À D6, remplacer 1 U par 0 U et 10 000 sous-unités sur la première taxe en attente | 5 audits et 5 restaurations acceptent la copie, deux échecs de clôture par vitesse, D6 reste confirmé | [`ba76a6c`](https://github.com/alexeypetrichenko-a11y/heartland/commit/ba76a6c882cd8e15814b7935ccf36abb753271e2) rejet dès l’audit et à la restauration aux cinq vitesses. Le témoin intact confirme D7 avec 34 U chez A |

La suite complète de [`faf1dbf`](https://github.com/alexeypetrichenko-a11y/heartland/commit/faf1dbf452b61e8a56d1298b5eae7a0597c343fa) comprend **161 tests réussis**, dont les 102 antérieurs inchangés. Les 59 ajouts comprennent 20 paires fiscales, 5 restaurations D6, 3 tests de révision et de droits, 21 tests de représentation et de justificatifs, puis 10 essais de la matrice croisée. [`b59cfa9`](https://github.com/alexeypetrichenko-a11y/heartland/commit/b59cfa912c9327f955a37585f29b1f3ec5c1d9cd) ajoute entre autres le report d’une échéance suivi d’une correction à travers deux frontières en retard.

## 1. Décider sur les droits du bon jour

La divergence venait de deux contrôles différents. À jour, l’admission exigeait tous les mandats. En retard, elle validait les deux cibles avec les droits de D6, puis l’exécution à D14 les traitait indépendamment. Le changement de contrôle de D7 rendait ces chemins incompatibles.

Pour une demande datée `after=N`, le pilote J1 fournit toujours le jour et son jeton. L’autorité traite les changements territoriaux et les opérations déjà échues de N avant les nouvelles admissions datées de N. Une remise de mandat n’agit jamais sur les journées antérieures.

- À jour, la décision est immédiate. En retard, `pending: true` confirme uniquement la réception. La demande attend dans le journal. Aucune modification de mandat, réservation, annulation ou écriture n’est publiée par cet accusé. Les identifiants de demande et d’effet restent stables.
- À la frontière N, l’autorité tranche dans l’ordre du journal sur le candidat de fin de journée, avant confirmation J1. Un abandon ne publie rien. Un doublon restitue l’accusé initial. Après rattrapage, `siège.resolution(requestId)` donne la décision d’admission, puis `siège.orders()` donne les résultats d’exécution.
- Pour un groupe indépendant, les cibles exclues à l’admission figurent dans `denied`. Si aucune n’est valide, refus global avec liste des cibles. Si certaines restent valides, le groupe est admis. Une exclusion initiale est définitive pour cette intention, même après correction ou si une version future devinée devient courante. À l’échéance, vérifier de nouveau les autres droits. Une cible perdue reçoit `mandate-lost`. Le résultat d’un transfert porte sur la paire entière.
- Une correction exige la révision attendue. Une annulation reste possible par son auteur avant gel. Le verrou historique J1 des ordres conditionnels **individuels** déjà ouverts et non résolus pendant un rattrapage antérieur est conservé. Une telle correction ou annulation peut recevoir `frozen` jusqu’à confirmation. La qualification de déterminisme porte sur les groupes et les demandes effectivement comparées. Elle ne démontre pas l’équivalence de tous les refus de transport possibles.

Dans les quatre configurations du coordinateur, l’exclusion de A ne prive plus B de son vote à D14. Le taux de 15 % vaut à partir de D15. Deux provinces × sept jours × 100 U × 15 % donnent 210 U, ajoutées aux 30 U initiaux. A conserve son taux nul. Un essai complémentaire a d’abord donné 196 U de recettes au lieu de 238 U. Le transfert censé déclencher le seuil partait de A, dont le mandat avait effectivement disparu. Le test utilise désormais B pour alimenter ce seuil et vérifie explicitement le solde de 50 M et l’échéance D14. L’attente de 238 U est conservée.

## 2. Contrôler la représentation avant la valeur

L’ancien calcul vérifiait une égalité arithmétique qui confondait deux encodages. Désormais, `scaled` vérifie les champs avant de les combiner. Le montant entier est sûr et non négatif. Les sous-unités de caisse et de taxe sont absentes ou entières entre 0 et 9 999. Le montant combiné reste au plus égal à 9 007 199 254 740 991 unités. Aucun report automatique d’un champ invalide vers l’autre. Une valeur explicitement indéfinie, nulle au sens JSON, non finie, fractionnaire ou négative est rejetée. Le zéro entier ordinaire reste valide. Les montants entiers des ordres, titres et produits ne portent pas de sous-unités.

Une image détachée passe par `validateEconomy` et le contrôle des instructions avant acceptation. Le contrôle rapproche les semaines closes, les recettes, les décisions et écritures, les soldes, les reliquats et justificatifs. Il reconstitue la politique active et contrôle la couverture, l’identité et les bénéficiaires des jours ouverts. Le journal de l’autorité est confronté aux montants des ordres et aux reçus. Les pièces et les demandes ont des copies séparées pour que la modification de l’une n’entraîne pas mécaniquement celle de l’autre. Une reprise privée depuis la racine en mémoire déjà vérifiée conserve le partage des historiques.

Le contrôle fiscal externe conserve ses entrées indépendantes. Une modification concertée des montants et de toutes leurs références internes n’est pas une preuve d’authenticité. Les entrées et décisions externes doivent être conservées séparément. Le banc ne définit aucun mécanisme de confiance pour des sauvegardes publiques.

## 3. Pourquoi élargir les campagnes

Dans [le générateur précédent](scenarios.ts), Nord ou Sud de A change de contrôle entre D8 et D12. Le groupe `control-loss` est déjà admis à D6. Les demandes émises pendant le rattrapage à D7 ou D13 concernent B, ses paiements ou un transfert P/B. Le groupe suivant est soumis après rattrapage à D14. Il manquait donc une admission sur le même groupe avant et après calcul du changement qui invalide une de ses cibles.

**Rejeu historique.** 1 000 graines × cinq vitesses, 5 000 trajectoires. Les dix lignes des [résultats historiques](campaigns-bis.ndjson), empreintes comprises, concordent. Les sources du générateur initial et ses références sont inchangées.

**Nouvelle matrice.** [Description et oracle sans import d’exécution](interaction-oracle.ts) · [Pilote](interactions.ts) · [19 lots de résultats](interaction-results.ndjson). Les 19 tailles de 2 à 20 cibles sont croisées avec les 28 retards de 1 à 28 jours. Chaque scénario a deux chemins aux cinq vitesses, soit 532 scénarios, **2 660 paires et 5 320 trajectoires**. Tous concordent avec l’oracle et entre eux. La signature couvre les décisions logiques, les ordres et résultats, l’économie et le rapport. L’accusé provisoire et le curseur physique d’admission ne sont pas comparés.

Le jour d’admission est D6 + retard. Les changements civils ou militaires, mandats v1 à v3, délégations et reprises, ordres fiscaux et budgétaires, corrections, transferts, paiements concurrents et reports au plafond sont combinés. Chaque chemin passe par une pause, une restauration privée ou détachée et un changement de vitesse. La référence comptable calcule directement les dix-millièmes sur les données du scénario. Elle ne réemploie ni le calcul des droits ni les fonctions financières du prototype.

| Compteurs sur 532 scénarios, sans multiplier par les vitesses ni les deux chemins | Nombre |
| --- | ---: |
| Cibles du groupe témoin | 5 852 |
| Refusées à l’admission | 2 584 |
| Admissibles puis privées du mandat à l’échéance | 684 |
| Conservant les droits à l’échéance budgétaire | 2 584 |
| Scénarios avec délégation et restitution | 323 |
| Décisions fiscales programmées ou déclenchées | 399 |
| Conditions restant en attente | 133 |
| Perceptions fiscales refusées au plafond | 133 |

Somme de contrôle des recettes sur les mondes distincts, 21 363,3084 U. Les deux derniers compteurs de 133 concernent des événements différents. Les tests font varier les paramètres selon une trame déterministe. Ils ne constituent pas une exploration exhaustive de tous les calendriers.

Pour rejouer depuis la racine du dépôt sous Node 24 ou ultérieur avec les dépendances existantes, suivre les [instructions complètes de revue](REVUE-CLAUDE.md). La graine d’une case vaut `(taille - 2) * 28 + retard`. Pour rejouer une case, lancer `node --experimental-strip-types prototype/j2/interaction-study.ts 532 1` avec son numéro en premier argument. Le programme s’arrête au premier écart en indiquant graine, vitesse, taille, retard et changements programmés.

## 4. Rectification des mesures et décisions

La synthèse précédente intitulait à tort la capture « reprise ». Les [valeurs brutes originales](history-results.ndjson) sont conservées. Les mesures de la phase 1 bis, antérieures à la validation supplémentaire des images détachées, ne sont pas de nouveaux chronométrages de la phase 1 ter.

| Territoires | Semaines | `checkpointUs` capture en mémoire | `resumeUs` reprise en mémoire | `medianFullMs` copie exhaustive |
| ---: | ---: | ---: | ---: | ---: |
| 60 | 52 | 17,7 µs | 23,2 µs | 1270,544 ms |
| 240 | 52 | 29,4 µs | 42,1 µs | 4700,595 ms |
| 360 | 52 | 36,2 µs | 45,2 µs | 6948,533 ms |
| 60 | 156 | 22,3 µs | 32,4 µs | 3502,116 ms |
| 240 | 156 | 23,7 µs | 35,1 µs | 16266,851 ms |
| 360 | 156 | 23,4 µs | 34,4 µs | 17112,578 ms |

À 360 territoires sur trois années, **23,4 µs** de capture, **34,4 µs** de reprise et **17,11 s** pour une copie exhaustive. La restauration d’une copie détachée et la publication durable ne sont pas des reprises en mémoire.

Le propriétaire privilégie la **conservation exacte des dix-millièmes** pour l’expérience. Claude conserve la revue financière indépendante. La décision définitive, le traitement des perceptions refusées, les reliquats, les priorités concurrentes et les droits en contrôle partiel restent ouverts. Le prototype conserve les règles synthétiques documentées dans la [phase 1 bis](PHASE-1-BIS.md), sous réserve des corrections ci-dessus. Aucune décision d’intégration n’est prise.
