import {useEffect,useRef,useState} from 'react'
import {Check, RefreshCw, CloudOff, Info, Plus} from 'lucide-react'
import {type Data,type Change,type Price,type FlyerCheck,day,localDate,money,isCurrent,permitted,dateText,flyerChange} from '../model'
import {perUnit} from '../units'
import {signature,chains} from './match'
import {Logo,Promotion} from '../ui'
type Result={prices:Price[],check:FlyerCheck}
type Commit=(change:Omit<Change,'id'>)=>void
type Status='checking'|'failed'|'ok'
export function useFlyers(data:Data,commit:Commit,online:boolean){
  const [status,setStatus]=useState<Record<string,Status>>({})
  const guard=useRef(false)
  const [progress,advance]=useState<Record<string,number>>({})
  const queued=useRef(false)
  const attempted=useRef('')
  const latest=useRef(data)
  latest.current=data
  const stores=data.stores.filter(s=>s.active&&chains.includes(s.id))
  const foods=data.foods.filter(f=>!f.hidden&&!f.sample)
  const sign=signature(foods)
  const today=day()
  const pending=Object.values(status).filter(s=>s==='checking').length
  const needed=stores.filter(s=>!data.checks?.some(c=>c.store===s.id&&localDate(new Date(c.at))===today&&c.signature===sign))
  async function check(manual=true){
    if(guard.current){if(manual&&!Object.keys(progress).length)queued.current=true;return}
    if(!foods.length)return
    const subset=manual?stores:needed
    if(!subset.length)return
    guard.current=true
    const key=today+sign+stores.map(s=>s.id).join('-')
    attempted.current=key
    advance({})
    setStatus(Object.fromEntries(subset.map(s=>[s.id,'checking'])))
    await Promise.all(subset.map(async s=>{
      let success=false
      try{
        const feed=fetch('/api/leaflets',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({store:s.id,foods:foods.map(({id,name,unit,dairy})=>({id,name,unit,dairy}))}),
          signal:AbortSignal.timeout(65000),cache:'no-store'})
          .then(async res=>res.ok?await res.json() as Result:null).catch(()=>null)
        const web:Price[]=[]
        const scan=(manual||s.webDaily)&&(s.id==='spar'||s.id==='dm')
        let failed=0
        if(scan){
          advance(v=>({...v,[s.id]:0}))
          for(let index=0;index<foods.length;index+=6){
            const batch=foods.slice(index,index+6)
            if(!latest.current.stores.some(st=>st.id===s.id&&st.active))return
            try{
              const response=await fetch('/api/web-prices',{method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({store:s.id,foods:batch.map(({id,name,unit,dairy,web,accepted})=>({id,name,unit,dairy,accepted,link:web?.[s.id]}))}),
                signal:AbortSignal.timeout(90000),cache:'no-store'})
              if(!response.ok)throw Error()
              const result:{prices:Price[],failed:string[]}=await response.json()
              web.push(...result.prices)
              failed+=result.failed.length
            }catch{failed+=batch.length}
            advance(v=>({...v,[s.id]:index+batch.length}))
          }
        }
        const result=await feed
        if(!result&&(!scan||failed===foods.length))throw Error()
        if(result&&(result.check.store!==s.id||result.check.signature!==sign))throw Error()
        const feedPrices=result?.prices||[]
        const prices=[...feedPrices.filter(p=>!web.some(w=>w.food===p.food&&p.offer?.link===w.offer?.link)),...web]
        const check:FlyerCheck={store:s.id,at:new Date().toISOString(),partial:!!failed||!result||result.check.partial,signature:sign,ids:prices.map(p=>p.id)}
        const current=latest.current
        if(!current.stores.some(st=>st.id===s.id&&st.active)||signature(current.foods.filter(f=>!f.hidden&&!f.sample))!==sign)return
        commit(flyerChange(current,check,prices,today))
        success=true
      }catch{/* keep last known valid prices */}
      finally { setStatus(old=>({...old,[s.id]:success?'ok':'failed'})) }
    }))
    guard.current=false
    if(queued.current){queued.current=false;void check(true)}
  }
  const key=today+sign+stores.map(s=>s.id).join('-')
  useEffect(()=>{
    if(!online||pending||!needed.length||!foods.length||attempted.current===key)return
    const timer=setTimeout(()=>void check(false),2400)
    return ()=>clearTimeout(timer)
  },[online,pending,key,needed.length])
  const suggestions=(data.checks||[]).flatMap(c=>c.suggestions||[]).filter(p=>!data.prices.some(old=>old.id===p.id))
  const matches=[...data.prices,...suggestions].filter(p=>p.offer&&stores.some(s=>s.id===p.store)&&foods.some(f=>isCurrent(data,p,f,today)))
    .sort((a,b)=>Number(b.offer?.free)-Number(a.offer?.free)||a.food.localeCompare(b.food)||a.cents-b.cents)
  return {check,status,pending,matches,stores,foods,progress}
}

export function RefreshButton({busy,click}:{busy:boolean,click:()=>void}){
  return <button className="btn refreshbtn" onClick={click}><RefreshCw className={busy?'spinning':''}/>{busy?'Preverjam cene …':'Osveži akcije'}</button>
}
export function FlyerPanel({data,commit,model,catalog}:{data:Data,commit:Commit,model:ReturnType<typeof useFlyers>,catalog:()=>void}){
  const {check,status,pending,stores,foods}=model
  const [allDm,showAll]=useState(false)
  const known=new Set(model.matches.filter(p=>p.store==='dm'&&foods.some(f=>f.id===p.food&&(!p.offer?.review||f.accepted?.includes(p.offer.key)))).map(p=>p.food))
  const matches=model.matches.filter(p=>allDm||p.store!=='dm'||!known.has(p.food)||!p.offer?.review||foods.find(f=>f.id===p.food)?.accepted?.includes(p.offer.key))
  if(!foods.length)return <><p>Za preverjanje letakov najprej dodaj svoje izdelke in velikost pakiranja. Vzorčni izdelki so izključeni.</p>
    <button className="btn primary full" onClick={catalog}><Plus/>Moji izdelki</button></>
  if(!stores.length)return <p>Za samodejno preverjanje vključi Hofer, Lidl, Spar, Tuš ali dm.</p>
  return <div className="flyers">
    <p role="status">{pending?'Preverjam letake in spletne cene …':'Najdena ujemanja za tvoje izdelke ('+matches.length+').'}</p>
    {stores.map(s=>{
      const state=status[s.id]
      const last=data.checks?.find(c=>c.store===s.id)
      return <div className="feedline" key={s.id}><Logo store={s}/><b>{s.name}</b>
        <span>{state==='checking'?<><RefreshCw className="spinning" size={14}/>Preverjam {model.progress[s.id]!==undefined&&model.progress[s.id]+' / '+foods.length}</>:state==='failed'?<><CloudOff size={15}/>Ni dostopno</>:last?<>{last.partial?<Info size={15}/>:<Check size={16}/>}{last.partial?'Delno':'Najdeno'} · {matches.filter(p=>p.store===s.id).length}</>:'Ni preverjeno'}</span>
      </div>
    })}
    {stores.some(s=>status[s.id]==='failed'||data.checks?.some(c=>c.store===s.id&&c.partial))&&<p className="hint">Pri delnem ali neuspešnem preverjanju lahko manjkajo cene. Pred nakupom preveri datume in zalogo v trgovini.</p>}
    {stores.some(s=>s.id==='dm'||s.id==='spar')&&<p className="hint">Pri ročni osvežitvi pošljemo imena tvojih izdelkov iskalnikoma vključenih spletnih trgovin SPAR in dm. Cene in zaloga se lahko razlikujejo po poslovalnicah.</p>}
    {data.stores.some(s=>s.id==='mueller'&&s.active)&&<p className="hint">Za Müller uporabi <a className="green" href="https://www.mueller.si/letaki-in-revije/" target="_blank" rel="noopener noreferrer">letak</a> in vnesi ali skeniraj ceno.</p>}
    <p className="hint">Potrdi le izdelke, ki jih kupuješ. Druga pakiranja lahko primerjaš po ceni na enoto. Na seznamu ostane tvoja količina.</p>
    {(allDm||matches.length<model.matches.length)&&<button className="textbtn" onClick={()=>showAll(v=>!v)}>{allDm?'Skrij druge različice v dm':'Prikaži tudi druge različice v dm'}</button>}
    {matches.map(p=>{
      const f=foods.find(f=>f.id===p.food)!
      const s=stores.find(s=>s.id===p.store)!
      const offer=p.offer!
      const linked=!!f.accepted?.includes(offer.key)
      const use=permitted(f,s,p)
      return <section className="dealrow" key={p.id}>
        <div className="dealtop"><Logo store={s}/><b>{f.name} · {s.name}</b><b>{money(p.cents)}</b></div>
        <a className="deal-link" target="_blank" rel="noopener noreferrer" href={offer.link}>{offer.title}</a>
        {p.source==='Splet'&&!p.promo?<small>Redna spletna cena · {dateText(p.date)}</small>:<Promotion p={p} prices={data.prices}/>}
        <small>{p.pack||f.unit}{perUnit(p.cents,p.pack||f.unit)&&' · '+perUnit(p.cents,p.pack||f.unit)?.label}{p.pack?' · Samo za primerjavo pakiranj':''}</small>
        {use&&<small className="green">Vključeno v primerjavo{offer.free?' · brez laktoze':''}</small>}
        {offer.review&&<label className="checklabel"><input type="checkbox" checked={linked} onChange={()=>commit({prices:!linked&&!data.prices.some(old=>old.id===p.id)?[p]:[],foods:[{...f,accepted:linked?f.accepted?.filter(x=>x!==offer.key):[...(f.accepted||[]),offer.key]}]})}/>To je moj izdelek</label>}
        {offer.card&&<label className="checklabel"><input type="checkbox" checked={!!s.card} onChange={()=>commit({stores:[{...s,card:!s.card}]})}/>Uporabljam {offer.card}</label>}
      </section>
    })}
    <small>Vir so letaki in spletne akcijske ponudbe trgovcev. Ob neznanem izteku se upošteva le dan preverjanja. Nekatere ponudbe so na voljo do razprodaje zalog.</small>
    <button className="btn full" disabled={!!pending} onClick={()=>void check()}><RefreshCw/>Ponovno preveri</button>
  </div>
}

export function FlyerSettings({data,commit,model,open}:{data:Data,commit:Commit,model:ReturnType<typeof useFlyers>,open:()=>void}){
  const cards:Record<string,string>={lidl:'Lidl Plus',spar:'SPAR plus',tus:'Tuš klub'}
  const checked=data.checks?.map(c=>c.at).sort().at(-1)
  return <>
    <h3>Letaki in spletne cene</h3>
    <p className="hint">Ko odpreš seznam, enkrat dnevno preverimo letake in spletne ponudbe. Ob spremembi zbirke preverimo tudi nove izdelke. Pri mlečnih izdelkih imajo prednost različice brez laktoze. Izbiro spremeniš pri urejanju izdelka.</p>
    <button className="textbtn" onClick={open}>Preglej ujemanja ({model.matches.length})</button>
    {checked&&<small>Zadnje preverjanje {dateText(localDate(new Date(checked)))} ob {new Date(checked).toLocaleTimeString('sl-SI',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Ljubljana'})}</small>}
    <h3>Dnevno iskanje spletnih cen</h3>
    <p className="hint">Ob ročni osvežitvi spletni trgovini pošljemo imena priljubljenih izdelkov. Tu lahko vključiš še samodejno iskanje ob prvem odprtju seznama vsak dan.</p>
    {data.stores.filter(s=>s.active&&['spar','dm'].includes(s.id)).map(s=><label key={s.id} className="checklabel"><input type="checkbox" checked={!!s.webDaily} onChange={()=>commit({stores:[{...s,webDaily:!s.webDaily}]})}/>{s.name} · spletne cene</label>)}
    <h3>Moje kartice</h3>
    <p className="hint">Akcijske cene za člane veljajo samo pri izbranih karticah. Kuponi in količinski popusti niso vključeni.</p>
    {data.stores.filter(s=>cards[s.id]).map(s=><label key={s.id} className="checklabel"><input type="checkbox" checked={!!s.card} onChange={()=>commit({stores:[{...s,card:!s.card}]})}/>{cards[s.id]}</label>)}
  </>
}
