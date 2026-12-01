import type { PlayerDrafts } from '../game/playerDrafts.ts';
import type { CollectiveOrder } from '../game/strategicLand.ts';

// Older strategic envelopes can hold individual commands. Display them alongside
// bundles, retaining their original representation until the player replaces them.
export function pendingFormations(drafts: PlayerDrafts, week: number) {
  const bundles = drafts.collective ?? [];
  const used = new Set(bundles.map(order => order.id));
  const individual = new Map<string, PlayerDrafts['military'][number]>();
  const orders = [...bundles];
  for (const command of drafts.military) {
    let id = 'individual/' + command.divisionId;
    while (used.has(id)) id += '/';
    used.add(id);
    individual.set(id, command);
    orders.push({ id, week, countryId: command.countryId, divisionIds: [command.divisionId], action: command.order });
  }
  return { orders, individual };
}

export function updatePendingFormations(drafts: PlayerDrafts, pending: ReturnType<typeof pendingFormations>, next: readonly CollectiveOrder[]): PlayerDrafts {
  const retained = new Set(next.map(order => order.id));
  return {
    ...drafts,
    military: [...pending.individual].filter(([id]) => retained.has(id)).map(([,command]) => command),
    collective: next.filter(order => !pending.individual.has(order.id)),
  };
}
