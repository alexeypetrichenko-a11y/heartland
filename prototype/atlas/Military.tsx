import { useState } from 'react';
import { createInitialState } from '../../src/game/initialState.ts';
import { validateMilitaryOrder } from '../../src/game/military.ts';
import type { GameState, MilitaryCommand, MilitaryOrder } from '../../src/game/models.ts';
import './military.css';

interface MilitaryProps {
  game: GameState;
  order: MilitaryCommand | null;
  onOrder: (command: MilitaryCommand | null) => void;
  onRegion: (id: string) => void;
  selected: string[];
  onSelect: (ids: string[]) => void;
  demo: boolean;
  onDemo: (value: boolean) => void;
}

const count = new Intl.NumberFormat('fr-FR').format;
const place = (game: GameState, id: string) => game.regions.find((r) => r.id === id)?.name ?? id;
function describe(game: GameState, order: MilitaryOrder) {
  if (order.kind === 'defend') return 'Défendre sur place';
  return (order.kind === 'move' ? 'Rejoindre ' : 'Attaquer ') + place(game, order.targetRegionId);
}

function Locate({ name, locate }: { name: string; locate: () => void }) {
  const hint = 'Localiser ' + name;
  return (
    <button type="button" className="mil-pin" title={hint} aria-label={hint} onClick={locate}>
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      >
        <path d="M12 21S5 14 5 9a7 7 0 0 1 14 0c0 5-7 12-7 12Z" />
        <circle cx="12" cy="9" r="2.5" />
      </svg>
    </button>
  );
}

const messages: Record<string, string> = {
  'Division has no available personnel.': 'Aucun effectif disponible.',
  'Division must be in a friendly region.': 'Division hors du territoire contrôlé.',
  'Target region does not exist.': 'Territoire inconnu.',
  'Target must be an adjacent region.': 'Le territoire choisi doit être adjacent.',
  'Move requires a friendly target region.': 'Destination hors de votre contrôle.',
  'Attack requires an enemy-controlled target region.': 'Cette zone est déjà sous votre contrôle.',
};

// T07 is the sole authority for the list of available actions, including after a capture.
function PartyOrders({ game, order, onOrder, onRegion }: MilitaryProps) {
  const [index, setIndex] = useState(0);
  const [review, setReview] = useState(false);
  const unit = game.divisions.find((d) => d.ownerId === game.playerCountryId);
  if (!unit) return <p>Aucune division sous votre commandement.</p>;
  const candidates: MilitaryOrder[] = [{ kind: 'defend' }];
  for (const region of game.regions) {
    candidates.push({ kind: 'move', targetRegionId: region.id }, { kind: 'attack', targetRegionId: region.id });
  }
  let blocked = '';
  const choices = candidates.filter((option) => {
    try {
      validateMilitaryOrder(game, unit.ownerId, unit.id, option);
      return true;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (option.kind === 'defend') blocked = messages[reason] ?? reason;
      return false;
    }
  });
  const action = choices[index];
  const region = place(game, unit.regionId);
  const last = game.militaryResults.find((event) => event.divisionId === unit.id);
  return (
    <>
      <div className="mil-row">
        <b className="mil-flag">01</b>
        <div className="mil-grow">
          <strong>{unit.name}</strong>
          <small>{region}</small>
        </div>
        <Locate name={region} locate={() => onRegion(unit.regionId)} />
      </div>
      <div className="mil-line">
        <span>Effectif</span>
        <strong>{count(unit.manpower)}</strong>
      </div>
      <div className="mil-line">
        <span>Ordre actif</span>
        <strong>{describe(game, unit.order)}</strong>
      </div>
      {last && (
        <div className="mil-note">
          <b>Semaine {game.week - 1} · </b>
          {last.kind === 'cancelled'
            ? 'Ordre annulé. ' + (messages[last.reason] ?? last.reason)
            : last.kind === 'moved'
              ? 'Arrivée à ' + place(game, last.targetRegionId)
              : place(game, last.targetRegionId) +
                (last.captured ? ' · contrôle acquis' : ' · contrôle inchangé') +
                ' · pertes de votre division ' +
                count(last.attackerCasualties)}
        </div>
      )}
      {order && (
        <div className="mil-note" role="status">
          <b>En attente · S{game.week}</b>
          <div className="mil-tools">
            {describe(game, order.order)}
            <button
              type="button"
              onClick={() => {
                onOrder(null);
                setReview(false);
              }}
            >
              Retirer
            </button>
          </div>
        </div>
      )}
      <div className="mil-tools">
        <strong>Nouvel ordre</strong>
        <small>Semaine {game.week}</small>
      </div>
      {action ? (
        <>
          <select
            aria-label="Ordre de la division"
            value={index}
            onChange={(event) => {
              setIndex(Number(event.target.value));
              setReview(false);
            }}
          >
            {choices.map((option, i) => (
              <option value={i} key={i}>
                {describe(game, option)}
              </option>
            ))}
          </select>
          {review ? (
            <div className="mil-note" role="group" aria-label="Aperçu de l’ordre">
              <b>
                {unit.name} · S{game.week}
              </b>
              <p>
                {region} · {describe(game, action)}
              </p>
              <small>{order ? 'Remplacera l’ordre en attente.' : 'Prendra effet au prochain règlement.'}</small>
              <div className="mil-buttons">
                <button type="button" onClick={() => setReview(false)}>
                  Annuler
                </button>
                <button
                  type="button"
                  className="mil-cta"
                  onClick={() => {
                    onOrder({
                      type: 'set-military-order',
                      divisionId: unit.id,
                      countryId: unit.ownerId,
                      order: action,
                    });
                    setReview(false);
                  }}
                >
                  Confirmer · S{game.week}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="mil-cta" onClick={() => setReview(true)}>
              Vérifier l’ordre
            </button>
          )}
          <small>
            Seuls les ordres validés par le moteur sont proposés. Une attaque peut se poursuivre sur plusieurs
            semaines.
          </small>
        </>
      ) : (
        <small className="mil-alert">{blocked || 'Aucun ordre disponible.'}</small>
      )}
      <details>
        <summary>Portée de cette partie</summary>
        <p>
          Une division par pays. Le moteur de cette partie ne fournit ni état du matériel, ni moral, ni
          organisation, ni fatigue, ni lignes de ravitaillement. L’exercice collectif illustre ces informations
          séparément.
        </p>
      </details>
    </>
  );
}

// Standalone UX storyboard. Values, example eligibility and positions are immutable
// fixtures. No campaign command, clock update or simulation effect is emitted here.
const examples = [
  { n: 12, status: 'Disponible', staff: 24000, kit: 95, morale: 82, org: 90, fatigue: 8 },
  { n: 13, status: 'Disponible', staff: 21200, kit: 88, morale: 79, org: 81, fatigue: 17 },
  { n: 14, status: 'Engagée', staff: 19400, kit: 75, morale: 67, org: 65, fatigue: 32 },
  { n: 15, status: 'Isolée', staff: 16300, kit: 68, morale: 52, org: 49, fatigue: 46 },
];
const actions = [
  { name: 'Défendre sur place', ids: [12, 13, 14, 15] },
  { name: 'Rejoindre le secteur Ocre', ids: [12], reason: 'Secteur non adjacent' },
  { name: 'Attaquer le secteur Iris', ids: [12, 13], reason: 'Déjà engagée' },
  { name: 'Renforcer le front Nacre', ids: [12, 13], reason: 'Déjà sur ce front' },
  { name: 'Se retirer du front Nacre', ids: [14, 15], reason: 'Hors de ce front' },
];
const initialRegions = createInitialState().regions;
export function demoUnits(game: GameState) {
  const origins = initialRegions.filter((r) => r.ownerId === game.playerCountryId);
  return origins.length
    ? examples.map((unit, i) => ({
        id: 'demo-' + unit.n,
        regionId: origins[i % origins.length].id,
        name: 'Division ' + unit.n,
      }))
    : [];
}

function Exercise({ game, selected, onSelect, onRegion }: MilitaryProps) {
  const [index, setIndex] = useState(0);
  const [review, setReview] = useState('');
  const [draft, setDraft] = useState('');
  const action = actions[index];
  const units = demoUnits(game).map((u, i) => ({
    ...u,
    ...examples[i],
    region: place(game, u.regionId),
    eligible: action.ids.includes(examples[i].n),
  }));
  const chosen = units.filter((u) => selected.includes(u.id));
  const strength = count(chosen.reduce((total, u) => total + u.staff, 0));
  const invalid = chosen.some((u) => !u.eligible);
  const origins = [...new Set(chosen.map((u) => u.region))].join(', ');
  const summary = action.name + ' · ' + chosen.map((u) => u.n).join(', ');
  const select = (ids: string[]) => {
    setReview('');
    onSelect(ids);
  };
  return (
    <>
      <small className="mil-gold">Exercice fictif · Semaine 5 · Sans effet sur la partie</small>
      <select
        aria-label="Ordre collectif fictif"
        value={index}
        onChange={(e) => {
          setIndex(Number(e.target.value));
          setReview('');
        }}
      >
        {actions.map((a, i) => (
          <option key={i} value={i}>
            {a.name}
          </option>
        ))}
      </select>
      <div className="mil-tools">
        <strong>
          {chosen.length}/{units.length} · {strength} pers.
        </strong>
        <button type="button" onClick={() => select(units.filter((u) => u.eligible).map((u) => u.id))}>
          Toutes aptes
        </button>
        <button type="button" onClick={() => select([])}>
          Vider
        </button>
      </div>
      <div className="mil-list">
        {units.map((u) => {
          const checked = selected.includes(u.id);
          return (
            <div key={u.id} className={'mil-row' + (checked ? ' mil-checked' : '')}>
              <label>
                <input
                  type="checkbox"
                  checked={checked}
                  aria-label={u.name}
                  onChange={() => select(checked ? selected.filter((id) => id !== u.id) : [...selected, u.id])}
                />
                <b className="mil-flag">{u.n}</b>
                <span className="mil-grow">
                  {u.region}
                  <small className={u.status === 'Isolée' ? 'mil-alert' : ''}>{u.status}</small>
                  {!u.eligible && <small className="mil-alert">{action.reason}</small>}
                </span>
                <strong>{count(u.staff)}</strong>
              </label>
              <Locate name={u.name} locate={() => onRegion(u.regionId)} />
            </div>
          );
        })}
      </div>
      {invalid && (
        <small role="alert" className="mil-alert">
          Groupe refusé. Corrigez la sélection ou l’ordre. Le brouillon reste intact.
        </small>
      )}
      {review === summary && !invalid ? (
        <div className="mil-note" aria-label="Aperçu collectif" role="group">
          <b>{summary}</b>
          <p>
            {origins} · {strength} pers.
          </p>
          <small>{draft ? 'Remplacera le brouillon ci-dessous.' : 'Brouillon fictif, sans exécution.'}</small>
          <div className="mil-buttons">
            <button type="button" onClick={() => setReview('')}>
              Annuler
            </button>
            <button
              type="button"
              className="mil-cta"
              onClick={() => {
                setDraft(summary);
                setReview('');
              }}
            >
              Confirmer · S5
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="mil-cta"
          disabled={invalid || !chosen.length}
          onClick={() => setReview(summary)}
        >
          Vérifier l’ordre collectif
        </button>
      )}
      {draft && (
        <div className="mil-note" role="status">
          <div className="mil-tools">
            <b>Brouillon fictif · S5</b>
            <button type="button" onClick={() => setDraft('')}>
              Retirer
            </button>
          </div>
          {draft}
        </div>
      )}
      <details>
        <summary>Front Nacre · 2 divisions, 1 isolée</summary>
        <p>Ravitaillement fictif des divisions engagées</p>
        <div className="mil-supply">
          <b>Dépôt Ocre</b>
          <svg
            aria-hidden="true"
            width="100%"
            height="58"
            viewBox="0 0 100 58"
            preserveAspectRatio="none"
            fill="none"
            strokeWidth="2"
          >
            <path d="M0 29H28L48 14H100" stroke="var(--green)" />
            <path d="M28 29L48 44H60M85 44H100" stroke="var(--red)" strokeDasharray="4 3" />
            <path d="M65 39L79 49M79 39L65 49" stroke="var(--red)" />
          </svg>
          <div>
            <small>14 · Approvisionnée</small>
            <small className="mil-alert">15 · Liaison coupée</small>
          </div>
        </div>
        <button
          type="button"
          className="mil-link"
          onClick={() => {
            select(['demo-14', 'demo-15']);
            setIndex(4);
          }}
        >
          Sélectionner 14 et 15 pour un retrait
        </button>
      </details>
      <details>
        <summary>État des divisions · données fictives</summary>
        <table>
          <thead>
            <tr>
              {['Nº', 'Matériel', 'Moral', 'Organis.', 'Fatigue'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id}>
                <th>{u.n}</th>
                <td>{u.kit} %</td>
                <td>{u.morale} %</td>
                <td>{u.org} %</td>
                <td>{u.fatigue} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

export function Military(props: MilitaryProps) {
  const { game, demo, onDemo } = props;
  return (
    <div className="mil-panel">
      <div className="mil-modes" role="group" aria-label="Mode militaire">
        <button type="button" aria-pressed={!demo} onClick={() => onDemo(false)}>
          Partie
        </button>
        <button type="button" aria-pressed={demo} onClick={() => onDemo(true)}>
          Exercice collectif
        </button>
      </div>
      {!demo && <PartyOrders key={game.playerCountryId + '-' + game.week} {...props} />}
      <div hidden={!demo}>
        <Exercise key={game.playerCountryId} {...props} />
      </div>
    </div>
  );
}
