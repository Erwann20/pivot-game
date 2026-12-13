// The context handed to every system call: content, random numbers, and helpers to tell the player things.
import type { GameData, GameState, LogEntry, Notice, NoticeOpts, NewsItem, PendingEvent, UiTarget } from './types';
import { makeRng, monthIndex, type Rng } from './util';

export interface Ctx {
  data: GameData;
  rng: Rng;
  /** new unique id, e.g. id('p') -> 'p42' */
  id(prefix: string): string;
  /** a message to the player (the bell). `opts` sets its level (to do or to know), merges the repeats of a period into
   *  one notice, or folds it into the month's summary (see NoticeOpts and systems/messages) */
  notify(text: string, kind: Notice['kind'], target?: UiTarget, opts?: NoticeOpts): void;
  log(text: string, kind: LogEntry['kind']): void;
  news(item: Omit<NewsItem, 'id' | 'day'>): void;
  /** opens a decision; the game pauses until the player chooses (ignored if one is already open) */
  ask(event: Omit<PendingEvent, 'id' | 'day'>): boolean;
  /** adds to the running month's accounts (amount > 0); revenue and equity/loanIn raise cash, the rest lowers it */
  book(line: string, amount: number): void;
}

/** ledger lines that bring cash in; every other line takes cash out */
/** productSale: a product sold to a buyer (products/resale.ts) */
export const CASH_IN = new Set(['revenue', 'equity', 'loanIn', 'productSale']);

export function makeCtx(state: GameState, data: GameData): Ctx {
  const id = (prefix: string) => `${prefix}${++state.seq}`;
  return {
    data,
    rng: makeRng(state),
    id,
    notify(text, kind, target, opts) {
      const day = state.clock.day;
      if (opts?.fact) {
        addFact(state, opts.fact, text);
        return;
      }
      const level = opts?.level ?? 'info';
      if (opts?.key) {
        const every = opts.every ?? 30;
        const same = state.notices.find((n) => n.key === opts.key && day - (n.since ?? n.day) < every);
        if (same) {
          same.count = (same.count ?? 1) + 1;
          same.text = opts.many ? opts.many(same.count) : text;
          same.day = day;
          same.hour = state.clock.hour;
          same.target = target ?? same.target;
          // something to do comes back to the top of the list; news only update quietly
          if (level === 'act') same.read = false;
          return;
        }
      }
      const n: Notice = { id: id('n'), day, hour: state.clock.hour, text, kind, read: false, target, level };
      if (opts?.key) {
        n.key = opts.key;
        n.since = day;
      }
      state.notices.unshift(n);
      if (state.notices.length > 200) state.notices.length = 200;
    },
    log(text, kind) {
      state.log.push({ day: state.clock.day, text, kind });
    },
    news(item) {
      state.news.unshift({ ...item, id: id('w'), day: state.clock.day });
      if (state.news.length > 300) state.news.length = 300;
    },
    ask(event) {
      if (state.event) return false;
      state.event = { ...event, id: id('e'), day: state.clock.day };
      return true;
    },
    book(line, amount) {
      const c = state.company;
      c.current.lines[line] = (c.current.lines[line] ?? 0) + amount;
      c.cash += CASH_IN.has(line) ? amount : -amount;
    },
  };
}

/** counts a fact of the running month for its summary (systems/messages reads and empties the digest when it writes the
 *  summary, after the other systems' month: what they report at the close goes in the month that closes) */
export function addFact(state: GameState, fact: string, text: string): void {
  state.digest ??= { month: monthIndex(state.clock.day), facts: {} };
  const f = (state.digest.facts[fact] ??= { n: 0, last: text });
  f.n++;
  f.last = text;
}

/** A game system: called every in-game hour, at the end of each day, and when a new month starts. */
export interface System {
  id: string;
  /** at the creation of a game, after the base state is built */
  start?(s: GameState, ctx: Ctx): void;
  /** every hour from 8 to 19 (work hours are 9-17 on weekdays: check with isWorkHour) */
  hour?(s: GameState, ctx: Ctx): void;
  /** at 20 h, every day */
  day?(s: GameState, ctx: Ctx): void;
  /** on the first day of a month, at 8 h, before anything else that day (closes the previous month) */
  month?(s: GameState, ctx: Ctx): void;
}
