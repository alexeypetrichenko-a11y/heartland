import { benchmarkRecovery } from './bench_recovery.ts';
import { EUROPE_ID, EUROPE_VERSION } from '../../src/game/europePackage.ts';

const status = document.querySelector('output')!;
const country = document.querySelector('select')!;
const results = document.querySelector('#results')!;
const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[data-mode]')];
const labels = { startMs: 'Startup', medianMs: 'Median week', p95Ms: 'P95 week', maxMs: 'Slowest week', saveRestoreMs: 'Save and restore' };
function table(headings: string[], rows: string[][]) {
  const t = document.createElement('table');
  for (const [index, values] of [headings, ...rows].entries()) {
    const row = t.insertRow();
    for (const text of values) {
      const cell = document.createElement(index === 0 ? 'th' : 'td');
      cell.textContent = text;
      row.append(cell);
    }
  }
  results.append(t);
}
for (const button of buttons) button.onclick = async () => {
  buttons.forEach(b => { b.disabled = true; });
  country.disabled = true;
  results.replaceChildren();
  status.textContent = 'Loading the verified scenario…';
  try {
    await new Promise(resolve => setTimeout(resolve, 30));
    const data = await benchmarkRecovery(async file => {
      const res = await fetch('./review/' + EUROPE_ID + '/' + EUROPE_VERSION + '/' + file, { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load ' + file);
      return new Uint8Array(await res.arrayBuffer());
    }, country.value, button.dataset.mode === 'shortage' ? 'shortage' : 'normal', false, async week => {
      status.textContent = 'Settled ' + week + ' of 156 weeks.';
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    status.textContent = (data.passed ? 'All five limits passed.' : 'A performance limit was exceeded.') +
      ' Paired checkpoint restored. Engagement weeks: ' + data.engagementWeeks + '. Partial delivery lines: ' + data.partialLines + '.';
    table(['Measurement', 'Time', 'Limit'], (Object.keys(labels) as (keyof typeof labels)[]).map(k =>
      [labels[k], data.metrics[k].toFixed(1) + ' ms', data.limits[k] + ' ms']));
    table(['Settled week', 'Recruited PE', 'Refitted PE', 'Treasury'], Object.entries(data.samples).map(([week, s]) =>
      [week, String(s.recruited), String(s.issued), s.treasury.toFixed(2)]));
  } catch (error) {
    status.textContent = 'Run stopped. ' + (error instanceof Error ? error.message : String(error));
  } finally {
    buttons.forEach(b => { b.disabled = false; });
    country.disabled = false;
  }
};
