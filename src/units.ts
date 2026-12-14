import {pack} from './flyers/match.ts'
import {money,day,preference,offers,inDate,isCurrent,permitted,type Data,type Food,type Price} from './model.ts'

export function quantity(text:string){
  const key=pack(text)
  const m=key.match(/^(\d+):(\d+(?:\.\d+)?)(g|ml|kos)$/)
  if(!m)return
  const size=Number(m[1])*Number(m[2])
  if(!Number.isFinite(size)||size<=0)return
  return {key,size,unit:m[3]==='g'?'kg':m[3]==='ml'?'l':'kos',factor:m[3]==='kos'?1:1000}
}
export function perUnit(cents:number,text:string){
  const q=quantity(text)
  if(!q)return
  const value=cents*q.factor/q.size
  return {value,unit:q.unit,label:money(Math.round(value))+' / '+q.unit}
}
export function packLabel(text:string){
  const q=quantity(text)
  if(!q)return
  const [multi,unit]=q.key.split(':')
  return (multi==='1'?'':multi+' × ')+unit.replace(/(g|ml|kos)$/,' $1').replace('.',',')
}
export function differentSize(f:Food,text:string){
  const a=quantity(f.unit)||quantity(f.name),b=quantity(text)
  return !!a&&!!b&&a.unit===b.unit&&a.key!==b.key
}
export function comparisons(data:Data,f:Food,today=day()){
  const normal=offers(data,f.id,today)
  const other=new Map<string,Price>()
  const strictFree=preference(f)!=='any'&&normal.some(p=>p.offer?.free)
  for(const p of data.prices){
    if(!p.pack||p.food!==f.id||!differentSize(f,p.pack)||!inDate(p,today))continue
    const store=data.stores.find(s=>s.id===p.store&&s.active)
    if(!store||!permitted(f,store,p)||p.offer&&(!isCurrent(data,p,f,today)||strictFree&&!p.offer.free))continue
    const k=p.store+'|'+pack(p.pack)
    const prev=other.get(k)
    if(!prev||p.date>prev.date||p.date===prev.date&&(p.at>prev.at||p.at===prev.at&&p.cents<prev.cents))other.set(k,p)
  }
  return [...normal,...other.values()].map(p=>({p,unit:perUnit(p.cents,p.pack||f.unit)||perUnit(p.cents,f.name)}))
    .sort((a,b)=>(a.unit?.value??Infinity)-(b.unit?.value??Infinity))
}
