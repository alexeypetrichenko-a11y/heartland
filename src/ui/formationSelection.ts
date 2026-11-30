import { militarySelection } from '../game/strategicLand.ts';
import type { Division, GameState } from '../game/models.ts';

// Resolve against the versioned opening roster. Casualties, naming in a restored
// match, transfers and the ordering of surviving formations cannot renumber it.
export function openingNumbers(divisions: readonly Division[]) {
  return new Map(divisions.map(unit => {
    const serial = unit.name.match(/ · Division ([1-9]\d*)$/);
    if (!serial) throw new Error('Missing opening division number for ' + unit.id);
    return [unit.id, Number(serial[1])] as const;
  }));
}

export function campaignUnits(state: GameState, present?: Parameters<typeof militarySelection>[3]) {
  const viewer = state.playerCountryId;
  if (!viewer) return [];
  const ids = state.divisions.filter(unit => unit.ownerId === viewer && unit.manpower > 0).map(unit => unit.id);
  return militarySelection(state, viewer, ids, present);
}

export function selectedFormations(units: ReturnType<typeof campaignUnits>, selected: readonly string[]) {
  const roster = units.filter(unit => selected.includes(unit.id));
  return { roster, count: roster.length, strength: roster.reduce((sum, unit) => sum + unit.strength, 0) };
}
