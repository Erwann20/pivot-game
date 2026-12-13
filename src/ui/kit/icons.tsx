// Line icons of the interface (24 × 24, round strokes, currentColor). No emoji anywhere in the game: use these.
const PATHS = {
  bureau: 'M3 10.5 12 4l9 6.5V20H3z M9.5 20v-5.5h5V20',
  produits: 'M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z M3.5 7.5 12 11.5l8.5-4 M12 11.5v9',
  equipe: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6 M16 4.6a3.5 3.5 0 0 1 0 6.3 M18 14.3c2.1.8 3.5 2.8 3.5 5.7',
  marche: 'M4.5 20V11 M10 20V4.5 M15.5 20v-6.5 M21 20H3',
  finances: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M15.2 9.2a4 4 0 1 0 0 5.6 M7.5 11h5 M7.5 13.3h5',
  moi: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 20.5c0-4.2 3.6-6.5 8-6.5s8 2.3 8 6.5',
  actus: 'M4 5h12v14H6a2 2 0 0 1-2-2z M16 9h4v8a2 2 0 0 1-2 2h-2 M7.5 9h5 M7.5 12.5h5 M7.5 16h3',
  plus: 'M5 12h.01 M12 12h.01 M19 12h.01',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.5 15.5 20 20',
  techno: 'M13 2.5 4.5 13.5h6.5l-1 8 8.5-11.5H12z',
  cloche: 'M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z M10 20.5a2 2 0 0 0 4 0',
  pause: 'M8.5 5.5v13 M15.5 5.5v13',
  play: 'M7.5 5.5v13l11-6.5z',
  close: 'M6.5 6.5l11 11 M17.5 6.5l-11 11',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  minus: 'M6 12h12',
  add: 'M12 6v12 M6 12h12',
  dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8.5 8.5h.01 M15.5 8.5h.01 M12 12h.01 M8.5 15.5h.01 M15.5 15.5h.01',
  folder: 'M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17.5z',
  settings: 'M4 7h10 M18 7h2 M4 17h4 M12 17h8 M16 4.5v5 M10 14.5v5',
  save: 'M5 4h11l4 4v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8 4v5h7V4 M8 20v-6h8v6',
  journal: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3 M9 7.5h6',
  trash: 'M4.5 7h15 M9.5 7V4.5h5V7 M6.5 7l1 13h9l1-13 M10 11v5.5 M14 11v5.5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
  flag: 'M5.5 21V4 M5.5 4.5h11l-2 4 2 4h-11',
  alert: 'M12 4 2.8 19.5h18.4z M12 10v4.5 M12 17.3h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5.5 M12 7.8h.01',
  code: 'M8.5 7.5 4 12l4.5 4.5 M15.5 7.5 20 12l-4.5 4.5 M13.5 5l-3 14',
  design: 'M15 4.5l4.5 4.5L9 19.5H4.5V15z M13 6.5l4.5 4.5',
  sales: 'M4 10v4h3l7 4.5v-13L7 10z M17.5 9a3.5 3.5 0 0 1 0 6 M7 14l1.5 5.5h2.5L10 15.5',
  management: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6 M16 4.6a3.5 3.5 0 0 1 0 6.3 M18 14.3c2.1.8 3.5 2.8 3.5 5.7',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.5V12l3 2',
  logo: 'M7 19v-6.5A4.5 4.5 0 0 1 11.5 8H18 M14 4l4 4-4 4',
  server: 'M4 4.5h16v6H4z M4 13.5h16v6H4z M7.5 7.5h.01 M7.5 16.5h.01',
  exit: 'M14 4.5H6v15h8 M10 12h10 M16.5 8.5 20 12l-3.5 3.5',
  task: 'M4 8h16v11H4z M9 8V5.5h6V8 M4 13h16',
  hire: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6 M19 8v6 M16 11h6',
  ambitions: 'M2.5 20 9 9.5l3.2 5 2.3-3.2L21.5 20z M9 9.5V3.5 M9 3.5h5l-1.3 1.6L14 6.7H9',
  location: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
} as const;

export type IconName = keyof typeof PATHS;

/** stroke icon; decorative by default (give `label` when the icon alone carries meaning) */
export function Icon({ name, size = 22, stroke = 2, label, className }: { name: IconName; size?: number; stroke?: number; label?: string; className?: string }) {
  const filled = name === 'play';
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={name === 'plus' || name === 'pause' ? stroke + 1 : stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
