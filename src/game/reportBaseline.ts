import type { CountryEconomyView } from '../../economy-engine/src/integration/index.ts';
import type { GameState } from './models.ts';
import type { StrategicComparison } from './strategicCommandView.ts';
import { isSaveObject } from './saveValidation.ts';

const indicators = ['gdpReal', 'inflation', 'unemployment', 'stability', 'debt', 'debtToGdp'] as const satisfies readonly (keyof CountryEconomyView)[];
const budgetLines = ['balance', 'revenue', 'expenditure'] as const satisfies readonly (keyof CountryEconomyView['budget'])[];
const taxes = ['income', 'consumption', 'corporate'] as const satisfies readonly (keyof CountryEconomyView['fiscal']['taxes'])[];
const spending = ['administration', 'social', 'military', 'infrastructure'] as const satisfies readonly (keyof CountryEconomyView['fiscal']['spending'])[];

/** Only the prior observations needed to compare the latest report's figures. */
export type ReportBaseline = Partial<Pick<CountryEconomyView, typeof indicators[number] | 'regionIds'>> & {
  strategic?: StrategicComparison;
  budget?: Partial<Pick<CountryEconomyView['budget'], typeof budgetLines[number]>>;
  fiscal?: {
    taxes?: Partial<CountryEconomyView['fiscal']['taxes']>;
    spending?: Partial<CountryEconomyView['fiscal']['spending']>;
  };
};

function finiteFields<K extends string>(value: unknown, keys: readonly K[]): Partial<Record<K, number>> {
  const fields: Partial<Record<K, number>> = {};
  if (!isSaveObject(value)) return fields;
  for (const key of keys) {
    const field = value[key];
    if (typeof field === 'number' && Number.isFinite(field)) fields[key] = field;
  }
  return fields;
}

function strategicComparison(value: unknown, game: GameState): StrategicComparison | undefined {
  if (!game.strategicLand || !game.playerCountryId || !isSaveObject(value) ||
    value.countryId !== game.playerCountryId || value.week !== game.week - 1) return;
  const owned = new Set(game.divisions.filter(d => d.ownerId === game.playerCountryId).map(d => d.id));
  const regions = new Set(game.regions.map(region => region.id));
  const retreats = new Set(game.strategicLand.events.filter(e => e.countryId === game.playerCountryId &&
    e.kind === 'retreat' && e.divisionId && owned.has(e.divisionId)).map(e => e.divisionId!));
  const ids = (input: unknown, allowed: Set<string>): input is string[] => Array.isArray(input) &&
    input.length <= allowed.size && input.every(id => allowed.has(id)) && new Set(input).size === input.length;

  if (!ids(value.orderedWithdrawals, retreats) || !ids(value.endedTargets, regions) ||
    !ids(value.repelledTargets, new Set(value.endedTargets)) || !ids(value.lostControl, regions)) return;
  const sent = value.reinforcements;
  if (!Array.isArray(sent) || sent.length > owned.size || !sent.every(entry => isSaveObject(entry) &&
    typeof entry.divisionId === 'string' && owned.has(entry.divisionId) && typeof entry.regionId === 'string' && regions.has(entry.regionId)) ||
    new Set(sent.map(entry => entry.divisionId)).size !== sent.length) return;
  return { countryId: game.playerCountryId, week: game.week - 1, orderedWithdrawals: value.orderedWithdrawals,
    endedTargets: value.endedTargets, repelledTargets: value.repelledTargets, lostControl: value.lostControl,
    reinforcements: sent.map(({ divisionId, regionId }) => ({ divisionId, regionId })) };
}

/** Project the official view, or validate the optional comparison data in a save. */
export function reportBaseline(value: unknown, game: GameState): ReportBaseline {
  if (!isSaveObject(value)) return {};
  const result: ReportBaseline = finiteFields(value, indicators);
  const comparison = strategicComparison(value.strategic, game);
  if (comparison) result.strategic = comparison;
  const budget = finiteFields(value.budget, budgetLines);
  if (Object.keys(budget).length) result.budget = budget;
  if (Array.isArray(value.regionIds) && value.regionIds.every(id => typeof id === 'string')) result.regionIds = value.regionIds;
  if (isSaveObject(value.fiscal)) {
    const taxRates = finiteFields(value.fiscal.taxes, taxes);
    const spendingShares = finiteFields(value.fiscal.spending, spending);
    if (Object.keys(taxRates).length || Object.keys(spendingShares).length) {
      result.fiscal = { taxes: taxRates, spending: spendingShares };
    }
  }
  return result;
}
