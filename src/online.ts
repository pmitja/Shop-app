import {type Food,type ProductLink,type Row,lactoseFree,preference,foodKey,norm} from './model.ts'
import {pack} from './flyers/match.ts'
export const markets=['dm','spar'] as const
export type Market=typeof markets[number]
export const isMarket=(key:string):key is Market=>markets.some(m=>m===key)
export function searchURL(key:Market,term:string){
  return ({dm:'https://www.dm.si/search?query=',spar:'https://online.spar.si/search?name='})[key]+encodeURIComponent(term.trim())
}
export function sku(key:Market,url:string){
  return url.match({
    dm:/^https:\/\/www\.dm\.si\/p\/d\/(\d+)\/[\w-]+\/?$/,
    spar:/^https:\/\/online\.spar\.si\/p\/[\w-]+-(\d+)\/?$/,
  }[key])?.[1]
}
// For loose produce, the SPAR catalogue declares a weight step. The store's
// quantity input is in kilograms. Keep all intermediate calculations in grams.
function grams(packed:string){
  const g=Number(packed.match(/^1:(\d+)g$/)?.[1])
  return Number.isSafeInteger(g)&&g>0?g:0
}
export function sparStep(title:string){
  if(!/\btehtano\b/i.test(title))return 0
  if(!/\benota\s+\d+(?:[.,]\d+)?\s*(kg|g)\b/i.test(title))return 0
  return grams(pack(title))
}
export function displayWeight(g:number){
  return g<1000?g+' g':(g/1000).toLocaleString('sl-SI')+' kg'
}
export function transferSize(f:Food,qty:number,title:string,key:Market){
  const step=key==='spar'?sparStep(title):0
  if(!step)return {count:qty,step:0,total:0,valid:Number.isInteger(qty)&&qty>=1&&qty<=100}
  const weight=grams(pack(f.unit)||pack(f.name))*qty
  const total=Math.round(weight)
  const count=total/step
  const valid=Math.abs(weight-total)<1e-7&&Number.isInteger(count)&&count>=1&&count<=100
  return {count,step,total,valid}
}
export function compatible(f:Food,title:string,key:Market='spar'){
  if(preference(f)==='only'&&!lactoseFree(title))return false
  const size=pack(f.unit)||pack(f.name)
  if(key==='spar'&&/\btehtano\b/i.test(title))return !!sparStep(title)&&!!grams(size)
  const target=pack(title.match(/\d+\s*[×x]\s*\d+(?:[.,]\d+)?\s*(ml|kg|g|l)\b/i)?.[0]||title)
  return !!size&&size===target
}
export type SearchProduct=ProductLink&{unavailable?:boolean,quote?:{cents:number,regular?:number,promo?:boolean,kilo?:number}}
export type PackChoice={count:number,label:string,difference:string}
export type PackConfirmation={url:string,requested:number,count:number}

function singleSize(size:string){
  const match=size.match(/^1:(\d+)(g|ml|kos)$/)
  return match&&Number(match[1])>0?{amount:Number(match[1]),unit:match[2]}:undefined
}

// Only compare single packs of the same kind. Loose produce has a separate
// exact-step calculation and must never be treated as a packaged substitute.
export function alternatePack(f:Food,qty:number,title:string,key:Market){
  if(key!=='spar'||/\btehtano\b/i.test(title)||preference(f)==='only'&&!lactoseFree(title))return
  const source=singleSize(pack(f.unit)||pack(f.name))
  const target=singleSize(pack(title))
  if(!source||!target||source.unit!==target.unit||source.amount===target.amount)return
  const requested=source.amount*qty
  if(!Number.isSafeInteger(requested)||requested<=0)return
  const format=(value:number)=>source.unit==='g'?displayWeight(value):
    source.unit==='ml'&&value>=1000?(value/1000).toLocaleString('sl-SI')+' l':value+' '+source.unit
  const ratio=requested/target.amount
  const counts=[...new Set([Math.floor(ratio),Math.ceil(ratio)])].filter(n=>n>0&&n<=100)
  if(!counts.length)return
  const choices:PackChoice[]=counts.map(count=>{
    const total=count*target.amount
    const difference=total===requested?'Enaka količina':format(Math.abs(total-requested))+(total<requested?' manj':' več')
    return {count,label:count+' × '+format(target.amount)+' = '+format(total),difference}
  })
  return {requested,goal:format(requested),choices}
}

export function searchMatches(f:Food,qty:number,term:string,key:Market,data:SearchProduct[]){
  const words=(s:string):string[]=>norm(s).match(/[a-z]+/g)||[]
  const wanted=words(term.replace(/\d+(?:[.,]\d+)?\s*(kg|g|l|ml|kos)\b/gi,''))
  const results=data.filter(d=>{
    if(compatible(f,d.title,key))return true
    if(!alternatePack(f,qty,d.title,key))return false
    const tokens=new Set(words(d.title))
    // Do not suggest e.g. a sauce or dried produce in place of fresh vegetables.
    return wanted.length>0&&wanted.every(w=>tokens.has(w))&&
      !['suseni','susene','susen','omaka','salsa','konzerva','vlozeni','pire'].some(w=>tokens.has(w)&&!wanted.includes(w))
  })
  const rank=(d:SearchProduct)=>(d.unavailable?8:0)+(compatible(f,d.title,key)?0:4)+
    (preference(f)==='prefer'&&!lactoseFree(d.title)?2:0)
  return results.sort((a,b)=>rank(a)-rank(b))
}

export function confirmedCount(f:Food,qty:number,item:ProductLink,key:Market,confirmation?:PackConfirmation){
  if(compatible(f,item.title,key)){
    const size=transferSize(f,qty,item.title,key)
    return size.valid?size.count:undefined
  }
  const alt=alternatePack(f,qty,item.title,key)
  if(!alt||!confirmation||confirmation.url!==item.url||confirmation.requested!==alt.requested)return
  return alt.choices.find(c=>c.count===confirmation.count)?.count
}

export function chosenProduct(row:Row,key:Market):ProductLink|undefined{
  const saved=row.f.web?.[key]
  if(saved&&saved.alternativeFor===foodKey(row.f)&&sku(key,saved.url)&&alternatePack(row.f,row.line.qty,saved.title,key))return saved
  const p=row.price
  const item=saved||(p?.store===key&&p.offer?{url:p.offer.link,title:p.offer.title}:undefined)
  return item&&sku(key,item.url)&&compatible(row.f,item.title,key)?item:undefined
}
export function shopRows(items:Row[],key:Market){
  return items.filter(r=>!r.line.done&&!r.f.sample&&!r.f.hidden&&r.store?.id===key)
}
export type Step={state:'done'|'review'|'wait',note:string}
export type CartEntry=ProductLink&{id:string,qty:number}
export type Progress={id:string,rows:string[],phase:'running'|'waiting'|'finished'|'closed',current:string,results:Record<string,Step>,note:string}
