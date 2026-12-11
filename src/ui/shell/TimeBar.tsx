// The time bar, always visible: date and hour, pause and speeds, cash, runway, fortune, notifications.
import { forwardRef, useEffect, useState } from 'react';
import { formatDay, formatHour, formatMoney } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { START_DAY } from '../../engine/game';
import { fortune, runwayMonths } from '../../engine/systems/finance';
import { hourProgress, store, useStore, type Speed } from '../../game/store';
import { formatRunway, Icon } from '../kit';

/** in-game hour with minutes moving smoothly while the clock runs (by steps of 10 minutes) */
function ClockText({ hour, running }: { hour: number; running: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [running]);
  const min = running ? Math.floor(hourProgress() * 6) * 10 : 0;
  return <>{formatHour(hour + min / 60)}</>;
}

export const TimeBar = forwardRef<HTMLElement, { phone: boolean }>(function TimeBar({ phone }, ref) {
  const ui = useStore();
  const g = ui.game!;
  const running = ui.speed > 0;
  const blocked = !!g.event || !!g.crises?.focus || g.status !== 'playing';
  const unread = g.notices.reduce((n, x) => n + (x.read ? 0 : 1), 0);
  const runway = runwayMonths(g, DATA);
  const cash = g.company.cash;
  const dayNo = g.clock.day - START_DAY + 1;
  const noticesOpen = ui.tab === 'plus' && ui.sub === 'notices';

  const cycle = () => {
    if (!running) store.setSpeed(ui.lastSpeed);
    else store.setSpeed(((ui.speed % 3) + 1) as Speed);
  };

  return (
    <header ref={ref} className="g-hud" aria-label="Temps et argent">
      <div className="g-date">
        <b>{formatDay(g.clock.day)}</b>
        <span>
          {dayNo === 1 ? 'Premier jour' : `Jour ${dayNo}`} · <ClockText hour={g.clock.hour} running={running} />
        </span>
      </div>
      <div className="g-speed" data-anchor="speed" role="group" aria-label="Vitesse du temps">
        <button
          className={`g-hbtn ${running ? '' : 'paused'}`}
          onClick={() => store.togglePause()}
          disabled={blocked}
          aria-label={running ? 'Mettre en pause' : 'Reprendre'}
          title={running ? 'Pause (espace)' : 'Reprendre (espace)'}
        >
          <Icon name={running ? 'pause' : 'play'} size={18} />
        </button>
        {phone ? (
          <button className={`g-hbtn g-sp ${running ? 'on' : ''}`} onClick={cycle} disabled={blocked} aria-label={`Vitesse ×${running ? ui.speed : ui.lastSpeed}, toucher pour changer`}>
            ×{running ? ui.speed : ui.lastSpeed}
          </button>
        ) : (
          ([1, 2, 3] as const).map((s) => (
            <button
              key={s}
              className={`g-hbtn g-sp ${ui.speed === s ? 'on' : !running && ui.lastSpeed === s ? 'last' : ''}`}
              onClick={() => store.setSpeed(s)}
              disabled={blocked}
              aria-pressed={ui.speed === s}
              aria-label={`Vitesse ×${s}`}
              title={`Vitesse ×${s} (touche ${s})`}
            >
              ×{s}
            </button>
          ))
        )}
      </div>
      <div className="g-money">
        <button className={cash < 0 ? 'bad' : ''} onClick={() => store.open('finances', null)} title={`Argent de ${g.company.name} : les ventes arrivent ici et paient les dépenses`}>
          Trésorerie <b>{formatMoney(cash)}</b>
        </button>
        <span className={runway < 3 ? 'bad' : runway < 6 ? 'warn' : ''}>Runway <b>{formatRunway(runway)}</b></span>
        <button onClick={() => store.open('moi', null)} title="Ton argent perso plus la valeur estimée de tes parts dans la société">
          Fortune <b>{formatMoney(fortune(g, DATA))}</b>
        </button>
      </div>
      <button
        className={`g-hbtn g-bell ${noticesOpen ? 'on' : ''}`}
        onClick={() => (noticesOpen ? store.open('bureau') : store.open('plus', 'notices'))}
        aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'}
      >
        <Icon name="cloche" size={22} />
        {unread > 0 && <i aria-hidden="true">{unread > 9 ? '9+' : unread}</i>}
      </button>
    </header>
  );
});
