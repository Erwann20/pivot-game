// Choice of a person's task: product work (board by priority, a card, bugs, debt, support, campaigns), product
// management, company work (sales pipeline, recruiting, leading the company for the founder), training, rest.
import type { ReactNode } from 'react';
import { techStage } from '../../../engine/core/techs';
import type { GameState, Person, SkillMap, Task } from '../../../engine/core/types';
import { availableTechs } from '../../../engine/core/techs';
import { formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { infraBacklog, infraOf } from '../../../engine/systems/infra';
import { activeCampaigns, boardCards, boardTaskFor, cardStarted, cardTitle, cardWork, openLeads, remainingOf, waitDays } from '../../../engine/systems/products';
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
        const next = boardTaskFor(g, DATA, p, prod.id);
        const nextCard = next?.kind === 'feature' ? boardCards(prod).find((c) => c.featureId === next.featureId && c.kind === 'feature') : next?.kind === 'card' ? boardCards(prod).find((c) => c.id === next.cardId) : undefined;
        const others = boardCards(prod).filter((c) => c.kind !== 'feature');
        return (
          <Section key={prod.id} title={prod.name}>
            <div className="pn-gap" role="radiogroup" aria-label={prod.name}>
              {row(
                `${prod.id}-board`,
                { kind: 'board', productId: prod.id },
                `Tableau de ${prod.name} (par priorité)`,
                [
                  'Prend la première carte « À faire » qui demande ses compétences',
                  nextCard ? `Commencerait par « ${cardTitle(DATA, prod, nextCard)} »` : next?.kind === 'bugs' ? 'Rien à faire : corrigerait les bugs' : 'Rien à faire sur le tableau pour l’instant',
                ],
              )}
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
              {others.map((c) => {
                const w = cardWork(prod, c);
                return row(c.id, { kind: 'card', productId: prod.id, cardId: c.id }, cardTitle(DATA, prod, c), [cardStarted(prod, c) ? 'En cours' : 'À faire'], remainingOf(w), prod.stack.lang);
              })}
              {!open.length && !others.length && <span className="k-muted">Aucune carte à faire. Ajoutes-en depuis le tableau du produit.</span>}
              {row(`${prod.id}-bugs`, { kind: 'bugs', productId: prod.id }, 'Corriger les bugs', [`${formatNumber(prod.bugs)} bug${prod.bugs > 1 ? 's' : ''} ouvert${prod.bugs > 1 ? 's' : ''}`], { dev: 1 }, prod.stack.lang)}
              {row(`${prod.id}-debt`, { kind: 'debt', productId: prod.id }, 'Rembourser la dette', [`Dette ${Math.round(prod.debt)} sur 100`], { dev: 1 }, prod.stack.lang)}
              {prod.stage === 'live' && row(`${prod.id}-support`, { kind: 'support', productId: prod.id }, 'Support aux utilisateurs', [supportLine(prod), p.role === 'support' ? 'Son métier : 1,6 fois plus de demandes traitées' : ''], { sales: 1 })}
              {prod.stage === 'live' && row(`${prod.id}-marketing`, { kind: 'marketing', productId: prod.id }, `Campagnes de ${prod.name}`, [campaignLine(prod), p.role === 'marketing' ? 'Son métier : prépare et pilote les campagnes' : 'Pilotées sans métier : bien moins efficaces'], { sales: 1 })}
            </div>
          </Section>
        );
      })}
      <Section title="Société">
        <div className="pn-gap" role="radiogroup" aria-label="Société">
          {row('sales', { kind: 'sales' }, 'Vente : prospects et contrats', [leadsLine(g), p.role === 'sales' ? 'Son métier : signe environ 7 prospects sur 10' : 'Sans métier : signe bien moins souvent'], { sales: 1 })}
          {p.founder && row('lead', { kind: 'lead' }, 'Diriger la société', ['Investisseurs, partenaires, presse, recrutements : ta réputation et la notoriété des produits montent', 'Ton temps vaut plus ici quand l’équipe grandit'], { management: 1, sales: 1 })}
          {row('recruiting', { kind: 'recruiting' }, 'Recrutement', ['Trier les candidatures : plus de candidats et de meilleurs profils'], { management: 1 })}
          {p.role === 'product' && row('pm', { kind: 'pm' }, 'Pilotage des produits', [pmLine(g, p)], { management: 1 })}
          {(infraOf(g).machines.length > 0 || infraOf(g).moves.length > 0 || p.role === 'sysadmin') && row('infra', { kind: 'infra' }, 'Infrastructure : machines et serveurs', [infraLine(g), p.role === 'sysadmin' ? 'Son métier : 1,6 fois plus rapide sur les machines' : ''], { dev: 1 })}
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

function supportLine(p: GameState['products'][number]): string {
  const t = Math.round(p.ops?.tickets ?? 0);
  if (!t) return 'Aucune demande en attente';
  const w = waitDays(p);
  return `${formatNumber(t)} demande${t > 1 ? 's' : ''} en attente${w >= 1 ? `, ${formatNumber(Math.round(w))} jours d’attente` : ''}`;
}

function campaignLine(p: GameState['products'][number]): string {
  const a = activeCampaigns(p);
  if (!a.length) return 'Aucune campagne : notoriété du produit';
  const prep = a.filter((c) => c.status === 'prep').length;
  return `${a.length} campagne${a.length > 1 ? 's' : ''}${prep ? `, dont ${prep} à préparer` : ''}`;
}

function infraLine(g: GameState): string {
  const b = infraBacklog(g);
  const h = Math.round(b.jobs + b.moves + b.care);
  return h ? `Installations, réparations, déménagements, entretien : ${formatNumber(h)} h en attente` : 'Rien en attente : entretien courant des machines';
}

function leadsLine(g: GameState): string {
  const n = g.products.reduce((a, p) => a + (p.stage === 'live' ? openLeads(p).length : 0), 0);
  return n ? `${n} prospect${n > 1 ? 's' : ''} en attente ; le reste du temps, démarche des utilisateurs` : 'Pas de prospect : démarche des utilisateurs';
}

/** « Pilote Annuaire et Agenda », or a hint when the product manager leads no board yet */
function pmLine(g: GameState, p: Person): string {
  const led = g.products.filter((x) => x.stage !== 'closed' && x.board?.managerId === p.id);
  return led.length ? `Pilote ${led.map((x) => x.name).join(' et ')}` : 'Confie-lui un tableau depuis le tableau d’un produit';
}
