# Qualification contradictoire · J2-A à J2-E

> Archive de la phase 1 au commit `c8e6eb7`. Les limites, règles expérimentales et chiffres de cette page décrivent cette révision. Voir [phase 1 bis](PHASE-1-BIS.md) pour les corrections et les mesures actuelles.

[Mode d’emploi et arbitrages](README.md) · [Mission #61](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) · [PR #78](https://github.com/alexeypetrichenko-a11y/heartland/pull/78)

Le banc vérifie une proposition technique. Claude conserve la revue financière indépendante. La PR contient le SHA final, les résultats du build et les quatre journaux Windows correspondant à cette tête. La validation de J1 et l’intégration ne font pas partie du mandat.

## Traçabilité

Base distante `main` vérifiée avant le développement au SHA `662b5f09862d6507dec7f22f97c26e1700aad83a`. Les conventions C1, G1 et C4 suivent les [contrats](../../docs/vision/J0-CONTRATS-J1.md). Les [témoins financiers](../../docs/vision/J0-REVUE-FINANCIERE.md) ont des ouvertures indépendantes. Les missions [#59](https://github.com/alexeypetrichenko-a11y/heartland/issues/59), [#60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) et [#62](https://github.com/alexeypetrichenko-a11y/heartland/issues/62) cadrent les frontières avec J0, J1 et J3.

| Étape | Révision | Résultat ciblé |
| --- | --- | --- |
| A | [`90066d50`](https://github.com/alexeypetrichenko-a11y/heartland/commit/90066d509a7d17ba0f4ca27f6dc07536b42533d3) | 5/5, avec F1 et une reprise après abandon |
| B | [`0a902357`](https://github.com/alexeypetrichenko-a11y/heartland/commit/0a9023576ace8130ad8b77f0e7f6931248c5897f) | 10/10, avec F2/F3 à l’ouverture et contrôles par périmètre |
| C | [`7c3a02e7`](https://github.com/alexeypetrichenko-a11y/heartland/commit/7c3a02e7ff8a7ae4465a128a4f768a07058d1489) | 16/16, avec échéance des taux et engagements |
| D | [`80c5f31c`](https://github.com/alexeypetrichenko-a11y/heartland/commit/80c5f31c161547911a8ace4cc3dc8599a5e840ae) | 21/21, avec répétitions, conflits et conservation |
| E | [`3dbc4770`](https://github.com/alexeypetrichenko-a11y/heartland/commit/3dbc477063a0ba461cadf22dbf4949390432c8dd) | 30/30, avec révocation, annulation et panne de confirmation |
| Contre-exemples et campagnes | [`b343f0d9`](https://github.com/alexeypetrichenko-a11y/heartland/commit/b343f0d9a3f44a4b86f9411d53ca626799395326) | 36/36 |
| Mesures et contrôles supplémentaires | [`81039d84`](https://github.com/alexeypetrichenko-a11y/heartland/commit/81039d8402733c9ec00a2277dbb7f5f6bc5756be) | 36 tests de régression et deux essais de conservation réussis |
| Vérification directe des contrats | [compatibility.test.ts](compatibility.test.ts) | 4 cas avec les pilotes R1 et R3, portant la suite à 42 tests |

### Preuves avant et après correction

Les révisions rouges font partie de l’historique de la branche. Les exécuter sur une copie de la révision indiquée, avec les commandes du [guide](README.md) et le seul fichier de test concerné.

| Défaut injecté | Observation avant | Correction et résultat |
| --- | --- | --- |
| [Perte d’accusé](authority.test.ts) juste après la confirmation de D7 | [`8540cf7d`](https://github.com/alexeypetrichenko-a11y/heartland/commit/8540cf7d1e1c76f05d493704a775295d5f637d43) · 28/29. Le curseur vaut 7, le registre reste à 6. | [`3dbc4770`](https://github.com/alexeypetrichenko-a11y/heartland/commit/3dbc477063a0ba461cadf22dbf4949390432c8dd) · 30/30. Si J1 confirme D7, conserver le candidat et un seul débit. Si l’échec intervient juste avant, conserver D6 et libérer le jeton pour D7. |
| [Barème partagé](adversarial.test.ts) entre A et B | [`dd87acb1`](https://github.com/alexeypetrichenko-a11y/heartland/commit/dd87acb15c37dd7a2f3fbc4af59f5c3f1a3f1ebb) · Une décision pour A fait passer les deux taux à 2 000 points de base. | [`b343f0d9`](https://github.com/alexeypetrichenko-a11y/heartland/commit/b343f0d9a3f44a4b86f9411d53ca626799395326) · Copie par territoire. A passe à 2 000 et B reste à 1 000. |
| Suppression de la seule semaine de PIB, sans impôts | [`dd87acb1`](https://github.com/alexeypetrichenko-a11y/heartland/commit/dd87acb15c37dd7a2f3fbc4af59f5c3f1a3f1ebb) · Les 84 U de produit pouvaient disparaître sans écart de caisse. | [`b343f0d9`](https://github.com/alexeypetrichenko-a11y/heartland/commit/b343f0d9a3f44a4b86f9411d53ca626799395326) · D7 exige une semaine entière. Message `Missing settlement`. |
| Contrôle intermédiaire impossible X puis retour dès D1 | [`dd87acb1`](https://github.com/alexeypetrichenko-a11y/heartland/commit/dd87acb15c37dd7a2f3fbc4af59f5c3f1a3f1ebb) · Le dernier titulaire valide masquait X. | [`b343f0d9`](https://github.com/alexeypetrichenko-a11y/heartland/commit/b343f0d9a3f44a4b86f9411d53ca626799395326) · Vérifier chaque changement à son rang. La journée reste due. |
| Attribution à Q du produit de Nord dès D1 au lieu de D3 | [`dd87acb1`](https://github.com/alexeypetrichenko-a11y/heartland/commit/dd87acb15c37dd7a2f3fbc4af59f5c3f1a3f1ebb) · Sans impôt, les bénéficiaires erronés échappaient au rapprochement. | [`b343f0d9`](https://github.com/alexeypetrichenko-a11y/heartland/commit/b343f0d9a3f44a4b86f9411d53ca626799395326) · Reconstituer depuis l’origine les versions et bénéficiaires. Message `Control mismatch` avec l’identifiant du fait. |

Le groupe des quatre derniers cas est passé de 0/4 à 4/4. Un contrôle de type a également détecté au développement un mauvais argument du banc d’injection de panne. Son branchement de test a été corrigé avant la première reproduction.

## Références financières

- **G1 / F1.** Nord vaut 10 U par jour et Sud 20 U. Nord bascule à D3, Sud à D6. Les huit faits après D4 se répartissent en 100/20 U. Continuer ou recharger donne 120/90 U à D7. Rendre Nord à D4 donne 160/50 U, le rendre à D7 donne 130/80 U. Les trois parcours comparent aussi chaque fait, sa date, sa province, son bénéficiaire et sa version à R3. Aucun transfert G2.
- **F2 / F3.** Le témoin R3 incorpore déjà les 15 U. La créance P sur X reste de 12 U, le titre de A sur P de 30 U et les dettes envers les tiers de 90 et 20 U. Les actifs financiers individuels valent 97/65/30 U et les nets 77/95/30 U. Au périmètre P+A+B, retrancher le titre réciproque de 30 U des 342 U d’actifs et des 140 U de dettes donne 312/110 U et un net de 202 U. À P+B, avant toute succession, la dette est 120 U. Le contrôle distinct de la caisse et des biens est nécessaire même si chacun vaut 150 U.
- **R1.** Le pilote J1-C fournit une seule suite de journées aux deux registres. Les 37 U historiques restent hors des flux. À 100 U par jour, les recettes donnent 70 U à D7, puis 140 U à D14. Les deux compteurs de R1 passent de 1 à 2 puis 3. Un échec de préparation laisse les deux registres à D6. L’essai distinct à trois bases donne 560 et 630 U d’impôts locaux pour un PIB de 7 000 U.
- **Dépenses.** Sur 20 U autorisées en santé, 15 engagées laissent 5 disponibles. Un règlement anticipé, un excès de 6, une autre devise et un deuxième paiement échouent. Les 15 sortent une fois. Le paiement d’un achat interne est éliminé face au produit du fournisseur inclus. Les engagements ouverts restent visibles sans dette nouvelle.
- **Transferts.** Le cas neuf donne 85/35/30 U. Une demande concurrente de 86 U au centre échoue après le débit de 15. Le retour des fonds n’exécute pas la demande refusée. Les tests injectent aussi un changement de montant, de devise ou de contrepartie, un dépassement de capacité numérique, un échec avant publication et une réponse perdue.
- **Autorité.** À D7, la perte d’une province de A refuse l’ordre fiscal global sur A, applique celui sur B et interdit les deux jambes du transfert P→A. La délégation, la reprise puis la nouvelle délégation au même siège laissent l’ancien mandat révoqué. En pause, une seule révision concurrente est admise. Une annulation reste possible pour l’auteur qui a perdu son mandat. Les indications privées ne passent pas à un autre siège.

### Campagnes et rejeu

[Deux graines 17 et 91](campaign.test.ts) × cinq vitesses J1 × quatre parcours de 91 jours donnent **40 campagnes, 3 640 jours et 520 clôtures**. Les parcours couvrent la marche quotidienne, le retard par blocs, les reprises à D3/D7/D13/D14/D52 et les interruptions avec une entrée manquante à D4/D7/D14/D63. Le pilote se remet à l’arrêt avant la reprise. La même instruction est retransmise dans les parcours de reprise.

Les 182 états de référence à V1 donnent **3 458 comparaisons quotidiennes, zéro divergence**. L’empreinte porte sur l’état J2 complet, les écritures, droits, ordres, résultats et journaux, sérialisés par la fonction canonique de J1-D2 avec le marqueur `J2-trial-1`. Les données temporelles de séance, distinctes entre les vitesses, restent dans l’horloge J1. Le comparateur R3 localise une mutation volontaire à `D7.economy.book.weeks.0.facts.0.taxes.0.payer`.

| Graine | SHA-256 de l’état D91 |
| ---: | --- |
| 17 | `1549ad479f01920a051e769ff0ddc7e2b0d4d76c08d2136dcf8c4c608b286ef9` |
| 91 | `68cf537dfda1762b33ff6d9b5ecc5240fd63fcb32b355669a18c7a89a3963c0c` |

L’oracle financier en `bigint` recalcule les 26 clôtures des deux références depuis les graines, le calendrier attendu et des pourcentages entiers. Il n’importe aucune fonction du moteur pour calculer les montants attendus. Les empreintes servent à comparer les parcours. Elles ne constituent pas une validation des hypothèses économiques.

[Le contre-registre des transferts](conservation.test.ts) utilise les graines 61 et 2028. Deux parcours de 52 semaines, 50 instructions par semaine, chacune doublée et rejouée la semaine suivante sauf la dernière, donnent 5 200 décisions distinctes et 15 500 présentations. Comparer les six soldes à chaque clôture et chaque résultat terminal, avec une reprise après la semaine 26. Les totaux restent de 150 U et 160 M.

## Performance du banc

[Mesures brutes](mesures.ndjson) du [script](benchmark.ts) au SHA `81039d8402733c9ec00a2277dbb7f5f6bc5756be`, Windows x64, Node 26.15.1, V5 injectée. La source et l’arbre ont été vérifiés avant et après la mesure. Chaque taille utilise deux provinces par territoire, trois semaines de chauffe hors échantillon puis trois séries de 52 semaines. Une commande explicite de 1 U et une politique fiscale pour tous les territoires sont admises chaque semaine. Le revenu alterne entre 10 et 12 %, l’impôt sur les bénéfices vaut 5 % et celui sur la consommation 20 %. Ces taux et les bases de 100/200/50 U sont des données de test.

Le cycle inclut les deux admissions, six journées ordinaires et le septième jour avec règlement et traitement des ordres. Les chiffres ci-dessous sont en millisecondes. Les quantiles utilisent le rang supérieur de la proportion multipliée par l’effectif après tri, sans interpolation. Il y a 156 cycles et 936 jours ordinaires par taille. Les quantiles de postes distincts ne s’additionnent pas.

| Territoires | Cycle médian | Cycle p95 | Cycle max | Admissions p95 | Jour ordinaire p95 | Jour de clôture p95 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 10,342 | 21,361 | 37,263 | 0,773 | 1,950 | 9,463 |
| 240 | 48,792 | 70,513 | 85,346 | 1,709 | 7,546 | 33,020 |
| 360 | 77,895 | 98,962 | 109,354 | 2,701 | 11,017 | 41,340 |

Hors cycle, médianes de trois opérations par taille. La copie de la semaine 26 est chronométrée séparément de la reconstruction depuis cette copie et de la reprise à l’arrêt. À la semaine 52, l’export produit une copie complète en mémoire, puis le rapprochement relit tous les faits. La dernière colonne donne la plus forte hausse du tas JavaScript observée en fin de cycle par rapport au début de la série. Elle exclut les pics entre échantillons et ne mesure pas toute la mémoire du processus.

| Territoires | Création ms | Copie S26 ms | Reprise S26 ms | Export S52 ms | Rapprochement ms | Hausse max Mio |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 4,175 | 196,416 | 205,604 | 649,428 | 260,387 | 87,668 |
| 240 | 16,982 | 1297,406 | 1296,320 | 2604,223 | 1125,005 | 258,217 |
| 360 | 20,324 | 1956,505 | 2307,935 | 5238,650 | 2098,976 | 362,131 |

<details>
<summary>Détail des neuf séries</summary>

| Territoires | Série | Médiane ms | p95 ms | Maximum ms | Hausse du tas Mio |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 1 | 8,953 | 19,153 | 37,263 | 72,809 |
| 60 | 2 | 7,863 | 13,970 | 17,252 | 85,627 |
| 60 | 3 | 13,626 | 22,416 | 24,913 | 87,668 |
| 240 | 1 | 55,577 | 72,043 | 78,763 | 258,217 |
| 240 | 2 | 47,205 | 72,179 | 85,346 | 253,830 |
| 240 | 3 | 45,948 | 67,941 | 69,658 | 241,341 |
| 360 | 1 | 73,074 | 98,962 | 107,115 | 362,131 |
| 360 | 2 | 74,340 | 92,754 | 99,774 | 361,364 |
| 360 | 3 | 81,852 | 103,122 | 109,354 | 348,593 |

</details>

Les trois séries à 360 territoires retrouvent chacune 65 520 000 U de PIB, 8 124 480 U d’impôts, 8 128 180 U en caisse et 18 772 effets, avec 52 U de transferts éliminés. La conservation intégrale des pièces rend la copie coûteuse. Une vue utilisateur ne devrait pas dupliquer tout l’historique.

**Limites.** Il s’agit du coût de calcul du banc seul. Aucun rendu, disque, réseau, sauvegarde automatique, moteur économique complet ou calcul militaire ne participe à la mesure. La cadence intégrée de 3,5 s de J1-G, le scénario des 150 parcours, les incidents physiques et l’écriture concurrente restent hors qualification. Le scénario suppose des entrées fiables, des stocks d’ouverture figés, un seul pilote et un curseur lisible. Le rapprochement contrôle la cohérence des pièces disponibles. Pour détecter le remplacement coordonné de la source initiale et de ses pièces, conserver une référence externe de confiance.
