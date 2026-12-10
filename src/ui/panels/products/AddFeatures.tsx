// Adding features to a product's board (« À faire »), built carefully or fast.
import { useState } from 'react';
import type { GameState, Product } from '../../../engine/core/types';
import { yearOf } from '../../../engine/core/util';
import { store } from '../../../game/store';
import { Btn, Chip, Seg } from '../../kit';
import { productType, referenceDays, sumWork } from '../common/derive';
import { workDuration } from '../common/labels';
import { Alert, Empty, Header, Screen, Section, useCommand } from '../common/ui';
import { workText } from './CreateProduct';

export function AddFeatures({ g, product: p }: { g: GameState; product: Product }) {
  const [mode, setMode] = useState<'careful' | 'fast'>('careful');
  const [added, setAdded] = useState<string | null>(null);
  const { run, error } = useCommand();
  const type = productType(p.typeId);
  const y = yearOf(g.clock.day);
  const has = new Set(p.features.map((f) => f.id));
  const live = new Set(p.features.filter((f) => f.status === 'live').map((f) => f.id));
  const options = (type?.features ?? []).filter((f) => !has.has(f.id) && (f.fromYear ?? 0) <= y);
  const later = (type?.features ?? []).filter((f) => !has.has(f.id) && (f.fromYear ?? 0) > y);
  const segName = (id: string) => type?.segments.find((s) => s.id === id)?.name ?? id;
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
      {options.map((f) => {
        const missing = (f.requires ?? []).filter((r) => !has.has(r));
        const notLive = (f.requires ?? []).filter((r) => has.has(r) && !live.has(r));
        return (
          <Section key={f.id}>
            <div className="k-between" style={{ alignItems: 'flex-start' }}>
              <div className="pn-col pn-min0">
                <span className="pn-name">{f.name}</span>
                <span className="pn-text">{f.blurb}</span>
              </div>
            </div>
            <span className="k-muted">{workText(f.work)} · environ {workDuration(referenceDays(sumWork(f.work)))} pour une personne</span>
            <div className="pn-wrap">
              {Object.entries(f.value).map(([seg, v]) => (
                <Chip key={seg} tone={v >= 7 ? 'ok' : undefined}>{segName(seg)} {v} sur 10</Chip>
              ))}
            </div>
            {missing.length > 0 && <span className="k-muted">Nécessite d’abord : {missing.map((r) => type?.features.find((x) => x.id === r)?.name ?? r).join(', ')}</span>}
            {notLive.length > 0 && <span className="k-muted">À faire après : {notLive.map((r) => type?.features.find((x) => x.id === r)?.name ?? r).join(', ')}</span>}
            <Btn disabled={missing.length > 0} onClick={() => run({ type: 'product/addFeature', productId: p.id, featureId: f.id, mode }, () => setAdded(f.name))}>
              Ajouter {mode === 'fast' ? 'en rapide' : 'en soigné'}
            </Btn>
          </Section>
        );
      })}
      {later.length > 0 && <p className="k-muted">D’autres fonctionnalités deviendront possibles dans les années à venir.</p>}
    </Screen>
  );
}
