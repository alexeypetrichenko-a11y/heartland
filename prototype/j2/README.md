# J2 · Prototype territorial expérimental

[Mission #61](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) · [PR #78 en brouillon](https://github.com/alexeypetrichenko-a11y/heartland/pull/78) · [Phase 1 quater et résultats](PHASE-1-QUATER.md) · [Phase 1 ter](PHASE-1-TER.md) · [Phase 1 bis](PHASE-1-BIS.md) · [Revue financière](REVUE-CLAUDE.md) · [Phase 1 initiale](QUALIFICATION.md)

**Périmètre J2-A à J2-E.** Ce banc TypeScript fonctionne dans le terminal, sur données fictives. Il est indépendant du jeu. Tous les ajouts sont dans `prototype/j2/`. La décision de valider J1, les contrats définitifs et toute intégration restent ouverts.

## Essayer

Depuis la racine du dépôt avec Node 24 ou plus récent. La démonstration et les tests utilisent seulement Node et les fichiers du dépôt. Le contrôle TypeScript et la construction du jeu utilisent les dépendances existantes du verrou, installables avec `npm ci`.

```sh
node --experimental-strip-types prototype/j2/demo.ts
node --experimental-strip-types --test "prototype/j2/*.test.ts"
node node_modules/typescript/bin/tsc -p prototype/j2/tsconfig.json
node --experimental-strip-types prototype/j2/campaigns-bis.ts 1 1000
node --experimental-strip-types prototype/j2/interaction-study.ts 1 532
node --experimental-strip-types prototype/j2/mutation-study.ts 1 20
node --experimental-strip-types prototype/j2/fraction-study.ts
node --expose-gc --experimental-strip-types prototype/j2/history-bench.ts 360 52
node --expose-gc --experimental-strip-types prototype/j2/restore-bench.ts 360 52
npm run build
```

Sous Windows, `npm.cmd` convient aussi. Les deux bancs de performance reçoivent un nombre de territoires puis de semaines. Le script historique `benchmark.ts` reste disponible pour la phase initiale. Les scripts habituels du jeu et le workflow Windows ne sélectionnent pas les tests de ce répertoire. Il faut donc exécuter les contrôles J2 séparément.

### Lire la démonstration

[Le scénario](demo.ts) commence avec trois caisses, sans transfert passé. Chaque ligne indique les stocks à la date et les flux de la semaine terminée, en U.

| Jour | P | A | B | Total | Impôts | Dépenses | Engagé restant | PIB | Transfert éliminé |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| D0 | 100 | 20 | 30 | 150 | 0 | 0 | 0 | 0 | 0 |
| D7 | 85 | 35 | 30 | 150 | 0 | 0 | 25 | 7 000 | 15 |
| D14 | 60 | 315 | 310 | 685 | 560 | 25 | 0 | 7 000 | 0 |

À D7 le centre verse 15 à A. L’autorisation de santé de 40 et l’engagement de 25 n’ont retiré aucun argent. À D14, le règlement de 25 est explicite. Les taux décidés à D7 ont produit 280 dans chaque territoire entre D8 et D14. Le joueur a repris B à D10, l’ancienne décision locale échoue une fois à D14. Le témoin R3, déjà à 85/35/30 à D0, est lu séparément pour F2/F3. Il ne reçoit jamais les 15 une seconde fois.

## Contrats proposés

| Lot | Point d’entrée | Règle observable |
| --- | --- | --- |
| A | [territory.ts](territory.ts) · `synthetic`, `openDay`, `DayPort` | Identifiants disjoints de puissance, territoire et province. Titres légaux, administration, bénéficiaire économique, occupation, statut, date et versions du contrôle sont distincts. |
| B | [ledger.ts](ledger.ts), [consolidation.ts](consolidation.ts) · `openBook`, `reconcile` | Comptes individuels ou périmètre choisi. Stocks à la dernière clôture, flux depuis la semaine demandée, lignes par devise et liste des éliminations identifiées. |
| C | [fiscal.ts](fiscal.ts), [budgets.ts](budgets.ts) · `start`, `accrue`, `close` | Une observation par province et jour. Fiscalité des revenus, bénéfices et consommation. Huit ministères, plafonds, engagements et paiements distincts. |
| D | [fiscal.ts](fiscal.ts) · `transfer`, `lookup` | Deux directions centre ↔ territoire. Les deux écritures, l’échéance et le reçu se confirment ensemble. Aucun transfert spontané. |
| E | [commands.ts](commands.ts), [authority.ts](authority.ts) · `EconomicAuthority` | Le pilote lie un siège. La poignée propose `targets`, `preview`, `submit` et les seuls `orders` de son auteur. Le journal complet et `snapshot` restent chez le pilote. |

### Enchaînement

1. Préparer `World`, les soldes, titres et actifs, une politique par territoire et la liste des sièges locaux. `fixtures.ts` ne contient que des paramètres de test. L’identifiant d’un acteur diffère de son siège. P est la puissance, A et B les territoires et Q une autorité provisoire.
2. Injecter une instance J1-A par `DayPort`. Le pilote fournit le temps monotone et demande un `step` pour chaque journée disponible. Le banc commence à D0, phase hebdomadaire zéro. Aucun minuteur, rattrapage autonome ou calcul militaire. Les dates, pauses, fractions, jours dus et jetons appartiennent à J1.
3. À l’ouverture, appliquer les changements dans leur ordre d’entrée. Chaque changement civil de province incrémente sa version et celle du mandat couvrant tout le territoire. Une occupation militaire seule ne les modifie pas. Les autres provinces continuent à produire leurs propres faits datés. Une résolution sans indépendance doit être explicite. Aucun titre ne change, aucune défaite n’est prononcée.
4. Enregistrer la valeur ajoutée, les assiettes, les payeurs, les taux et le bénéficiaire effectifs de ce jour. Conserver les faits en attente. Tous les sept jours, solder ces faits avant les ordres économiques. Une nouvelle politique prend effet le lendemain. Les ordres valides utilisent les fonds disponibles dans l’ordre d’admission de leurs révisions gagnantes.
5. Pour une erreur technique, abandonner le candidat. Une confirmation dont la réponse se perd se résout par le curseur confirmé de J1. Le pilote doit rester l’unique écrivain et pouvoir relire ce curseur. Un refus métier conserve son résultat, y compris si des fonds ou un droit reviennent ensuite.

### Autorité et frontières de confiance

- Le pilote de confiance possède l’horloge, l’état initial, les faits et `connect`. Il conserve ces capacités privées. Seule la poignée du siège est destinée à l’émetteur. Une reconnexion invalide la poignée précédente. Aucun mécanisme réseau ou d’authentification n’est livré.
- Une demande nomme `requestId`, `after` (dernier jour déjà dû), `command`, puis les cibles et leurs versions. L’identité de l’intention combine campagne, branche, auteur et demande initiale. La clé d’effet ajoute une cible ou la paire ordonnée. Une correction conserve cette clé. Une répétition conforme retrouve son accusé. Un contenu différent sous la même identité reçoit `request-reused`. Les résultats d’exécution figurent sous `outcomes`.
- Les corrections exigent la révision en vigueur et les droits. L’auteur peut annuler avant l’échéance, même en pause ou après perte du mandat. Les entrées périmées, gelées ou fermées sont refusées. Une remise de mandat prend effet à la frontière demandée, après les opérations de ce jour. Si le jour reste à calculer, la demande attend sa confirmation comme les autres demandes datées.
- Un transfert exige simultanément les deux mandats. Pour les décisions indépendantes, une cible perdue reçoit un refus et les autres restent traitées. Le siège local simule un délégataire IA sur instruction du banc. Il n’élabore aucune stratégie autonome.
- Seul un taux peut viser une date ou le premier franchissement d’un seuil J1 de trésorerie centrale visible en M. À `after=N`, observer le solde de fin de DN, une fois les écritures confirmées. Un accusé sans échéance pendant le rattrapage attend cette observation. Aucune conversion implicite depuis U. Les autres ordres visent la prochaine clôture. L’échéance d’une obligation est un attribut du contrat, elle n’ordonne jamais un paiement automatique.
- `start`, `accrue`, `close` et `economicDay` servent au calcul de confiance et aux témoins financiers isolés. Les commandes des sièges passent par l’autorité. Les images d’état sont des copies du banc, sans format de sauvegarde public. L’historique complet est conservé en mémoire.

### Admission et validation de phase 1 ter

- Pendant un retard, `pending: true` signale un accusé provisoire. Il ne confère aucun droit. Après confirmation du jour `after`, lire `siège.resolution(requestId)` pour la décision d’admission, puis `siège.orders()` pour les résultats à l’échéance. Une répétition conforme rend l’accusé initial.
- Les cibles indépendantes refusées à l’admission figurent dans `denied`. Elles ne peuvent plus obtenir de droit par retour du titulaire ou modification ultérieure. Les autres restent soumises au contrôle de leur mandat à l’exécution. Le transfert exige les deux droits ensemble.
- Une image détachée est vérifiée à la construction de `EconomicAuthority`. Le pilote peut vérifier une économie isolée avec `validateEconomy`. La vérification externe des faits utilise `auditFiscal` avec des entrées conservées séparément. Un état invalide doit être rejeté, sans corriger ses sous-unités.

### Calculs et comptes

- Pour une campagne, appeler `start(world, opening, policy, mode)` puis `session` et `EconomicAuthority`. Le quatrième argument propose `exact` par défaut, `carry` ou `nearest`. Le propriétaire privilégie la conservation exacte des dix-millièmes comme référence expérimentale. La décision financière reste ouverte. Ces choix s’appliquent aussi à `economicDay`. Le témoin historique `fixture()` sans mode marque les appels isolés à `economicDay` comme stricts. Il conserve le rejet des fractions et le retour en arrière d’un transfert en dépassement dans les tests d’origine. La file d’autorité traite toujours ces situations sans bloquer la campagne.
- Lire `week.taxRefusals`, `week.adjustments` et `book.residues` avec les pièces. Un montant de caisse ou d’impôt contient `amount` unités entières et éventuellement `parts` dix-millièmes. Les colonnes consolidées utilisent un nombre pour les entiers sûrs et une chaîne décimale exacte pour les autres valeurs.
- Interroger `authority.recent(n)` pour les dernières semaines et `authority.statement(membres)` pour le rapport incrémental. `authority.snapshot()` restitue une copie exhaustive indépendante. Capturer ensemble `clock.checkpoint()` et `authority.checkpoint()` à une frontière stable. La reprise en mémoire nécessite le curseur J1 correspondant.
- Pour restaurer une copie détachée, fournir le même curseur J1 à `new EconomicAuthority(port, image)`. La [vérification](restoration.ts) compare l’historique des ordres au journal, aux mandats et aux pièces avant toute progression. Elle refuse les anciennes images expérimentales dépourvues de l’origine D0, du compteur ou des frontières d’admission. Aucune migration. Conserver à part les données d’origine et les demandes datées pour pouvoir repérer une réécriture cohérente. Le contrôle comptable seul, `validateEconomy`, ne reçoit pas les ordres.
- Pour une revue hors ligne, `auditFiscal` reçoit le monde initial, les politiques, le mode, les observations et changements datés et les décisions acceptées, conservés indépendamment. Le contrat historique de `openBook` déclare la liste des catégories disponibles. Le contrat de campagne impose les trois.

## Lecture des comptes

- **Trésorerie.** Pour chaque compte et devise, rapprocher la caisse initiale, les impôts, les paiements reçus comme fournisseur, les dépenses et les deux sens de transfert. L’impôt est versé par un tiers identifié. Un achat extérieur sort du périmètre avec son fournisseur. Les soldes privés ne sont pas simulés.
- **Patrimoine.** Chaque instrument est une seule pièce avec identifiant, débiteur, créancier, principal, devise, origine D0 et échéance connue ou `null`. Les créances et dettes sont deux vues de cette pièce. Les actifs financiers comprennent caisse et créances. Le patrimoine net ajoute le physique puis retire la dette. Un engagement budgétaire non payé reste distinct du principal emprunté.
- **Consolidation.** Si les deux parties sont incluses, éliminer symétriquement titre et dette, achat et recette fournisseur, ou les deux jambes du transfert. Garder les pièces individuelles. Changer de périmètre ne crée aucune opération. Aucun net ne mélange devises, ni quantité physique et valeur monétaire.
- **PIB et moyens.** Le PIB est la somme des valeurs ajoutées observées par lieu. `controlledProduct` est une ventilation alternative par bénéficiaire historique. Ne jamais additionner ces deux vues. Population et capacités proviennent des provinces, une fois par site et par unité. Les biens conservent leur propriétaire, identifiant, localisation, destination éventuelle, quantité, unité et valeur unitaire.
- **Ministères.** Défense, santé, éducation, protection sociale, infrastructures, recherche, administration et sécurité intérieure. Chaque enveloppe appartient à un compte, un ministère et une devise. Le disponible est l’autorisé moins tous les engagements. Le restant à payer est l’engagé moins le payé. Une dépense reprend les termes de l’engagement et le solde exactement une fois.

## Emprunts au socle et limites

| Source existante | Réemploi ou frontière |
| --- | --- |
| [J1-A](../../src/game/campaignClock.ts), [J1-B](../../src/game/orderSchedule.ts) et [autorité](../../src/game/orderAuthority.ts) | Jetons réels, échéancier, validation fiscale et conventions de version, gel, révocation, confidentialité et rejeu. Les deux actions fictives J1-B et sa projection d’un seul siège ne couvrent pas les budgets. Le banc adapte le protocole aux actions économiques et à plusieurs auteurs, sans modifier J1. |
| [R1](../../src/game/r1Settlement.ts), [R2](../../src/game/r2Settlement.ts), [R3-A](../../src/game/r3Estate.ts), [R3-B](../../src/game/r3Settlement.ts) | Rattachement des faits avant la décision suivante, candidat privé, confirmation commune, contrat unique et contrôle G1 daté. Les tests utilisent l’ouverture et le comparateur R3. Les objets des témoins U et M restent indépendants. |
| [Session économique](../../economy-engine/src/integration/session.ts), [finances](../../economy-engine/src/core/finance.ts), [pont du jeu](../../src/game/economyBridge.ts) | La session hebdomadaire fait déjà autorité pour la trésorerie du jeu. Conserver ses trois catégories fiscales et ses vues de contrôle. Ses quatre catégories de dépenses et les huit ministères demandent encore une correspondance validée. Aucune double écriture dans ce moteur. |
| [Tour](../../src/game/advanceTurn.ts), [terre stratégique](../../src/game/strategicLand.ts), [MIL-00R](../../src/game/recovery/integration.ts) | Préserver le tour hebdomadaire, les mouvements, les identités de région et les reçus de remplacement. À terme, recevoir les faits provinciaux de contrôle avec dates et versions. Aucune traduction automatique d’une occupation en droit fiscal. |
| [Sauvegardes historiques](../../src/game/saveFormat.ts), [D1](../../src/game/d1Storage.ts), [D2](../../src/game/d2Resume.ts) | Comparaison canonique et empreinte J1 dans les tests. À l’intégration, confirmer ensemble curseur, droits, journal, faits en attente et pièces. L’écrivain, les générations et la publication durable restent à J1. Aucun changement de lecteur, format, migration ou travail S5. |

### Conventions à arbitrer

**Propriétaire.** Confirmer le traitement d’un ordre couvrant un territoire partiellement contesté, les pouvoirs précis du délégataire, les priorités entre décisions simultanées et le cycle des enveloppes ministérielles. Le banc exige le contrôle civil de toutes les provinces pour un ordre territorial global. Il maintient le barème territorial en vigueur lorsqu’un bénéficiaire provisoire encaisse le produit d’une province. Les enveloppes sont additives, reportées sans échéance implicite, avec règlement intégral sur ordre explicite.

**Claude.** Vérifier les calculs indépendants, la définition de la valeur ajoutée, les périmètres, la symétrie des éliminations, le classement des titres et engagements, les payeurs, le rattachement temporel et les règles de précision. Les assiettes sont fournies par les tests. Le calcul expérimental multiplie une base entière par un taux entier en points de base puis divise par 10 000. Les produits et les cumuls utilisent des entiers de précision arbitraire. Les écritures impossibles donnent des refus explicites. Les mesures historiques distinguent capture en mémoire (`checkpointUs`), reprise en mémoire (`resumeUs`) et copie exhaustive (`medianFullMs`). Aucune décision définitive sur les arrondis, l’assiette réelle ou les effets macroéconomiques.

**Hors phase 1.** Banque centrale, intérêts et défaut, émissions, remboursement ou change, succession G2 complète, investissement, commerce, recherche, contrat de stocks J3 et lots ultérieurs. Pas de connexion au jeu, Atlas, réseau, stockage durable, migration, publication jouable ou modification du workflow. Ces limites ne ferment aucune mission.
