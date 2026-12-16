# J0.2 · Horloge, ordres et continuité de campagne

[Feuille de route](ROADMAP-2.0.md) · [Lots J1-A à J1-G](J1-PLAN.md) · [Protocole de recette](J1-DETERMINISME.md)

**Décisions du 16 décembre 2026.** G1, G2, le ralentissement à V1 pendant les 20 secondes du scrutin de pause et le retour à la vitesse précédente en cas de refus sont définitifs. La majorité absolue demeure obligatoire. Le [dossier de clôture](J0-CLOTURE.md) sépare ces règles des conventions techniques de mise en œuvre. J0 reste à valider dans son ensemble. J1-A attend ensuite une autorisation distincte.

## C1 à C3 · Autorité, patrimoine et monnaie

Un siège identifie un participant, indépendamment de sa connexion, de son équipe, de ses alliances et de ses mandats territoriaux. L’autorité unique de campagne ordonne les commandes en solo comme en réseau. Un mandat réattribué reçoit une nouvelle version. Une ancienne commande ne récupère aucun droit par simple retour du titulaire.

| Contrat | Effet sur J1 | Vérification |
| --- | --- | --- |
| C1 · Autorité | En insurrection, contrôle administratif et économique progressif, province par province (G1). Appliquer les changements déjà effectifs avant les ordres du même instant. | Reprendre en pleine contestation sans déclarer de défaite. Une révocation à la date d’effet empêche l’exécution. |
| C2 · Patrimoine | Le territoire garde ses actifs et dettes. À l’indépendance, transférer tous les actifs physiques centraux présents sur le territoire sans compensation. La totalité des actifs financiers et de la dette du centre reste au centre (G2). | Une succession en milieu de semaine ne réaffecte pas les flux antérieurs. Rapprocher quantités, paiements et reçus avant et après reprise. |
| C3 · Devises | Préserver le choix entre maintien de la monnaie et création d’une monnaie et d’une banque centrale. Conserver la devise des dettes existantes. | Rejouer les deux successions. Une conversion n’efface ni la devise contractuelle ni l’identité d’une obligation. |

### G1 · Contrôle pendant l’insurrection

Le changement d’autorité administrative et économique s’applique aux seules provinces dont le contrôle a changé. Les autres gardent leur administration et leurs droits. Conserver par province l’autorité effective, la date d’effet et la version du mandat. Distinguer ce contrôle de l’occupation militaire, du statut politique du territoire et des titres de propriété. Une province peut revenir sous l’administration antérieure. Le retour produit un nouvel événement daté, sans faire revivre un mandat révoqué.

Ventiler les flux à partir des faits de chaque province selon le contrôle à leur date. Une clôture hebdomadaire n’attribue pas les sept jours au dernier titulaire. Pour une commande portant sur plusieurs provinces, vérifier chaque cible et la règle d’indivisibilité. Conserver les changements déjà acquis en cas de sauvegarde ou de reprise. La contestation seule ne provoque ni transfert patrimonial définitif, ni défaite anticipée, ni indépendance automatique.

### G2 · Propriété à l’indépendance

À la date d’effet de l’indépendance, figer le périmètre et la localisation des biens à cet instant. **Tout actif physique appartenant au centre présent sur le territoire revient au nouvel État sans compensation financière.** Cette règle vaut pour les biens fixes et mobiles, civils et militaires, y compris les stocks. Les biens centraux physiquement hors du territoire restent au centre. Un actif appartenant déjà au territoire, à un tiers ou à un acteur privé ne fait pas l’objet de ce transfert central.

Le centre conserve l’intégralité de ses actifs financiers, dont sa trésorerie, ses titres et ses créances, et de sa dette, indépendamment de la localisation du débiteur ou du créancier. Le territoire garde ses propres actifs et dettes. Préserver les devises contractuelles. Aucune indemnité, facture, recette fiscale, production, création de dette ou opération de change automatique ne découle du transfert physique.

**Convention de vérification.** Utiliser l’identité, la propriété et la position validée de chaque actif, jamais l’adresse administrative, la destination prévue ou le dernier détenteur provincial comme substitut. Pour les biens en transit, utiliser la position effective à la frontière de succession. Si la localisation est incohérente ou absente, bloquer la validation du lot et signaler la pièce manquante. Comptabiliser sortie et entrée une fois dans la même transaction, conserver les quantités et un reçu de succession stable. Une reprise ne relit pas une position ultérieure pour redistribuer le même bien.

La [fiche financière destinée à Claude](J0-REVUE-FINANCIERE.md) donne les exemples et les contrôles à reproduire. Les événements de succession des essais de J1 sont fournis par scénario. Le détail des modèles territoriaux et monétaires relève de J2.

## C4 · Horloge et calendrier

| Vitesse | Temps actif par jour | Temps actif pour sept jours |
| --- | ---: | ---: |
| V1 | 8 s | 56 s |
| V2 | 4 s | 28 s |
| V3 | 2 s | 14 s |
| V4 | 1 s | 7 s |
| V5 | 0,5 s | 3,5 s |

Le joueur solo règle la vitesse. En multijoueur seul l’hôte choisit la vitesse de référence. Le scrutin de pause impose temporairement V1 à tous. La pause est une décision distincte. Un jour militaire entier doit être traité pour chaque date et l’économie réglée une fois tous les sept jours. La fin de mois suit le calendrier civil du scénario, y compris les années bissextiles.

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

1. Figer les entrées admises avant la frontière. Travailler sur une copie du dernier état cohérent. Appliquer les changements d’autorité provinciale déjà effectifs et les successions déjà décidées à cet instant, avant les ordres concernés.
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

Hors finalisation à plafond atteint, en solo, s’arrêter à la première frontière sûre avant le jour suivant, afficher les motifs et attendre une reprise explicite. En réseau, respecter la majorité absolue même en situation critique. Une alerte configurée pour demander une pause ouvre le même scrutin qu’une demande manuelle.

### Scrutin de pause et reprise

**Règle acquise.** Dès l’ouverture d’un scrutin de pause, mémoriser la vitesse précédente et imposer V1, soit huit secondes actives par jour, pendant la fenêtre de 20 secondes. En l’absence de majorité absolue à la clôture, restaurer immédiatement la vitesse précédente. La fraction acquise et les jours déjà dus restent intacts. Aucun calcul rétroactif au rythme antérieur. Si la séance tournait déjà à V1, le rythme reste inchangé.

**Conventions techniques proposées.** Utiliser le temps monotone de l’autorité. Découper chaque intervalle exactement à l’ouverture et à la fermeture du scrutin. Le temps passé à V1 est du temps actif tant que la partie avance. Le ralentissement commence à l’ouverture effective du vote, sans réécrire les jours dus. Un doublon, une nouvelle demande ou une alerte concomitante ne prolonge pas les 20 secondes et n’écrase pas la vitesse mémorisée. Refuser toute commande de vitesse pendant le scrutin, y compris de l’hôte. Afficher vitesse effective, vitesse de retour, décompte et état du vote sans révéler de motif privé.

La priorité de fin de campagne s’applique avant la clôture d’un scrutin au même instant. Une fois la partie terminée, aucun retour à la vitesse précédente, nouveau vote ou jour supplémentaire. Voir [H5](J1-DETERMINISME.md#h5-plafonds-et-vitesse-effective).

| Situation | Comportement |
| --- | --- |
| Électorat | N sièges humains encore en lice, y compris les absents temporaires. Exclure IA, spectateurs et éliminés. Un siège, une voix. Majorité absolue de ⌊N/2⌋ + 1, soit 2 sur 2, 2 sur 3 et 3 sur 4. L’hôte joueur compte une fois. |
| Demande | Un scrutin commun par transition, identifié par campagne, génération, numéro, sens et électorat. La demande vaut oui du demandeur. Annoncer le seuil, les suffrages acquis et le temps restant sans exposer de motif confidentiel. Les demandes concurrentes rejoignent le scrutin. Une seule voix confirmée par siège. Un doublon renvoie le même accusé. |
| Décision | Accepter un bulletin reçu strictement avant 20 000 ms. À l’échéance exacte, clore le vote en premier. Si la majorité est acquise plus tôt, terminer le scrutin et appliquer la pause au premier point sûr. Sinon, au terme des 20 s, égalité, abstentions ou majorité insuffisante entraînent le refus et le retour au rythme antérieur. Aucun veto ni voix supplémentaire pour l’hôte. |
| Alerte critique | Une préférence active explicitée au joueur permet le seul oui automatique du siège connecté, concerné et averti. Plusieurs alertes du même siège donnent une voix. Les autres reçoivent une demande générique, sans motif privé. Une alerte en pause ne demande jamais la reprise. |
| Reprise | Après adoption, conserver la vitesse antérieure au scrutin. Pendant le vote de reprise de 20 s, le jeu reste arrêté, sans passage à V1 ni temps actif. À la majorité absolue, reprendre à la vitesse mémorisée avec la fraction et le retard conservés. Un refus laisse le jeu en pause. En solo, une action du joueur suffit. |
| Invité absent | Conserver siège, ordres durables et voix déjà confirmée. Aucun nouveau vote de l’absent. Si la majorité demeure joignable, poursuivre le même scrutin à V1 jusqu’à sa décision, ou conserver la pause s’il s’agit d’une reprise. À reconnexion dans la même génération, restaurer sa vue et le scrutin ouvert sans second suffrage. |
| Perte de l’hôte ou majorité injoignable | Interruption technique au dernier état sûr. Invalider le scrutin, conserver la vitesse de retour et arrêter le temps actif. Aucune reprise automatique par IA. Au retour de l’autorité et d’une majorité, resynchroniser puis soumettre la reprise à un nouveau vote. |
| Départ définitif, élimination ou restauration | Fermer tout scrutin obsolète. Recalculer aussitôt l’électorat et la majorité joignable. Si le jeu reste en marche après invalidation d’un vote de pause, rétablir la vitesse mémorisée. Interrompre techniquement si la majorité devient injoignable et la partie reste ouverte. Une restauration ouvre une nouvelle génération à l’arrêt, sous réserve de la finalisation à plafond atteint. Refuser les votes et commandes périmés. Un effet déjà acquis conserve son identité. |

## Sauvegardes et récupération · C1 à C5

| Canal | Garantie |
| --- | --- |
| Manuel | Sauvegarder à la demande au dernier point cohérent, y compris en pause ou en milieu de semaine. Si un calcul est engagé, attendre son issue et afficher le point effectivement enregistré. Aucun effet de la rotation automatique. |
| Automatique | Une entrée par clôture économique confirmée. Garder les cinq plus récentes de la campagne. Valider le nouveau contenu et basculer le catalogue avant de retirer l’entrée la plus ancienne. Une erreur laisse l’ancien ensemble intact. |
| Récupération | Journal durable et point vérifié distincts des cinq automatiques. Après coupure, proposer le dernier état valide daté, à l’arrêt. Signaler tout repli. Aucun rattrapage du temps hors connexion. |

Une sauvegarde versionnée conserve scénario, versions et empreinte des données, règles, état des générateurs, calendrier et plafonds, sièges et droits, ordres avec révisions et déclencheurs, résultats terminaux, engagements, états militaires, politiques et économiques, faits non réglés, reçus, rapports, alertes et lectures. Distinguer le dernier bilan réglé et les changements en attente. Conserver les transitions provinciales, la photographie d’inventaire et les reçus de succession, la vitesse choisie, la vitesse effective, la vitesse de retour et les décisions de séance. Une reprise dans une nouvelle génération invalide le scrutin, conserve la vitesse de retour et n’ajoute aucun temps d’absence. Une clé d’effet stable associe campagne, branche de sauvegarde, opération d’origine et cible autonome ou ensemble indivisible. Le déclencheur et l’échéance appartiennent à la révision. Reprogrammer ne crée pas une nouvelle identité. Conserver la révision gagnante et son échéance effective dans le résultat. Une retransmission utilise la clé d’origine, même après un changement de session. Le journal complet reste réservé à l’autorité. Chaque joueur retrouve uniquement sa projection autorisée.

Un seul écrivain peut confirmer la génération et le point suivant. Écrire à part, relire et valider avant publication. Une interruption avant confirmation conserve le point précédent. Après confirmation, un accusé perdu retrouve le même résultat. En cas de saturation ou d’incohérence, arrêter la progression et diagnostiquer sans supprimer de sauvegarde valide. Conserver séparément la suite originale lorsqu’on repart d’une sauvegarde ancienne. Préserver les lecteurs V1, V2, V3 et leurs contrôles sans réécriture implicite.
