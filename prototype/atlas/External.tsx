import { useState } from 'react';
import {
  applyDiplomaticCommand,
  DIPLOMACY_PARAMETERS,
  parseDiplomaticCommand,
  relationshipValue,
  visibleDiplomaticMessages,
} from '../../src/game/diplomacy.ts';
import type { DiplomaticCommand, DiplomaticMessage, GameState } from '../../src/game/models.ts';
import type { EconomySnapshot, RegionEconomyView } from '../../src/game/economyBridge.ts';
import { labels } from './Reports.tsx';
import { Flag, I } from './Symbols.tsx';
import './external.css';

type Props = {
  mode: 'diplomacy' | 'logistics' | 'research';
  game: GameState;
  economy: EconomySnapshot;
  order: DiplomaticCommand | null;
  onOrder: (cmd: DiplomaticCommand | null) => void;
  onRegion: (id: string) => void;
};

const signed = new Intl.NumberFormat('fr-FR', { signDisplay: 'exceptZero' }).format;
const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format;
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 }).format;
const rate = (n: number) => (n > 0 && n < 0.0005 ? '< 0,05 %' : percent(n));
const country = (game: GameState, id: string) => game.countries.find((c) => c.id === id)?.name ?? id;
const tone = (n: number) => (n > 0 ? 'ext-plus' : n < 0 ? 'ext-minus' : '');
const stance = { goodwill: 'Bonne volonté', condemnation: 'Condamnation' };
const status = { accepted: 'acceptée', rejected: 'refusée', pending: 'en attente' };
const latest = (m: DiplomaticMessage) => (m.visibility === 'public' ? m.week : (m.resolvedWeek ?? m.week));

// Preserve the original engine message in the tooltip and fall back to it for unknown reasons.
function reason(game: GameState, raw: string) {
  if (raw === 'Player decision.') return 'Décision du joueur.';
  const reply = /^Responding to public (goodwill|condemnation) from (.+)\.$/.exec(raw);
  if (reply)
    return (
      'Réponse à la ' +
      (reply[1] === 'goodwill' ? 'déclaration de bonne volonté' : 'condamnation publique') +
      ' de ' +
      country(game, reply[2]) +
      '.'
    );
  const priorities: Record<string, string> = {
    'Build close partnerships': 'Nouer des partenariats étroits',
    'Repair weak relationships': 'Améliorer les relations fragiles',
    'Cooperate cautiously': 'Coopérer avec prudence',
  };
  if (priorities[raw.slice(0, -1)] && raw.endsWith('.')) return priorities[raw.slice(0, -1)] + '.';
  const decision = /^(.+): (accepted|rejected) at relationship (-?\d+) \(minimum (-?\d+)\)\.$/.exec(raw);
  if (!decision || !priorities[decision[1]]) return raw;
  return (
    priorities[decision[1]] +
    '. Offre ' +
    (decision[2] === 'accepted' ? 'acceptée' : 'refusée') +
    ' à ' +
    decision[3] +
    ' points de relation (minimum ' +
    decision[4] +
    ').'
  );
}

function actionText(cmd: DiplomaticCommand) {
  if (cmd.type === 'declare') return stance[cmd.stance];
  if (cmd.type === 'offer-cooperation') return 'Proposer une coopération';
  return cmd.response === 'accept' ? 'Accepter' : 'Refuser';
}

// Dry-run the engine's pure operation to show only its direct, clamped change.
// No UI change commits a week or predicts a response by another participant.
function review(game: GameState, cmd: DiplomaticCommand, visible: DiplomaticMessage[]) {
  try {
    const input = parseDiplomaticCommand(cmd);
    if (
      game.playerCountryId !== input.countryId ||
      !game.countries.some((c) => c.id === input.countryId && c.controller === 'player')
    )
      return;
    const target =
      input.type === 'respond-offer'
        ? visible.find(
            (m) =>
              m.id === input.offerId &&
              m.visibility === 'private' &&
              m.status === 'pending' &&
              m.toId === input.countryId,
          )?.fromId
        : input.targetId;
    if (!target) return;
    const after = applyDiplomaticCommand(game, input);
    const delta =
      relationshipValue(after, input.countryId, target) - relationshipValue(game, input.countryId, target);
    return { input, target, delta };
  } catch {
    return;
  }
}

function Diplomacy({ game, economy, order, onOrder }: Props) {
  const [partner, setPartner] = useState('');
  const [scope, setScope] = useState('');
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(8);
  const me = game.playerCountryId;
  if (!me) return <p>Choisissez une puissance pour consulter sa diplomatie.</p>;
  const messages = visibleDiplomaticMessages(game, me);
  const pending = messages.filter((m) => m.visibility === 'private' && m.status === 'pending');
  const staged = order && review(game, order, messages);
  const peers = game.countries.filter(
    (c) => c.id !== me && game.relations.some((r) => r.countryIds.includes(me) && r.countryIds.includes(c.id)),
  );
  const target =
    peers.find((c) => c.id === partner) ??
    peers.find((c) => c.id === staged?.target) ??
    peers.find((c) => pending.some((m) => m.fromId === c.id && m.toId === me)) ??
    peers[0];
  const offer = target && pending.find((m) => m.fromId === target.id || m.toId === target.id);
  const available = messages
    .filter(
      (m) =>
        (!scope || m.fromId === scope || m.toId === scope) &&
        (!filter ||
          m.visibility === filter ||
          (filter === 'pending' && m.visibility === 'private' && m.status === 'pending')),
    )
    .reverse()
    .sort((a, b) => latest(b) - latest(a));
  const controls = (cmd: DiplomaticCommand) => {
    const checked = review(game, cmd, messages);
    return (
      <button
        type="button"
        className="ext-action"
        disabled={!checked || economy.defeated || !!order}
        onClick={() => checked && onOrder(checked.input)}
      >
        {actionText(cmd)}
        {checked && cmd.type !== 'offer-cooperation' && (
          <b className={tone(checked.delta)}> {signed(checked.delta)}</b>
        )}
      </button>
    );
  };
  return (
    <>
      <div className="ext-line">
        <strong>Relations bilatérales</strong>
        <small>
          {signed(DIPLOMACY_PARAMETERS.minRelationship)} à {signed(DIPLOMACY_PARAMETERS.maxRelationship)}
        </small>
      </div>
      <div className="ext-peers">
        {peers.map((c) => {
          const value = relationshipValue(game, me, c.id);
          const waiting = pending.find((m) => m.fromId === c.id || m.toId === c.id);
          return (
            <button type="button" key={c.id} aria-pressed={target?.id === c.id} onClick={() => setPartner(c.id)}>
              <Flag id={c.id} />
              <span>
                {c.name}
                {waiting && <small>{waiting.toId === me ? 'À traiter' : 'Offre envoyée'}</small>}
              </span>
              <span className="ext-axis" aria-hidden="true">
                <i
                  className={tone(value)}
                  style={{ left: 50 + Math.min(value, 0) / 2 + '%', width: Math.abs(value) / 2 + '%' }}
                />
              </span>
              <b className={tone(value)}>{signed(value)}</b>
            </button>
          );
        })}
      </div>
      {order && (
        <div className="ext-banner ext-line" role="status">
          <span>
            <small>Décision en attente · S{game.week}</small>
            {staged
              ? actionText(staged.input) + ' · ' + country(game, staged.target)
              : 'Décision invalide, retirez-la avant de continuer.'}
          </span>
          <button type="button" className="ext-link" onClick={() => onOrder(null)}>
            Retirer
          </button>
        </div>
      )}
      {economy.defeated ? (
        <p>Campagne terminée. Les échanges restent consultables.</p>
      ) : (
        target && (
          <>
            <div className="ext-line">
              <strong>{target.name}</strong>
              <small>{DIPLOMACY_PARAMETERS.playerActionsPerWeek} décision par semaine</small>
            </div>
            <small>Déclaration publique</small>
            <div className="ext-row">
              {controls({ type: 'declare', countryId: me, targetId: target.id, stance: 'goodwill' })}
              {controls({ type: 'declare', countryId: me, targetId: target.id, stance: 'condemnation' })}
            </div>
            <small>
              Coopération privée
              {offer ? ' · ' + (offer.toId === me ? 'offre reçue' : 'offre envoyée') + ' en S' + offer.week : ''}
            </small>
            {!offer ? (
              <div className="ext-row">
                {controls({ type: 'offer-cooperation', countryId: me, targetId: target.id })}
              </div>
            ) : (
              offer.toId === me && (
                <div className="ext-row">
                  {controls({ type: 'respond-offer', countryId: me, offerId: offer.id, response: 'accept' })}
                  {controls({ type: 'respond-offer', countryId: me, offerId: offer.id, response: 'reject' })}
                </div>
              )
            )}
            <p>
              Les points indiquent l’effet direct au règlement, avant la réaction des autres puissances. La
              coopération ne crée pas d’alliance.
            </p>
          </>
        )
      )}
      <div className="ext-line">
        <strong>Correspondance</strong>
        <small>
          {available.length} sur {messages.length}
        </small>
      </div>
      <div className="ext-row">
        <select
          aria-label="Puissance concernée"
          value={scope}
          onChange={(e) => {
            setScope(e.target.value);
            setLimit(8);
          }}
        >
          <option value="">Tous les pays</option>
          {game.countries.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrer les échanges"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setLimit(8);
          }}
        >
          <option value="">Tout le courrier</option>
          <option value="public">Public</option>
          <option value="private">Privé</option>
          <option value="pending">En attente</option>
        </select>
      </div>
      {!available.length && <p>Aucun échange visible dans cette sélection.</p>}
      {available.slice(0, limit).map((m) => (
        <details className="ext-message" key={m.id}>
          <summary>
            <span>
              S{latest(m)} · {country(game, m.fromId)} → {country(game, m.toId)}
            </span>
            <b className={tone(m.relationshipChange)}>
              {m.visibility === 'private' && m.status === 'pending' ? '…' : signed(m.relationshipChange)}
            </b>
            <small>
              {m.visibility === 'public'
                ? 'Public · ' + stance[m.stance]
                : 'Privé · Coopération ' + status[m.status]}
            </small>
          </summary>
          <p title={m.reason}>
            Motif en S{m.week} · {reason(game, m.reason)}
          </p>
          {m.visibility === 'private' && m.responseReason && (
            <p title={m.responseReason}>
              Réponse en S{m.resolvedWeek} · {reason(game, m.responseReason)}
            </p>
          )}
        </details>
      ))}
      {available.length > limit && (
        <button type="button" className="ext-link" onClick={() => setLimit(limit + 8)}>
          Voir les échanges précédents
        </button>
      )}
    </>
  );
}

type Sector = RegionEconomyView['sectors'][number];
const sectorTitle = (s: Sector) => labels[s.sectorId] ?? s.name;
const scarce = (region: RegionEconomyView) =>
  region.sectors.filter((s) => s.goodsShort.length).sort((a, b) => b.shortage - a.shortage);
const byName = (a: RegionEconomyView, b: RegionEconomyView) => a.name.localeCompare(b.name, 'fr');

function Logistics({ game, economy, onRegion }: Props) {
  const [sort, setSort] = useState('deprivation');
  const [owner, setOwner] = useState('');
  const [region, setRegion] = useState('');
  const { regions, countries, week } = economy.session.summary;
  const rows = regions
    .filter((r) => !owner || r.controllerId === owner)
    .sort(
      (a, b) =>
        (sort === 'deprivation' ? b.deprivation - a.deprivation : sort === 'goods' ? count(b) - count(a) : 0) ||
        byName(a, b),
    );
  const selected = rows.find((r) => r.regionId === region) ?? rows[0];
  const adj = game.regions.find((r) => r.id === selected?.regionId)?.adjacentRegionIds;
  const focus = countries.find((c) => c.countryId === owner) ?? economy.player;
  function count(r: RegionEconomyView) {
    return r.sectors.reduce((n, s) => n + s.goodsShort.length, 0);
  }
  return (
    <>
      <div className="ext-line">
        <strong>Approvisionnement civil</strong>
        <small>S{week}</small>
      </div>
      <p>
        La carte montre la part des besoins essentiels non satisfaits des ménages. Cette mesure ne permet pas de
        localiser une rupture de transport.
      </p>
      <div className="ext-row">
        <select aria-label="Puissance de contrôle" value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">Tous les territoires</option>
          {countries.map((c) => (
            <option key={c.countryId} value={c.countryId}>
              {c.name}
            </option>
          ))}
        </select>
        <select aria-label="Tri des territoires" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="deprivation">Privation ↓</option>
          <option value="goods">Biens en pénurie ↓</option>
          <option value="name">Nom ↑</option>
        </select>
      </div>
      <div className="ext-grid ext-head">
        <span>Territoire</span>
        <span>Privation</span>
        <span>Biens en pénurie</span>
      </div>
      {rows.map((r) => (
        <button
          type="button"
          className="ext-grid"
          key={r.regionId}
          aria-pressed={selected.regionId === r.regionId}
          onClick={() => setRegion(r.regionId)}
        >
          <span>
            {r.name}
            <small>{country(game, r.controllerId)}</small>
          </span>
          <span>{rate(r.deprivation)}</span>
          <span className={count(r) ? 'ext-minus' : ''}>{count(r)}</span>
        </button>
      ))}
      {!selected ? (
        <p>Aucun territoire sous ce contrôle.</p>
      ) : (
        <section className="ext-banner">
          <div className="ext-line">
            <strong>{selected.name}</strong>
            <button type="button" className="ext-link" onClick={() => onRegion(selected.regionId)}>
              <I name="locate" size={15} />
              Sur la carte
            </button>
          </div>
          {!count(selected) && <p>Aucun bien au-dessus du seuil de pénurie de 5 %.</p>}
          {scarce(selected).map((s) => (
            <div className="ext-line" key={s.sectorId}>
              <span>
                {sectorTitle(s)}
                <small>{s.goodsShort.map((g) => labels[g] ?? g).join(', ')}</small>
              </span>
              <b className="ext-minus">{rate(s.shortage)}</b>
            </div>
          ))}
          {!!count(selected) && (
            <p>
              Chaque taux est l’indice lissé du bien le moins disponible du secteur. Les biens listés dépassent 5 %.
            </p>
          )}
          <small>Liaisons directes du scénario</small>
          <div className="ext-links">
            {adj?.map((id) => (
              <button key={id} type="button" className="ext-link" onClick={() => onRegion(id)}>
                {game.regions.find((r) => r.id === id)?.name ?? id} ›
              </button>
            ))}
            {!adj?.length && <small>Aucune liaison renseignée.</small>}
          </div>
        </section>
      )}
      <div className="ext-line">
        <span>
          Réquisitions de transport<small>{focus.name} · dépenses de la semaine, unités du jeu</small>
        </span>
        <b>{amount(focus.budget.detail.transportRequisition)}</b>
      </div>
      <p>
        Le scénario fictif relie chaque paire de voisins par une route. Cette vue ne dispose ni du trafic par
        liaison ni du ravitaillement des formations.
      </p>
    </>
  );
}

function Research({ game, economy, onRegion }: Props) {
  const { regions, week } = economy.session.summary;
  const [sectorId, setSectorId] = useState('manufacturing');
  const [rank, setRank] = useState<'output' | 'capacity' | 'utilization'>('capacity');
  const sectors = economy.player.sectors;
  const active = sectors.find((s) => s.sectorId === sectorId) ?? sectors[0];
  if (!active) return <p>Aucun secteur renseigné pour cette semaine.</p>;
  const rows = regions
    .flatMap((r) => {
      const s = r.sectors.find((sector) => sector.sectorId === active.sectorId);
      return s ? [{ r, s }] : [];
    })
    .sort((a, b) => b.s[rank] - a.s[rank] || byName(a.r, b.r));
  const max = rows[0]?.s[rank] ?? 0;
  return (
    <>
      <div className="ext-line">
        <strong>Étude des filières</strong>
        <small>S{week} · Consultation</small>
      </div>
      <p>
        Comparez les sites de production et ouvrez un territoire sur la carte. Le moteur ne fournit ni projet de
        recherche, ni coût, ni calendrier de découverte.
      </p>
      <div className="ext-row">
        <select
          aria-label="Filière à étudier"
          value={active.sectorId}
          onChange={(e) => setSectorId(e.target.value)}
        >
          {sectors.map((s) => (
            <option key={s.sectorId} value={s.sectorId}>
              {sectorTitle(s)}
            </option>
          ))}
        </select>
      </div>
      <div className="ext-banner">
        <div className="ext-line">
          <strong>{economy.player.name}</strong>
          <small>{sectorTitle(active)}</small>
        </div>
        <div className="ext-line">
          <span>
            <small>Production</small>
            <b>{amount(active.output)}</b>
          </span>
          <span>
            <small>Capacité</small>
            <b>{amount(active.capacity)}</b>
          </span>
          <span>
            <small>Utilisation</small>
            <b>{active.capacity ? rate(active.utilization) : '—'}</b>
          </span>
        </div>
      </div>
      <div className="ext-row">
        {(['capacity', 'output', 'utilization'] as const).map((field, i) => (
          <button
            key={field}
            type="button"
            className="ext-action"
            aria-pressed={rank === field}
            onClick={() => setRank(field)}
          >
            {['Capacité', 'Production', 'Utilisation'][i]}
          </button>
        ))}
      </div>
      {rows.map(({ r, s }) => (
        <button
          type="button"
          key={r.regionId}
          className="ext-site"
          title={'Localiser ' + r.name}
          onClick={() => onRegion(r.regionId)}
        >
          <span>
            {r.name}
            <small>{country(game, r.controllerId)}</small>
          </span>
          <span className="ext-track" aria-hidden="true">
            <i style={{ width: (max ? (s[rank] / max) * 100 : 0) + '%' }} />
          </span>
          <b>{rank === 'utilization' ? (s.capacity ? rate(s.utilization) : '—') : amount(s[rank])}</b>
          <I name="locate" size={15} />
        </button>
      ))}
      <p>
        Production et capacité hebdomadaires à prix constants, en unités du jeu. L’utilisation rapporte la
        production à la capacité. Les barres comparent les territoires au premier de la liste.
      </p>
    </>
  );
}

export function External(props: Props) {
  return (
    <div className="ext-panel" key={props.game.playerCountryId}>
      {props.mode === 'diplomacy' ? (
        <Diplomacy {...props} />
      ) : props.mode === 'logistics' ? (
        <Logistics {...props} />
      ) : (
        <Research {...props} />
      )}
    </div>
  );
}
