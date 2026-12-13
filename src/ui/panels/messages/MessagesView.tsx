// The bell's screen (plus/notices): « À faire » (what waits for a decision or an action), the month's summary, then the
// feed of what happened. Engine side: systems/messages (levels, merged repeats, the summary, the list of things to do).
import type { Notice } from '../../../engine/core/types';
import { formatDay, formatHour } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { crisisById } from '../../../engine/systems/crises';
import { actNotices, todoList, type Todo } from '../../../engine/systems/messages';
import { openCrisisSheet } from '../crises/CrisisDialog';
import { store, useGame } from '../../../game/store';
import { act, Btn, Card, Chip, Empty, IconTile, Kicker, ListRow, plural, type IconName } from '../../kit';
import './messages.css';

const KIND_ICON: Record<Notice['kind'], IconName> = { team: 'equipe', product: 'produits', money: 'finances', world: 'globe' };
const KIND_LABEL: Record<Notice['kind'], string> = { team: 'Équipe', product: 'Produit', money: 'Argent', world: 'Monde' };
const TARGET_LABEL: Record<string, string> = { bureau: 'Voir le bureau', produits: 'Voir le produit', equipe: 'Voir l’équipe', finances: 'Voir les finances', marche: 'Voir le marché', moi: 'Voir ma fortune', actus: 'Lire l’actualité', plus: 'Voir', ambitions: 'Voir tes ambitions' };

function openNotice(n: Notice) {
  if (!n.read) store.dispatch({ type: 'world/readNotices', ids: [n.id] });
  // a crisis still waiting: its answers in a light panel, right here
  const crisis = n.target?.id?.startsWith('crise:') ? crisisById(store.get().game!, n.target.id.slice(6)) : undefined;
  if (crisis?.status === 'open') return openCrisisSheet(crisis.id);
  if (n.target) store.open(n.target.tab, n.target.id ?? null);
}

/** newest first by the time of their last update (a merged notice moves up) */
const byTime = (a: Notice, b: Notice) => b.day - a.day || b.hour - a.hour;

function when(n: Notice, today: number): string {
  return n.day === today ? formatHour(n.hour) : formatDay(n.day).split(' ').slice(1, 3).join(' ');
}

function linkLabel(n: Notice): string {
  return n.target?.id?.startsWith('crise:') ? 'Répondre' : TARGET_LABEL[n.target?.tab ?? ''] ?? 'Voir';
}

export function MessagesView() {
  const g = useGame();
  const today = g.clock.day;
  const todos = todoList(g, DATA);
  const acts = actNotices(g, todos);
  const actIds = new Set(acts.map((n) => n.id));
  const summary = g.notices.find((n) => n.key === 'summary');
  const feed = g.notices.filter((n) => !actIds.has(n.id) && n !== summary).sort(byTime).slice(0, 80);
  const unread = g.notices.filter((n) => !n.read).length;
  const groups: [string, Notice[]][] = [
    ['Aujourd’hui', feed.filter((n) => n.day === today)],
    ['Cette semaine', feed.filter((n) => n.day < today && today - n.day < 7)],
    ['Plus tôt', feed.filter((n) => today - n.day >= 7)],
  ];
  const waiting = todos.length + acts.length;
  return (
    <>
      <div className="k-between g-lead">
        <span className="k-muted">{waiting ? plural(waiting, 'chose à faire', 'choses à faire') : 'Rien ne t’attend'}{unread ? ` · ${plural(unread, 'non lue', 'non lues')}` : ''}</span>
        <Btn kind="plain" icon="check" disabled={!unread} onClick={() => act({ type: 'world/readNotices' })}>Tout marquer lu</Btn>
      </div>
      <Card className="m-todo">
        <Kicker>À faire</Kicker>
        {!waiting && <p className="k-muted m-calm">Rien ne t’attend pour l’instant. Les décisions et les choses à régler arriveront ici.</p>}
        {todos.map((t) => (
          <TodoRow key={t.key} todo={t} />
        ))}
        {acts.sort(byTime).map((n) => (
          <ListRow
            key={n.id}
            lead={<IconTile icon="alert" tone="warn" size={40} />}
            title={n.text}
            detail={<><span className="g-link">{linkLabel(n)}</span> · {when(n, today)}</>}
            trail={(n.count ?? 1) > 1 ? <Chip>×{n.count}</Chip> : undefined}
            unread={!n.read}
            chevron={false}
            onClick={() => openNotice(n)}
          />
        ))}
      </Card>
      {summary && <Summary n={summary} />}
      {!feed.length && !summary && (
        <Card>
          <Empty icon="cloche" title="Rien pour l’instant" text="Les nouvelles de ton équipe, de tes produits et de ton argent arriveront ici." />
        </Card>
      )}
      {groups.map(([title, items]) =>
        items.length ? (
          <Card key={title}>
            <Kicker>{title === 'Aujourd’hui' ? 'Fil d’infos · aujourd’hui' : title}</Kicker>
            {items.map((n) => (
              <ListRow
                key={n.id}
                lead={<IconTile icon={KIND_ICON[n.kind]} tone={n.kind === 'money' ? 'warn' : undefined} size={40} />}
                title={n.text}
                detail={
                  <>
                    {KIND_LABEL[n.kind]}
                    {n.target && <> · <span className="g-link">{linkLabel(n)}</span></>}
                  </>
                }
                trail={
                  <span className="m-trail">
                    {(n.count ?? 1) > 1 && <Chip>×{n.count}</Chip>}
                    {when(n, today)}
                  </span>
                }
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

function TodoRow({ todo }: { todo: Todo }) {
  return <ListRow lead={<IconTile icon="task" tone="warn" size={40} />} title={todo.text} onClick={() => store.open(todo.target.tab, todo.target.id ?? null)} />;
}

/** the month's summary: one line per subject */
function Summary({ n }: { n: Notice }) {
  return (
    <Card className="m-summary">
      <div className="k-between">
        <Kicker>Le mois dernier</Kicker>
        {!n.read && <Chip tone="accent">nouveau</Chip>}
      </div>
      <button className="m-summary-body" onClick={() => openNotice(n)}>
        <b>{n.text}</b>
        {(n.lines ?? []).map((l, i) => {
          const cut = l.indexOf(' : ');
          return cut > 0 && cut < 24 ? (
            <span key={i}>
              <em>{l.slice(0, cut)}</em>
              {l.slice(cut + 3)}
            </span>
          ) : (
            <span key={i}>{l}</span>
          );
        })}
      </button>
    </Card>
  );
}
