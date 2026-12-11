// Marketing campaigns of a product (<productId>:campaigns): a channel of the era, a budget and a duration; the campaigns
// being prepared or running; the reports of the finished ones (users won, cost per user).
import { useState } from 'react';
import type { Campaign, GameState, Product } from '../../../engine/core/types';
import { formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { activeCampaigns, CAMPAIGN_DAYS, campaignForecast, campaignRefusal, channelBudget, channelCpa, channelsOf, hasRole, MAX_ACTIVE, openChannels } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, Seg } from '../../kit';
import { shortName } from '../common/derive';
import { pct, plural, ROLE_HIRE } from '../common/labels';
import { Alert, Empty, Header, Option, Screen, Section, Stepper, useCommand } from '../common/ui';

const money2 = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: v < 10 ? 2 : 0 })} €`;

export function Campaigns({ g, product: p }: { g: GameState; product: Product }) {
  const marketers = g.people.filter((x) => x.role === 'marketing' && x.hiredDay <= g.clock.day);
  const onIt = marketers.filter((x) => x.task?.kind === 'marketing' && x.task.productId === p.id);
  const active = activeCampaigns(p);
  const done = (p.campaigns ?? []).filter((c) => c.status === 'done' || c.status === 'stopped');
  return (
    <Screen>
      <Header title="Campagnes" sub={p.name} onBack={() => store.open('produits', p.id)} />
      {!hasRole(g, 'marketing') ? (
        <Section title="Il faut quelqu’un du marketing">
          <span className="pn-text">Une campagne se prépare puis se pilote chaque jour : choisir les annuaires, convaincre la presse, négocier un salon. Sans personne du marketing, seule la publicité basique est possible (fiche du produit), avec un rendement faible.</span>
          <Btn kind="primary" onClick={() => store.open('equipe', 'hire:marketing')}>{ROLE_HIRE.marketing}</Btn>
        </Section>
      ) : (
        !onIt.length && <Alert tone="info">Personne du marketing ne travaille sur {p.name} : une campagne ne se prépare pas toute seule, et sans pilotage elle gaspille son budget. Mets {marketers.map(shortName).join(' ou ')} sur la tâche « Campagnes de {p.name} ».</Alert>
      )}
      {active.length > 0 && (
        <Section title="En cours" right={`${active.length} sur ${MAX_ACTIVE}`}>
          {active.map((c) => <ActiveRow key={c.id} g={g} product={p} c={c} />)}
        </Section>
      )}
      {hasRole(g, 'marketing') && active.length < MAX_ACTIVE && p.stage === 'live' && <LaunchForm g={g} product={p} />}
      <Section title="Bilans">
        {!done.length && <Empty>Chaque campagne terminée laisse ici son bilan : utilisateurs gagnés et coût par utilisateur.</Empty>}
        {done.slice(0, 8).map((c) => {
          const ch = channelsOf(DATA).find((x) => x.id === c.channel);
          const users = Math.round(c.users);
          return (
            <div key={c.id} className="pn-col" style={{ gap: 2 }}>
              <div className="k-between">
                <span className="pn-name pn-min0">{ch?.name ?? c.channel}</span>
                <b className="pn-num">{plural(users, 'utilisateur', 'utilisateurs')}</b>
              </div>
              <span className="k-muted">{c.startDay === null ? 'Abandonnée avant son lancement' : `${formatMoney(c.spent)} dépensés${users ? ` · ${money2(c.spent / users)} par utilisateur` : ''} · notoriété +${formatNumber(Math.round(c.awareness))}${c.status === 'stopped' ? ' · arrêtée avant la fin' : ''}`}</span>
            </div>
          );
        })}
      </Section>
    </Screen>
  );
}

function ActiveRow({ g, product: p, c }: { g: GameState; product: Product; c: Campaign }) {
  const { run, error } = useCommand();
  const ch = channelsOf(DATA).find((x) => x.id === c.channel);
  const prep = c.status === 'prep';
  const progress = prep ? (c.prepDone / Math.max(1, c.prep)) * 100 : ((g.clock.day - (c.startDay ?? g.clock.day)) / Math.max(1, c.days)) * 100;
  const left = c.endDay !== undefined ? Math.max(0, c.endDay - g.clock.day) : c.days;
  const steer = c.craft ?? 1;
  return (
    <div className="pn-col" style={{ gap: 6 }}>
      <div className="k-between">
        <span className="pn-name pn-min0">{ch?.name ?? c.channel}</span>
        <Chip tone={prep ? undefined : 'accent'}>{prep ? 'En préparation' : 'En cours'}</Chip>
      </div>
      <Bar pct={progress} />
      <span className="k-muted">
        {prep
          ? `Préparation ${pct(Math.round(progress))} · ${formatMoney(c.budget)} sur ${c.days} jours`
          : `${plural(left, 'jour restant', 'jours restants')} · ${formatMoney(c.spent)} dépensés sur ${formatMoney(c.budget)} · ${plural(Math.round(c.users), 'utilisateur gagné', 'utilisateurs gagnés')}`}
      </span>
      {!prep && steer < 0.8 && <span className="k-muted" style={{ color: 'var(--warn)' }}>Mal pilotée ({pct(Math.round(steer * 100))} de son effet) : mets quelqu’un du marketing dessus.</span>}
      {error && <Alert>{error}</Alert>}
      <Btn kind="plain" onClick={() => run({ type: 'product/stopCampaign', productId: p.id, campaignId: c.id })}>Arrêter</Btn>
    </div>
  );
}

function LaunchForm({ g, product: p }: { g: GameState; product: Product }) {
  const channels = openChannels(g, DATA);
  const [channel, setChannel] = useState(channels[0]?.id ?? '');
  const ch = channels.find((c) => c.id === channel);
  const range = ch ? channelBudget(g, DATA, ch) : [0, 0];
  const [budget, setBudget] = useState(range[0]);
  const [days, setDays] = useState<number>(ch?.days ?? 30);
  const { run, error } = useCommand();
  const pick = (id: string) => {
    const next = channels.find((c) => c.id === id);
    setChannel(id);
    if (next) {
      setBudget(channelBudget(g, DATA, next)[0]);
      setDays(next.days);
    }
  };
  if (!ch) return null;
  const forecast = campaignForecast(g, DATA, ch, budget, days);
  const refusal = campaignRefusal(g, DATA, p, ch.id, budget, days);
  const step = range[1] - range[0] > 20000 ? 1000 : range[1] - range[0] > 4000 ? 500 : 100;
  return (
    <Section title="Nouvelle campagne">
      <div className="pn-gap" role="radiogroup" aria-label="Canal">
        {channels.map((c) => {
          const [lo, hi] = channelBudget(g, DATA, c);
          return (
            <Option key={c.id} round on={c.id === channel} onClick={() => pick(c.id)} label={c.name}>
              <div className="k-between">
                <span className="pn-name">{c.name}</span>
                <b className="pn-num">{money2(channelCpa(g, DATA, c))}<span className="k-muted"> par utilisateur</span></b>
              </div>
              <span className="pn-text">{c.blurb}</span>
              <span className="k-muted">{formatMoney(lo)} à {formatMoney(hi)} · notoriété {c.awareness >= 3 ? 'forte' : c.awareness >= 1.5 ? 'moyenne' : 'faible'}</span>
            </Option>
          );
        })}
      </div>
      <Stepper label="Budget total" value={budget} onChange={(v) => setBudget(Math.max(range[0], Math.min(range[1], v)))} step={step} min={range[0]} max={range[1]} suffix="€" />
      <div className="pn-field">
        <span className="pn-label">Durée</span>
        <Seg options={CAMPAIGN_DAYS.map((d) => ({ id: String(d), label: `${d} jours` }))} value={String(days)} onChange={(v) => setDays(Number(v))} />
      </div>
      <span className="pn-text">Environ {plural(Math.round(forecast / 10) * 10, 'utilisateur', 'utilisateurs')} si elle est bien pilotée et si le marché suit, soit {money2(budget / Math.max(1, forecast))} par utilisateur. Plus le budget par jour est gros, moins chaque euro rapporte.</span>
      {refusal && <Alert>{refusal}</Alert>}
      {error && !refusal && <Alert>{error}</Alert>}
      <Btn kind="primary" disabled={!!refusal} onClick={() => run({ type: 'product/launchCampaign', productId: p.id, channel: ch.id, budget, days })}>
        Préparer la campagne ({formatMoney(budget)})
      </Btn>
    </Section>
  );
}
