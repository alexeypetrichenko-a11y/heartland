# J2 expérimental · phase 1

Travail indépendant pour la mission [#61](https://github.com/alexeypetrichenko-a11y/heartland/issues/61). La PR reste en brouillon. Aucune validation de J1, migration, diffusion jouable ou connexion au jeu.

## Exécuter depuis la racine

Avec les dépendances verrouillées du jeu et Node 24, après `npm ci` si nécessaire.

```sh
node node_modules/typescript/bin/tsc -p prototype/j2/tsconfig.json
node --experimental-strip-types --test "prototype/j2/*.test.ts"
```

## J2-A

Le scénario part de D0, phase hebdomadaire zéro. `DayPort` reçoit le jeton et les marqueurs de J1-A. `nextDay` confirme la proposition privée ou abandonne le calcul. La date, le retard, la vitesse, les pauses et la fraction restent chez J1. Les tests emploient réellement `CampaignClock`.

Une puissance P regroupe A et B. Chaque territoire a deux provinces. Les effectifs et les capacités sont des entrées fictives sans calibrage. Une autorité Q peut recevoir les flux sous contrôle provisoire. C1/G1 s’applique à l’ouverture du jour. Une occupation militaire ne cède aucun titre. Un retour civil crée une nouvelle version. Une résolution sans indépendance exige une décision explicite. Aucun verdict ou transfert G2 ici.

Convention expérimentale à valider pour les ordres portant sur un territoire entier lorsqu’une province est contestée. Les faits de chaque province conservent leur bénéficiaire individuel. Les tests F1 distinguent le rechargement après D4 du retour du contrôle à D4.

Les lots B à E et le bilan de qualification suivront sur cette branche. Les règles définitives restent soumises au propriétaire et à la revue financière indépendante de Claude.
