// Panel « marche »: overview of a market (potential, shares, competitors, segments) · competitor:<id>, and the
// ambition screens group · buy:<id>.
// Tabs show only the markets where the player has a product; « Autres marchés » opens a browser by category.
import { useState } from 'react';
import { techDef, techStage } from '../../engine/core/techs';
import type { Competitor, GameState, Id } from '../../engine/core/types';
import { dayToDate, formatMoney, formatNumber, inCountry } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { store, useStore } from '../../game/store';
import { Chip, Tile } from '../kit';
import { brandColor, brandOf } from '../../engine/systems/identity/brand';
import { LogoMark } from './brand/Logo';
import { ambitionMarketScreen, CompetitorDeal, GroupLink } from './ambition/GroupScreens';
import { Donut, Legend } from './common/charts';
import { competitionLevel, country, initial, marketPotential, productType, sharesOf, typeGroups, typeState } from './common/derive';
import { formatCount, formatPeople, pct, priceLevelLabel, TECH_STAGE_LABEL, TECH_STAGE_TONE } from './common/labels';
import { Alert, CategoryPills, Empty, Header, Item, Pills, Screen, Section, Stat } from './common/ui';

const PLAYER_COLORS = ['#6247d9', '#8f7ae8', '#4a33b0'];

export function MarketView({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub?.startsWith('competitor:')) {
    const c = g.competitors.find((x) => x.id === sub.slice(11));
    if (c) return <CompetitorSheet g={g} competitor={c} />;
  }
  const ambition = ambitionMarketScreen(g, sub);
  if (ambition) return ambition;
  return <MarketOverview g={g} />;
}

/** product types where the player has a product (being built or live), oldest first */
function myTypes(g: GameState): Id[] {
  return [...new Set(g.products.filter((p) => p.stage !== 'closed').map((p) => p.typeId))];
}

const OTHER = '__other';

function MarketOverview({ g }: { g: GameState }) {
  const markets = myTypes(g);
  const [typeId, setTypeId] = useState<Id | null>(markets[0] ?? null);
  // the market browser (by category) is open when asked, and when there is nothing to show yet
  const [browsing, setBrowsing] = useState(false);
  const type = typeId ? productType(typeId) : undefined;
  const pick = (id: Id) => {
    setTypeId(id);
    setBrowsing(false);
  };
  const shown = type && !markets.includes(type.id) ? [...markets, type.id] : markets;
  const tabs = shown.length ? (
    <Pills
      label="Marché affiché"
      options={[...shown.map((id) => ({ id, label: productType(id)?.name ?? id })), { id: OTHER, label: 'Autres marchés' }]}
      value={browsing || !type ? OTHER : type.id}
      onChange={(id) => (id === OTHER ? setBrowsing(!browsing) : pick(id))}
    />
  ) : null;
  if (!type || browsing) {
    return (
      <Screen>
        <Header title="Marché" sub={markets.length ? 'Explore un autre marché' : 'Explore les marchés avant de te lancer'} />
        {tabs}
        <MarketBrowser g={g} current={type?.id ?? null} onPick={pick} />
      </Screen>
    );
  }
  const potential = marketPotential(g, type.id);
  const shares = sharesOf(g, type.id);
  const taken = shares.reduce((a, s) => a + s.users, 0);
  const competitors = g.competitors.filter((c) => c.typeId === type.id).sort((a, b) => Number(b.alive) - Number(a.alive) || b.users - a.users);
  const present = g.products.some((p) => p.typeId === type.id && p.stage !== 'closed');
  let pi = 0;
  // identity system: the player's products take their brand colour
  const color = (s: { id: string; player: boolean; color: string }) => (s.player ? (g.products.some((p) => p.id === s.id) ? brandColor(g, s.id) : PLAYER_COLORS[pi++ % PLAYER_COLORS.length]) : s.color);
  const logoOf = (id: string) => {
    const b = g.products.some((p) => p.id === id) ? brandOf(g, id) : null;
    return b ? <span style={{ display: 'inline-flex', verticalAlign: 'middle', marginRight: 6 }}><LogoMark spec={b.logo} size={18} /></span> : null;
  };
  const slices = shares.map((s) => ({ id: s.id, label: s.name, value: s.users, color: color(s) }));
  const mine = shares.filter((s) => s.player).reduce((a, s) => a + s.share, 0);
  return (
    <Screen>
      <Header title="Marché" sub={present ? 'Là où tu es présent' : 'Un marché que tu pourrais viser'} />
      {tabs}
      <Section>
        <span className="pn-name">{type.name}</span>
        <span className="pn-text">{type.blurb}</span>
      </Section>
      <div className="pn-stats">
        <Stat label={`Potentiel ${inCountry(country(g))}`} value={formatCount(potential)} sub="personnes intéressées" />
        <Stat label="Déjà conquis" value={potential ? pct(Math.round((100 * taken) / potential)) : '—'} sub={`${formatNumber(taken)} utilisateurs`} />
      </div>
      <Section title="Parts de marché" right={present ? `Toi ${pct(Math.round(mine * 1000) / 10, 1)}` : undefined}>
        {shares.length ? (
          <>
            <div className="pn-donut">
              <Donut ariaLabel={`Parts de marché, ${type.name}`} slices={slices} size={116} center={<b style={{ fontSize: 15 }}>{formatNumber(taken)}</b>} />
              <div className="pn-col pn-min0" style={{ gap: 6 }}>
                {shares.slice(0, 5).map((s, i) => (
                  <div key={s.id} className="k-between" style={{ fontSize: 13, fontWeight: 700 }}>
                    <span className="pn-ellipsis">
                      <i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: slices[i].color, marginRight: 6 }} />
                      {s.player ? <b>{logoOf(s.id)}{s.name} (toi)</b> : s.name}
                    </span>
                    <span className="pn-num">{pct(Math.round(s.share * 100))}</span>
                  </div>
                ))}
              </div>
            </div>
            {shares.length > 5 && <Legend items={shares.slice(5).map((s, i) => ({ label: `${s.name} ${pct(Math.round(s.share * 100))}`, color: slices[i + 5].color }))} />}
          </>
        ) : (
          <Empty>Personne n’est encore sur ce marché.</Empty>
        )}
        {!present && <span className="k-muted">Tu n’as pas de produit de ce type. Crée-en un depuis l’onglet Produits.</span>}
      </Section>
      <Section title="Concurrents" right={competitors.length ? `${competitors.filter((c) => c.alive).length} en activité` : undefined}>
        {!competitors.length && <Empty>Aucun concurrent repéré pour l’instant.</Empty>}
        <div className="pn-list">
          {competitors.map((c) => (
            <Item key={c.id} onClick={() => store.open('marche', `competitor:${c.id}`)} label={`Fiche de ${c.name}`}>
              <Tile letter={initial(c.name)} color={c.alive ? c.color : '#8a8197'} size={40} />
              <div className="pn-grow pn-col" style={{ gap: 1 }}>
                <span className="pn-ellipsis"><b className="pn-name">{c.name}</b>{!c.alive && <span className="k-muted"> · disparu</span>}</span>
                <span className="k-muted pn-ellipsis">{formatNumber(c.users)} utilisateurs · qualité {Math.round(c.quality)} · prix {priceLevelLabel(c.priceLevel).toLowerCase()}</span>
                {c.lastMove && <span className="pn-ellipsis" style={{ fontSize: 13, fontWeight: 700 }}>{c.lastMove}</span>}
              </div>
            </Item>
          ))}
        </div>
      </Section>
      <GroupLink g={g} />
      <Section title="Clientèle">
        {type.segments.map((s) => {
          const wants = [s.wants.price >= 0.6 && 'le prix', s.wants.quality >= 0.6 && 'la qualité', s.wants.features >= 0.6 && 'les fonctionnalités'].filter(Boolean);
          return (
            <div key={s.id} className="pn-col">
              <div className="k-between">
                <span className="pn-name">{s.name}</span>
                <span className="k-muted">{pct(Math.round(s.share * 100))} du marché</span>
              </div>
              <span className="k-muted">{wants.length ? `Regardent surtout ${wants.join(' et ')}` : 'Peu exigeants'}</span>
            </div>
          );
        })}
      </Section>
    </Screen>
  );
}

/** choose a market to look at: categories, then the types open today in the chosen one */
function MarketBrowser({ g, current, onPick }: { g: GameState; current: Id | null; onPick: (id: Id) => void }) {
  const groups = typeGroups(g).filter((x) => x.open > 0);
  const start = groups.find((x) => x.types.some((t) => t.id === current)) ?? groups[0];
  const [catId, setCatId] = useState<Id | null>(start?.id ?? null);
  const group = groups.find((x) => x.id === catId) ?? groups[0];
  if (!group) return <Section><Empty>Aucun marché ouvert pour l’instant.</Empty></Section>;
  return (
    <>
      <CategoryPills label="Catégorie de marchés" groups={groups} value={group.id} onChange={setCatId} />
      <Section title={group.name} right={`${group.open} marché${group.open > 1 ? 's' : ''}`}>
        <div className="pn-list">
          {group.types
            .filter((t) => typeState(g, t) === 'open')
            .map((t) => {
              const potential = marketPotential(g, t.id);
              const taken = sharesOf(g, t.id).reduce((a, x) => a + x.users, 0);
              const level = competitionLevel(taken, potential);
              const mine = g.products.some((p) => p.typeId === t.id && p.stage !== 'closed');
              return (
                <Item key={t.id} onClick={() => onPick(t.id)} label={`Marché : ${t.name}`}>
                  <div className="pn-grow pn-col" style={{ gap: 2 }}>
                    <span className="pn-name">{t.name}{mine && <span className="k-muted"> · tu y es</span>}</span>
                    <span className="k-muted">{formatPeople(potential)} · {level.text.toLowerCase()}</span>
                  </div>
                </Item>
              );
            })}
        </div>
      </Section>
    </>
  );
}

function CompetitorSheet({ g, competitor: c }: { g: GameState; competitor: Competitor }) {
  const type = productType(c.typeId);
  const share = sharesOf(g, c.typeId).find((s) => s.id === c.id);
  const tech = DATA.techs.some((t) => t.id === c.techId) ? techDef(DATA, c.techId) : null;
  const stage = tech ? techStage(g, tech) : null;
  const mine = g.products.filter((p) => p.typeId === c.typeId && p.stage === 'live');
  const since = dayToDate(c.foundedDay).getUTCFullYear();
  const means = c.cash > 500000 ? 'Très confortables' : c.cash > 100000 ? 'Confortables' : c.cash > 20000 ? 'Serrés' : 'À sec';
  return (
    <Screen>
      <Header title={c.name} sub={`${type?.name ?? c.typeId} · depuis ${since}`} onBack={() => store.open('marche', null)} action={<Tile letter={initial(c.name)} color={c.alive ? c.color : '#8a8197'} size={44} />} />
      {!c.alive && <Alert tone="info">{c.name} a disparu du marché.</Alert>}
      {c.lastMove && <Alert tone="info">Dernier mouvement : {c.lastMove}</Alert>}
      <div className="pn-stats">
        <Stat label="Utilisateurs" value={formatNumber(c.users)} sub={share ? `${pct(Math.round(share.share * 100))} du marché` : undefined} />
        <Stat label="Qualité" value={`${Math.round(c.quality)} sur 100`} />
        <Stat label="Prix" value={priceLevelLabel(c.priceLevel)} />
        <Stat label="Marketing" value={formatMoney(c.marketing)} sub="par mois, estimé" />
      </div>
      <Section title="Coulisses">
        <div className="pn-line"><span>Technologie</span><span className="pn-wrap">{tech?.name ?? c.techId}{stage && <Chip tone={TECH_STAGE_TONE[stage]}>{TECH_STAGE_LABEL[stage]}</Chip>}</span></div>
        <div className="pn-line"><span>Moyens financiers</span><span>{means}</span></div>
      </Section>
      {mine.length > 0 && (
        <Section title="Face à toi">
          {mine.map((p) => (
            <div key={p.id} className="pn-col" style={{ gap: 6 }}>
              <span className="pn-name">{p.name}</span>
              <Compare label="Utilisateurs" mine={formatNumber(p.users)} theirs={formatNumber(c.users)} win={p.users >= c.users} />
              <Compare label="Qualité" mine={`${Math.round(p.quality)}`} theirs={`${Math.round(c.quality)}`} win={p.quality >= c.quality} />
              <Compare label="Marketing par mois" mine={formatMoney(p.marketing)} theirs={formatMoney(c.marketing)} win={p.marketing >= c.marketing} />
            </div>
          ))}
        </Section>
      )}
      <CompetitorDeal g={g} competitor={c} />
    </Screen>
  );
}

function Compare({ label, mine, theirs, win }: { label: string; mine: string; theirs: string; win: boolean }) {
  return (
    <div className="pn-line">
      <span className="k-muted" style={{ fontSize: 13 }}>{label}</span>
      <span>
        <b className={win ? 'pn-ok' : 'pn-warn'}>{mine}</b> <span className="k-muted">contre {theirs}</span>
      </span>
    </div>
  );
}

export default function MarketPanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <MarketView key={ui.sub ?? ''} g={ui.game} sub={ui.sub} />;
}
