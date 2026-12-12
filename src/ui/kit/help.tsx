// Explanations at the right place: a short help at the top of a screen the first time it opens (ScreenHelp), and a « ? »
// next to a word that explains the concept in a few lines (Concept, texts in glossary.ts).
import { useRef, useState, type ReactNode } from 'react';
import { helpRead, markHelp } from '../../save/prefs';
import { GLOSSARY, type ConceptId } from './glossary';
import { Icon } from './icons';
import { Popover } from './menu';

/** « ? » button: opens the explanation of a concept */
export function Concept({ id, label }: { id: ConceptId; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const c = GLOSSARY[id];
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="k-concept"
        aria-label={label ?? `Qu’est-ce que « ${c.title} » ?`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        ?
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} label={c.title} width={320}>
          <div className="k-concept-body">
            <b>{c.title}</b>
            <p>{c.text}</p>
          </div>
        </Popover>
      )}
    </>
  );
}

/** a short help shown at the top of a screen until the player has read it (once per device; « Paramètres › Aide »
 *  shows them again) */
export function ScreenHelp({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [read, setRead] = useState(() => typeof localStorage === 'undefined' || helpRead(id));
  if (read) return null;
  return (
    <section className="k-help" aria-label={`Aide : ${title}`}>
      <span className="k-help-icon" aria-hidden="true">
        <Icon name="info" size={20} />
      </span>
      <div className="k-help-text">
        <b>{title}</b>
        <span>{children}</span>
      </div>
      <button
        type="button"
        className="k-btn plain"
        onClick={() => {
          markHelp(id);
          setRead(true);
        }}
      >
        Compris
      </button>
    </section>
  );
}
