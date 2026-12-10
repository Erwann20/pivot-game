// First-day help: a welcome card, then short bubbles pointing at the next thing to do
// (create the first product, put the founder to work on it, start the clock). Progress is kept per save slot.
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { formatDate, formatMoney, FOUNDER_ID } from '../../engine/core/util';
import { store, useStore } from '../../game/store';
import { markTip, readPrefs, tipsSeen } from '../../save/prefs';
import { Btn, IconBtn, Kicker } from '../kit';

type Step = 'welcome' | 'product' | 'assign' | 'play';

function dismissAll(slot: string) {
  for (const s of ['welcome', 'product', 'assign', 'play']) markTip(slot, s);
  store.select(store.get().selected); // re-render
}

export function FirstDay({ phone }: { phone: boolean }) {
  const ui = useStore();
  const g = ui.game!;
  const slot = ui.slot;
  if (!slot || !readPrefs().tips || g.status !== 'playing' || g.event) return null;
  const seen = tipsSeen(slot);
  const founder = g.people.find((p) => p.id === FOUNDER_ID || p.founder);
  const onOffice = ui.tab === 'bureau' && !ui.selected;
  let step: Step | null = null;
  if (!seen.includes('welcome')) step = onOffice ? 'welcome' : null;
  else if (!g.products.length) step = onOffice && !seen.includes('product') ? 'product' : null;
  else if (founder && !founder.task) step = onOffice && !seen.includes('assign') ? 'assign' : null;
  else if (!seen.includes('play')) {
    if (ui.speed > 0) markTip(slot, 'play');
    else if (ui.tab === 'bureau' || !phone) step = 'play';
  }
  if (!step) return null;

  const done = (s: Step) => {
    markTip(slot, s);
    store.select(store.get().selected);
  };

  if (step === 'welcome') {
    return (
      <section className={`g-welcome ${phone ? 'phone' : ''}`} aria-label="Bienvenue">
        <Kicker>{formatDate(g.clock.day)}</Kicker>
        <h2>Voilà ton garage, à toi de jouer</h2>
        <ol>
          <li><b>Choisis ton premier produit.</b> Un site que tu peux construire seul.</li>
          <li><b>Construis-le jour après jour.</b> Le temps avance, tu peux le mettre en pause.</li>
          <li><b>Surveille ta trésorerie.</b> {formatMoney(g.company.cash)} en caisse, aucun revenu pour l’instant.</li>
        </ol>
        <div className="k-row">
          <Btn kind="primary" flex icon="produits" onClick={() => { done('welcome'); store.open('produits', 'new'); }}>Choisir mon premier produit</Btn>
          <Btn onClick={() => done('welcome')}>Plus tard</Btn>
        </div>
      </section>
    );
  }
  if (step === 'product') {
    return (
      <Bubble anchor='[data-nav="produits"]' place={phone ? 'above' : 'right'} onClose={() => dismissAll(slot)}>
        <b>Commence par ton premier produit</b>
        <span>Choisis son type, sa technique et ses premières fonctionnalités.</span>
        <Btn kind="primary" onClick={() => store.open('produits', 'new')}>Créer mon produit</Btn>
      </Bubble>
    );
  }
  if (step === 'assign') {
    return (
      <Bubble anchor='[data-nav="equipe"]' place={phone ? 'above' : 'right'} onClose={() => dismissAll(slot)}>
        <b>Ton produit attend</b>
        <span>Mets-toi au travail dessus : choisis ta tâche.</span>
        <Btn kind="primary" onClick={() => store.open('equipe', `task:${founder!.id}`)}>Choisir ma tâche</Btn>
      </Bubble>
    );
  }
  return (
    <Bubble anchor='[data-anchor="speed"]' place="below" onClose={() => dismissAll(slot)}>
      <b>Lance le temps</b>
      <span>Les journées défilent et ton produit avance. Tu peux faire pause à tout moment.</span>
      <Btn kind="primary" icon="play" onClick={() => { done('play'); store.setSpeed(1); }}>Lancer à vitesse ×1</Btn>
    </Bubble>
  );
}

/** a help bubble pointing at a visible element of the interface */
function Bubble({ anchor, place, onClose, children }: { anchor: string; place: 'above' | 'below' | 'right'; onClose: () => void; children: ReactNode }) {
  const [pos, setPos] = useState<{ style: React.CSSProperties; arrow: React.CSSProperties } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = [...document.querySelectorAll<HTMLElement>(anchor)].find((e) => e.getBoundingClientRect().width > 0);
      if (!el) return setPos(null);
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(300, vw - 24);
      const cx = r.left + r.width / 2;
      if (place === 'right') {
        const top = Math.max(12, Math.min(vh - 200, r.top + r.height / 2 - 60));
        setPos({ style: { left: r.right + 14, top, width: w }, arrow: { left: -7, top: r.top + r.height / 2 - top - 7 } });
      } else {
        const left = Math.max(12, Math.min(vw - w - 12, cx - w / 2));
        const arrow = { left: Math.max(16, Math.min(w - 30, cx - left - 7)) };
        setPos(place === 'above' ? { style: { left, bottom: vh - r.top + 14, width: w }, arrow: { ...arrow, bottom: -7 } } : { style: { left, top: r.bottom + 14, width: w }, arrow: { ...arrow, top: -7 } });
      }
    };
    measure();
    window.addEventListener('resize', measure);
    const t = setInterval(measure, 500);
    return () => {
      window.removeEventListener('resize', measure);
      clearInterval(t);
    };
  }, [anchor, place]);
  if (!pos) return null;
  return (
    <div className="g-bubble" style={pos.style} role="note">
      <i className="g-bubble-arrow" style={pos.arrow} aria-hidden="true" />
      <div className="g-bubble-close">
        <IconBtn icon="close" kind="soft" label="Masquer l’aide" onClick={onClose} />
      </div>
      {children}
    </div>
  );
}
