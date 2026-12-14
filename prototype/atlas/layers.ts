import type { Match } from './session';
import { relationshipValue } from '../../src/game/diplomacy';
export const factions: Record<string, string> = { alden: '#4093b4', belora: '#bf805a', cyrin: '#619c7b' };
export const modes = [
  ['Politique', 'world', 'Contrôle des territoires'],
  ['Militaire', 'shield', 'Effectifs présents'],
  ['Économie', 'graph', 'Production à prix constants'],
  ['Démographie', 'people', 'Population en millions'],
  ['Diplomatie', 'laurel', 'Relation avec le joueur'],
  ['Logistique', 'route', 'Besoins essentiels non satisfaits'],
  ['Population', 'heart', 'Contentement · soutien'],
  ['Élites', 'gem', 'Contentement · soutien'],
  ['Relief', 'terrain', 'Relief illustré, altitude indisponible'],
  ['Ressources et industrie', 'factory', 'Production à prix constants'],
] as const;
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
export const num = (n: number) => decimal.format(n);
export const pct = (n: number) => num(100 * n) + ' %';
export const total = (rows: { output: number }[]) => rows.reduce((s, x) => s + x.output, 0);
// Non-simulated wires for the four political indicators. Never sent to a command API.
const example = [
  [68, 74, 57, 51],
  [31, 42, 71, 64],
  [58, 69, 41, 59],
  [82, 61, 68, 71],
  [44, 56, 39, 62],
  [73, 81, 52, 43],
];
export function mood(index: number, crisis: number) {
  return example[(index - crisis + 7) % 6];
}
export type Area = {
  id: string;
  name: string;
  owner: string;
  color: string;
  text: string;
  value: number;
  crisis: boolean;
};
export function mapAreas(m: Match, mode: number, sector = 'heavy_industry'): Area[] {
  const { game, economy } = m,
    player = game.playerCountryId!;
  const crisis = game.regions.findIndex(
    (r) =>
      r.id ===
      ({ alden: 'reed-coast', belora: 'silver-hills', cyrin: 'dawn-ridge' } as Record<string, string>)[player],
  );
  const rows = game.regions.map(({ id, name, ownerId: owner }, i) => {
    const r = economy.session.summary.regions.find((r) => r.regionId === id)!;
    const votes = mood(i, crisis);
    const v = [
      0,
      game.divisions.filter((d) => d.regionId === id).reduce((s, d) => s + d.manpower, 0),
      total(r.sectors),
      r.population,
      owner === player ? 0 : relationshipValue(game, player, owner),
      r.deprivation,
      votes[0],
      votes[2],
      0,
      r.sectors.find((x) => x.sectorId === sector)?.output ?? 0,
    ][mode];
    const text =
      mode === 0
        ? game.countries.find((c) => c.id === owner)!.name
        : mode === 3
          ? num(v) + ' M'
          : mode === 4 && owner === player
            ? 'Votre puissance'
            : mode === 5
              ? pct(v)
              : mode === 6 || mode === 7
                ? v + ' · ' + votes[mode === 6 ? 1 : 3]
                : mode === 8
                  ? ''
                  : num(v);
    return { id, name, owner, color: factions[owner], text, value: v, crisis: i === crisis };
  });
  const max = Math.max(...rows.map((r) => r.value)),
    min = Math.min(...rows.map((r) => r.value));
  for (const r of rows) {
    const ratio = max === min ? 0.5 : (r.value - min) / (max - min);
    if (mode === 4)
      r.color = r.owner === player ? '#dca748' : r.value === 0 ? '#889aac' : r.value < 0 ? '#c55751' : '#48b590';
    else if (mode === 6 || mode === 7) r.color = r.value < 45 ? '#c66551' : r.value < 65 ? '#b99655' : '#5cb397';
    else if (mode !== 0 && mode !== 8)
      r.color = 'hsl(' + [0, 210, 165, 204, 0, 14, 0, 0, 0, 271][mode] + ' 49% ' + (76 - 46 * ratio) + '%)';
  }
  return rows;
}
