// Sheet of a live feature (<productId>:feature:<featureId>): its level ladder and names, how many use it and how much
// they like it (ranges without analytics), its own bugs, debt and server load, and three actions: improve to the next
// level, rebuild it (satisfaction up, its debt cleared), or retire it (less load and debt, some disappointed users).
import { useState } from 'react';
import type { GameState, Product } from '../../../engine/core/types';
import { formatNumber, yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  cardRefusal,
  featureView,
  improveWork,
  LEVEL_SAT,
  LEVEL_VALUE,
  levelName,
  MAX_LEVEL,
  REBUILT_SAT,
  retireOutcome,
  reworkRefusal,
  reworkWork,
  type FeatureView,
} from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Bar, Btn, Chip } from '../../kit';
import { productFeature } from '../common/derive';
import { pct } from '../common/labels';
import { Alert, Confirm, Header, Screen, Section, Stat, useCommand } from '../common/ui';
import { leftText } from './Board';

/** « 34 % » when measured, « 25 à 45 % » when guessed */
export function usageText(x: FeatureView['useShown']): string {
  const lo = Math.round(x.lo * 100);
  const hi = Math.round(x.hi * 100);
  return x.exact || lo === hi ? pct(Math.round(((x.lo + x.hi) / 2) * 100)) : `${lo} à ${pct(hi)}`;
}

function satText(x: FeatureView['satShown']): string {
  const lo = Math.round(x.lo);
  const hi = Math.round(x.hi);
  return x.exact || lo === hi ? `${Math.round((x.lo + x.hi) / 2)} sur 100` : `${lo} à ${hi}`;
}

const satWord = (v: number) => (v >= 75 ? 'Adorée' : v >= 60 ? 'Appréciée' : v >= 45 ? 'Correcte' : 'Décevante');

export function FeatureSheet({ g, product: p, featureId }: { g: GameState; product: Product; featureId: string }) {
  const { run, error } = useCommand();
  const [retiring, setRetiring] = useState(false);
  const f = p.features.find((x) => x.id === featureId && x.status === 'live');
  const def = productFeature(p, featureId);
  const back = () => store.open('produits', `${p.id}:board`);
  const v = f ? featureView(g, DATA, p, f) : null;
  if (!f || !def || !v) {
    return (
      <Screen>
        <Header title={def?.name ?? 'Fonctionnalité'} sub={p.name} onBack={back} />
        <Alert tone="info">Cette fonctionnalité n’est pas en ligne dans {p.name}.</Alert>
      </Screen>
    );
  }
  const year = yearOf(g.clock.day);
  const live = p.stage === 'live';
  const planned = (p.board?.cards ?? []).find((c) => c.kind === 'improve' && c.featureId === f.id);
  const improveRefusal = v.level >= MAX_LEVEL ? 'Elle est déjà au niveau maximal.' : cardRefusal(g, DATA, p, 'improve', f.id);
  const rebuildRefusal = reworkRefusal(DATA, p, f.id);
  const out = retireOutcome(g, p, f);
  const retireQuestion = [
    `Retirer « ${v.name} » ?`,
    out.lost > 0 ? `${formatNumber(out.lost)} utilisateur${out.lost > 1 ? 's' : ''} qui s’en servai${out.lost > 1 ? 'ent' : 't'} partiront, la satisfaction baisse de ${Math.round(out.sat)} points.` : 'Presque personne ne s’en sert : peu de déçus.',
    `Ses ${formatNumber(Math.round(out.bugs))} bugs et ${Math.round(out.debt)} points de dette partent avec son code, et ${pct(Math.round(out.load * 100))} de la charge de ses fonctionnalités.`,
  ].join(' ');
  return (
    <Screen>
      <Header title={v.name} sub={`${p.name} · niveau ${v.level} sur ${MAX_LEVEL}${v.core ? ' · essentielle' : ''}`} onBack={back} />
      <div className="pn-stats">
        <Stat label="Utilisée par" value={live ? usageText(v.useShown) : 'Pas encore'} sub={live ? `${formatNumber(Math.round(p.users * v.use))} utilisateurs environ` : 'Produit pas encore en ligne'} />
        <Stat label="Satisfaction" value={satText(v.satShown)} sub={satWord(v.sat)} tone={v.sat < 45 ? 'warn' : undefined} />
        <Stat label="Bugs" value={formatNumber(Math.round(v.bugs))} sub="Les siens, sur ceux du produit" tone={v.bugs >= 20 ? 'warn' : undefined} />
        <Stat label="Dette" value={`${Math.round(v.debt)} sur 100`} sub={v.age >= 1 ? `Code écrit il y a ${Math.floor(v.age)} an${v.age >= 2 ? 's' : ''}` : 'Code récent'} tone={v.debt >= 50 ? 'warn' : undefined} />
      </div>
      {!v.useShown.exact && (
        <Alert tone="info">Chiffres approximatifs : une fonctionnalité de statistiques, ou un outil d’analyse, les rendrait précis.</Alert>
      )}
      <Section title="Charge serveur" right={pct(Math.round(v.load * 100))}>
        <Bar pct={v.load * 100} />
        <span className="k-muted">Sa part de la charge des fonctionnalités de {p.name}. Plus elle est utilisée et lourde, plus elle pèse.</span>
      </Section>
      <Section title="Niveaux">
        <div className="pn-col">
          {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((n) => (
            <div key={n} className="k-between" style={{ minHeight: 32, opacity: n > v.level ? 0.6 : 1 }}>
              <span className={n === v.level ? 'pn-name pn-min0' : 'pn-min0'}>{levelName(def, n, year)}</span>
              {n === v.level ? <Chip tone="ok">Actuel</Chip> : <span className="k-muted pn-num">{n === 1 ? 'base' : `attrait +${Math.round((LEVEL_VALUE[n] - 1) * 100)} %`}</span>}
            </div>
          ))}
        </div>
        <span className="k-muted">Chaque niveau rend la fonctionnalité plus attirante et plus appréciée, un peu moins à chaque fois.</span>
      </Section>
      <Section title="Que faire">
        {error && <Alert>{error}</Alert>}
        {planned && <Alert tone="info">{planned.rework ? 'Une refonte est prévue au tableau.' : 'Une amélioration est prévue au tableau.'}</Alert>}
        {v.nextName && (
          <div className="pn-col">
            <span className="pn-name">Améliorer : {v.nextName}</span>
            <span className="k-muted">
              Attrait +{Math.round((LEVEL_VALUE[v.level + 1] / LEVEL_VALUE[v.level] - 1) * 100)} %, satisfaction +{LEVEL_SAT[v.level + 1] - LEVEL_SAT[v.level]}. {leftText(improveWork(def, v.level + 1))}
            </span>
            <Btn kind="primary" disabled={!!improveRefusal} label={`Améliorer ${def.name}`} onClick={() => run({ type: 'product/planCard', productId: p.id, kind: 'improve', featureId: f.id })}>
              Ajouter au tableau
            </Btn>
            {improveRefusal && !planned && <span className="k-muted">{improveRefusal}</span>}
          </div>
        )}
        <div className="pn-col">
          <span className="pn-name">Refaire</span>
          <span className="k-muted">Réécrire son code : satisfaction +{REBUILT_SAT}, sa dette et la plupart de ses bugs disparaissent. {leftText(reworkWork(def))}</span>
          <Btn disabled={!!rebuildRefusal} label={`Refaire ${def.name}`} onClick={() => run({ type: 'product/reworkFeature', productId: p.id, featureId: f.id })}>
            Prévoir la refonte
          </Btn>
          {rebuildRefusal && !planned && <span className="k-muted">{rebuildRefusal}</span>}
        </div>
        <div className="pn-col">
          <span className="pn-name">Retirer</span>
          {v.core && live ? (
            <span className="k-muted">Elle fait partie du cœur de {p.name} : impossible de la retirer d’un produit en ligne.</span>
          ) : retiring ? (
            <Confirm question={retireQuestion} confirm="Retirer" onCancel={() => setRetiring(false)} onConfirm={() => run({ type: 'product/removeFeature', productId: p.id, featureId: f.id }, back)} />
          ) : (
            <>
              <span className="k-muted">Moins de charge et de dette ; ceux qui s’en servaient sont déçus.</span>
              <Btn kind="danger" onClick={() => setRetiring(true)}>Retirer</Btn>
            </>
          )}
        </div>
      </Section>
    </Screen>
  );
}
