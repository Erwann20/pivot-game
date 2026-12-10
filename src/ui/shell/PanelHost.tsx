// Shows the panel of the open tab: full screen between the time bar and the bottom bar on phones,
// a column on the right on large screens (440 px, up to 760 px when the panel asks with useWidePanel()).
import { Component, useEffect, useRef, type ReactNode } from 'react';
import { store, useStore } from '../../game/store';
import { Btn, Empty, IconBtn } from '../kit';
import { PANELS } from '../panels/registry';
import { TAB_LABELS } from './Nav';
import { PLUS_TITLES, PlusPanel } from './PlusPanel';

export const PANEL_W = 440;
export const PANEL_W_WIDE = 760;

/** panel width on large screens for a viewport width */
export function panelWidth(vw: number, wide: boolean): number {
  if (!wide) return Math.min(PANEL_W, vw - 120);
  return Math.round(Math.max(PANEL_W, Math.min(PANEL_W_WIDE, vw - 540)));
}

export function PanelHost({ phone }: { phone: boolean }) {
  const ui = useStore();
  const body = useRef<HTMLDivElement>(null);
  const tab = ui.tab;
  const sub = ui.sub;
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [tab, sub]);
  if (tab === 'bureau') return null;
  const isPlus = tab === 'plus';
  const entry = isPlus ? null : PANELS[tab];
  const title = isPlus ? (sub ? (PLUS_TITLES[sub] ?? 'Plus') : 'Plus') : (entry?.title ?? TAB_LABELS[tab]);
  const back = isPlus && sub ? () => store.open('plus') : null;
  return (
    <section className="g-panel" aria-label={title}>
      {entry ? (
        // management panels show their own title (and back button on sub-screens): only the close button here
        !phone && (
          <header className="g-panel-head" style={{ justifyContent: 'flex-end', paddingBottom: 0 }}>
            <IconBtn icon="close" label="Fermer le panneau" onClick={() => store.open('bureau')} />
          </header>
        )
      ) : (
        <header className="g-panel-head">
          {back && <IconBtn icon="back" label="Retour au menu" onClick={back} />}
          <h1>{title}</h1>
          {!phone && <IconBtn icon="close" label="Fermer le panneau" onClick={() => store.open('bureau')} />}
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
