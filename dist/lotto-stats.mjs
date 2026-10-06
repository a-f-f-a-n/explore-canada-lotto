export const eraMaximum = date => date < '2019-05-14' ? 49 : date < '2026-04-14' ? 50 : 52;
export function validDate(date) { return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date; }
export function selectMainDraws(records,filter={period:'current'}) {
  let draws = records.filter(r=>r.pool==='main').sort((a,b)=>a.date.localeCompare(b.date));
  const p=filter.period;
  if(p==='custom') { if(!validDate(filter.from)||!validDate(filter.to)||filter.from>filter.to) throw new Error('Choose valid dates with the start on or before the end.'); draws=draws.filter(r=>r.date>=filter.from&&r.date<=filter.to); }
  else if(p==='current') draws=draws.filter(r=>eraMaximum(r.date)===52);
  else if(p==='era49'||p==='era50') draws=draws.filter(r=>eraMaximum(r.date)===Number(p.slice(3)));
  else if(/^last(20|50|100)$/.test(p)) draws=draws.slice(-Number(p.slice(4)));
  else if(p!=='all') throw new Error('Unknown period.');
  return draws;
}
function combinations(numbers,size,visit,start=0,prefix=[]) { if(prefix.length===size) {visit(prefix);return;} for(let i=start;i<=numbers.length-size+prefix.length;i++) combinations(numbers,size,visit,i+1,[...prefix,numbers[i]]); }
function rank(rows) {return [...rows].sort((a,b)=>b.count-a.count || b.lastDate.localeCompare(a.lastDate) || a.numbers.reduce((difference,n,i)=>difference || n-b.numbers[i],0)).slice(0,15);}
export function calculateStatistics(input) {
  const draws=input.filter(r=>r.pool==='main').sort((a,b)=>a.date.localeCompare(b.date));
  const frequencies=Array.from({length:52},(_,i)=>{const number=i+1;const matches=draws.filter(r=>r.numbers.includes(number));const eligibleDraws=draws.filter(r=>eraMaximum(r.date)>=number).length;const lastDate=matches.at(-1)?.date||null;return {number,count:matches.length,eligibleDraws,percentage:eligibleDraws?matches.length/eligibleDraws*100:null,lastDate,drawsAgo:lastDate?draws.filter(r=>r.date>lastDate).length:null};});
  const result={frequencies};
  for(const [size,name] of [[2,'Pairs'],[3,'Triplets'],[4,'Quadruplets']]) {const map=new Map();for(const draw of draws) combinations(draw.numbers,size,numbers=>{const key=numbers.join(',');const row=map.get(key)||{numbers,count:0,lastDate:null};row.count++;row.lastDate=draw.date;map.set(key,row);});result[name.toLowerCase()]=rank(map.values());result[`consecutive${name}`]=rank([...map.values()].filter(r=>r.numbers.every((n,i)=>!i||n===r.numbers[i-1]+1)));}
  const histogram=values=>{const counts=new Map();for(const v of values)counts.set(v,(counts.get(v)||0)+1);return [...counts].sort((a,b)=>a[0]-b[0]).map(([value,count])=>({value,count}));};
  result.oddEven=histogram(draws.map(r=>r.numbers.filter(n=>n%2).length));
  result.sumDistribution=histogram(draws.map(r=>r.numbers.reduce((a,b)=>a+b,0)));
  result.overlapDistribution=histogram(draws.slice(1).map((r,i)=>r.numbers.filter(n=>draws[i].numbers.includes(n)).length));
  return result;
}
