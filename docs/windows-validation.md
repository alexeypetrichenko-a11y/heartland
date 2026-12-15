# Validation Windows de Heartland

[Heartland Windows](../.github/workflows/windows-pr.yml) réunit les contrôles des PR #55 et #57 dans une seule procédure. Ne pas installer en plus `windows-audit.yml` de la #55. Le workflow fonctionne sur des machines Windows hébergées par GitHub avec Node 24, des actions épinglées et un jeton de lecture. Il ne publie aucun artefact et ne déploie rien.

## Déclenchement

- **Automatique.** Une PR vers `main` lance les contrôles à l’ouverture, à la réouverture et à chaque nouveau push. La cible est le dernier commit de la branche proposée. Une nouvelle révision annule uniquement les exécutions précédentes de cette PR.
- **À la demande dans GitHub.** Une fois le workflow intégré à la branche par défaut, ouvrir Actions → Heartland Windows → Run workflow. Choisir `main` comme source du workflow. Renseigner `revision` avec le SHA complet à contrôler, ou laisser ce champ vide pour vérifier le commit de la référence sélectionnée au moment du lancement.
- **À la demande par branche.** Depuis GitHub, créer une branche dédiée à partir d’un commit de confiance contenant le workflow. Nommer la branche `heartland/windows/<sha>` où `<sha>` désigne la cible du test. Pour une nouvelle exécution si ce nom existe déjà, employer `heartland/windows/<libellé>/<sha>`. Le libellé accepte 1 à 48 lettres ASCII, chiffres, tirets et tirets bas. Ne pas déplacer de référence existante, modifier le YAML ou ouvrir de PR pour cette branche. Réutiliser la commande de relance GitHub pour un échec d’infrastructure si la révision reste identique.

Le SHA doit comporter exactement 40 caractères hexadécimaux minuscules. Une valeur fournie mais incorrecte arrête la procédure avant toute extraction du dépôt. Choisir une révision du dépôt accessible à GitHub Actions. Un auteur de branche ne doit jamais pouvoir fournir de commande à exécuter par un champ du formulaire.

## Lecture des résultats

Vérifier quatre résultats pour le même SHA et le même événement. Les contrôles de PR portent les noms `Windows / game`, `Windows / economy`, `Windows / adapter` et `Windows / browser`. Les contrôles ponctuels portent le préfixe `Windows audit /`. Seuls les contrôles de PR conviennent aux exigences de protection de branche.

Chaque résumé précise le SHA extrait et vérifié par Git (`tested`), la version du workflow (`workflow`) et le commit de l’événement (`event`). GitHub peut rattacher une exécution à une révision différente de la cible. Un audit ponctuel réussi ne valide pas automatiquement une PR et ne vaut jamais autorisation de fusion. Vérifier également l’absence de conflit avec la base courante. Une évolution de la base peut nécessiter un nouvel essai du résultat d’intégration.

| Contrôle | Critères |
| --- | --- |
| game | Installation verrouillée du jeu, tests du jeu, de l’interface et de la géographie. |
| economy | Installation autonome du moteur lorsque sa révision comporte le verrou, vérifications TypeScript, tests courants et longs. Les révisions historiques sans verrou utilisent les outils du jeu et signalent dans le résumé que l’installation autonome reste non vérifiée. |
| adapter | Diagnostic obligatoire des dix scénarios sur la version extraite. Un fichier absent ou une incompatibilité fait échouer le contrôle. |
| browser | TypeScript et build ordinaire, audit de la distribution, aperçu sur la boucle locale du runner, SAVE-01 et GAME-UX-01 dans Chromium. Les deux parcours renvoient chacun leur résultat. |

Un échec reste visible même si les autres contrôles passent. Consigner le lien du run, les SHA, le détail des erreurs, les tests ignorés et le motif de toute relance. Ne jamais ignorer une anomalie pour obtenir un résultat global favorable.

## Limites

Seul le build ordinaire est permis dans cette procédure. Les modes privés, les paquets géographiques sous licence, leur diffusion et les tests physiques restent exclus. Les huit simulations de référence de 156 semaines et leurs mesures font partie de la qualification de la version expérimentale et restent séparées de ces quatre contrôles. Les essais PC et mobiles automatisés utilisent des navigateurs sur le runner.
