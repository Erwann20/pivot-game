// The game screen: the 3D office fills the screen, the interface sits on top of it
// (time bar, navigation, panels, the selected person's card, decisions, bankruptcy, first-day help).
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Id } from '../../engine/core/types';
import { store, useStore } from '../../game/store';
import OfficeScene from '../../scene/OfficeScene';
import { Menu, openSheet, SheetHost, toast, Toaster, useIsPhone } from '../kit';
import { quickPostMenu } from '../panels/team/TeamList';
import { CommandPalette } from './CommandPalette';
import { EndScreens } from './EndScreens';
import { CrisisBanner, CrisisDialog } from '../panels/crises/CrisisDialog';
import { EventDialog } from './EventDialog';
import { FirstDay } from './FirstDay';
import { Nav } from './Nav';
import { PanelHost, panelWidth } from './PanelHost';
import { PersonCard } from './PersonCard';
import { TeamDialogHost } from '../panels/team/TeamDialogs';
import { TimeBar } from './TimeBar';
import { DecorButton, DecorEditor } from '../panels/decor/DecorEditor';
import './shell.css';

const CARD_W = 360;

/** height of an element, kept up to date */
function useHeight<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [h, setH] = useState(0);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    ro.current?.disconnect();
    if (!el) {
      setH(0);
      return;
    }
    ro.current = new ResizeObserver(() => setH(Math.round(el.getBoundingClientRect().height)));
    ro.current.observe(el);
    setH(Math.round(el.getBoundingClientRect().height));
  }, []);
  return [ref, h];
}

function useViewportWidth(): number {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

export default function GameScreen() {
  const ui = useStore();
  const g = ui.game!;
  const phone = useIsPhone();
  const vw = useViewportWidth();
  const [hudRef, hudH] = useHeight<HTMLElement>();
  const [sheetRef, sheetH] = useHeight<HTMLElement>();
  const [decorRef, decorH] = useHeight<HTMLElement>();
  const panelOpen = ui.tab !== 'bureau';
  // edit mode of the office (identity system, decoration): bureau with sub `decor`
  const decorating = ui.tab === 'bureau' && ui.sub === 'decor' && g.status === 'playing';
  const hasCard = ui.tab === 'bureau' && !decorating && !!ui.selected && (g.people.some((p) => p.id === ui.selected) || g.candidates.some((c) => c.id === ui.selected));
  const split = !phone && panelOpen && ui.panelSplit > 0;
  const pw = split ? Math.max(0, vw - 120) : panelWidth(vw, ui.panelWide > 0);

  const inset = phone
    ? { right: 0, bottom: decorating ? decorH : hasCard && !panelOpen ? sheetH : 0 }
    : { right: panelOpen ? pw + 24 : hasCard || decorating ? CARD_W + 24 : 0, bottom: 0 };

  const onSelect = useCallback((id: Id | null) => {
    if (id && store.get().tab !== 'bureau') store.open('bureau');
    store.select(id);
  }, []);

  // keyboard: space pauses, 1-3 set the speed, Escape closes the card or the panel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const s = store.get();
      if (!s.game || s.game.event || s.game.crises?.focus || s.game.status !== 'playing') return;
      if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault();
        store.togglePause();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        store.setSpeed(Number(e.key) as 1 | 2 | 3);
      } else if (e.key === 'Escape') {
        if (s.selected) store.select(null);
        else if (s.tab !== 'bureau') store.open('bureau');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (ui.saveFailed) toast('Sauvegarde impossible : la mémoire de cet appareil est pleine.', 'bad');
  }, [ui.saveFailed]);

  const vars = {
    '--hud-h': `${hudH}px`,
    '--panel-w': `${pw}px`,
    '--card-w': `${CARD_W}px`,
    '--toast-lift': phone ? '96px' : '16px',
  } as React.CSSProperties;

  return (
    <div className={`g-root ${phone ? 'phone' : 'wide'} ${panelOpen ? 'has-panel' : ''} ${hasCard ? 'has-card' : ''} ${split ? 'split' : ''}`} style={vars}>
      <div className="g-scene">
        <SceneBoundary>
          <OfficeScene
            selected={ui.selected}
            onSelect={onSelect}
            inset={inset}
            onRecruit={() => openSheet('Recruter', (close) => <Menu groups={quickPostMenu(store.get().game!)} onDone={close} />, { width: 320 })}
            onCandidate={(id) => store.open('equipe', `candidate:${id}`)}
            active={!(phone && panelOpen) && !split}
          />
        </SceneBoundary>
      </div>
      {(phone || split) && panelOpen && <div className="g-cover" aria-hidden="true" />}
      <TimeBar ref={hudRef} phone={phone} />
      <Nav phone={phone} />
      <main className="g-main">
        <PanelHost phone={phone} />
        <TeamDialogHost />
      </main>
      {hasCard && !panelOpen && <PersonCard ref={sheetRef} phone={phone} />}
      {decorating && <DecorEditor ref={decorRef} phone={phone} />}
      {!panelOpen && !hasCard && !decorating && g.status === 'playing' && <DecorButton phone={phone} />}
      {!decorating && <FirstDay phone={phone} />}
      <EventDialog />
      <CrisisDialog phone={phone} />
      <CrisisBanner phone={phone} hidden={panelOpen || hasCard || decorating} />
      <EndScreens />
      <SheetHost />
      {!phone && <CommandPalette />}
      <Toaster />
    </div>
  );
}

/** without WebGL (or if the 3D fails) the interface stays usable over the plain background */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.warn('3D office unavailable', error);
  }
  render() {
    return this.state.failed ? <div className="g-scene-off">Le bureau en 3D ne peut pas s’afficher sur cet appareil.</div> : this.props.children;
  }
}
