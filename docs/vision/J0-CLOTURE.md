# J0.2 · Dossier de clôture et décision sur J1-A

[PR #69](https://github.com/alexeypetrichenko-a11y/heartland/pull/69) · [J0 #59](https://github.com/alexeypetrichenko-a11y/heartland/issues/59) · [J1 #60](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) · [Feuille de route](ROADMAP-2.0.md)

**État du 16 décembre 2026.** Les trois arbitrages complémentaires sont définitifs. La présente révision prépare la clôture de J0. Les avis de Claude et d’Astra sur cette révision et les décisions du propriétaire restent à recueillir. J1 est bloqué. La simulation, les sauvegardes, les tests exécutables et le prototype Atlas restent inchangés.

## Pièces à examiner

| Décision acquise | Contrat et preuve attendue |
| --- | --- |
| G1 · Contrôle administratif et économique progressif par province pendant une insurrection | [C1 et G1](J0-CONTRATS-J1.md), [F1](J0-REVUE-FINANCIERE.md) et [R3](J1-DETERMINISME.md). Droits à date, attribution exacte des flux, reprise et absence de transfert patrimonial prématuré. |
| G2 · Tous les actifs physiques centraux présents sur le territoire à l’indépendance lui reviennent sans compensation. La totalité des actifs financiers et de la dette reste au centre. | [C2 et C3](J0-CONTRATS-J1.md) et [inventaire F2 à F4](J0-REVUE-FINANCIERE.md). Localisation à l’instant de succession, conservation des quantités et des créances, devises inchangées, aucune écriture dupliquée. |
| Pause · Majorité absolue et V1 automatique pendant les 20 secondes de scrutin, vitesse précédente rétablie si refus. | [C5](J0-CONTRATS-J1.md), [H5](J1-DETERMINISME.md#h5-plafonds-et-vitesse-effective) et P1 à P5. Aucun jour sauté, délai non renouvelé, aucun temps actif en pause et un seul verdict. |

Les règles ci-dessus priment sur les hypothèses antérieures. Le dossier cloud J0.2 d’Astra antérieur à ces décisions et les comptes rendus historiques ne valent pas approbation de cette révision. Conserver les 20 cas papier et les huit vérifications transversales antérieures comme références à rapprocher. Les exemples ci-dessous complètent la recette sans attester l’exécution des futurs moteurs.

## Revue financière de Claude

Utiliser la [fiche chiffrée](J0-REVUE-FINANCIERE.md) pour refaire indépendamment F1 à F4. Distinguer une modification du périmètre de consolidation d’une modification des dettes. Noter toute différence d’attribution provinciale, de quantité, de contrepartie, de devise ou de date. Vérifier aussi R1 et R2, notamment la semaine d’ouverture hors flux et la restitution d’un reçu déjà réglé.

## Vérification d’Astra

| Contrôle | Vérification demandée sur la documentation et les exemples |
| --- | --- |
| A · Cohérence des règles | Comparer la [vision](GAME-VISION-2.0.md), les cinq contrats, la feuille de route et les fiches #59 et #60. Vérifier qu’aucun texte actif ne laisse G1, G2 ou la vitesse de scrutin à arbitrer. |
| B · Temps | Recalculer H5-a à H5-f depuis D0. Séparer D6 avec une demi-journée de fraction quand le vote a débuté à 24 s et D7 dû quand l’alerte arrive après le plafond. Examiner aussi une coupure pendant la finalisation. |
| C · Votes et reprise | Refaire P1 à P5. Vérifier 2/2, 2/3 et 3/4, 19 999 ms contre 20 000 ms, doublons, alerte critique, refus, hôte absent, majorité perdue et reprise sans activité simulée pendant la pause. |
| D · Sauvegardes et vues | Contrôler S1 à S5, M1 à M3 et A1 à A3. Vérifier les cinq points automatiques, la récupération, les anciennes versions, la vue privée et l’affichage distinct des vitesses effective et choisie. Le [prototype Atlas #66](https://github.com/alexeypetrichenko-a11y/heartland/pull/66) demeure séparé. |
| E · Déterminisme | Vérifier les 33 rubriques du [protocole](J1-DETERMINISME.md), dont les six variantes internes de H5. La matrice X1 vise 150 parcours de 91 jours à horizon égal. Aucune exécution de ces parcours dans J0. |
| F · Périmètre | Vérifier le [premier lot](J1-PLAN.md), ses exclusions et la séparation entre horloge isolée en A, session en E et intégration future. Aucun changement de moteur requis pour clôturer le dossier documentaire. |

## Registre de décision

La [description de la PR](https://github.com/alexeypetrichenko-a11y/heartland/pull/69) indique le SHA complet proposé à la revue, sa base et les liens vers l’exécution Windows correspondante. Vérifier ces identifiants avant signature. Pour chaque avis, consigner le rôle, la date, le SHA complet, les cas relus, le verdict, les réserves et les liens de preuve. Une modification de la tête exige une nouvelle revue. Conserver les signatures dans une preuve externe liée au SHA évite de modifier le commit examiné.

| Étape | Preuve à consigner | État à la rédaction |
| --- | --- | --- |
| 1 · Référence publique | Quatre résultats Windows du SHA soumis, avec logs du jeu, de l’économie, de l’adaptateur et du navigateur. | À vérifier dans la PR. Ces tests portent sur le socle existant. |
| 2 · Finance | Avis de Claude, rapprochements F1–F4 et réserves levées ou explicitées. | En attente |
| 3 · Vérification croisée | Avis d’Astra, points A à F et réserves. | En attente |
| 4 · Clôture de J0 | Décision datée du propriétaire sur les contrats et leurs pièces après examen des avis. | En attente |
| 5 · Ouverture de J1-A | Autorisation distincte, explicite et limitée au premier lot. | En attente |

L’accord technique du responsable désigné sur le SHA courant est requis avant toute décision humaine de fusion conformément à [AGENTS.md](../../AGENTS.md). Une clôture documentaire, une revue ou des tests réussis n’activent ni la file ni un agent. La fusion d’une PR et l’autorisation d’un lot sont distinctes.

## Deux décisions à consigner séparément

Ces formulations servent de modèles. Elles ne constituent ni approbation, ni commande de file.

1. **Clôture de J0.** « Après examen des avis et des réserves, je valide et clôture J0.2 pour la révision [SHA complet], le [date]. »
2. **Autorisation éventuelle de J1-A.** « J’autorise uniquement J1-A selon le [plan](J1-PLAN.md) de la révision [SHA complet], le [date]. »

Le périmètre proposé se limite au calendrier et à l’horloge en mémoire, avec signaux temporels fictifs, H1 à H5 et mesure du retard. Il exclut tout appel aux moteurs, stockage de production, interface, raccordement d’Atlas, votes ou réseau réels, démarrage des autres lots, activation permanente, dépense et fusion.
