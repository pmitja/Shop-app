'use client'

import {useEffect,useState,useRef,useMemo} from 'react'
import { ShoppingBasket, Apple, Store as Shop, History, Settings, ScanLine, Plus, Search, EllipsisVertical, ChevronDown, ChevronRight, Minus, TrendingDown, CircleHelp, X, BookOpen, Pencil, CloudOff, CloudCheck, ArrowDownToLine, Upload, Trash2, Tag, Camera, CheckCheck } from 'lucide-react'
import {type Data,type Food,type Price,type Row,type Store,type Line,type Change, offers, norm, day, uid, money, count, dateText, picture, pics, asCents, isSale, preference, dairyFood, lactoseFree, confirmed} from './model'
import {comparisons,perUnit,differentSize,quantity} from './units'
import {PlanButton,PlanPicker} from './PlanPicker'
import {routes,applyRoute,pickRoute} from './planning'
import {OnlineCart} from './cart'
import {isMarket,type Market} from './online'
import {Pickup,dmItems} from './pickup'
import {useBasket} from './sync'
import {Modal,CheckButton,Art,Logo,Sale,Promotion,Brand,Empty,SearchBox,Select,CatalogItem,PriceFields,PriceLog,freshPrice} from './ui'
import {Scan} from './scan'
import {useFlyers,FlyerPanel,FlyerSettings,RefreshButton} from './flyers/panel'

const nav=[['Seznam',ShoppingBasket],['Moji izdelki',Apple],['Trgovine',Shop],['Zgodovina',History]] as const
const labels=['Nakupovalni seznam','Moji izdelki','Moje trgovine','Zgodovina']
type View='plan'|'online'|'pickup'|'flyers'|'add'|'new'|'edit'|'item'|'price'|'scan'|'info'|'settings'|'store'|'removeDemo'|'finish'|'delete'|'import'|'qty'|'basket'
const titles:Record<View,string>={plan:'Načrt nakupa',online:'Spletna košarica',pickup:'Spletni nakup v dm',flyers:'Ponudbe za moje izdelke',add:'Dodaj na seznam',new:'Nov izdelek',edit:'Uredi izdelek',item:'Podrobnosti izdelka',price:'Vnesi ceno',scan:'Skeniraj',info:'Kako primerjamo cene',settings:'Nastavitve',store:'Trgovina',removeDemo:'Odstranim vzorčne podatke?',finish:'Zaključi nakup',delete:'Odstranim izdelek?',import:'Uvozi podatke',qty:'Spremeni količino',basket:'Opravljen nakup'}
type Write=(change:Omit<Change,'id'>,message?:string)=>void
const priceOrder=(a:Price,b:Price)=>b.date.localeCompare(a.date)||b.at.localeCompare(a.at)

export default function Page({local}:{local:boolean}){
  const state=useBasket()
  return state.data?<App {...state} data={state.data} local={local}/>:<div className="loading"><Brand/></div>
}
function App({data,commit,sync,storageError,refresh,local}:ReturnType<typeof useBasket>&{data:Data,local:boolean}){
  const [page,setPage]=useState(0)
  const [tab,setTab]=useState(0)
  const [store,setStore]=useState('')
  const [market,setMarket]=useState<Market>('dm')
  function online(id:string){if(isMarket(id)){setMarket(id);show('online')}}
  const [query,search]=useState('')
  const [searching,setSearching]=useState(false)
  const [view,show]=useState<View|null>(null)
  const [foodId,setFood]=useState('')
  const [editStore,setEditStore]=useState<Store>()
  const [scanMode,mode]=useState<'receipt'|'label'>('receipt')
  const [basketId,setBasket]=useState('')
  const [backup,setBackup]=useState<Data>()
  const [toast,say]=useState('')
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const flyers=useFlyers(data,commit,sync==='online')
  function openFlyers(){ show('flyers'); void flyers.check() }
  const today=day()
  const plans=useMemo(()=>routes(data,today),[data,today])
  const picked=pickRoute(plans,data.strategy||{threshold:0})
  const route=picked??plans.efficient.at(-1)
  const items=applyRoute(data,plans,route)
  const active=data.stores.filter(s=>s.active)
  const allFoods=data.foods.filter(f=>!f.hidden)
  const webMarkets=active.filter(s=>isMarket(s.id))
  const currentMarket=webMarkets.find(s=>s.id===market)
  const dm=active.find(s=>s.id==='dm')
  const pickup=dm?dmItems(data,items):[]
  const chosen=data.foods.find(f=>f.id===foodId)
  const line=chosen?data.list[chosen.id]:null
  const basket=data.baskets.find(b=>b.id===basketId)
  const storeName=(id:string)=>data.stores.find(s=>s.id===id)?.name||'Brez cene'
  const groups=[...data.stores.map(s=>s.id),'none'].map(id=>{
    const rows=items.filter(r=>(r.store?.id||'none')===id)
    return {id,s:data.stores.find(s=>s.id===id),done:rows.filter(r=>r.line.done).length,n:rows.length,total:rows.reduce((n,r)=>n+r.amount,0)}
  }).filter(g=>g.n)
  const checked=items.filter(r=>r.line.done)
  const priceMissing=items.filter(r=>!r.price).length
  const saved=items.reduce((n,r)=>n+r.saved,0)
  const total=items.reduce((n,r)=>n+r.amount,0)
  const group=groups.find(g=>g.id===store)
  const filtered=items.filter(r=>(!group||(r.store?.id||'none')===store)&&norm(r.f.name+' '+r.f.unit).includes(norm(query)))
  const bought=filtered.filter(r=>r.line.done).length
  const rows=filtered.filter(r=>tab===0||r.line.done===(tab===2))
  const progress=items.length?Math.round(checked.length*100/items.length):0

  function message(text:string){
    say(text)
    if(timer.current) clearTimeout(timer.current)
    timer.current=setTimeout(()=>say(''),3400)
  }
  function reset(){
    search('');setSearching(false);setStore('');setTab(0)
  }
  function go(p:number){ reset();setPage(p);show(null);window.scrollTo(0,0) }
  const save:Write=(change,msg)=>{
    commit(change)
    if(msg)message(msg)
  }
  function open(id:string,v:View='item'){setFood(id);show(v)}
  function scanner(m:'receipt'|'label',id=''){mode(m);open(id,'scan')}
  function update(id:string,line:Line|null,msg?:string){save({lines:[{food:id,line}]},msg)}
  function addOrRemove(f:Food){
    const remove=!!data.list[f.id]
    update(f.id,remove?null:{qty:1,done:false},remove?f.name+' · odstranjeno s seznama':f.name+' · dodano na seznam')
  }
  function filterStore(s:string){ reset();setStore(group?.id===s?'':s);window.scrollTo({top:0,behavior:'smooth'}) }
  function finish(){
    save({basket:{id:uid(),date:day(),lines:checked.map(r=>({food:r.f.id,name:r.f.name,unit:r.f.unit,qty:r.line.qty,price:r.price}))},
      lines:checked.map(r=>({food:r.f.id,line:null}))},'Nakup je shranjen v zgodovini.')
    go(0)
  }
  function exportFile(){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
    a.download='kosarica-'+day()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
  const [error,setError]=useState('')
  useEffect(()=>{setError('')},[view])
  async function importFile(file?:File){
    if(!file) return
    try {
      if(file.size>880000) throw Error()
      const {backup}=await import('./validation')
      setBackup(backup.parse(JSON.parse(await file.text())))
      show('import')
    } catch {setError('Izberi veljavno kopijo Košarice v obliki JSON do 880 kB.')}
  }

  return <>
    <header className="top"><div className="wrap headerbar">
      <button onClick={()=>go(0)} aria-label="Košarica, domov"><Brand/></button>
      <nav aria-label="Glavni meni">{nav.map(([title,Icon],i)=><button key={title} aria-current={page===i?'page':undefined} onClick={()=>go(i)}><Icon size={20}/>{title}</button>)}</nav>
      <button aria-label="Nastavitve" title="Nastavitve" className="gear iconbtn" onClick={()=>show('settings')}><Settings size={22}/></button>
    </div></header>
    <main className="wrap">
      {sync==='login'?<button className="notice" onClick={()=>location.reload()}>Prijavi se znova</button>:
      (sync==='offline'||storageError||sync==='invalid')&&<button className="notice" onClick={()=>void refresh()}><CloudOff size={17}/>{storageError?'Ni prostora v brskalniku. Izvozi kopijo podatkov.':sync==='invalid'?'Vnosa ni mogoče uskladiti. Izvozi kopijo v nastavitvah.':'Brez povezave. Spremembe čakajo na uskladitev. Poskusi znova.'}</button>}
      <div className="pagetop">
        <h1>{labels[page]}</h1>
        <div className={'actions '+(page===0?'shoppingactions':'')}>
          {(page===0||page===2)&&<RefreshButton busy={!!flyers.pending} click={openFlyers}/>}
          {page<2&&<><button className="btn" onClick={()=>scanner(page===0?'receipt':'label')}><ScanLine/>{page===0?'Skeniraj račun':'Skeniraj ceno'}</button>
          <button className="btn primary" onClick={()=>open('',page===0?'add':'new')}><Plus/>Dodaj izdelek</button></>}
          {page===2&&<button className="btn primary" onClick={()=>{setEditStore(undefined);show('store')}}><Plus/>Dodaj trgovino</button>}
          {page===3&&<button className="btn" onClick={()=>scanner('receipt')}><ScanLine/>Skeniraj račun</button>}
        </div>
      </div>
      {page===0&&<div className="layout">
      <section className="panel listpanel" aria-label="Izdelki na seznamu">
        <div className="toolbar">
          <div className="tabs">{['Vse','Za nakup','Kupljeno'].map((t,i)=><button key={i} aria-pressed={tab===i} onClick={()=>setTab(i)}>{t} <span>{[filtered.length,filtered.length-bought,bought][i]}</span></button>)}</div>
          <div className="filters">
            <button aria-label="Išči po seznamu" aria-expanded={searching} className="iconbtn" onClick={()=>{search('');setSearching(!searching)}}>{searching?<X size={20}/>:<Search size={20}/>}</button>
            <label className={'shopfilter '+(group?'selected':'')}><Shop size={17}/><span>{group?storeName(group.id):'Vse trgovine'}</span><ChevronDown size={16}/>
              <select aria-label="Filtriraj po trgovini" value={group?.id||''} onChange={e=>{setStore(e.target.value);setTab(0)}}><option value="">Vse trgovine</option>{groups.map(g=><option key={g.id} value={g.id}>{storeName(g.id)}</option>)}</select>
            </label>
          </div>
        </div>
        {searching&&<div className="inset"><SearchBox focus value={query} change={search} placeholder="Poišči izdelek na seznamu"/></div>}
        {group&&<div className="subfilter"><button onClick={reset}><X size={16}/>{storeName(group.id)}</button><b>{group.s?money(group.total):count(group.n)}</b></div>}
        {group&&isMarket(group.id)&&<button className="textbtn showcart" onClick={()=>online(group.id)}><ShoppingBasket size={17}/>Spletna košarica · {group.s?.name}</button>}
        {rows.map(r=><ListRow key={r.f.id} r={r} prices={data.prices} open={v=>open(r.f.id,v)} update={l=>update(r.f.id,l)}/>)}
        {!rows.length&&<Empty title={items.length?(query?'Ni zadetkov.':tab===2?'Tu še ni kupljenih izdelkov.':'Vse je kupljeno!'):'Kaj manjka doma?'}>
          {items.length>0?<button className="textbtn" onClick={reset}>Prikaži vse izdelke</button>:<button className="btn primary" onClick={()=>show('add')}><Plus/>Dodaj na seznam</button>}
        </Empty>}
        {items.length>0&&<div className="bottomrow"><button className="textbtn" onClick={()=>show('add')}><Plus size={19}/>Dodaj izdelek</button>
        <button className="textbtn" disabled={!checked.length} onClick={()=>show('finish')}><CheckCheck size={19}/>Zaključi nakup</button></div>}
      </section>
      <aside className="side">
        <div className={total>=100000?"summary large":"summary"}>
          <img alt="" className="bag" src="/bag.webp"/>
          <div className="sumcontent"><div className="sumlabel">{checked.length?'Skupaj s kupljenim':'Predvideni znesek'}</div>
            <div className="sumprice">{money(total)}</div>
            <button className="saving" onClick={()=>show('info')}><TrendingDown size={19}/>Prihranek {money(saved)}<CircleHelp size={15}/></button>
          </div>
          <div className="progress" aria-label="Napredek nakupa"><div><span>Kupljeno</span><strong>{checked.length} od {items.length}</strong></div>
          <div className="track"><div style={{width:progress+'%'}}/></div></div>
          {!!priceMissing&&<small>V znesku ni izdelkov brez cene ({priceMissing}).</small>}
          <PlanButton plans={plans} route={route} open={()=>show('plan')}/>
          {!picked&&route&&<small>Za prejšnji načrt manjkajo cene. Prikazan je najcenejši razpoložljivi načrt.</small>}
        </div>
        <section className="panel breakdown"><h2>Po trgovinah</h2>
          {groups.map(g=><button key={g.id} aria-pressed={group?.id===g.id} onClick={()=>filterStore(g.id)} className="group">
            <Logo store={g.s}/><span><b>{storeName(g.id)}</b><small>{g.done===g.n?'Kupljeno · '+g.n:g.done?'Za nakup · '+(g.n-g.done)+' od '+g.n:count(g.n)}</small></span><b className="subtotal">{g.s?money(g.total):'—'}</b><ChevronRight size={18}/></button>)}
          {!!webMarkets.length&&<div className="shoplinks"><b>Spletna košarica</b><div>{webMarkets.map(s=><button key={s.id} className="btn" onClick={()=>online(s.id)}><Logo store={s}/>{s.id==='spar'?'SPAR':s.name}</button>)}</div></div>}
          {!groups.length&&<p>Tu bodo prikazani seznami za posamezne trgovine.</p>}
        </section>
        <Demo data={data} click={()=>show('removeDemo')}/>
      </aside>
      </div>}
      {page===1&&<div className="panel content">
        <div className="tools"><SearchBox placeholder="Išči med svojimi izdelki" change={search} value={query}/><div className="tabs">{['Vsi izdelki','Doma','Na seznamu'].map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>setTab(i)}>{t}</button>)}</div></div>
        <p className="hint">S plusom dodaj, kar ti manjka. Za primerjavo in vnos cen izberi ime izdelka.</p>
        <Catalog {...{allFoods,data,query,open,addOrRemove,tab}}/>
        <Demo data={data} click={()=>show('removeDemo')}/>
      </div>}
      {page===2&&<div className="panel content">
        {!!webMarkets.length&&<div className="shoplinks"><b>Spletna košarica</b><div>{webMarkets.map(s=><button key={s.id} className="btn" onClick={()=>online(s.id)}><Logo store={s}/>{s.id==='spar'?'SPAR · prevzem':s.name}</button>)}</div></div>}
        {dm&&<button className="btn pickbtn" onClick={()=>show('pickup')}><Logo store={dm}/>Spletni nakup in prevzem <ChevronRight size={16}/></button>}
        <p>Na seznamu upoštevamo cene izbranih trgovin. Izbiro lahko kadarkoli spremeniš.</p>
        {data.stores.map(s=><div className="storerow" key={s.id}>
          <Logo store={s}/><div><b>{s.name}</b><small>{count(new Set(data.prices.filter(p=>p.store===s.id&&allFoods.some(f=>f.id===p.food&&confirmed(f,p))).map(p=>p.food)).size)} s ceno</small></div>
          {s.flyer&&<a href={s.flyer} className="textbtn" target="_blank" rel="noopener noreferrer"><BookOpen size={18}/>{s.id==='dm'?'Trgovina':'Letak'}</a>}
          <button className="iconbtn" aria-label={'Uredi · '+s.name} onClick={()=>{setEditStore(s);show('store')}}><Pencil size={18}/></button>
          <button className="switch" aria-label={'Upoštevaj · '+s.name} role="switch" aria-checked={s.active} onClick={()=>{
            if(s.active&&active.length===1){message('Izbrana mora biti vsaj ena trgovina.');return}
            save({stores:[{...s,active:!s.active}]},s.active?'Trgovina je izključena iz primerjave.':'Trgovina je vključena v primerjavo.')
          }}><span/></button>
        </div>)}
        <FlyerSettings model={flyers} data={data} commit={commit} open={()=>show('flyers')}/>
        <p className="hint">Letaki se odprejo na spletnih straneh trgovin. Cene s fotografije ali posnetka zaslona lahko vneseš z možnostjo »Skeniraj ceno«.</p>
        <button className="btn" onClick={()=>scanner('label')}><ScanLine/>Skeniraj ceno</button>
      </div>}
      {page===3&&<div className="panel content">
        <div className="tools"><div className="tabs">{['Vnosi cen','Nakupi'].map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>{setTab(i);search('')}}>{t}</button>)}</div>{tab===0&&<SearchBox placeholder="Izdelek ali trgovina" value={query} change={search}/>}</div>
        {tab===0?<HistoryList {...{data,query,open}}/>:<>{[...data.baskets].reverse().map(b=><button key={b.id} className="logrow" onClick={()=>{setBasket(b.id);show('basket')}}><ShoppingBasket/><span><b>{dateText(b.date)}</b><small>{count(b.lines.length)}</small></span>
          <b className="subtotal">{money(b.lines.reduce((t,l)=>t+Math.round((l.price?.cents||0)*l.qty),0))}</b><ChevronRight size={18}/></button>)}
          {!data.baskets.length&&<Empty title="Ni še zaključenih nakupov.">Po nakupu na seznamu izberi »Zaključi nakup«.</Empty>}</>}
      </div>}
    </main>
    {view&&<Modal key={view} title={view==='item'&&chosen?chosen.name:titles[view]} close={()=>show(null)}>
      {view==='plan'&&<PlanPicker data={data} plans={plans} save={strategy=>{save({strategy},'Seznam je razporejen po trgovinah.');reset();show(null)}}/>}
      {view==='online'&&currentMarket&&<OnlineCart local={local} store={{...currentMarket,id:market}} rows={items} commit={commit}/>}
      {view==='pickup'&&<Pickup transfer={()=>online('dm')} data={data} items={pickup} add={name=>{go(0);open(name,'new')}}/>}
      {view==='flyers'&&<FlyerPanel data={data} commit={commit} model={flyers} catalog={()=>go(1)}/>}
      {view==='add'&&<Picker {...{allFoods,data,addOrRemove,open}} done={()=>{go(0)}}/>}
      {(view==='new'||(view==='edit'&&chosen))&&<FoodForm initial={view==='edit'?chosen:undefined} data={data} prefill={view==='new'?foodId:''} onList={page===0} save={(ch,msg)=>{save(ch,msg);show(null);reset()}}/>}
      {view==='price'&&chosen&&<PriceForm f={chosen} data={data} save={(ch,msg)=>{save(ch,msg);show('item')}} scan={()=>scanner('label',foodId)}/>}
      {view==='qty'&&chosen&&line&&<Quantity f={chosen} line={line} save={l=>{update(foodId,l);show(null)}}/>}
      {view==='item'&&chosen&&<Details f={chosen} data={data} show={show} toggle={()=>{addOrRemove(chosen);show(null)}}/>}
      {view==='delete'&&chosen&&<><p>Izdelek »{chosen.name}« bo odstranjen iz zbirke in s seznama. Pretekli vnosi cen bodo ostali v zgodovini.</p>
        <button className="btn danger full" onClick={()=>{save({foods:[{...chosen,hidden:true}],lines:[{food:chosen.id,line:null}]},'Izdelek je odstranjen.');show(null)}}>Odstrani izdelek</button></>}
      {view==='scan'&&<Scan data={data} initial={scanMode} foodId={foodId} storeId={group?.s?.id} save={(ch,msg)=>{save(ch,msg);go(0)}}/>}
      {view==='store'&&<StoreForm initial={editStore} data={data} save={(ch,msg)=>{save(ch,msg);show(null)}}/>}
      {view==='finish'&&<><p>V zgodovino se bo shranil nakup za {money(checked.reduce((n,r)=>n+r.amount,0))}. Kupljeni izdelki ({checked.length}) bodo umaknjeni s seznama, preostali bodo ostali na njem.</p>
        {checked.some(r=>!r.price)&&<p>Izdelki brez cene niso vključeni v znesek.</p>}
        <button className="btn primary full" onClick={finish}>Shrani nakup</button></>}
      {view==='basket'&&basket&&<><p>{dateText(basket.date)}</p>{basket.lines.map(l=><div className="logrow" key={l.food}><span><b>{l.name}</b><small>{l.qty} × {l.unit} · {storeName(l.price?.store||'')}</small><Promotion p={l.price} prices={data.prices} qty={l.qty}/></span><b className="subtotal">{l.price?money(Math.round(l.qty*l.price.cents)):'—'}</b></div>)}
        <button className="btn full" onClick={()=>{save({lines:basket.lines.filter(l=>allFoods.some(f=>f.id===l.food)&&!data.list[l.food]).map(l=>({food:l.food,line:{qty:l.qty,done:false}}))},'Manjkajoči izdelki so dodani.');go(0)}}><Plus/>Ponovi nakup</button></>}
      {view==='info'&&<><p>Pri vsakem izdelku primerjamo zadnje vnesene cene istega pakiranja v izbranih trgovinah. Po izteku akcije uporabimo zadnjo še veljavno ceno. Neznan rok pomeni, da akcija šteje le na dan opažanja. Na seznamu sta prikazani ceni za izbrano količino, v podrobnostih za eno pakiranje.</p>
        <p>Prihranek sešteva pozitivne razlike do naslednje cene za izbrano količino. V načrtu nakupa primerjamo zneske za še nekupljene izdelke. Če izbereš manj trgovin, lahko za nekatere izdelke plačaš več. Prevoz in izdelki brez primerljive cene niso vključeni.</p>
        <p>Znesek je ocena. Izberi izdelek za pregled cen in datumov.</p>{data.demo&&<p>Cene vzorčnih izdelkov so izmišljene. Ko vpišeš svojo ceno za vzorčni izdelek, se njegove vzorčne cene izbrišejo.</p>}</>}
      {view==='settings'&&<><div className="status"><CloudCheck size={22}/>{sync==='online'?'Podatki so usklajeni':sync==='loading'?'Povezovanje …':'Podatki čakajo na uskladitev'}</div>
        <p>Podatki se shranjujejo v Neon. Na drugi napravi se prijavi z istim računom. Samodejno polnjenje spletne košarice je na voljo v lokalni aplikaciji na računalniku.</p>
        <button className="btn full" onClick={async()=>{
          try{
            const r=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
            if(!r.ok)throw Error()
            const key='kosarica.local.v2'
            if(!JSON.parse(localStorage.getItem(key)||'{}').queue?.length)localStorage.removeItem(key)
            localStorage.setItem('signed-out',String(Date.now()))
            location.reload()
          }catch{setError('Odjava ni uspela. Preveri povezavo.')}
        }}>Odjavi se</button>
        <button className="btn full" onClick={exportFile}><ArrowDownToLine/>Izvozi varnostno kopijo</button>
        <label className="btn full filebtn"><Upload/>Uvozi varnostno kopijo<input type="file" accept=".json,application/json" onChange={e=>void importFile(e.target.files?.[0])}/></label>
        {error&&<p className="error">{error}</p>}
        <Demo data={data} click={()=>show('removeDemo')}/></>}
      {view==='import'&&backup&&<><p>Kopija vsebuje {count(backup.foods.length)} in bo nadomestila trenutne podatke na vseh povezanih napravah.</p>
        <button className="btn danger full" onClick={()=>{save({replace:backup},'Kopija je uvožena.');go(0)}}>Nadomesti podatke</button></>}
      {view==='removeDemo'&&<><p>Odstranjeni bodo le vzorčni izdelki in izmišljene cene. Tvoji vnosi bodo ostali.</p>
        <button className="btn primary full" onClick={()=>{save({clearDemo:true},'Vzorčni podatki so odstranjeni.');go(0)}}>Odstrani primer</button></>}
    </Modal>}
    {toast&&<div role="status" className="toast" key={toast}>{toast}</div>}
  </>
}

function Demo({data,click}:{data:Data,click:()=>void}){
  return data.demo?<div className="demo"><span>Vzorčni izdelki in cene</span><button onClick={click}>Odstrani primer</button></div>:null
}
function ListRow({r,open,update,prices}:{prices:Price[],r:Row,open:(v:View)=>void,update:(l:Line)=>void}){
  const {f,line,price,store}=r
  const toggle=()=>update(line.done?{qty:line.qty,done:false}:{...line,done:true,paid:price})
  return <div className={'listrow '+(line.done?'done ':'')+(price&&isSale(price)?'haspromo':'')}>
    <CheckButton label={'Kupljeno · '+f.name} checked={line.done} click={toggle}/>
    <button className="foodinfo" onClick={()=>open('item')}><Art index={f.icon}/>
      <span className="foodtext"><span className="name"><b>{f.name}</b>{price&&isSale(price)&&<Sale/>}</span><small>{f.unit}</small><Promotion p={price} prices={prices} qty={line.qty}/></span>
    </button>
    <div className="stepper">
      <button aria-label={'Zmanjšaj · '+f.name} disabled={line.qty<=1} onClick={()=>update({...line,qty:Math.max(1,line.qty-1)})}><Minus size={15}/></button>
      <button aria-label={'Količina · '+f.name} onClick={()=>open('qty')}>{line.qty.toLocaleString('sl-SI')}</button>
      <button aria-label={'Povečaj · '+f.name} disabled={line.qty>9998} onClick={()=>update({...line,qty:line.qty+1})}><Plus size={15}/></button>
    </div>
    <button className="rowstore" onClick={()=>open(price?'item':'price')}><Logo store={store}/>{store?.name||'Brez cene'}</button>
    <button className={'amount '+(!price?'textbtn':'')} title={price?'Primerjaj cene':'Dodaj ceno'} onClick={()=>open(price?'item':'price')}>{price?money(r.amount):'+ Cena'}</button>
    <button className="iconbtn more" onClick={()=>open('item')} aria-label={'Možnosti · '+f.name}><EllipsisVertical size={20}/></button>
  </div>
}

type CatalogProps={allFoods:Food[],data:Data,open:(id:string,v?:View)=>void,addOrRemove:(f:Food)=>void}
function Catalog({allFoods,data,query,open,addOrRemove,tab=0}:CatalogProps&{tab?:number,query:string}){
  const foods=allFoods.filter(f=>norm(f.name+' '+f.unit).includes(norm(query))&&(tab===0||!!data.list[f.id]===(tab===2)))
  return foods.length?<div className="catalog">{foods.map(f=><CatalogItem key={f.id} f={f} prices={data.prices} onList={!!data.list[f.id]} p={offers(data,f.id)[0]} open={()=>open(f.id)} onAdd={()=>addOrRemove(f)}/>)}</div>:
    <Empty title={query?'Ni zadetkov med tvojimi izdelki.':'Tu še ni izdelkov.'}/>
}

function Picker({done,...props}:CatalogProps&{done:()=>void}){
  const [query,search]=useState('')
  return <>
    <SearchBox focus placeholder="Poišči ali vpiši nov izdelek" value={query} change={search}/>
    <button className="textbtn newfood" onClick={()=>props.open(query.trim().slice(0,100),'new')}><Plus size={19}/>{query.trim()?'Dodaj nov izdelek »'+query.trim()+'«':'Dodaj nov izdelek'}</button>
    <Catalog {...props} query={query}/>
    <div className="stickybottom"><button className="btn primary full" onClick={done}>Prikaži seznam ({Object.keys(props.data.list).length})</button></div>
  </>
}

function HistoryList({data,query,open}:{data:Data,query:string,open:(id:string)=>void}){
  const [limit,more]=useState(50)
  const prices=data.prices.filter(p=>{
    const f=data.foods.find(f=>f.id===p.food)
    return f&&confirmed(f,p)&&norm(f.name+' '+data.stores.find(s=>s.id===p.store)?.name).includes(norm(query))
  }).reverse().sort(priceOrder)
  return prices.length?<><PriceLog allPrices={data.prices} prices={prices.slice(0,limit)} stores={data.stores} foods={data.foods} open={open}/>{prices.length>limit&&<button className="btn full" onClick={()=>more(limit+50)}>Prikaži več</button>}</>:<Empty title={query?'Ni zadetkov.':'Ni še vnesenih cen.'}/>
}

function Quantity({f,line,save}:{f:Food,line:Line,save:(l:Line)=>void}){
  const [val,set]=useState(String(line.qty).replace('.',','))
  const n=Number(val.replace(',','.'))
  return <form onSubmit={e=>{e.preventDefault();save({...line,qty:n})}}><label>{f.name} · {f.unit}<input data-focus inputMode="decimal" value={val} onChange={e=>set(e.target.value)}/></label>
    <button className="btn primary full" disabled={!/^\d{1,4}([.,]\d{1,3})?$/.test(val)||n<=0||n>9999}>Shrani količino</button></form>
}

function Details({data,f,show,toggle}:{data:Data,f:Food,show:(v:View)=>void,toggle:()=>void}){
  const options=comparisons(data,f)
  const log=data.prices.filter(p=>p.food===f.id&&confirmed(f,p)).reverse().sort(priceOrder)
  const [history,set]=useState(false)
  const [limit,more]=useState(20)
  const line=data.list[f.id]
  return <>
    <div className="itemtitle"><Art index={f.icon}/><span><b>{f.unit}</b>{(dairyFood(f.name)||preference(f)==='only')&&<small className="green">{preference(f)==='only'?'Samo brez laktoze':preference(f)==='prefer'?'Prednost ima različica brez laktoze':'Vse različice'}</small>}<small>{f.sample?'Vzorčni izdelek':f.hidden?'Odstranjeni izdelek':line?line.done?'Kupljeno':'Na seznamu':'Doma'}</small></span>
      {!f.hidden&&<button className="iconbtn" aria-label="Uredi izdelek" onClick={()=>show('edit')}><Pencil size={18}/></button>}</div>
    <div className="tabs"><button aria-pressed={!history} onClick={()=>set(false)}>Primerjava cen</button><button aria-pressed={history} onClick={()=>set(true)}>Zgodovina ({log.length})</button></div>
    {history?<><PriceLog allPrices={data.prices} prices={log.slice(0,limit)} stores={data.stores}/>{log.length>limit&&<button className="btn full" onClick={()=>more(limit+20)}>Prikaži več</button>}</>:options.map(({p,unit})=>{
      const s=data.stores.find(s=>s.id===p.store)
      return <div key={p.id} className="logrow"><Logo store={s}/><span><b>{s?.name}</b>
      <small>{p.pack||f.unit}{p.pack?' · Drugo pakiranje':''}</small>
      {isSale(p)?<><small className="orange">Akcija · {p.source}</small><Promotion p={p} prices={data.prices}/></>:<small>{p.source==='Splet'?'Splet':'Redna'} · {dateText(p.date)}</small>}{p.offer&&<a href={p.offer.link} className="deal-link" target="_blank" rel="noopener noreferrer">{p.offer.title}</a>}</span>
      <span className="right"><b>{money(p.cents)}</b>{unit&&<small>{unit.label}</small>}{options.length>1&&(unit?unit.value===options[0].unit?.value:p.cents===options[0].p.cents)&&<small className="green">{unit?'Najceneje na '+unit.unit:'Najceneje'}</small>}</span></div>
    })}
    {!history&&options.some(o=>o.p.pack)&&<p className="hint">Primerjava je urejena po ceni na enoto. Načrt upošteva tvoje pakiranje, da ostane količina na seznamu enaka.</p>}
    {!(history?log:options).length&&<p>Ni {history?'vnosov':'veljavnih cen v izbranih trgovinah'}.</p>}
    {!f.hidden&&<>
      {data.stores.some(s=>s.id==='dm'&&s.active)&&!f.sample&&<a target="_blank" rel="noopener noreferrer" className="textbtn" href={options.find(o=>o.p.store==='dm'&&!o.p.pack)?.p.offer?.link||'https://www.dm.si/search?query='+encodeURIComponent(f.name+' '+f.unit)}>Odpri v dm <ChevronRight size={16}/></a>}
      <button className="btn primary full" onClick={()=>show('price')}><Tag/>Vnesi novo ceno</button>
      <button className="btn full" onClick={toggle}>{line?<Minus/>:<Plus/>}{line?'Odstrani s seznama':'Dodaj na seznam'}</button>
      <button className="textbtn delete" onClick={()=>show('delete')}><Trash2 size={16}/>Odstrani iz mojih izdelkov</button>
    </>}
  </>
}
function FoodForm({initial,data,prefill,onList,save}:{initial?:Food,data:Data,prefill:string,onList:boolean,save:Write}){
  const active=data.stores.filter(s=>s.active)
  const [name,set]=useState(initial?.name??prefill)
  const [unit,pack]=useState(initial?.unit??'')
  const [icon,pick]=useState(initial?.icon)
  const [dairy,setDairy]=useState<Food['dairy']>(initial?.dairy)
  const strict=lactoseFree(name+' '+unit)
  const [icons,expand]=useState(false)
  const [add,toggle]=useState(onList)
  const [price,setPrice]=useState(freshPrice(active[0].id))
  const [error,warn]=useState('')
  return <form onSubmit={e=>{
    e.preventDefault()
    const amount=asCents(price.amount)
    if(!name.trim())return warn('Vpiši ime izdelka.')
    const u=unit.trim()||'1 kos'
    if(data.foods.some(f=>!f.hidden&&f.id!==initial?.id&&norm(f.name)===norm(name)&&norm(f.unit)===norm(u))) return warn('Ta izdelek že imaš. Preveri tudi velikost pakiranja.')
    if(price.regular&&(!amount||asCents(price.regular)<=amount))return warn('Redna cena naj bo višja od akcijske cene.')
    if(price.amount&&!amount)return warn('Vpiši ceno, na primer 1,29.')
    const f:Food={id:initial?.id||uid(),name:name.trim(),unit:u,icon:icon??picture(name),sample:false,web:initial&&initial.unit===u&&initial.name===name.trim()&&initial.dairy===(strict?'only':dairy)?initial.web:undefined,dairy:strict?'only':dairy,accepted:initial&&initial.unit===u&&initial.name===name.trim()?initial.accepted:undefined}
    save({foods:[f],lines:!initial&&add?[{food:f.id,line:{qty:1,done:false}}]:[],
      prices:amount?[{id:uid(),food:f.id,store:price.store,date:price.date,until:price.until||undefined,promo:price.sale,regular:asCents(price.regular)||undefined,at:new Date().toISOString(),cents:amount,source:'Ročno'}]:[]},
      initial?'Spremembe so shranjene.':add?'Izdelek je dodan na seznam.':'Izdelek je shranjen.')
  }}>
    <div className="formtitle"><button type="button" className="artselect" aria-label="Izberi ilustracijo" onClick={()=>expand(!icons)}><Art index={icon??picture(name)}/><ChevronDown size={16}/></button>
    <label>Ime izdelka<input data-focus required maxLength={100} placeholder="Npr. Vaniljev puding" value={name} onChange={e=>set(e.target.value)}/></label></div>
    {icons&&<div className="picgrid">{pics.map((p,i)=><button type="button" key={p} aria-label={p} onClick={()=>{pick(i);expand(false)}}><Art index={i}/></button>)}</div>}
    <label>Pakiranje ali enota<input placeholder="Npr. 200 g, 1 l ali 1 kos" value={unit} maxLength={100} onChange={e=>pack(e.target.value)}/></label>
    {(strict||dairyFood(name))&&<label>Izdelki v letakih<Select label="Mlečni izdelki" disabled={strict} value={strict?'only':dairy??'prefer'} change={v=>setDairy(v as Food['dairy'])}>
      <option value="prefer">Prednost imajo izdelki brez laktoze</option><option value="only">Samo brez laktoze</option><option value="any">Obe različici</option></Select></label>}
    {!initial&&<>
      <label className="checklabel"><input type="checkbox" checked={add} onChange={()=>toggle(!add)}/>Dodaj na nakupovalni seznam</label>
      <h3>Cena <small>· neobvezno</small></h3>
      <PriceFields stores={active} val={price} set={setPrice} optional/>
    </>}
    {error&&<p className="error">{error}</p>}
    <button className="btn primary full">{initial?'Shrani spremembe':'Shrani izdelek'}</button>
  </form>
}

function PriceForm({f,data,save,scan}:{f:Food,data:Data,save:Write,scan:()=>void}){
  const active=data.stores.filter(s=>s.active)
  const [price,set]=useState(freshPrice(active[0].id))
  const [size,resize]=useState(f.unit)
  const other=differentSize(f,size)
  const unit=perUnit(asCents(price.amount),size)
  const [error,warn]=useState('')
  return <form onSubmit={e=>{
    e.preventDefault()
    const amount=asCents(price.amount)
    if(price.regular&&asCents(price.regular)<=amount)return warn('Redna cena naj bo višja od akcijske cene.')
    if(!amount)return warn('Vpiši pozitivno ceno, na primer 1,29.')
    if(size.trim()!==f.unit&&!other&&(!quantity(size)||quantity(size)?.key!==quantity(f.unit)?.key))return warn('Vnesi pakiranje z enako vrsto enote kot na seznamu.')
    save({foods:f.sample?[{...f,sample:false}]:[],prices:[{id:uid(),pack:other?size.trim():undefined,store:price.store,date:price.date,until:price.until||undefined,promo:price.sale,regular:asCents(price.regular)||undefined,
      food:f.id,at:new Date().toISOString(),source:'Ročno',cents:amount}]},'Cena je shranjena.')
  }}>
    <div className="itemtitle"><Art index={f.icon}/><span><b>{f.name}</b><small>{f.unit}</small></span></div>
    {quantity(f.unit)&&<label>Pakiranje v trgovini<input value={size} onChange={e=>resize(e.target.value)} maxLength={100} required/></label>}
    <PriceFields stores={active} val={price} set={set}/>
    {unit&&asCents(price.amount)>0&&<p className="hint">{unit.label}{other?' · Drugo pakiranje se shrani za primerjavo.':''}</p>}
    {error&&<p className="error">{error}</p>}
    <button className="btn primary full">Shrani ceno</button><button type="button" className="btn full" onClick={scan}><Camera/>Skeniraj ceno</button>
  </form>
}
function StoreForm({initial,data,save}:{initial?:Store,data:Data,save:Write}){
  const [name,set]=useState(initial?.name||'')
  const [error,warn]=useState('')
  const [url,link]=useState(initial?.flyer||'')
  return <form onSubmit={e=>{
    e.preventDefault()
    if(data.stores.some(s=>s.id!==initial?.id&&norm(s.name)===norm(name)))return warn('To trgovino že imaš.')
    if(!name.trim())return warn('Vpiši ime trgovine.')
    if(url&&!url.startsWith('https://'))return warn('Povezava naj se začne s https://')
    save({stores:[{id:initial?.id||uid(),name:name.trim(),webDaily:initial?.webDaily,card:initial?.card,active:initial?.active??true,flyer:url.trim()||undefined}]},'Trgovina je shranjena.')
  }}>
    <label>Ime trgovine<input data-focus maxLength={65} required value={name} onChange={e=>set(e.target.value)}/></label>
    <label>Povezava do letaka (neobvezno)<input type="url" maxLength={500} placeholder="https://" value={url} onChange={e=>link(e.target.value)}/></label>
    {error&&<p className="error">{error}</p>}<button className="btn primary full">Shrani trgovino</button>
  </form>
}
