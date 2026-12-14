import {useState} from 'react'
import {Check,ChevronRight,MapPin} from 'lucide-react'
import {asCents,count,money,type Data,type Strategy} from './model'
import {pickRoute,type Plans,type Route} from './planning'
import {Logo} from './ui'
import './planning.css'

export function PlanButton({plans,route,open}:{plans:Plans,route?:Route,open:()=>void}){
  if(!plans.known&&!plans.missing.length)return null
  return <button className="planbutton" onClick={open}>
    <MapPin size={18}/><span>Načrt nakupa{route&&<small>Za nakup · {count(plans.known)}</small>}</span>
    <b>{route?money(route.total):'Primerjaj'}</b><ChevronRight size={17}/>
  </button>
}
export function PlanPicker({data,plans,save}:{data:Data,plans:Plans,save:(s:Strategy)=>void}){
  const [input,edit]=useState(String((data.strategy?.threshold??0)/100).replace('.',','))
  const [mode,choose]=useState<Partial<Strategy>>(data.strategy||{})
  const valid=/^\d{1,5}([.,]\d{1,2})?$/.test(input)
  const threshold=asCents(input)
  const strategy={...mode,threshold}
  const recommended=pickRoute(plans,{threshold})
  const picked=pickRoute(plans,strategy)
  const cheapest=plans.efficient.at(-1)
  const store=(id:string)=>data.stores.find(s=>s.id===id)!
  const auto=!mode.limit&&!mode.store
  const optionalSingles=plans.singles.filter(r=>!plans.efficient.some(p=>p.stores.length===1&&p.stores[0]===r.stores[0]))
  function option(r:Route,single=false){
    const checked=picked===r&&!auto
    const n=r.stores.length
    const difference=r.total-(cheapest?.total||0)
    return <button key={r.stores.join('/')} className="routeoption" aria-pressed={checked}
      onClick={()=>choose(single||n===1?{store:r.stores[0],limit:1}:{limit:n})}>
      <span className="routelogos">{r.stores.slice(0,3).map(id=><Logo key={id} store={store(id)}/>)}</span>
      <span><b>{r.stores.map(id=>store(id).name).join(' + ')}</b>
      <small>{!difference?'Najnižji znesek':money(difference)+' več'}{recommended===r&&threshold>0?' · Po tvojem pragu':''}</small></span>
      <strong>{money(r.total)}</strong>{checked&&<Check size={17}/>}
    </button>
  }
  return <div className="planner">
    <p>Za nakup s ceno · <b>{count(plans.known)}</b></p>
    {!!plans.missing.length&&<p className="hint">Brez cene · {plans.missing.map(r=>r.f.name).join(', ')}. Ti izdelki ostanejo na seznamu in so izključeni iz vseh zneskov.</p>}
    {plans.known>0&&<>
      <label className="inputlabel">Najmanjši prihranek za dodatno trgovino (€)
        <input className="field" inputMode="decimal" value={input} onChange={e=>{edit(e.target.value);choose({})}}/>
      </label>
      {!valid&&<small role="alert">Vnesi znesek od 0 do 99.999,99 €.</small>}
      <button className="routeoption recommended" aria-pressed={auto} onClick={()=>choose({})}>
        <MapPin size={21}/><span><b>Samodejni načrt</b><small>{recommended?.stores.map(id=>store(id).name).join(' + ')}</small></span>
        <strong>{money(recommended!.total)}</strong>{auto&&<Check size={17}/>}
      </button>
      <h3>Primerjava za isti seznam</h3>
      {plans.efficient.map(r=>option(r))}
      {optionalSingles.length>0&&<details><summary>Druge trgovine z vsemi cenami</summary>{optionalSingles.map(r=>option(r,true))}</details>}
      {!plans.singles.length&&<small>Za eno trgovino nimamo vseh primerljivih cen.</small>}
      <p className="hint">Pri 0 € zmaga najnižji znesek. Višji prag daje prednost manjšemu številu obiskov. Prikazane so cene izdelkov brez prevoza in že kupljenih izdelkov.</p>
      {plans.approximate&&<small>Zaradi velikega števila trgovin je izbor kombinacij približen.</small>}
      {!picked&&<p>Prejšnja izbira nima več vseh cen. Izberi nov načrt.</p>}
      <div className="stickybottom"><button className="btn primary full" disabled={!valid||!picked} onClick={()=>save(strategy)}>Uporabi načrt {picked&&'· '+money(picked.total)}</button></div>
    </>}
  </div>
}
