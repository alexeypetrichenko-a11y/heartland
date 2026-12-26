# Revue financière indépendante · J2 phase 1 bis

**Destinataire** — Claude, responsable de la validation financière indépendante et des contrats comptables définitifs. Ce dossier présente une expérience. Le propriétaire garde les arbitrages de gameplay et toute décision d’intégration.

[PR #78](https://github.com/alexeypetrichenko-a11y/heartland/pull/78) · [Mission #61](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) · [Matrice, méthodes et résultats](PHASE-1-BIS.md) · [Preuves avant et après](preuves-bis.txt)

## Partir d’une référence vérifiable

Relever le SHA de tête de la PR en brouillon. Utiliser une copie propre de cette révision et vérifier que les lignes `tested` des quatre journaux Windows donnent bien cette tête. Le SHA de l’événement GitHub peut différer. La base du mandat correctif est `c8e6eb784ceeb4298a8d0aa7d9fdd72a9623098a`. Le répertoire concerné est `prototype/j2/`. Ne pas déduire une validation financière des résultats Windows.

Depuis la racine du dépôt sous Windows avec Node 24 ou ultérieur et les dépendances existantes du verrou, lancer les contrôles ci-dessous. Le banc a été exécuté avec Node 26.15.1. Les scripts Node du prototype n’installent aucun paquet.

```powershell
git rev-parse HEAD
git diff --name-status c8e6eb784ceeb4298a8d0aa7d9fdd72a9623098a..HEAD
node --version
node node_modules/typescript/bin/tsc -p prototype/j2/tsconfig.json
node --experimental-strip-types --test --test-reporter=spec "prototype/j2/*.test.ts"
node --experimental-strip-types prototype/j2/demo.ts
node --experimental-strip-types prototype/j2/fraction-study.ts
node --experimental-strip-types prototype/j2/campaigns-bis.ts 9 1 -
node --experimental-strip-types prototype/j2/campaigns-bis.ts 1 1000
```

Comparer les trois lignes du calcul des fractions à [fraction-study.ndjson](fraction-study.ndjson) et les dix lignes déterministes des campagnes à [campaigns-bis.ndjson](campaigns-bis.ndjson), indépendamment des fins de ligne. Pour isoler une graine, utiliser son numéro puis 1. L’argument supplémentaire `-` supprime les intentions économiques. Les transferts de mandat et changements de contrôle du scénario subsistent.

Pour vérifier les performances si la mémoire disponible le permet, lancer chaque couple dans son propre processus. Trois copies exhaustives sont chronométrées par couple. À 360 territoires sur trois années, le tas observé a dépassé 1,4 Gio. Le temps varie selon la charge.

```powershell
foreach ($semaines in 52,156) {
  foreach ($taille in 60,240,360) {
    node --expose-gc --experimental-strip-types prototype/j2/history-bench.ts $taille $semaines
    if ($LASTEXITCODE) { throw 'Échec du banc des historiques' }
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

## Avis attendu

Pour chaque écart, donner le SHA, la graine éventuelle, la première date divergente, la pièce ou l’ordre, la devise, le calcul indépendant attendu, l’observation, la gravité et les étapes minimales de reproduction. Séparer défaut technique, hypothèse financière et choix de gameplay. Préciser les limites des contrôles réalisés.

Se prononcer en particulier sur les bases et payeurs, le rattachement sous contrôle provisoire, les périmètres et éliminations, le statut des engagements, l’évaluation des actifs et des titres, la reconnaissance des refus fiscaux, la conservation des fractions et le traitement des reliquats. Toute acceptation doit nommer la révision examinée. L’intégration et les lots suivants restent hors de cette revue.
