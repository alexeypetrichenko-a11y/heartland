# Heartland 2.0 — Du prototype web à Windows

**Note de décision du 14 décembre 2026 · proposition technique**

Conserver une seule application web. Pour le premier essai Windows, je recommande Tauri 2 avec WebView2 Evergreen et un installateur capable de fonctionner sans réseau. Comparer ensuite avec Electron sur la même machine et le même scénario. Le choix reste ouvert jusqu’aux mesures. Cette étude ne livre ni installateur, ni service en ligne, ni intégration Steam.

## 1. Ce que le prototype peut reprendre

La [Vision 2.0](https://github.com/alexeypetrichenko-a11y/heartland/blob/f76284de81cf0dbf82db84a865d7be44bb37d1f2/GAME_DESIGN.md) privilégie Windows, le solo hors connexion et la continuité de la campagne. Son [analyse d’impact](https://github.com/alexeypetrichenko-a11y/heartland/blob/f76284de81cf0dbf82db84a865d7be44bb37d1f2/docs/VISION-2.0-IMPACTS.md) précède la fusion de la [PR 53](https://github.com/alexeypetrichenko-a11y/heartland/pull/53). La [révision 324650a](https://github.com/alexeypetrichenko-a11y/heartland/tree/324650a841dfa3945e1b24b66ae3659d78edb7df) contient désormais les travaux de couplage économique et militaire. Les essais Windows de cette PR concernent le code de l’époque. La fluidité de la nouvelle carte et la distribution d’une application restent à vérifier séparément.

| Limite proposée | Responsabilité | Vérification |
| --- | --- | --- |
| Interface web | Afficher les vues autorisées et leur provenance, recueillir les intentions, garder les filtres et la sélection. | Une valeur absente reste indisponible. Les exemples sont identifiés, y compris dans les exports. |
| Rendu de la carte | Projeter les identifiants géographiques et le relief, gérer la caméra et les couches. | Changer de couche ou reconstruire le contexte graphique conserve le cadrage et la sélection. |
| Session de jeu | Après autorisation, adapter les commandes validées et publier les résultats du règlement commun du jeu et de l’économie. | Un échec conserve intégralement le dernier état validé. La fréquence des images ne décide jamais de la progression. |
| Stockage | Conserver le format versionné et l’intégrité du point de reprise. Isoler l’interface de stockage du système hôte. | Recharger une copie après mise à jour, vérifier le règlement suivant et préserver l’original si la conversion échoue. |
| Réseau futur | Confier à une autorité de session l’ordre des commandes et les vues permises à chaque siège. | Une commande retransmise produit un seul effet. Les données confidentielles ne sont pas envoyées aux autres sièges. |
| Enveloppe Windows | Charger les fichiers web locaux, gérer la fenêtre, l’accès borné aux sauvegardes et, éventuellement, les services de plateforme. | Lancer et reprendre le solo sans réseau, sans jeton et sans dépendre de Steam. |

Le [code de référence](https://github.com/alexeypetrichenko-a11y/heartland/blob/324650a841dfa3945e1b24b66ae3659d78edb7df/src/game/economyBridge.ts) garde le règlement commun. Préserver les [contrats économiques](https://github.com/alexeypetrichenko-a11y/heartland/blob/324650a841dfa3945e1b24b66ae3659d78edb7df/economy-engine/INTEGRATION_API.md) et les contrôles de [SAVE-01](https://github.com/alexeypetrichenko-a11y/heartland/blob/324650a841dfa3945e1b24b66ae3659d78edb7df/docs/saves/SAVE-01.md). Si une semaine bloque l’interface, tester l’exécution du règlement dans un Web Worker, puis mesurer le coût des transferts de données. Le rendu peut interpoler les positions visibles entre deux résultats. Il ne valide aucun mouvement.

### Calendrier de raccordement

La [proposition du 7 décembre](https://github.com/alexeypetrichenko-a11y/heartland/blob/f76284de81cf0dbf82db84a865d7be44bb37d1f2/TASKS.md#L3-L16) et les missions GitHub consultées décrivent J0 à J5. Aucun critère J6 n’y est défini. Garder ce jalon ouvert jusqu’à identification de son texte de référence.

- [J0](https://github.com/alexeypetrichenko-a11y/heartland/issues/59) reste documentaire. L’essai UX autonome permet de tester les gestes. Une horloge de démonstration ou un exemple de territoire ne fixe aucune règle de campagne.
- [J1](https://github.com/alexeypetrichenko-a11y/heartland/issues/60) exige la validation de J0 et du premier lot. Tester ensuite l’égalité des états à date simulée identique avec deux vitesses, une pause et une reprise.
- [J2](https://github.com/alexeypetrichenko-a11y/heartland/issues/61) et [J3](https://github.com/alexeypetrichenko-a11y/heartland/issues/62) portent les crises et le monde. Garder distincts les quatre indicateurs politiques, la souveraineté, le contrôle d’une zone et le pouvoir de gouverner. Aucun seuil ni rapprochement géographique implicite.
- [J4](https://github.com/alexeypetrichenko-a11y/heartland/issues/63) porte le multijoueur et la reprise partagée. [J5](https://github.com/alexeypetrichenko-a11y/heartland/issues/64) prévoit la qualification Windows. L’accord de publication est distinct.

## 2. Rendu 3D à grande échelle

| Solution | Apport pour Heartland | Coût et limite |
| --- | --- | --- |
| [WebGL 2](https://registry.khronos.org/webgl/specs/latest/2.0/) | Premier choix pour le rendu accéléré. Maillage du globe, tuiles de relief et symboles dessinés par lots. [Prise en charge étendue](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext). | Vérifier la création effective du contexte et les limites de textures. Rétablir les ressources après une perte de contexte. |
| [WebGPU](https://www.w3.org/TR/webgpu/) | Candidat si le profilage montre un coût de préparation trop élevé pour les symboles et les tuiles. Tester le filtrage des objets visibles sur le processeur graphique. | Deuxième jeu de programmes graphiques à maintenir. [Contexte sécurisé et disponibilité variable](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API). Prévoir [l’absence d’adaptateur](https://developer.mozilla.org/en-US/docs/Web/API/GPU/requestAdapter) et la [perte du périphérique](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost). |

Partager la caméra, les coordonnées, le choix des tuiles et la sélection entre les rendus. À faible zoom, regrouper les marqueurs. À l’approche d’un territoire, charger ses détails selon leur taille à l’écran. Limiter la résolution interne de la carte indépendamment du texte. Lorsque l’accélération manque, garder une carte simplifiée navigable et l’accès aux rapports. Un changement de qualité ne doit jamais masquer une alerte ou une sélection.

Le choix d’une API standard laisse à vérifier séparément les licences des bibliothèques, programmes graphiques, fontes, textures et données effectivement embarqués.

## 3. Enveloppes Windows

| Critère | Tauri 2 | Electron |
| --- | --- | --- |
| Moteur web | [WebView2](https://v2.tauri.app/reference/webview-versions/) partagé en mode Evergreen. Mises à jour automatiques, version susceptible de varier selon la machine. | [Chromium et Node.js embarqués](https://www.electronjs.org/docs/latest/tutorial/security). Version de rendu fixée pour chaque livraison. |
| Hors ligne | Inclure [offlineInstaller](https://v2.tauri.app/distribute/windows-installer/) pour une machine sans WebView2. L’option de [version fixe](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) augmente la taille et transfère la responsabilité des correctifs à l’équipe. | Les composants web sont livrés avec l’application. Mesurer le poids du paquet complet et des mises à jour. |
| Maintenance | Ajouter une petite couche Rust et borner les [permissions de chaque fenêtre](https://v2.tauri.app/security/capabilities/). Tester aussi après une mise à jour de WebView2. | Conserver la chaîne JavaScript. Isoler le processus de rendu, désactiver son accès direct à Node, limiter les messages autorisés et suivre les [versions prises en charge](https://www.electronjs.org/docs/latest/tutorial/electron-timelines). |
| Licences | [Tauri, MIT ou Apache-2.0](https://github.com/tauri-apps/tauri). Vérifier aussi les conditions de redistribution de Microsoft et les composants intégrés. | [Electron, MIT](https://github.com/electron/electron). Inventorier et conserver également les notices des composants tiers livrés. |

**Critère de choix.** Privilégier Tauri si les essais sur plusieurs versions de WebView2 restent stables et si son coût de maintenance convient à l’équipe. Préférer Electron si les divergences du moteur système compromettent la fiabilité et si le paquet complet est acceptable. Aucune supériorité de fluidité ou de mémoire n’est présumée.

## 4. Essais avant décision

1. Compiler les mêmes sources web pour les deux enveloppes. Garder la base Pages `/heartland/` du [build existant](https://github.com/alexeypetrichenko-a11y/heartland/blob/324650a841dfa3945e1b24b66ae3659d78edb7df/vite.config.ts) et isoler la résolution des ressources locales du futur paquet Windows. Contrôler le contenu produit et refuser tout paquet géographique privé, y compris dans les cartes de sources et archives.
2. Sur un PC Windows propre à désigner, noter modèle du processeur, carte graphique, pilote, mémoire, version du moteur web et échelle d’affichage. Tester 1366 × 768, 1920 × 1080 et 2560 × 1440, puis 100 %, 125 % et 150 %. Vérifier clavier, souris, haute densité de pixels, perte de focus et reprise.
3. Rejouer la même séquence de rotation, zoom, sélection collective, changements de couche et ouverture d’un rapport pendant le règlement. Séparer démarrage à froid et à chaud, durée médiane et 95e centile des images, latence clic-affichage, mémoire de tous les processus, durée du règlement et temps de reprise. Comparer aux mesures du navigateur sur la même machine.
4. Installer sans réseau, sauvegarder, redémarrer, mettre à jour et reprendre. Tester une interruption d’écriture et une sauvegarde antérieure. À J4, ajouter la reconnexion d’un autre participant. Aucun résultat de navigateur virtualisé ne suffit pour valider ces essais Windows.

**Distribution gratuite.** Valve indique [100 USD de frais Steam Direct par application](https://partner.steamgames.com/doc/gettingstarted/appfee), ou l’équivalent local, récupérables sous conditions après 1 000 USD de recettes brutes ajustées. Pour un jeu sans recettes, prévoir ce coût sans compter sur sa récupération. Le [SDK Steamworks](https://partner.steamgames.com/doc/sdk) est requis pour déposer le contenu. Les autres intégrations sont facultatives. Aucune dépense ni publication n’est engagée.
