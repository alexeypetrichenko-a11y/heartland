# Atlas 2.0 · Rapport de vérification du 14 décembre 2026

**Décision proposée** — poursuivre la revue ergonomique sur le web. Qualifier la fluidité sur une machine Windows de référence avant de figer le moteur graphique ou l’enveloppe. Les essais cloud ne valident pas les performances sur un PC de joueur.

## Résultats

Linux x64 dans le cloud, Node 24.24.0, Vite 7.3.7, Playwright 1.62.1, Chromium 141.0.7390.0. Dépendances d’exécution du projet existant. Les essais chargent le contenu du build via une interception locale des requêtes en mémoire. Aucun serveur externe ne fournit les données pendant le test.

| Contrôle | Résultat et portée |
| --- | --- |
| Socle principal avant ajout du prototype | Build React réussi, 271/271 tests du jeu, de la géographie et de l’interface. Suite économique standard 241/241. Les tests longs facultatifs sont hors périmètre. |
| Avertissement de compilation du socle | Vite conserve `strategicLand.ts` dans le même lot en raison d’imports à la fois statiques et dynamiques. Pas d’échec de compilation. |
| Prototype indépendant | TypeScript strict et build Vite réussis. Trois tests géométriques réussis, dont le passage de l’antiméridien et l’égalité exacte des voisinages avec T07. |
| Ressources | 69 fichiers Natural Earth de l’inventaire vérifiés par SHA-256. Les 76 fichiers du paquet web applicatif correspondent octet pour octet au build de revue du dépôt, soit 7 718 449 octets avant compression et métadonnées d’hébergement. Le trajet de base charge 5 026 149 octets de fichiers distincts. |
| WebGL 2 avec SwiftShader | Trois résolutions, dix modes distincts, même longitude, latitude et zoom lors des dix changements. Sept sections sans débordement du document, rotation effective, mesure en km, zoom à la molette, avance S1 → S2, retour au menu et reprise en S2. Aucun appel de dessin WebGL supplémentaire pendant les fenêtres de repos de 500 ms. |
| Rendu de secours sans WebGL | Même parcours S1 → S5 de Belora aux trois résolutions, aucune erreur observée. La sélection de deux territoires, la comparaison, les cinq demandes, les trois aperçus de réponse et le suivi ont été exercés. |
| Contrats et ordres | Un groupe fictif non admissible est refusé. Un brouillon fictif validé n’augmente pas le compteur de campagne. Tri, filtre, CSV et détail sectoriel testés. Un brouillon fiscal et un ordre diplomatique traités ensemble. Comparaison S3/S1 et reprise. En S5, l’occupation de Reed Coast déclenche le journal, la pause automatique et un lien vers la fiche concernée. |

## Temps mesurés

Un passage par résolution en qualité Standard, densité CSS 1. Le pilote utilisé par WebGL 2 est ANGLE avec Vulkan SwiftShader sur processeur. Les chiffres ci-dessous décrivent ce banc et incluent le coût de l’automatisation.

| Fenêtre | Globe, dessins/s | Globe, P95 en ms | Région, dessins/s | Région, P95 en ms | S1 → S2 en ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1366 × 768 | 20,5 | 69,2 | 11,8 | 98,6 | 146,4 |
| 1920 × 1080 | 16,2 | 100,0 | 12,3 | 114,1 | 119,0 |
| 2560 × 1440 | 11,3 | 125,7 | 9,4 | 142,1 | 160,0 |

- **Dessins/s** compte les intervalles entre rappels du navigateur contenant au moins un appel de dessin WebGL, divisés par la durée du geste. Ce compteur ne mesure pas directement les images présentées à l’écran. La rotation utilise 36 déplacements après amorçage et le déplacement régional 72.
- **P95** est le 95e centile des intervalles entre deux rappels `requestAnimationFrame` pendant le geste, y compris les intervalles où aucun dessin n’a été envoyé.
- **S1 → S2** va du clic sur le pas unique à deux rappels d’animation après la mise à jour du numéro de semaine. Ce temps comprend le traitement de l’interface. Il ne peut pas être comparé directement aux budgets de calcul du banc militaire sur 156 semaines.
- Les deux autres qualités ont également terminé le parcours à 1366 × 768. Le déplacement régional a donné 14,1 dessins/s en Éco et 11,1 en Haute. Le changement de qualité intervient après la première rotation. Les timings varient avec la charge. L’écran de densité 1 ne teste pas le suréchantillonnage des écrans haute densité.

La fluidité reste insuffisante sur cette configuration logicielle, particulièrement à 1440p. Le scénario de six régions ne permet pas de déduire le comportement de milliers de formations. La génération du relief fictif peut provoquer une attente à la première ouverture. La carte réelle utilise de l’ombrage, sans élévation métrique. Les découpages, les frontières simplifiées et les symboles graphiques demeurent des représentations.

## Reproduire sur la branche

Le [guide de compilation](README.md) produit `prototype/atlas/dist`. Le banc nécessite Playwright et Chromium dans l’environnement de test. Il n’ajoute aucune dépendance au jeu. Les variables facultatives `HEARTLAND_CHROMIUM` et `HEARTLAND_PLAYWRIGHT_MODULE` permettent de pointer vers des installations externes.

```sh
node prototype/atlas/benchmark.cjs prototype/atlas/dist /tmp/hl-gl
HEARTLAND_VIEWPORTS='[[1366,768],[1920,1080],[2560,1440]]' node prototype/atlas/journey.cjs prototype/atlas/dist /tmp/hl-software
HEARTLAND_VIEWPORTS='[[1366,768]]' HEARTLAND_QUALITY=low node prototype/atlas/benchmark.cjs prototype/atlas/dist /tmp/hl-low
HEARTLAND_VIEWPORTS='[[1366,768]]' HEARTLAND_QUALITY=high node prototype/atlas/benchmark.cjs prototype/atlas/dist /tmp/hl-high
```

[WebGL Standard](validation/standard.json) · [Éco](validation/low.json) · [Haute](validation/high.json) · [Parcours sans WebGL](validation/journey.json)

Les fichiers `*-frames.json` et `*-rotation.json` contiennent les séries de temps, le cumul des appels de dessin et celui des déplacements de souris. Les essais de compatibilité physique Windows, de durabilité des sauvegardes, de multijoueur et de charge mondiale restent à effectuer après les décisions de périmètre.
