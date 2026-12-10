// Choice of a person's task: product work (features, bugs, debt, support), company work, training, rest.
import type { ReactNode } from 'react';
import { techStage } from '../../../engine/core/techs';
import type { GameState, Person, SkillMap, Task } from '../../../engine/core/types';
import { availableTechs } from '../../../engine/core/techs';
import { formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { store } from '../../../game/store';
import { Chip } from '../../kit';
import { daysLeft, featureName, featureProgress, fitLabel, fitScore, sameTask, shortName, workersOn } from '../common/derive';
import { pct, TECH_STAGE_LABEL, TECH_STAGE_TONE, workDuration } from '../common/labels';
import { Alert, Header, Option, Screen, Section, useCommand } from '../common/ui';

export function TaskPicker({ g, person: p }: { g: GameState; person: Person }) {
  const { run, error } = useCommand();
  const back = () => store.open('equipe', `person:${p.id}`);
  const choose = (task: Task) => run({ type: 'team/assign', personId: p.id, task }, back);
  const name = shortName(p);

  const row = (key: string, task: Task, title: string, lines: ReactNode[], work?: Partial<SkillMap>, techId?: string) => {
    const fit = work ? fitLabel(fitScore(p, work, techId)) : null;
    return (
      <Option key={key} round on={sameTask(p.task, task)} onClick={() => choose(task)} label={title}>
        <div className="k-between" style={{ alignItems: 'flex-start' }}>
          <span className="pn-name">{title}</span>
          {fit && <Chip tone={fit.tone}>{fit.text}</Chip>}
        </div>
        {lines.filter(Boolean).map((l, i) => (
          <span key={i} className="k-muted">{l}</span>
        ))}
      </Option>
    );
  };

  const products = g.products.filter((x) => x.stage !== 'closed');
  const techs = availableTechs(g, DATA).filter((t) => t.category !== 'hosting');

  return (
    <Screen>
      <Header title={`Tâche de ${name === 'Toi' ? 'toi' : name}`} sub={p.task ? 'Choisis ce sur quoi travailler' : 'Sans tâche pour l’instant'} onBack={back} />
      {error && <Alert>{error}</Alert>}
      {!products.length && <Alert tone="info">Pas encore de produit : crée-en un dans l’onglet Produits pour pouvoir travailler dessus.</Alert>}
      {products.map((prod) => {
        const open = prod.features.filter((f) => f.status !== 'live');
        return (
          <Section key={prod.id} title={prod.name}>
            <div className="pn-gap" role="radiogroup" aria-label={prod.name}>
              {open.map((f) => {
                const others = workersOn(g, prod.id, f.id).filter((x) => x.id !== p.id);
                const left = daysLeft(f, [p], prod.stack.lang);
                return row(
                  f.id,
                  { kind: 'feature', productId: prod.id, featureId: f.id },
                  featureName(prod.typeId, f.id),
                  [
                    `${f.status === 'building' ? `En cours · ${pct(Math.round(featureProgress(f)))}` : 'À faire'}${left ? ` · ≈ ${workDuration(left)} pour ${name === 'Toi' ? 'toi' : name}` : ''}`,
                    others.length ? `Déjà dessus : ${others.map(shortName).join(', ')}` : '',
                  ],
                  f.total,
                  prod.stack.lang,
                );
              })}
              {!open.length && <span className="k-muted">Aucune fonctionnalité à faire. Ajoutes-en depuis la fiche du produit.</span>}
              {row(`${prod.id}-bugs`, { kind: 'bugs', productId: prod.id }, 'Corriger les bugs', [`${formatNumber(prod.bugs)} bug${prod.bugs > 1 ? 's' : ''} ouvert${prod.bugs > 1 ? 's' : ''}`], { dev: 1 }, prod.stack.lang)}
              {row(`${prod.id}-debt`, { kind: 'debt', productId: prod.id }, 'Rembourser la dette', [`Dette ${Math.round(prod.debt)} sur 100`], { dev: 1 }, prod.stack.lang)}
              {prod.stage === 'live' && row(`${prod.id}-support`, { kind: 'support', productId: prod.id }, 'Support aux utilisateurs', ['Garde les utilisateurs plus longtemps'], { sales: 1 })}
            </div>
          </Section>
        );
      })}
      <Section title="Société">
        <div className="pn-gap" role="radiogroup" aria-label="Société">
          {row('sales', { kind: 'sales' }, 'Démarchage', ['Chercher des clients et des partenaires : fait venir des utilisateurs'], { sales: 1 })}
          {row('recruiting', { kind: 'recruiting' }, 'Recrutement', ['Trier les candidatures : plus de candidats et de meilleurs profils'], { management: 1 })}
        </div>
      </Section>
      <Section title="Se former">
        <div className="pn-gap" role="radiogroup" aria-label="Se former">
          {techs.map((t) => {
            const stage = techStage(g, t);
            const level = p.tech[t.id] ?? 0;
            return (
              <Option key={t.id} round on={sameTask(p.task, { kind: 'training', techId: t.id })} onClick={() => choose({ kind: 'training', techId: t.id })} label={`Se former à ${t.name}`}>
                <div className="k-between">
                  <span className="pn-name">{t.name}</span>
                  <Chip tone={TECH_STAGE_TONE[stage]}>{TECH_STAGE_LABEL[stage]}</Chip>
                </div>
                <span className="k-muted">Niveau actuel {level} sur 10{p.traits.includes('curious') ? ' · apprend vite' : ''}</span>
              </Option>
            );
          })}
        </div>
      </Section>
      <Section title="Pause">
        {row('rest', { kind: 'rest' }, 'Se reposer', [`Recharge l’énergie (${Math.round(p.energy)} sur 100 aujourd’hui)`])}
      </Section>
    </Screen>
  );
}
