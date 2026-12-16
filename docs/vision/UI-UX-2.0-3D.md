# UI/UX 2.0 & 3D EXPERIENCE

[Astra · chantier indépendant #68](https://github.com/alexeypetrichenko-a11y/heartland/issues/68) · [Prototype Atlas #66](https://github.com/alexeypetrichenko-a11y/heartland/pull/66) · [Vision du jeu](GAME-VISION-2.0.md) · [J0 à J6](ROADMAP-2.0.md)

## Mandat

Créer une interface originale de grande stratégie contemporaine, utilisable plusieurs heures. L’ergonomie, la complétude des informations et l’immersion guident la refonte. Une première version jouable dans le navigateur sert de base commune à la future application Windows. Le prototype avance en parallèle de J0. Son intégration définitive dépend des contrats approuvés et d’une décision distincte. Préserver la branche d’Astra et les règles économiques, militaires et politiques.

La carte reste disponible pendant les décisions. Employer une typographie lisible, une hiérarchie claire, des icônes cohérentes et des couleurs qui gardent un sens stable. Les animations expliquent une transition ou un mouvement sans retarder la commande. Éviter la surcharge décorative. Le joueur doit pouvoir trouver une information détaillée sans perdre sa sélection.

## Recette du prototype et extensions

| Parcours à vérifier | Résultat attendu |
| --- | --- |
| Accueil, globe, zoom et sélection | Passer du monde à une province, lire relief, distances et accès, revenir à une sélection. Conserver caméra et contexte en changeant de couche. |
| Tableau de bord et panneau territorial | Passer entre World, Politics, Economy, Diplomacy, Military, Logistics et Research. Afficher l’état, l’évolution, les causes connues, les conséquences et les décisions disponibles. |
| Rapport économique | Trier et filtrer, comparer territoires, puissances et périodes, lire graphiques et contributions. Sur une baisse du PIB, identifier les secteurs et territoires concernés si la donnée existe. Proposer un export utile des seules données autorisées. |
| Politique et diplomatie | Lire séparément les quatre indicateurs, remonter de l’alerte aux demandes et aux engagements. Distinguer alliance commerciale, relation militaire et droit de contrôle. |
| Commandement | Sélectionner une ou plusieurs formations, lire déplacements, ordres, combats, effectifs, équipement, moral, organisation et fatigue. Repérer l’isolement, les lignes de ravitaillement et le relief. Prévoir escadrilles et flottes. |
| Temps et alertes | Pause, vitesses, notifications hiérarchisées, raccourcis clavier, infobulles, sélection multiple et décision groupée. Distinguer les trois cadences hebdomadaires de démonstration des cinq durées par jour de J1. |

Les dix modes cartographiques couvrent politique, militaire, économie, démographie, diplomatie, logistique, contentement et soutien de la population, contentement et soutien des élites, relief et terrain, ressources et production industrielle. Le globe représente progressivement océans, continents, relief, frontières, territoires, provinces, villes, voies, ports, bases, formations et mouvements. Adapter le niveau de détail au zoom. La lecture stratégique des distances et des contraintes logistiques prime sur les effets visuels.

Utiliser les données des moteurs existants lorsqu’elles sont disponibles. Rendre les données fictives et commandes de démonstration immédiatement reconnaissables. Ne jamais inventer une cause, une précision géographique ou une capacité du moteur. Si un chiffre manque, le signaler. Préserver toutes les données pertinentes accessibles au joueur et la confidentialité des autres sièges.

## Raccordement futur à J1

Suivre le [contrat J0.2](J0-CONTRATS-J1.md) et les [points de raccordement de J1-F](J1-PLAN.md). Afficher la progression confirmée, les jours en retard, les ordres programmés et leurs motifs de refus, les quatre réglages de pause, les votes et les points de sauvegarde. Conserver un accès permanent aux rapports mensuels dans Économie. Afficher séparément la vitesse choisie et la vitesse effective V1 pendant le scrutin de pause, le décompte des 20 s et le seuil de majorité. En cas de refus, rétablir l’affichage de la vitesse antérieure sans saut de date. Distinguer le contrôle provincial pendant l’insurrection et le transfert de propriété à l’indépendance. Le rendu et les interactions locales ne font pas avancer le moteur. Utiliser uniquement la vue autorisée du siège. Le prototype #66 demeure indépendant.

## Validation et architecture

1. Tester souris et clavier à 1366 × 768, 1920 × 1080 et 2560 × 1440 sur Windows distant. Vérifier lisibilité, débordements, focus, raccourcis, commandes de groupe, navigation, chargement, retour et reprise. Signaler les fonctions indisponibles.
2. Sur un grand monde, mesurer chargement, mémoire, cadence et latence des commandes à plusieurs niveaux de zoom. Consigner matériel, OS, navigateur et moteur de rendu. Distinguer accélération matérielle, rendu logiciel et mode de secours. La description de #66 mentionne des essais Chromium avec SwiftShader et sans WebGL. La qualification Windows sur matériel réel reste séparée.
3. Isoler rendu 3D, interface, simulation et synchronisation. Comparer WebGL et WebGPU, puis Tauri et Electron, sur stabilité, performances, compatibilité Windows, fonctionnement hors connexion, maintenance et licences. L’étude prépare J6. Aucun choix de dépendance ni service payant par défaut.
4. Présenter le prototype jouable, les résultats reproductibles, l’architecture et les limites avant intégration. Utiliser uniquement des ressources redistribuables. Aucune publication géographique privée, aucune intervention sur l’ordinateur du propriétaire et aucune fusion automatique.
