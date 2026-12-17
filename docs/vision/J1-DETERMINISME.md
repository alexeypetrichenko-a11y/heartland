# J1 · Recette et tests de déterminisme

[Contrats J0.2](J0-CONTRATS-J1.md) · [Dépendances et lots](J1-PLAN.md)

**Spécification des essais futurs.** Les chiffres ci-dessous sont des attentes vérifiables. Aucun moteur J1 ni test exécutable J1 ne fait partie de ce dossier. Une CI verte sur le socle actuel ne valide pas ces cas.

## Référence de comparaison

D0 précède le 1er janvier 2028. D1 termine le 1er janvier. Un témoin de temps monotone avance par intervalles contrôlés. Sans pause, scrutin, changement de vitesse ni retard, les temps actifs théoriques sont les suivants.

| Vitesse | Jour en ms | D7 en s | D31 en s | D60 en s | D91 en s |
| --- | ---: | ---: | ---: | ---: | ---: |
| V1 | 8 000 | 56 | 248 | 480 | 728 |
| V2 | 4 000 | 28 | 124 | 240 | 364 |
| V3 | 2 000 | 14 | 62 | 120 | 182 |
| V4 | 1 000 | 7 | 31 | 60 | 91 |
| V5 | 500 | 3,5 | 15,5 | 30 | 45,5 |

Fixer le scénario fictif, les versions, les données, la graine, les mandats et les mêmes entrées admises dans le même ordre logique. Pour chaque comparaison, vérifier d’abord le journal d’admission. Si un message franchit réellement une échéance, tester le refus tardif dans un cas distinct.

1. **État du moteur à date égale.** Après chaque journée, comparer les champs et l’empreinte SHA-256 d’une représentation canonique versionnée. Trier uniquement les ensembles sans ordre par identifiant stable. Préserver la séquence des événements, des commandes et des tirages. Inclure états politique, militaire et économique, faits en attente, droits, révisions, annulations, refus, stocks, dettes, pièces, reçus, rapports et verdicts. Aucune tolérance liée à la vitesse.
2. **Reprise d’un parcours identique.** Vérifier en plus vitesse choisie, vitesse effective, vitesse de retour, temps actif, fraction, jours dus, échéances, décisions de pause, notifications et catalogues. Contrôler explicitement la nouvelle génération, le scrutin abandonné, la reprise à l’arrêt et les métadonnées physiques du fichier. Ne masquer aucun écart de date, de quantité ou de résultat.
3. **Séance et vues.** Comparer séparément les grandeurs qui dépendent de la séance, dont vitesse, temps actif, retard, votes, fréquence de rendu et caméra. À périmètre de droits identique, la projection d’un tiers doit être inchangée par un échange privé qui ne le concerne pas.

À la première divergence, garder le jour, l’identifiant, le premier champ différent, les valeurs attendue et obtenue, la graine et le préfixe d’entrées minimal reproductible. Publier uniquement des traces synthétiques autorisées.

## A · Horloge

| Cas | Manipulation | Résultat exigé |
| --- | --- | --- |
| H1 | Exécuter chaque vitesse par petites impulsions puis intervalles irréguliers. | D1 à D91 sans trou, 13 clôtures aux multiples de 7, trois fins de mois à D31, D60 et D91. D91 produit aussi une clôture. |
| H2 | 2 s à V1, pause 90 s, restauration et reprise à V5 pour 374 ms puis 1 ms. Refaire par fractions de milliseconde. | 2 000 unités de jour en pause, 7 984 avant la dernière milliseconde, puis 8 000 et exactement D1. Temps actif 2,375 s. |
| H3 | Fournir 3 750 ms à V5 en un seul intervalle. Refuser la confirmation de D7 puis reprendre. | Sept jours dus et un demi-jour. D6 reste valide. Une seule clôture D7 confirmée, D8 après 250 ms actifs supplémentaires. |
| H4 | Retarder une clôture et accepter une pause pendant le calcul. Refaire avec alerte au premier jour d’un retard. | Terminer ou annuler entièrement le calcul engagé. Aucun jour suivant avant reprise. Retard et fraction conservés. |
| H5 | Éprouver séparément les plafonds, le retard et le ralentissement temporaire. | Respecter les horizons et nombres de clôtures du tableau H5 ci-dessous. Un verdict au plus par campagne, même après panne. |

### H5 Plafonds et vitesse effective

**Protocole.** Repartir de D0 sans fraction ni retard pour chaque ligne, sauf panne explicitement injectée. Deux puissances restent en lice, sans victoire naturelle anticipée. L’autorité reçoit des intervalles de temps contrôlés. J1-A injecte les changements de cadence et la fin de scrutin comme des entrées temporelles fictives. Les suffrages réels relèvent de J1-E. Tester à part le refus explicite d’une commande de vitesse d’un invité.

Distinguer le temps actif, le nombre de journées entièrement dues, la fraction restante et le dernier jour confirmé. À un plafond réel, compter tous les intervalles actifs jusqu’à la limite incluse pour les frontières de jour. Fermer les admissions à cet instant. Confirmer le dû dans l’ordre avant l’unique verdict. Aucune journée partielle n’est arrondie vers le haut. En cas de panne, restaurer le verrou de fin, la fraction et le dû restant. Tester une coupure avant et après le dernier engagement durable.

| Variante | Chronologie en temps actif | Journées à confirmer et fraction | Clôtures économiques et résultat |
| --- | --- | --- | --- |
| H5-a | Durée illimitée, observer D30, puis D31. Refaire avec plafond simulé D30 à chaque vitesse. | Sans limite, D31 accessible. Avec limite, D30 exactement. | 4 dans chaque essai. Aucun verdict à D30 en illimité. Avec plafond, verdict à D30 et aucun D31. |
| H5-b | Plafond réel à 28 s, V1 constante, sans vote. | 28 ÷ 8 = 3,5 jours. Confirmer D3 et conserver 4 000 unités de fraction. | 0. Aucun D4. |
| H5-c | Même plafond, V5 constante, sans vote. | 28 ÷ 0,5 = 56 jours. D56, fraction nulle. | 8, dont celle de D56 une fois avant le verdict. Aucun D57. |
| H5-d | V2, D6 confirmé à 24 s. Un scrutin de pause s’ouvre immédiatement. Aucune majorité avant le plafond de 28 s. | 6 + 4 ÷ 8 = 6,5 jours. V1 dès 24 s. D6 et 4 000 unités. | 0. Le plafond clôt le scrutin après 4 s. Aucun D7, aucune reprise de la cadence initiale. |
| H5-e | V2 sans scrutin ouvert avant 28 s. Le calcul de D6 se termine en retard après le plafond et produit une alerte. Injecter une coupure avant D7. | 28 ÷ 4 = 7 jours déjà dus. D7 reste à confirmer après D6. | 1. Au retour, confirmer D7 une seule fois, sans scrutin tardif, temps ajouté ni D8. |
| H5-f | V5 pendant 8 s, puis scrutin de pause à V1 pendant les 20 s restantes sans majorité. Le plafond de 28 s coïncide avec la fin du scrutin. | 8 ÷ 0,5 + 20 ÷ 8 = 18,5 jours. D18 et 4 000 unités. | 2, à D7 et D14. La fin prime. Aucun D19 ni relance à V5. |

**Comparaison.** H5-b et H5-c éprouvent un même plafond réel, donc deux horizons simulés différents. Comparer les états du moteur à **D3 juste après validation**, soit à 24 s en V1 et à 1,5 s en V5 à cadence tenue, avant tout verdict, aux mêmes entrées. Comparer séparément les compteurs et les verdicts à leurs échéances respectives. Pour comparer à D56 aux cinq vitesses, choisir une limite simulée D56. Le critère reste zéro divergence à date et entrées égales. H5-d et H5-e ne diffèrent que par la date effective d’ouverture possible du vote. Une alerte calculée tard ne ralentit pas rétroactivement la partie.

## B et C · Ordres et règlement

| Cas | Manipulation | Résultat exigé |
| --- | --- | --- |
| O1 | À D3 en pause, corriger un mouvement, annuler un autre ordre, puis retransmettre les anciennes versions. | Seule la révision valide s’exécute à D4. Annulation durable. |
| O2 | À D3 viser D8 pour un mouvement et un taux. Corriger le taux vers D7. Essayer une date passée. | Prévisions D8 et D14, puis D7 pour le taux. Aucun second effet à D14. Date fermée refusée avec motif. |
| O3 | Seuil visible de 50 M. Observer 49, 50 à D6, puis 49. Refaire avec première observation vraie après D7 ou dès l’admission. | Déclenchement unique pour D7, D14 ou première frontière encore ouverte selon le cas. Aucun réarmement. |
| O4 | Deux corrections concurrentes, tentative d’un tiers, retrait et retour du mandat ou des fonds avant et après refus. | Une seule correction gagne. Contrôle du mandat à échéance. Motif visible par l’auteur sans fuite au tiers. Un refus terminal ne repart jamais seul. |
| O5 | Cumuler date et condition, utiliser une donnée cachée, attendre un seuil jamais atteint ou modifier après gel. | Refus explicites des cas interdits. Une attente valide ne réserve rien. Aucune instruction tardive reportée silencieusement. |
| R1 | À D0, isoler les 37 U déjà réglées de la semaine d’ouverture. Base de 100 U par jour. Passer de 10 % à 20 % après règlement à D7. | Compteurs jeu / économie à 1 / 1, 2 / 2 et 3 / 3 à D0, D7 et D14. Flux civils de 70 U pour D1–D7 puis 140 U pour D8–D14. Un règlement par période, 210 U cumulées. |
| R2 | Demander 10 unités, en financer 8 et en livrer 6 à 2 M par unité. Injecter séparément une erreur de montant, de prix, de quantité, de devise, de semaine, de contrepartie ou d’identité. Couper avant puis après validation. | Refuser le lot incohérent en entier. Pour le lot valide, un seul paiement de 12 M, caisses P / V à 73 / 12 M et quantités P / V à 6 / 4. Restituer le reçu réglé après retransmission ou perte d’accusé. |
| R3 | Nord change à l’ouverture de D3 et Sud à celle de D6. Recharger après D4, puis tester séparément le retour de Nord à l’ouverture de D4. Comparer les deux dates de succession de F1. Tester deux cibles autonomes et un transfert indivisible. | G1 donne 120 / 90 U après rechargement et 160 / 50 U après retour. À l’ouverture de D7, A reçoit 30 U sur la semaine, contre 0 après la clôture. Un mandat réattribué ne réactive aucun ordre. Motiver le refus sur la cible invalide et traiter l’autre. Aucun demi-transfert. G2 une seule fois, avec priorité sur le mouvement simultané de M3. |

Les [témoins F1 à F4 et R1 à R2](J0-REVUE-FINANCIERE.md) détaillent les comptes, les dates et les refus attendus. Les variantes de R3 sont des essais distincts. Les six réserves restent ouvertes pour [revue indépendante](https://github.com/alexeypetrichenko-a11y/heartland/pull/69#issuecomment-7785381137). Ces propositions documentaires ne constituent ni des essais exécutés ni une autorisation de J1-C.

## D et E · Sauvegardes, votes et interruptions

| Cas | Manipulation | Résultat exigé |
| --- | --- | --- |
| S1 | Six clôtures jusqu’à D42, sauvegarde manuelle D10, récupération D43. | Automatiques D14, D21, D28, D35, D42 uniquement. D10 et D43 restent séparés. Rejouer D10 conserve la suite d’origine. |
| S2 | À D42, disque saturé, écriture incomplète ou arrêt juste avant puis juste après confirmation. | Avant confirmation, D7 à D35 restent disponibles et D41 est le dernier jour valide. Après, D14 à D42. Jamais de sixième entrée visible ni d’éviction prématurée. |
| S3 | Couper en pause, à mi-journée, après déclenchement et après annulation. | Reprise à l’arrêt avec même fraction et même terme. Aucun ordre ressuscité ni temps hors ligne ajouté. |
| S4 | Lire les formats V1, V2, V3 et SAVE-01 pré-ECON-07 sur copies. Tester scénario incompatible, couple V3 croisé, bilan incohérent, paquet absent. | Relecture des jeux valides dans leurs règles. Diagnostic et aucun chargement incohérent. Originaux inchangés. |
| S5 | Corrompre le dernier point ou faire écrire deux instances sur la même génération. | Dernier état vérifié daté, repli annoncé et un seul écrivain confirmé. |
| P1 | À deux, trois et quatre sièges, pause puis reprise. Tester égalité, abstention, doublon, commande de vitesse et échéance. | Respectivement 2, 2 et 3 oui. V1 pendant le scrutin de pause, retour au rythme initial si refus. Sur deux essais, une voix décisive à 19 999 ms est admise, celle à 20 000 ms est tardive. Aucun temps actif lors du vote de reprise. |
| P2 | Déclencher séparément guerre, ultimatum, soulèvement, crise majeure et encerclement. Répéter avec la catégorie désactivée. | Arrêt solo par défaut avant le jour suivant. Avis conservé si désactivé. Même événement persistant sans nouvelle pause. |
| P3 | À trois, deux alertes pour le même joueur puis une pour un second. Tester l’option coupée, l’absence du siège et une alerte en pause. | Une voix au maximum du premier, aucun redémarrage du délai de 20 s ni remplacement de la vitesse mémorisée. Aucune pause sans deuxième oui. Aucun détail privé divulgué et aucune reprise automatique. |
| P4 | Sur quatre inscrits, déconnecter un invité puis un second. Reconnecter en perdant un accusé. | Trois joignables permettent de poursuivre le scrutin courant. À deux, interruption technique. Seuil maintenu à trois. Après resynchronisation, reprise par nouveau vote à l’arrêt. Conserver la vitesse initiale. |
| P5 | Perdre l’hôte, éliminer un votant dans un autre essai, restaurer puis rejouer des messages anciens. | Autorité unique, temps interrompu exclu, scrutin obsolète clos, électorat recalculé après élimination, ancienne génération refusée. À trois dont un absent, éliminer un présent laisse un joignable sur deux et impose une interruption si la campagne continue. |

### P1 · Deux témoins sans plafond

- **Refus.** En partant de V5 à D0, ouvrir immédiatement le scrutin, puis laisser expirer les 20 s sans majorité. À V1, deux jours et demi sont dus. Rétablir V5 avec la même fraction. D3 arrive 250 ms actives plus tard. Ni le doublon d’une demande ni un changement tenté par l’hôte ne modifie ces chiffres. Refaire en partant de V1, D3 arrive alors 4 s plus tard.
- **Adoption.** En partant de V5 à D0, obtenir la majorité 4 s après l’ouverture. Une demi-journée est acquise à V1. La pause arrête le temps actif. Faire échouer un vote de reprise puis en faire réussir un. La fraction n’a pas changé. Après retour à V5, D1 arrive au bout de 250 ms actives. Restaurer aussi en plein scrutin et vérifier que l’ancien vote ne peut plus être utilisé.

## F · Rapport et présentation

| Cas | Manipulation | Résultat exigé |
| --- | --- | --- |
| M1 | Flux uniforme de 70 du 29 janvier au 4 février, plus un paiement de 8 le 2 février. Lire janvier à D31 puis D35. | Janvier provisoire puis rapproché. Ventilation 30 en janvier et 48 en février. Dette observée à date. Aucun règlement provoqué par la lecture. |
| M2 | Fin de mois et clôture à D91. Filtrer puis rouvrir Économie après reprise. | Mars final une seule fois, une notification discrète, aucun arrêt forcé. Mois antérieurs consultables. |
| M3 | Restaurer avant et après l’avis puis après lecture sous deux sièges. | Lu/non lu par siège, aucune seconde alerte à la révision, aucune valeur masquée dans le détail ou l’export. |
| A1 | Varier caméra, couche, résolution, fréquence d’image, perte du rendu et retour au premier plan. | Même simulation que sans rendu. Le client invité ne contrôle jamais la vitesse. |
| A2 | Masquer un onglet invité, consulter un rapport, préparer un brouillon ou déclencher une démonstration. | Aucun effet de campagne, ordre ou vote implicite. |
| A3 | Comparer les vues d’un tiers avant et après reconnexion avec puis sans offre privée entre deux autres sièges. | Aucun indice dans la vue, les événements ou les exports. Le consommateur de test reste utilisable sans Atlas. |

## G · Campagne et charge

**X1 · 150 parcours de 91 jours.** Utiliser une campagne sans plafond réel ni simulé, avec deux puissances restant en lice. Chaque reprise technique conserve la branche de campagne. Réserver les plafonds et le verdict à H5. Croiser cinq vitesses, trois résolutions du cas territorial (maintien du mandat ou indépendance avec monnaie conservée ou nouvelle), deux configurations (solo et deux sièges) et cinq parcours (continu, reprise à D3 en pause, à D5, juste avant le règlement de D7 et juste après). Avant D7, restaurer le dernier état confirmé avec D7 dû. Cela représente 30 parcours continus et 120 avec reprise, soit 13 650 journées, 1 950 clôtures et 450 fins de mois attendues, hors répétitions techniques. Comparer chaque jour à la référence continue du même cas et à V1. Exiger zéro divergence de simulation à entrées égales.

**X2 · Résistance.** Refaire avec des changements de vitesse, une seconde graine, des latences variables, des retransmissions et des interruptions. Préserver l’ordre logique de référence. Ajouter les votes à trois et quatre. Rejouer les bascules provinciales, la reprise au milieu du scrutin et la succession avec et sans changement de monnaie. Injecter une faute dans une copie de témoin et vérifier que le comparateur localise le premier jour et le premier champ divergent.

**X3 · Budget de calcul proposé.** Mondes synthétiques de 60, 240 et 360 zones. Dès A, isoler le coût du calendrier. Dès C, mesurer un grand monde économique. En G, prévoir sur Windows distant trois séries par taille après mise en régime, au moins 52 clôtures par série. Distinguer création, reprise, mémoire, rendu, disque, délai des commandes et retard. Publier environnement, séries brutes, médiane, 95e percentile et maximum. À V5 viser un 95e percentile du cycle complet de sept jours, clôture, rapport éventuel et confirmation automatique inclus, inférieur ou égal à 3,5 s et aucun retard résiduel à la fin de la séquence imposée avant rattrapage. Éprouver aussi une cible d’au plus une seconde active non confirmée avant coupure brutale. Signaler chaque dépassement. Séparer échec de cadence et divergence logique. Garder les seuils historiques et tout le calcul.

**X4 · Régression.** Préserver les scénarios, huit références de 156 semaines et reprise à la semaine 52 de #53, tests des adaptateurs et contrôles Windows du SHA soumis. Distinguer le lecteur de test, la qualification du prototype et la future campagne Windows. Ne jamais publier de données restreintes.
