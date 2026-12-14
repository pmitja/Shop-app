import {day,offers,plan,type Data,type Row,type Strategy} from './model.ts'

export type Route={stores:string[],total:number,selection:Map<string,Row['price']>}
export function routes(data:Data,today=day()){
  const rows=plan(data,today)
  const pending=rows.filter(r=>!r.line.done)
  const missing=pending.filter(r=>!r.price)
  const known=pending.filter(r=>r.price).map(r=>({...r,prices:offers(data,r.f.id,today)}))
  const ids=[...new Set(known.flatMap(r=>r.prices.map(p=>p.store)))]
  const required=new Set(known.filter(r=>r.prices.length===1).map(r=>r.prices[0].store))
  const optional=ids.filter(id=>!required.has(id))
  const best=new Map<number,Route>()
  const singles:Route[]=[]
  function evaluate(stores:Set<string>){
    const used=new Set<string>()
    const selection:Route['selection']=new Map()
    let total=0
    for(const r of known){
      const p=r.prices.find(p=>stores.has(p.store))
      if(!p)return
      used.add(p.store)
      total+=Math.round(p.cents*r.line.qty)
      selection.set(r.f.id,p)
    }
    const route={total,selection,stores:[...used]}
    if(used.size===1&&!singles.some(s=>s.stores[0]===route.stores[0]))singles.push(route)
    if(!best.has(used.size)||best.get(used.size)!.total>total)best.set(used.size,route)
    return route
  }
  // Mandatory stops need no branching. Bound work for unusually large custom store lists.
  const approximate=optional.length>12
  if(known.length){
    if(!approximate){
      for(let bits=0;bits<2**optional.length;bits++){
        evaluate(new Set([...required,...optional.filter((_,i)=>bits&(1<<i))]))
      }
    }else{
      const current=new Set(required)
      evaluate(new Set(ids))
      for(const id of ids)evaluate(new Set([id]))
      for(let i=0;i<optional.length;i++){
        let add='',coverage=-1,cost=Infinity
        for(const id of optional){
          if(current.has(id))continue
          let n=0,value=0
          for(const row of known){
            const p=row.prices.find(p=>current.has(p.store)||p.store===id)
            if(p){n++;value+=Math.round(p.cents*row.line.qty)}
          }
          if(n>coverage||n===coverage&&value<cost){add=id;coverage=n;cost=value}
        }
        current.add(add)
        evaluate(current)
      }
    }
  }
  const efficient:Route[]=[]
  for(const [n,route] of [...best].sort(([a],[b])=>a-b)){
    if(n&&(!efficient.length||route.total<efficient.at(-1)!.total))efficient.push(route)
  }
  return {rows,missing,known:known.length,efficient,singles,approximate}
}
export type Plans=ReturnType<typeof routes>
export function pickRoute(plans:Plans,s:Strategy){
  if(s.store)return plans.singles.find(r=>r.stores[0]===s.store)
  if(s.limit)return plans.efficient.filter(r=>r.stores.length<=s.limit!).at(-1)
  // Minimize spend plus the user's cost per additional stop. On ties, visit fewer stores.
  const score=(r:Route)=>r.total+(r.stores.length-1)*s.threshold
  return plans.efficient.reduce<Route|undefined>((best,r)=>!best||score(r)<score(best)?r:best,undefined)
}
export function applyRoute(data:Data,plans:Plans,route?:Route):Row[]{
  if(!route)return plans.rows
  return plans.rows.map(r=>{
    const price=route.selection.get(r.f.id)
    if(!price||r.line.done||price===r.price)return r
    return {...r,price,store:data.stores.find(s=>s.id===price.store),amount:Math.round(price.cents*r.line.qty),saved:0}
  })
}
