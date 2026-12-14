import {useState} from 'react'
import {ExternalLink, ShoppingBag,Copy} from 'lucide-react'
import {type Data,type Row,offers,money,norm} from './model'
import {Logo,Promotion} from './ui'
export const care=(s:string)=>/aquafresh|pasta|zobn|dezodorant|deodorant|antiperspirant|garnier|gel za|sampon|krem|plenice|balea|dm bio|dmbio|milo|detergent|robcki|roll.on|balzam|britje/.test(norm(s))
export function dmItems(data:Data,items:Row[]){
  return items.filter(r=>!r.line.done&&!r.f.sample).map(r=>{
    const price=offers(data,r.f.id).find(p=>p.store==='dm')
    const url=price?.offer?.link||'https://www.dm.si/search?query='+encodeURIComponent(r.f.name+' '+r.f.unit)
    return {...r,dm:price,url}
  }).filter(r=>r.dm||care(r.f.name))
}
export function Pickup({data,items,add,transfer}:{transfer:()=>void,data:Data,items:ReturnType<typeof dmItems>,add:(s:string)=>void}){
  const [copied,mark]=useState(false)
  const [error,warn]=useState(false)
  const total=items.reduce((sum,r)=>sum+Math.round((r.dm?.cents||0)*r.line.qty),0)
  return <>
    <div className="itemtitle"><Logo store={data.stores.find(s=>s.id==='dm')}/><span><b>Hitri prevzem v prodajalni</b><small>V spletni košarici preveri izdelke za dm. Na dm.si nato izberi Hitri prevzem in prodajalno.</small></span></div>
    {!!items.length&&<button className="btn primary full" onClick={transfer}><ShoppingBag/>Pripravi spletno košarico</button>}
    {!items.length&&<p>Na seznamu še ni izdelkov za dm. Dodaj izdelek in vpiši velikost pakiranja.</p>}
    {items.map(({f,dm,url,line,price,store})=><div className="pickrow" key={f.id}>
      <div><b>{f.name}</b><small>{line.qty} × {f.unit}</small>
       {dm?.offer&&<small>{dm.offer.title}</small>}
       {dm&&price&&price.cents<dm.cents&&<small className="green">Ceneje v trgovini {store?.name} · {money(Math.round(price.cents*line.qty))}</small>}
       <a href={url} target="_blank" rel="noopener noreferrer" className="textbtn">{dm?.offer?'Odpri izdelek':'Poišči v dm'} <ExternalLink size={14}/></a>
      </div>
      <span>{dm?money(Math.round(dm.cents*line.qty)):'Brez cene'}<Promotion p={dm} prices={data.prices} qty={line.qty}/></span>
    </div>)}
    {!!total&&<p><b>Znesek znanih cen v dm · {money(total)}</b></p>}
    {!!items.length&&<button className="btn full" onClick={async()=>{
      try{await navigator.clipboard.writeText(items.map(r=>r.line.qty+' × '+(r.dm?.offer?.title||r.f.name+' '+r.f.unit)).join('\n'));mark(true)}catch{warn(true)}
    }}><Copy/>{copied?'Seznam je kopiran':'Kopiraj seznam'}</button>}
    {error&&<small>Kopiranje ni na voljo v tem brskalniku.</small>}
    <a className="btn full" href="https://www.dm.si/" target="_blank" rel="noopener noreferrer"><ShoppingBag/>Odpri spletno trgovino dm</a>
    <a className="textbtn" href="https://www.dm.si/services/spletnatrgovina/dostava/hitri-prevzem-895522" target="_blank" rel="noopener noreferrer">Kako deluje prevzem? <ExternalLink size={14}/></a>
    <h3>Dodaj med svoje izdelke</h3>
    {['Aquafresh Triple Action','Dezodorant Garnier'].map(name=><button key={name} className="textbtn shortcut" onClick={()=>add(name)}>+ {name}</button>)}
  </>
}
