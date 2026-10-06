import {validateDataset} from './lotto-data-validation.mjs';
import {validDate,selectMainDraws,eraMaximum} from './lotto-stats.mjs';
export const POOLS=['main','maxmillions','maxplus'];
export const PERIODS=['current','era49','era50','all','last20','last50','last100'];
const requireValue=(ok,message)=>{if(!ok)throw new Error(message);};
const integer=n=>Number.isSafeInteger(n)&&n>=0;
export function coverage(records){const dates=records.map(r=>r.date).sort();return {count:records.length,firstDate:dates[0]??null,lastDate:dates.at(-1)??null};}
function descriptor(d,snapshot,key){requireValue(d&&d.path===`data/lotto-${snapshot}-${key}.json`&&integer(d.count),'Invalid data descriptor.');requireValue(d.count===0?d.firstDate===null&&d.lastDate===null:validDate(d.firstDate)&&validDate(d.lastDate)&&d.firstDate<=d.lastDate,'Invalid coverage.');}
function sameCoverage(value,expected){requireValue(['count','firstDate','lastDate'].every(k=>value[k]===expected[k]),'Data coverage mismatch.');}
export function validateManifest(m){
  requireValue(m?.format===2&&m.summaryVersion===1&&/^[a-f0-9]{64}$/.test(m.snapshot),'Unsupported data snapshot.');
  requireValue(validDate(m.retrievedAt)&&validDate(m.firstDraw)&&validDate(m.lastDraw)&&m.firstDraw<=m.lastDraw&&Array.isArray(m.sources),'Invalid manifest metadata.');
  for(const p of POOLS)descriptor(m.pools?.[p],m.snapshot,p);
  for(const p of PERIODS)descriptor(m.summaries?.[p],m.snapshot,p);
  requireValue(m.pools.main.count>0&&m.pools.main.firstDate===m.firstDraw&&m.pools.main.lastDate===m.lastDraw,'Invalid main coverage.');return m;
}
export function validatePool(value,m,pool){
  requireValue(POOLS.includes(pool)&&value?.format===2&&value.snapshot===m.snapshot&&value.pool===pool&&Array.isArray(value.records),'Invalid pool snapshot.');
  requireValue(value.records.every(r=>r.pool===pool),'Wrong draw pool.');
  if(value.records.length)validateDataset({records:value.records});
  sameCoverage(coverage(value.records),m.pools[pool]);
  if(pool==='main'){
    requireValue(Array.isArray(value.overlays)&&value.overlays.length===value.records.length,'Missing overlay counts.');
    const dates=new Set(value.records.map(r=>r.date)),seen=new Set();
    for(const r of value.overlays){requireValue(dates.has(r.date)&&!seen.has(r.date)&&integer(r.maxmillions)&&(r.date<'2026-04-14'?r.maxplus===null:integer(r.maxplus)),'Invalid overlay counts.');seen.add(r.date);}
  }else requireValue(value.overlays===undefined,'Unexpected extra-pool overlays.');return value;
}
export function validateSummary(s,m,period,main){
  requireValue(PERIODS.includes(period)&&s?.format===2&&s.summaryVersion===1&&s.snapshot===m.snapshot&&s.period===period,'Invalid summary snapshot.');
  const draws=selectMainDraws(main,{period}),c=coverage(draws);sameCoverage(s,c);sameCoverage(m.summaries[period],c);
  const stats=s.stats,within=d=>validDate(d)&&c.count>0&&d>=c.firstDate&&d<=c.lastDate;
  requireValue(stats&&Array.isArray(stats.frequencies)&&stats.frequencies.length===52,'Invalid frequency rows.');
  const seen=new Set();
  for(const r of stats.frequencies){
    requireValue(Number.isInteger(r.number)&&r.number>=1&&r.number<=52&&!seen.has(r.number)&&integer(r.count)&&integer(r.eligibleDraws)&&r.count<=r.eligibleDraws&&r.eligibleDraws<=c.count,'Invalid frequency counts.');seen.add(r.number);
    const eligible=draws.filter(d=>r.number<=eraMaximum(d.date)).length;
    requireValue(r.eligibleDraws===eligible&&(eligible?typeof r.percentage==='number'&&Number.isFinite(r.percentage)&&Math.abs(r.percentage-r.count/eligible*100)<1e-9:r.percentage===null),'Invalid frequency percentage.');
    requireValue(r.count===0?r.lastDate===null&&r.drawsAgo===null:within(r.lastDate)&&integer(r.drawsAgo)&&r.drawsAgo<c.count,'Invalid last appearance.');
  }
  const rank=(a,b)=>b.count-a.count||b.lastDate.localeCompare(a.lastDate)||a.numbers.reduce((diff,n,i)=>diff||n-b.numbers[i],0);
  for(const [key,size,consecutive] of [['pairs',2],['triplets',3],['quadruplets',4],['consecutivePairs',2,true],['consecutiveTriplets',3,true],['consecutiveQuadruplets',4,true]]){
    const rows=stats[key];requireValue(Array.isArray(rows)&&rows.length<=15,'Invalid groups.');const keys=new Set();
    rows.forEach((r,i)=>{requireValue(Array.isArray(r.numbers)&&r.numbers.length===size&&r.numbers.every((n,j)=>Number.isInteger(n)&&n>=1&&n<=52&&(!j||n>r.numbers[j-1])&&(!consecutive||!j||n===r.numbers[j-1]+1))&&integer(r.count)&&r.count>0&&r.count<=c.count&&within(r.lastDate)&&(!i||rank(rows[i-1],r)<=0)&&!keys.has(r.numbers.join(',')),'Invalid group row.');keys.add(r.numbers.join(','));});
  }
  for(const [key,min,max,total] of [['oddEven',0,7,c.count],['sumDistribution',28,343,c.count],['overlapDistribution',0,7,Math.max(0,c.count-1)]]){
    const rows=stats[key];requireValue(Array.isArray(rows),'Invalid histogram.');
    requireValue(rows.every((r,i)=>Number.isInteger(r.value)&&r.value>=min&&r.value<=max&&integer(r.count)&&r.count>0&&(!i||r.value>rows[i-1].value))&&rows.reduce((n,r)=>n+r.count,0)===total,'Invalid histogram counts.');
  }return s;
}
export function freezePayload(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freezePayload);Object.freeze(value);}return value;}
