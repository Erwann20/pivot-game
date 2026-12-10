// Month labels for chart axes.
import { formatMonth } from '../../../engine/core/util';

/** « janv. », or the year for January (« 2001 ») so a long axis stays readable */
export function axisMonth(month: number): string {
  if (((month % 12) + 12) % 12 === 0) return String(2000 + Math.floor(month / 12));
  return formatMonth(month, true).split(' ')[0];
}

/** « Mai 2000 » */
export function monthTitle(month: number): string {
  const s = formatMonth(month);
  return s[0].toUpperCase() + s.slice(1);
}
