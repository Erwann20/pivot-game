// Product sheet: figures, chart, operations (support, bugs, incidents, prospects: the work success brings, with the role
// that handles each), campaigns and contracts, board summary, quality, price and revenue model, marketing, servers,
// launch, closing.
import { useState } from 'react';
import type { GameState, Product, Role, SkillMap, Task } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, MenuButton, ScreenHelp, Seg, Tile, toast, type MenuGroup } from '../../kit';
import { ProductLogo } from '../brand/Logo';
import { ProductBrandCard } from '../brand/BrandScreens';
import { AssignPicker } from '../common/AssignPicker';
import { offerFull } from '../../../engine/systems/infra';
import { hostLabel } from '../infra/shared';
import { LineChart, thinLabels } from '../common/charts';
import { activeCampaigns, boardCards, capacity, cardMode, cardStarted, cardTitle, cardWork, contractRevenue, featureLevel, hasRole, leadChance, managerOf, MAX_LEVEL, openLeads, pipelineValue, queues, remainingOf, type QueueView } from '../../../engine/systems/products';
import { isBrick } from '../../../engine/systems/platforms/rules';
import { coreReady, productFeature, featureProgress, initial, LIFE_LABEL, lifeStage, monthlyRevenue, personColor, productType, revenueModel, shortName, taskLabel, techName, userGrowth, workersOn } from '../common/derive';
import { pct, plural, ROLE_HIRE, ROLE_LABEL } from '../common/labels';
import { axisMonth } from '../common/time';
import { Alert, Confirm, Empty, Header, Screen, Section, Stat, Stepper, useCommand } from '../common/ui';
import { ServiceSections, ServicesCard } from '../ecosystem/Ecosystem';
import { revenueWhy } from '../home/signals';
import { assignAll, taskMenu, taskProduct, teamMenu, workload } from '../team/actions';
import { openCreateTeam } from '../team/TeamDialogs';
import { productTeam, teamLead, teamMembers, titleOf } from '../../../engine/systems/team';
import { boardWorkers, cardProgress, HEADING_LABEL, kindLabel, leftText } from './Board';
import './products.css';

export function ProductSheet({ g, product: p, back = true }: { g: GameState; product: Product; back?: boolean }) {
  const type = productType(p.typeId);
  const stage = lifeStage(g, p);
  const ready = p.stage === 'building' && coreReady(p);
  const service = isBrick(p);
  return (
    <Screen>
      <Header title={p.name} sub={`${service ? 'Service maison' : (type?.name ?? p.typeId)} · ${LIFE_LABEL[stage]}`} onBack={back ? () => store.open('produits', null) : undefined} action={<button className="br-logo-btn" onClick={() => store.open('produits', `${p.id}:brand`)} aria-label={`Logo et identité de ${p.name}`}><ProductLogo g={g} p={p} size={44} /></button>} />
      <ScreenHelp id="fiche-produit" title="La fiche d’un produit">
        Tout ce qui concerne ce produit au même endroit : qui travaille dessus (change leur tâche d’un clic), pourquoi ses revenus bougent, ses fonctionnalités à améliorer, ses services et ses serveurs.
      </ScreenHelp>
      {p.stage === 'building' && <LaunchCard g={g} product={p} ready={ready} />}
      {p.stage === 'closed' && <Alert tone="info">Ce produit est fermé : il n’a plus d’utilisateurs ni de revenus.</Alert>}
      {p.stage !== 'building' && <Figures product={p} />}
      {p.stage !== 'closed' && <TeamCard g={g} product={p} />}
      {p.stage === 'live' && !service && <WhyCard g={g} product={p} />}
      {service && p.stage !== 'closed' && <ServiceSections g={g} b={p} />}
      {p.stage === 'live' && <History product={p} />}
      {p.stage === 'live' && <OpsCard g={g} product={p} />}
      {p.stage === 'live' && <GrowthCard g={g} product={p} />}
      <Features g={g} product={p} primary={!ready && p.stage !== 'closed'} />
      {p.stage !== 'closed' && <QualityCard g={g} product={p} />}
      {p.stage !== 'closed' && !service && <MoneyCard product={p} />}
      {p.stage !== 'closed' && !service && <ProductBrandCard g={g} product={p} />}
      {p.stage !== 'closed' && !service && <ServicesCard g={g} product={p} />}
      {p.stage !== 'closed' && <InfraCard product={p} />}
      {p.stage !== 'closed' && <CloseCard product={p} />}
    </Screen>
  );
}

function LaunchCard({ g, product: p, ready }: { g: GameState; product: Product; ready: boolean }) {
  const { run, error } = useCommand();
  const type = productType(p.typeId);
  const core = p.features.filter((f) => type?.features.find((d) => d.id === f.id)?.core);
  const done = core.length ? core.reduce((a, f) => a + featureProgress(f), 0) / core.length : 0;
  return (
    <Section title="Lancement" right={`Créé le ${formatDate(p.createdDay)}`}>
      {ready ? (
        <span className="pn-text">Les fonctionnalités indispensables sont en ligne. Tu peux ouvrir {p.name} au public : les premiers utilisateurs arriveront dans les jours qui suivent.</span>
      ) : (
        <>
          <div className="k-between pn-text">
            <span>Fonctionnalités indispensables</span>
            <b className="pn-accent pn-num">{pct(Math.round(done))}</b>
          </div>
          <Bar pct={done} />
          <span className="k-muted">Le lancement sera possible quand elles seront toutes terminées.{workersOn(g, p.id).length ? '' : ' Personne n’y travaille pour l’instant.'}</span>
        </>
      )}
      {error && <Alert>{error}</Alert>}
      {ready && (
        <Btn kind="primary" onClick={() => run({ type: 'product/launch', productId: p.id })}>
          Lancer {p.name}
        </Btn>
      )}
    </Section>
  );
}

function Figures({ product: p }: { product: Product }) {
  const growth = userGrowth(p);
  const h = p.history;
  const prev = h.length >= 2 ? h[h.length - 2] : null;
  const last = h.length ? h[h.length - 1] : null;
  const revDiff = last && prev ? last.revenue - prev.revenue : null;
  const qDiff = last && prev ? last.quality - prev.quality : null;
  return (
    <div className="pn-stats">
      <Stat label="Utilisateurs" value={formatNumber(p.users)} sub={growth === null ? 'Premier mois' : `${growth >= 0 ? '+' : '−'}${pct(Math.abs(Math.round(growth * 100)))} le mois dernier`} tone={growth !== null && growth < 0 ? 'warn' : 'ok'} />
      <Stat label="Revenus par mois" value={formatMoney(monthlyRevenue(p))} sub={revDiff === null ? `${formatMoney(p.monthRevenue)} ce mois-ci` : `${formatMoney(revDiff, { sign: true })} sur un mois`} tone={revDiff !== null && revDiff < 0 ? 'warn' : 'ok'} />
      <Stat label="Qualité" value={`${Math.round(p.quality)} sur 100`} sub={qDiff === null || Math.abs(qDiff) < 2 ? 'Stable' : qDiff > 0 ? 'En hausse' : 'En baisse'} tone={qDiff !== null && qDiff <= -2 ? 'warn' : undefined} />
      <Stat label="Bugs ouverts" value={formatNumber(p.bugs)} sub={`Dette ${Math.round(p.debt)} sur 100`} tone={p.debt >= 60 ? 'warn' : undefined} />
    </div>
  );
}

function History({ product: p }: { product: Product }) {
  const [what, setWhat] = useState<'users' | 'revenue'>('users');
  const h = p.history;
  return (
    <Section title="Évolution" right={h.length ? `${h.length} mois` : undefined}>
      <Seg options={[{ id: 'users', label: 'Utilisateurs' }, { id: 'revenue', label: 'Revenus' }]} value={what} onChange={setWhat} />
      {h.length < 2 ? (
        <Empty>Le graphique se remplit à chaque fin de mois.</Empty>
      ) : (
        <LineChart
          ariaLabel={what === 'users' ? 'Utilisateurs par mois' : 'Revenus par mois'}
          series={[{ values: h.map((m) => (what === 'users' ? m.users : m.revenue)), color: what === 'users' ? 'var(--accent)' : 'var(--ok)', area: true }]}
          labels={thinLabels(h.map((m) => axisMonth(m.month)))}
          formatY={what === 'users' ? formatNumber : formatMoney}
          dot={{ index: h.length - 1, value: what === 'users' ? h[h.length - 1].users : h[h.length - 1].revenue, color: what === 'users' ? 'var(--accent)' : 'var(--ok)' }}
        />
      )}
    </Section>
  );
}

/** the task that works on a queue, and the skill it needs */
const QUEUE_TASK: Record<QueueView['id'], { task: (p: Product) => Task; work: Partial<SkillMap> }> = {
  tickets: { task: (p) => ({ kind: 'support', productId: p.id }), work: { sales: 1 } },
  bugs: { task: (p) => ({ kind: 'bugs', productId: p.id }), work: { dev: 1 } },
  incidents: { task: (p) => ({ kind: 'bugs', productId: p.id }), work: { dev: 1 } },
  leads: { task: () => ({ kind: 'sales' }), work: { sales: 1 } },
};

/** the work success brings, as gauges: support requests, bugs reported, server incidents, prospects; each with the role
 *  that handles it (a link to hire it when the team has nobody) */
function OpsCard({ g, product: p }: { g: GameState; product: Product }) {
  const [picking, setPicking] = useState<QueueView['id'] | null>(null);
  const o = p.ops;
  const sat = Math.round(o?.satisfaction ?? 70);
  const aware = Math.round(o?.awareness ?? 0);
  const rows = queues(p, { count: openLeads(p).length, perDay: leadChance(p.users), value: pipelineValue(p) });
  return (
    <Section title="Activité" right="Ce que le succès demande">
      <div className="pn-stats">
        <Stat label="Satisfaction" value={`${sat} sur 100`} sub={sat >= 65 ? 'Ils en parlent autour d’eux' : sat >= 45 ? 'Correcte' : 'Ils partent et le disent'} tone={sat < 45 ? 'warn' : 'ok'} />
        <Stat label="Notoriété" value={`${aware} sur 100`} sub={aware >= 20 ? 'Plus de visiteurs spontanés' : 'Peu connu'} />
      </div>
      {rows.map((q) => {
        const role: Role = q.role;
        const has = hasRole(g, role);
        const fill = q.fill * 100;
        const tone = q.fill >= 0.75 ? 'var(--bad)' : q.fill >= 0.4 ? 'var(--warn)' : undefined;
        const t = QUEUE_TASK[q.id];
        return (
          <div key={q.id} className="pn-col" style={{ gap: 6 }}>
            <div className="k-between">
              <span className="pn-name pn-min0">{q.label}</span>
              <b className="pn-num" style={{ color: tone }}>{formatNumber(Math.round(q.count))}{q.perDay >= 0.05 && <span className="k-muted"> · +{q.perDay.toLocaleString('fr-FR', { maximumFractionDigits: q.perDay < 1 ? 1 : 0 })} par jour</span>}</b>
            </div>
            <Bar pct={fill} color={tone} height={7} />
            <div className="k-between" style={{ alignItems: 'center' }}>
              <span className="k-muted pn-min0">{q.effect}</span>
              {!has && q.fill >= 0.25 ? (
                <Btn onClick={() => store.open('equipe', `hire:${role}`)}>{ROLE_HIRE[role]}</Btn>
              ) : (
                q.fill >= 0.25 && <Btn onClick={() => setPicking(picking === q.id ? null : q.id)}>Affecter</Btn>
              )}
            </div>
            {picking === q.id && <AssignPicker g={g} task={t.task(p)} work={t.work} techId={t.work.dev ? p.stack.lang : undefined} onDone={() => setPicking(null)} />}
          </div>
        );
      })}
    </Section>
  );
}

/** campaigns and contracts, with their screens */
function GrowthCard({ g, product: p }: { g: GameState; product: Product }) {
  const active = activeCampaigns(p);
  const running = active.filter((c) => c.status === 'running').length;
  const contracts = (p.deals ?? []).filter((d) => d.status === 'won').length;
  const revenue = contractRevenue(p, g.clock.day);
  const leads = openLeads(p).length;
  const marketer = hasRole(g, 'marketing');
  const seller = hasRole(g, 'sales');
  return (
    <Section title="Campagnes et contrats">
      <div className="k-between">
        <div className="pn-col pn-min0" style={{ gap: 0 }}>
          <span className="pn-name">Campagnes</span>
          <span className="k-muted">{active.length ? `${plural(running, 'en cours', 'en cours')}${active.length > running ? `, ${active.length - running} en préparation` : ''}` : marketer ? 'Aucune campagne en cours' : 'Il faut quelqu’un du marketing'}</span>
        </div>
        <Btn onClick={() => store.open('produits', `${p.id}:campaigns`)}>Ouvrir</Btn>
      </div>
      <div className="k-between">
        <div className="pn-col pn-min0" style={{ gap: 0 }}>
          <span className="pn-name">Contrats</span>
          <span className="k-muted">{contracts ? `${plural(contracts, 'contrat', 'contrats')} · ${formatMoney(revenue)} par mois` : 'Aucun contrat signé'}{leads ? ` · ${plural(leads, 'prospect', 'prospects')}` : ''}{!seller && leads ? ', sans commercial' : ''}</span>
        </div>
        <Btn onClick={() => store.open('produits', `${p.id}:deals`)}>Ouvrir</Btn>
      </div>
    </Section>
  );
}

function Features({ g, product: p, primary }: { g: GameState; product: Product; primary: boolean }) {
  const cards = boardCards(p);
  const doing = cards.filter((c) => cardStarted(p, c));
  const todo = cards.filter((c) => !cardStarted(p, c));
  const live = p.features.filter((f) => f.status === 'live');
  const ideas = p.board?.ideas.length ?? 0;
  const workers = boardWorkers(g, p);
  const pm = managerOf(g, p);
  const auto = !!p.board?.auto && !!pm;
  const shown = [...doing, ...todo].slice(0, 3);
  return (
    <Section title="Tableau produit" right={auto && pm ? `Piloté par ${shortName(pm)} · cap ${HEADING_LABEL[p.board!.heading].toLowerCase()}` : 'Manuel'}>
      <div className="pn-wrap">
        <Chip>{plural(ideas, 'idée', 'idées')}</Chip>
        <Chip>{todo.length} à faire</Chip>
        <Chip tone={doing.length ? 'accent' : undefined}>{doing.length} en cours</Chip>
        <Chip tone="ok">{live.length} en ligne</Chip>
      </div>
      {shown.map((c) => {
        const who = workers.get(c.id) ?? [];
        const started = cardStarted(p, c);
        const prog = cardProgress(p, c);
        return (
          <div key={c.id} className="pn-col" style={{ gap: 6 }}>
            <div className="k-between">
              <span className="pn-name pn-min0">{cardTitle(DATA, p, c)}{cardMode(p, c) === 'fast' && <span className="k-muted"> · au plus vite</span>}</span>
              {started ? <b className="pn-accent pn-num">{pct(Math.round(prog))}</b> : <Chip>{kindLabel(p, c)}</Chip>}
            </div>
            {started && <Bar pct={prog} />}
            <span className="k-muted">{who.length ? `${who.map(shortName).join(', ')} dessus · reste ${leftText(remainingOf(cardWork(p, c)))}` : `Personne dessus · ${leftText(remainingOf(cardWork(p, c)))}`}</span>
          </div>
        );
      })}
      {cards.length > shown.length && <span className="k-muted">Et {plural(cards.length - shown.length, 'autre carte', 'autres cartes')} sur le tableau.</span>}
      {live.length > 0 && <LiveFeatures product={p} />}
      {!p.features.length && <Empty>Aucune fonctionnalité pour l’instant.</Empty>}
      <Btn kind={primary ? 'primary' : 'soft'} onClick={() => store.open('produits', `${p.id}:board`)}>
        Ouvrir le tableau
      </Btn>
    </Section>
  );
}

/** the live features, each with its level and « Améliorer » right there (a card on the board) */
function LiveFeatures({ product: p }: { product: Product }) {
  const { run, error } = useCommand();
  const [all, setAll] = useState(false);
  const cards = boardCards(p);
  const live = p.features.filter((f) => f.status === 'live');
  const shown = all ? live : live.slice(0, 5);
  return (
    <div className="pn-col" style={{ gap: 4 }}>
      <span className="k-kicker">En ligne</span>
      {shown.map((f) => {
        const level = featureLevel(f);
        const planned = cards.some((c) => c.kind === 'improve' && c.featureId === f.id);
        const can = level < MAX_LEVEL && !planned && p.stage !== 'closed';
        const label = productFeature(p, f.id)?.name ?? f.id;
        return (
          <div key={f.id} className="k-between" style={{ minHeight: 44 }}>
            <button className="pn-col pn-min0 eco-link" style={{ gap: 0 }} onClick={() => store.open('produits', `${p.id}:feature:${f.id}`)} aria-label={`Fiche de ${label}`}>
              <span className="pn-name pn-ellipsis">{label}</span>
              <span className="k-muted">Niveau {level}{planned ? ' · amélioration prévue' : level >= MAX_LEVEL ? ' · au maximum' : ''}</span>
            </button>
            {can && <Btn label={`Améliorer ${label}`} onClick={() => run({ type: 'product/planCard', productId: p.id, kind: 'improve', featureId: f.id })}>Améliorer</Btn>}
          </div>
        );
      })}
      {live.length > 5 && <Btn kind="plain" onClick={() => setAll(!all)}>{all ? 'Moins' : `Les ${live.length} fonctionnalités`}</Btn>}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

/** who works on this product, each with a task menu; a menu to add someone to its board */
function TeamCard({ g, product: p }: { g: GameState; product: Product }) {
  const team = productTeam(g, p.id);
  const members = team ? teamMembers(g, team) : [];
  const lead = team ? teamLead(g, team) : undefined;
  const on = g.people.filter((x) => taskProduct(g, x.task)?.id === p.id);
  // the team's people lent elsewhere, and the people from elsewhere who help here
  const lent = members.filter((x) => { const t = taskProduct(g, x.task); return !!t && t.id !== p.id; });
  const others = g.people.filter((x) => !on.includes(x) && x.hiredDay <= g.clock.day);
  const left = boardCards(p).reduce((a, c) => { const w = remainingOf(cardWork(p, c)); a.dev = (a.dev ?? 0) + (w.dev ?? 0); a.design = (a.design ?? 0) + (w.design ?? 0); return a; }, {} as Partial<SkillMap>);
  const addMenu = (): MenuGroup[] => [
    {
      title: team ? `Faire rejoindre ${team.name}` : `Mettre sur le tableau de ${p.name}`,
      items: others.map((x) => ({
        label: x.name,
        detail: `${titleOf(g, x) ?? ROLE_LABEL[x.role]} · ${x.task ? taskLabel(g, x.task) : 'sans tâche'}`,
        onSelect: () => {
          if (!team) return assignAll([x], { kind: 'board', productId: p.id });
          const r = store.dispatch({ type: 'team/joinTeam', personId: x.id, teamId: team.id });
          toast(r.ok ? `${shortName(x)} rejoint ${team.name}.` : r.reason, r.ok ? 'ok' : 'bad');
        },
      })),
    },
    ...(team ? [{ title: 'Prêter pour un temps', items: others.filter((x) => x.teamId && x.teamId !== team.id).map((x) => ({ label: x.name, detail: 'Reste dans son équipe', onSelect: () => assignAll([x], { kind: 'board', productId: p.id }) })) }] : []),
  ];
  return (
    <Section title={team ? team.name : 'Qui travaille dessus'} right={team ? <MenuButton label={`Actions pour l’équipe ${team.name}`} groups={() => teamMenu(g, team)} /> : on.length ? plural(on.length, 'personne', 'personnes') : undefined}>
      {team ? (
        <span className="k-muted">
          Équipe dédiée · {plural(members.length, 'personne', 'personnes')} · {lead ? `menée par ${shortName(lead)}` : 'sans responsable'}
          {lent.length ? ` · ${plural(lent.length, 'prêtée', 'prêtées')} ailleurs` : ''}
          {boardCards(p).length ? ` · au tableau : ${leftText(left)}` : ''}
        </span>
      ) : (
        g.people.length > 1 && <span className="k-muted">Pas d’équipe dédiée : ceux qui y travaillent viennent de partout.</span>
      )}
      {!on.length && <span className="k-muted">Personne dessus pour l’instant.</span>}
      {on.map((x) => (
        <div key={x.id} className="pd-who">
          <button onClick={() => store.open('equipe', `person:${x.id}`)} aria-label={`Fiche de ${x.name}`}>
            <Tile letter={initial(x.name)} color={personColor(x)} size={32} />
            <span className="pn-col pn-min0" style={{ gap: 0 }}>
              <b className="pn-ellipsis">{shortName(x)}{team && x.teamId !== team.id && <span className="tm-lent">prêté</span>}</b>
              <span className="k-muted pn-ellipsis">{titleOf(g, x) ? `${titleOf(g, x)} · ` : ''}{taskLabel(g, x.task)} · {workload(g, x).text}</span>
            </span>
          </button>
          <MenuButton label={`Changer la tâche de ${x.name}`} groups={() => taskMenu(g, [x])} kind="soft">Tâche</MenuButton>
        </div>
      ))}
      <div className="pn-btns">
        {others.length > 0 && (
          <MenuButton label="Ajouter quelqu’un" groups={addMenu} kind="soft">
            Ajouter quelqu’un
          </MenuButton>
        )}
        {team ? (
          <Btn onClick={() => store.open('equipe', `hire:team:${team.id}`)}>Recruter pour l’équipe</Btn>
        ) : (
          g.people.length > 1 && <Btn onClick={() => openCreateTeam({ productId: p.id, name: `Équipe ${p.name}`, memberIds: on.map((x) => x.id) })}>Créer son équipe</Btn>
        )}
      </div>
    </Section>
  );
}

/** why the revenue moved last month, with the screen that answers each cause */
function WhyCard({ g, product: p }: { g: GameState; product: Product }) {
  const why = revenueWhy(g, p);
  if (!why) return null;
  return (
    <Section title="Pourquoi les revenus bougent">
      <span className={`pn-text ${why.tone === 'warn' ? 'pn-warn' : why.tone === 'ok' ? 'pn-ok' : ''}`}>{why.summary}</span>
      {why.causes.length > 0 && (
        <ul className="pd-why">
          {why.causes.map((c) => (
            <li key={c.text}>
              {c.link ? <button onClick={() => store.open(c.link!.tab, c.link!.sub)}>{c.text}</button> : <span className="pn-text">{c.text}</span>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function QualityCard({ g, product: p }: { g: GameState; product: Product }) {
  const [picking, setPicking] = useState<'bugs' | 'debt' | 'support' | null>(null);
  const on = (kind: 'bugs' | 'debt' | 'support') => g.people.filter((x) => x.task?.kind === kind && 'productId' in x.task && x.task.productId === p.id);
  const rows: { kind: 'bugs' | 'debt' | 'support'; label: string; value: string; hint: string; skill: Partial<SkillMap> }[] = [
    { kind: 'bugs', label: 'Bugs', value: formatNumber(p.bugs), hint: 'Les bugs font baisser la qualité perçue et partir des utilisateurs.', skill: { dev: 1 } },
    { kind: 'debt', label: 'Dette technique', value: `${Math.round(p.debt)} sur 100`, hint: 'La dette ralentit tous les développements suivants.', skill: { dev: 1 } },
  ];
  if (p.stage === 'live') rows.push({ kind: 'support', label: 'Support', value: '', hint: 'Répondre aux utilisateurs les garde plus longtemps.', skill: { sales: 1 } });
  return (
    <Section title="Qualité" right={`${Math.round(p.quality)} sur 100`}>
      <Bar pct={p.quality} color={p.quality < 40 ? 'var(--warn)' : undefined} />
      {rows.map((r) => {
        const who = on(r.kind);
        return (
          <div key={r.kind} className="pn-col" style={{ gap: 6 }}>
            <div className="k-between">
              <div className="pn-col pn-min0" style={{ gap: 0 }}>
                <span className="pn-name">{r.label}{r.value && <span className="k-muted"> · {r.value}</span>}</span>
                <span className="k-muted">{who.length ? `${who.map(shortName).join(', ')} dessus` : r.hint}</span>
              </div>
              <Btn onClick={() => setPicking(picking === r.kind ? null : r.kind)}>Affecter</Btn>
            </div>
            {picking === r.kind && <AssignPicker g={g} task={{ kind: r.kind, productId: p.id }} work={r.skill} techId={r.kind === 'support' ? undefined : p.stack.lang} onDone={() => setPicking(null)} />}
          </div>
        );
      })}
    </Section>
  );
}

/** the button to the monetization screen, by revenue model */
const MONEY_LINK: Record<string, string> = {
  ads: 'Publicité : formats, régie, ciblage',
  subscription: 'Formules, essai gratuit, annuel',
  commission: 'Commission et options des vendeurs',
};

function MoneyCard({ product: p }: { product: Product }) {
  const type = productType(p.typeId);
  const model = revenueModel(p.revenueModel);
  const [price, setPrice] = useState(p.price);
  const [budget, setBudget] = useState(p.marketing);
  const priceCmd = useCommand();
  const mktCmd = useCommand();
  const models = (type?.revenueModels ?? []).map((id) => ({ id, label: revenueModel(id)?.name ?? id }));
  const step = model ? (model.maxPrice - model.minPrice <= 10 ? 0.5 : 1) : 1;
  const fmtPrice = (v: number) => (model?.priceUnit === '€' ? `${v.toLocaleString('fr-FR')} €` : `${v.toLocaleString('fr-FR')} ${model?.priceUnit ?? ''}`);
  return (
    <Section title="Revenus et marketing">
      {models.length > 1 && (
        <Seg
          options={models}
          value={p.revenueModel}
          onChange={(id) =>
            priceCmd.run({ type: 'product/setRevenueModel', productId: p.id, revenueModel: id }, () => {
              const m = revenueModel(id);
              if (m) setPrice(m.defaultPrice);
            })
          }
        />
      )}
      {model && <span className="k-muted">{model.blurb}</span>}
      {model && (
        <div className="pn-field">
          <div className="k-between">
            <label className="pn-label" htmlFor={`price-${p.id}`}>{model.priceLabel}</label>
            <b className="pn-num">{fmtPrice(price)}</b>
          </div>
          <input id={`price-${p.id}`} className="pn-range" type="range" min={model.minPrice} max={model.maxPrice} step={step} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
          <div className="k-between k-muted">
            <span>{fmtPrice(model.minPrice)}</span>
            <span>Habituel : {fmtPrice(model.defaultPrice)}</span>
            <span>{fmtPrice(model.maxPrice)}</span>
          </div>
          {priceCmd.error && <Alert>{priceCmd.error}</Alert>}
          {price !== p.price && <Btn onClick={() => priceCmd.run({ type: 'product/setPrice', productId: p.id, price })}>Appliquer {fmtPrice(price)}</Btn>}
        </div>
      )}
      {model && (
        <Btn kind="soft" onClick={() => store.open('produits', `${p.id}:money`)}>
          {MONEY_LINK[model.id] ?? 'Réglages de monétisation'}
        </Btn>
      )}
      <div style={{ height: 4 }} />
      <Stepper label="Publicité basique par mois" value={budget} onChange={setBudget} step={250} max={100000} suffix="€" />
      <span className="k-muted">{p.marketing ? `Publicité basique : ${formatMoney(p.marketing)} par mois, payés à la fin du mois. Son rendement est faible ; les campagnes de quelqu’un du marketing rapportent bien plus.` : 'Sans publicité ni campagne, les utilisateurs arrivent seulement par le bouche-à-oreille et la notoriété.'}</span>
      {mktCmd.error && <Alert>{mktCmd.error}</Alert>}
      {budget !== p.marketing && <Btn onClick={() => mktCmd.run({ type: 'product/setMarketing', productId: p.id, budget })}>Passer à {formatMoney(budget)} par mois</Btn>}
    </Section>
  );
}

function InfraCard({ product: p }: { product: Product }) {
  const { run, error } = useCommand();
  const hosting = DATA.techs.find((t) => t.id === p.stack.hosting);
  const cap = capacity(DATA, p);
  const load = p.load;
  const tone = load > 1 ? 'var(--bad)' : load > 0.8 ? 'var(--warn)' : undefined;
  return (
    <Section title="Technique" right={<span className="pn-wrap" style={{ justifyContent: 'flex-end' }}><Chip>{techName(p.stack.lang)}</Chip><Chip>{techName(p.stack.db)}</Chip></span>}>
      <div className="k-between pn-text">
        <span className="pn-min0">{p.host ? hostLabel(store.get().game!, p) : `${techName(p.stack.hosting)} · ${p.servers} serveur${p.servers > 1 ? 's' : ''}`}</span>
      </div>
      {p.stage === 'live' ? (
        <>
          <div className="k-between">
            <span className="pn-name">Charge des serveurs</span>
            <b className="pn-num" style={{ color: tone ?? 'var(--accent)' }}>{pct(Math.round(load * 100))}</b>
          </div>
          <Bar pct={load * 100} color={tone} />
          <span className="k-muted" style={load > 0.8 ? { color: 'var(--warn)' } : undefined}>
            {p.host ? (load > 0.8 ? 'Un rôle sature : ouvre l’infrastructure pour voir lequel.' : 'Charge du rôle le plus chargé.') : load > 1 ? 'Surcharge : pannes, qualité perçue en baisse et départs d’utilisateurs. Ajoute un serveur.' : load > 0.8 ? 'Presque saturé : pense à ajouter un serveur.' : `Capacité d’environ ${formatNumber(cap)} utilisateurs.`}
          </span>
        </>
      ) : (
        <span className="k-muted">Capacité d’environ {formatNumber(cap)} utilisateurs une fois en ligne.</span>
      )}
      {hosting && !p.host && <span className="k-muted">Un serveur : {hosting.setupCost ? `${formatMoney(hosting.setupCost)} à l’achat, ` : ''}{formatMoney(hosting.monthlyCost)} par mois.</span>}
      {error && <Alert>{error}</Alert>}
      {!p.host && (
        <div className="pn-btns">
          <Btn onClick={() => run({ type: 'product/removeServer', productId: p.id })} disabled={p.servers <= 1}>Retirer un serveur</Btn>
          <Btn onClick={() => run({ type: 'product/addServer', productId: p.id })}>Ajouter un serveur</Btn>
        </div>
      )}
      <Btn kind={p.host || offerFull(p) ? 'primary' : 'soft'} onClick={() => store.open('produits', `infra:product:${p.id}`)}>Infrastructure</Btn>
    </Section>
  );
}

function CloseCard({ product: p }: { product: Product }) {
  const [asking, setAsking] = useState(false);
  const { run, error } = useCommand();
  return (
    <Section>
      {asking ? (
        <Confirm question={`Fermer ${p.name} ? Ses utilisateurs partent et ses revenus s’arrêtent. C’est définitif.`} confirm="Fermer" onCancel={() => setAsking(false)} onConfirm={() => run({ type: 'product/close', productId: p.id }, () => setAsking(false))} />
      ) : (
        <Btn kind="danger" onClick={() => setAsking(true)}>Fermer ce produit</Btn>
      )}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}
