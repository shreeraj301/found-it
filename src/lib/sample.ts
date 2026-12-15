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
  const day=(n:number)=>m+'-'+String(n).padStart(2,'0')
  add(day([9,4,12,8,19,11,3][i]), 'WHOLE FOODS MARKET', [68.14,93.71,47.28,109.52,56.48,86.01,76.59][i])
  add(day([26,18,7,24,14,28,9][i]), 'SHELL OIL 5521', [38.51,43.29,32.18,47.42,36.19,45.66,35.98][i])
  if(i!==2)add(day([14,21,12,17,5,8,23][i]), 'UBER TRIP', [17.39,26.47,0,8.79,19.23,34.96,18.46][i])
  if(i===3)add(day(27),'SPOTIFY USA MERCH',24)
})
for(let m=2;m<=12;m++){
 const base='2024-'+String(m).padStart(2,'0')
 for(let j=0;j<6;j++)add(base+'-'+String(1+j*5+(m*j+3)%4).padStart(2,'0'),['TRADER JOES','UBER TRIP','CVS PHARMACY','PARKING METER','CITY MARKET','LOCAL CAFE'][j],(398+(m*1371+j*583+m*j*269)%[9500,3800,6400,900,8200,1600][j])/100)
}
add('2025-07-31','CITY MARKET',36.82)
add('2025-02-11', 'AMAZON PRIME ANNUAL', 139);
add('2024-02-11', 'AMAZON PRIME ANNUAL', 139);
export const SAMPLE_CSV = 'Date,Description,Amount\n' + rows.map((r) => `${r[0]},"${r[1]}",${r[2].toFixed(2)}`).join('\n');
