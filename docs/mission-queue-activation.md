# Heartland — proposition d’activation du pilote distant

**Décision en attente.** Le [guide de la file](mission-queue.md) décrit les commandes.
Cette proposition ne crée ni compte, ni accès, ni service. La fusion de la PR
ne vaut accord ni pour activer la file, ni pour exécuter une mission. À défaut
d’autorisation explicite, garder le mode consultation.

## Ce qui existe et ce qui manque

| Élément | Portée réelle de la V1 |
| --- | --- |
| Planificateur | Lecture des issues, des commentaires et des PR. Aucun appel d’écriture. |
| Interrupteur | Sans `HEARTLAND_QUEUE_ENABLED=true`, date UTC valide et identifiants distincts, aucune sélection, aucun bail valable. Consultation manuelle possible. |
| Durées | Session de 24 h maximum. Bail de 2 h maximum limité par la fin de session. Trois expirations ou trois échecs de contrôle depuis le dernier accord bloquent la mission. |
| Concurrence | Un seul job de lecture simultané dans le groupe Actions. Une prise active empêche la sélection suivante. En cas de baux concurrents, la vérification refuse tout travail. Il faut un exécuteur qui respecte ce protocole. |
| Déclencheurs | Une fois activée sur dépôt public, la lecture réagit aux issues, aux commandes, aux push sur `main` et au réveil horaire. Le job est limité à 5 minutes. Un réveil sans mission ne publie aucun résumé. |
| Développement | Aucun exécuteur IA permanent n’est fourni. Le résumé ne crée ni branche ni PR. Aucun plafond de dépense ou de missions par jour n’est appliqué par ce script. |

Un futur pilote exige un **exécuteur cloud autorisé** et un mécanisme approuvé
pour lui transmettre le signal de disponibilité. Le signal ne doit contenir
qu’un identifiant. Le service doit relire GitHub, la configuration et le budget
avant la prise, puis vérifier le bail avant chaque action. Ne jamais exécuter
du texte d’issue en tant que commande. Interdire la programmation autonome de
nouveaux déclencheurs. Sans ces garanties, arrêter au bilan en lecture seule.

## Identités et séparation des droits

- **Équipe humaine.** Le propriétaire contrôle les réglages, l’activation et
  l’arrêt. Les approbateurs humains sont identifiés par leurs ID numériques
  GitHub. Seule l’équipe décide d’une fusion, après revue du dernier SHA.
- **Lecture.** Le workflow utilise uniquement `contents: read`, `issues: read` et
  `pull-requests: read`. Conserver cette séparation dans le superviseur cloud.
- **Exécution.** Préférer une GitHub App dédiée, installée uniquement sur
  Heartland, avec une identité distincte de tous les approbateurs. Interdire
  l’usage du compte personnel du propriétaire. Un intermédiaire de confiance
  garde les [jetons temporaires d’installation](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app)
  hors du modèle, des compilations et des tests. Autoriser seulement les
  commentaires du protocole, les commits sur `agent/mission-N`, la création et
  l’actualisation de la PR correspondante. Ces écritures nécessitent des droits
  distincts sur les issues, le contenu et les PR. Ne pas donner de jeton brut au
  programme qui développe. Refuser les autres opérations, y compris revue,
  fusion, suppression, administration, secrets, variables, workflows et Pages.

Le droit d’écriture du contenu permet aussi d’appeler [l’API de fusion](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request).
Une identité séparée ne suffit donc pas. Sur `main`, exiger une PR, au moins une
revue humaine indépendante du dernier changement, l’invalidation des accords
périmés et les contrôles requis qui s’exécutent sur chaque PR concernée.
Interdire les push directs, les push forcés et la suppression. Appliquer les
[protections de branche](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
aux administrateurs et exclure tout contournement par l’exécutant. Tester les
refus dans un environnement isolé sans toucher à `main`. Si l’identité, les
protections ou le filtrage des opérations ne peuvent être garantis, interdire
les écritures et laisser la file désactivée.

**Données.** Utiliser exclusivement des machines cloud éphémères isolées, sans
accès au PC, à ses disques, à ses sauvegardes ni à son réseau. Autoriser seulement
les sources du dépôt compatibles avec leur licence et les données synthétiques.
Ne jamais envoyer de géographie privée, secrets, pièces jointes personnelles
ou artefacts restreints au modèle, aux journaux, aux issues ou aux PR.

## Budget proposé pour le premier essai

Ces plafonds doivent être acceptés puis appliqués par le superviseur distant
avant l’essai. La V1 ne sait pas les faire respecter. Conserver un compteur
partagé par jour UTC, y compris après interruption. Refuser le départ si le
solde ou le prix est inconnu.

| Ressource | Plafond proposé |
| --- | --- |
| Dépense supplémentaire | 0 € par jour, aucun abonnement, dépassement payant ou achat de crédits |
| Concurrence | 1 exécuteur et 1 mission à la fois |
| Volume par jour UTC | 2 missions, 2 PR en brouillon et 4 démarrages de l’exécuteur au total |
| Temps de développement | 30 min par démarrage et 90 min cumulées par jour |
| Essais | 2 démarrages par mission, premier compris. Une seule nouvelle tentative après correction ou autorisation humaine |
| Contrôles distants | 2 campagnes par mission et 120 minutes-machine cumulées de validation par jour, jobs parallèles inclus |

Ces limites ne promettent aucun temps de calcul gratuit. Confirmer les
[conditions de facturation Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
et la capacité cloud déjà accordée. Exclure les machines premium, le stockage
payant et tout fournisseur IA facturé en plus. Si une vérification indispensable
dépasse le plafond, marquer la qualification incomplète et demander une nouvelle
décision. Ne modifier ni les tests ni les seuils pour tenir dans le budget.

## Essai et décision de mise en service

1. **Avant activation**, exécuter à distance les tests synthétiques du guide
   sur Linux et Windows. Sur la révision approuvée de `main`, demander un bilan
   manuel. Vérifier `DISABLED`, `next: null`, aucun bail et le refus de `--verify`.
   Simuler les limites et l’arrêt dans un environnement isolé sans écriture
   réelle. Valider les refus d’auto-approbation et d’accès à `main`.
2. **Obtenir un accord explicite pour l’essai** mentionnant le SHA, les
   identités, la mission témoin, les machines, la durée, le budget et la
   personne pouvant arrêter. Vérifier d’abord les protections, le compteur,
   le filtrage des opérations et l’isolation. Si un seul manque, ne pas activer.
3. **Essai supervisé.** L’équipe renseigne les ID, un nouveau
   `HEARTLAND_ACTIVATED_AT` en UTC à la seconde, postérieur à tous les accords
   précédents, puis `HEARTLAND_QUEUE_ENABLED=true` en dernier. Les mêmes valeurs
   doivent provenir d’une source contrôlée par l’équipe à chaque lecture distante.
   Faire approuver une seule mission documentaire sans données privées. Lancer
   manuellement une seule exécution. Vérifier l’unicité du bail, la reprise, les
   preuves liées au SHA et l’arrêt à la PR en brouillon. Tester la coupure,
   consigner les résultats et remettre le système hors service.
4. **Décision distincte pour l’automatisation.** L’équipe doit examiner les
   preuves, les frais et les refus, puis autoriser explicitement le déclencheur
   et l’exécuteur pour un périmètre et une durée précis. Ne jamais renouveler
   l’activation automatiquement. Chaque nouvelle session exige une nouvelle
   date et un nouvel accord humain pour les missions en attente.

## Conditions d’arrêt et retour à la consultation

Sans mission éligible, attendre sans boucle. À la PR, arrêter cette mission.
Pour un échec isolé, enregistrer la cause, suspendre la mission et poursuivre
uniquement si une autre mission est approuvée et le budget suffisant. En cas
de perte du bail, d’identité incertaine, de lecture GitHub impossible, de limite
atteinte, de protection absente, d’exposition de données ou de coût imprévu,
arrêter l’exécution entière sans nouvel essai automatique.

**Arrêt d’urgence par l’équipe**

1. Couper le déclencheur et l’exécuteur cloud, suspendre les accès d’écriture,
   révoquer les jetons concernés et arrêter les jobs du pilote déjà lancés.
2. Positionner `HEARTLAND_QUEUE_ENABLED=false`, retirer le début de session et
   propager la coupure au superviseur. Un changement de variable seul ne tue
   pas un processus lancé et ne révoque aucun droit. À l’expiration des 24 h,
   couper également l’interrupteur pour éviter les démarrages de jobs inutiles.
3. Consigner un `stop` humain pour les missions concernées selon le guide.
   Préserver les branches, PR, journaux et preuves sans publier de données privées.
4. Contrôler manuellement le retour à `DISABLED`, l’absence de mission
   sélectionnée et le rejet des anciens baux. Vérifier les accès, les jobs
   restants et la consommation. Ne reprendre qu’après résolution documentée,
   nouvelle autorisation et nouvelle session. Un ancien bail ne doit jamais
   servir à redémarrer.
