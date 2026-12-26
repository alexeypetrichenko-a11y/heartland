# J2 · Phase 1 quater · Intégrité de la restauration

[PR #78 en brouillon](https://github.com/alexeypetrichenko-a11y/heartland/pull/78) · [Mission #61 ouverte](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) · [Revue autonome de Claude](REVUE-CLAUDE.md) · [Phase 1 ter](PHASE-1-TER.md)

**Les six altérations sont refusées avant le premier pas aux cinq vitesses.** Sur le témoin concurrent, P, A et B conservent 20, 100 et 30 U. Le seul total de 150 U ne suffisait pas à identifier le bénéficiaire légitime.

La référence obligatoire `35dec908f702aadc6cb1dba09144ebf8bde4958f` a été vérifiée sur GitHub et localement. Les changements sur `prototype/j2-territorial-economy` se limitent à `prototype/j2/`. Étapes de revue • reproduction [`21b973c`](https://github.com/alexeypetrichenko-a11y/heartland/commit/21b973c2528462ad49838278e1d86804c6a9b62f) • correction [`f62cf48`](https://github.com/alexeypetrichenko-a11y/heartland/commit/f62cf48a9a1977e9c1f2caadee973d09f3265d91) • mutations [`b21ec8e`](https://github.com/alexeypetrichenko-a11y/heartland/commit/b21ec8e2f56a125dee89aec3d2f99628757e82ac) • banc [`13cd5cb`](https://github.com/alexeypetrichenko-a11y/heartland/commit/13cd5cb022f748763cd4ae0e8f134f611af78679). Pour éviter une référence circulaire, la tête finale, les liens des quatre journaux Windows et les lignes `tested` relues sont dans la description de la PR. Le workflow du jeu ne sélectionne pas cette suite J2.

## Résultats avant et après

La sonde privée du coordinateur a été exécutée à l’identique, avec une redirection locale de ses imports pour rester dans le dossier du prototype. Son SHA-256 en UTF-8 LF est `569a50f141fdb4af24d341df5d589f256bd9d8dddc60fac8d5de17a37f869d87`. Le script privé reste hors dépôt. Les sorties [avant](restore-before.ndjson) et [après](restore-after.ndjson) contiennent chacune 45 cas et un bilan. Le [test autonome](restoration.test.ts) reproduit les six manipulations et vérifie aussi le motif, l’absence d’altération de l’entrée et la stabilité du curseur.

| Copie modifiée séparément | Avant, cinq acceptations par ligne | Après, cinq rejets par ligne |
| --- | --- | --- |
| D6, état terminé | Aucun transfert à D7 ni D14 | État incompatible |
| D6, échéance D14 | 15 U reportées à D14 | Échéance incompatible |
| D6, échéance D8 | D7 confirmé puis D8 bloqué | Échéance incompatible |
| D6, soumission D7 | Ordre ouvert sans règlement à D14 | Soumission incompatible |
| D7, suppression des résultats | Caisse et reçu présents, résultat absent | Résultats incompatibles |
| D6, inversion du tableau | 60 U vers B, soldes 40/20/90 | Priorité incompatible |

Les 15 témoins intacts donnent exactement les mêmes lignes avant et après. Le transfert isolé de 15 U admis à D0 donne 85/35/30 à D7, D8 et D14, y compris si la restauration commence après règlement. Pour les deux transferts de 80 puis 60 U, le premier est payé et le second refusé faute de fonds. Le témoin R3 déjà soldé ne sert pas d’ouverture.

## Ce que vérifie une restauration détachée

L’ancienne vérification suivait l’action gagnante et parcourait les résultats présents. Elle ne pouvait détecter un résultat absent ni établir la priorité de la liste complète. Désormais, `new EconomicAuthority(port, image)` isole la copie, vérifie le livre et les taxes, puis confronte l’état à un rejeu temporaire dans [restoration.ts](restoration.ts). Aucune opération de l’horloge J1 n’est engagée. La copie fournie est acceptée telle quelle ou refusée. Le rejeu ne la remplace jamais.

1. L’origine D0 fixe monde, sièges, campagne et branche. Un compteur contrôle le nombre d’admissions. Les séquences sont contiguës, chaque couple auteur et identifiant de demande est unique. Le jour confirmé `admittedAt`, le jour dû `observedDue` et la disponibilité `gate` permettent de distinguer demande en retard, refus de transport et admission immédiate. Le `after` du demandeur peut être périmé lors d’un refus.
2. À chaque jour confirmé, le vérificateur suit les changements territoriaux dans leur ordre, les mandats et leurs versions. Il réutilise les faits fiscaux déjà rapprochés. Aux clôtures, il réévalue les ordres dans l’ordre des révisions gagnantes, les droits et les refus sur les fonds réellement disponibles. Il vérifie écritures et décisions.
3. La condition observe le solde en M après les opérations du jour. Le premier franchissement fixe l’échéance suivante. Les demandes différées sont résolues avant les nouvelles admissions immédiates du même jour. Les accusés et résolutions attendus sont comparés à ceux du journal.
4. La liste entière des ordres doit correspondre, position par position, y compris auteur, révision, action, date, programme, regroupement, cibles, versions, exclusions et état. Les résultats portent identité, révision, date, groupe ordonné et motif. Un transfert exige les deux parties ensemble. Les reçus sont comparés dans les deux sens, refus compris. Un mandat perdu laisse un résultat sans reçu. Une insuffisance de fonds laisse un reçu sans écriture. Une annulation et une condition encore en attente ne produisent aucun résultat.

Les règles sont partagées avec [l’autorité](authority.ts). Ce contrôle de cohérence ne constitue pas un oracle financier indépendant. Les anciennes copies expérimentales sans les preuves requises sont refusées. Aucune migration, aucune modification des sauvegardes du jeu. Les points privés en mémoire gardent le partage immuable des historiques et exigent leur curseur J1 correspondant.

## Qualification contradictoire

[20 graines](mutation-results.ndjson), quatre par vitesse. Les [scénarios](mutation-witness.ts) combinent révision gagnante, ordres concurrents, annulation, délégation et retrait, perte et retour du contrôle civil, version future exclue, modification différée, deux seuils et une date fixe. Chaque graine dispose de trois copies intactes à D6, D7 et D14. Les 60 reprises sont comparées à la poursuite directe jusqu’à D21. Un calcul distinct en dix-millièmes vérifie les caisses U et M, dont les 14 assiettes de B après D14.

| Famille | Exemples de mutations isolées ou coordonnées | Refus attendus et obtenus |
| --- | --- | ---: |
| Journal | Auteur inconnu, admission supprimée, répétition, résolution prématurée | 200 |
| Ordres | Omission, doublon, auteur, sens, état, scission d’un transfert | 200 |
| Priorités | Permutation puis renumérotation, révision rétrogradée avec résultat | 200 |
| Dates | Échéance et accusé, condition perdue ou inventée, date impossible | 200 |
| Mandats | Titulaire, restitution, résolution G1, version, exclusion supprimée | 200 |
| Résultats | Omission, doublon, résultat étranger, cible partielle, fausse date | 200 |
| Reçus et pièces | Refus modifié avec résultat, écriture et soldes, taux et décision | 200 |
| **Total local** | **70 manipulations par graine** | **1 400** |

Chaque [mutation](mutations.ts) change effectivement une copie isolée. Le contrôle vérifie que l’import échoue par un refus explicite et laisse intacts l’entrée et le curseur. Les empreintes par graine couvrent les images modifiées et les verdicts. Les [contre-épreuves complémentaires](restoration-edge.test.ts) vérifient notamment qu’un même engagement ne provoque qu’une dépense, même après deux demandes et répétitions, et qu’un paiement réel ne peut devenir un refus par simple compensation des soldes.

**Limite de provenance.** Trois autres variantes par graine réécrivent avec cohérence le montant et sa correction, retirent la dernière demande en attente avec son compteur ou changent le paiement de la demande jusqu’aux soldes. Les 60 passent localement et diffèrent du journal témoin conservé à part. Elles ne sont pas incluses dans les 1 400. Une origine, des observations et un journal remplacés ensemble peuvent décrire une autre campagne valide. Conserver séparément les pièces d’origine. Aucune garantie d’authenticité ou de détection d’une corruption du stockage J1.

## Mesures de restauration

Windows x64, Node 26.15.1. [Dix-huit processus](restore-results.ndjson), trois par couple, regroupés par taille et durée. Le [banc](restore-bench.ts) applique chaque semaine un transfert de 1 U et une décision fiscale indépendante couvrant tous les territoires. Les taux alternent entre 10 et 12 %. Les volumes, totaux, ordres, caisse et indépendance de la copie sont contrôlés. À 360 territoires sur 156 semaines, le banc contient 786 240 faits et 56 316 effets.

| Territoires | Semaines | Capture µs | Reprise µs | Export ms | Comptabilité ms | Ordres ms | Restauration ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 52 | 5,8 | 7,8 | 255,611 | 227,057 | 129,463 | 626,869 |
| 240 | 52 | 6,3 | 8,7 | 1582,815 | 1914,085 | 1281,003 | 6296,588 |
| 360 | 52 | 19,3 | 25,7 | 4903,021 | 2992,036 | 1621,655 | 9751,893 |
| 60 | 156 | 11,4 | 15,8 | 1357,863 | 1586,968 | 1170,132 | 4819,845 |
| 240 | 156 | 14 | 19,3 | 8582,831 | 5315,322 | 3446,253 | 18024,01 |
| 360 | 156 | 10,1 | 13,3 | 14313,422 | 8076,369 | 6275,2 | 29825,477 |

Chaque colonne donne la médiane des trois processus. Chaque processus mesure la capture et la reprise sur 101 essais après dix échauffements. Les autres opérations sont chronométrées une fois par processus, avec demande de collecte mémoire hors mesure.

- `checkpointUs` capture ensemble le curseur et la racine privée. `resumeUs` reprend la branche en mémoire. Le point ne survit pas à la perte du processus.
- `exportMs` mesure la copie exhaustive détachée avec le curseur, hors sérialisation JSON et disque. Les anciennes valeurs de [phase 1 bis](history-results.ndjson) restent inchangées. Pour 360 × 156, la capture était de 23,4 µs, la reprise de 34,4 µs et `medianFullMs` de 17 112,578 ms.
- `accountingMs` chronomètre la validation économique préexistante. `orderChecksMs` mesure isolément la vérification des ordres, y compris son rejeu des clôtures. Il ne s’agit pas d’une soustraction entre deux versions.
- `detachedMs` mesure une restauration entière depuis l’image déjà disponible, avec clonage défensif, validations et protection des semaines. Ne pas additionner ces chronométrages. À la plus grande taille, les trois restaurations vont de 29,63 à 37,57 s. Ce délai reste une réserve pour un futur usage interactif. Les différences de charge interdisent de conclure à un gain de vitesse entre versions.

## Reproduire et comparer

Depuis la racine du dépôt avec les dépendances existantes et Node 24 ou ultérieur. Pour vérifier le défaut originel sur la révision [`21b973c`](https://github.com/alexeypetrichenko-a11y/heartland/commit/21b973c2528462ad49838278e1d86804c6a9b62f), exécuter uniquement la commande de test de `restoration.test.ts` dans une copie séparée. Elle doit afficher 15 succès et 30 échecs de rejet. Les mêmes tests donnent 45 succès après correction.

```powershell
git rev-parse HEAD
git diff --name-status 35dec908f702aadc6cb1dba09144ebf8bde4958f..HEAD
node node_modules/typescript/bin/tsc -p prototype/j2/tsconfig.json
Set-Location prototype/j2
node --experimental-strip-types --test --test-reporter=spec restoration.test.ts
node --experimental-strip-types --test --test-reporter=spec "./*.test.ts"
node --experimental-strip-types demo.ts
node --experimental-strip-types campaigns-bis.ts 1 1000
node --experimental-strip-types interaction-study.ts 1 532
node --experimental-strip-types mutation-study.ts 1 20
node --experimental-strip-types fraction-study.ts
foreach ($serie in 1,2,3) {
  foreach ($semaines in 52,156) {
    foreach ($taille in 60,240,360) {
      node --expose-gc --experimental-strip-types restore-bench.ts $taille $semaines
      if ($LASTEXITCODE) { throw 'Échec du banc' }
    }
  }
}
node --input-type=module -e "import { createHash } from 'node:crypto';import {readFileSync} from 'node:fs'; for(const f of process.argv.slice(1)) console.log(f, createHash('sha256').update(readFileSync(f,'utf8').replace(/\r\n/g,'\n')).digest('hex'))" restore-before.ndjson restore-after.ndjson mutation-results.ndjson restore-results.ndjson campaigns-bis.ndjson interaction-results.ndjson fraction-study.ndjson
```

Critères sur la tête publiée • 212 tests dont les 161 historiques inchangés • 1 000 campagnes historiques sur cinq vitesses • 532 scénarios groupés sur cinq vitesses avec deux parcours chacun • 10 320 trajectoires au total. Comparer les 10, 19, 20 et 3 lignes des quatre calculs déterministes aux références respectives, hors convention de fin de ligne. Pour isoler une graine de mutation, lancer `node --experimental-strip-types mutation-study.ts 1 1` avec son numéro en premier argument. Le temps d’exécution varie.

| Fichier conservé | SHA-256 des octets UTF-8 avec fins LF et LF final |
| --- | --- |
| [restore-before.ndjson](restore-before.ndjson) | `e16b4852e0460a5893eeb3e84d11755c8fa7f0c73f9367ab32fee6f62460f2cf` |
| [restore-after.ndjson](restore-after.ndjson) | `36f401ea4703d34603ae4a324d8bfc5518cf5751362f78e5db2f94aaa7bdd1a2` |
| [mutation-results.ndjson](mutation-results.ndjson) | `15c72a9b15d08e4a53bb72199c947a2673d4f35ece50a16ac7abbe7304bea8ec` |
| [restore-results.ndjson](restore-results.ndjson) | `6d194659e47f4d89bf7cdee02f7f1183eff109880fc75845578a5cb6b9ced283` |
| [campaigns-bis.ndjson](campaigns-bis.ndjson) | `0a352fe8dd8e1a4c6eb128dbd84721d3a03b2cc07ed1490375998772e5903f9b` |
| [interaction-results.ndjson](interaction-results.ndjson) | `30ec59764e1e31a2cc713c44540039e150644da62b226b0f1d562240e76dc8f2` |
| [fraction-study.ndjson](fraction-study.ndjson) | `9cfd8816fde891b1543b09944a5e6e1b202e3cf959e3ec33a36c237afd69fad3` |

Les dix-millièmes exacts restent la préférence expérimentale. Le traitement des perceptions refusées, des reliquats, des priorités concurrentes et des droits partiels attend l’arbitrage du propriétaire et la [revue indépendante de Claude](REVUE-CLAUDE.md). Aucune décision définitive, modification du jeu, intégration J1-D3 ou Atlas, ni travaux J2-F.
