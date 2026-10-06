import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,renameSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {validateDataset} from './lotto-data-validation.mjs';
import {normalizeWorkbook} from './lotto-workbook.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const workbook=resolve(process.argv[2]||resolve(root,'../lotto-update-20261006/lottery_results_lotto_max_updated.xlsx'));
const hash=()=>createHash('sha256').update(readFileSync(workbook)).digest('hex');const before=hash();
const result=spawnSync(process.env.LOTTO_PYTHON||'python',[fileURLToPath(new URL('./read-lotto-workbook.py',import.meta.url)),workbook],{encoding:'utf8',maxBuffer:32*1024*1024});
if(result.status!==0)throw new Error(result.stderr||result.error?.message||'Workbook reader failed.');
const sheets=JSON.parse(result.stdout),records=normalizeWorkbook(sheets);
const dataset={version:1,retrievedAt:'2026-10-06',lastDraw:records.map(r=>r.date).sort().at(-1),sources:sheets.data_sources||[],records};
validateDataset(dataset);if(hash()!==before)throw new Error('Workbook changed during extraction.');
const files=[resolve(root,'dist/data/lotto-draws.json'),resolve(root,'dist/data/lotto-draws.js')];
const old=files.map(f=>existsSync(f)?readFileSync(f):null);
try {files.forEach((f,i)=>writeFileSync(f+'.tmp',i?`window.LOTTO_DATA=${JSON.stringify(dataset)};\n`:JSON.stringify(dataset)));files.forEach(f=>renameSync(f+'.tmp',f));}catch(error){files.forEach((f,i)=>{if(old[i])writeFileSync(f,old[i]);else if(existsSync(f))unlinkSync(f);if(existsSync(f+'.tmp'))unlinkSync(f+'.tmp');});throw error;}
console.log(JSON.stringify({counts:Object.fromEntries(['main','maxmillions','maxplus'].map(p=>[p,records.filter(r=>r.pool===p).length])),firstDraw:records.find(r=>r.pool==='main').date,lastDraw:dataset.lastDraw,workbookUnchanged:hash()===before}));
