# Heartland — GAME VISION 2.0

Cette synthèse réunit la vision approuvée et les cinq arbitrages consignés dans les [contrats J0](ROADMAP-2.0.md). Elle prévaut pour la conception 2.0 sur le cadrage du 7 décembre et les références 1.0. Les fonctionnalités décrites sont des objectifs. Voir [l’état du dépôt](../../STATUS.md) pour les réalisations et [le chantier interface](UI-UX-2.0-3D.md) pour le prototype.

## 1. Intention

Dans ce jeu de grande stratégie contemporaine, le joueur étend sa puissance et préserve la cohésion des territoires qu’il gouverne. L’économie, la capacité militaire et diplomatique et la légitimité intérieure agissent les unes sur les autres. Une décision doit rester simple à prendre et ses conséquences intelligibles, même lorsque la simulation est complexe.

## 2. Plateforme et campagnes

Priorité au PC Windows. Une base web commune doit permettre une application autonome, avec objectif de distribution gratuite sur Steam après qualification et autorisation. Préserver le prototype et ses contrôles existants. Viser un solo hors connexion face à une IA autonome et des campagnes privées entre amis, sauvegardables et reprenables dans les deux modes. L’hôte configure la partie, le chacun pour soi ou les équipes, leur nombre et leur composition avant le départ. Préparer le réseau dès J1 tout en gardant un solo complet.

## 3. Monde et autorité

L’Union européenne, les États-Unis, la Chine et la Russie sont les quatre puissances jouables de la première version. Conserver leurs différences économiques, militaires, démographiques et géographiques. Trois échelles se complètent.

| Échelle | Rôle |
| --- | --- |
| Puissance centrale | Autorité politique, défense, diplomatie, monnaie |
| Territoire constitutif | Administration et économie locales, par exemple un pays de l’UE, un État fédéré américain, une province chinoise ou une subdivision russe |
| Province militaire | Déplacements, combats, circulation des ressources et suivi du contrôle administratif et économique local en cas d’insurrection |

Les autres pays restent souverains, gouvernés par l’IA, libres de rejoindre ou quitter une alliance. L’influence, l’occupation et l’autorité politique sont distinctes. Un allié extérieur garde ses commandes. Préserver les scénarios existants séparément du monde à quatre puissances.

## 4. Horloge et ordres

Le joueur solo ou l’hôte choisit un jour simulé en 8, 4, 2, 1 ou 0,5 seconde. Le militaire se calcule chaque jour et l’économie tous les sept jours. Toute journée due est traitée intégralement, même si la simulation prend du retard. À date simulée et entrées égales, la vitesse n’influence aucun résultat.

Une pause automatique configurable est active par défaut pour une déclaration de guerre, un soulèvement ou un ultimatum, une crise économique majeure et l’encerclement d’une division. En multijoueur, toute pause de jeu exige la majorité absolue des joueurs. La partie ralentit automatiquement à V1 pendant les 20 secondes du scrutin de pause. Un refus rétablit la vitesse précédente. Le [contrat J0.2](J0-CONTRATS-J1.md) décrit le vote, les interruptions et la reprise.

Les ordres sont modifiables et annulables avant leur exécution, y compris en pause. L’échéance ordinaire est le prochain jour militaire ou la prochaine clôture économique. Seules les décisions essentielles peuvent être programmées pour une date ou une condition simple. Revérifier les droits et la faisabilité à l’échéance. Un refus est motivé et définitif, sans nouvel essai automatique.

Prévoir des sauvegardes manuelles, une sauvegarde après chaque clôture économique avec conservation des cinq dernières automatiques et une récupération distincte après interruption. Chaque rapport mensuel reste accessible dans Économie et déclenche une notification discrète. Sa consultation n’engendre aucun règlement.

## 5. Finances hybrides

Chaque territoire conserve PIB, budget, impôts, dépenses, dette, capacités industrielles, population et caractéristiques sociales. Les comptes consolidés éliminent les transferts internes et ne comptent chaque recette, dépense ou dette qu’une fois. Le joueur décide manuellement des transferts entre le centre et les territoires. Aucune redistribution automatique obligatoire. La gestion locale peut être déléguée à l’IA et reprise à tout moment. Une politique peut viser un territoire ou une sélection.

- Les impôts sur les revenus des ménages, les bénéfices des entreprises et la consommation peuvent varier par territoire. Les modifications portent sur l’avenir.
- Répartir le budget global entre défense, santé, éducation, protection sociale, infrastructures, recherche, administration et sécurité intérieure.
- Chaque grande puissance a sa monnaie et sa banque centrale. Le moteur organise les emprunts selon les conditions économiques et financières. Le joueur autorise ou suspend les nouveaux emprunts et le financement monétaire de l’État, fixe le taux directeur et peut rembourser volontairement. Intégrer inflation, risque de défaut et conséquences de l’endettement.
- À l’indépendance, le territoire conserve ses actifs et ses dettes. **G2.** Tous les actifs physiques centraux présents sur le territoire à l’instant de son indépendance passent au nouvel État sans compensation financière. Le centre conserve intégralement ses actifs financiers et sa dette, ainsi que ses actifs physiques hors du territoire. Le nouvel État conserve la monnaie antérieure ou crée sa monnaie et sa banque centrale. Les dettes existantes restent libellées dans leur devise d’origine.

## 6. Production, commerce et recherche

Secteurs public et privé coexistent. Nationaliser ou privatiser par secteur et territoire. Les entreprises privées investissent selon la conjoncture. L’État peut financer une capacité stratégique même peu rentable. Le joueur choisit territoire, secteur et montant. Le moteur détermine besoins, calendrier de construction, capacités et conséquences.

Prix, disponibilités et infrastructures orientent les échanges automatiques. Le joueur agit par droits de douane, restrictions, sanctions, embargos et accords. La recherche combine budget et priorités stratégiques, avec un accès simple aux effets sur la productivité et la modernisation. Les domaines envisagés incluent l’industrie, l’énergie, l’informatique, l’espace et les branches militaires.

## 7. Politique intérieure et survie

Pour chaque territoire, suivre séparément le contentement de la population, son soutien au dirigeant, le contentement des élites et leur soutien au dirigeant. La satisfaction à l’égard des conditions de vie diffère de la reconnaissance de l’autorité. Les intérêts des deux groupes divergent souvent et peuvent s’opposer. Des revendications identiques restent occasionnelles. Les choix économiques, fiscaux, budgétaires et militaires les affectent différemment.

La crise progresse de la stabilité au mécontentement, à la contestation, à l’ultimatum puis au soulèvement, avec avertissements. Le groupe présente cinq revendications adaptées. Le dirigeant peut intervenir militairement, accepter la sécession ou concéder les cinq demandes. Suivre réellement chaque engagement et ses effets politiques, économiques et militaires.

**G1.** Pendant une insurrection, le contrôle administratif et économique évolue progressivement, province par province. Chaque changement prend effet à sa date. Un basculement local ne transfère pas la propriété des actifs centraux. Une sécession passe par un statut temporaire contesté jusqu’à résolution politique ou militaire. L’ancien centre perd le contrôle direct du territoire devenu indépendant. Aucun territoire n’est fidèle par principe. Le dirigeant n’a plus d’origine géographique à choisir. Un seul territoire fidèle sous son autorité lui permet de se reconstruire. Seule la perte définitive du dernier entraîne sa défaite.

## 8. Diplomatie et influence

Deux relations indépendantes par paire de pays. Sur le plan militaire, allié, neutre ou ennemi. Sur le plan commercial, allié commercial, neutre ou ennemi commercial. Un partenaire commercial n’a aucune obligation d’alliance militaire. Chaque puissance peut chercher à étendre son influence. L’IA défend ses intérêts et peut refuser une offre. Réserver la diplomatie plus élaborée aux développements ultérieurs.

## 9. Forces terrestres

Conserver la division normale standardisée de 25 000 équivalents de personnel et prévoir de rares divisions d’élite. Limiter la personnalisation. Séparer pertes humaines et pertes de matériel. Préserver dans le modèle les catégories d’équipements prévues, dont armes légères, chars, véhicules blindés d’infanterie, artillerie, véhicules logistiques, défense antiaérienne et munitions.

La simulation quotidienne tient compte des effectifs, équipements disponibles, organisation, moral, fatigue, largeur de combat, terrain, relief, ravitaillement et retranchement progressif. Le nombre seul ne détermine pas l’issue. Conserver des commandes simples et des résultats explicables.

## 10. Logistique

Le réseau automatique combine routes, voies ferrées, ports, convois, dépôts et stocks locaux. Étudier une capacité aérienne limitée. Le réseau transporte carburant, munitions, autres ressources, équipements et renforts. Le joueur gère infrastructures et priorités. Les capacités et interruptions comptent réellement. Une formation isolée consomme ses réserves puis perd progressivement en efficacité. Dès la première version, une île dépend des stocks locaux et du trafic maritime effectif par ses ports, sans connexion terrestre artificielle ni exception de nationalité.

## 11. Aviation et marine

Ces deux domaines détaillés restent des objectifs de développement. Préserver dès la conception les interfaces nécessaires. Leur exécution détaillée vient après la première version jouable.

- Escadrilles avec missions de supériorité aérienne, interception, appui rapproché, bombardement stratégique, reconnaissance et transport.
- Flottes avec contrôle maritime, blocus, protection des convois, lutte anti-sous-marine, appui terrestre et opérations amphibies.
- Le joueur assigne les missions. Le moteur gère automatiquement exécution, consommations et pertes. Les capacités des bases aériennes et navales sont limitées.

## 12. Durée et victoire

Durée illimitée par défaut en solo et en multijoueur. Avant le départ, l’hôte peut fixer un plafond en temps simulé ou en temps réel effectif, hors pauses et interruptions. En multijoueur, la dernière puissance ou équipe en lice remporte la victoire naturelle. À l’échéance facultative, s’il reste plusieurs adversaires, classer selon l’hégémonie en combinant influence internationale, puissance économique, puissance militaire et cohésion intérieure. Un seul verdict. Aucun effondrement artificiel pour raccourcir la campagne.

## 13. Interface PC

Conserver la carte mondiale interactive à l’écran et les sections World, Politics, Economy, Diplomacy, Military, Logistics et Research. Faire ressortir état, évolution, causes, conséquences et décisions possibles. Offrir tri, filtres, comparaisons, graphiques historiques, alertes hiérarchisées et décomposition à la demande. Les rapports mensuels éclairent PIB, inflation, emploi, dette, production et commerce. Appliquer le même niveau de lisibilité aux autres domaines. Chaque explication doit être étayée par le moteur. Voir [UI/UX 2.0 & 3D EXPERIENCE](UI-UX-2.0-3D.md).

## 14. Continuité et limites

Conserver le moteur économique, `strategic-land-v2`, le recrutement et la reconstitution MIL-00R, les équipements physiques, les règlements atomiques et la reprise déterministe. Maintenir les anciens lecteurs de sauvegardes sans inventer d’historique, le globe, les identifiants géographiques, les scénarios validés, les paquets immuables, les tests, les seuils et les références de simulation. #53 est intégrée au socle public. Cela n’autorise aucune diffusion de données privées ou restreintes, de données européennes ni de nouveaux paquets. Une distribution gratuite reste soumise aux licences.

Les seuils et délais politiques, les paramètres d’élite, les pondérations et la normalisation du score relèvent du calibrage de leurs jalons. Les fixer et les tester avant livraison des fonctions correspondantes. Les cinq décisions de principe de J0 restent acquises.
