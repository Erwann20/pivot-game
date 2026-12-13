// Panel « accueil »: the home dashboard. At a glance: the situation in four figures, what to do now (with a button that
// does it or opens the right screen), what goes badly, what goes well, the products, and the course (stage, objectives).
import type { GameState } from '../../../engine/core/types';
import { formatDay, formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { nextStage, objectiveProgress, readAmbition, STAGE_DEFS, stageProgress } from '../../../engine/systems/ambition';
import { runwayMonths } from '../../../engine/systems/finance';
import { store, useStore } from '../../../game/store';
import { act, Bar, Btn, Chip, Concept, formatRunway, IconBtn, ScreenHelp, Tile, useIsPhone } from '../../kit';
import { initial, LIFE_LABEL, lifeStage, monthlyRevenue, payroll, productColor, userGrowth } from '../common/derive';
import { pct, plural } from '../common/labels';
import { Empty, Header, Screen, Section, Stat } from '../common/ui';
import { isBrick } from '../../../engine/systems/platforms/rules';
import { companyRevenue, diagnose, liveProducts, revenueWhy, type Link, type Signal, type Todo } from './signals';
import './home.css';

const go = (l?: Link) => l && store.open(l.tab, l.sub);

export function HomeView({ g }: { g: GameState }) {
  const phone = useIsPhone();
  const d = diagnose(g);
  const a = readAmbition(g);
  const rev = companyRevenue(g);
  const users = liveProducts(g).reduce((s, p) => s + p.users, 0);
  const runway = runwayMonths(g, DATA);
  const here = g.people.filter((p) => p.hiredDay <= g.clock.day);
  return (
    <Screen>
      <Header
        title="Accueil"
        sub={`${g.company.name} · ${STAGE_DEFS[a.stage].name} · ${formatDay(g.clock.day)}`}
        action={
          phone ? (
            <span className="k-row" style={{ gap: 6 }}>
              <IconBtn icon="bureau" kind="plain" label="Voir le bureau" onClick={() => store.open('bureau')} />
              <IconBtn icon="settings" kind="plain" label="Partie : sauvegardes et paramètres" onClick={() => store.open('plus', 'saves')} />
            </span>
          ) : undefined
        }
      />
      <ScreenHelp id="accueil" title="Ton tableau de bord">
        Où tu en es et quoi faire maintenant. Chaque bouton règle la ligne.
      </ScreenHelp>
      <div className="hm-figures">
        <Stat label={<>Trésorerie <Concept id="runway" /></>} value={formatMoney(g.company.cash)} sub={runway > 99 ? 'Tes revenus couvrent tes dépenses' : `Tient ${formatRunway(runway)}`} tone={runway < 6 ? 'warn' : 'ok'} />
        <Stat label="Revenus par mois" value={formatMoney(rev.now)} sub={rev.before !== null && rev.before > 0 ? `${rev.now >= rev.before ? '+' : '−'}${pct(Math.abs(Math.round((rev.now / rev.before - 1) * 100)))} sur un mois` : 'Le mois dernier'} tone={rev.before !== null && rev.now < rev.before * 0.98 ? 'warn' : 'ok'} />
        <Stat label="Utilisateurs" value={formatNumber(users)} sub={plural(liveProducts(g).length, 'produit en ligne', 'produits en ligne')} />
        <Stat label="Équipe" value={plural(here.length, 'personne', 'personnes')} sub={`${formatMoney(payroll(g))} par mois`} />
      </div>
      <TodoCard g={g} todo={d.todo} />
      <ProductsCard g={g} />
      <div className="hm-pair">
        <SignalCard title="Ce qui va mal" tone="bad" list={d.bad} empty="Rien d’inquiétant pour l’instant." />
        <SignalCard title="Ce qui va bien" tone="ok" list={d.good} empty={g.products.length ? 'Patience : les bonnes nouvelles arrivent avec les premiers utilisateurs.' : 'Tout commence avec ton premier produit.'} />
      </div>
      <CourseCard g={g} />
    </Screen>
  );
}

function TodoCard({ g, todo }: { g: GameState; todo: Todo[] }) {
  const shown = todo.slice(0, 6);
  return (
    <Section title="À faire maintenant" right={todo.length > shown.length ? `${todo.length - shown.length} de plus` : undefined}>
      {!shown.length && <Empty>Rien d’urgent. Laisse tourner le temps, ou prépare la suite : un produit, une embauche, une amélioration.</Empty>}
      <div className="pn-list">
        {shown.map((t) => (
          <div key={t.id} className={`hm-todo ${t.rank === 0 ? 'urgent' : ''}`}>
            <span className="hm-todo-dot" aria-hidden="true" />
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">{t.title}</b>
              {t.detail && <span className="k-muted">{t.detail}</span>}
            </div>
            <Btn kind={t.rank === 0 ? 'primary' : 'soft'} onClick={() => (t.command ? act(t.command, `${g.products.find((p) => t.command && 'productId' in t.command && p.id === t.command.productId)?.name ?? 'Le produit'} est en ligne.`) : go(t.link))}>
              {t.action}
            </Btn>
          </div>
        ))}
      </div>
    </Section>
  );
}

function SignalCard({ title, tone, list, empty }: { title: string; tone: 'ok' | 'bad'; list: Signal[]; empty: string }) {
  return (
    <Section title={title} className={`hm-signals ${tone}`} right={list.length ? String(list.length) : undefined}>
      {!list.length && <Empty>{empty}</Empty>}
      <div className="pn-list">
        {list.map((s) => (
          <button key={s.id} className="hm-signal" onClick={() => go(s.link)} disabled={!s.link}>
            <span className={`hm-mark ${tone}`} aria-hidden="true" />
            <span className="pn-grow pn-col" style={{ gap: 1 }}>
              <b>{s.text}</b>
              {s.detail && <span className="k-muted">{s.detail}</span>}
            </span>
          </button>
        ))}
      </div>
    </Section>
  );
}

/** the products with their revenue, and why it moved last month, right here (no sheet to open) */
function ProductsCard({ g }: { g: GameState }) {
  const list = g.products.filter((p) => p.stage !== 'closed');
  if (!list.length) return null;
  return (
    <Section title="Tes produits et leurs revenus" right={<button className="g-link" onClick={() => store.open('produits', 'liste')}>Tout voir</button>}>
      <div className="pn-list">
        {list.map((p) => {
          const growth = userGrowth(p);
          const why = !isBrick(p) ? revenueWhy(g, p) : null;
          return (
            <div key={p.id} className="hm-prod">
              <button className="pn-item" onClick={() => store.open('produits', p.id)} aria-label={`Ouvrir ${p.name}`}>
                <Tile letter={initial(p.name)} color={productColor(g, p)} size={36} />
                <span className="pn-grow pn-col" style={{ gap: 0 }}>
                  <b className="pn-name pn-ellipsis">{p.name}</b>
                  <span className="k-muted pn-ellipsis">{p.stage === 'live' ? `${formatMoney(monthlyRevenue(p))} par mois · ${formatNumber(p.users)} utilisateurs` : LIFE_LABEL[lifeStage(g, p)]}</span>
                </span>
                {growth !== null && p.stage === 'live' && <Chip tone={growth < -0.01 ? 'warn' : growth > 0.01 ? 'ok' : undefined}>{growth >= 0 ? '+' : '−'}{pct(Math.abs(Math.round(growth * 100)))}</Chip>}
              </button>
              {why && why.causes.length + (why.tone === 'flat' ? 0 : 1) > 0 && (
                <div className="hm-why">
                  <span className={why.tone === 'warn' ? 'pn-warn' : why.tone === 'ok' ? 'pn-ok' : 'k-muted'}>{why.summary}</span>
                  {why.causes.slice(0, 3).map((c) =>
                    c.link ? (
                      <button key={c.text} className="hm-cause" onClick={() => store.open(c.link!.tab, c.link!.sub)}>{c.text}</button>
                    ) : (
                      <span key={c.text} className="hm-cause plain">{c.text}</span>
                    ),
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function CourseCard({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const next = nextStage(a.stage);
  return (
    <Section title={<>Ton cap <Concept id="stage" /></>} right={<button className="g-link" onClick={() => store.open('ambitions', null)}>Ambitions</button>}>
      {next ? (
        <div className="pn-col" style={{ gap: 6 }}>
          <div className="k-between">
            <span className="pn-name">{STAGE_DEFS[a.stage].name} → {STAGE_DEFS[next].name}</span>
            <b className="pn-num pn-accent">{pct(Math.round(stageProgress(g, DATA, next) * 100))}</b>
          </div>
          <Bar pct={stageProgress(g, DATA, next) * 100} />
        </div>
      ) : (
        <span className="pn-text">Tu es au sommet : défends ta place.</span>
      )}
      {a.objectives.slice(0, 3).map((o) => {
        const p = objectiveProgress(g, DATA, o);
        return (
          <div key={o.id} className="pn-col" style={{ gap: 4 }}>
            <div className="k-between" style={{ alignItems: 'flex-start' }}>
              <span className="pn-text pn-min0">{o.title}</span>
              <span className="k-muted" style={{ flex: 'none' }}>{p.text}</span>
            </div>
            <Bar pct={p.ratio * 100} height={6} />
          </div>
        );
      })}
    </Section>
  );
}

export default function HomePanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <HomeView g={ui.game} />;
}
