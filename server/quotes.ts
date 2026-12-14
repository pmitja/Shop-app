import {asCents,foodKey,hash,lactoseFree,norm,preference,type Food,type Price} from '../src/model.ts'
import {sku,sparStep,type Market,type SearchProduct} from '../src/online.ts'
import {identify,pack} from '../src/flyers/match.ts'
import {differentSize,packLabel,quantity} from '../src/units.ts'
import {dmItem} from '../src/flyers/dm.ts'

export function readQuote(store:Market,title:string,url:string,text:string){
  if(store==='dm'){
    const deal=dmItem(text.split('\n')[0],url,'')
    return deal?.cents?{cents:deal.cents}:undefined
  }
  if(/ni na voljo|kupon|kartic|spar plus|ob nakupu|\d+\s*\+\s*\d+/i.test(text))return
  const lines=text.split(/\n/).map(x=>x.trim())
  // The card also includes savings, the lowest 30-day price, and the price per unit.
  const values=lines.filter(x=>/^\d+,\d{2}\s*€$/.test(x))
  if(values.length!==1)return
  const cents=asCents(values[0].split(/\s*€/)[0])
  if(!cents)return
  const regular=asCents(text.match(/Prej\s+(\d+,\d{2})\s*€/i)?.[1]||'')
  const kilo=sparStep(title)?asCents(text.match(/(\d+,\d{2})\s*€\s*\/\s*KG\b/i)?.[1]||''):0
  return {cents,regular:regular>cents?regular:undefined,promo:regular>cents||/Prihranek|PC30/i.test(text),kilo:kilo||undefined}
}

export function webPrices(f:Food,store:Market,products:SearchProduct[],today:string,at:string){
  const prices:Price[]=[]
  const preferred=f.web?.[store]
  const size=quantity(f.unit)||quantity(f.name)
  if(!size||f.hidden||f.sample)return prices
  for(const item of products){
    const {url,title,quote}=item
    const code=sku(store,url)
    if(!code||item.unavailable||!quote?.cents||quote.cents>9999999)continue
    const linked=!!preferred&&sku(store,preferred.url)===code&&norm(preferred.title)===norm(title)
    if(preference(f)==='only'&&!lactoseFree(title))continue
    const contents=title.match(/\d+\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|kos)\b/i)?.[0]||title
    const label=packLabel(contents)
    if(!label)continue
    const step=store==='spar'?sparStep(title):0
    const weighted=step>0&&size.unit==='kg'&&size.key.startsWith('1:')&&size.size%step===0
    const alt=!weighted&&differentSize(f,label)
    if(!weighted&&!alt&&size.key!==pack(contents))continue
    const kind=identify(f,{title,pack:alt||weighted?f.unit:label,cents:quote.cents,link:url,from:today,online:true})
    if(!linked&&!kind)continue
    const unexpected=norm(title).match(/\b(?:susen\w*|salsa|omaka|pire|vlozen\w*|cokolad\w*|bonbon\w*|ploscic\w*|okusom|kasic\w*|cips)\b/g)
    if(!linked&&unexpected?.some(word=>!norm(f.name).includes(word)))continue
    const factor=weighted?size.size/step:1
    const cents=weighted&&quote.kilo?Math.round(quote.kilo*size.size/1000):quote.cents*factor
    if(cents<1||cents>9999999)continue
    const regular=quote.regular?quote.regular*factor:undefined
    const key=store==='dm'?hash([store,norm(title),pack(contents)].join('|')):hash([store,code,norm(title),foodKey(f)].join('|'))
    const plainWeight=weighted&&norm(title).split(',')[0].trim()===norm(f.name)
    const id='web-'+hash([key,f.id,today,cents,regular,quote.promo].join('|'))
    prices.push({id,food:f.id,store,cents,regular,date:today,at,source:'Splet',promo:quote.promo,
      pack:alt?label:undefined,offer:{title,link:url,key,target:foodKey(f),free:lactoseFree(title),
        review:!linked&&!plainWeight&&(kind!=='exact'||alt)}})
  }
  const rank=(p:Price)=>(p.offer?.review&&!f.accepted?.includes(p.offer.key)?8:0)+(p.pack?4:0)+(preference(f)==='prefer'&&!p.offer?.free?2:0)
  return prices.sort((a,b)=>rank(a)-rank(b)||a.cents-b.cents).slice(0,8)
}
