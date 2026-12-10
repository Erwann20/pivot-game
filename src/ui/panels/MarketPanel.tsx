// Panel « marche »: overview by product type (potential, shares, competitors, segments) · competitor:<id>.
import { useState } from 'react';
import { techDef, techStage } from '../../engine/core/techs';
import type { Competitor, GameState, Id } from '../../engine/core/types';
import { dayToDate, formatMoney, formatNumber, inCountry } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { store, useStore } from '../../game/store';
import { Chip, Tile } from '../kit';
import { Donut, Legend } from './common/charts';
import { availableTypes, country, initial, marketPotential, productType, sharesOf } from './common/derive';
import { formatCount, pct, priceLevelLabel, TECH_STAGE_LABEL, TECH_STAGE_TONE } from './common/labels';
import { Alert, Empty, Header, Item, Pills, Screen, Section, Stat } from './common/ui';

const PLAYER_COLORS = ['#6247d9', '#8f7ae8', '#4a33b0'];

export function MarketView({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub?.startsWith('competitor:')) {
    const c = g.competitors.find((x) => x.id === sub.slice(11));
    if (c) return <CompetitorSheet g={g} competitor={c} />;
  }
  return <MarketOverview g={g} />;
}

/** product types to show: those where the player is present first, then the others open at this date */
function marketTypes(g: GameState): Id[] {
  const mine = [...new Set(g.products.filter((p) => p.stage !== 'closed').map((p) => p.typeId))];
  return [...mine, ...availableTypes(g).map((t) => t.id).filter((id) => !mine.includes(id))];
}

function MarketOverview({ g }: { g: GameState }) {
  const types = marketTypes(g);
  const [typeId, setTypeId] = useState<Id | null>(types[0] ?? null);
  const type = typeId ? productType(typeId) : undefined;
  if (!type) {
    return (
      <Screen>
        <Header title="Marché" />
        <Section><Empty>Aucun marché ouvert pour l’instant.</Empty></Section>
      </Screen>
    );
  }
  const potential = marketPotential(g, type.id);
  const shares = sharesOf(g, type.id);
  const taken = shares.reduce((a, s) => a + s.users, 0);
  const competitors = g.competitors.filter((c) => c.typeId === type.id).sort((a, b) => Number(b.alive) - Number(a.alive) || b.users - a.users);
  const present = g.products.some((p) => p.typeId === type.id && p.stage !== 'closed');
  let pi = 0;
  const color = (s: { player: boolean; color: string }) => (s.player ? PLAYER_COLORS[pi++ % PLAYER_COLORS.length] : s.color);
  const slices = shares.map((s) => ({ id: s.id, label: s.name, value: s.users, color: color(s) }));
  const mine = shares.filter((s) => s.player).reduce((a, s) => a + s.share, 0);
  return (
    <Screen>
      <Header title="Marché" sub={present ? 'Là où tu es présent' : 'Un marché que tu pourrais viser'} />
      {types.length > 1 && <Pills label="Type de produit" options={types.map((id) => ({ id, label: productType(id)?.name ?? id }))} value={type.id} onChange={setTypeId} />}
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
                      {s.player ? <b>{s.name} (toi)</b> : s.name}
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
