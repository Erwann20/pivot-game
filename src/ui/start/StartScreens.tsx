// Screens shown when no game runs: title, new game (4 steps), saves, settings.
import { useState } from 'react';
import { formatMoney, formatMonth, monthIndex } from '../../engine/core/util';
import type { Look } from '../../engine/core/types';
import { store, useStore } from '../../game/store';
import { readPrefs, writePrefs } from '../../save/prefs';
import { deleteAllSaves, lastSave } from '../../save/storage';
import { Avatar, Card, colorFor, confirmDialog, Icon, IconBtn, Switch, Tile, toast } from '../kit';
import NewGame from './NewGame';
import { SavesList } from './SavesList';
import './start.css';

export default function StartScreens() {
  const ui = useStore();
  switch (ui.start) {
    case 'new':
      return <NewGame onBack={() => store.showStart('title')} />;
    case 'saves':
      return (
        <StartPage title="Parties sauvegardées" subtitle="Sur cet appareil" onBack={() => store.showStart('title')}>
          <SavesList />
        </StartPage>
      );
    case 'settings':
      return <StartSettings />;
    default:
      return <Title />;
  }
}

/** a start screen with a back button and a title, its content scrolling */
export function StartPage({ title, subtitle, onBack, children, footer }: { title: string; subtitle?: string; onBack: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="s-screen">
      <div className="s-scroll">
        <div className="s-col">
          <header className="s-head">
            <IconBtn icon="back" label="Retour" onClick={onBack} />
            <div>
              <h1>{title}</h1>
              {subtitle && <span>{subtitle}</span>}
            </div>
          </header>
          {children}
        </div>
      </div>
      {footer && (
        <div className="s-footer">
          <div className="s-col">{footer}</div>
        </div>
      )}
    </div>
  );
}

const CAST: Look[] = [
  { skin: '#c48a5c', hair: '#231a17', hairKind: 'beard', outfit: 'shirt', top: '#e8872e', pants: '#3d3a4a', shoes: '#3f6fe0', glasses: true },
  { skin: '#f6cfae', hair: '#5a3a22', hairKind: 'short', outfit: 'hoodie', top: '#3f6fe0', pants: '#3b4566', shoes: '#e8667a' },
  { skin: '#f9d9c0', hair: '#c8472b', hairKind: 'long', outfit: 'tee', top: '#2fa67f', pants: '#4a3f6b', shoes: '#ffcf4a' },
];

function Title() {
  const last = lastSave();
  return (
    <div className="s-screen s-title">
      <div className="s-scroll">
        <div className="s-col s-title-col">
          <div className="s-brand">
            <span className="s-logo" aria-hidden="true"><Icon name="logo" size={40} stroke={3} /></span>
            <h1>Pivot</h1>
          </div>
          <p className="s-tagline">Un garage, l’an 2000, une idée. Jusqu’où ira ta fortune ?</p>
          <div className="s-cast" aria-hidden="true">
            {CAST.map((l, i) => (
              <span key={i} className={`s-cast-${i}`}>
                <Avatar look={l} size={i === 1 ? 148 : 112} bg={i === 1 ? '#fffbf5' : '#fff3e6'} round={0.5} />
              </span>
            ))}
          </div>
          <div className="s-actions">
            <button className="k-btn primary s-big" onClick={() => store.showStart('new')}>Nouvelle partie</button>
            {last && (
              <button className="s-continue" onClick={() => !store.load(last.slot) && toast('Impossible de lire cette sauvegarde.', 'bad')}>
                <Tile letter={last.company.slice(0, 1).toUpperCase()} color={colorFor(last.company)} />
                <span className="k-listrow-text">
                  <b>Continuer</b>
                  <span>
                    {last.company} · {formatMonth(monthIndex(last.day))} · fortune {formatMoney(last.fortune)}
                  </span>
                </span>
                <Icon name="next" size={22} className="s-accent" />
              </button>
            )}
            <div className="s-duo">
              <button className="k-btn plain" onClick={() => store.showStart('saves')}><Icon name="folder" size={20} />Charger une partie</button>
              <button className="k-btn plain" onClick={() => store.showStart('settings')}><Icon name="settings" size={20} />Paramètres</button>
            </div>
            <p className="s-foot">Le jeu sauvegarde tout seul à la fin de chaque journée.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function StartSettings() {
  const [prefs, setPrefs] = useState(readPrefs);
  const set = (patch: Partial<typeof prefs>) => setPrefs(writePrefs(patch));
  const wipe = async () => {
    const yes = await confirmDialog({ title: 'Effacer toutes les parties ?', body: 'Toutes les sauvegardes de cet appareil seront supprimées. Impossible de revenir en arrière.', ok: 'Tout effacer', danger: true });
    if (!yes) return;
    deleteAllSaves();
    toast('Toutes les parties ont été effacées.');
  };
  return (
    <StartPage title="Paramètres" subtitle="Pour les prochaines parties" onBack={() => store.showStart('title')}>
      <Card>
        <span className="k-kicker">Jeu</span>
        <Switch label="Pause automatique" detail="Le temps s’arrête quand une décision t’attend." on={prefs.autoPause} onChange={(v) => set({ autoPause: v })} />
        <Switch label="Aide du premier jour" detail="Quelques bulles pour guider tes premiers pas." on={prefs.tips} onChange={(v) => set({ tips: v })} />
      </Card>
      <Card>
        <span className="k-kicker">Sauvegardes</span>
        <p className="k-muted s-text">Les parties sont gardées dans ce navigateur, sur cet appareil.</p>
        <button className="k-btn danger" onClick={wipe}><Icon name="trash" size={20} />Effacer toutes les parties</button>
      </Card>
      <p className="s-foot">Pivot · version 0.0.1</p>
    </StartPage>
  );
}
