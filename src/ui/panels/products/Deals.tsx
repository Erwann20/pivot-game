// Sales pipeline of a product (<productId>:deals): prospects (advertisers, partners, business clients, key accounts)
// with the work left to close them, signed contracts and what they bring every month.
import type { Deal, GameState, Product } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { contractRevenue, DEAL_KINDS, leadChance, openLeads, signChance } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Bar, Btn, Chip } from '../../kit';
import { shortName } from '../common/derive';
import { inDays, pct, plural, ROLE_HIRE } from '../common/labels';
import { Alert, Empty, Header, Screen, Section, Stat, useCommand } from '../common/ui';

export function Deals({ g, product: p }: { g: GameState; product: Product }) {
  const leads = openLeads(p);
  const won = (p.deals ?? []).filter((d) => d.status === 'won');
  const past = (p.deals ?? []).filter((d) => d.status === 'lost' || d.status === 'ended').slice(0, 6);
  const sellers = g.people.filter((x) => x.role === 'sales' && x.hiredDay <= g.clock.day);
  const founder = g.people.find((x) => x.founder);
  const odds = (kind: Deal['kind']) => {
    const best = sellers[0] ?? founder;
    return best ? signChance(best, kind, g.founder.reputation) : 0;
  };
  const perMonth = leadChance(p.users) * 30;
  return (
    <Screen>
      <Header title="Contrats" sub={p.name} onBack={() => store.open('produits', p.id)} />
      <div className="pn-stats">
        <Stat label="Contrats par mois" value={formatMoney(contractRevenue(p, g.clock.day))} sub={plural(won.length, 'contrat en cours', 'contrats en cours')} tone="ok" />
        <Stat label="Prospects" value={formatNumber(leads.length)} sub={perMonth >= 0.5 ? `Environ ${formatNumber(perMonth)} nouveaux par mois` : 'Ils arrivent avec l’audience'} />
      </div>
      {!sellers.length && (
        <Section title="Sans commercial">
          <span className="pn-text">La publicité se vend au prix automatique et les clients entreprises ne signent presque pas. Tu peux traiter les prospects toi-même (tâche « Vente »), mais tu en signes moins.</span>
          <Btn kind="primary" onClick={() => store.open('equipe', 'hire:sales')}>{ROLE_HIRE.sales}</Btn>
        </Section>
      )}
      <Section title="Prospects" right={sellers.length ? `Traités par ${sellers.map(shortName).join(', ')}` : undefined}>
        {!leads.length && <Empty>{p.users < 1500 ? 'Les premiers prospects viennent vers 1 500 utilisateurs.' : 'Pas de prospect en attente.'}</Empty>}
        {leads.map((d) => <LeadRow key={d.id} g={g} product={p} d={d} odds={odds(d.kind)} />)}
      </Section>
      <Section title="Contrats signés">
        {!won.length && <Empty>Aucun contrat pour l’instant.</Empty>}
        {won.map((d) => (
          <div key={d.id} className="k-between">
            <div className="pn-col pn-min0" style={{ gap: 0 }}>
              <span className="pn-name pn-ellipsis">{d.name}</span>
              <span className="k-muted">{DEAL_KINDS[d.kind].name} · jusqu’au {formatDate(d.endDay ?? g.clock.day)}</span>
            </div>
            <b className="pn-num">{formatMoney(d.value)}<span className="k-muted"> par mois</span></b>
          </div>
        ))}
      </Section>
      {past.length > 0 && (
        <Section title="Historique">
          {past.map((d) => (
            <div key={d.id} className="k-between">
              <span className="pn-ellipsis pn-min0">{d.name}</span>
              <span className="k-muted">{d.status === 'ended' ? 'Contrat terminé' : d.done > 0 ? 'N’a pas signé' : 'Parti ailleurs'}</span>
            </div>
          ))}
        </Section>
      )}
    </Screen>
  );
}

function LeadRow({ g, product: p, d, odds }: { g: GameState; product: Product; d: Deal; odds: number }) {
  const { run, error } = useCommand();
  const def = DEAL_KINDS[d.kind];
  const progress = (d.done / Math.max(1, d.work)) * 100;
  return (
    <div className="pn-col" style={{ gap: 6 }}>
      <div className="k-between">
        <span className="pn-name pn-min0 pn-ellipsis">{d.name}</span>
        <Chip tone={d.kind === 'key' ? 'accent' : undefined}>{def.name}</Chip>
      </div>
      <Bar pct={progress} height={7} />
      <span className="k-muted">
        {formatMoney(d.value)} par mois sur {def.months} mois{d.users ? ` et ${formatNumber(d.users)} utilisateurs` : ''} · {d.done > 0 ? `négociation ${pct(Math.round(progress))}` : `part ${inDays(d.expiresDay - g.clock.day)} sans réponse`} · chances de signer {pct(Math.round(odds * 100))}
      </span>
      {error && <Alert>{error}</Alert>}
      <Btn kind="plain" onClick={() => run({ type: 'product/dropDeal', productId: p.id, dealId: d.id })}>Laisser tomber</Btn>
    </div>
  );
}
