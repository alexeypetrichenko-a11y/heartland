# J0.2 · Horloge, ordres et continuité de campagne

[Feuille de route](ROADMAP-2.0.md) · [Lots J1-A à J1-G](J1-PLAN.md) · [Protocole de recette](J1-DETERMINISME.md)

**Statut au 15 décembre 2026.** Les règles de jeu J1 sont acquises. Ce complément aux contrats C1 à C5 décrit leur application. Les mécanismes de stockage, le protocole de vote et les exemples d’ordres programmables sont des propositions techniques pour la revue de J0. La validation finale de J0 et l’autorisation du premier lot sont deux décisions distinctes, encore attendues.

## C1 à C3 · Autorité, patrimoine et monnaie

Un siège identifie un participant, indépendamment de sa connexion, de son équipe, de ses alliances et de ses mandats territoriaux. L’autorité unique de campagne ordonne les commandes en solo comme en réseau. Un mandat réattribué reçoit une nouvelle version. Une ancienne commande ne récupère aucun droit par simple retour du titulaire.

| Contrat | Effet sur J1 | Vérification |
| --- | --- | --- |
| C1 · Autorité | Distinguer occupation, contestation temporaire et perte politique définitive. Appliquer les changements d’autorité déjà effectifs avant les ordres du même instant. | Reprendre en pleine contestation sans déclarer de défaite. Une révocation à la date d’effet empêche l’exécution. |
| C2 · Patrimoine | Chaque territoire garde ses actifs et dettes. Le centre garde toute sa dette. Répartir ses actifs selon leur nature et leur localisation. Dater chaque fait et rattacher ses bénéficiaires. | Une succession en milieu de semaine ne réaffecte pas les flux antérieurs. Rapprocher quantités, paiements et reçus avant et après reprise. |
| C3 · Devises | Préserver le choix entre maintien de la monnaie et création d’une monnaie et d’une banque centrale. Conserver la devise des dettes existantes. | Rejouer les deux successions. Une conversion n’efface ni la devise contractuelle ni l’identité d’une obligation. |

Les cas de succession sont fournis au banc J1 comme événements de scénario. Le détail des modèles territoriaux et monétaires relève de J2.

## C4 · Horloge et calendrier

| Vitesse | Temps actif par jour | Temps actif pour sept jours |
| --- | ---: | ---: |
| V1 | 8 s | 56 s |
| V2 | 4 s | 28 s |
| V3 | 2 s | 14 s |
| V4 | 1 s | 7 s |
| V5 | 0,5 s | 3,5 s |

Le joueur solo règle la vitesse. Seul l’hôte peut la modifier en multijoueur. La pause est une décision distincte. Un jour militaire entier doit être traité pour chaque date et l’économie réglée une fois tous les sept jours. La fin de mois suit le calendrier civil du scénario, y compris les années bissextiles.

**Invariant.** À état initial, règles, graine, entrées ordonnées et date simulée identiques, retrouver les mêmes résultats à toutes les vitesses. La cadence, le rendu et le réseau ne doivent modifier ni les calculs, ni les tirages, ni l’ordre des événements. Aucun jour, contrôle, reçu ou rapport ne peut être sauté pour rattraper un retard.

**Convention proposée.** D0 précède le premier jour du scénario. Dn désigne le point confirmé après n jours. Enregistrer séparément le jour confirmé, les jours dus, la fraction non consommée, la vitesse, le temps actif et le plafond éventuel. Le temps monotone mesuré par l’autorité est découpé à chaque changement de vitesse ou de pause. À titre d’unité exacte, un jour vaut 8 000 unités et chaque milliseconde active en ajoute 1, 2, 4, 8 ou 16. Reporter aussi le reste sous la milliseconde. Conserver la fraction déjà acquise lors d’un changement de vitesse.

Le calcul traite les dates dues une par une. En cas de surcharge, montrer le retard et laisser la date affichée suivre les validations. Une pause effective bloque le début de la date suivante même si plusieurs jours sont dus. Ne pas admettre d’ordre rétroactif dans un intervalle déjà fermé par l’autorité. Conserver le retard déjà acquis. Les pauses et interruptions ne produisent aucune avancée. Restaurer une campagne fermée n’ajoute pas le temps écoulé depuis sa fermeture. Masquer un onglet invité ne modifie pas l’horloge commune.

### Ordres essentiels

**Règle acquise.** Saisir, modifier et annuler avant exécution, y compris pendant la pause. La programmation reste limitée aux décisions essentielles. Les ordres ordinaires visent le prochain jour militaire ou la prochaine clôture économique. En cas d’impossibilité, afficher un motif compréhensible et définitif. Seule une nouvelle décision explicite peut provoquer une nouvelle tentative.

**Interface proposée.** Commencer par un ordre de déplacement fictif et une décision de taux fiscal pour éprouver les deux calendriers. Les autres actions restent ordinaires sauf ajout explicite à la liste admise. Une seule option au choix, sans expression libre, combinaison, boucle ni répétition.

| Choix | Échéance affichée avant confirmation |
| --- | --- |
| Prochaine échéance | À D3, jour D4 ou clôture D7. |
| À partir du… | Première frontière du domaine ouverte à cette date ou après. Pour D8, mouvement D8 ou fiscalité D14. Refuser les dates passées ou fermées. |
| Dès que… | Un indicateur autorisé, un comparateur et une valeur avec unité. Observer à l’admission puis après chaque journée confirmée. Un seuil constaté à D6 peut viser D7. Observé après la clôture D7, il vise D14. |

Une condition fausse attend sans immobiliser de ressources. La première observation vraie fixe l’échéance une fois. Le retour sous le seuil ne réarme pas l’ordre. Une correction de valeur conserve le terme. Une correction de programmation remplace l’ancien déclencheur et son échéance dans la même révision. Si la cible ou le droit de lire le critère disparaît, terminer avec un motif communicable.

**Concurrence.** L’autorité donne à chaque intention un identifiant stable, une révision, un auteur, un mandat par cible et une séquence d’admission. L’auteur peut annuler même après perte du mandat. Pour corriger, vérifier les droits et la révision attendue. La première correction admise gagne. Le gel de la file marque le début de l’exécution. Une requête tardive reçoit un refus explicite sans report silencieux. Restituer le résultat connu d’un doublon autorisé, y compris après reconnexion ou changement de semaine.

### Une journée, une validation

1. Figer les entrées admises avant la frontière. Travailler sur une copie du dernier état cohérent. Appliquer les changements d’autorité déjà effectifs.
2. Revérifier mandat, cible, ressources et faisabilité. Traiter les ordres militaires échus et une journée de simulation. Dater ses faits. Une résolution produite par ces faits n’annule pas rétroactivement une action valide.
3. Chaque septième jour, solder les faits des sept jours avec leurs règles et bénéficiaires d’origine. Rapprocher comptes, stocks et reçus. Revérifier les ordres économiques puis appliquer les décisions admises à la période qui s’ouvre. Une modification de taux à D7 ne recalcule pas D1 à D7.
4. Préparer rapports et révisions, conditions pour les prochaines échéances, événements et éventuel verdict. Contrôler les invariants. Une action groupée indépendante donne un résultat par cible. Une opération indivisible telle qu’un transfert réussit ou échoue en entier.
5. Confirmer ensemble l’état, les curseurs, les ordres, refus, effets, reçus, événements, verrous de pause et point automatique éventuel. Publier les vues autorisées après confirmation durable. Vérifier tout arrêt avant de commencer le jour suivant.

Un **refus métier** conserve un résultat terminal sans mouvement pour l’ordre refusé. Un motif peut indiquer par exemple la perte du mandat ou des fonds insuffisants sans dévoiler d’information adverse. Une **panne technique** empêche la confirmation de toute la journée concernée. Repartir du dernier point valide, avec la même identité d’opération. Une reprise technique ne réessaie jamais un ordre déjà refusé.

### Rapport économique civil

Dans Économie, conserver à tout moment les mois passés, leur période, leur version et leur état provisoire ou final. Une notification discrète par siège et par mois, sans pause ni ouverture forcée. Lecture et réouverture ne changent aucun compte. Conserver séparément le statut de lecture du siège.

Si le mois se termine entre deux règlements, publier un rapport provisoire à partir des faits disponibles. Indiquer les montants en attente. À la clôture suivante, rapprocher et réviser le même rapport sans nouvelle alerte. Si les deux dates coïncident, produire directement une version finale après règlement. Additionner les flux datés, observer la dette à date, moyenner l’emploi sur la période et calculer l’inflation par variation de l’indice disponible. Répartir les seuls flux uniformes selon les jours couverts, avec restes conservés exactement. Ne pas inventer d’observation manquante.

## C5 · Temps actif, pause et fin de partie

Durée illimitée par défaut. Le plafond facultatif est exprimé en temps simulé ou en temps réel actif hors pauses et interruptions. À la limite réelle, fermer les nouvelles entrées, arrêter l’accumulation et traiter les journées entièrement dues avant le verdict. Une interruption pendant cette phase conserve le verrou, le temps dû et la décision éventuelle. Garder la fraction sans créer de journée fictive. À la limite simulée, traiter entièrement le dernier jour autorisé. Évaluer d’abord la survie et la victoire naturelle, puis le classement si plusieurs adversaires subsistent à l’échéance. Un seul verdict ferme les votes et interdit de nouvelles actions. Un même plafond réel peut correspondre à des dates différentes selon la vitesse. Comparer les moteurs à date simulée égale.

**Priorité proposée à l’expiration.** Un plafond atteint ferme l’admission des ordres et changements de vitesse, clôt tout vote encore ouvert et fige le dernier jour dû. La finalisation précède alors toute nouvelle pause. Les alertes des journées restantes sont consultables sans ouvrir de scrutin. En cas de panne, permettre la restauration et la resynchronisation techniques pour terminer le seul calcul dû, sans relancer le temps actif, accueillir d’ordre ou exiger un vote de reprise. Une pause effective avant expiration suspend normalement le compteur. Une victoire naturelle déjà acquise reste définitive.

### Événements critiques

Les quatre préférences sont configurables et actives par défaut. Une déclaration de guerre, l’entrée en ultimatum ou en soulèvement, une crise économique classée majeure et l’entrée d’une division dans l’état encerclé déclenchent une alerte pour le siège concerné. Utiliser un événement identifié du moteur. Une situation inchangée ne déclenche pas une nouvelle pause chaque jour. Une préférence désactivée conserve l’information. Une démonstration Atlas ne crée aucun événement de campagne.

Hors finalisation à plafond atteint, en solo, s’arrêter à la première frontière sûre avant le jour suivant, afficher les motifs et attendre une reprise explicite. En réseau, respecter la majorité absolue même en situation critique. Les règles ci-dessous définissent le protocole proposé.

### Protocole multijoueur proposé

| Situation | Comportement |
| --- | --- |
| Électorat | N sièges humains encore en lice, y compris les absents temporaires. Exclure IA, spectateurs et éliminés. Un siège, une voix. Majorité absolue de ⌊N/2⌋ + 1, soit 2 sur 2, 2 sur 3 et 3 sur 4. L’hôte joueur compte une fois. |
| Demande | Un scrutin commun par transition, identifié par campagne, génération, numéro, sens et électorat. La demande vaut oui du demandeur. Annoncer le seuil, les suffrages acquis et le temps restant sans exposer de motif confidentiel. Les demandes concurrentes rejoignent le scrutin. Une seule voix confirmée par siège. Un doublon renvoie le même accusé. |
| Décision | Fenêtre proposée de 20 secondes de connexion commune, également pendant une pause. Accepter uniquement les suffrages reçus par l’autorité strictement avant l’échéance. À l’instant exact de fin, clore le vote en premier. Appliquer dès la majorité au premier point sûr. Avant adoption, maintenir le régime courant. Égalité, abstention ou délai expiré sans majorité laissent l’état inchangé. Aucun veto ou vote supplémentaire de l’hôte. |
| Alerte critique | Une préférence active explicitée au joueur permet le seul oui automatique du siège connecté, concerné et averti. Plusieurs alertes du même siège donnent une voix. Les autres reçoivent une demande générique, sans motif privé. Une alerte en pause ne demande jamais la reprise. |
| Reprise | Nouveau vote à la même majorité, y compris après une pause critique. Aucune reprise sur délai. Reprendre à la vitesse sélectionnée avec la fraction et les jours dus conservés. En solo, une action du joueur suffit. |
| Invité absent | Conserver siège, ordres durables et voix déjà confirmée. Aucun nouveau vote de l’absent. Si la majorité demeure joignable, continuer dans l’état courant. À reconnexion dans la même génération, restaurer sa vue et le scrutin ouvert sans second suffrage. |
| Perte de l’hôte ou majorité injoignable | Interruption technique au dernier état sûr. Fermer le scrutin sans effet et arrêter le temps actif. Aucune reprise automatique par IA. Au retour de l’autorité et d’une majorité, resynchroniser puis soumettre la reprise à un nouveau vote. |
| Départ définitif, élimination ou restauration | Fermer tout scrutin obsolète. Recalculer aussitôt l’électorat et la majorité joignable. Interrompre techniquement si elle est perdue et la partie toujours ouverte. Une restauration ouvre une nouvelle génération à l’arrêt, sous réserve de la finalisation à plafond atteint. Refuser les votes et commandes périmés. Un effet déjà acquis conserve son identité. |

## Sauvegardes et récupération · C1 à C5

| Canal | Garantie |
| --- | --- |
| Manuel | Sauvegarder à la demande au dernier point cohérent, y compris en pause ou en milieu de semaine. Si un calcul est engagé, attendre son issue et afficher le point effectivement enregistré. Aucun effet de la rotation automatique. |
| Automatique | Une entrée par clôture économique confirmée. Garder les cinq plus récentes de la campagne. Valider le nouveau contenu et basculer le catalogue avant de retirer l’entrée la plus ancienne. Une erreur laisse l’ancien ensemble intact. |
| Récupération | Journal durable et point vérifié distincts des cinq automatiques. Après coupure, proposer le dernier état valide daté, à l’arrêt. Signaler tout repli. Aucun rattrapage du temps hors connexion. |

Une sauvegarde versionnée conserve scénario, versions et empreinte des données, règles, état des générateurs, calendrier et plafonds, sièges et droits, ordres avec révisions et déclencheurs, résultats terminaux, engagements, états militaires, politiques et économiques, faits non réglés, reçus, rapports, alertes et lectures. Distinguer le dernier bilan réglé et les changements en attente. Une clé d’effet stable associe campagne, branche de sauvegarde, opération d’origine et cible autonome ou ensemble indivisible. Le déclencheur et l’échéance appartiennent à la révision. Reprogrammer ne crée pas une nouvelle identité. Conserver la révision gagnante et son échéance effective dans le résultat. Une retransmission utilise la clé d’origine, même après un changement de session. Le journal complet reste réservé à l’autorité. Chaque joueur retrouve uniquement sa projection autorisée.

Un seul écrivain peut confirmer la génération et le point suivant. Écrire à part, relire et valider avant publication. Une interruption avant confirmation conserve le point précédent. Après confirmation, un accusé perdu retrouve le même résultat. En cas de saturation ou d’incohérence, arrêter la progression et diagnostiquer sans supprimer de sauvegarde valide. Conserver séparément la suite originale lorsqu’on repart d’une sauvegarde ancienne. Préserver les lecteurs V1, V2, V3 et leurs contrôles sans réécriture implicite.
