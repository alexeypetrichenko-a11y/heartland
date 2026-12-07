# Heartland — Cahier des charges général 2.0

**Vision arrêtée le 7 décembre 2026. Feuille de route soumise à validation.**

**Principe fondateur — étendre sa puissance à l'extérieur tout en préservant sa légitimité à l'intérieur.**

## 1. Vision et plateforme

Heartland est un jeu de grande stratégie géopolitique contemporaine pour **PC Windows en priorité**, avec un objectif de **distribution gratuite sur Steam**. Le joueur arbitre entre le coût de ses ambitions extérieures et le soutien dont il dispose dans ses territoires. Le solo jouable localement hors connexion demeure un objectif de conception. Le prototype web constitue le point de départ technique. La technologie de la version Windows reste à choisir.

## 2. Modes de jeu, puissances et monde initial

Le solo oppose le joueur à une IA capable de gouverner les autres puissances. Le multijoueur réunit des amis, chacun pour soi ou par équipes composées avant le lancement. Le format hérité prévoit deux à quatre joueurs, chacun à la tête d’une puissance distincte. Un pays allié en cours de jeu et un coéquipier inscrit dans le salon ont des rôles différents dans le calcul de la victoire.

Les quatre grandes puissances **envisagées pour la première version** sont l’Union européenne, les États-Unis, la Chine et la Russie. Leurs économies, leurs forces militaires, leurs populations et leurs géographies ont des caractéristiques de départ asymétriques. Chaque territoire constitutif possède des caractéristiques économiques et politiques propres.

| Puissance envisagée | Territoire constitutif pour la politique intérieure |
| --- | --- |
| Union européenne | Pays constitutif de l’Union |
| États-Unis | État fédéré |
| Chine | Province |
| Russie | Territoire constitutif |

L’année de référence, la liste exacte des territoires et les statuts particuliers seront documentés dans le scénario. La convention de départ sans guerres actives et les relations diplomatiques initiales simplifiées restent applicables. Les autres pays sont des acteurs souverains contrôlés par l’IA et poursuivent leurs propres intérêts.

## 3. Temps, ordres et continuité de campagne

Le monde évolue **en temps réel, avec pause et vitesses de simulation réglables**. Par défaut, la partie a une **durée illimitée**. À sa création, les joueurs peuvent fixer une durée maximale. La référence de cette durée, son décompte pendant les pauses et les vitesses disponibles sont à préciser.

Les ordres permanents continuent jusqu’à leur exécution, leur annulation ou leur remplacement. Le joueur doit pouvoir sauvegarder puis reprendre une campagne multijoueur avec ses amis. L’invitation privée et l’accord des joueurs actifs pour mettre en pause sont des règles compatibles de la version précédente. Une déconnexion temporaire préserve le siège. En cas d’abandon volontaire définitif, le joueur se retire de la compétition et l’IA reprend sa puissance avec ses actifs et ses relations. Les droits de changement de vitesse, la reconnexion et l’incidence d’un abandon sur le classement par équipe restent à préciser. La semaine peut servir d’unité comptable interne. La progression visible cesse de dépendre d’un bouton « Semaine suivante », d’une déclaration « Prêt » ou d’un chronomètre de tour.

## 4. Carte, territoires et transport

La carte relie plusieurs échelles. Une autorité politique gouverne des territoires constitutifs. Chaque territoire peut regrouper plusieurs zones économiques, régions de manœuvre et géométries d’affichage. La carte et la fiche doivent permettre de lire séparément le rattachement politique, la souveraineté, le contrôle militaire et l’influence étrangère. Une occupation peut changer le contrôle d’une zone sans régler son statut politique.

Les régions gardent leurs attributs démographiques et économiques. Les points stratégiques, les capacités de transport routières, ferroviaires, maritimes et aériennes et les priorités logistiques ont leur propre échelle. Les territoires spéciaux, d’outre-mer ou disputés demandent une convention explicite dans les données du scénario. [Détail du socle cartographique et logistique, version 1.0, § 4](docs/archive/GAME_DESIGN-1.0.md#4-map-regions-strategic-points-and-transport)

## 5. Économie et intérêts locaux

Les entreprises privées investissent et produisent en fonction des prix, des débouchés et de leurs contraintes. Les marchés régionaux, les échanges, le financement, la fiscalité, les dépenses publiques, la dette et les réserves forment le socle économique. Le joueur utilise aussi le commerce et les investissements pour étendre son influence à l’étranger.

Les marchés et les budgets doivent rendre visibles les conséquences territoriales d’une décision. Une variation du prix des biens essentiels peut affecter les ménages alors qu’une variation des bénéfices ou du crédit touche différemment les élites. L’ampleur et la durée de ces effets restent à équilibrer. Un défaut souverain modifie les capacités d’action de la puissance. Sa survie politique obéit à la règle du § 6. [Conception économique détaillée](economy-engine/ECONOMY_DESIGN.md)

## 6. Politique intérieure, soulèvements et survie

Chaque territoire conserve **quatre indicateurs distincts**. Le contentement exprime la satisfaction envers les conditions économiques, sociales et politiques. Le soutien exprime la fidélité politique au dirigeant.

| Groupe | Conditions de vie ou d’activité | Fidélité politique |
| --- | --- | --- |
| Population | Contentement de la population | Soutien de la population au dirigeant |
| Élites | Contentement des élites | Soutien des élites au dirigeant |

Une population mécontente peut continuer à soutenir le dirigeant. Des élites satisfaites peuvent lui retirer leur appui. Les intérêts et revendications des deux groupes **divergent généralement**. Leur convergence doit rester occasionnelle. Un indicateur national de cohésion peut servir de synthèse, à condition que ces quatre valeurs territoriales gardent chacune un sens et un effet propres. Le cadre antérieur sans cycle électoral demeure compatible.

Lorsque les conditions de contentement et de soutien sont réunies, la population **ou** les élites du territoire peuvent se soulever. Le groupe à l’origine du soulèvement présente **exactement cinq revendications adaptées à sa situation**. Le joueur dispose de **trois réponses**. Chacune doit avoir des conséquences économiques, militaires et politiques. Les exemples ci-dessous donnent le type de conséquence à concevoir. Leurs montants, leurs délais et l’issue d’une intervention restent à valider.

| Réponse | Économie | Armée | Politique |
| --- | --- | --- | --- |
| Intervention militaire | Coût pour le budget, perturbation possible de l’activité locale | Des forces sont engagées et deviennent moins disponibles ailleurs. L’issue reste incertaine. | L’intervention affecte le soutien de chacun des deux groupes et peut influer sur les autres territoires. |
| Acceptation de la sécession | L’assiette fiscale et les ressources du territoire changent de périmètre. | Le sort des unités, des stocks et des capacités de recrutement doit être réglé. | Le dirigeant perd l’autorité sur ce territoire. Le décompte des territoires restants est actualisé. |
| Concession intégrale aux cinq revendications | Les cinq engagements modifient les politiques et les ressources disponibles selon leur contenu. | Les engagements pris changent les moyens disponibles pour la défense et sa planification. | Le territoire reste rattaché à la puissance. Le groupe demandeur et l’autre groupe peuvent réagir différemment. |

Ces règles s’appliquent aux territoires des quatre puissances du § 2. **Aucun territoire ne bénéficie d’une fidélité garantie.** La création de partie ne comporte aucun choix de provenance géographique du dirigeant. La campagne se poursuit tant qu’il reste **au moins un territoire sous son autorité politique**. Même réduit à son dernier territoire, le joueur doit pouvoir reconstruire progressivement sa puissance. **La perte du dernier territoire entraîne la défaite définitive.** La chute d’un indicateur, la perte d’une capitale ou une capitulation militaire ne constituent pas, à elles seules, cette perte.

## 7. Forces terrestres

La division demeure la formation de base. Les ordres permanents, les engagements dans la durée et les contraintes de personnel, d’équipement et de ravitaillement gardent leur rôle. Une intervention intérieure engage des ressources également nécessaires aux engagements extérieurs. Le partage de ces ressources en cas de sécession reste à arbitrer. [Conception terrestre](docs/military/MIL-00-DESIGN.md) · [Conception des renforts](docs/military/MIL-00R-FINAL.md)

## 8. Aviation et défense aérienne

Les formations, les bases, la disponibilité, les pertes et les remplacements relèvent des systèmes spécialisés prévus. Leur périmètre de livraison relève de la feuille de route. [Conception détaillée 1.0, § 8](docs/archive/GAME_DESIGN-1.0.md#8-aviation-and-air-defense)

## 9. Marine et échanges

Les forces navales, la circulation maritime, les convois et les perturbations partielles du commerce conservent leur place dans le projet. Les distances et l’accès à la mer participent à l’asymétrie entre puissances. [Conception détaillée 1.0, § 9](docs/archive/GAME_DESIGN-1.0.md#9-navy-commerce-blockades-and-amphibious-assault)

## 10. Diplomatie et hégémonie

Les grandes puissances cherchent à étendre leur sphère d’influence par **la diplomatie, les alliances, le commerce, les investissements et la puissance militaire**. Les autres pays décident selon leurs intérêts et leurs engagements. Un allié conserve son autonomie diplomatique, économique et militaire. Le joueur peut solliciter sa coopération. Il ne peut ni lui donner directement des ordres ni compter son territoire parmi les siens.

Les canaux publics et bilatéraux, le respect des traités par l’IA, la réputation des signataires, l’aide, les prêts et les sanctions restent des éléments du projet. Les obligations librement acceptées doivent être représentées comme telles. [Détail des engagements diplomatiques, version 1.0, § 10](docs/archive/GAME_DESIGN-1.0.md#10-diplomacy-treaties-assistance-and-sanctions)

## 11. Information et visibilité

Les données publiques, les échanges bilatéraux et le renseignement ont des périmètres distincts. L’interface indique ce qui est connu, estimé ou inconnu. En multijoueur, chaque participant doit recevoir l’information que les règles lui permettent de voir. [Règles de visibilité 1.0, § 11](docs/archive/GAME_DESIGN-1.0.md#11-intelligence-visibility-and-information)

## 12. Paix, souveraineté et reconstruction

Les cessez-le-feu, la paix négociée et les transferts de territoires restent possibles. Un règlement politique détermine le rattachement d’un territoire. Les relations d’alliance ou d’influence ne confèrent aucun droit de gouvernement direct sur un État souverain. L’ancien statut d’État dépendant donnant le commandement de ses forces et de ses politiques au vainqueur est écarté de ce cadre.

Un nouvel État issu d’une sécession relève de l’IA selon la règle antérieure. Les conditions de son indépendance effective, ses engagements antérieurs et les voies de rattachement futur restent à définir. Une puissance qui regagne un territoire y retrouve les obligations de politique intérieure du § 6.

## 13. Victoire et score d’hégémonie

En multijoueur, **la dernière puissance ou la dernière équipe encore en lice gagne**. Cette victoire peut intervenir avant une échéance. Lorsqu’une durée maximale a été fixée et que plusieurs adversaires subsistent à l’échéance, le **score d’hégémonie** désigne le vainqueur. Il prend en compte l’influence internationale, la puissance économique, la puissance militaire et la cohésion intérieure.

Les coefficients, la normalisation face aux situations de départ asymétriques, l’agrégation en équipe et le départage des égalités restent ouverts. La pondération 35/30/20/15 et la répartition 50/50 entre niveau absolu et progression appartiennent à la version 1.0. Les conditions d’une éventuelle victoire en solo restent à définir.

## 14. Événements rares

La référence de conception pour les chocs aléatoires demeure le tirage par pays et par semaine **simulée**. Les seuils de soulèvement du § 6 forment une question distincte. Un changement de vitesse doit préserver les probabilités à durée simulée égale. [Taux et catégories d’événements 1.0, § 14](docs/archive/GAME_DESIGN-1.0.md#14-rare-random-events)

## 15. Interface PC

Le clavier et la souris sont les entrées prioritaires. Depuis la carte, le joueur doit pouvoir repérer une crise, ouvrir le territoire, comparer les quatre indicateurs, lire les cinq revendications et connaître les conséquences prévisibles de chacune des trois réponses. La pause, la vitesse, les ordres en attente et les alertes doivent être accessibles pendant cet examen.

Le salon indique la puissance de chacun, son équipe et la durée choisie. La reprise identifie clairement la campagne, son état et les places des joueurs. Les rapports économiques et militaires restent consultables pendant la campagne. Les tailles, raccourcis et performances de référence sur Windows restent à établir.

## 16. Feuille de route

La proposition part d’un cas jouable de bout en bout, puis élargit la carte, l’IA et le jeu en réseau. Chaque étape précise son résultat observable. La validation de la feuille de route par le responsable du projet précède toute modification du code, fusion de PR ou suppression de travail existant. [Étapes et critères de validation](TASKS.md)

## 17. Décisions restant ouvertes

1. Calibrage des marchés, des biens et des effets des politiques sur chaque groupe. Répartition des impôts, engagements financiers et actifs lors d’une sécession.
2. Date et périmètre du scénario, correspondance entre territoires, zones et géométries, traitement des cas particuliers.
3. Capacités, mobilité et ressources militaires. Sort des unités et des engagements lors d’une intervention ou d’une sécession.
4. Conditions et durée d’un soulèvement, composition des cinq revendications, crises simultanées et moyens de reconstruction.
5. Mesure des quatre dimensions d’hégémonie, équilibrage des départs asymétriques, classement par équipe, égalités et objectifs du solo.
6. Priorités de l’IA des grandes puissances, des pays tiers et des groupes intérieurs. Conditions d’acceptation ou de refus d’une proposition.
7. Portée du renseignement et de l’information politique partagée au sein d’une équipe.
8. Sélection et gravité des événements rares.
9. Autorité de la session multijoueur, déconnexion, reprise, changement d’hôte et compatibilité des sauvegardes.
10. Unité de l’échéance, vitesses, cadence de simulation, distribution Windows et périmètre des services Steam.

Les arbitrages à trancher avant un prototype et les cas qui permettront de les éprouver figurent dans [l’analyse des conséquences](docs/VISION-2.0-IMPACTS.md).

## 18. Portée de la version

Les décisions 2.0 prévalent sur les orientations antérieures en cas de contradiction. Les dispositions compatibles de la version 1.0 et des études spécialisées continuent à documenter la conception détaillée. Le cahier des charges décrit le jeu visé. L’état livré et les travaux en revue sont consignés séparément. [Cahier des charges 1.0 intégral](docs/archive/GAME_DESIGN-1.0.md) · [État du prototype](STATUS.md)
