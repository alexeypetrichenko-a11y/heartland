# Protéger main avant tout pilote autonome

**État de la proposition.** Le [fichier de configuration](main.ruleset.json) est désactivé. Son dépôt dans Git, la revue ou la fusion de cette PR n’installe aucune règle. L’équipe conserve la décision d’appliquer la protection, puis une décision séparée sur l’agent. Aucun changement de réglage ne fait partie de cette PR.

## Ce que l’on sait

Après #53, `main` est à `324650a841dfa3945e1b24b66ae3659d78edb7df`. GitHub renvoie `protected: false`, zéro ensemble de règles et la fusion automatique désactivée. Le connecteur ne peut pas consulter le détail administratif de la protection classique (HTTP 403). Un administrateur doit donc contrôler l’état réel dans les réglages au moment de la décision.

La [qualification de #57](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/49388979495) a produit quatre contrôles distincts et réussis sur la tête `a8f83da51c18954e043c5188e661250983085dba`. L’[audit ponctuel de main](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/49388985476) a également réussi. Ces deux types d’exécutions n’ont pas le même rôle.

| Contrôles | Décision proposée |
| --- | --- |
| `Windows / game`, `Windows / economy`, `Windows / adapter`, `Windows / browser` | Imposer ces quatre noms exacts émis par GitHub Actions, application 15368 observée sur la PR. |
| `Windows audit / …` | Exclure des exigences. Le SHA contrôlé lors d’un audit ponctuel peut être différent de celui de l’événement. |
| Tests de la file #58 | Les conserver pour les modifications concernées. Ils sont filtrés par chemins et pourraient rester en attente sur une PR sans rapport. |
| Déploiement Pages | Conserver son déclenchement distinct. Il intervient après l’intégration. |

## Conditions avant activation

1. Obtenir la décision du propriétaire sur #57. Vérifier la présence de `.github/workflows/windows-pr.yml` sur la branche par défaut, puis tester le formulaire manuel et les quatre résultats automatiques sur une PR témoin à jour. Une exécution manuelle ne remplace aucun contrôle de PR.
2. Examiner les PR ouvertes sous l’identité du propriétaire. GitHub interdit à leur auteur de les approuver lui-même. Confirmer un deuxième réviseur indépendant habilité avant d’imposer cette règle, ou régler ces PR par décision humaine avant la bascule. Ne jamais utiliser un compte automatisé pour fournir l’accord manquant. Ne pas assouplir les protections pour permettre un démarrage.
3. Vérifier les droits des collaborateurs et applications, la configuration classique, les règles héritées, la liste des exceptions et le maintien de la fusion automatique désactivée. Si les droits d’inspection sont insuffisants, suspendre la bascule. Garder la file et le service d’écriture hors tension.
4. Tester la configuration sur un dépôt de qualification isolé autorisé avant tout changement réel. Vérifier un refus de push direct, de push forcé et de suppression sur la branche témoin. Ne jamais effectuer ces essais destructifs sur le véritable `main`.

## Mise en place par l’administrateur après décision explicite

- Relire le [schéma GitHub de création d’un ruleset](https://docs.github.com/en/rest/repos/rules#create-a-repository-ruleset). Pour un premier enregistrement, utiliser le corps JSON fourni, avec `enforcement` à `disabled`, via l’API administrateur du dépôt, ou reporter les valeurs dans **Settings → Rules → Rulesets**. Rechercher une règle existante du même nom avant toute création.
- Vérifier que la seule cible est `refs/heads/main`, sans exception ni dérogation. Refuser suppression et réécriture de l’historique. Exiger une PR à jour avec une approbation indépendante du dernier changement, la révocation des accords périmés et la résolution de tous les fils de revue. Garder les méthodes de fusion existantes.
- Rendre obligatoires les quatre contrôles du tableau en vérifiant leur source. Ne pas ajouter la règle générale `update` sans dérogation, qui empêcherait aussi les mises à jour légitimes.
- Après accord du propriétaire et vérification des prérequis, passer cette règle à `active` dans GitHub. Relire le détail de la règle et les règles actives de `main` avec des droits administratifs. Une liste d’exceptions masquée ne prouve pas qu’elle est vide. Enregistrer l’identifiant, la version, l’heure, l’auteur de la décision et les quatre noms observés.
- Confirmer sur une PR témoin sans la fusionner qu’une revue absente, un contrôle en échec et une branche en retard bloquent la fusion. Confirmer qu’un nouveau commit invalide l’ancien accord et que seul l’état attendu lève les blocages. Ne déclarer la protection effective qu’après ces vérifications.

## Pilote distant et budget

Appliquer le [protocole de #58](https://github.com/alexeypetrichenko-a11y/heartland/blob/4b1d9afed2f6765b3e0080544bda1e476237c5bc/docs/mission-queue-activation.md) après une autorisation séparée. Le premier essai proposé ci-dessous est volontairement plus limité que les plafonds journaliers généraux de ce guide. Il ne valide aucun jalon produit.

- Utiliser une GitHub App réservée à ce dépôt. Le compte bot qui signe les commandes de file doit fournir son propre identifiant utilisateur numérique. Il doit être distinct des humains, de l’identifiant d’installation et de 15368. L’App ouvre les PR et pousse les révisions. Le propriétaire conserve les décisions de revue et de fusion.
- Un service de confiance garde les jetons temporaires hors de l’agent et des tests. Il n’autorise que les écritures prévues par la mission, sur sa branche, sa PR en brouillon et son journal. Il refuse les approbations, les fusions, les changements de permissions, les modifications de workflows et les suppressions. Le droit d’écriture du contenu permet aussi d’appeler l’[API de fusion](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request). Un ruleset seul ne garantit donc pas que le dernier clic soit humain.
- Commencer par une simulation en lecture seule. Pour un essai d’écriture autorisé, limiter le premier passage à une mission documentaire approuvée, une seule exécution manuelle de 30 minutes maximum, une PR en brouillon, une campagne de vérification de 60 minutes-machine cumulées maximum et aucune relance automatique. Dépense additionnelle maximale de 0 €. Ne pas lancer le pilote sans plafond chiffré de crédits IA déjà inclus, compteur partagé durable et réservation du coût maximal avant chaque action. Tout prix, quota ou solde inconnu interdit le lancement.
- La fenêtre de 24 h et les baux de 2 h de la file sont des maxima techniques. Le superviseur doit appliquer les plafonds plus courts du pilote, compteurs compris pour les jobs en parallèle et après panne. Cette PR ne fournit pas ce superviseur. La file ne facture rien par elle-même et ne doit pas servir de limiteur financier.
- Un déclencheur futur, limité à la notification d’une mission éligible, ne sera raccordé qu’après validation de l’essai et nouvelle décision explicite. À chaque réveil, relire la mission, son empreinte approuvée, ses dépendances, le budget, la protection de branche, le bail et l’arrêt d’urgence. Aucun travail sans mission, aucune répétition d’un échec sans décision.
- En cas d’arrêt humain, de conflit d’identité, de quota atteint, de perte du bail, de fuite possible ou d’indisponibilité des contrôles, interrompre les jobs, suspendre l’accès d’écriture, révoquer les jetons et désactiver la file. Conserver les preuves sans données privées. La reprise exige un nouvel accord. Ne jamais désactiver la protection de la branche pour relancer l’agent.

## Feuille de route

Les [étapes 0 à 5 de la proposition 2.0](https://github.com/alexeypetrichenko-a11y/heartland/blob/f76284de81cf0dbf82db84a865d7be44bb37d1f2/TASKS.md#L3-L16) sont préparées comme [J0](https://github.com/alexeypetrichenko-a11y/heartland/issues/59), [J1](https://github.com/alexeypetrichenko-a11y/heartland/issues/60), [J2](https://github.com/alexeypetrichenko-a11y/heartland/issues/61), [J3](https://github.com/alexeypetrichenko-a11y/heartland/issues/62), [J4](https://github.com/alexeypetrichenko-a11y/heartland/issues/63) et [J5](https://github.com/alexeypetrichenko-a11y/heartland/issues/64). Ces issues sont des propositions sans attribution ni ordre de démarrage. Chaque étape dépend de la précédente. J0 exige une décision documentaire explicite du propriétaire. Avant tout démarrage de J1, vérifier cette décision, la PR documentaire de J0 fusionnée par un humain habilité et une autorisation distincte pour le premier lot de J1. Le passage au vert des contrôles ne valide aucun de ces points.

## Références GitHub

[Contrôles obligatoires et filtres de chemins](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) · [Revues obligatoires](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) · [Protection des branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) · [Coûts GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
