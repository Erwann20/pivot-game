// Getting money: personal contribution, bank loan, business angels, requests in progress, offers received.
import { useState } from 'react';
import type { FundingOffer, GameState } from '../../../engine/core/types';
import { formatDate, formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { founderShare, investorOf } from '../../../engine/systems/finance';
import { store } from '../../../game/store';
import { act, Btn, Chip, confirmDialog, Seg } from '../../kit';
import { AmbitionFunding } from '../ambition/FinanceScreens';
import { inDays, pct } from '../common/labels';
import { Alert, Empty, Header, Item, Screen, Section, Stepper, useCommand } from '../common/ui';

/** the bank and the angels of the player's country (the engine answers the requests with the same ones) */
const bankOf = (g: GameState) => investorOf(g, DATA, 'bank');
const angelsOf = (g: GameState) => investorOf(g, DATA, 'angel');

/** monthly payment of a loan at a given annual rate (annuity) */
export function loanPayment(amount: number, months: number, rate: number): number {
  const r = rate / 12;
  return r ? (amount * r) / (1 - (1 + r) ** -months) : amount / months;
}

/** share of the company the new investor gets */
export function dilution(amount: number, preMoney: number): number {
  return amount / (preMoney + amount);
}

const sharePct = (v: number) => pct(Math.round(v * 1000) / 10, 1);

/** the loan asked in one tap: the form's default amount over 4 years */
export function quickLoan(g: GameState): number {
  const [, max] = bankOf(g)?.ticket ?? [5000, 80000];
  return Math.min(max, 30000);
}

/** key figures of an offer on one line */
function offerLine(o: FundingOffer): string {
  if (o.kind === 'angel') return `${formatMoney(o.amount)} contre ${sharePct(dilution(o.amount, o.preMoney ?? 0))} du capital`;
  const monthly = o.rate !== null && o.months !== null ? ` · ${formatMoney(loanPayment(o.amount, o.months, o.rate))} par mois` : '';
  return `Prêt de ${formatMoney(o.amount)}${o.months ? ` sur ${o.months} mois` : ''}${monthly}`;
}

async function acceptOffer(o: FundingOffer) {
  const ok = await confirmDialog({
    title: `Accepter l’offre de ${o.investor} ?`,
    body: `${offerLine(o)}.${o.conditions.length ? ' ' + o.conditions.join(' ') : ''}`,
    ok: 'Accepter',
  });
  if (ok) act({ type: 'finance/acceptOffer', offerId: o.id }, `${formatMoney(o.amount)} arrivent sur le compte.`);
}

/** « Se financer » on the company page: offers answered in place, a loan asked in one tap, the rest one tap away */
export function QuickFunding({ g }: { g: GameState }) {
  const c = g.company;
  const pending = c.offers.filter((o) => o.status === 'pending');
  const loan = quickLoan(g);
  return (
    <Section title="Se financer" right={c.requests.length ? `${c.requests.length} demande${c.requests.length > 1 ? 's' : ''} en cours` : undefined}>
      {pending.map((o) => (
        <div key={o.id} className="pn-item">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">{o.investor}</b>
            <span className="k-muted">{offerLine(o)} · jusqu’au {formatDate(o.expiresDay)}</span>
          </div>
          <div className="pn-btns">
            <Btn kind="plain" onClick={() => store.open('finances', `offer:${o.id}`)}>Détail</Btn>
            <Btn kind="plain" onClick={() => act({ type: 'finance/rejectOffer', offerId: o.id }, 'Offre refusée.')}>Refuser</Btn>
            <Btn kind="primary" onClick={() => acceptOffer(o)}>Accepter</Btn>
          </div>
        </div>
      ))}
      <div className="pn-btns">
        <Btn
          kind={pending.length ? 'plain' : 'primary'}
          disabled={c.requests.some((r) => r.kind === 'loan')}
          onClick={() => act({ type: 'finance/requestLoan', amount: loan, months: 48 }, `Demande de prêt de ${formatMoney(loan)} envoyée. La banque répond en quelques semaines.`)}
        >
          Demander un prêt de {formatMoney(loan)}
        </Btn>
        <Btn kind="plain" onClick={() => store.open('finances', 'angels')}>Business angels</Btn>
        <Btn kind="plain" onClick={() => store.open('finances', 'funding')}>Autres options</Btn>
      </div>
    </Section>
  );
}

export function FundingHub({ g }: { g: GameState }) {
  const c = g.company;
  const bank = bankOf(g);
  const angels = angelsOf(g);
  const [amount, setAmount] = useState(Math.min(5000, Math.floor(g.founder.cash / 1000) * 1000));
  const { run, error } = useCommand();
  const [done, setDone] = useState<string | null>(null);
  const pending = c.offers.filter((o) => o.status === 'pending');
  return (
    <Screen>
      <Header title="Se financer" sub={`Trésorerie ${formatMoney(c.cash)}`} onBack={() => store.open('finances', null)} />
      {pending.length > 0 && (
        <Section title="Offres reçues">
          <div className="pn-list">
            {pending.map((o) => (
              <Item key={o.id} onClick={() => store.open('finances', `offer:${o.id}`)} label={`Offre de ${o.investor}`}>
                <div className="pn-grow pn-col" style={{ gap: 1 }}>
                  <b className="pn-name">{o.investor}</b>
                  <span className="k-muted">{formatMoney(o.amount)} · {o.kind === 'angel' ? `${sharePct(dilution(o.amount, o.preMoney ?? 0))} du capital` : `prêt sur ${o.months ?? '?'} mois`}</span>
                  <span className="k-muted">Réponds avant le {formatDate(o.expiresDay)}</span>
                </div>
              </Item>
            ))}
          </div>
        </Section>
      )}
      {c.requests.length > 0 && (
        <Section title="Demandes en cours">
          <div className="pn-list">
            {c.requests.map((r) => (
              <div key={r.id} className="pn-item">
                <div className="pn-grow pn-col" style={{ gap: 1 }}>
                  <b className="pn-name">{r.kind === 'loan' ? `Prêt de ${formatMoney(r.amount)}` : `${formatMoney(r.amount)} auprès des business angels`}</b>
                  <span className="k-muted">{r.preMoney ? `Valorisation demandée ${formatMoney(r.preMoney)} · ` : ''}envoyée le {formatDate(r.startedDay)}</span>
                </div>
                <Chip>Réponse {inDays(r.readyDay - g.clock.day)}</Chip>
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section title="Apport personnel" right={`Argent perso ${formatMoney(g.founder.cash)}`}>
        <span className="pn-text">Tu mets ton propre argent dans la société. Tu ne cèdes aucune part, mais cet argent quitte ta poche.</span>
        <Stepper label="Montant" value={amount} onChange={setAmount} step={1000} min={0} max={Math.max(0, Math.floor(g.founder.cash))} suffix="€" />
        {error && <Alert>{error}</Alert>}
        {done && <Alert tone="ok">{done}</Alert>}
        <Btn kind="primary" disabled={amount <= 0 || g.founder.cash <= 0} onClick={() => run({ type: 'finance/invest', amount }, () => setDone(`${formatMoney(amount)} versés dans la société.`))}>
          Apporter {formatMoney(amount)}
        </Btn>
      </Section>
      <Section title="Emprunter ou lever">
        <div className="pn-list">
          <Item onClick={() => store.open('finances', 'loan')} label="Demander un prêt">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Prêt bancaire</b>
              <span className="k-muted">{bank ? `${bank.name} · ${formatMoney(bank.ticket[0])} à ${formatMoney(bank.ticket[1])}` : 'Une banque'}. Tu gardes tout ton capital, mais il faut rembourser chaque mois.</span>
            </div>
          </Item>
          <Item onClick={() => store.open('finances', 'angels')} label="Solliciter des business angels">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Business angels</b>
              <span className="k-muted">{angels ? `${angels.name} · ${formatMoney(angels.ticket[0])} à ${formatMoney(angels.ticket[1])}` : 'Des investisseurs privés'}. Rien à rembourser, mais tu cèdes une part de la société.</span>
            </div>
          </Item>
          <Item onClick={() => store.open('finances', 'captable')} label="Table de capitalisation">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Table de capitalisation</b>
              <span className="k-muted">Tu détiens {sharePct(founderShare(g))} de la société.</span>
            </div>
          </Item>
        </div>
      </Section>
      <AmbitionFunding g={g} />
    </Screen>
  );
}

export function LoanForm({ g }: { g: GameState }) {
  const bank = bankOf(g);
  const [min, max] = bank?.ticket ?? [5000, 80000];
  const [amount, setAmount] = useState(Math.min(max, 30000));
  const [months, setMonths] = useState<'36' | '48' | '60'>('48');
  const { run, error } = useCommand();
  const monthly = loanPayment(amount, Number(months), 0.07);
  return (
    <Screen>
      <Header title="Demander un prêt" sub={bank?.name ?? 'Banque'} onBack={() => store.open('finances', 'funding')} />
      {bank && <Alert tone="info">{bank.blurb}</Alert>}
      <Section title="Ta demande">
        <Stepper label="Montant" value={amount} onChange={setAmount} step={5000} min={min} max={max} suffix="€" />
        <div className="pn-field">
          <span className="pn-label">Durée</span>
          <Seg options={[{ id: '36', label: '3 ans' }, { id: '48', label: '4 ans' }, { id: '60', label: '5 ans' }]} value={months} onChange={setMonths} />
        </div>
        <div className="pn-line"><span>Mensualité estimée</span><span>{formatMoney(monthly)} par mois</span></div>
        <div className="pn-line sub"><span>Coût total des intérêts</span><span>environ {formatMoney(monthly * Number(months) - amount)}</span></div>
        <span className="k-muted">Estimation à 7 % par an : la banque fixe le taux. Elle répond en quelques semaines et regarde tes revenus ; ta caution personnelle est demandée.</span>
      </Section>
      {error && <Alert>{error}</Alert>}
      <Btn kind="primary" onClick={() => run({ type: 'finance/requestLoan', amount, months: Number(months) }, () => store.open('finances', null))}>
        Envoyer la demande
      </Btn>
    </Screen>
  );
}

export function AngelsForm({ g }: { g: GameState }) {
  const angels = angelsOf(g);
  const [min, max] = angels?.ticket ?? [30000, 400000];
  const [amount, setAmount] = useState(100000);
  const [preMoney, setPreMoney] = useState(400000);
  const { run, error } = useCommand();
  const d = dilution(amount, preMoney);
  const before = founderShare(g);
  const after = before * (1 - d);
  return (
    <Screen>
      <Header title="Business angels" sub={angels?.name ?? 'Investisseurs'} onBack={() => store.open('finances', 'funding')} />
      {angels && <Alert tone="info">{angels.blurb}</Alert>}
      <Section title="Ta demande">
        <Stepper label="Montant demandé" value={amount} onChange={setAmount} step={10000} min={min} max={max} suffix="€" />
        <Stepper label="Valorisation avant l’argent" value={preMoney} onChange={setPreMoney} step={50000} min={50000} max={20000000} suffix="€" />
        <div className="pn-line"><span>Valorisation après l’argent</span><span>{formatMoney(preMoney + amount)}</span></div>
        <div className="pn-line"><span>Part cédée aux investisseurs</span><span className="pn-warn">{sharePct(d)}</span></div>
        <div className="pn-line"><span>Ta part après la levée</span><span>{sharePct(before)} → {sharePct(after)}</span></div>
        <span className="k-muted">Plus la valorisation demandée est haute, moins tu cèdes, mais plus les investisseurs hésitent. Sans utilisateurs ni revenus, les refus sont fréquents. Réponse en 3 à 6 semaines.</span>
      </Section>
      {error && <Alert>{error}</Alert>}
      <Btn kind="primary" onClick={() => run({ type: 'finance/requestAngels', amount, preMoney }, () => store.open('finances', null))}>
        Envoyer la demande
      </Btn>
    </Screen>
  );
}

export function OfferScreen({ g, offer: o }: { g: GameState; offer: FundingOffer }) {
  const { run, error } = useCommand();
  const before = founderShare(g);
  const d = o.kind === 'angel' && o.preMoney !== null ? dilution(o.amount, o.preMoney) : 0;
  const open = o.status === 'pending';
  const STATUS: Record<FundingOffer['status'], string> = { pending: 'En attente de ta réponse', accepted: 'Acceptée', rejected: 'Refusée', expired: 'Expirée' };
  return (
    <Screen>
      <Header title={`Offre de ${o.investor}`} sub={STATUS[o.status]} onBack={() => store.open('finances', null)} />
      <Section title={o.kind === 'angel' ? 'Entrée au capital' : 'Prêt'} right={open ? `Jusqu’au ${formatDate(o.expiresDay)}` : undefined}>
        <span className="pn-big pn-num">{formatMoney(o.amount)}</span>
        {o.kind === 'angel' && o.preMoney !== null && (
          <>
            <div className="pn-line"><span>Valorisation avant l’argent</span><span>{formatMoney(o.preMoney)}</span></div>
            <div className="pn-line"><span>Valorisation après l’argent</span><span>{formatMoney(o.preMoney + o.amount)}</span></div>
            <div className="pn-line"><span>Part cédée</span><span className="pn-warn">{sharePct(d)}</span></div>
            <div className="pn-line total"><span>Ta part</span><span>{sharePct(before)} → {sharePct(before * (1 - d))}</span></div>
          </>
        )}
        {o.kind === 'loan' && (
          <>
            {o.rate !== null && <div className="pn-line"><span>Taux annuel</span><span>{pct(Math.round(o.rate * 1000) / 10, 1)}</span></div>}
            {o.months !== null && <div className="pn-line"><span>Durée</span><span>{o.months} mois</span></div>}
            {o.rate !== null && o.months !== null && <div className="pn-line total"><span>Mensualité</span><span>{formatMoney(loanPayment(o.amount, o.months, o.rate))} par mois</span></div>}
          </>
        )}
      </Section>
      <Section title="Conditions">
        {o.conditions.length ? (
          o.conditions.map((c, i) => (
            <span key={i} className="pn-text">· {c}</span>
          ))
        ) : (
          <Empty>Aucune condition particulière.</Empty>
        )}
      </Section>
      {error && <Alert>{error}</Alert>}
      {open && (
        <div className="pn-btns">
          <Btn kind="danger" onClick={() => run({ type: 'finance/rejectOffer', offerId: o.id }, () => store.open('finances', null))}>Refuser</Btn>
          <Btn kind="primary" onClick={() => run({ type: 'finance/acceptOffer', offerId: o.id }, () => store.open('finances', null))}>Accepter</Btn>
        </div>
      )}
    </Screen>
  );
}
