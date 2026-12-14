import { createInitialState } from '../../src/game/initialState';
import { selectCountry } from '../../src/game/selectCountry';
import {
  startEconomy,
  advanceGameWeek,
  type EconomyRuntime,
  type EconomySnapshot,
} from '../../src/game/economyBridge';
import { emptyDrafts, type PlayerDrafts } from '../../src/game/playerDrafts';
import { reviewFiscalDraft } from '../../src/ui/fiscalDraft';
import type { GameState } from '../../src/game/models';

export type Summary = EconomySnapshot['session']['summary'];
export type Match = {
  game: GameState;
  economy: EconomySnapshot;
  runtime: EconomyRuntime;
  drafts: PlayerDrafts;
  history: Summary[];
  log: EconomySnapshot['notices'];
};
export const initial = createInitialState();
export function begin(country: string, runtime: EconomyRuntime): Match {
  const game = selectCountry(createInitialState(), country);
  const economy = startEconomy(runtime, game);
  return {
    game,
    economy,
    runtime,
    drafts: emptyDrafts(),
    history: [economy.session.summary],
    log: economy.notices,
  };
}
// Sole writer to the paired game & economy session. Nothing in the renderer can advance time.
export function step(m: Match): Match {
  const { runtime, game, economy, drafts } = m;
  const policy = reviewFiscalDraft(runtime.api, economy, drafts.fiscal);
  if (!policy || policy.error) throw Error(policy?.error || 'Vérifiez votre politique budgétaire.');
  const orders = drafts.diplomacy ? [...drafts.military, drafts.diplomacy] : drafts.military;
  const next = advanceGameWeek(runtime, game, economy, orders, policy.commands);
  return {
    ...next,
    runtime,
    drafts: emptyDrafts(),
    history: [...m.history, next.economy.session.summary].slice(-156),
    log: [...next.economy.notices, ...m.log].slice(0, 250),
  };
}
