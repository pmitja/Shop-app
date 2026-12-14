import { foodKey, hash, norm, preference, lactoseFree, freeLabel, type Food, type Price } from '../model.ts'

export type Deal={
  title:string, pack?:string, cents:number, regular?:number,
  from:string, until?:string, card?:string, link:string, cautious?:boolean, online?:boolean
}
export const chains=['hofer','lidl','spar','tus','dm']
export const signature=(foods:Food[])=>hash(foods.map(f=>f.id+foodKey(f)).sort().join(';'))

const amount=/\b(?:(\d{1,3})\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|dag|dg|g|ml|cl|dl|l|kosov|kosi|kosa|kos|kom|pcs)\b/g
export function pack(value:string){
  const text=norm(value).replace(/\s+/g,' ').replace(/(\d)\s+[x×]\s*(kos|kom)\b/g,'$1 $2')
  if (/\d\s*(?:[+/]|ali|do|[-–])\s*\d/.test(text))return ''
  const parts=[...text.matchAll(amount)]
  if(!parts.length){
    if(/^(?:za |na )?(kg|kilogram)$/.test(text))return '1:1000g'
    if(/^(?:za |na )?kos$/.test(text))return '1:1kos'
    if(/(?:,|za)\s*kg$/.test(text))return '1:1000g'
    if(/(?:,|za)\s*kos$/.test(text))return '1:1kos'
    return ''
  }
  if(parts.length!==1)return ''
  const [,multi,num,unit]=parts[0]
  const factor=({kg:1000,dag:10,l:1000,dl:100,cl:10,dg:0.1} as Record<string,number>)[unit]||1
  const base=unit.endsWith('g')?'g':unit.endsWith('l')?'ml':'kos'
  return (multi||1)+':'+Math.round(Number(num.replace(',','.'))*factor*1000)/1000+base
}
function words(t:string){
  return norm(t).replace(amount,' ').replace(freeLabel,' ')
    .replace(/(\d)[.,](\d)/g,'$1$2').replace(/(\d)(?:[.]0+)?\s*%/g,'$1pct')
    .replace(/\bm\s*\.?\s*m\.?\b|\b(mlecne mascobe|mascobe|kos|kg|iz|z|s|v|za|ali|na|pakirano|pakiranje)\b/g,' ')
    .replace(/\bgavda\b/g,'gauda').replace(/\b(deodorant|deo|antiperspirant)\b/g,'dezodorant')
    .replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean)
}
export function identify(f:Food,d:Deal):'exact'|'review'|null{
  if(f.hidden||f.sample)return null
  const size=pack(f.unit)||pack(f.name)
  const target=pack(d.pack||d.title)
  if(!size||!target||size!==target)return null
  const free=lactoseFree(d.title)
  if(preference(f)==='only'&&!free)return null
  const wanted=words(f.name+' '+f.unit)
  const got=words(d.title)
  const names=wanted.filter(x=>!x.endsWith('pct'))
  if(!names.length||!names.every(w=>got.includes(w)))return null
  const fat=wanted.find(w=>w.endsWith('pct'))
  if(fat&&!got.includes(fat)&&(got.some(w=>w.endsWith('pct'))||got.includes('posneto')||(fat!=='35pct'&&got.includes('polnomastno'))))return null
  if(!names.includes('brez')&&got.includes('brez')&&!free)return null
  return !d.cautious&&wanted.every(w=>got.includes(w))&&got.every(x=>wanted.includes(x))?'exact':'review'
}

export function onlyFavorites(deals:Deal[],foods:Food[],store:string,today:string,at:string):Price[]{
  const results=new Map<string,Price>()
  for(const d of deals){
    if(!d.title.trim()||d.title.length>260||!Number.isSafeInteger(d.cents)||d.cents<1||d.cents>9999999||
       !isDay(d.from)||d.from>today||(d.until&&(!isDay(d.until)||d.until<today)))continue
    for(const f of foods){
      const kind=identify(f,d)
      if(!kind)continue
      const key=hash([store,norm(d.title),pack(d.pack||d.title)].join('|'))
      const date=d.until?d.from:today
      const id='letak-'+hash([key,f.id,foodKey(f),d.cents,d.regular,date,d.until,d.card].join('|'))
      results.set(id,{id,store,food:f.id,cents:d.cents,regular:d.regular&&d.regular>d.cents?d.regular:undefined,
        date,until:d.until,at,source:d.online?'Splet':'Letak',promo:!d.online,
        offer:{title:d.title,link:d.link,key,target:foodKey(f),free:lactoseFree(d.title),review:kind==='review',card:d.card}})
    }
  }
  const rows=Array.from(results.values())
  // Different prices behind identical labels are ambiguous, so never select either blindly.
  return rows.filter(p=>!rows.some(q=>q.food===p.food&&p.offer?.key===q.offer?.key&&p.offer?.card===q.offer?.card&&p.cents!==q.cents))
}
export function isDay(s:string){
  return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
}
