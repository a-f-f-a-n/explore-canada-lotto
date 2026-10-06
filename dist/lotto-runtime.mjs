import {createStatisticsEngine,selectMainDraws} from './lotto-stats.mjs';
import {validateSelection,buildExactIndex,buildPartialIndex,findMatches,compareMatches} from './lotto-checker.mjs';
import {POOLS,PERIODS} from './lotto-contract.mjs';
export function createPeriodService(loader){
  let engine;
  return {async get(filter={period:'current'}){
    const main=await loader.pool('main');engine??=createStatisticsEngine(main.records);
    if(filter.period==='custom')return {...engine.get(filter),notice:''};
    if(!PERIODS.includes(filter.period))throw new Error('Unknown period.');
    try{const summary=await loader.summary(filter.period);return {...engine.get(filter,summary.stats),notice:''};}
    catch{ return {...engine.get(filter),notice:'Preset statistics could not be loaded. These figures were calculated from the main draw archive.'}; }
  }};
}
export function createPoolChecker(loader){
  const indexes=new WeakMap();
  return {async check(values,pools,minimum){
    const numbers=validateSelection(values);if(![3,4,5,6,7].includes(minimum))throw new Error('Invalid match threshold.');
    const selected=[...pools];if(selected.some(p=>!POOLS.includes(p)))throw new Error('Unknown draw pool.');if(!selected.length)return [];
    const shards=await Promise.all(selected.map(p=>loader.pool(p)));
    return shards.flatMap(shard=>{
      const records=shard.records;if(!indexes.has(records))indexes.set(records,{});const index=indexes.get(records);
      if(minimum===7)index.exact??=buildExactIndex(records);else index.partial??=buildPartialIndex(records);
      return findMatches(records,index.exact,numbers,new Set([shard.pool]),minimum,index.partial);
    }).sort(compareMatches);
  }};
}
export function createRequestGeneration(){let generation=0;return {start:()=>++generation,invalidate:()=>{generation++;},isCurrent:token=>token===generation};}
export function createLatestRequest(){const generation=createRequestGeneration();return {invalidate:generation.invalidate,async run(load,success,failure){const token=generation.start();try{const value=await load();if(generation.isCurrent(token))success(value);}catch(error){if(generation.isCurrent(token))failure(error);}}};}
