import {POOLS,PERIODS,validateManifest,validatePool,validateSummary,freezePayload} from './lotto-contract.mjs';
export function createLottoLoader(fetcher=fetch){
  const requests=new Map();
  function cached(key,load){if(!requests.has(key)){const promise=Promise.resolve().then(load).then(freezePayload).catch(error=>{requests.delete(key);throw error;});requests.set(key,promise);}return requests.get(key);}
  async function json(path){const response=await fetcher(path);if(!response.ok)throw new Error(`Could not load draw data (${response.status}). Please retry.`);return response.json();}
  const manifest=()=>cached('manifest',async()=>validateManifest(await json('data/lotto-manifest.json')));
  const pool=name=>cached(`pool:${name}`,async()=>{if(!POOLS.includes(name))throw new Error('Unknown draw pool.');const m=await manifest();return validatePool(await json(m.pools[name].path),m,name);});
  const summary=period=>cached(`summary:${period}`,async()=>{if(!PERIODS.includes(period))throw new Error('Unknown statistics period.');const m=await manifest(),[value,main]=await Promise.all([json(m.summaries[period].path),pool('main')]);return validateSummary(value,m,period,main.records);});
  return {manifest,pool,summary};
}
