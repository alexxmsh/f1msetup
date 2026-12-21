import { customize } from './advanced.mjs';
import GLPK from '../vendor/glpk-browser.mjs';
import { optimizePlan, planAlternatives, planByCount, projectCapacity, rankComponents } from './optimizer.mjs';

// No backend or third-party requests. The solver bundle includes its own worker
// and WebAssembly. Only the same-origin, precompiled profile is loaded here.
export async function createBrowserEngine() {
  const solver = await GLPK();
  let base;
  try {
    base = await fetch(new URL('../data/precomputed-profile.json', import.meta.url)).then(response => {
      if (!response.ok) throw new Error('Profilo locale non disponibile');
      return response.json();
    });
  } catch (error) { solver.terminate(); throw error; }
  let profile = base;
  let previous;
  let ranking, bundle;
  // Settings are plain data. Compare values without conflating null, NaN and missing fields.
  function same(a,b) {
    if (Object.is(a,b)) return true;
    if (!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false;
    if (Array.isArray(a) && a.length!==b.length) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  }
  function calculate(kind,input={},options={}) {
    const current=profile;
    const data=structuredClone(input);
    const isRank=kind==='rank';
    // rankComponents fixes crew, budget, strategy, component and zero ATR.
    const key=isRank ? [data.ranks,data.gridSize,data.durations] : data;
    const cacheable=Object.keys(options).every(k=>k==='onProgress');
    return run(async()=>{
      const cached=isRank?ranking:bundle;
      if (cacheable && cached?.profile===current && same(cached.key,key)) {
        return structuredClone(cached.result);
      }
      const result=await (isRank?rankComponents:planAlternatives)(current,data,solver,options);
      const optimal=isRank ? result.every(r=>r.status==='optimal') : result.primary.status==='optimal';
      if (cacheable && optimal && current===profile && !closed) {
        const entry={profile:current,key,result:structuredClone(result)};
        if (isRank) ranking=entry;
        else bundle=entry;
      }
      return result;
    });
  }
  const pending = new Set();
  let closed = false;
  const abortError = () => new DOMException('Calcolo interrotto', 'AbortError');

  function run(task) {
    if (closed) return Promise.reject(abortError());
    return new Promise((resolve, reject) => {
      pending.add(reject);
      Promise.resolve().then(() => {
        if (closed) throw abortError();
        return task();
      }).then(resolve, reject).finally(() => pending.delete(reject));
    });
  }
  return {
    base,
    get profile() { return profile; },
    configure(values) {
      if (!same(previous,values)) {
        const copy=structuredClone(values);
        profile=customize(base,copy);
        previous=copy;
        ranking=bundle=undefined;
      }
      return profile;
    },
    capacity: input => projectCapacity(profile, input),
    optimize: (input, options) => run(optimizePlan.bind(null,profile,structuredClone(input),solver,options)),
    rank: (input, options) => calculate('rank',input,options),
    alternatives: (input, options) => calculate('plan',input,options),
    byCount: (input, options) => run(planByCount.bind(null,profile,structuredClone(input),solver,options)),
    close() {
      if (closed) return;
      closed = true;
      for (const reject of pending) reject(abortError());
      pending.clear();
      ranking=bundle=undefined;
      solver.terminate();
    },
  };
}
