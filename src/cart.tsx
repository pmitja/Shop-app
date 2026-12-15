import {useEffect,useRef,useState} from 'react'
import {Check,Copy,ChevronRight,ExternalLink,LoaderCircle,Search,ShoppingCart} from 'lucide-react'
import {type Change,type Food,type ProductLink,type Row,type Store,foodKey,money} from './model'
import {type Market,type Progress,type CartEntry,chosenProduct,shopRows,sku,type SearchProduct,type PackConfirmation,alternatePack,confirmedCount,searchMatches,searchURL,transferSize,displayWeight} from './online'
import {perUnit} from './units'
import {Logo} from './ui'

type Props={local:boolean,store:Store&{id:Market},rows:Row[],commit:(c:Omit<Change,'id'>)=>void}
async function request<T>(op:string,store:Market,body:object={}):Promise<T>{
  const res=await fetch(op==='shop-search'?'/api/shop-search':'/api/shop/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({store,...body}),signal:AbortSignal.timeout(36000)})
  if(!res.ok)throw Error(res.status===403?'Odpri Košarico na računalniku, kjer je zagnan strežnik.':res.status===401?'Prijavi se znova.':'Trgovina se ni odzvala. Poskusi znova.')
  return res.json()
}
type Options={term?:string,results?:SearchProduct[],confirmation?:PackConfirmation,loading?:boolean,error?:string}
export function OnlineCart({store,rows,commit,local}:Props){
  const [copied,mark]=useState('')
  const key=store.id
  const pending=rows.filter(r=>!r.f.sample&&!r.line.done&&!r.f.hidden)
  const [picked,pick]=useState(()=>shopRows(rows,key).map(r=>r.f.id))
  const [extra,expand]=useState(!picked.length)
  const [options,setOptions]=useState<Record<string,Options>>({})
  const [progress,setProgress]=useState<Progress|null>()
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const alive=useRef(true)
  const selected=pending.filter(r=>picked.includes(r.f.id))
  const unselected=pending.filter(r=>!picked.includes(r.f.id))
  const linked=selected.map(r=>({row:r,item:chosenProduct(r,key)}))
  const ready:CartEntry[]=linked.flatMap(({row:{line,f},item})=>{
    if(!item)return []
    const count=confirmedCount(f,line.qty,item,key,options[f.id]?.confirmation)
    return count?[{url:item.url,title:item.title,id:f.id,qty:count}]:[]
  })
  const dup=new Set(ready.map(i=>sku(key,i.url))).size!==ready.length
  const locked=!!progress&&progress.phase!=='closed'
  const inFlight=Object.values(options).some(o=>o.loading)
  const idle=!locked&&!busy&&!inFlight
  const complete=progress?.phase==='finished'
  const done=Object.values(progress?.results||{}).filter(x=>x.state==='done').length
  async function send(op:string,body:object={}){
    wait(true);warn('')
    try{
      const latest=await request<Progress|null>(op,key,body)
      if(latest&&latest.phase!=='closed'&&latest.id!==progress?.id){pick(latest.rows);expand(false)}
      setProgress(latest)
    }
    catch(e){warn((e as Error).message)}
    finally{wait(false)}
  }
  useEffect(()=>{
    alive.current=true
    if(local)void send('status')
    return ()=>{alive.current=false}
  },[])
  useEffect(()=>{
    if(!progress||busy||error||progress.phase==='closed')return
    const t=setTimeout(()=>void send('status'),progress.phase==='running'?1300:4500)
    return ()=>clearTimeout(t)
  },[progress,busy,error])
  function patch(f:Food,value:Options){
    setOptions(old=>({...old,[f.id]:{...old[f.id],...value}}))
  }
  async function lookup(f:Food){
    const term=options[f.id]?.term??f.name
    patch(f,{loading:true,error:'',results:undefined,term})
    try{
      const data=await request<SearchProduct[]>(local?'search':'shop-search',key,{term})
      const qty=rows.find(r=>r.f.id===f.id)!.line.qty
      const results=searchMatches(f,qty,term,key,data)
      patch(f,{results,loading:false})
    }catch(e){patch(f,{loading:false,error:(e as Error).message})}
  }
  function choose(f:Food,item:SearchProduct,confirmation?:PackConfirmation){
    if(item.unavailable)return
    const saved:ProductLink={url:item.url,title:item.title}
    if(confirmation)saved.alternativeFor=foodKey(f)
    if(f.web?.[key]?.url!==saved.url||f.web[key].title!==saved.title||f.web[key].alternativeFor!==saved.alternativeFor)
      commit({foods:[{...f,web:{...f.web,[key]:saved}}]})
    patch(f,{term:undefined,results:undefined,error:'',confirmation})
  }
  return <section className="online">
    <div className="onintro"><Logo store={store}/><b>{store.name} · {key==='spar'?'Osebni prevzem':'Spletni nakup'}</b></div>
    <p className="hint">Izbrani so še nekupljeni izdelki za {store.name}. Iskanje pošlje trgovini ime izdelka. Izberi pravo pakiranje, da si ga zapomnimo. Izdelke za ročni nakup odkljukaj.</p>
    {!local&&<p className="hint">Na tej napravi odpri povezave do izdelkov in jih dodaj v trgovini. Samodejni prenos v Brave deluje v lokalni Košarici na računalniku.</p>}
    {!pending.length&&<p>Dodaj svoje izdelke na nakupovalni seznam. Vzorčni in kupljeni izdelki so izključeni.</p>}
    {idle&&linked.filter(x=>!x.item).length>1&&<button className="textbtn" onClick={async()=>{
       for(const {row,item} of linked){
         if(!alive.current)break
         if(!item&&!options[row.f.id]?.results)await lookup(row.f)
       }
    }}><Search size={16}/>Poišči manjkajoče izdelke</button>}
    {linked.map(({row:{f,line},item})=>{
      const o=options[f.id]||{}
      const status=progress?.results[f.id]
      const editing=!item||o.term!==undefined
      const size=item?transferSize(f,line.qty,item.title,key):undefined
      const savedAlt=item&&alternatePack(f,line.qty,item.title,key)
      const chosenCount=item&&confirmedCount(f,line.qty,item,key,o.confirmation)
      const target=o.results?.map(d=>alternatePack(f,line.qty,d.title,key)).find(Boolean)
      function packButtons(product:ProductLink,alt:NonNullable<typeof savedAlt>,selected?:number){
        return <div className="packbuttons">
          {alt.choices.map(c=><button key={c.count} disabled={inFlight||busy} aria-pressed={selected===c.count}
            onClick={()=>choose(f,product,{url:product.url,requested:alt.requested,count:c.count})}>
            <span>{c.label}</span><small>{c.difference}</small>
          </button>)}
        </div>
      }
      function quote({title,quote,unavailable}:SearchProduct){
        if(!quote||unavailable)return null
        const rate=quote.kilo?money(quote.kilo)+' / kg':perUnit(quote.cents,title)?.label
        return <small>{money(quote.cents)}{rate&&' · '+rate}</small>
      }
      function conversion(title:string){
        const {step,count,total,valid}=transferSize(f,line.qty,title,key)
        if(!step)return null
        return valid?<small className="green">{count} × {displayWeight(step)} = {displayWeight(total)}</small>:
          <small>SPAR omogoča nakup po {displayWeight(step)}. Prilagodi količino na seznamu ali izdelek odkljukaj.</small>
      }
      return <div key={f.id} className="onrow">
        <label className="checklabel"><input type="checkbox" checked disabled={locked||busy||inFlight} onChange={()=>pick(v=>v.filter(id=>id!==f.id))}/>
          <b>{f.name}</b><span>{line.qty.toLocaleString('sl-SI')} × {f.unit}</span></label>
        {size&&!savedAlt&&!size.valid&&!size.step&&<small>Za prenos vnesi celo število pakiranj od 1 do 100 ali izdelek odkljukaj.</small>}
        {item&&<div className="onlinechosen">
          <a target="_blank" rel="noopener noreferrer" href={item.url}>{item.title} <ExternalLink size={13}/></a>
          {!locked&&<button className="textbtn" disabled={inFlight} onClick={()=>patch(f,{term:editing?undefined:f.name})}>{editing?'Prekliči':'Spremeni'}</button>}
        </div>}
        {!local&&!item&&<a className="textbtn" target="_blank" rel="noopener noreferrer" href={searchURL(key,o.term||f.name)}>Odpri v trgovini <ExternalLink size={14}/></a>}
        {item&&conversion(item.title)}
        {item&&savedAlt&&!editing&&!locked&&<>
          <small>Na seznamu imaš {savedAlt.goal}. {chosenCount?'Izbrana količina velja samo za ta nakup.':'Izberi količino za ta nakup.'}</small>
          {packButtons(item,savedAlt,chosenCount)}
        </>}
        {locked&&<small className={status?.state==='done'?'green':''}>{status?.state==='wait'&&progress.phase==='waiting'?'Čaka na izbiro prevzema':progress.current===f.id&&progress.phase==='running'&&status?.state!=='done'?'Dodajam …':status?.note||'Na vrsti'}</small>}
        {editing&&!locked&&<>
          <form className="onsearch" onSubmit={e=>{e.preventDefault();void lookup(f)}}>
            <input aria-label={'Iskanje · '+f.name} placeholder="Ime izdelka" maxLength={120} required value={o.term??f.name} onChange={e=>patch(f,{term:e.target.value,results:undefined,error:''})}/>
            <button disabled={inFlight||busy} className="btn">{o.loading?<LoaderCircle className="spinning"/>:<Search/>}Poišči</button>
          </form>
          {o.error&&<small role="alert">{o.error}</small>}
          {o.results?.length===0&&<small>Ni ustreznega zadetka. Preveri ime in pakiranje. Pri tehtanih izdelkih vnesi težo v g ali kg.</small>}
          {target&&<small>Na seznamu imaš <b>{target.goal}</b>. Pri drugih pakiranjih izberi količino samo za ta nakup.</small>}
          {!!o.results?.length&&<div className="suggest">
            {o.results.map(d=>{
              const alt=alternatePack(f,line.qty,d.title,key)
              if(d.unavailable||alt)return <div key={d.url} className="packoption">
                <a target="_blank" rel="noopener noreferrer" href={d.url}>{d.title} <ExternalLink size={14}/></a>
                {quote(d)}
                {d.unavailable?<small>Ni na voljo</small>:alt&&packButtons(d,alt)}
              </div>
              return <div key={d.url}><button disabled={inFlight||!transferSize(f,line.qty,d.title,key).valid} onClick={()=>choose(f,d)}><Check size={16}/><span>{d.title}{quote(d)}{conversion(d.title)}</span></button><a aria-label={'Odpri '+d.title} href={d.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/></a></div>
            })}
          </div>}
          {(local||item)&&(o.error||o.results?.every(d=>d.unavailable))&&<a className="textbtn" href={searchURL(key,o.term||f.name)} target="_blank" rel="noopener noreferrer">Preveri v trgovini <ExternalLink size={13}/></a>}
        </>}
      </div>
    })}

    {!locked&&!!unselected.length&&<>
      <button className="textbtn" aria-expanded={extra} onClick={()=>expand(!extra)}><ChevronRight size={17}/>{extra?'Skrij druge izdelke':'Dodaj še s seznama'} ({unselected.length})</button>
      {extra&&<div className="onextra">
        {unselected.map(r=><label key={r.f.id} className="checklabel"><input type="checkbox" checked={false} disabled={inFlight||busy} onChange={()=>pick(v=>[...v,r.f.id])}/>{r.f.name} · {r.f.unit}<small>{r.store?.name||'Brez cene'}</small></label>)}
      </div>}
    </>}
    {dup&&<p role="alert">Dve vrstici sta povezani z istim izdelkom. Eno odkljukaj in združi količini na seznamu.</p>}
    <div className="stickybottom onbottom" aria-live="polite">
      {error&&<><p role="alert">{error}</p><button className="textbtn" onClick={()=>void send('status')}>Preveri stanje</button></>}
      {!local&&!!selected.length&&<>
        <button className="btn primary full" onClick={async()=>{
          const list=linked.map(({row:{line,f},item})=>{
            const n=item&&confirmedCount(f,line.qty,item,key,options[f.id]?.confirmation)
            return n&&item?n+' × '+item.title:line.qty+' × '+f.name+' · '+f.unit
          })
          try{await navigator.clipboard.writeText(list.join('\n'));mark('Seznam je kopiran.')}catch{mark('Kopiranje ni na voljo v tem brskalniku.')}
        }}><Copy/>Kopiraj seznam za {store.name}</button>
        {copied&&<small>{copied}</small>}
      </>}
      {local&&!locked&&!!selected.length&&<>
        {progress?.phase==='closed'&&<small>{progress.note||'Okno trgovine je zaprto. Ponovni prenos odpre novo košarico.'}</small>}
        <small>Pripravljeno {ready.length} od {selected.length}. V ločenem oknu trgovine pregledaš cene in sama oddaš naročilo.</small>
        <button className="btn primary full" disabled={!idle||dup||progress===undefined||!!error||ready.length!==selected.length||selected.some(r=>options[r.f.id]?.term!==undefined&&!!chosenProduct(r,key))} onClick={()=>void send('start',{items:ready})}>
          <ShoppingCart/>Napolni košarico {key==='spar'?'SPAR':store.name}
        </button>
      </>}
      {locked&&<>
        {progress.phase==='running'&&<p>{done===progress.rows.length?'Preverjam košarico …':'Polnim košarico …'} Dodano {done} od {progress.rows.length}.</p>}
        {complete&&<p><b>Potrjeno {done} od {progress.rows.length}.</b> {done<progress.rows.length?'Preveri izdelke brez potrditve.':'Preveri cene in količine v trgovini.'}{key==='spar'?' Preveri tudi embalažo.':' Za osebni prevzem izberi prodajalno.'} Naročilo še ni oddano.</p>}
        {progress.note&&<p>{progress.note}</p>}
        {progress.phase==='waiting'&&<button className="btn primary full" disabled={busy} onClick={()=>void send('resume',{id:progress.id})}>Nadaljuj</button>}
        <button className="btn full" disabled={busy} onClick={()=>void send('focus')}><ExternalLink/>Prikaži okno {store.name}</button>
        {complete&&<small>Za novo košarico najprej zapri okno trgovine.</small>}
      </>}
    </div>
  </section>
}
