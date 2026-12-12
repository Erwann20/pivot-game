// The « plus » tab, section « Partie »: notifications, company journal, saves, settings (the pages are tabs at the top of
// the panel; the old menu that held the market, the news, the ambitions and the fortune is gone: they have their sections).
import { useState } from 'react';
import type { LogEntry } from '../../engine/core/types';
import { formatDate, formatMonth, monthIndex } from '../../engine/core/util';
import { store, useGame, useStore } from '../../game/store';
import { readPrefs, writePrefs } from '../../save/prefs';
import { act, Btn, Card, confirmDialog, Empty, IconTile, Kicker, ListRow, Switch, toast, type IconName } from '../kit';
import { SavesList } from '../start/SavesList';
import { MessagesView } from '../panels/messages/MessagesView';

export const PLUS_TITLES: Record<string, string> = { saves: 'Sauvegardes', settings: 'Paramètres', notices: 'Notifications', journal: 'Journal' };

export function PlusPanel({ sub }: { sub: string | null }) {
  switch (sub) {
    case 'notices':
      return <MessagesView />;
    case 'journal':
      return <Journal />;
    case 'saves':
      return <Saves />;
    case 'settings':
      return <Settings />;
    default:
      return <Saves />;
  }
}

// ——— notifications: « À faire », the month's summary and the feed (panels/messages) ———

// ——— journal ———

const LOG_ICON: Record<LogEntry['kind'], IconName> = { team: 'equipe', product: 'produits', money: 'finances', world: 'globe', milestone: 'flag' };

function Journal() {
  const g = useGame();
  const months = new Map<number, LogEntry[]>();
  for (let i = g.log.length - 1; i >= 0; i--) {
    const e = g.log[i];
    const m = monthIndex(e.day);
    if (!months.has(m)) months.set(m, []);
    months.get(m)!.push(e);
  }
  if (!g.log.length) {
    return (
      <Card>
        <Empty icon="journal" title="Le journal est vide" text={`Les grandes dates de ${g.company.name} s’écriront ici.`} />
      </Card>
    );
  }
  return (
    <>
      <p className="k-muted g-lead">L’histoire de {g.company.name}, des plus récentes aux plus anciennes.</p>
      {[...months.entries()].map(([m, entries]) => (
        <Card key={m}>
          <Kicker>{formatMonth(m)}</Kicker>
          {entries.map((e, i) => (
            <ListRow key={i} lead={<IconTile icon={LOG_ICON[e.kind]} tone={e.kind === 'milestone' ? 'ok' : undefined} />} title={e.text} trail={formatDate(e.day).split(' ').slice(0, 2).join(' ')} />
          ))}
        </Card>
      ))}
    </>
  );
}

// ——— saves and settings ———

function Saves() {
  const ui = useStore();
  const [n, setN] = useState(0);
  return (
    <>
      <Btn
        kind="primary"
        icon="save"
        onClick={() => {
          store.save();
          setN(n + 1);
          toast(store.get().saveFailed ? 'Impossible de sauvegarder sur cet appareil.' : 'Partie sauvegardée.', store.get().saveFailed ? 'bad' : 'ok');
        }}
      >
        Sauvegarder maintenant
      </Btn>
      <SavesList key={n} currentSlot={ui.slot} />
    </>
  );
}

function Settings() {
  const g = useGame();
  const ui = useStore();
  const [prefs, setPrefs] = useState(readPrefs);
  const quit = async () => {
    const yes = await confirmDialog({ title: 'Revenir à l’écran titre ?', body: 'Ta partie est sauvegardée, tu pourras la reprendre avec « Continuer ».', ok: 'Revenir au titre' });
    if (yes) store.quit();
  };
  return (
    <>
      <Card>
        <Kicker>Temps</Kicker>
        <Switch
          label="Pause automatique"
          detail="Le temps s’arrête quand une décision t’attend, puis repart une fois ton choix fait."
          on={g.settings.autoPause}
          onChange={(v) => act({ type: 'world/setAutoPause', on: v })}
        />
        <p className="k-muted">Raccourcis au clavier : espace pour la pause, 1, 2 et 3 pour la vitesse, Échap pour fermer.</p>
      </Card>
      <Card>
        <Kicker>Aide</Kicker>
        <Switch
          label="Aide et explications"
          detail="Les bulles du premier jour, et une aide courte la première fois que tu ouvres un écran. La rallumer remontre tout."
          on={prefs.tips}
          onChange={(v) => {
            const next = writePrefs({ tips: v, tipsDone: v && ui.slot ? { ...prefs.tipsDone, [ui.slot]: [] } : prefs.tipsDone, helpSeen: v ? [] : prefs.helpSeen });
            setPrefs(next);
            store.select(store.get().selected);
          }}
        />
      </Card>
      <Card>
        <Kicker>Partie</Kicker>
        <ListRow title={g.company.name} detail={`Commencée le ${formatDate(g.company.foundedDay)} · difficulté ${g.difficulty === 'hard' ? 'Difficile' : 'Normal'}`} />
        <Btn icon="exit" onClick={quit}>Revenir à l’écran titre</Btn>
      </Card>
    </>
  );
}
