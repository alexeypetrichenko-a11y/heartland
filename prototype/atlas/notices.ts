import type { EconomyNotice } from '../../src/game/economyBridge';
import type { GameState } from '../../src/game/models';
import { pct } from './layers';
import { labels } from './Reports';

// Keep the engine's severity, visibility, concern and week. Only the wording changes.
export function localNotice(n: EconomyNotice, game: GameState): [string, string] {
  const e = n.event,
    country = (id: string) => game.countries.find((c) => c.id === id)?.name ?? id;
  const name = country(n.countryId),
    zone = game.regions.find((r) => r.id === n.regionId)?.name;
  const unrest = ['Calme', 'Manifestations', 'Troubles de masse', 'Risque de renversement'];
  switch (e.type) {
    case 'regime-change':
      return [
        'Chute du gouvernement · ' + name,
        n.severity === 'defeat'
          ? 'Votre régime est renversé. La partie se termine selon les règles de ce scénario.'
          : 'Un nouveau régime prend le pouvoir.',
      ];
    case 'regime-survived':
      return ['Le gouvernement tient · ' + name, unrest[e.tier] + '. La crise se poursuit.'];
    case 'unrest-started':
      return ['Troubles · ' + name, unrest[e.tier] + '. Les grèves pèsent sur la production.'];
    case 'unrest-escalated':
      return ['Aggravation des troubles · ' + name, unrest[e.tier] + '.'];
    case 'unrest-ended':
      return ['Retour au calme · ' + name, 'Les troubles ont pris fin.'];
    case 'sovereign-default':
      return [
        'Défaut souverain · ' + name,
        (e.voluntary ? 'Défaut volontaire. ' : e.forced ? 'Défaut forcé. ' : '') +
          pct(e.haircut) +
          ' de la dette effacée. Accès au crédit suspendu temporairement.',
      ];
    case 'market-access-lost':
      return [
        'Marchés fermés · ' + name,
        'Au taux de ' + pct(e.rate) + ', l’État ne peut plus emprunter sur le marché.',
      ];
    case 'market-access-restored':
      return ['Retour sur les marchés · ' + name, 'Accès au crédit rétabli au taux de ' + pct(e.rate) + '.'];
    case 'missed-payment':
      return [
        'Échéance impayée · ' + name,
        'Service de la dette incomplet. Les intérêts impayés s’ajoutent à la dette. Semaines consécutives sans paiement intégral · ' +
          e.consecutive,
      ];
    case 'money-created':
      return [
        'Création monétaire · ' + name,
        'La banque centrale a créé de la monnaie pour le Trésor sur ordre du gouvernement.',
      ];
    case 'firm-bankruptcy':
      return [
        'Faillite · ' + zone,
        (labels[e.sectorId] ?? e.sectorId) + ' · ' + pct(e.capacityShare) + ' des capacités locales du secteur.',
      ];
    case 'zone-occupied':
      return [
        'Occupation · ' + zone,
        country(e.occupierId) +
          ' contrôle désormais l’économie de ' +
          zone +
          '. La souveraineté reste à ' +
          country(e.sovereignId) +
          '.',
      ];
    case 'zone-liberated':
      return ['Libération · ' + zone, country(e.sovereignId) + ' reprend le contrôle du territoire.'];
    case 'zone-annexed':
      return [
        'Annexion · ' + zone,
        'La souveraineté passe de ' + country(e.formerOwnerId) + ' à ' + country(e.ownerId) + '.',
      ];
    case 'sabotage':
      return [
        'Sabotage · ' + zone,
        (labels[e.goodId] ?? e.goodId) + ' · ' + pct(e.share) + ' des installations détruites.',
      ];
    case 'occupation-revolt':
      return ['Révolte · ' + zone, 'La population se soulève contre ' + country(e.occupierId) + '.'];
    case 'occupation-revolt-ended':
      return ['Fin de la révolte · ' + zone, 'La révolte ouverte a pris fin.'];
    default:
      return [n.title, n.message];
  }
}
