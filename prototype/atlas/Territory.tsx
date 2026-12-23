import { useState } from 'react';
import type { Match } from './session';
import type { RegionEconomyView } from '../../src/game/economyBridge';
import { mapAreas, modes, mood, num, pct, total } from './layers';
import { Flag, I } from './Symbols';
import { labels } from './Reports';
import './territory.css';

type Props = {
  match: Match;
  ids: string[];
  onSelect: (ids: string[]) => void;
  onMode: (mode: number) => void;
  onWatch: (ids: string[], add: boolean) => void;
  watch: string[];
  crisisOpen: boolean;
  onCrisis: (open: boolean) => void;
};

const rate = (n: number) => (n > 0 && n < 0.00005 ? '< 0,005 %' : pct(n));
const delta = (n: number) =>
  (n > 0 ? '+' : n < 0 ? '−' : '') + (n && Math.abs(n) < 0.005 ? '< 0,005' : num(Math.abs(n)));

// UI examples for the population branch of GAME VISION 2.0 §6.
// They are deliberately independent of the economic indicators and game commands.
const responses = [
  [
    'Intervention militaire',
    'L’opération pèserait sur le budget et pourrait perturber l’activité locale.',
    'Les forces engagées seraient moins disponibles ailleurs. L’issue reste incertaine.',
    'Le soutien de la population et des élites pourrait évoluer, y compris dans les autres territoires.',
  ],
  [
    'Sécession',
    'Les recettes et les ressources du territoire changeraient de périmètre.',
    'Le partage des unités, des stocks et des capacités de recrutement reste à définir.',
    'La puissance perdrait son autorité sur ce territoire. Perdre le dernier entraînerait la défaite.',
  ],
  [
    'Concession intégrale',
    'Les cinq mesures engageraient des ressources publiques.',
    'Ces engagements modifieraient les moyens disponibles pour la défense.',
    'Le territoire resterait rattaché à la puissance. Les élites pourraient réagir autrement que la population.',
  ],
];

function Demands({ name }: { name: string }) {
  const [index, setIndex] = useState(0);
  return (
    <section className="ter-brief">
      <strong>Mobilisation de la population</strong>
      <p>
        Exemple fictif à {name}. Les habitants contestent le coût de la vie et leur faible participation aux
        décisions locales.
      </p>
      <ol>
        <li>Plafonner le prix des denrées essentielles.</li>
        <li>Réduire le coût des transports locaux.</li>
        <li>Financer une permanence médicale.</li>
        <li>Publier les dépenses du territoire.</li>
        <li>Consulter les habitants avant le vote du budget.</li>
      </ol>
      <b>Comparer trois réponses</b>
      <small>Aperçu uniquement. Aucune décision ne sera envoyée au moteur.</small>
      <div className="ter-answers" role="group" aria-label="Réponses fictives">
        {responses.map(([label], i) => (
          <button key={label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>
            {label}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {['Économie', 'Armée', 'Politique'].map((topic, i) => (
          <p key={topic}>
            <b>{topic}</b> {responses[index][i + 1]}
          </p>
        ))}
      </div>
    </section>
  );
}

function Comparison({
  rows,
  active,
  focus,
  remove,
}: {
  rows: RegionEconomyView[];
  active: string;
  focus: (id: string) => void;
  remove: (id: string) => void;
}) {
  const [sort, setSort] = useState({ key: 0, desc: false });
  const data = rows.map((r) => ({ ...r, values: [r.name, r.population, total(r.sectors), r.deprivation] }));
  const direction = sort.desc ? -1 : 1;
  data.sort((a, b) => {
    const x = a.values[sort.key],
      y = b.values[sort.key];
    return (
      direction *
      (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr'))
    );
  });
  return (
    <table aria-label="Comparaison des territoires sélectionnés">
      <thead>
        <tr>
          {['Territoire', 'Hab. (M)', 'Prod.', 'Privation'].map((label, key) => (
            <th
              key={label}
              scope="col"
              aria-sort={sort.key !== key ? 'none' : sort.desc ? 'descending' : 'ascending'}
            >
              <button
                type="button"
                title={'Trier par ' + label}
                onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : key !== 0 })}
              >
                {label}
                {sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((r) => (
          <tr key={r.regionId} className={r.regionId === active ? 'ter-active' : ''}>
            <th scope="row">
              <div className="ter-rowname">
                <button
                  type="button"
                  aria-label={'Retirer ' + r.name + ' de la comparaison'}
                  title="Retirer de la comparaison"
                  onClick={() => remove(r.regionId)}
                >
                  <I name="close" size={14} />
                </button>
                <button type="button" className="ter-link" onClick={() => focus(r.regionId)}>
                  {r.name}
                </button>
              </div>
            </th>
            <td>{num(r.population)}</td>
            <td>{num(total(r.sectors))}</td>
            <td>{rate(r.deprivation)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Sectors({ region, previous }: { region: RegionEconomyView; previous?: RegionEconomyView }) {
  const [order, setOrder] = useState('output');
  const [short, setShort] = useState(false);
  const rows = region.sectors
    .filter((r) => !short || r.goodsShort.length)
    .map((s) => {
      const prior = previous?.sectors.find((p) => p.sectorId === s.sectorId);
      return { ...s, name: labels[s.sectorId] ?? s.name, change: prior ? s.output - prior.output : null };
    });
  rows.sort((a, b) =>
    order === 'name'
      ? a.name.localeCompare(b.name, 'fr')
      : order === 'capacity'
        ? b.capacity - a.capacity
        : order === 'delta'
          ? (a.change ?? 0) - (b.change ?? 0)
          : b.output - a.output,
  );
  return (
    <details>
      <summary>Production par secteur · {region.sectors.length}</summary>
      <div className="ter-tools">
        <select aria-label="Trier les secteurs" value={order} onChange={(e) => setOrder(e.target.value)}>
          <option value="output">Production ↓</option>
          <option value="capacity">Capacité ↓</option>
          <option value="delta" disabled={!previous}>
            Variation ↑
          </option>
          <option value="name">Nom ↑</option>
        </select>
        <label>
          <input type="checkbox" checked={short} onChange={(e) => setShort(e.target.checked)} /> Pénuries
        </label>
      </div>
      <table aria-label="Production hebdomadaire par secteur">
        <thead>
          <tr>
            <th>Secteur</th>
            <th>Prod.</th>
            <th>Capacité</th>
            <th>Δ hebdo.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.sectorId}>
              <th scope="row">
                {s.name}
                {s.goodsShort.length > 0 && (
                  <small className="ter-alert">{s.goodsShort.map((g) => labels[g] ?? g).join(', ')}</small>
                )}
              </th>
              <td>{num(s.output)}</td>
              <td>{num(s.capacity)}</td>
              <td className={s.change && s.change < 0 ? 'ter-alert' : ''}>
                {s.change === null ? '—' : delta(s.change)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <small>Aucun secteur pour ce filtre.</small>}
      <small>
        Production brute et capacité à prix constants, en unités illustratives. Les biens signalés ont un indice de
        pénurie supérieur à 5 %. Le tiret indique une comparaison indisponible.
      </small>
    </details>
  );
}

export function Territory({ match, ids, onSelect, onMode, onWatch, watch, crisisOpen, onCrisis }: Props) {
  const { game, economy, history } = match;
  const { week, regions } = economy.session.summary;
  const find = (id: string) => regions.find((r) => r.regionId === id);
  const selection = [...new Set(ids)].filter((id) => find(id));
  const r =
    find(selection.at(-1) ?? '') ?? regions.find((z) => z.controllerId === game.playerCountryId) ?? regions[0];
  if (!r) return <p>Aucun territoire disponible.</p>;
  const id = r.regionId;
  if (!selection.length) selection.push(id);
  const multiple = selection.length > 1;
  const remaining = regions.filter((row) => !selection.includes(row.regionId));
  const followed = selection.filter((x) => watch.includes(x));
  const allWatched = followed.length === selection.length;
  const areas = mapAreas(match, 0);
  const crisisIndex = areas.findIndex((a) => a.crisis);
  const index = areas.findIndex((a) => a.id === id);
  const opinions = mood(index, crisisIndex);
  const authority = (country: string) => game.countries.find((c) => c.id === country)?.name ?? 'N/D';
  const previous = history.find((w) => w.week === week - 1)?.regions.find((z) => z.regionId === id);
  const focus = (next: string) => onSelect([...selection.filter((x) => x !== next), next]);
  const layer = (i: number, label: string) => (
    <button
      type="button"
      className="ter-link"
      title={'Afficher la carte · ' + modes[i][0]}
      onClick={() => onMode(i)}
    >
      <I name={modes[i][1]} size={15} />
      {label}
    </button>
  );
  return (
    <div className="ter-panel">
      <div className="ter-head">
        <Flag id={r.controllerId} />
        <strong>{r.name}</strong>
        <button
          type="button"
          className="ter-follow"
          aria-pressed={allWatched}
          title="Suivi local à cette partie, sans effet sur la simulation"
          onClick={() => onWatch(selection, !allWatched)}
        >
          <I name={allWatched ? 'check' : 'bookmark'} size={15} />
          {allWatched ? 'Ne plus suivre' : 'Suivre'}
          {multiple ? ' · ' + selection.length : ''}
        </button>
      </div>
      <div className="ter-tools">
        {remaining.length > 0 && (
          <select
            aria-label="Ajouter un territoire à la comparaison"
            value=""
            onChange={(e) => focus(e.target.value)}
          >
            <option value="" disabled>
              Comparer avec…
            </option>
            {remaining.map((z) => (
              <option key={z.regionId} value={z.regionId}>
                {z.name}
              </option>
            ))}
          </select>
        )}
        {multiple && (
          <button type="button" className="ter-link" onClick={() => onSelect([id])}>
            Isoler {r.name}
          </button>
        )}
        {watch.length > 0 && (
          <button type="button" className="ter-link" onClick={() => onSelect(watch)}>
            Suivi local · {watch.length}
          </button>
        )}
      </div>
      {multiple && (
        <>
          <Comparison
            rows={selection.map((x) => find(x)!)}
            active={id}
            focus={focus}
            remove={(rid) => onSelect(selection.filter((x) => x !== rid))}
          />
          <small>Choisissez un nom pour ouvrir sa fiche sans perdre la sélection.</small>
        </>
      )}
      {areas[index]?.crisis && (
        <>
          <button
            type="button"
            className="ter-crisis"
            aria-expanded={crisisOpen}
            onClick={() => onCrisis(!crisisOpen)}
          >
            <I name="warn" size={17} /> Revendications locales <small>Démo</small>
            <I name={crisisOpen ? 'minus' : 'plus'} size={15} />
          </button>
          {crisisOpen && <Demands name={r.name} />}
        </>
      )}
      <div className="ter-tools">
        <strong>Conditions de vie</strong>
        <small>Semaine {week}</small>
      </div>
      <div className="ter-strip">
        <div>
          {layer(3, 'Population')}
          <b>{num(r.population)} M</b>
        </div>
        <div>
          {layer(2, 'Production')}
          <b>{num(total(r.sectors))}</b>
        </div>
        <div>
          {layer(5, 'Privation')}
          <b>{rate(r.deprivation)}</b>
        </div>
      </div>
      <small>
        Production hebdomadaire à prix constants. La privation mesure la part des besoins essentiels non satisfaits.
      </small>
      <Sectors key={id} region={r} previous={previous} />
      <div className="ter-tools">
        <strong>Statut territorial</strong>
        {layer(0, 'Carte politique')}
      </div>
      <dl>
        <div>
          <dt>Souveraineté</dt>
          <dd>{authority(r.legalOwnerId)}</dd>
        </div>
        <div>
          <dt>Contrôle militaire</dt>
          <dd>{authority(areas[index]?.owner)}</dd>
        </div>
        <div>
          <dt>Contrôle économique</dt>
          <dd>{authority(r.controllerId)}</dd>
        </div>
        {r.occupied && (
          <div className="ter-alert">
            <dt>Résistance à l’occupation</dt>
            <dd>{rate(r.resistance)}</dd>
          </div>
        )}
        <div>
          <dt>Autorité politique</dt>
          <dd>N/D</dd>
        </div>
        <div>
          <dt>Influence étrangère</dt>
          <dd>N/D</dd>
        </div>
      </dl>
      <div className="ter-tools">
        <strong>Opinion locale</strong>
        <small className="ter-demo">Démo fictive · sur 100</small>
      </div>
      <table aria-label="Quatre indicateurs politiques fictifs">
        <thead>
          <tr>
            <th>Groupe</th>
            <th>Contentement</th>
            <th>Soutien</th>
          </tr>
        </thead>
        <tbody>
          {['Population', 'Élites'].map((group, i) => (
            <tr key={group}>
              <th scope="row">{layer(i + 6, group)}</th>
              {opinions.slice(2 * i, 2 * i + 2).map((value, k) => (
                <td key={k}>
                  <div className="ter-gauge">
                    <span aria-hidden="true">
                      <i style={{ width: value + '%' }} />
                    </span>
                    {value}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        Le contentement porte sur les conditions de vie ou d’activité. Le soutien exprime la fidélité au dirigeant.
        Valeurs fixes, indépendantes du moteur.
      </small>
    </div>
  );
}
