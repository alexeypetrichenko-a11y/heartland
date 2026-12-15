# Protéger main avant tout pilote autonome

**État de la proposition.** Le [fichier de configuration](main.ruleset.json) est désactivé. Son dépôt dans Git, la revue ou la fusion de cette PR n’installe aucune règle. L’équipe conserve la décision d’appliquer la protection, puis une décision séparée sur l’agent. Aucun changement de réglage ne fait partie de cette PR.

## Ce que l’on sait

Après la fusion de #57, `main` est à `d544050c5ce48d17c6f0795fb9407f7d9cf67bee`. La branche est signalée sans protection, aucun ruleset n’est visible et la fusion automatique est désactivée. Le détail administratif de la protection classique est inaccessible au connecteur (HTTP 403). Un administrateur doit confirmer les réglages au moment de la décision.

Le [workflow Windows sur main](https://github.com/alexeypetrichenko-a11y/heartland/blob/d544050c5ce48d17c6f0795fb9407f7d9cf67bee/.github/workflows/windows-pr.yml) a publié les [quatre contrôles automatiques](https://github.com/alexeypetrichenko-a11y/heartland/actions/runs/49641375460) sur la tête `b36bd5ea1a5b6330749de0eadb07661d030ce2b3` de #58. GitHub renvoie l’application 15368 et quatre succès. Les contrôles ponctuels utilisent des noms différents.

| Contrôles | Décision proposée |
| --- | --- |
| `Windows / game`, `Windows / economy`, `Windows / adapter`, `Windows / browser` | Imposer ces quatre noms exacts émis par GitHub Actions, application 15368 observée sur la PR. |
| `Windows audit / …` | Exclure des exigences. Le SHA contrôlé lors d’un audit ponctuel peut être différent de celui de l’événement. |
| Tests de la file #58 | Les conserver pour les modifications concernées. Ils sont filtrés par chemins et pourraient rester en attente sur une PR sans rapport. |
| Déploiement Pages | Conserver son déclenchement distinct. Il intervient après l’intégration. |

## Conditions avant activation

1. Vérifier de nouveau les noms et la provenance sur une PR à jour. Pour l’audit à la demande, le [guide Windows](../windows-validation.md) décrit le formulaire et le chemin de secours par branche. Vérifier le formulaire séparément. Un audit ponctuel ne satisfait aucune exigence de PR.
2. Examiner les PR ouvertes sous l’identité du propriétaire. GitHub interdit à leur auteur de les approuver lui-même. Confirmer un deuxième réviseur indépendant habilité avant d’imposer cette règle, ou régler ces PR par décision humaine avant la bascule. Ne jamais utiliser un compte automatisé pour fournir l’accord manquant. Ne pas assouplir les protections pour permettre un démarrage.
3. Vérifier les droits des collaborateurs et applications, la configuration classique, les règles héritées, la liste des exceptions et le maintien de la fusion automatique désactivée. Si les droits d’inspection sont insuffisants, suspendre la bascule. Garder la file et le service d’écriture hors tension.
4. Tester la configuration sur un dépôt de qualification isolé autorisé avant tout changement réel. Vérifier un refus de push direct, de push forcé et de suppression sur la branche témoin. Ne jamais effectuer ces essais destructifs sur le véritable `main`.

## Revue indépendante sans auto-approbation

- **Avis technique dès maintenant.** Le responsable de développement ChatGPT désigné, distinct de l’auteur du changement, examine le diff, les tests et les risques. Il consigne le numéro, la base, le SHA complet de tête, les preuves et son verdict. Toute mise à jour impose une nouvelle revue. Pour un travail d’Astra, ne pas demander au même auteur de le certifier. L’avis technique requis par [AGENTS.md](../../AGENTS.md) et l’approbation GitHub sont deux contrôles distincts.
- **PR existantes sous le compte du propriétaire.** Demander à un autre humain de confiance avec droit d’écriture ou d’administration, distinct de l’auteur et du dernier contributeur ayant poussé, de vérifier puis d’approuver dans GitHub. Aucun second compte habilité n’a été confirmé. Les [droits d’un collaborateur sur un dépôt personnel](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository) permettent aussi des écritures. Toute invitation exige une décision du propriétaire. Si personne n’est disponible, régler humainement les PR antérieures après avis technique avant la bascule et démontrer la solution suivante sur témoin.
- **Futures PR.** Une GitHub App dédiée, si elle est autorisée, crée la PR et pousse toutes ses révisions sous sa propre identité. Après revue technique indépendante du dernier SHA, le propriétaire peut alors effectuer la revue formelle et décider lui-même de fusionner. S’il intervient comme auteur ou dernier pousseur, recourir à un autre humain habilité. Aucun jeton du propriétaire confié à l’exécutant, aucune approbation par robot.
- **Essai de bout en bout.** Conserver les identifiants de l’auteur, du dernier pousseur et de l’approbateur ainsi que le SHA examiné. Sur une PR témoin, vérifier dans GitHub que la revue compte réellement, que la poussée suivante annule l’accord et qu’un nouvel avis indépendant est requis. Sans preuve, suspendre l’activation.

## Mise en place par l’administrateur après décision explicite

- Relire le [schéma GitHub de création d’un ruleset](https://docs.github.com/en/rest/repos/rules#create-a-repository-ruleset). Pour un premier enregistrement, utiliser le corps JSON fourni, avec `enforcement` à `disabled`, via l’API administrateur du dépôt, ou reporter les valeurs dans **Settings → Rules → Rulesets**. Rechercher une règle existante du même nom avant toute création.
- Vérifier que la seule cible est `refs/heads/main`, sans exception ni dérogation. Refuser suppression et réécriture de l’historique. Exiger une PR à jour avec une approbation indépendante du dernier changement, la révocation des accords périmés et la résolution de tous les fils de revue. Garder les méthodes de fusion existantes.
- Rendre obligatoires les quatre contrôles du tableau en vérifiant leur source. Ne pas ajouter la règle générale `update` sans dérogation, qui empêcherait aussi les mises à jour légitimes.
- Après accord du propriétaire et vérification des prérequis, passer cette règle à `active` dans GitHub. Relire le détail de la règle et les règles actives de `main` avec des droits administratifs. Une liste d’exceptions masquée ne prouve pas qu’elle est vide. Enregistrer l’identifiant, la version, l’heure, l’auteur de la décision et les quatre noms observés.
- Confirmer sur une PR témoin sans la fusionner qu’une revue absente, un contrôle en échec et une branche en retard bloquent la fusion. Confirmer qu’un nouveau commit invalide l’ancien accord et que seul l’état attendu lève les blocages. Ne déclarer la protection effective qu’après ces vérifications.

## Pilote distant et budget

Appliquer le [protocole de #58](https://github.com/alexeypetrichenko-a11y/heartland/blob/b36bd5ea1a5b6330749de0eadb07661d030ce2b3/docs/mission-queue-activation.md) après une autorisation séparée. Le premier essai proposé ci-dessous est volontairement plus limité que les plafonds journaliers généraux de ce guide. Il ne valide aucun jalon produit.

- Utiliser une GitHub App réservée à ce dépôt. Le compte bot qui signe les commandes de file doit fournir son propre identifiant utilisateur numérique. Il doit être distinct des humains, de l’identifiant d’installation et de 15368. L’App ouvre les PR et pousse les révisions. Le propriétaire conserve les décisions de revue et de fusion.
- Un service de confiance garde les jetons temporaires hors de l’agent et des tests. Il n’autorise que les écritures prévues par la mission, sur sa branche, sa PR en brouillon et son journal. Il refuse les approbations, les fusions, les changements de permissions, les modifications de workflows et les suppressions. Le droit d’écriture du contenu permet aussi d’appeler l’[API de fusion](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request). Un ruleset seul ne garantit donc pas que le dernier clic soit humain.
- Commencer par une simulation en lecture seule. Pour un essai d’écriture autorisé, limiter le premier passage à une mission documentaire approuvée, une seule exécution manuelle de 30 minutes maximum, une PR en brouillon, une campagne de vérification de 60 minutes-machine cumulées maximum et aucune relance automatique. Dépense additionnelle maximale de 0 €. Limiter l’IA à 1 % des crédits inclus encore disponibles au départ, arrondi à l’unité inférieure, et à 20 000 jetons au total dont 4 000 en sortie. Un compteur partagé durable doit réserver le maximum avant chaque action. La première limite atteinte arrête le travail. Sans solde positif mesurable ni capacité d’interrompre à temps, garder le pilote désactivé. Tout prix, quota ou solde inconnu interdit le lancement.
- La fenêtre de 24 h et les baux de 2 h de la file sont des maxima techniques. Le superviseur doit appliquer les plafonds plus courts du pilote, compteurs compris pour les jobs en parallèle et après panne. Cette PR ne fournit pas ce superviseur. La file ne facture rien par elle-même et ne doit pas servir de limiteur financier.
- Un déclencheur futur, limité à la notification d’une mission éligible, ne sera raccordé qu’après validation de l’essai et nouvelle décision explicite. À chaque réveil, relire la mission, son empreinte approuvée, ses dépendances, le budget, la protection de branche, le bail et l’arrêt d’urgence. Aucun travail sans mission, aucune répétition d’un échec sans décision.
- En cas d’arrêt humain, de conflit d’identité, de quota atteint, de perte du bail, de fuite possible ou d’indisponibilité des contrôles, interrompre les jobs, suspendre l’accès d’écriture, révoquer les jetons et désactiver la file. Conserver les preuves sans données privées. La reprise exige un nouvel accord. Ne jamais désactiver la protection de la branche pour relancer l’agent.

## Séparation des chantiers

La file 2.0 suit les contrats [J0](https://github.com/alexeypetrichenko-a11y/heartland/issues/59), l’horloge et la reprise [J1](https://github.com/alexeypetrichenko-a11y/heartland/issues/60), les territoires et les comptes [J2](https://github.com/alexeypetrichenko-a11y/heartland/issues/61), la terre et la logistique [J3](https://github.com/alexeypetrichenko-a11y/heartland/issues/62), le solo [J4](https://github.com/alexeypetrichenko-a11y/heartland/issues/63), le réseau privé [J5](https://github.com/alexeypetrichenko-a11y/heartland/issues/64), puis Windows et la décision Steam [J6](https://github.com/alexeypetrichenko-a11y/heartland/issues/67). L’[interface 3D d’Astra](https://github.com/alexeypetrichenko-a11y/heartland/issues/68) avance séparément en prototype. Les travaux humains autorisés ne dépendent pas du lancement d’un agent.

Les cinq arbitrages de conception sont acquis. La validation définitive des contrats de J0 et la décision de démarrer le premier lot de J1 restent distinctes. Si la file est utilisée, elle demande aussi la preuve de fusion humaine du livrable précédent. Ni une CI verte, ni l’ajout d’une fiche, ni l’activation de la file ne valide un jalon.

## Références GitHub

[Contrôles obligatoires et filtres de chemins](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) · [Revues obligatoires](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) · [Protection des branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) · [Coûts GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
