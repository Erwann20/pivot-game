// Product sheet: figures, chart, features, quality, price and revenue model, marketing, servers, launch, closing.
import { useState } from 'react';
import type { GameState, Product, SkillMap, Task } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, Seg, Tile } from '../../kit';
import { AssignPicker } from '../common/AssignPicker';
import { LineChart, thinLabels } from '../common/charts';
import { productColor, coreReady, daysLeft, featureDef, featureProgress, initial, LIFE_LABEL, lifeStage, monthlyRevenue, productType, referenceDays, remainingWork, revenueModel, shortName, sumWork, techName, userGrowth, workersOn } from '../common/derive';
import { pct, workDuration } from '../common/labels';
import { axisMonth } from '../common/time';
import { Alert, Confirm, Empty, Header, Screen, Section, Stat, Stepper, useCommand } from '../common/ui';

export function ProductSheet({ g, product: p }: { g: GameState; product: Product }) {
  const type = productType(p.typeId);
  const stage = lifeStage(g, p);
  const ready = p.stage === 'building' && coreReady(p);
  return (
    <Screen>
      <Header title={p.name} sub={`${type?.name ?? p.typeId} · ${LIFE_LABEL[stage]}`} onBack={() => store.open('produits', null)} action={<Tile letter={initial(p.name)} color={productColor(g, p)} size={44} />} />
      {p.stage === 'building' && <LaunchCard g={g} product={p} ready={ready} />}
      {p.stage === 'closed' && <Alert tone="info">Ce produit est fermé : il n’a plus d’utilisateurs ni de revenus.</Alert>}
      {p.stage !== 'building' && <Figures product={p} />}
      {p.stage === 'live' && <History product={p} />}
      <Features g={g} product={p} primary={!ready && p.stage !== 'closed'} />
      {p.stage !== 'closed' && <QualityCard g={g} product={p} />}
      {p.stage !== 'closed' && <MoneyCard product={p} />}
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

interface Picking {
  key: string;
  task: Task;
  work: Partial<SkillMap>;
}

function Features({ g, product: p, primary }: { g: GameState; product: Product; primary: boolean }) {
  const [picking, setPicking] = useState<Picking | null>(null);
  const { run, error } = useCommand();
  const live = p.features.filter((f) => f.status === 'live');
  const building = p.features.filter((f) => f.status === 'building');
  const planned = p.features.filter((f) => f.status === 'planned');
  const name = (id: string) => featureDef(p.typeId, id)?.name ?? id;
  const pick = (key: string, task: Task, work: Partial<SkillMap>) => setPicking(picking?.key === key ? null : { key, task, work });
  const closed = p.stage === 'closed';
  return (
    <Section title="Fonctionnalités" right={`${live.length} en ligne · ${building.length} en cours`}>
      {error && <Alert>{error}</Alert>}
      {building.map((f) => {
        const who = workersOn(g, p.id, f.id);
        const left = daysLeft(f, who, p.stack.lang);
        const prog = featureProgress(f);
        return (
          <div key={f.id} className="pn-col" style={{ gap: 6 }}>
            <div className="k-between">
              <span className="pn-name">{name(f.id)}{f.mode === 'fast' && <span className="k-muted"> · rapide</span>}</span>
              <b className="pn-accent pn-num">{pct(Math.round(prog))}</b>
            </div>
            <Bar pct={prog} />
            <div className="k-between">
              <span className="k-muted">{who.length ? `${who.map(shortName).join(', ')} · encore ${left === null ? '?' : `≈ ${workDuration(left)}`}` : `Personne dessus · ${workDuration(referenceDays(sumWork(remainingWork(f))))} de travail`}</span>
              {!closed && <Btn onClick={() => pick(f.id, { kind: 'feature', productId: p.id, featureId: f.id }, remainingWork(f))}>Affecter</Btn>}
            </div>
            {picking?.key === f.id && <AssignPicker g={g} task={picking.task} work={picking.work} techId={p.stack.lang} onDone={() => setPicking(null)} />}
          </div>
        );
      })}
      {planned.length > 0 && <span className="k-kicker" style={{ marginTop: 4 }}>À faire</span>}
      {planned.map((f) => (
        <div key={f.id} className="pn-col" style={{ gap: 6 }}>
          <div className="k-between">
            <div className="pn-col pn-min0" style={{ gap: 0 }}>
              <span className="pn-name">{name(f.id)}</span>
              <span className="k-muted">{workDuration(referenceDays(sumWork(f.total)))} de travail · {f.mode === 'fast' ? 'rapide' : 'soigné'}</span>
            </div>
            <div className="pn-btns" style={{ flex: 'none' }}>
              <Btn kind="plain" onClick={() => run({ type: 'product/removeFeature', productId: p.id, featureId: f.id })} label={`Retirer ${name(f.id)}`}>Retirer</Btn>
              <Btn onClick={() => pick(f.id, { kind: 'feature', productId: p.id, featureId: f.id }, f.total)}>Affecter</Btn>
            </div>
          </div>
          {picking?.key === f.id && <AssignPicker g={g} task={picking.task} work={picking.work} techId={p.stack.lang} onDone={() => setPicking(null)} />}
        </div>
      ))}
      {live.length > 0 && (
        <>
          <span className="k-kicker" style={{ marginTop: 4 }}>En ligne</span>
          <div className="pn-wrap">
            {live.map((f) => (
              <Chip key={f.id} tone="ok">{name(f.id)}</Chip>
            ))}
          </div>
        </>
      )}
      {!p.features.length && <Empty>Aucune fonctionnalité pour l’instant.</Empty>}
      {!closed && (
        <Btn kind={primary ? 'primary' : 'soft'} onClick={() => store.open('produits', `${p.id}:features`)}>
          Ajouter des fonctionnalités
        </Btn>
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
      <div style={{ height: 4 }} />
      <Stepper label="Budget marketing par mois" value={budget} onChange={setBudget} step={250} max={100000} suffix="€" />
      <span className="k-muted">{p.marketing ? `Actuellement ${formatMoney(p.marketing)} par mois, payés à la fin du mois.` : 'Sans marketing, les utilisateurs arrivent seulement par le bouche-à-oreille.'}</span>
      {mktCmd.error && <Alert>{mktCmd.error}</Alert>}
      {budget !== p.marketing && <Btn onClick={() => mktCmd.run({ type: 'product/setMarketing', productId: p.id, budget })}>Passer à {formatMoney(budget)} par mois</Btn>}
    </Section>
  );
}

function InfraCard({ product: p }: { product: Product }) {
  const { run, error } = useCommand();
  const hosting = DATA.techs.find((t) => t.id === p.stack.hosting);
  const capacity = p.servers * (hosting?.capacity ?? 0) * 1000;
  const load = p.load;
  const tone = load > 1 ? 'var(--bad)' : load > 0.8 ? 'var(--warn)' : undefined;
  return (
    <Section title="Technique" right={<span className="pn-wrap" style={{ justifyContent: 'flex-end' }}><Chip>{techName(p.stack.lang)}</Chip><Chip>{techName(p.stack.db)}</Chip></span>}>
      <div className="k-between pn-text">
        <span>{techName(p.stack.hosting)} · {p.servers} serveur{p.servers > 1 ? 's' : ''}</span>
      </div>
      {p.stage === 'live' ? (
        <>
          <div className="k-between">
            <span className="pn-name">Charge des serveurs</span>
            <b className="pn-num" style={{ color: tone ?? 'var(--accent)' }}>{pct(Math.round(load * 100))}</b>
          </div>
          <Bar pct={load * 100} color={tone} />
          <span className="k-muted" style={load > 0.8 ? { color: 'var(--warn)' } : undefined}>
            {load > 1 ? 'Surcharge : pannes, qualité perçue en baisse et départs d’utilisateurs. Ajoute un serveur.' : load > 0.8 ? 'Presque saturé : pense à ajouter un serveur.' : `Capacité d’environ ${formatNumber(capacity)} utilisateurs.`}
          </span>
        </>
      ) : (
        <span className="k-muted">Capacité d’environ {formatNumber(capacity)} utilisateurs une fois en ligne.</span>
      )}
      {hosting && <span className="k-muted">Un serveur : {hosting.setupCost ? `${formatMoney(hosting.setupCost)} à l’achat, ` : ''}{formatMoney(hosting.monthlyCost)} par mois.</span>}
      {error && <Alert>{error}</Alert>}
      <div className="pn-btns">
        <Btn onClick={() => run({ type: 'product/removeServer', productId: p.id })} disabled={p.servers <= 1}>Retirer un serveur</Btn>
        <Btn onClick={() => run({ type: 'product/addServer', productId: p.id })}>Ajouter un serveur</Btn>
      </div>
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
