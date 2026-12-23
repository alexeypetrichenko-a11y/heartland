import { factions } from './layers';
const paths: Record<string, string> = {
  ruler: 'M2 16 16 2l6 6L8 22Zm11-11 3 3m-6 0 2 2m-5 1 3 3m-6 0 2 2',
  world: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 4-6 16 0 20 6-4 6-16 0-20Z',
  parliament: 'M2 9h20L12 3 2 9ZM3 19h18M2 22h20M5 12v4m5-4v4m4-4v4m5-4v4',
  graph: 'M3 3v18h18M6 14l5-5 3 3 7-8M7 18v-1m5 1v-4m5 4v-5M21 4h-5m5 0v5',
  laurel:
    'M8 3 5 7m0 0L3 5m2 2c-5 8 3 12 10 14M3 9l2 3 3-3M2 14l4 2 2-3M5 19l5-1m6-15 3 4m0 0 2-2m-2 2c5 8-3 12-10 14M21 9l-2 3-3-3m6 5-4 2-2-3m3 6-5-1',
  shield: 'M12 2 3 6v5q1 7 9 11 8-4 9-11V6Z M8 10l4-2 4 2m-8 4 4-2 4 2',
  route: 'M4 5h10q5 0 5 4t-5 4H9q-5 0-5 3.5T9 20h8M3 3h4v4H3ZM17 18h4v4h-4Z',
  research: 'M9 2h6m-5 0v7L3 20q0 2 2 2h14q2 0 2-2L14 9V2M7 15c3-4 6 3 10-1',
  people: 'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2M18 5q5 3 0 6m2 4q3 1 3 5',
  heart: 'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5Z',
  gem: 'M6 4h12l4 6-10 11L2 10Zm-4 6h20M9 10l3-6 3 6-3 11Z',
  terrain: 'm2 20 7-15 5 9 3-6 6 12ZM6 12l3 2 3-3',
  factory: 'M3 21V10l7-5v7l6-4 1-5h3l1 18ZM7 16h1m3 0h1m3 0h1',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
  bell: 'M5 10a7 7 0 0 1 14 0v4l2 4H3l2-4ZM10 21q2 2 4 0M12 3V1',
  gear: 'M9 3l.7-1h4.6L15 5l2 1 3-.8 2 4-2.5 2v2l2.5 2-2 4-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-4 2.5-2v-2L2 9l2-4 3 1L9 5ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  close: 'm6 6 12 12M6 18 18 6',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  locate: 'M12 1v5m0 12v5M1 12h5m12 0h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 11v2',
  pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
  play: 'M6 3v18l15-9Z',
  next: 'M4 4v16l12-8Zm15 0v16',
  resume: 'M3 11a9 9 0 1 1 3 8M3 4v7h7m2-4v6l4 2',
  list: 'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-3M3 12l1 1 2-3M3 18l1 1 2-3',
  pin: 'M19 9a7 7 0 1 0-14 0q0 5 7 13 7-8 7-13M14 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  warn: 'M12 3 2 21h20ZM12 10v4m0 3v.2',
  check: 'm4 12 5 5L20 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  bookmark: 'M5 3h14v18l-7-5-7 5Z',
  coin: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8m4-10v12',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  layers: 'm2 8 10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
};
export function I({ name, size = 19 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={['pause', 'play'].includes(name) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Crest() {
  return (
    <svg className="crest" viewBox="0 0 80 80" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.25">
        <circle cx="40" cy="40" r="30" />
        <circle cx="40" cy="40" r="34" strokeDasharray="1 3.45" />
        <ellipse cx="40" cy="40" rx="15" ry="30" />
        <ellipse cx="40" cy="40" rx="30" ry="12" />
        <path d="m18 18 44 44m0-44L18 62" />
      </g>
      <path fill="currentColor" d="M40 0 46 34 78 40 46 46 40 80 34 46 2 40 34 34Z" />
      <path fill="#142234" d="m40 19 3 18 15 3-15 3-3 17-3-17-15-3 15-3Z" />
    </svg>
  );
}
export function Flag({ id }: { id: string }) {
  return (
    <svg className="flag" aria-hidden="true" viewBox="0 0 54 34">
      <path fill={factions[id]} d="M0 0h54v34H0z" />
      {id === 'alden' ? (
        <>
          <path fill="#143453" d="M0 0h54v16H0Z" />
          <path fill="#f3da98" d="M0 15h54v4H0Z" />
          <path fill="#225476" d="M0 0l25 17L0 34Z" />
          <path fill="#f6db93" d="m10 9 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" />
        </>
      ) : id === 'belora' ? (
        <>
          <path fill="#823934" d="M0 0h54v11H0ZM0 23h54v11H0Z" />
          <circle cx="27" cy="17" r="9" fill="#edd4a1" />
        </>
      ) : (
        <>
          <path fill="#dad5bd" d="M0 0h54L0 34Z" />
          <path fill="#18443e" d="M0 0h35L0 22Z" />
        </>
      )}
    </svg>
  );
}
