// Panel « actus »: the dated news feed, grouped by month, with what each piece of news changes in the game.
import { useState, type ReactNode } from 'react';
import type { GameState, NewsItem } from '../../engine/core/types';
import { dayToDate, formatDate, monthIndex } from '../../engine/core/util';
import { useStore } from '../../game/store';
import { Chip } from '../kit';
import { brandOf } from '../../engine/systems/identity/brand';
import { LogoMark } from './brand/Logo';
import { NEWS_TAG_LABEL } from './common/labels';
import { monthTitle } from './common/time';
import { Empty, Header, Pills, Screen, Section } from './common/ui';

type Filter = 'all' | NewsItem['tag'];

/** identity system: the logo of the player's product (or company) a piece of news is about */
function newsLogo(g: GameState, n: NewsItem): ReactNode {
  const text = `${n.title} ${n.body}`;
  const p = g.products.filter((x) => x.name.length > 2 && text.includes(x.name)).sort((a, b) => b.name.length - a.name.length)[0];
  const b = p ? brandOf(g, p.id) : n.tag === 'company' || text.includes(g.company.name) ? brandOf(g, 'company') : null;
  return b ? <LogoMark spec={b.logo} size={24} /> : null;
}
const TAGS: NewsItem['tag'][] = ['tech', 'market', 'economy', 'competitor', 'company'];

export function NewsView({ g, top }: { g: GameState; top?: ReactNode }) {
  const [filter, setFilter] = useState<Filter>('all');
  const present = TAGS.filter((t) => g.news.some((n) => n.tag === t));
  const items = [...g.news].filter((n) => filter === 'all' || n.tag === filter).sort((a, b) => b.day - a.day);
  const groups: { month: number; items: NewsItem[] }[] = [];
  for (const n of items) {
    const m = monthIndex(n.day);
    const last = groups[groups.length - 1];
    if (last && last.month === m) last.items.push(n);
    else groups.push({ month: m, items: [n] });
  }
  return (
    <Screen>
      <Header title="Actualités" sub={g.news.length ? `${g.news.length} nouvelle${g.news.length > 1 ? 's' : ''} depuis le début` : undefined} />
      {top}
      {present.length > 1 && <Pills label="Filtrer" options={[{ id: 'all' as Filter, label: 'Tout' }, ...present.map((t) => ({ id: t as Filter, label: NEWS_TAG_LABEL[t] }))]} value={filter} onChange={setFilter} />}
      {!g.news.length && (
        <Section>
          <Empty>Rien de neuf pour l’instant. Les nouvelles du monde, de la tech et de tes concurrents arriveront ici au fil des jours.</Empty>
        </Section>
      )}
      {groups.map((grp) => (
        <Section key={grp.month} title={monthTitle(grp.month)}>
          <div className="pn-list">
            {grp.items.map((n) => (
              <article key={n.id} className="pn-col" style={{ gap: 6, padding: '10px 0' }}>
                <div className="k-between">
                  <time className="pn-tag" dateTime={dayToDate(n.day).toISOString().slice(0, 10)}>{formatDate(n.day)}</time>
                  <Chip tone={n.tag === 'company' ? 'ok' : undefined}>{NEWS_TAG_LABEL[n.tag]}</Chip>
                </div>
                <h2 className="pn-name" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{newsLogo(g, n)}<span>{n.title}</span></h2>
                <p className="pn-text">{n.body}</p>
                {n.effect && <p className="pn-news-effect">Effet : {n.effect}</p>}
              </article>
            ))}
          </div>
        </Section>
      ))}
    </Screen>
  );
}

export default function NewsPanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <NewsView g={ui.game} />;
}
