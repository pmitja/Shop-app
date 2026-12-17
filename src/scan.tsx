import {useEffect,useRef,useState} from 'react'
import {Camera,ImagePlus,Plus,ScanLine,Trash2} from 'lucide-react'
import {type Change,type Data,type Food,type Price,uid,day,asCents,norm,picture} from './model'
import {parse,entry,type Entry} from './receipt'
import {readPhoto} from './ocr'
import {Select} from './ui'

type Mode='receipt'|'label'
export type ScanProps={data:Data,initial:Mode,foodId:string,storeId?:string,save:(c:Omit<Change,'id'>,msg:string)=>void}

export function Scan({data,initial,foodId,storeId,save}:ScanProps){
  const [mode,setMode]=useState(initial)
  const receipt=mode==='receipt'
  const stores=data.stores.filter(s=>s.active)
  const foods=data.foods.filter(f=>!f.hidden).sort((a,b)=>Number(!!data.list[b.id])-Number(!!data.list[a.id])||a.name.localeCompare(b.name,'sl'))
  const [store,setStore]=useState(stores.find(s=>s.id===storeId)?.id||stores[0].id)
  const [date,setDate]=useState(day())
  const [until,setUntil]=useState('')
  const [text,setText]=useState('')
  const [rows,setRows]=useState<Entry[]>([])
  const [progress,setProgress]=useState(-1)
  const [error,warn]=useState('')
  const [image,preview]=useState('')
  const controller=useRef<AbortController|null>(null)
  useEffect(()=>()=>{controller.current?.abort()},[])
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image)},[image])
  function detect(input:string,m=mode){
    setText(input)
    const result=parse(input,foods,m==='label',foodId)
    setRows(result)
    const shop=stores.find(s=>norm(input).includes(norm(s.name)))
    if(shop)setStore(shop.id)
    const d=input.match(/\b(\d{1,2})[./](\d{1,2})[./](20\d\d)\b/)
    if(d){
      const iso=d[3]+'-'+d[2].padStart(2,'0')+'-'+d[1].padStart(2,'0')
      if(iso<=day()&&Number.isFinite(Date.parse(iso)))setDate(iso)
    }
    warn(!result.length?'Cen ni bilo mogoče prebrati. Popravi besedilo ali ročno dodaj vrstico.':
      result.some(r=>!r.amount||!r.qty)?'Nekaterih cen ali količin ni bilo mogoče prebrati. Dopolni prazna polja.':'')
  }
  async function upload(f?:File){
    if(!f)return
    if(f.size>28*1024*1024){warn('Izberi sliko, manjšo od 28 MB.');return}
    const abort=new AbortController()
    controller.current=abort
    setProgress(0);setRows([]);setText('');warn('');preview(URL.createObjectURL(f))
    const timeout=setTimeout(()=>{abort.abort();warn('Branje traja predolgo. Poskusi z ostrejšo sliko.');setProgress(-1)},75000)
    abort.signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true})
    try{
      const {text,order}=await readPhoto(f,setProgress,abort.signal)
      if(abort.signal.aborted)return
      if(order)setMode('receipt')
      detect(text,order?'receipt':mode)
    } catch {if(!abort.signal.aborted)warn('Slike ni mogoče prebrati. Preveri povezavo ali izberi jasnejšo sliko JPG ali PNG.')}
    finally{clearTimeout(timeout);if(!abort.signal.aborted)setProgress(-1)}
  }
  function patch(id:string,changes:Partial<Entry>){
    setRows(before=>before.map(row=>row.id===id?{...row,...changes}:row))
  }
  const enabled=rows.filter(r=>r.enabled)
  function confirm(){
    const prices:Price[]=[]
    const changed:Food[]=[]
    const purchases=new Map<string,{qty:number,paid:Price}>()
    if(!enabled.length)return warn('Izberi postavke za shranjevanje.')
    if(!date||date>day()||enabled.some(r=>r.sale&&until&&until<date))return warn('Preveri datum cene in trajanje akcije.')
    for(const row of enabled){
      const cents=asCents(row.amount)
      const qty=Number(row.qty.replace(',','.'))
      if(!cents||!Number.isFinite(qty)||qty<=0||qty>9999)return warn('Preveri ceno za enoto in količino v označenih vrsticah.')
      if(row.sale&&row.regular&&asCents(row.regular)<=cents)return warn('Redna cena naj bo višja od akcijske cene.')
      let f=foods.find(f=>f.id===row.food)
      if(row.food==='new'){
        if(!row.name.trim())return warn('Vpiši ime novega izdelka.')
        const unit=row.unit.trim()||'1 kos'
        f=[...foods,...changed].find(x=>norm(x.name)===norm(row.name)&&norm(x.unit)===norm(unit))
        if(!f){
          f={id:uid(),name:row.name.trim(),unit,icon:picture(row.name)}
          changed.push(f)
        }
      }
      if(!f)return warn('Izberi izdelek za vsako označeno vrstico.')
      if(f.sample)changed.push({...f,sample:false})
      const paid:Price={id:uid(),store,food:f.id,cents,date,promo:row.sale,regular:row.sale&&row.regular?asCents(row.regular):undefined,until:row.sale&&until?until:undefined,source:receipt?'Račun':'Etiketa',at:new Date().toISOString()}
      prices.push(paid)
      if(receipt&&data.list[f.id])purchases.set(f.id,{qty:qty+(purchases.get(f.id)?.qty||0),paid})
    }
    let complete=0
    const lines=Array.from(purchases,([food,{qty,paid}])=>{
      const wanted=data.list[food].qty
      const left=Math.round((wanted-qty)*1000)/1000
      if(left<=0||data.list[food].done){
        complete++
        return {food,line:{qty,done:true,paid}}
      }
      return {food,line:{qty:left,done:false}}
    })
    save({foods:changed,prices,lines},'Shranjene cene: '+prices.length+(receipt?' · Prečrtano: '+complete+(lines.length>complete?' · Zmanjšana količina: '+(lines.length-complete):''):''))
  }
  return <div className="scan">
    <div className="seg">{(['receipt','label'] as const).map(m=><button key={m} disabled={progress>=0} aria-pressed={mode===m} onClick={()=>{
      if(m===mode)return
      setMode(m);warn('');if(text)detect(text,m);else setRows([])
    }}>{m==='receipt'?'Račun':'Cenovna etiketa'}</button>)}</div>
    <p>{receipt?'Fotografiraj račun ali izberi posnetek zaslona naročila. Pred potrditvijo preveri izdelke, cene in količine.':'Fotografiraj eno etiketo ali izberi izrez iz letaka. Preveri, ali cena velja za tvoje pakiranje.'}</p>
    <div className="photoactions">
      {(['camera','gallery'] as const).map((source,i)=><label key={source} className={'btn filebtn '+(i?'':'primary')}>{i?<ImagePlus/>:<Camera/>}{i?'Izberi sliko':'Fotografiraj'}<input aria-label={i?'Izberi sliko':'Fotografiraj'} disabled={progress>=0} type="file" capture={!i?'environment':undefined} accept="image/*" onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/></label>)}
    </div>
    <small>Slika ostane na tej napravi.</small>
    {image&&<img className="preview" alt="Izbrana fotografija" src={image}/>}
    {progress>=0?<div role="status" className="reading"><ScanLine size={20}/> Berem sliko … {progress}% <button className="textbtn" onClick={()=>{controller.current?.abort();setProgress(-1)}}>Prekliči</button></div>:<>
      <details><summary>{image?'Preglej prebrano besedilo':'Prilepi besedilo'}</summary>
        <textarea rows={5} value={text} onChange={e=>setText(e.target.value)} aria-label="Besedilo" placeholder={'Banane 1,29\nAlpsko mleko 1,39'}/>
        <button className="textbtn" onClick={()=>detect(text)}>Prepoznaj postavke</button>
      </details>
      <div className="pair">
        <label className="inputlabel">Trgovina<Select label="Trgovina" value={store} change={setStore}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></label>
        <label className="inputlabel">Datum cene<input className="field" type="date" max={day()} value={date} onChange={e=>setDate(e.target.value)}/></label>
      </div>
      {!!rows.length&&<p className="hint">{receipt?'Shranjene bodo označene cene. Na seznamu bomo odšteli kupljeno količino in prečrtali v celoti kupljene izdelke.':'Shranjene bodo samo označene cene.'}</p>}
      {rows.map((r,i)=>{
        const wanted=data.list[r.food]
        return <section className="reviewrow" key={r.id}>
          <div className="reviewtop"><label className="checklabel"><input type="checkbox" checked={r.enabled} onChange={()=>patch(r.id,{enabled:!r.enabled})}/><b>{r.original||'Postavka '+(i+1)}</b></label>
            <button className="iconbtn" aria-label="Odstrani vrstico" onClick={()=>setRows(rows.filter(x=>x.id!==r.id))}><Trash2 size={17}/></button></div>
          <Select label={'Izdelek '+(i+1)} value={r.food} change={food=>patch(r.id,{food,enabled:!!food})}>
            <option value="">Izberi svoj izdelek</option><option value="new">+ Nov izdelek</option>
            {foods.map(f=><option key={f.id} value={f.id}>{f.name} · {f.unit}{data.list[f.id]?' (na seznamu)':''}</option>)}
          </Select>
          {r.food==='new'&&<div className="pair"><label className="inputlabel">Nov izdelek<input className="field" maxLength={100} value={r.name} onChange={e=>patch(r.id,{name:e.target.value})}/></label><label className="inputlabel">Pakiranje<input className="field" maxLength={100} placeholder="1 kos" value={r.unit} onChange={e=>patch(r.id,{unit:e.target.value})}/></label></div>}
          <div className="pair">
            <label className="inputlabel">Cena na enoto (€)<input className="field" inputMode="decimal" value={r.amount} onChange={e=>patch(r.id,{amount:e.target.value})}/></label>
            {receipt&&<label className="inputlabel">Količina<input className="field" inputMode="decimal" value={r.qty} onChange={e=>patch(r.id,{qty:e.target.value})}/></label>}
          </div>
          <label className="checklabel"><input type="checkbox" checked={r.sale} onChange={()=>patch(r.id,{sale:!r.sale})}/>Akcijska cena</label>
          {r.sale&&<label className="inputlabel">Redna cena na enoto (€)<input className="field" placeholder="Ni znano" inputMode="decimal" value={r.regular} onChange={e=>patch(r.id,{regular:e.target.value})}/></label>}
          {receipt&&r.enabled&&wanted&&<small className="green">Na seznamu · {wanted.qty} × {foods.find(f=>f.id===r.food)?.unit}</small>}
        </section>})}
      <button className="textbtn newfood" onClick={()=>setRows([...rows,entry(foodId)])}><Plus size={18}/>Dodaj vrstico</button>
      {enabled.some(r=>r.sale)&&<label className="inputlabel">Akcijske cene veljajo do vključno (če je znano)<input className="field" type="date" min={date} value={until} onChange={e=>setUntil(e.target.value)}/></label>}
      {error&&<div className="error" role="alert">{error}</div>}
      {!!rows.length&&<div className="scanconfirm"><button className="btn primary full" disabled={!enabled.length} onClick={confirm}>{receipt?'Potrdi račun':'Shrani ceno'} ({enabled.length})</button></div>}
    </>}
  </div>
}
