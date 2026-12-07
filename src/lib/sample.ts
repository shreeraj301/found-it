// Synthetic 7-month statement for the "try sample" path.
const rows: [string, string, number][] = [];
const add = (d: string, desc: string, a: number) => rows.push([d, desc, -a]);
const months = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07'];
months.forEach((m, i) => {
  add(`${m}-03`, 'NETFLIX.COM 866-579-7172', i < 4 ? 15.49 : 17.99);
  add(`${m}-07`, 'SPOTIFY USA', 11.99);
  add(`${m}-12`, 'ADOBE *CREATIVE CLOUD', 59.99);
  add(`${m}-15`, 'PELOTON MEMBERSHIP', 44.0);
  add(`${m}-18`, 'HEADSPACE INC', 12.99);
  add(`${m}-21`, 'ICLOUD STORAGE APPLE', i < 5 ? 2.99 : 9.99);
  add(`${m}-09`, 'WHOLE FOODS MARKET', 80 + i * 7.3);
  add(`${m}-24`, 'SHELL OIL 5521', 40 + (i % 3) * 6);
  add(`${m}-14`, 'UBER TRIP', 18 + i);
  if (i % 2) add(`${m}-27`, 'SPOTIFY USA MERCH', 24);
});
add('2025-02-11', 'AMAZON PRIME ANNUAL', 139);
add('2024-02-11', 'AMAZON PRIME ANNUAL', 139);
export const SAMPLE_CSV = 'Date,Description,Amount\n' + rows.map((r) => `${r[0]},"${r[1]}",${r[2].toFixed(2)}`).join('\n');
