// Adding features to a product's board (« À faire »), built carefully or fast. The features are sorted by family
// (essential, growth, revenue, technical): a product can have fifty of them over the years.
import { useState } from 'react';
import type { FeatureDef, FeatureGroup, GameState, Product } from '../../../engine/core/types';
import { yearOf } from '../../../engine/core/util';
import { featureOpen } from '../../../engine/systems/market/model';
import { store } from '../../../game/store';
import { Btn, Chip, Seg } from '../../kit';
import { productType, referenceDays, sumWork } from '../common/derive';
import { workDuration } from '../common/labels';
import { Alert, CategoryPills, Empty, Header, Screen, Section, useCommand } from '../common/ui';
import { workText } from './CreateProduct';
import { bestValue, FEATURE_GROUPS, groupOf, isNew } from './featureGroups';

export function AddFeatures({ g, product: p }: { g: GameState; product: Product }) {
  const [mode, setMode] = useState<'careful' | 'fast'>('careful');
  const [added, setAdded] = useState<string | null>(null);
  const [picked, setGroup] = useState<FeatureGroup | null>(null);
  const { run, error } = useCommand();
  const type = productType(p.typeId);
  const y = yearOf(g.clock.day);
  const has = new Set(p.features.map((f) => f.id));
  const live = new Set(p.features.filter((f) => f.status === 'live').map((f) => f.id));
  const options = (type?.features ?? []).filter((f) => !has.has(f.id) && featureOpen(f, y));
  const later = (type?.features ?? []).filter((f) => !has.has(f.id) && (f.fromYear ?? 0) > y);
  const segName = (id: string) => type?.segments.find((s) => s.id === id)?.name ?? id;
  const name = (id: string) => type?.features.find((x) => x.id === id)?.name ?? id;
  const ready = (f: FeatureDef) => (f.requires ?? []).every((r) => has.has(r));
  const groups = FEATURE_GROUPS.map((x) => ({ ...x, open: options.filter((f) => groupOf(f) === x.id).length }));
  const group = picked ?? groups.find((x) => x.open > 0)?.id ?? 'essential';
  // what can be added now first, the new wave first, then the most valued
  const shown = options
    .filter((f) => groupOf(f) === group)
    .sort((a, b) => Number(ready(b)) - Number(ready(a)) || Number(isNew(b, y)) - Number(isNew(a, y)) || bestValue(b) - bestValue(a));
  const fresh = options.filter((f) => isNew(f, y)).length;
  return (
    <Screen>
      <Header title="Ajouter des fonctionnalités" sub={p.name} onBack={() => store.open('produits', `${p.id}:board`)} />
      <Section title="Façon de travailler">
        <Seg options={[{ id: 'careful', label: 'Soigné' }, { id: 'fast', label: 'Rapide' }]} value={mode} onChange={setMode} />
        <span className="pn-text">{mode === 'careful' ? 'Prend le temps qu’il faut : peu de bugs et pas de dette.' : 'Moins de travail, mais plus de bugs et de la dette technique qui ralentira la suite.'}</span>
      </Section>
      {added && <Alert tone="ok">{added} est ajoutée en bas de la colonne « À faire » du tableau. L’équipe du tableau la prendra à son tour.</Alert>}
      {error && <Alert>{error}</Alert>}
      {!options.length && <Section><Empty>Tu as déjà toutes les fonctionnalités possibles pour ce type de produit aujourd’hui.</Empty></Section>}
      {options.length > 0 && (
        <>
          <CategoryPills groups={groups} value={group} onChange={(id) => setGroup(id as FeatureGroup)} label="Familles de fonctionnalités" />
          <span className="k-muted">
            {options.length} fonctionnalité{options.length > 1 ? 's' : ''} possible{options.length > 1 ? 's' : ''}
            {fresh > 0 ? ` dont ${fresh} nouveauté${fresh > 1 ? 's' : ''} : les sortir tôt te donne de l’avance sur les concurrents.` : '. Chaque nouvelle fonctionnalité aide un peu moins que la précédente.'}
          </span>
        </>
      )}
      {shown.map((f) => {
        const missing = (f.requires ?? []).filter((r) => !has.has(r));
        const notLive = (f.requires ?? []).filter((r) => has.has(r) && !live.has(r));
        const best = Object.entries(f.value).sort((a, b) => b[1] - a[1]);
        return (
          <Section key={f.id}>
            <div className="k-between" style={{ alignItems: 'flex-start' }}>
              <div className="pn-col pn-min0">
                <span className="pn-name">{f.name}</span>
                {isNew(f, y) && (
                  <span className="pn-wrap">
                    <Chip tone="accent">Nouveauté</Chip>
                  </span>
                )}
              </div>
              <Btn disabled={missing.length > 0} onClick={() => run({ type: 'product/addFeature', productId: p.id, featureId: f.id, mode }, () => setAdded(f.name))} label={`Ajouter « ${f.name} » ${mode === 'fast' ? 'en rapide' : 'en soigné'}`}>
                Ajouter
              </Btn>
            </div>
            <span className="pn-text">{f.blurb}</span>
            <span className="k-muted">{workText(f.work)} · environ {workDuration(referenceDays(sumWork(f.work)))} pour une personne</span>
            <span className="k-muted">
              {best.map(([seg, v], i) => (
                <span key={seg}>
                  {i > 0 && ' · '}
                  <span className={v >= 7 ? 'pn-ok pn-strong' : undefined}>{segName(seg)} {v} sur 10</span>
                </span>
              ))}
            </span>
            {missing.length > 0 && <span className="k-muted">Nécessite d’abord : {missing.map(name).join(', ')}</span>}
            {notLive.length > 0 && <span className="k-muted">À faire après : {notLive.map(name).join(', ')}</span>}
          </Section>
        );
      })}
      {later.length > 0 && <p className="k-muted">{later.length} autres fonctionnalités deviendront possibles dans les années à venir, avec les nouvelles technologies.</p>}
    </Screen>
  );
}
