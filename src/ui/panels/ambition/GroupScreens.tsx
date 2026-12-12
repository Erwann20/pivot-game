// Market screens of the ambition system: group (course, subsidiaries, foreign countries, companies to buy) ·
// buy:<competitorId> (buying a competitor). Also the « Racheter » card of a competitor's sheet. docs/v1.md section 6.
import { useState } from 'react';
import type { AmbitionState, Subsidiary } from '../../../engine/core/ambitionTypes';
import type { Competitor, GameState } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  acquisitionPrice,
  acquisitionRefusal,
  atLeast,
  countryCost,
  countryRefusal,
  countryWeight,
  integrationOdds,
  FOREIGN_SHARE,
  MAX_COUNTRY_WEIGHT,
  MERGE_DEBT,
  MERGE_KEEP,
  mergeTarget,
  readAmbition,
  sharesFor,
  STAGE_DEFS,
  STRATEGY_INFO,
  strategyRefusal,
  SUB_MODE_NAME,
} from '../../../engine/systems/ambition';
import { valuation } from '../../../engine/systems/finance';
import { store } from '../../../game/store';
import { Btn, Chip, confirmDialog, Seg, Tile } from '../../kit';
import { initial, productType } from '../common/derive';
import { Alert, Empty, Header, Item, Screen, Section, Stat, useCommand } from '../common/ui';
import './ambition.css';


function CourseCard({ g, a }: { g: GameState; a: AmbitionState }) {
  const { run, error } = useCommand();
  const [pick, setPick] = useState<AmbitionState['strategy']>(a.strategy);
  const info = STRATEGY_INFO[pick];
  const refusal = pick === a.strategy ? null : strategyRefusal(g, a, pick);
  return (
    <Section title="Ton cap" right={`Aujourd’hui : ${STRATEGY_INFO[a.strategy].name}`}>
      <Seg options={[{ id: 'focus', label: 'Spécialiste' }, { id: 'diversify', label: 'Diversifié' }, { id: 'none', label: 'Aucun' }]} value={pick} onChange={setPick} />
      <ul className="am-list am-pros">{info.pros.map((x) => <li key={x}>{x}</li>)}</ul>
      <ul className="am-list am-cons">{info.cons.map((x) => <li key={x}>{x}</li>)}</ul>
      {pick !== a.strategy && (refusal ? <Alert>{refusal}</Alert> : <Btn kind="primary" onClick={() => run({ type: 'finance/setStrategy', strategy: pick })}>Choisir ce cap pour un an au moins</Btn>)}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}

function SubsidiaryRow({ g, sub }: { g: GameState; sub: Subsidiary }) {
  const { run, error } = useCommand();
  const c = g.competitors.find((x) => x.id === sub.competitorId);
  if (!c) return null;
  const result = (sub.revenue ?? 0) - (sub.costs ?? 0);
  const target = mergeTarget(g, c.typeId);
  const sell = async () => {
    if (await confirmDialog({ title: `Revendre ${c.name} ?`, body: 'Elle redevient un concurrent indépendant.', ok: 'Revendre', danger: true })) run({ type: 'finance/subsidiary', competitorId: c.id, action: 'sell' });
  };
  const merge = async () => {
    if (target && (await confirmDialog({ title: `Fusionner ${c.name} dans ${target.name} ?`, body: `Une partie de ses utilisateurs passe chez ${target.name}, qui hérite de dette technique.`, ok: 'Fusionner' }))) run({ type: 'finance/subsidiary', competitorId: c.id, action: 'merge' });
  };
  return (
    <div className="pn-col" style={{ gap: 8, padding: '8px 0' }}>
      <div className="k-row" style={{ gap: 10 }}>
        <Tile letter={initial(c.name)} color={c.color} size={36} />
        <div className="pn-grow pn-col" style={{ gap: 1 }}>
          <b className="pn-name">{c.name}</b>
          <span className="k-muted">{productType(c.typeId)?.name ?? c.typeId} · {formatNumber(c.users)} utilisateurs</span>
        </div>
        <Chip tone={result >= 0 ? 'ok' : 'warn'}>{formatMoney(result, { sign: true })} / mois</Chip>
      </div>
      <Seg options={(['grow', 'steady', 'harvest'] as const).map((id) => ({ id, label: SUB_MODE_NAME[id] }))} value={sub.mode} onChange={(mode) => run({ type: 'finance/subsidiary', competitorId: c.id, action: mode })} />
      <span className="k-muted">{sub.mode === 'grow' ? 'Plus de marketing : elle grandit, mais coûte plus.' : sub.mode === 'harvest' ? 'Peu de marketing : elle rapporte tout de suite, mais s’use.' : 'Elle garde son rythme.'}</span>
      <div className="pn-btns">
        {target && <Btn onClick={merge}>Fusionner dans {target.name}</Btn>}
        <Btn onClick={sell}>Revendre</Btn>
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

function CountriesCard({ g, a }: { g: GameState; a: AmbitionState }) {
  const { run, error } = useCommand();
  const [show, setShow] = useState(false);
  const open = (id: string) => {
    const c = DATA.countries.find((x) => x.id === id)!;
    const cost = countryCost(g, DATA, id);
    void confirmDialog({ title: `T’installer : ${c.name} ?`, body: `${formatMoney(cost.setup)} pour démarrer, puis ${formatMoney(cost.monthly)} par mois d’équipe locale. Tes produits y gagnent des utilisateurs peu à peu, sur six mois.`, ok: 'Ouvrir' }).then((yes) => yes && run({ type: 'finance/openCountry', country: id }));
  };
  const options = DATA.countries
    .filter((c) => c.id !== g.country && !a.markets.some((m) => m.country === c.id))
    .map((c) => ({ c, cost: countryCost(g, DATA, c.id), gain: Math.min(MAX_COUNTRY_WEIGHT, countryWeight(g, DATA, c.id)) * FOREIGN_SHARE }))
    .sort((x, y) => y.gain - x.gain);
  const max = STAGE_DEFS[a.stage].maxCountries;
  const refusal = options[0] ? countryRefusal(g, DATA, a, options[0].c.id) : null;
  const blocked = !atLeast(a, 'scaleup') || a.markets.length >= max;
  return (
    <Section title="Pays étrangers" right={atLeast(a, 'scaleup') ? `${a.markets.length} sur ${max >= 99 ? 'illimité' : max}` : 'À l’étape Scale-up'}>
      {a.markets.length ? (
        a.markets.map((m) => {
          const c = DATA.countries.find((x) => x.id === m.country);
          const ramp = Math.min(1, (g.clock.day - m.day) / 180);
          return (
            <div key={m.country} className="pn-line">
              <span>{c?.name ?? m.country}{ramp < 1 ? ` · installation ${Math.round(ramp * 100)} %` : ''}</span>
              <span>{formatMoney(m.monthly)} / mois</span>
            </div>
          );
        })
      ) : (
        <span className="pn-text">Ouvrir un pays, c’est une équipe locale à payer chaque mois, mais un marché bien plus grand pour tous tes produits.</span>
      )}
      {blocked && refusal && <Alert tone="info">{refusal}</Alert>}
      {!blocked && (
        <>
          <Btn onClick={() => setShow(!show)}>{show ? 'Masquer les pays' : 'Choisir un pays'}</Btn>
          {show && (
            <div className="pn-list">
              {options.slice(0, 12).map(({ c, cost, gain }) => (
                <Item key={c.id} onClick={() => open(c.id)} label={`Ouvrir ${c.name}`}>
                  <div className="pn-grow pn-col" style={{ gap: 1 }}>
                    <b className="pn-name">{c.name}</b>
                    <span className="k-muted">Marché +{Math.round(gain * 100)} % · {formatMoney(cost.setup)} puis {formatMoney(cost.monthly)} / mois</span>
                  </div>
                </Item>
              ))}
            </div>
          )}
        </>
      )}
      {a.markets.map((m) => (
        <Btn key={m.country} kind="plain" onClick={() => run({ type: 'finance/closeCountry', country: m.country })}>Fermer : {DATA.countries.find((x) => x.id === m.country)?.name}</Btn>
      ))}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}

export function GroupScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const owned = new Set(a.subsidiaries.map((x) => x.competitorId));
  const targets = g.competitors.filter((c) => c.alive && !owned.has(c.id) && c.users > 0).sort((x, y) => y.users - x.users).slice(0, 8);
  return (
    <Screen>
      <Header title="Groupe et international" sub={`Étape ${STAGE_DEFS[a.stage].name}`} onBack={() => store.open('marche', null)} />
      {atLeast(a, 'scaleup') ? <CourseCard g={g} a={a} /> : <Alert tone="info">Rachats, pays étrangers et cap stratégique s’ouvrent à l’étape Scale-up.</Alert>}
      <Section title="Tes filiales" right={a.subsidiaries.length ? `${a.subsidiaries.length}` : undefined}>
        {a.subsidiaries.length ? <div className="pn-list">{a.subsidiaries.map((sub) => <SubsidiaryRow key={sub.competitorId} g={g} sub={sub} />)}</div> : <Empty>Une société rachetée peut garder sa marque : elle devient une filiale, ses comptes s’ajoutent aux tiens.</Empty>}
      </Section>
      <CountriesCard g={g} a={a} />
      <Section title="Sociétés à racheter">
        {targets.length ? (
          <div className="pn-list">
            {targets.map((c) => (
              <Item key={c.id} onClick={() => store.open('marche', `buy:${c.id}`)} label={`Racheter ${c.name}`}>
                <Tile letter={initial(c.name)} color={c.color} size={36} />
                <div className="pn-grow pn-col" style={{ gap: 1 }}>
                  <b className="pn-name">{c.name}</b>
                  <span className="k-muted">{productType(c.typeId)?.name ?? c.typeId} · {formatNumber(c.users)} utilisateurs · {formatMoney(acquisitionPrice(g, DATA, c))}</span>
                </div>
              </Item>
            ))}
          </div>
        ) : (
          <Empty>Aucune société à racheter pour l’instant.</Empty>
        )}
      </Section>
    </Screen>
  );
}

export function BuyScreen({ g, competitor: c }: { g: GameState; competitor: Competitor }) {
  const a = readAmbition(g);
  const target = mergeTarget(g, c.typeId);
  const [pay, setPay] = useState<'cash' | 'shares'>('cash');
  const [mode, setMode] = useState<'merge' | 'keep'>(target ? 'merge' : 'keep');
  const { run, error } = useCommand();
  const price = acquisitionPrice(g, DATA, c);
  const refusal = acquisitionRefusal(g, DATA, a, c, pay, mode);
  const shares = sharesFor(g, DATA, price);
  const keep = a.strategy === 'diversify' ? MERGE_KEEP.diversify : MERGE_KEEP.base;
  const odds = integrationOdds(g, DATA, a, c);
  const buy = async () => {
    const yes = await confirmDialog({ title: `Racheter ${c.name} ?`, body: `${formatMoney(price)} ${pay === 'cash' ? 'payés comptant' : `payés en actions (${Math.round(shares.stake * 1000) / 10} % de ta société)`}.`, ok: 'Racheter' });
    if (yes) run({ type: 'finance/acquire', competitorId: c.id, pay, mode }, () => store.open('marche', 'group'));
  };
  return (
    <Screen>
      <Header title={`Racheter ${c.name}`} sub={productType(c.typeId)?.name ?? c.typeId} onBack={() => store.open('marche', `competitor:${c.id}`)} action={<Tile letter={initial(c.name)} color={c.color} size={44} />} />
      <div className="pn-stats">
        <Stat label="Prix" value={formatMoney(price)} sub={`Prime de contrôle incluse`} />
        <Stat label="Utilisateurs" value={formatNumber(c.users)} sub={`Qualité ${Math.round(c.quality)} sur 100`} />
      </div>
      <Section title="Paiement">
        <Seg options={[{ id: 'cash', label: 'Comptant' }, { id: 'shares', label: 'En actions' }]} value={pay} onChange={setPay} />
        {pay === 'cash' ? (
          <span className="pn-text">Tu gardes tout ton capital, mais ta trésorerie passe de {formatMoney(g.company.cash)} à {formatMoney(g.company.cash - price)}.</span>
        ) : (
          <span className="pn-text">Ta trésorerie reste intacte, mais les vendeurs reçoivent {Math.round(shares.stake * 1000) / 10} % de ta société (valorisée {formatMoney(valuation(g, DATA))}) : ta part baisse d’autant.</span>
        )}
      </Section>
      <Section title="Après le rachat">
        <Seg options={[{ id: 'merge', label: 'Fusionner' }, { id: 'keep', label: 'Garder sa marque' }]} value={mode} onChange={setMode} />
        {mode === 'merge' ? (
          target ? (
            <span className="pn-text">Environ {formatNumber(Math.round(c.users * keep))} utilisateurs passent chez {target.name} ({Math.round(keep * 100)} %, les autres partent). Deux codes à réunir : +{MERGE_DEBT} de dette technique.</span>
          ) : (
            <span className="pn-text">Tu n’as pas de produit en ligne sur ce marché : garde-la comme filiale.</span>
          )
        ) : (
          <span className="pn-text">{c.name} devient une filiale : elle garde ses utilisateurs et sa marque, ses revenus et ses coûts s’ajoutent aux tiens. Une nouvelle activité pour ton groupe.</span>
        )}
      </Section>
      {odds.big && (
        <Section title="Intégration">
          <span className="pn-text">Une grosse acquisition pour ta taille : {Math.round(odds.failed * 100)} % de risque que l’intégration tourne mal (utilisateurs perdus, départs, moral en berne), {Math.round(odds.rough * 100)} % qu’elle soit laborieuse. Un groupe diversifié et des managers réduisent le risque.</span>
        </Section>
      )}
      {refusal ? <Alert>{refusal}</Alert> : <Btn kind="primary" onClick={buy}>Racheter pour {formatMoney(price)}</Btn>}
      {error && <Alert>{error}</Alert>}
    </Screen>
  );
}

/** the « Racheter » card of a competitor's sheet */
export function CompetitorDeal({ g, competitor: c }: { g: GameState; competitor: Competitor }) {
  const a = readAmbition(g);
  if (!c.alive) return null;
  const sub = a.subsidiaries.find((x) => x.competitorId === c.id);
  if (sub) {
    return (
      <Section title="Ta filiale" right={`Rachetée le ${formatDate(sub.boughtDay)}`}>
        <span className="pn-text">Cap : {SUB_MODE_NAME[sub.mode]}.</span>
        <Btn onClick={() => store.open('marche', 'group')}>Gérer tes filiales</Btn>
      </Section>
    );
  }
  return (
    <Section title="Racheter" right={formatMoney(acquisitionPrice(g, DATA, c))}>
      <span className="k-muted">{atLeast(a, 'scaleup') ? 'Ses utilisateurs, sa marque et sa technologie, contre de l’argent ou des actions.' : 'Les rachats s’ouvrent à l’étape Scale-up.'}</span>
      <Btn onClick={() => store.open('marche', `buy:${c.id}`)}>Étudier le rachat</Btn>
    </Section>
  );
}

/** the link to the group screen, in the Market overview */
export function GroupLink({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const bits = [a.subsidiaries.length ? `${a.subsidiaries.length} filiale${a.subsidiaries.length > 1 ? 's' : ''}` : '', a.markets.length ? `${a.markets.length} pays étranger${a.markets.length > 1 ? 's' : ''}` : ''].filter(Boolean);
  return (
    <Section>
      <div className="pn-list">
        <Item onClick={() => store.open('marche', 'group')} label="Groupe et international">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">Groupe et international</b>
            <span className="k-muted">{bits.length ? bits.join(' · ') : atLeast(a, 'scaleup') ? 'Racheter, ouvrir un pays, choisir ton cap.' : 'Rachats et pays étrangers dès l’étape Scale-up.'}</span>
          </div>
        </Item>
        <Item onClick={() => store.open('ambitions', 'pressure')} label="Tes marchés et ce qui les menace">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">Tes marchés et ce qui les menace</b>
            <span className="k-muted">Maturité, ruptures technologiques, autorités de la concurrence</span>
          </div>
        </Item>
      </div>
    </Section>
  );
}

/** routes of the ambition system in the Market tab, or null */
export function ambitionMarketScreen(g: GameState, sub: string | null) {
  if (sub === 'group') return <GroupScreen g={g} />;
  if (sub?.startsWith('buy:')) {
    const c = g.competitors.find((x) => x.id === sub.slice(4));
    if (c) return <BuyScreen g={g} competitor={c} />;
  }
  return null;
}
