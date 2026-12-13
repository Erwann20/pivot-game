// « Train de vie » (moi, sub `lifestyle` or `lifestyle:<id>` to open on an item): a showroom that makes you want to be
// rich. On top, « Ta vie », a 3D diorama of the founder's home, car and pleasures, updated at each purchase. Below, the
// catalogue by tab (Logement, Voitures, Plaisirs, Vacances): big cards that scroll sideways, each with a picture of
// the object, its price, what it changes, and how far the founder still is from it. Only the card in the middle shows
// a live 3D object (one canvas); the others show pictures rendered once (scene/showroom). The 3D is loaded lazily.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Command } from '../../../engine/core/commands';
import type { GameState } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { criticism, lifestyleCost, lifestyleDef, lifestyleEnergy, lifestyleMorale, lifestyleStatus, readWealth, TRIP_GLOW_DAYS, wealthParts, type LifestyleKind } from '../../../engine/systems/wealth';
import { store } from '../../../game/store';
import { act, Bar, Btn, Seg, useIsPhone, useWidePanel } from '../../kit';
import { Header, Screen } from '../common/ui';
import { offersOf, SHOP_TABS, type Offer } from './showroom';
import './showroom.css';

const load = () => import('../../../scene/showroom/Showroom3D');
const Diorama = lazy(() => load().then((m) => ({ default: m.Diorama })));
const Spotlight = lazy(() => load().then((m) => ({ default: m.Spotlight })));
export const Thumb = lazy(() => load().then((m) => ({ default: m.Thumb })));

const num = (v: number, digits = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: digits });
const signed = (v: number, digits = 1) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), digits)}`;
/** money in a small box: « 624 k€ » between 10 000 € and a million */
const shortMoney = (v: number) => (v >= 10000 && v < 1e6 ? `${num(Math.round(v / 1000), 0)} k€` : formatMoney(v));

// ——— what an item changes ———

type PillTone = 'energy' | 'morale' | 'status' | 'up' | 'down' | 'cost';

export function pillsOf(o: Offer): { label: string; tone: PillTone }[] {
  const d = o.def;
  const out: { label: string; tone: PillTone }[] = [];
  if (d.energy) out.push({ label: d.kind === 'trip' ? `Énergie +${d.energy}` : `Énergie +${num(d.energy)} la nuit`, tone: 'energy' });
  if (d.morale) out.push({ label: `Moral +${d.morale}`, tone: 'morale' });
  if (d.status) out.push({ label: `Statut +${d.status}`, tone: 'status' });
  if (d.kind === 'home' && d.price > 0) out.push({ label: 'Suit l’immobilier', tone: 'up' });
  if (d.kind === 'car' || d.kind === 'luxury') {
    const dep = d.depreciation ?? 0;
    out.push(dep < 0 ? { label: `Prend ${num(-dep * 100, 0)} % par an`, tone: 'up' } : dep > 0 ? { label: `Perd ${num(dep * 100, 0)} % par an`, tone: 'down' } : { label: 'Garde sa valeur', tone: 'up' });
  }
  if (o.monthly > 0) out.push({ label: `${d.kind === 'home' && d.price === 0 ? 'Loyer' : 'Entretien'} ${formatMoney(o.monthly)}/mois`, tone: 'cost' });
  if (d.kind === 'trip' && o.strength < 1) out.push({ label: `Effet à ${Math.round(o.strength * 100)} % : trop tôt`, tone: 'down' });
  return out;
}

function commandOf(o: Offer): { cmd: Command; msg: string; verb: string } {
  const d = o.def;
  if (d.kind === 'home') return { cmd: { type: 'wealth/setHome', homeId: d.id }, msg: `Bienvenue chez toi : ${d.name.toLowerCase()}.`, verb: 'Emménager' };
  if (d.kind === 'car') return { cmd: { type: 'wealth/setCar', carId: d.id }, msg: `Les clés sont à toi : ${d.name.toLowerCase()}.`, verb: 'Acheter' };
  if (d.kind === 'luxury') return { cmd: { type: 'wealth/buyLuxury', itemId: d.id }, msg: `${d.name} : c’est à toi !`, verb: 'Te l’offrir' };
  return { cmd: { type: 'wealth/trip', tripId: d.id }, msg: `${d.name} : tu reviens reposé.`, verb: 'Partir' };
}

// ——— the screen ———

export function LifestyleScreen({ g, focus }: { g: GameState; focus?: string }) {
  const phone = useIsPhone();
  useWidePanel(!phone);
  const focusDef = lifestyleDef(focus);
  const [tab, setTab] = useState<LifestyleKind>(focusDef?.kind ?? 'home');
  const [fresh, setFresh] = useState<{ id: string; n: number } | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const w = readWealth(g);
  const day = g.clock.day;

  const buy = useCallback((o: Offer) => {
    const { cmd, msg } = commandOf(o);
    const r = act(cmd, msg);
    if (!r.ok) return;
    setFresh({ id: o.def.id, n: Date.now() });
    // the moment of the purchase happens in the diorama, at the top
    screen.current?.closest('.pn-screen')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  const sell = useCallback((o: Offer) => {
    if (o.def.kind === 'luxury') act({ type: 'wealth/sellLuxury', itemId: o.def.id }, `${o.def.name} revendu ${formatMoney(o.resale)}.`);
    else if (o.def.kind === 'car') act({ type: 'wealth/setCar', carId: null }, `${o.def.name} revendue ${formatMoney(o.resale)}.`);
  }, []);

  const offers = offersOf(g, tab);
  const start = Math.max(0, focusDef?.kind === tab ? offers.findIndex((o) => o.def.id === focusDef.id) : offers.findIndex((o) => o.state === 'owned'));
  return (
    <Screen>
      <div ref={screen} className="sh-top">
        <Header title="Train de vie" sub={`Argent perso ${formatMoney(g.founder.cash)}`} onBack={() => store.open('moi', null)} />
      </div>
      <LifeCard g={g} fresh={fresh} />
      <div className="sh-tabs">
        <Seg options={SHOP_TABS} value={tab} onChange={setTab} />
      </div>
      <Carousel key={tab} offers={offers} start={start} onBuy={buy} onSell={sell} />
      <details className="sh-how">
        <summary>Comment ça marche</summary>
        <p>Ce que tu achètes compte dans ta fortune, à sa valeur du jour : un logement suit l’immobilier, une voiture perd de la valeur, certains plaisirs en prennent. À la revente, tu paies des frais.</p>
        <p>Chaque mois, ton train de vie est payé avec ton argent perso. Il te donne du moral, de l’énergie et du statut : le statut fait monter ta réputation petit à petit. Si tu ne peux plus payer, tu revends d’abord ta voiture, puis tes plaisirs, puis ton logement.</p>
        <p>Un train de vie au-dessus de tes moyens, ou affiché pendant que ta société manque d’argent, fait jaser : ta réputation baisse, et l’équipe le prend mal.</p>
        {w.trip && <p>Dernières vacances il y a {day - w.trip.day} jours. Des vacances trop rapprochées font moins d’effet.</p>}
      </details>
    </Screen>
  );
}

// ——— « Ta vie » ———

function LifeCard({ g, fresh }: { g: GameState; fresh: { id: string; n: number } | null }) {
  const w = readWealth(g);
  const day = g.clock.day;
  const parts = wealthParts(g, w);
  const cost = lifestyleCost(w, day);
  const why = criticism(g, DATA, w);
  const trip = w.trip && day - w.trip.day < TRIP_GLOW_DAYS ? w.trip.id : null;
  const key = `${w.home}|${w.car ?? ''}|${w.luxuries.map((x) => x.id).join(',')}|${trip ?? ''}`;
  // the key carries everything the diorama shows, so the 3D is rebuilt only when it changes
  const life = useMemo(() => {
    const [home, car, lux, t] = key.split('|');
    return { home, car: car || null, luxuries: lux ? lux.split(',') : [], trip: t || null };
  }, [key]);
  const [banner, setBanner] = useState<string | null>(null);
  useEffect(() => {
    if (!fresh) return;
    setBanner(lifestyleDef(fresh.id)?.name ?? null);
    const t = setTimeout(() => setBanner(null), 3600);
    return () => clearTimeout(t);
  }, [fresh]);
  const owned = parts.property + parts.luxury;
  return (
    <section className="sh-life" aria-label="Ta vie">
      <div className="sh-life-stage">
        <Suspense fallback={<div className="sh-life-canvas loading" />}>
          <Diorama life={life} fresh={fresh?.id ?? null} className="sh-life-canvas" />
        </Suspense>
        <span className="sh-life-title">Ta vie</span>
        {fresh && <Party key={fresh.n} />}
        {banner && <div className="sh-banner" key={`banner${fresh?.n}`}>Nouveau : {banner}</div>}
      </div>
      <div className="sh-life-facts">
        <Fact label="Moral" value={signed(lifestyleMorale(g), 0)} />
        <Fact label="Énergie la nuit" value={signed(lifestyleEnergy(g))} />
        <Fact label="Statut" value={num(lifestyleStatus(w, day), 0)} />
        <Fact label="Par mois" value={cost > 0 ? shortMoney(cost) : '0 €'} />
      </div>
      <span className="sh-life-note">
        {owned > 0 ? `Tes biens valent ${formatMoney(owned)}. ` : ''}Fais glisser l’île pour la tourner.
      </span>
      {why && (
        <p className="sh-critic" role="status">
          {why === 'flashy' ? 'Ta société manque d’argent et ton train de vie se voit : ta réputation et le moral de l’équipe baissent.' : 'Ton train de vie dépasse 8 % de ta fortune par an : on en parle, ta réputation baisse chaque mois.'}
        </p>
      )}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="sh-fact">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

/** a short burst of soft confetti and sparkles over the diorama */
function Party() {
  const bits = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => {
        // deterministic spread (no random numbers in the interface)
        const a = (i * 137.5 * Math.PI) / 180;
        const r = 70 + ((i * 53) % 90);
        return {
          '--x': `${Math.round(Math.cos(a) * r * 1.5)}px`,
          '--y': `${Math.round(Math.sin(a) * r - 40)}px`,
          '--r': `${(i * 67) % 360}deg`,
          '--d': `${(i % 5) * 40}ms`,
          background: ['#ffcf4a', '#ff9db0', '#8ed8c4', '#b6a6ff', '#ffffff', '#6247d9'][i % 6],
        } as CSSProperties;
      }),
    [],
  );
  return (
    <div className="sh-party" aria-hidden="true">
      {bits.map((s, i) => <i key={i} className={i % 4 === 0 ? 'star' : ''} style={s} />)}
    </div>
  );
}

// ——— the catalogue ———

interface SpotRect { left: number; top: number; width: number; height: number }

function Carousel({ offers, start, onBuy, onSell }: { offers: Offer[]; start: number; onBuy: (o: Offer) => void; onSell: (o: Offer) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(start);
  const [moving, setMoving] = useState(false);
  const [rect, setRect] = useState<SpotRect | null>(null);
  const [ready, setReady] = useState<string | null>(null);
  const timer = useRef(0);

  const centre = (i: number, smooth: boolean) => {
    const r = rail.current;
    const card = r?.children[i] as HTMLElement | undefined;
    if (!r || !card) return;
    r.scrollTo({ left: card.offsetLeft - (r.clientWidth - card.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  useLayoutEffect(() => centre(start, false), []); // eslint-disable-line react-hooks/exhaustive-deps

  const measure = useCallback(() => {
    const r = rail.current, wr = wrap.current;
    const card = r?.children[active] as HTMLElement | undefined;
    const stage = card?.querySelector<HTMLElement>('[data-stage]');
    if (!stage || !wr) return setRect(null);
    const a = stage.getBoundingClientRect(), b = wr.getBoundingClientRect();
    setRect({ left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height });
  }, [active]);
  useLayoutEffect(() => {
    if (!moving) measure();
  }, [moving, measure, offers.length]);
  useEffect(() => {
    const wr = wrap.current;
    if (!wr || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { centre(active, false); measure(); });
    ro.observe(wr);
    return () => ro.disconnect();
  }, [active, measure]);

  const onScroll = () => {
    if (!moving) setMoving(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = rail.current;
      if (!r) return;
      const mid = r.scrollLeft + r.clientWidth / 2;
      let best = 0, dist = Infinity;
      Array.from(r.children).forEach((c, i) => {
        const el = c as HTMLElement;
        const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid);
        if (d < dist) { dist = d; best = i; }
      });
      setActive(best);
      setMoving(false);
    }, 120);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const cur = offers[active];
  const live = !!cur && cur.state !== 'soon' && !moving && !!rect;
  const go = (d: number) => {
    const i = Math.max(0, Math.min(offers.length - 1, active + d));
    centre(i, true);
  };
  return (
    <div className="sh-carousel" ref={wrap}>
      <div className="sh-rail" ref={rail} onScroll={onScroll}>
        {offers.map((o, i) => (
          <OfferCard key={o.def.id} o={o} centred={i === active} live={live && i === active && ready === o.def.id} onBuy={onBuy} onSell={onSell} onPick={() => centre(i, true)} />
        ))}
      </div>
      {cur && rect && (
        <Suspense fallback={null}>
          <Spotlight
            id={cur.def.id}
            paused={!live}
            onReady={setReady}
            className={`sh-spot ${live ? 'on' : ''}`}
            style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
          />
        </Suspense>
      )}
      <button className="sh-arrow prev" onClick={() => go(-1)} disabled={active <= 0} aria-label="Objet précédent">‹</button>
      <button className="sh-arrow next" onClick={() => go(1)} disabled={active >= offers.length - 1} aria-label="Objet suivant">›</button>
      <div className="sh-dots" aria-hidden="true">
        {offers.map((o, i) => <i key={o.def.id} className={i === active ? 'on' : ''} />)}
      </div>
    </div>
  );
}

const STAGE_TONE: Record<LifestyleKind, string> = { home: 'home', car: 'car', luxury: 'luxury', trip: 'trip' };

function OfferCard({ o, centred, live, onBuy, onSell, onPick }: { o: Offer; centred: boolean; live: boolean; onBuy: (o: Offer) => void; onSell: (o: Offer) => void; onPick: () => void }) {
  const d = o.def;
  const { verb } = commandOf(o);
  const rented = d.kind === 'home' && d.price === 0 && d.monthly > 0;
  const soon = o.state === 'soon';
  return (
    <article className={`sh-card ${centred ? 'centred' : ''} ${o.state}`} aria-label={d.name} onClick={centred ? undefined : onPick}>
      <div className={`sh-stage ${STAGE_TONE[d.kind]} ${live ? 'live' : ''}`} data-stage>
        <Suspense fallback={<span className="sh-thumb loading" />}>
          <Thumb id={d.id} alt={soon ? `${d.name}, pas encore en vente` : d.name} className={`sh-thumb ${soon ? 'sil' : ''}`} />
        </Suspense>
        {o.state === 'owned' && <span className="sh-tag owned">{d.kind === 'home' ? 'Chez toi' : d.kind === 'trip' ? '' : 'À toi'}</span>}
        {soon && <span className="sh-tag soon">Disponible en {d.fromYear}</span>}
      </div>
      <div className="sh-body">
        <h3>{soon ? 'Bientôt…' : d.name}</h3>
        <p className="sh-blurb">{soon ? 'Un objet d’une autre époque. Personne ne l’a encore, toi peut-être le premier.' : d.blurb}</p>
        <div className="sh-price">
          {o.state === 'owned' && d.kind !== 'trip' ? (
            <>
              <span>{rented ? `${formatMoney(o.monthly)}/mois` : o.value > 0 ? formatMoney(o.value) : 'Sans frais'}</span>
              <small>{rented ? 'en location' : o.value > 0 ? 'sa valeur aujourd’hui' : 'déjà payé'}</small>
            </>
          ) : (
            <>
              <span>{rented ? `${formatMoney(o.monthly)}/mois` : d.price === 0 ? 'Sans frais' : formatMoney(o.price)}</span>
              {soon ? <small>prix d’aujourd’hui, à peu près</small> : o.monthly > 0 && !rented && <small>puis {formatMoney(o.monthly)} par mois</small>}
            </>
          )}
        </div>
        {!soon && (
          <ul className="sh-pills">
            {pillsOf(o).map((p) => <li key={p.label} className={p.tone}>{p.label}</li>)}
          </ul>
        )}
        <div className="sh-act">
          {o.state === 'owned' && (d.kind === 'home' ? (
            <span className="sh-owned">Tu y habites</span>
          ) : (
            <Btn flex onClick={() => onSell(o)} label={`Revendre ${d.name} ${formatMoney(o.resale)}`}>Revendre {formatMoney(o.resale)}</Btn>
          ))}
          {o.state === 'buy' && (
            <>
              <Btn kind="primary" flex onClick={() => onBuy(o)} label={`${verb} : ${d.name}`}>{verb}{o.need > 0 && o.need !== o.price ? ` · ${formatMoney(o.need)}` : ''}</Btn>
              {d.kind === 'home' && o.need < o.price * 1.07 - 1 && <small className="sh-note">{o.need < 0 ? `Tu récupères ${formatMoney(-o.need)} avec la revente de ton logement.` : 'Revente de ton logement déduite, frais de 7 % compris.'}</small>}
              {d.kind === 'car' && o.need < o.price && <small className="sh-note">Reprise de ta voiture déduite.</small>}
            </>
          )}
          {o.state === 'short' && (
            <div className="sh-short">
              <div className="k-between"><b>Il te manque {formatMoney(o.missing)}</b><span>{Math.floor(o.progress * 100)} %</span></div>
              <Bar pct={o.progress * 100} height={10} />
            </div>
          )}
          {soon && <span className="sh-owned soon">Il arrive en {d.fromYear}. Continue de grandir.</span>}
        </div>
      </div>
    </article>
  );
}
