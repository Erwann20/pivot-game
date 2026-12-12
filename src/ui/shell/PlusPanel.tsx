// The « plus » tab, section « Partie »: notifications, company journal, saves, settings (the pages are tabs at the top of
// the panel; the old menu that held the market, the news, the ambitions and the fortune is gone: they have their sections).
import { useState } from 'react';
import type { LogEntry, Notice } from '../../engine/core/types';
import { formatDate, formatDay, formatHour, formatMonth, monthIndex } from '../../engine/core/util';
import { store, useGame, useStore } from '../../game/store';
import { readPrefs, writePrefs } from '../../save/prefs';
import { act, Btn, Card, confirmDialog, Empty, IconTile, Kicker, ListRow, plural, Switch, toast, type IconName } from '../kit';
import { SavesList } from '../start/SavesList';

export const PLUS_TITLES: Record<string, string> = { saves: 'Sauvegardes', settings: 'Paramètres', notices: 'Notifications', journal: 'Journal' };

export function PlusPanel({ sub }: { sub: string | null }) {
  switch (sub) {
    case 'notices':
      return <Notices />;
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

// ——— notifications ———

const KIND_ICON: Record<Notice['kind'], IconName> = { team: 'equipe', product: 'produits', money: 'finances', world: 'globe' };
const KIND_LABEL: Record<Notice['kind'], string> = { team: 'Équipe', product: 'Produit', money: 'Argent', world: 'Monde' };
const TARGET_LABEL: Record<string, string> = { bureau: 'Voir le bureau', produits: 'Voir le produit', equipe: 'Voir l’équipe', finances: 'Voir l’argent', marche: 'Voir le marché', moi: 'Voir ma fortune', actus: 'Lire l’actualité', plus: 'Voir', ambitions: 'Voir tes ambitions' };

function openNotice(n: Notice) {
  if (!n.read) store.dispatch({ type: 'world/readNotices', ids: [n.id] });
  if (n.target) store.open(n.target.tab, n.target.id ?? null);
}

function Notices() {
  const g = useGame();
  const today = g.clock.day;
  const list = g.notices.slice(0, 80);
  const unread = g.notices.filter((n) => !n.read).length;
  const groups: [string, Notice[]][] = [
    ['Aujourd’hui', list.filter((n) => n.day === today)],
    ['Cette semaine', list.filter((n) => n.day < today && today - n.day < 7)],
    ['Plus tôt', list.filter((n) => today - n.day >= 7)],
  ];
  return (
    <>
      <div className="k-between g-lead">
        <span className="k-muted">{unread ? plural(unread, 'notification non lue', 'notifications non lues') : 'Tout est lu'}</span>
        <Btn kind="plain" icon="check" disabled={!unread} onClick={() => act({ type: 'world/readNotices' })}>Tout marquer lu</Btn>
      </div>
      {!list.length && (
        <Card>
          <Empty icon="cloche" title="Rien pour l’instant" text="Les nouvelles de ton équipe, de tes produits et de ton argent arriveront ici." />
        </Card>
      )}
      {groups.map(([title, items]) =>
        items.length ? (
          <Card key={title}>
            <div className="k-between">
              <Kicker>{title}</Kicker>
            </div>
            {items.map((n) => (
              <ListRow
                key={n.id}
                lead={<IconTile icon={KIND_ICON[n.kind]} tone={n.kind === 'money' ? 'warn' : undefined} />}
                title={n.text}
                detail={
                  <>
                    {KIND_LABEL[n.kind]}
                    {n.target && <> · <span className="g-link">{n.target.id?.startsWith('crise:') ? 'Voir la crise' : (TARGET_LABEL[n.target.tab] ?? 'Voir')}</span></>}
                  </>
                }
                trail={n.day === today ? formatHour(n.hour) : formatDay(n.day).split(' ').slice(0, 2).join(' ')}
                unread={!n.read}
                chevron={false}
                onClick={() => openNotice(n)}
              />
            ))}
          </Card>
        ) : null,
      )}
    </>
  );
}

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
