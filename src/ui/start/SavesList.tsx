// The saves on this device: load or delete. Used on the start screens and in the game (Plus › Sauvegardes).
import { useState } from 'react';
import { formatDay, formatMoney } from '../../engine/core/util';
import { START_DAY } from '../../engine/game';
import { store } from '../../game/store';
import { deleteSave, listSaves, type SaveMeta } from '../../save/storage';
import { Btn, Chip, colorFor, confirmDialog, Empty, plural, Tile, toast } from '../kit';

/** « aujourd’hui à 14 h 32 », « hier à 9 h 05 », « le 28 novembre à 21 h 10 » */
export function savedWhen(t: number): string {
  const d = new Date(t);
  const now = new Date();
  const time = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(d, now)) return `aujourd’hui à ${time}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return `hier à ${time}`;
  const date = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  return `le ${date} à ${time}`;
}

export function SavesList({ currentSlot }: { currentSlot?: string | null }) {
  const [saves, setSaves] = useState<SaveMeta[]>(() => listSaves());

  const remove = async (s: SaveMeta) => {
    const yes = await confirmDialog({ title: `Supprimer ${s.company} ?`, body: 'La partie sera effacée de cet appareil. Impossible de revenir en arrière.', ok: 'Supprimer', danger: true });
    if (!yes) return;
    deleteSave(s.slot);
    setSaves(listSaves());
    toast(`${s.company} a été supprimée.`);
  };

  const load = (s: SaveMeta) => {
    if (!store.load(s.slot)) {
      toast('Impossible de lire cette sauvegarde.', 'bad');
      setSaves(listSaves());
    }
  };

  if (!saves.length) {
    return (
      <div className="k-card">
        <Empty icon="save" title="Aucune partie sauvegardée" text="Tes parties apparaîtront ici. Le jeu sauvegarde tout seul à la fin de chaque journée." />
      </div>
    );
  }

  return (
    <div className="s-saves">
      {saves.map((s) => {
        const current = s.slot === currentSlot;
        return (
          <article key={s.slot} className={`k-card s-save ${current ? 'current' : ''}`}>
            <div className="k-row">
              <Tile letter={s.company.slice(0, 1).toUpperCase()} color={colorFor(s.company)} />
              <div className="s-save-head">
                <div className="k-row s-save-title">
                  <b>{s.company}</b>
                  {current && <Chip>Partie en cours</Chip>}
                  {s.status === 'bankrupt' && <Chip tone="warn">Faillite</Chip>}
                  {s.status === 'over' && <Chip tone="bad">Terminée</Chip>}
                  {s.status === 'sold' && <Chip tone="accent">Société vendue</Chip>}
                </div>
                <span className="k-muted">
                  {formatDay(s.day)} · jour {s.day - START_DAY + 1}
                </span>
              </div>
            </div>
            <dl className="s-save-stats">
              <div><dt>Fortune</dt><dd>{formatMoney(s.fortune)}</dd></div>
              <div><dt>Société</dt><dd>{s.headcount ? plural(s.headcount, 'personne', 'personnes') : '—'}</dd></div>
              <div><dt>Difficulté</dt><dd>{s.difficulty === 'hard' ? 'Difficile' : 'Normal'}</dd></div>
            </dl>
            <span className="k-muted">Sauvegardée {savedWhen(s.savedAt)} · {s.founder}</span>
            {!current && (
              <div className="k-row">
                <Btn kind="primary" flex onClick={() => load(s)}>Charger</Btn>
                <Btn kind="danger" icon="trash" onClick={() => remove(s)} label={`Supprimer ${s.company}`}>Supprimer</Btn>
              </div>
            )}
          </article>
        );
      })}
      <p className="s-foot">Le jeu sauvegarde tout seul à la fin de chaque journée, sur cet appareil.</p>
    </div>
  );
}
