import { scaled } from './units.ts';
import { taxes } from './ledger.ts';
import type { Fact, Policy, Source, Tax, TaxContract, Week } from './ledger.ts';
import { natural, requireThat, unique } from './territory.ts';
import type { World } from './territory.ts';

// Independent of the posting path. Replay the opening policy, then only
// decisions actually accepted at the preceding weekly boundaries.
export class TaxTrail {
  readonly #rates = new Map<string, Policy['rates']>();
  readonly #partial?: Tax[];

  constructor(world: World, contract: TaxContract) {
    if (contract.kind === 'historical') {
      unique(contract.categories, 'historical categories');
      requireThat(contract.categories.length && contract.categories.every(t => taxes.includes(t)),
        'Invalid historical categories');
      this.#partial = contract.categories;
      return;
    }
    requireThat(contract.kind === 'campaign', 'Unknown fiscal contract');
    for (const row of contract.initial) {
      requireThat(!this.#rates.has(row.territory) &&
        taxes.every(t => natural(row.rates[t]) <= 10000), 'Invalid D0 rates');
      this.#rates.set(row.territory, { ...row.rates });
    }
    requireThat(this.#rates.size === world.territories.length &&
      world.territories.every(t => this.#rates.has(t.id)), 'Missing D0 rates');
  }

  inspect(facts: Fact[], sources?: Source[]) {
    if (this.#partial) {
      const expected = this.#partial;
      requireThat(sources === undefined && facts.every(f => f.taxes.length === expected.length &&
        expected.every(t => f.taxes.some(line => line.kind === t))), 'Incomplete historical contract');
      return;
    }
    requireThat(sources && sources.length === facts.length, 'Incomplete fiscal sources');
    for (let i = 0; i < facts.length; i++) {
      const f = facts[i], source = sources[i], rates = this.#rates.get(f.territory);
      requireThat(rates && source.length === 10 && f.taxes.length === 3 &&
        source[0] === f.day && source[1] === f.province && source[2] === f.currency &&
        source[3] === f.amount && f.id === JSON.stringify(['production', source[0], source[1]]),
        'Fiscal source mismatch ' + f.id);
      for (let k = 0; k < 3; k++) {
        const kind = taxes[k], line = f.taxes[k], base = source[5 + 2 * k] as number;
        requireThat(line.kind === kind && line.payer === source[4 + 2 * k] &&
          line.basisPoints === rates[kind] && line.base === base &&
          BigInt(natural(base)) * BigInt(rates[kind]) === scaled(line),
          'Fiscal line mismatch ' + f.id + '/' + kind);
      }
    }
  }

  week(week: Week, claim: (id: string) => void) {
    this.inspect(week.facts, week.sources);
    if (this.#partial) {
      requireThat(week.decisions === undefined, 'Unexpected historical decisions');
      return;
    }
    requireThat(Array.isArray(week.decisions), 'Missing fiscal decisions');
    for (const decision of week.decisions) {
      claim(decision.id);
      const rates = this.#rates.get(decision.territory);
      requireThat(rates && decision.effectiveDay === week.closeDay + 1 &&
        taxes.includes(decision.tax) && natural(decision.basisPoints) <= 10000,
        'Invalid decision ' + decision.id);
      rates[decision.tax] = decision.basisPoints;
    }
  }
}
