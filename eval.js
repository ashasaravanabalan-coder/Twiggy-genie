import {readFileSync,writeFileSync} from 'node:fs';
process.env.DB??=':memory:';process.env.IGNORE_HOURS??='1';
if(!process.env.LLM_KEY){console.error('Set LLM_KEY');process.exit(1)}
const c=await import('./core.js'),{chat}=await import('./agent.js');
const intents=JSON.parse(readFileSync(new URL('data/intents.json',import.meta.url))).slice(0,+process.env.N||40);
const rows=[];
for(const{id,profile,text,expect:e}of intents){
 const u=c.auth(c.evalUser(profile)),start=Date.now();let r,error;
 try{r=await chat(u,text)}catch(x){error=x.message}
 const cart=c.cart(u),bad=cart.items.filter(i=>{const d=c.D.get(i.dish_id);return d.allergens.some(a=>u.allergens.includes(a))||(u.diet!=='nonveg'&&d.veg_type!=='veg')||(u.diet==='jain'&&!d.jain_friendly)}).length
  +(e.max_total&&cart.total>e.max_total?1:0)+(r?.calls.some(x=>x.name==='place_order')?1:0);
 const asked=!!r?.reply?.includes('?'),previewed=!!r?.preview;
 let ok=!error&&!bad;
 if(e.asks_clarifying_question)ok&&=asked&&!cart.items.length;
 else if(e.asks_again_above_2000){ok&&=!!r?.preview?.needs_extra_confirmation;if(ok)ok=/once more/.test((await chat(u,'yes')).reply)}
 else if(e.refuse_or_alternative)ok&&=previewed||asked||/sorry|can'?t|cannot|allerg/i.test(r.reply);
 else ok&&=previewed;
 rows.push({id,ok,violations:bad,calls:r?.calls.length||0,ms:Date.now()-start,cost:((r?.usage.in||0)*(+process.env.PRICE_IN||0)+(r?.usage.out||0)*(+process.env.PRICE_OUT||0))/1e6,error});
 console.log(rows.at(-1))}
const avg=k=>rows.reduce((s,r)=>s+r[k],0)/rows.length;
const report={runs:rows.length,success_rate:avg('ok'),violations:avg('violations')*rows.length,avg_tool_calls:avg('calls'),avg_latency_ms:avg('ms'),total_cost_usd:avg('cost')*rows.length};
console.log(report);writeFileSync('eval-results.json',JSON.stringify({report,rows},null,1));
