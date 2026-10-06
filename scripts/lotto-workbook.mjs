import {validDate} from '../dist/lotto-stats.mjs';
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
export function parseWorkbookDate(value) {
  if(typeof value!=='string')throw new Error('Missing or invalid workbook date.');
  let date=value;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const match=/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) ([A-Za-z]+) (\d{1,2}) (\d{4})$/.exec(value.trim());
    if(!match||!months.includes(match[1]))throw new Error(`Invalid workbook date: ${value}`);
    date=`${match[3]}-${String(months.indexOf(match[1])+1).padStart(2,'0')}-${match[2].padStart(2,'0')}`;
  }
  if(!validDate(date))throw new Error(`Impossible workbook date: ${value}`);
  return date;
}
const numbersOf=value=>String(value).split(',').map(n=>Number(n.trim())).sort((a,b)=>a-b);
const blank=row=>row.every(v=>v==null||v==='');
export function normalizeWorkbook(sheets) {
  const records=[];
  if(!Array.isArray(sheets.lottery_results)||!sheets.lottery_results.length)throw new Error('Missing main worksheet.');
  for(const row of sheets.lottery_results) {
    if(blank(row)||String(row[0]).trim().toLowerCase()==='date'||(row[0]==null&&row[1]==='Winning Numbers'&&row[2]==='Bonus'&&row[3]==='Date'))continue;
    const date=parseWorkbookDate(row[0]);
    records.push({id:`main:${date}:0`,date,pool:'main',numbers:numbersOf(row[1]),bonus:Number(row[2]),drawNo:0});
  }
  for(const [name,pool] of [['max','maxmillions'],['max plus','maxplus']]) {
    if(!Array.isArray(sheets[name]))throw new Error(`Missing ${name} worksheet.`);
    let count=0,footer=false;
    for(const row of sheets[name]) {
      if(blank(row)||String(row[0]).trim().toLowerCase()==='date')continue;
      if(row[0]==null&&String(row[2]).trim().toLowerCase()==='total draws') {
        if(footer||!Number.isInteger(row[3])||row[3]!==count)throw new Error(`${name} footer mismatch.`);
        footer=true;continue;
      }
      if(footer)throw new Error(`${name} draw after footer.`);
      const date=parseWorkbookDate(row[0]),combinations=row.slice(4).filter(v=>v!=null&&v!=='');
      const expected=row[3]??0;
      if(!Number.isInteger(expected)||expected<0||combinations.length!==expected)throw new Error(`${name} count mismatch ${date}`);
      combinations.forEach((value,i)=>records.push({id:`${pool}:${date}:${i+1}`,date,pool,numbers:numbersOf(value),bonus:null,drawNo:i+1}));count+=combinations.length;
    }
    if(!footer)throw new Error(`${name} total footer missing.`);
  }
  return records;
}
