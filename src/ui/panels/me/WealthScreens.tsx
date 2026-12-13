// The founder's personal money in the « moi » tab: overview cards on the main screen, and the screens
// lifestyle · invest · angels · angel:<id> · company · giving (docs/v1.md section 6).
import { useState, type ReactNode } from 'react';
import type { GameState } from '../../../engine/core/types';
import type { AngelPitch, AngelStake, AssetId, CauseId, WealthState } from '../../../engine/core/wealthTypes';
import { formatDate, formatMoney, yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { founderShare, valuation } from '../../../engine/systems/finance';
import {
  assetDef, assetMin, assetOpen, assetPrice, assetTrend, ASSETS, CAUSES, criticism, eraPrice, FOUNDATION_MIN, giftReputation, GIFT_MIN,
  holdingOf, holdingValue, homeMoveCost, LIFESTYLE, lifestyleCost, lifestyleDef, lifestyleOpen, lifestyleStatus, PITCH_FROM, readWealth,
  savingsRate, tripStrength, wealthParts, type LifestyleDef,
} from '../../../engine/systems/wealth';
import { lifestyleEnergy, lifestyleMorale } from '../../../engine/systems/wealth';
import { store } from '../../../game/store';
import { act as quickAct, Btn, Chip, Dots } from '../../kit';
import { LineChart, thinLabels } from '../common/charts';
import { pct } from '../common/labels';
import { Alert, Empty, Header, Item, Option, Screen, Section, Stepper, useCommand } from '../common/ui';

const back = () => store.open('moi', null);
const num = (v: number, digits = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: digits });
const signed = (v: number, digits = 1) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), digits)}`;
const sharePct = (v: number) => pct(Math.round(v * 1000) / 10, 1);

function Line({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: boolean }) {
  return (
    <div className={`pn-line ${sub ? 'sub' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

/** a command with a confirmation message shown under the button */
function useAction() {
  const { run, error } = useCommand();
  const [done, setDone] = useState<string | null>(null);
  const act = (cmd: Parameters<typeof run>[0], msg: string) => {
    const r = run(cmd, () => setDone(msg));
    if (!r.ok) setDone(null);
  };
  const feedback = (
    <>
      {error && <Alert>{error}</Alert>}
      {done && <Alert tone="ok">{done}</Alert>}
    </>
  );
  return { act, feedback };
}

// ——— main « Moi » screen ———

/** cards of the main « Moi » screen: what the personal money can do */
export function WealthOverview({ g }: { g: GameState }) {
  const w = readWealth(g);
  const day = g.clock.day;
  const parts = wealthParts(g, w);
  const shares = founderShare(g) * valuation(g, DATA);
  const cost = lifestyleCost(w, day);
  const invested = w.holdings.reduce((a, h) => a + h.invested, 0);
  const alive = w.angels.filter((a) => a.status === 'alive').length;
  const home = lifestyleDef(w.home);
  const car = lifestyleDef(w.car);
  return (
    <>
      <Section title="Ton patrimoine" right={formatMoney(g.founder.cash + shares + parts.investments + parts.stakes + parts.property + parts.loan)}>
        <Line label="Argent perso" value={formatMoney(g.founder.cash)} />
        <Line label={`Parts de ${g.company.name}`} value={formatMoney(shares)} />
        <Line label="Placements" value={formatMoney(parts.investments)} />
        <Line label="Participations dans des start-ups" value={formatMoney(parts.stakes)} />
        <Line label="Logement et voiture" value={formatMoney(parts.property)} />
        <Line label="Compte courant dans ta société" value={formatMoney(parts.loan)} />
        <span className="k-muted">
          {cost > 0 ? `Ton train de vie te coûte ${formatMoney(cost)} par mois, pris sur ton argent perso.` : 'Ton train de vie ne te coûte rien de plus que ton appartement.'}
          {w.last && (w.last.spent > 0 || w.last.income > 0) ? ` Le mois dernier : ${formatMoney(w.last.spent)} dépensés, ${formatMoney(w.last.income)} reçus (intérêts, loyers, ventes).` : ''}
        </span>
      </Section>
      <QuickInvest g={g} w={w} />
      <Section title="Ton argent perso">
        <div className="pn-list">
          <Item onClick={() => store.open('moi', 'lifestyle')} label="Train de vie">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Train de vie</b>
              <span className="k-muted">{home?.name ?? 'Ton appartement'}{car ? ` · ${car.name.toLowerCase()}` : ''} · {cost > 0 ? `${formatMoney(cost)} par mois` : 'sans frais en plus'}</span>
            </div>
          </Item>
          <Item onClick={() => store.open('moi', 'invest')} label="Placements">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Placements</b>
              <span className="k-muted">{parts.investments > 0 ? `${formatMoney(parts.investments)} placés, ${formatMoney(parts.investments - invested, { sign: true })} de plus-value` : 'Livret, actions, immobilier, puis crypto'}</span>
            </div>
          </Item>
          <Item onClick={() => store.open('moi', 'angels')} label="Business angel">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Business angel</b>
              <span className="k-muted">{w.pitches.length ? `${w.pitches.length} dossier${w.pitches.length > 1 ? 's' : ''} à étudier · ` : ''}{alive ? `${alive} participation${alive > 1 ? 's' : ''} en vie` : 'Investir dans d’autres start-ups'}</span>
            </div>
            {w.pitches.length > 0 && <Chip tone="accent">{w.pitches.length}</Chip>}
          </Item>
          <Item onClick={() => store.open('moi', 'company')} label="Ta société">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Remettre de l’argent dans {g.company.name}</b>
              <span className="k-muted">Prêt en compte courant ou augmentation de capital{parts.loan > 0 ? ` · ${formatMoney(parts.loan)} prêtés` : ''}</span>
            </div>
          </Item>
          <Item onClick={() => store.open('moi', 'giving')} label="Philanthropie">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Philanthropie</b>
              <span className="k-muted">{w.given > 0 ? `${formatMoney(w.given)} donnés${w.foundation ? ` · ${w.foundation.name}` : ''}` : 'Dons, mécénat, fondation'}</span>
            </div>
          </Item>
        </div>
      </Section>
    </>
  );
}

/** the amount a placement proposes by default: what the personal money allows, capped, at least the minimum */
function defaultAmount(g: GameState, asset: AssetId): number {
  const step = asset === 'realestate' ? 10000 : asset === 'savings' || asset === 'crypto' ? 500 : 1000;
  return Math.max(assetMin(asset, g.clock.day), Math.min(Math.floor(g.founder.cash / step) * step, asset === 'realestate' ? 100000 : 10000));
}

/** placements in one tap from the main screen: one button per open asset with the usual amount */
function QuickInvest({ g, w }: { g: GameState; w: WealthState }) {
  const day = g.clock.day;
  const open = ASSETS.filter((a) => assetOpen(w, a.id, day));
  if (!open.length) return null;
  return (
    <Section title="Placer ton argent perso" right={formatMoney(g.founder.cash)}>
      <div className="pn-list">
        {open.map((a) => {
          const h = holdingOf(w, a.id);
          const value = h ? holdingValue(w, h, day) : 0;
          const amount = defaultAmount(g, a.id);
          const can = amount <= g.founder.cash && amount >= assetMin(a.id, day);
          return (
            <div key={a.id} className="pn-item">
              <div className="pn-grow pn-col" style={{ gap: 1 }}>
                <b className="pn-name">{a.name}</b>
                <span className="k-muted">{value > 0 ? `${formatMoney(value)} placés` : 'Rien de placé'}</span>
              </div>
              <Btn kind="plain" disabled={!can} label={`Placer ${formatMoney(amount)} : ${a.name}`} onClick={() => quickAct({ type: 'wealth/invest', asset: a.id, amount }, `${formatMoney(amount)} placés : ${a.name}.`)}>
                Placer {formatMoney(amount)}
              </Btn>
            </div>
          );
        })}
      </div>
      <Btn kind="plain" onClick={() => store.open('moi', 'invest')}>Cours, montants sur mesure et retraits</Btn>
    </Section>
  );
}

/** the secondary screen of the « moi » tab for this sub, or null */
export function wealthScreen(g: GameState, sub: string | null): ReactNode | null {
  if (sub === 'lifestyle') return <LifestyleScreen g={g} />;
  if (sub === 'invest') return <InvestScreen g={g} />;
  if (sub === 'angels') return <AngelsScreen g={g} />;
  if (sub?.startsWith('angel:')) return <AngelScreen g={g} id={sub.slice(6)} />;
  if (sub === 'company') return <CompanyScreen g={g} />;
  if (sub === 'giving') return <GivingScreen g={g} />;
  return null;
}

// ——— way of life ———

function effects(d: LifestyleDef): string {
  const out: string[] = [];
  if (d.kind === 'home' && d.energy) out.push(`énergie la nuit +${num(d.energy)}`);
  if (d.kind === 'trip') out.push(`énergie +${d.energy}`);
  if (d.morale) out.push(`moral +${d.morale}`);
  if (d.status) out.push(`statut +${d.status}`);
  return out.length ? out.join(', ') : 'aucun effet';
}

function LifestyleScreen({ g }: { g: GameState }) {
  const w = readWealth(g);
  const day = g.clock.day;
  const cost = lifestyleCost(w, day);
  const why = criticism(g, DATA, w);
  const [home, setHome] = useState(w.home);
  const [car, setCar] = useState<string | null>(w.car);
  const { act, feedback } = useAction();
  const homes = LIFESTYLE.filter((d) => d.kind === 'home');
  const cars = LIFESTYLE.filter((d) => d.kind === 'car');
  const trips = LIFESTYLE.filter((d) => d.kind === 'trip');
  const homeDef = lifestyleDef(home);
  const carDef = lifestyleDef(car);
  return (
    <Screen>
      <Header title="Train de vie" sub={`Argent perso ${formatMoney(g.founder.cash)}`} onBack={back} />
      <Section title="Aujourd’hui" right={cost > 0 ? `${formatMoney(cost)} par mois` : 'Sans frais en plus'}>
        <Line label="Logement" value={lifestyleDef(w.home)?.name ?? '—'} />
        <Line label="Voiture" value={lifestyleDef(w.car)?.name ?? 'Aucune'} />
        <Line label="Ton moral" value={signed(lifestyleMorale(g), 0)} sub />
        <Line label="Énergie récupérée la nuit" value={signed(lifestyleEnergy(g))} sub />
        <Line label="Statut" value={num(lifestyleStatus(w, day), 0)} sub />
        <span className="k-muted">Le statut fait monter ta réputation petit à petit. Mais un train de vie au-dessus de tes moyens, ou affiché pendant que ta société manque d’argent, fait jaser : la réputation baisse, et l’équipe le prend mal.</span>
        {why === 'excess' && <Alert>Ton train de vie dépasse 8 % de ta fortune par an : on en parle, ta réputation baisse chaque mois.</Alert>}
        {why === 'flashy' && <Alert>Ta société manque d’argent et ton train de vie se voit : ta réputation et le moral de l’équipe en souffrent.</Alert>}
      </Section>
      <Section title="Logement">
        {homes.map((d) => {
          const open = lifestyleOpen(d, day);
          return (
            <Option key={d.id} round on={home === d.id} disabled={!open} onClick={() => setHome(d.id)} label={d.name}>
              <b className="pn-name">{d.name}{w.home === d.id ? ' (actuel)' : ''}</b>
              <span className="k-muted">{d.blurb}</span>
              <span className="k-muted">
                {open ? `${d.price ? `Achat ${formatMoney(eraPrice(d.price, day))} · ` : ''}${d.monthly ? `${formatMoney(eraPrice(d.monthly, day))} par mois` : 'Pas de frais en plus'} · ${effects(d)}` : `À partir de ${d.fromYear}`}
              </span>
            </Option>
          );
        })}
        {homeDef && home !== w.home && (
          <>
            <span className="pn-text">
              {(() => {
                const need = homeMoveCost(w, homeDef, day);
                return need > 0 ? `Il te faut ${formatMoney(need)} (frais de notaire de 7 % compris${w.homeValue > 0 ? ', revente de ton logement déduite' : ''}).` : `Tu récupères ${formatMoney(-need)} en revendant ton logement.`;
              })()}
            </span>
            <Btn kind="primary" onClick={() => act({ type: 'wealth/setHome', homeId: home }, `Bienvenue dans ton nouveau logement : ${homeDef.name.toLowerCase()}.`)}>Emménager</Btn>
          </>
        )}
      </Section>
      <Section title="Voiture">
        <Option round on={car === null} onClick={() => setCar(null)} label="Pas de voiture">
          <b className="pn-name">Pas de voiture{w.car === null ? ' (actuel)' : ''}</b>
          <span className="k-muted">{w.car ? `Tu revends la tienne ${formatMoney(w.carValue)}.` : 'Les transports en commun suffisent.'}</span>
        </Option>
        {cars.map((d) => {
          const open = lifestyleOpen(d, day);
          return (
            <Option key={d.id} round on={car === d.id} disabled={!open} onClick={() => setCar(d.id)} label={d.name}>
              <b className="pn-name">{d.name}{w.car === d.id ? ` (actuelle, vaut ${formatMoney(w.carValue)})` : ''}</b>
              <span className="k-muted">{d.blurb}</span>
              <span className="k-muted">{open ? `${formatMoney(eraPrice(d.price, day))} · ${formatMoney(eraPrice(d.monthly, day))} par mois · ${effects(d)} · ${(d.depreciation ?? 0) < 0 ? 'prend de la valeur' : `perd ${Math.round((d.depreciation ?? 0) * 100)} % par an`}` : `À partir de ${d.fromYear}`}</span>
            </Option>
          );
        })}
        {car !== w.car && (
          <Btn kind="primary" onClick={() => act({ type: 'wealth/setCar', carId: car }, car ? `Nouvelle voiture : ${carDef?.name.toLowerCase()}.` : 'Voiture revendue.')}>
            {car ? `Acheter ${formatMoney(eraPrice(carDef?.price ?? 0, day))}${w.car ? ` (revente de l’autre : ${formatMoney(w.carValue)})` : ''}` : 'Revendre ta voiture'}
          </Btn>
        )}
      </Section>
      <Section title="Vacances" right={w.trip ? `Dernières le ${formatDate(w.trip.day)}` : undefined}>
        <span className="k-muted">Partir recharge ton énergie et ton moral tout de suite. Des vacances trop rapprochées font moins d’effet.</span>
        <div className="pn-list">
          {trips.map((d) => {
            const open = lifestyleOpen(d, day);
            const k = tripStrength(w, d, day);
            return (
              <div key={d.id} className="pn-item">
                <div className="pn-grow pn-col" style={{ gap: 1 }}>
                  <b className="pn-name">{d.name}</b>
                  <span className="k-muted">{open ? `${formatMoney(eraPrice(d.price, day))} · ${effects(d)}${k < 1 ? ` · effet réduit à ${Math.round(k * 100)} %` : ''}` : `À partir de ${d.fromYear}`}</span>
                </div>
                <Btn disabled={!open} onClick={() => act({ type: 'wealth/trip', tripId: d.id }, `${d.name} : tu reviens reposé.`)}>Partir</Btn>
              </div>
            );
          })}
        </div>
      </Section>
      {feedback}
    </Screen>
  );
}

// ——— investments ———

/** the trend of an asset class from its opening (or 2000) to today, one point a quarter */
function trendSeries(w: WealthState, asset: AssetId, day: number): { values: number[]; labels: string[] } {
  const from = Math.max(2000, assetDef(asset).fromYear);
  const to = yearOf(day);
  const values: number[] = [];
  const labels: string[] = [];
  for (let y = from; y <= to + 1e-6; y += 0.25) {
    const d = Math.round((y - 2000) * 365.25);
    values.push(Math.round(assetTrend(w, asset, Math.min(d, day)) * 1000) / 10);
    labels.push(y % 1 === 0 ? String(y) : '');
  }
  values.push(Math.round(assetPrice(w, asset, day) * 1000) / 10);
  labels.push('');
  return { values, labels };
}

function AssetCard({ g, w, asset }: { g: GameState; w: WealthState; asset: AssetId }) {
  const def = assetDef(asset);
  const day = g.clock.day;
  const open = assetOpen(w, asset, day);
  const h = holdingOf(w, asset);
  const value = h ? holdingValue(w, h, day) : 0;
  const min = assetMin(asset, day);
  const step = asset === 'realestate' ? 10000 : asset === 'savings' || asset === 'crypto' ? 500 : 1000;
  const [amount, setAmount] = useState(Math.max(min, Math.min(Math.floor(g.founder.cash / step) * step, asset === 'realestate' ? 100000 : 10000)));
  const { act, feedback } = useAction();
  const series = open ? trendSeries(w, asset, day) : null;
  const info =
    asset === 'savings' ? `Taux actuel : ${num(savingsRate(day) * 100, 2)} % par an.`
    : asset === 'stocks' ? 'Dividendes réinvestis (environ 2 % par an). 0,5 % de frais.'
    : asset === 'realestate' ? 'Loyers d’environ 2,8 % par an versés chaque mois sur ton argent perso. 7 % de frais à l’achat, 3 % à la revente.'
    : 'Très volatil. 1 % de frais. Quand les cours chutent, une plateforme peut fermer avec une partie de ta mise.';
  return (
    <Section title={def.name} right={value > 0 ? formatMoney(value) : undefined}>
      <span className="pn-text">{def.blurb}</span>
      {!open ? (
        <Empty>Disponible à partir de {def.fromYear}.</Empty>
      ) : (
        <>
          {asset !== 'savings' && series && (
            <LineChart ariaLabel={`Cours : ${def.name}`} series={[{ values: series.values, color: 'var(--accent)', area: true }]} labels={thinLabels(series.labels)} formatY={(v) => num(v, 0)} dot={{ index: series.values.length - 1, value: series.values[series.values.length - 1], color: 'var(--accent)' }} />
          )}
          <span className="k-muted">{asset !== 'savings' ? 'Base 100 en 2000 (crypto : à son ouverture). ' : ''}{info}</span>
          {h && h.units > 0 && <Line label="Mis" value={`${formatMoney(h.invested)} · ${formatMoney(value - h.invested, { sign: true })}`} sub />}
          <Stepper label="Montant" value={amount} onChange={setAmount} step={step} min={0} max={Math.max(value, g.founder.cash, min)} suffix="€" />
          <div className="pn-btns">
            <Btn kind="primary" disabled={amount < min || amount > g.founder.cash} onClick={() => act({ type: 'wealth/invest', asset, amount }, `${formatMoney(amount)} placés.`)}>
              Placer
            </Btn>
            <Btn disabled={!h || value <= 0} onClick={() => act({ type: 'wealth/divest', asset, amount: Math.min(amount, value) }, `${formatMoney(Math.min(amount, value) * (1 - def.sellFee))} récupérés.`)}>
              Retirer
            </Btn>
          </div>
          {amount < min && <span className="k-muted">Au moins {formatMoney(min)}.</span>}
          {feedback}
        </>
      )}
    </Section>
  );
}

function InvestScreen({ g }: { g: GameState }) {
  const w = readWealth(g);
  const day = g.clock.day;
  const value = w.holdings.reduce((a, h) => a + holdingValue(w, h, day), 0);
  const invested = w.holdings.reduce((a, h) => a + h.invested, 0);
  return (
    <Screen>
      <Header title="Placements" sub={`Argent perso ${formatMoney(g.founder.cash)}`} onBack={back} />
      <Section title="Tes placements" right={formatMoney(value)}>
        <Line label="Mis au total" value={formatMoney(invested)} />
        <Line label="Plus-value" value={formatMoney(value - invested, { sign: true })} />
        <span className="k-muted">Les cours suivent l’époque et ses krachs (2000, 2008, 2020, 2022). Sur la durée, aucun placement ne rapporte autant qu’une société qui grandit.</span>
      </Section>
      {ASSETS.map((a) => <AssetCard key={a.id} g={g} w={w} asset={a.id} />)}
    </Screen>
  );
}

// ——— business angel ———

function stakeLine(a: AngelStake): string {
  if (a.status === 'failed') return `Faillite le ${formatDate(a.endDay ?? a.day)} · ${formatMoney(a.invested)} perdus`;
  if (a.status === 'exited') return `Vendue le ${formatDate(a.endDay ?? a.day)} · ${formatMoney(a.payout ?? 0)} touchés pour ${formatMoney(a.invested)}`;
  return `${sharePct(a.stake)} · vaut ${formatMoney(a.stake * a.value)} pour ${formatMoney(a.invested)} mis`;
}

function AngelsScreen({ g }: { g: GameState }) {
  const w = readWealth(g);
  const day = g.clock.day;
  const alive = w.angels.filter((a) => a.status === 'alive');
  const back2 = w.angels.reduce((a, x) => a + (x.payout ?? 0), 0);
  const put = w.angels.reduce((a, x) => a + x.invested, 0);
  return (
    <Screen>
      <Header title="Business angel" sub={`Argent perso ${formatMoney(g.founder.cash)}`} onBack={back} />
      <Section title="Dossiers reçus">
        <span className="k-muted">Des fondateurs cherchent de l’argent. La plupart des start-ups échouent ; quelques-unes rapportent gros. Chaque investissement agrandit ton réseau (réputation).</span>
        {w.pitches.length ? (
          <div className="pn-list">
            {w.pitches.map((p) => (
              <Item key={p.id} onClick={() => store.open('moi', `angel:${p.id}`)} label={`Dossier de ${p.name}`}>
                <div className="pn-grow pn-col" style={{ gap: 1 }}>
                  <b className="pn-name">{p.name}</b>
                  <span className="k-muted">{p.sector} · cherche {formatMoney(p.ask)} · jusqu’au {formatDate(p.expiresDay)}</span>
                </div>
              </Item>
            ))}
          </div>
        ) : (
          <Empty>Aucun dossier pour l’instant. Les start-ups viennent te voir quand tu as au moins {formatMoney(eraPrice(PITCH_FROM, day))} d’argent perso.</Empty>
        )}
      </Section>
      <Section title="Tes participations" right={alive.length ? `${alive.length} en vie` : undefined}>
        {w.angels.length ? (
          <>
            <div className="pn-list">
              {w.angels.map((a) => (
                <Item key={a.id} onClick={() => store.open('moi', `angel:${a.id}`)} label={`Participation dans ${a.name}`}>
                  <div className="pn-grow pn-col" style={{ gap: 1 }}>
                    <b className="pn-name">{a.name}</b>
                    <span className="k-muted">{stakeLine(a)}</span>
                  </div>
                  <Chip tone={a.status === 'failed' ? 'bad' : a.status === 'exited' ? 'ok' : undefined}>{a.status === 'failed' ? 'Échec' : a.status === 'exited' ? 'Vendue' : 'En vie'}</Chip>
                </Item>
              ))}
            </div>
            <span className="k-muted">{formatMoney(put)} investis, {formatMoney(back2)} récupérés par des ventes.</span>
          </>
        ) : (
          <Empty>Tu n’as encore investi dans aucune start-up.</Empty>
        )}
      </Section>
    </Screen>
  );
}

function PitchView({ g, p }: { g: GameState; p: AngelPitch }) {
  const { act, feedback } = useAction();
  const stake = p.ask / (p.preMoney + p.ask);
  return (
    <Screen>
      <Header title={p.name} sub={p.sector} onBack={() => store.open('moi', 'angels')} />
      <Section title="Le dossier">
        <span className="pn-text">« {p.pitch} »</span>
        <Line label="Ils cherchent" value={formatMoney(p.ask)} />
        <Line label="Valorisation avant l’argent" value={formatMoney(p.preMoney)} />
        <Line label="Ta part" value={sharePct(stake)} />
        <Line label="Réponse avant le" value={formatDate(p.expiresDay)} sub />
      </Section>
      <Section title="Ce que tu en penses">
        <Line label="Équipe" value={<Dots value={p.team} max={5} label={`Équipe : ${p.team} sur 5`} />} />
        <Line label="Premiers clients" value={<Dots value={p.traction} max={5} label={`Premiers clients : ${p.traction} sur 5`} />} />
        <span className="k-muted">Une impression, pas une certitude. Une bonne équipe et des clients font de meilleures chances, sans rien garantir : en moyenne, deux start-ups sur trois finissent par fermer.</span>
      </Section>
      {feedback}
      <div className="pn-btns">
        <Btn onClick={() => act({ type: 'wealth/passPitch', pitchId: p.id }, 'Dossier refusé.')}>Passer</Btn>
        <Btn kind="primary" disabled={p.ask > g.founder.cash} onClick={() => { act({ type: 'wealth/angel', pitchId: p.id }, `Tu entres au capital de ${p.name}.`); }}>
          Investir {formatMoney(p.ask)}
        </Btn>
      </div>
      {p.ask > g.founder.cash && <span className="k-muted">Il te manque {formatMoney(p.ask - g.founder.cash)} d’argent perso.</span>}
    </Screen>
  );
}

function StakeView({ a }: { a: AngelStake }) {
  return (
    <Screen>
      <Header title={a.name} sub={a.sector} onBack={() => store.open('moi', 'angels')} />
      <Section title="Ta participation" right={<Chip tone={a.status === 'failed' ? 'bad' : a.status === 'exited' ? 'ok' : undefined}>{a.status === 'failed' ? 'Échec' : a.status === 'exited' ? 'Vendue' : 'En vie'}</Chip>}>
        <Line label="Mis le" value={formatDate(a.day)} />
        <Line label="Montant" value={formatMoney(a.invested)} />
        {a.status === 'alive' && (
          <>
            <Line label="Ta part" value={sharePct(a.stake)} />
            <Line label="Valorisation de sa dernière levée" value={formatMoney(a.value)} />
            <Line label="Ta part vaut" value={formatMoney(a.stake * a.value)} />
            <Line label="Levées depuis ton entrée" value={String(a.rounds)} sub />
            <span className="k-muted">Une start-up donne des nouvelles tous les huit mois à un an et demi : une levée, une vente ou une fermeture. Ta part se dilue à chaque levée.</span>
          </>
        )}
        {a.status === 'exited' && <Line label="Touché à la vente" value={formatMoney(a.payout ?? 0)} />}
        {a.status !== 'alive' && <span className="k-muted">{stakeLine(a)}.</span>}
      </Section>
    </Screen>
  );
}

function AngelScreen({ g, id }: { g: GameState; id: string }) {
  const w = readWealth(g);
  const p = w.pitches.find((x) => x.id === id);
  if (p) return <PitchView g={g} p={p} />;
  const a = w.angels.find((x) => x.id === id);
  if (a) return <StakeView a={a} />;
  return <AngelsScreen g={g} />;
}

// ——— the company ———

function CompanyScreen({ g }: { g: GameState }) {
  const w = readWealth(g);
  const parts = wealthParts(g, w);
  const c = g.company;
  const playing = g.status === 'playing';
  const [lend, setLend] = useState(Math.min(10000, Math.max(0, Math.floor(g.founder.cash / 1000) * 1000)));
  const [recall, setRecall] = useState(Math.min(parts.loan, 10000));
  const [capital, setCapital] = useState(Math.min(10000, Math.max(0, Math.floor(g.founder.cash / 1000) * 1000)));
  const loanAct = useAction();
  const capAct = useAction();
  const others = c.capTable.length > 1;
  const value = valuation(g, DATA);
  return (
    <Screen>
      <Header title={`Remettre de l’argent dans ${c.name}`} sub={`Argent perso ${formatMoney(g.founder.cash)} · trésorerie ${formatMoney(c.cash)}`} onBack={back} />
      <Section title="Prêt en compte courant" right={parts.loan > 0 ? `${formatMoney(parts.loan)} prêtés` : undefined}>
        <span className="pn-text">Tu prêtes ton argent à la société, sans intérêt. Tu ne prends aucune part, et la société te rembourse quand sa trésorerie le permet. Si elle fait faillite, cet argent est perdu ; si elle est vendue, l’acheteur te rembourse.</span>
        <Stepper label="Prêter" value={lend} onChange={setLend} step={1000} min={0} max={Math.max(0, Math.floor(g.founder.cash))} suffix="€" />
        <Btn kind="primary" disabled={!playing || lend <= 0 || lend > g.founder.cash} onClick={() => loanAct.act({ type: 'wealth/lend', amount: lend }, `${formatMoney(lend)} prêtés à ${c.name}.`)}>
          Prêter {formatMoney(lend)}
        </Btn>
        {parts.loan > 0 && (
          <>
            <Stepper label="Te faire rembourser" value={recall} onChange={setRecall} step={1000} min={0} max={parts.loan} suffix="€" />
            <Btn disabled={recall <= 0 || recall > c.cash} onClick={() => loanAct.act({ type: 'wealth/recall', amount: recall }, `${c.name} te rembourse ${formatMoney(recall)}.`)}>
              Récupérer {formatMoney(recall)}
            </Btn>
          </>
        )}
        {loanAct.feedback}
      </Section>
      <Section title="Augmentation de capital">
        <span className="pn-text">
          {others
            ? `Tu achètes de nouvelles actions au prix de la valorisation actuelle (${formatMoney(value)}) : ta part monte, mais l’argent ne te revient plus.`
            : 'Tu es seul au capital : l’argent renforce la société pour de bon, sans changer ta part.'}
        </span>
        <Stepper label="Montant" value={capital} onChange={setCapital} step={1000} min={0} max={Math.max(0, Math.floor(g.founder.cash))} suffix="€" />
        {others && capital > 0 && <span className="k-muted">Ta part passerait de {sharePct(founderShare(g))} à environ {sharePct((founderShare(g) * value + capital) / (value + capital))}.</span>}
        <Btn kind="primary" disabled={!playing || capital <= 0 || capital > g.founder.cash} onClick={() => capAct.act({ type: 'finance/invest', amount: capital }, `${formatMoney(capital)} versés au capital de ${c.name}.`)}>
          Apporter {formatMoney(capital)}
        </Btn>
        {capAct.feedback}
      </Section>
      <Item onClick={() => store.open('finances', null)} label="Finances de la société">
        <span className="pn-grow pn-name">Finances de {c.name} et ton salaire</span>
      </Item>
    </Screen>
  );
}

// ——— philanthropy ———

function GivingScreen({ g }: { g: GameState }) {
  const w = readWealth(g);
  const day = g.clock.day;
  const [cause, setCause] = useState<CauseId>('education');
  const min = eraPrice(GIFT_MIN, day);
  const [amount, setAmount] = useState(Math.max(min, Math.min(10000, Math.floor(g.founder.cash / 1000) * 1000)));
  const fmin = eraPrice(w.foundation ? GIFT_MIN : FOUNDATION_MIN, day);
  const [endow, setEndow] = useState(fmin);
  const gift = useAction();
  const found = useAction();
  const gain = giftReputation(g, DATA, w, amount, 'gift');
  const fgain = giftReputation(g, DATA, w, endow, 'foundation');
  return (
    <Screen>
      <Header title="Philanthropie" sub={`Argent perso ${formatMoney(g.founder.cash)}`} onBack={back} />
      <Section title="Tes dons" right={formatMoney(w.given)}>
        <span className="k-muted">Donner fait monter ta réputation, même au-delà de ce que diriger ta société t’apporte : les investisseurs, les candidats et la presse te regardent autrement. L’argent donné sort de ta fortune pour de bon ; le total figure à côté de ton nom dans le classement.</span>
        {w.gifts.length > 0 && (
          <div className="pn-list">
            {w.gifts.slice(0, 6).map((x, i) => (
              <Line key={i} label={`${formatDate(x.day)} · ${x.kind === 'foundation' ? 'ta fondation' : CAUSES.find((c) => c.id === x.cause)?.name.toLowerCase()}`} value={formatMoney(x.amount)} sub />
            ))}
          </div>
        )}
      </Section>
      <Section title="Faire un don">
        {CAUSES.map((c) => (
          <Option key={c.id} round on={cause === c.id} onClick={() => setCause(c.id)} label={c.name}>
            <b className="pn-name">{c.name}</b>
          </Option>
        ))}
        <Stepper label="Montant" value={amount} onChange={setAmount} step={1000} min={0} max={Math.max(0, Math.floor(g.founder.cash))} suffix="€" />
        <span className="k-muted">Réputation : environ +{num(gain)}. Plus le don compte par rapport à ta fortune, plus il pèse ; des dons rapprochés comptent moins.</span>
        <Btn kind="primary" disabled={amount < min || amount > g.founder.cash} onClick={() => gift.act({ type: 'wealth/give', cause, amount }, `Merci pour ton don de ${formatMoney(amount)}.`)}>
          Donner {formatMoney(amount)}
        </Btn>
        {gift.feedback}
      </Section>
      <Section title={w.foundation ? w.foundation.name : 'Créer ta fondation'} right={w.foundation ? `${formatMoney(w.foundation.endowment)} de dotation` : undefined}>
        <span className="pn-text">
          {w.foundation
            ? `Créée le ${formatDate(w.foundation.day)}. Tant qu’elle a des fonds, elle agit en ton nom : un peu de réputation chaque mois, 5 % de sa dotation dépensés par an.`
            : `Une fondation à ton nom, dotée d’au moins ${formatMoney(fmin)}. Elle rapporte un tiers de réputation de plus qu’un don, et l’entretient chaque mois tant qu’elle a des fonds.`}
        </span>
        <Stepper label="Dotation" value={endow} onChange={setEndow} step={w.foundation ? 10000 : 50000} min={0} max={Math.max(0, Math.floor(g.founder.cash))} suffix="€" />
        <span className="k-muted">Réputation : environ +{num(fgain)}.</span>
        <Btn kind="primary" disabled={endow < fmin || endow > g.founder.cash} onClick={() => found.act({ type: 'wealth/foundation', amount: endow }, w.foundation ? `${formatMoney(endow)} versés à ta fondation.` : 'Ta fondation est créée.')}>
          {w.foundation ? `Verser ${formatMoney(endow)}` : `Créer avec ${formatMoney(endow)}`}
        </Btn>
        {endow < fmin && <span className="k-muted">Au moins {formatMoney(fmin)}.</span>}
        {found.feedback}
      </Section>
    </Screen>
  );
}
