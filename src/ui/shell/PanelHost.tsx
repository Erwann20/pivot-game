// Shows the panel of the open screen: full screen between the time bar and the bottom bar on phones, a column on the
// right on large screens (440 px, up to 760 px when the panel asks with useWidePanel(); the whole width beside the rail
// when it shows a list and a sheet side by side, useSplitPanel()). On top, the pages of the section as tabs.
import { Component, useEffect, useRef, type ReactNode } from 'react';
import { store, useStore } from '../../game/store';
import { Btn, Empty, IconBtn } from '../kit';
import { PANELS } from '../panels/registry';
import { TAB_LABELS } from './Nav';
import { PLUS_TITLES, PlusPanel } from './PlusPanel';
import { ownerPage, pageOf, sectionOf } from './sections';

export const PANEL_W = 440;
export const PANEL_W_WIDE = 760;

/** panel width on large screens for a viewport width */
export function panelWidth(vw: number, wide: boolean): number {
  if (!wide) return Math.min(PANEL_W, vw - 120);
  return Math.round(Math.max(PANEL_W, Math.min(PANEL_W_WIDE, vw - 540)));
}

/** the pages of the open section, as tabs (on its pages; on a sheet too when the list stays beside it) */
export function SectionTabs({ phone }: { phone: boolean }) {
  const ui = useStore();
  const sec = sectionOf(ui.tab);
  const page = pageOf(ui.tab, ui.sub);
  const split = !phone && ui.panelSplit > 0;
  if (!sec || sec.pages.length < 2 || (!page && !split)) return null;
  const owner = page ?? ownerPage(ui.tab, ui.sub);
  return (
    <div className="g-tabs" role="tablist" aria-label={sec.label}>
      {sec.pages.map((p) => {
        const on = owner?.id === p.id;
        return (
          <button key={p.id} role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => store.open(p.tab, p.sub)} data-page={p.id}>
            {p.label}
          </button>
        );
      })}
    </div>
  );
}

export function PanelHost({ phone }: { phone: boolean }) {
  const ui = useStore();
  const body = useRef<HTMLDivElement>(null);
  const tab = ui.tab;
  const sub = ui.sub;
  useEffect(() => {
    // a sheet opened beside its list keeps the list where it was
    if (!(ui.panelSplit > 0 && !phone)) body.current?.scrollTo({ top: 0 });
  }, [tab, sub]);
  if (tab === 'bureau') return null;
  const isPlus = tab === 'plus';
  const entry = isPlus ? null : PANELS[tab];
  const title = isPlus ? (sub ? (PLUS_TITLES[sub] ?? 'Partie') : 'Partie') : (entry?.title ?? TAB_LABELS[tab]);
  const close = <IconBtn icon="close" label="Fermer le panneau" onClick={() => store.open('bureau')} />;
  return (
    <section className={`g-panel ${!phone && ui.panelSplit > 0 ? 'split' : ''}`} aria-label={title}>
      <header className="g-panel-head g-panel-nav">
        <SectionTabs phone={phone} />
        {!phone && close}
      </header>
      {isPlus && (
        <header className="g-panel-head">
          <h1>{title}</h1>
        </header>
      )}
      <div className="g-panel-body" ref={body}>
        <PanelBoundary key={tab}>
          {isPlus ? <PlusPanel sub={sub} /> : entry ? <entry.Component /> : <Empty title="Bientôt" text="Cet écran arrive dans une prochaine version." />}
        </PanelBoundary>
      </div>
    </section>
  );
}

/** a panel that crashes shows a message instead of taking the whole game down */
class PanelBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.warn('Panel error', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="k-card">
        <Empty icon="alert" title="Cet écran a rencontré un problème" text="Ta partie continue. Reviens au bureau puis rouvre l’écran." action={<Btn onClick={() => { this.setState({ error: null }); store.open('bureau'); }}>Revenir au bureau</Btn>} />
      </div>
    );
  }
}
