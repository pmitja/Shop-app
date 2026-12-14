import { useEffect,useRef,type ReactNode } from 'react'
import { X,Check,Plus,ChevronDown,Search,Tag } from 'lucide-react'
import { type Food,type Store,type Price,shops,day,dateText,money,isSale,regularFor } from './model'

export function Brand(){return <span className="brand"><svg aria-hidden="true" viewBox="0 0 42 43" width="40" height="41"><path fill="#198456" d="M3 17h36a2 2 0 0 1 1.94 2.5L37 35a5 5 0 0 1-5 4H10a5 5 0 0 1-5-4L1 19.5A2 2 0 0 1 3 17"/><path d="M20 14C13 15 7 11 8 4c7 0 12 4 12 10" fill="#68b63f"/><path d="M22 14C22 6 28 1 36 1c0 8-5 13-14 13" fill="#198456"/><path d="M12 24l1 8m8-8v8m9-8-1 8" stroke="white" fill="none" strokeWidth="3.3" strokeLinecap="round"/></svg>Košarica</span>}
export function Art({index}:{index:number}){
  return <span aria-hidden="true" className="art" style={{backgroundPosition:(index%4)*100/3+'% '+Math.floor(index/4)*100/3+'%'}}/>
}
export function Logo({store}:{store?:Store}){
  if(store?.id==='dm')return <span aria-hidden="true" className="logo dmicon">dm</span>
  if(store?.id==='mueller')return <span aria-hidden="true" className="logo micon">M</span>
  if(store&&shops.some(s=>s.id===store.id))return <img className="logo" src={'/'+store.id+'.png'} alt=""/>
  return <span className="logo custom">{store?.name[0]?.toUpperCase()||'?'}</span>
}
export function Sale(){return <span className="sale">Akcija</span>}
export function Promotion({p,prices,qty=1}:{p?:Price,prices:Price[],qty?:number}){
  if(!p||!isSale(p))return null
  const regular=regularFor(prices,p)
  const amount=regular?money(Math.round(regular*qty)):'(ni znano)'
  return <small className="promotion"><span title={regular&&!p.regular?'Zadnja vnesena redna cena za to pakiranje in trgovino':undefined}>{regular&&!p.regular&&p.source!=='Primer'?'Zadnja redna':'Redna'} {amount}</span>
    <span>{p.until?(p.until<day()?'Potekla ':'Akcija do ')+dateText(p.until):'Veljavnost (ni znano)'}</span>
    {p.offer?.card&&<span>{p.offer.card}</span>}{p.offer?.free&&<span>Brez laktoze</span>}</small>
}
export function Empty({title,children}:{title:string,children?:ReactNode}){
  return <div className="empty"><strong>{title}</strong>{children}</div>
}
export function SearchBox({value,change,placeholder,focus=false}:{value:string,change:(v:string)=>void,placeholder:string,focus?:boolean}){
  return <div className="searchbox"><Search size={19}/><input autoFocus={focus} type="search" value={value} onChange={e=>change(e.target.value)} placeholder={placeholder} aria-label={placeholder}/></div>
}
export function Select({children,value,change,label,disabled}:{children:ReactNode,value:string,change:(v:string)=>void,label:string,disabled?:boolean}){
  return <span className="select"><select disabled={disabled} aria-label={label} value={value} onChange={e=>change(e.target.value)}>{children}</select><ChevronDown size={16} aria-hidden="true"/></span>
}
export function Modal({title,close,children}:{title:string,close:()=>void,children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    dialog.querySelector<HTMLInputElement>('[autofocus], [data-focus]')?.focus()
    return ()=>{ dialog.close();document.body.style.overflow=previous }
  },[])
  return <dialog aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div><header className="modalhead"><h2>{title}</h2><button className="iconbtn" aria-label="Zapri" onClick={close}><X size={21}/></button></header>
    <div className="modalbody">{children}</div></div>
  </dialog>
}
export function CheckButton({label,checked,click}:{label:string,checked:boolean,click:()=>void}){
  return <button className="checkbtn" aria-label={label} role="checkbox" aria-checked={checked} onClick={click}><span>{checked&&<Check size={17} strokeWidth={3}/>}</span></button>
}
export function CatalogItem({f,p,onList,onAdd,open,prices}:{prices:Price[],f:Food,p?:Price,onList:boolean,onAdd:()=>void,open:()=>void}){
  return <div className="catalogitem"><button className="foodinfo" onClick={open}><Art index={f.icon}/><span><b>{f.name}</b><small>{f.unit}</small></span></button>
    <button className="catalogprice" onClick={open}>{p?<span>{money(p.cents)}<Promotion p={p} prices={prices}/></span>:<><Tag size={15}/> Cena</>}</button>
    <button className={'iconbtn addcircle '+(onList?'added':'')} aria-label={(onList?'Odstrani s seznama · ':'Na seznam · ')+f.name} onClick={onAdd}>{onList?<Check/>:<Plus/>}</button></div>
}

export type PriceInput={store:string,amount:string,date:string,until:string,sale:boolean,regular:string}
export function freshPrice(store:string):PriceInput{return {store,amount:'',date:day(),until:'',sale:false,regular:''}}
export function PriceFields({stores,val,set,optional=false}:{stores:Store[],val:PriceInput,set:(v:PriceInput)=>void,optional?:boolean}){
  function patch(ch:Partial<PriceInput>){set({...val,...ch})}
  return <>
    <div className="pair">
      <label>Trgovina<Select label="Trgovina" value={val.store} change={store=>patch({store})}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></label>
      <label>Cena za pakiranje (€)<input data-focus={!optional||undefined} required={!optional} inputMode="decimal" placeholder="0,00" value={val.amount} onChange={e=>patch({amount:e.target.value})}/></label>
    </div>
    <div className="seg">
      <button type="button" aria-pressed={!val.sale} onClick={()=>patch({until:'',sale:false,regular:''})}>Redna cena</button>
      <button type="button" aria-pressed={val.sale} onClick={()=>patch({sale:true})}>Akcijska cena</button>
    </div>
    <div className="pair">
      <label>Datum cene<input required type="date" max={day()} value={val.date} onChange={e=>patch({date:e.target.value})}/></label>
      {val.sale&&<label>Akcija do vključno<input type="date" min={val.date} value={val.until} onChange={e=>patch({until:e.target.value})}/></label>}
    </div>
    {val.sale&&<><label className="regularinput">Redna cena za pakiranje (€)<input inputMode="decimal" placeholder="Ni znano" value={val.regular} onChange={e=>patch({regular:e.target.value})}/></label>
    {!val.until&&<small>Če datum izteka ni znan, se akcija upošteva samo na datum cene.</small>}</>}
  </>
}
export function PriceLog({prices,stores,foods,open,allPrices}:{allPrices:Price[],prices:Price[],stores:Store[],foods?:Food[],open?:(id:string)=>void}){
  return <div className="log">{prices.map(p=>{
    const s=stores.find(s=>s.id===p.store)
    const f=foods?.find(f=>f.id===p.food)

    return <button key={p.id} disabled={!open} className="logrow" onClick={()=>open?.(p.food)}>
      {f?<Art index={f.icon}/>:<Logo store={s}/>}
      <span><b>{f?.name||s?.name}</b>
      <small>{f&&s?.name+' · '}{p.pack&&p.pack+' · '}{dateText(p.date)} · {p.source}</small>
      {p.offer&&<small>{p.offer.title}</small>}{p.source!=='Primer'&&<small>Vnos {new Date(p.at).toLocaleDateString('sl-SI')} {new Date(p.at).toLocaleTimeString('sl-SI',{hour:'2-digit',minute:'2-digit'})}</small>}</span>
      <span className="right"><b>{money(p.cents)}</b>{isSale(p)?<Promotion p={p} prices={allPrices}/>:<small>Redna</small>}</span>
    </button>
  })}</div>
}
