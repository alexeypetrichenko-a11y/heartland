# HEARTLAND · Atlas stratégique

Prototype isolé du 14 décembre 2026 pour la revue UI/UX 2.0. Base [324650a après la PR 53](https://github.com/alexeypetrichenko-a11y/heartland/tree/324650a841dfa3945e1b24b66ae3659d78edb7df). Références [vision du 7 décembre](https://github.com/alexeypetrichenko-a11y/heartland/blob/f76284de81cf0dbf82db84a865d7be44bb37d1f2/GAME_DESIGN.md), [analyse des conséquences](https://github.com/alexeypetrichenko-a11y/heartland/blob/f76284de81cf0dbf82db84a865d7be44bb37d1f2/docs/VISION-2.0-IMPACTS.md) et [cadre J0](https://github.com/alexeypetrichenko-a11y/heartland/issues/59).

Cette proposition ne vaut ni validation de J0 ni lancement de J1. Le jeu par défaut, le déploiement GitHub Pages et les règles de simulation restent inchangés. Le prototype possède son propre point d’entrée. [Résultats et protocole](TESTS.md) · [Comparaison des technologies Windows](WINDOWS.md) · [Sources cartographiques](data/NATURAL-EARTH.txt).

## Parcours en cinq minutes

1. **Nouvelle partie** ouvre le globe. Faites-le tourner, zoomez à la molette ou cherchez « France » avec la touche `/`. Choisissez un département. Le bouton de retour au choix des puissances conserve l’accès à l’atlas.
2. Choisissez **Alden**, **Belora** ou **Cyrin**. La partie démarre en pause. Le bouton du globe ramène à la vue mondiale. La cible recentre l’île fictive. Les dix couches de la barre inférieure conservent le cadrage.
3. Dans **Monde**, ouvrez **Revendications locales**. Comparez les quatre jauges de l’opinion publique et des élites. Lisez les cinq demandes et les trois réponses possibles. Cette crise est un exemple isolé. Les réponses affichent des conséquences qualitatives et ne modifient aucune donnée.
4. Cliquez sur un territoire, puis sur un deuxième avec **Maj**. Triez les comparaisons, suivez le groupe, puis retrouvez-le dans la fiche d’un territoire. Le suivi est une action d’interface collective. Le jeu n’expose pas de décret territorial collectif.
5. Ouvrez **Économie → Fiscalité** et préparez un taux. Faites une déclaration dans **Diplomatie**. Examinez les ordres. Le changement de semaine exécute les commandes du joueur et la résolution du moteur. Comparez la semaine suivante à la première dans **Économie → Production** puis exportez une sélection CSV.
6. **Armée → Partie** commande la division du joueur. **Exercice collectif** propose quatre formations supplémentaires fictives. Testez le rejet d’un groupe et la révision du brouillon. Seule la division du scénario jouable peut recevoir un ordre effectif.
7. Le nom **HEARTLAND** ramène au menu. **Reprendre** retrouve la partie de l’onglet. Démarrer une autre campagne demande confirmation. Recharger ou fermer l’onglet perd la session de démonstration. Aucune sauvegarde de la partie principale n’est lue ni écrite.

## Commandes

| Geste | Effet |
| --- | --- |
| Glisser, flèches | Déplacer le point de vue, nord en haut |
| Molette, + et − | Zoom centré sur le pointeur ou le centre |
| Début | Recentrer la campagne ou le globe |
| R puis deux clics | Mesurer un arc sur la sphère, rayon conventionnel de 6 371 km. Aucun calcul de durée ou d’itinéraire |
| Maj ou Ctrl et clic | Ajouter ou retirer dans une sélection |
| /, ?, Échap | Recherche, préférences, fermeture |
| F1 à F7 | Monde, Politique, Économie, Diplomatie, Armée, Logistique, Recherche |
| 1 à 9 puis 0, rangée supérieure | Choisir l’une des dix couches |
| Espace | Lecture ou pause. Les vitesses 1×, 2×, 4× programment un passage toutes les 8, 4, 2 secondes, hors traitement |
| Pas unique à droite de la vitesse | Résoudre une semaine et rester en pause |

Une édition des brouillons de campagne arrête la lecture. Un changement d’onglet mettant le document en arrière-plan, une alerte économique critique concernant le joueur ou un échec du règlement arrêtent également la lecture. Les valeurs d’horloge sont des réglages d’essai. Elles ne définissent pas le calendrier de campagne de J1.

## Ce que représentent les données

| Vue | Origine et limites |
| --- | --- |
| Globe | Registre de 258 entités, fonds mondiaux 177 puis 242 entités et six pays affinés. Les très petites entités peuvent être accessibles par recherche uniquement. Découpage de 556 unités administratives de niveaux variables en France, Allemagne, Italie, Pologne, Turquie et au Royaume-Uni. La convention cartographique de Natural Earth ne détermine aucun contrôle de jeu. |
| Île | Contours, rivières, ombrage, drapeaux et emplacement imaginaires. Leurs sept voisinages terrestres correspondent aux six régions de `createInitialState`. Aucun voisinage entre cette île et un pays réel. Les lumières de l’accueil sont décoratives. |
| Économie | Contrat ECON-05 et commandes préparées par `reviewFiscalDraft`. Population en millions, monnaie illustrative, montants hebdomadaires. Les rapports conservent au plus 156 observations. Les secteurs et territoires décrivent la production brute. Le contrat ne permet pas de leur attribuer une fraction de la variation du PIB. |
| Politique et contrôle | Stabilité, troubles, régime, privation, propriétaire légal, contrôleur et occupation viennent du moteur. Autorité politique et influence étrangère restent indisponibles. Jauges, revendications et seuils de coloration des deux cartes de soutien sont fictifs. Une chute de régime conserve la règle de défaite du prototype actuel. |
| Diplomatie et informations | T08, une commande par semaine. Les messages passent par le sélecteur de visibilité. Le journal garde au plus 250 notifications économiques, avec les niveaux de gravité du moteur et le texte anglais consultable. |
| Armée | Effectifs et résolution T07. Les pions montrent les formations du joueur. Le mode militaire indique les effectifs du scénario par région, sans implémenter un futur renseignement. Les arcs illustrent les ordres et les transitions entre états. L’exercice collectif, le ravitaillement et les jauges avancées sont séparés. Aucune simulation des flottes, escadrilles ou batailles continues n’a été ajoutée. |
| Logistique et recherche | Les traits relient les voisins. La carte colore la part des besoins essentiels non satisfaite, sans l’attribuer au transport. Le rapport donne les pénuries disponibles. La consultation des filières compare les sites industriels. Aucun trafic calculé par liaison, lancement de recherche ou budget de R&D. |

## Architecture et compilation

- `session.ts` assemble les entrées de la partie et appelle `advanceGameWeek`. En cas de rejet, l’interface garde l’état précédent et les brouillons. Le chargement de l’économie reste différé jusqu’à la sélection.
- `main.tsx` compose la navigation, la sélection, la cadence et les commandes. `Reports.tsx`, `External.tsx`, `Military.tsx`, `Territory.tsx` et `notices.ts` construisent les vues. Les exemples politiques sont dans `layers.ts` et `Territory.tsx`. Aucun transport multijoueur.
- `globe.ts` réemploie les fonctions de caméra et de projection géographique du jeu. `earth.ts` calcule l’intersection des rayons et de la sphère en WebGL 2. `software.ts` réalise la projection sur le processeur sans WebGL. Le passage au plan régional conserve les coordonnées. L’ombrage de la Terre ne fournit pas de hauteurs numériques. `cartography.ts` et `island.ts` séparent les données réelles du dessin imaginaire.
- La résolution de l’image est réduite pendant les gestes, puis restaurée. Les textes et les symboles sont dessinés séparément. Éco privilégie le débit. Standard vise un pixel par pixel CSS au repos. Haute utilise jusqu’à deux pixels par pixel CSS selon l’écran.
- `build.mjs` désactive la copie automatique du dossier public, vérifie les empreintes des 69 ressources autorisées puis copie la notice et l’inventaire. Les paquets de revue Europe et les données de scénario restreintes restent exclus. Utiliser une sortie propre pour chaque paquet de distribution.

Dans un espace cloud de développement sur cette branche, à la racine du dépôt avec les dépendances verrouillées du projet installées par `npm ci` et Node 24, exécuter les commandes suivantes.

```sh
npx --no-install tsc -p prototype/atlas
node --experimental-strip-types --test prototype/atlas/geometry.test.ts
node prototype/atlas/build.mjs
```

La sortie statique autonome est `prototype/atlas/dist/`. La servir en HTTP depuis sa propre racine. Le script `npm run build` d’origine continue de construire le jeu principal. Aucun service réseau payant, paquet d’exécution supplémentaire ou modification de la configuration du jeu n’est requis.
