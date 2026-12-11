// Where a product runs: its load role by role (the bottleneck), the slowdown and the risk it brings, redundancy, and
// the choice of host (hosting offer, a site, the cloud) with the move it takes.
import type { GameState, Product } from '../../../engine/core/types';
import { formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { cloudOpen, cloudView, hostView, infraOf, MOVE_WORK, OFFER_PLAN_CAP, siteDef } from '../../../engine/systems/infra';
import { capacity } from '../../../engine/systems/products';
import { SLOW_CONVERSION, SLOW_QUALITY, slowdown } from '../../../engine/systems/products/rules';
import { store } from '../../../game/store';
import { Bar, Btn, Chip } from '../../kit';
import { pct, plural } from '../common/labels';
import { techName } from '../common/derive';
import { Alert, Header, Screen, Section, useCommand } from '../common/ui';
import { chipTone, hostLabel, loadTone, money, RoleBar } from './shared';

export function ProductHost({ g, product: p }: { g: GameState; product: Product }) {
  const infra = infraOf(g);
  const v = hostView(g, DATA, p);
  const move = infra.moves.find((m) => m.productId === p.id);
  const slow = slowdown(p);
  return (
    <Screen>
      <Header title={p.name} sub={hostLabel(g, p)} onBack={() => store.open('produits', 'infra')} action={p.stage === 'live' ? <Chip tone={chipTone(p.load)}>{pct(Math.round(p.load * 100))}</Chip> : undefined} />
      {move && (
        <Section title="Déménagement en cours" right={move.to === null ? 'Vers l’offre' : move.to === 'cloud' ? 'Vers le cloud' : `Vers ${siteDef(infra.sites.find((x) => x.id === move.to)?.kind ?? 'room').short.toLowerCase()}`}>
          <Bar pct={100 * (1 - move.left / (move.to === 'cloud' ? MOVE_WORK * 0.7 : MOVE_WORK))} />
          <span className="k-muted">Reste {Math.ceil(move.left)} h de travail. {g.people.some((x) => x.task?.kind === 'infra') ? '' : 'Personne n’est sur l’infrastructure : un technicien extérieur avance lentement.'} Le produit tourne sur son hébergement actuel en attendant.</span>
        </Section>
      )}
      {p.stage === 'live' && slow > 0 && (
        <Alert>{p.load > 1 ? 'Surcharge : ' : 'Ralentissement : '}les pages répondent lentement. Qualité perçue −{formatNumber(Math.round(slow * SLOW_QUALITY))} points, {pct(Math.round(slow * SLOW_CONVERSION * 100))} de nouveaux utilisateurs en moins{p.load > 0.95 ? ', et des pannes' : ''}.</Alert>
      )}
      {!p.host ? <OfferCard product={p} /> : v && (
        <Section title="Charge par rôle" right={v.host === 'cloud' ? 'Élastique' : v.bottleneck ? `Maillon : ${v.roles.find((r) => r.role === v.bottleneck)?.onWeb ? 'web' : (v.bottleneck === 'db' ? 'base' : v.bottleneck === 'net' ? 'réseau' : v.bottleneck)}` : undefined}>
          {v.roles.filter((r) => r.role !== 'cache').map((r) => <RoleBar key={r.role} r={r} bottleneck={p.stage === 'live' && v.bottleneck === r.role && v.load > 0.8} />)}
          {v.host !== 'cloud' && (
            <>
              <div className="k-between">
                <span className="pn-name">Cache</span>
                <span className="k-muted">{v.roles.find((r) => r.role === 'cache')!.capacity > 0 ? 'Soulage la base et les serveurs web' : 'Aucun'}</span>
              </div>
              <div className="k-between">
                <span className="pn-name">Redondance</span>
                <Chip tone={v.redundant ? 'ok' : 'warn'}>{v.redundant ? 'Oui' : 'Non'}</Chip>
              </div>
              <span className="k-muted">{v.redundant ? 'Deux machines au moins sur le web et la base : une panne ne coupe pas le produit, et les incidents serveur sont plus rares.' : 'Une seule machine sur le web ou la base : sa panne coupe le produit jusqu’à l’intervention. Une deuxième machine évite la coupure.'}</span>
            </>
          )}
          {v.host === 'cloud' && <span className="pn-text">Coût actuel : {money(v.cloudCost ?? 0)} par mois, pour {formatNumber(p.users)} utilisateurs. Il grandit avec eux.</span>}
          {v.host !== 'cloud' && <Btn onClick={() => store.open('produits', `infra:site:${p.host}`)}>Ouvrir le site</Btn>}
        </Section>
      )}
      <HostChoice g={g} product={p} />
    </Screen>
  );
}

function OfferCard({ product: p }: { product: Product }) {
  const { run, error } = useCommand();
  const tone = loadTone(p.load);
  return (
    <Section title="Offre d’hébergement" right={`${p.servers} sur ${OFFER_PLAN_CAP} forfaits`}>
      <span className="pn-text">{techName(p.stack.hosting)} : l’hébergeur s’occupe de tout. Capacité d’environ {formatNumber(capacity(DATA, p))} utilisateurs.</span>
      {p.stage === 'live' && (
        <>
          <div className="k-between"><span className="pn-name">Charge</span><b className="pn-num" style={{ color: tone }}>{pct(Math.round(p.load * 100))}</b></div>
          <Bar pct={Math.min(100, p.load * 100)} color={tone} />
        </>
      )}
      {p.servers >= OFFER_PLAN_CAP && <Alert tone="info">L’offre est à son maximum. Pour grandir, passe sur des serveurs dédiés, une baie ou ta propre salle.</Alert>}
      {error && <Alert>{error}</Alert>}
      <div className="pn-btns">
        <Btn onClick={() => run({ type: 'product/removeServer', productId: p.id })} disabled={p.servers <= 1}>Un forfait de moins</Btn>
        <Btn onClick={() => run({ type: 'product/addServer', productId: p.id })} disabled={p.servers >= OFFER_PLAN_CAP}>Un forfait de plus</Btn>
      </div>
    </Section>
  );
}

function HostChoice({ g, product: p }: { g: GameState; product: Product }) {
  const { run, error } = useCommand();
  const infra = infraOf(g);
  const move = infra.moves.find((m) => m.productId === p.id);
  const target = (to: string | null) => (move ? move.to === to : (p.host ?? null) === to);
  const choices: { id: string | null; name: string; detail: string }[] = [
    { id: null, name: 'Offre d’hébergement', detail: `Jusqu’à ${OFFER_PLAN_CAP} forfaits, rien à gérer` },
    ...infra.sites.map((site) => {
      const n = infra.machines.filter((m) => m.siteId === site.id).length;
      return { id: site.id, name: siteDef(site.kind).name, detail: g.clock.day < site.openedDay ? `Ouvre dans ${plural(site.openedDay - g.clock.day, 'jour', 'jours')}` : plural(n, 'machine', 'machines') };
    }),
  ];
  if (cloudOpen(g.clock.day)) choices.push({ id: 'cloud', name: 'Cloud à la demande', detail: `Environ ${money(cloudView(g, DATA, p).cloudCost ?? 0)} par mois aujourd’hui` });
  return (
    <Section title="Héberger ailleurs">
      <span className="k-muted">{p.stage === 'live' ? `Un déménagement demande ${MOVE_WORK} h de travail (un peu moins vers le cloud) : un développeur ou un administrateur système affecté à l’infrastructure.` : 'Avant le lancement, le changement est immédiat.'} Prépare les machines du site avant : sans serveur de base ni stockage, les serveurs web font tout.</span>
      {error && <Alert>{error}</Alert>}
      {choices.map((c) => (
        <div key={c.id ?? 'offer'} className="k-between">
          <div className="pn-col pn-min0" style={{ gap: 0 }}>
            <span className="pn-name">{c.name}</span>
            <span className="k-muted">{c.detail}</span>
          </div>
          {target(c.id) ? <Chip tone="accent">{move ? 'En cours' : 'Ici'}</Chip> : <Btn onClick={() => run({ type: 'infra/host', productId: p.id, host: c.id })}>Déménager</Btn>}
        </div>
      ))}
      {!infra.sites.length && <Btn onClick={() => store.open('produits', 'infra')}>Voir les paliers d’hébergement</Btn>}
    </Section>
  );
}
