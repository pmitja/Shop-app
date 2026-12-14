import {asCents,localDate,type Food} from '../model.ts'
import {type Deal,identify,isDay} from './match.ts'

export const sources={
  hofer:'https://www.hofer.si/aktualni-letaki-in-brosure',
  lidl:'https://www.lidl.si/',
  spar:'https://online.spar.si/ca/aktualno/iz-letaka/S17/S17-1',
  tus:'https://www.tus.si/aktualno/akcijska-ponudba/aktualno-iz-kataloga/'
}
export type Feed={deals:Deal[],partial:boolean}
export function htmlText(s:string){
  return s.replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|#160);/g,' ').replace(/&hyphen;|[–—]/g,'-')
   .replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&#0?39;/g,"'").replace(/\s+/g,' ').trim()
}
const number=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?Math.round(n*100):0
const pad=(s:string)=>s.padStart(2,'0')
export function slDate(s:string){
  const m=s.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(20\d\d)/)
  return m?m[3]+'-'+pad(m[2])+'-'+pad(m[1]):''
}
const local=(s:number)=>s&&Number.isFinite(s)?localDate(new Date(s*1000)):''
export async function page(url:string){
  const res=await fetch(url,{headers:{'user-agent':'Kosarica/1.1 (personal grocery planner)',accept:'text/html','accept-language':'sl-SI,sl;q=0.9'},redirect:'manual',signal:AbortSignal.timeout(11500)})
  if(!res.ok)throw Error('Stran ni na voljo ('+res.status+').')
  const body=await res.text()
  if(body.length>4500000)throw Error('Prevelika stran.')
  return body
}
// Constrain requests to a small number per source and keep working when one page is missing.
async function collect<T>(input:T[],read:(x:T)=>Promise<Deal[]>,parallel=3):Promise<Feed>{
  let i=0,ok=0
  const deals:Deal[]=[]
  await Promise.all(Array.from({length:Math.min(parallel,input.length)},async()=>{
    while(i<input.length){
      const arg=input[i++]
      try{deals.push(...await read(arg));ok++}catch{/* surfaced as a partial check */}
    }
  }))
  if(!ok&&input.length)throw Error('Ni dostopnih strani.')
  return {deals,partial:ok<input.length}
}

type LidlPrice={price?:number,oldPrice?:number,packaging?:{text?:string},discount?:{fromRecommendedPrice?:boolean,showFrom?:boolean,showUpTo?:boolean},variantsHaveDifferentPrices?:boolean}
type LidlItem={title:string,fullTitle?:string,storeStartDate:number,storeEndDate:number,price:LidlPrice,canonicalPath:string,lidlPlus?:{price:LidlPrice,lidlPlusText?:string}[]}
export function lidlPage(h:string):Deal[]{
  const rows:Deal[]=[]
  let found=0
  for(const [,raw] of h.matchAll(/data-grid-data="([^"]+)"/g)){
    let item:LidlItem
    try{item=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&amp;/g,'&'))}catch{continue}
    const title=item.fullTitle||item.title
    if(!title||!item.canonicalPath?.startsWith('/p/'))continue
    found++
    const from=local(item.storeStartDate)
    const until=local(item.storeEndDate)
    if(!from||!until)continue
    const base=item.price
    function add(p:LidlPrice,card?:string){
      const pack=p?.packaging?.text||base?.packaging?.text
      if(!p?.price||!pack||p.variantsHaveDifferentPrices||p.discount?.showFrom||p.discount?.showUpTo||/kupon|ob nakupu|\d+\s*\+\s*\d+/i.test(title+' '+pack))return
      rows.push({title:title+', '+pack,pack,link:'https://www.lidl.si'+item.canonicalPath,
        cents:number(p.price),regular:p.discount?.fromRecommendedPrice?undefined:number(p.oldPrice??(card?base.price:undefined))||undefined,card,from,until})
    }
    add(base)
    for(const l of item.lidlPlus||[])if(!l.lidlPlusText||/^z lidl plus$/i.test(l.lidlPlusText))add(l.price,'Lidl Plus')
  }
  if(!found)throw Error('Ponudba ni berljiva.')
  return rows
}
async function lidl(){
  const home=await page(sources.lidl)
  const links=[...new Set(Array.from(home.matchAll(/href="(\/h\/[a-z0-9-]+\/h\d+)"/g),m=>m[1]))]
  const end=links.findIndex(x=>x.startsWith('/h/vino-'))
  const cats=links.slice(0,end>=0?end+1:14)
  if(!cats.length)throw Error('Ni kategorij.')
  return collect(cats,async path=>lidlPage(await page('https://www.lidl.si'+path)))
}

type SparProduct={name:string,price:number,slug:string,promotions?:{type:string,isActive:boolean,description:string,conditions:unknown[],restrictions:unknown[],benefit:{type:string,value?:number},startDateTime:string,endDateTime:string}[]}
export function sparPage(h:string,expected:number){
  const deals:Deal[]=[]
  let pages=0,found=0
  function walk(v:unknown){
    if(!v||typeof v!=='object')return
    const o=v as Record<string,unknown>
    if(o.__typename==='PaginationModel'&&o.page===expected)pages=Number(o.pages)
    if(o.__typename==='CatalogProductModel'){
      found++
      const item=o as unknown as SparProduct
      for(const p of item.promotions||[]){
        if(!p.isActive||p.type!=='specialPrice'||p.benefit?.type!=='unitPrice'||p.conditions?.length||p.restrictions?.length)continue
        const title=item.name.trim()
        if(!title||/multipak|kupon|količin|nakup|gratis|\d+\s*\+\s*\d+/i.test(p.description+' '+title))continue
        const cents=number(p.benefit.value)
        if(!cents||number(item.price)<=cents)continue
        // Spar's catalog represents local midnight as 22:00 UTC year-round.
        const from=new Date(Date.parse(p.startDateTime)+7200000).toISOString().slice(0,10)
        const until=p.endDateTime?.slice(0,10)
        deals.push({title,from,until,cents,regular:number(item.price),link:sources.spar+(expected>1?'?currentPage='+expected:''),
          card:/plus|kartic/i.test(p.description)?'SPAR plus':undefined})
      }
      return
    }
    for(const a of Object.values(o))walk(a)
  }
  for(const [,chunk] of h.matchAll(/<script[^>]*>self\.__next_f\.push\(([\s\S]*?)\)<\/script>/g)){
    if(!chunk.includes('CatalogProductModel')&&!chunk.includes('PaginationModel'))continue
    const content=JSON.parse(chunk)[1]
    if(typeof content==='string')walk(JSON.parse(content.slice(content.indexOf(':')+1)))
  }
  if(!pages||!found)throw Error('Izdelki niso na voljo.')
  return {deals,pages}
}
async function spar(){
  const first=sparPage(await page(sources.spar),1)
  const rest=await collect(Array.from({length:Math.min(32,first.pages)-1},(_,i)=>i+2),
    async n=>sparPage(await page(sources.spar+'?currentPage='+n),n).deals,2)
  return {deals:[...first.deals,...rest.deals],partial:rest.partial||first.pages>32}
}

export function tusPage(h:string,today:string){
  const cards=h.split('<div class="card card-product product"').slice(1)
  if(!cards.length)throw Error('Manjkajo izdelki.')
  const deals:Deal[]=[]
  for(const part of cards){
    const block=part.split('</li>')[0]
    const link=block.match(/href="(https:\/\/www\.tus\.si\/izdelki\/[a-zA-Z0-9%_-]+\/)"/)?.[1]
    const title=htmlText(block.match(/<h3>([\s\S]*?)<\/h3>/)?.[1]||'')
    const cents=asCents(block.match(/class="price">\s*(\d+,\d\d)/)?.[1]||'')
    const regular=asCents(block.match(/Redna cena:\s*(\d+,\d\d)/)?.[1]||'')
    if(!title||!cents||!link||!regular||regular<=cents||/kupon|ob nakupu|\d+\s*\+\s*\d+/i.test(title))continue
    deals.push({link,title,cents,regular,from:today})
  }
  return deals
}
export function tusDetail(deal:Deal,h:string){
  const text=htmlText(h)
  const info=text.split('Veljavnost akcije:')[1]?.slice(0,254)
  const dates=info?.match(/(\d{1,2})\.\s*(?:(\d{1,2})\.\s*)?(?:(20\d\d)\s*)?-\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(20\d\d)/)
  if(!info||!dates||/ob nakupu|s kuponom|ob predložitvi kupona/i.test(info))return []
  const [,d,m,y,end,month,year]=dates
  const from=slDate(d+'.'+(m||month)+'.'+(y||String(Number(year)-(Number(m)>Number(month)?1:0))))
  const cents=asCents(text.match(/Akcijska cena:\s*(\d+,\d\d)/i)?.[1]||'')
  if(!cents||cents!==deal.cents)return []
  return [{...deal,from,until:slDate(end+'.'+month+'.'+year),card:/Tuš klub kartic/i.test(info)&&!/brez.*kartice/i.test(info)?'Tuš klub':undefined}]
}
async function tus(foods:Food[],today:string){
  const home=await page(sources.tus)
  const n=Math.max(1,...Array.from(home.matchAll(/aktualno-iz-kataloga\/page\/(\d+)\//g),m=>Number(m[1])))
  const result=await collect(Array.from({length:Math.min(26,n)},(_,i)=>i+1),async i=>
    tusPage(i===1?home:await page(sources.tus+'page/'+i+'/'),today))
  const candidates=result.deals.filter(d=>foods.some(f=>identify(f,d)))
  const room=45-Math.min(26,n)
  const details=await collect(candidates.slice(0,room),async d=>tusDetail(d,await page(d.link)))
  return {deals:details.deals,partial:result.partial||n>26||details.partial||candidates.length>room}
}

export function hoferPage(h:string){
  const deals:Deal[]=[]
  const cards=Array.from(h.matchAll(/<a href="(\/izdelek\/[^"]+)"[^>]*class="[^"]*product-tile__link[^"]*">([\s\S]*?)<\/a>/g))
  if(!cards.length)throw Error('Manjkajo izdelki.')
  for(const [,path,block] of cards){
    const get=(field:string)=>htmlText(block.split('data-test="product-tile__'+field+'"')[1]?.split('</div>')[0]?.replace(/^[^>]*>/,'')||'')
    const name=get('name'),brand=get('brandname'),pack=get('unit-of-measurement')
    const raw=htmlText(block.split('data-test="product-tile__price"')[1]||'')
    const prices=Array.from(raw.matchAll(/(\d+,\d{2})\s*€/g),m=>asCents(m[1]))
    const from=slDate(get('on-sale-label'))
    if(!isDay(from)||!prices.length||!name||!pack)continue
    deals.push({title:[brand,name,pack].filter(Boolean).join(' '),pack,from,
      cents:Math.min(...prices),regular:prices.length>1?Math.max(...prices):undefined,
      link:'https://www.hofer.si'+path})
  }
  return deals
}
async function hofer(today:string){
  const home=await page(sources.hofer).catch(()=>'')
  const links=[...new Set(Array.from(home.matchAll(/href="\/posebna-ponudba\/(\d{4}-\d\d-\d\d)"/g),m=>m[1]))].filter(s=>s<=today&&Date.parse(today)-Date.parse(s)<7*86400000)
  const specials=await collect(links,s=>page('https://www.hofer.si/posebna-ponudba/'+s).then(hoferPage)).catch(()=>({deals:[],partial:true}))
  try{
    const {readBooklet}=await import('./hofer-pdf.ts')
    const pdf=await readBooklet(home,today)
    return {deals:[...specials.deals,...pdf.deals],partial:!home||specials.partial||pdf.partial}
  }catch(error){
    if(!specials.deals.length)throw error
    return {...specials,partial:true}
  }
}
export async function source(store:string,foods:Food[],today:string){
  switch(store){
    case 'dm':return (await import('./dm.ts')).dm(foods,today)
    case 'tus':return tus(foods,today)
    case 'spar':return spar()
    case 'lidl':return lidl()
    case 'hofer':return hofer(today)
    default:throw Error('Neznana trgovina.')
  }
}
