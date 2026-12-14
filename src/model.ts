export type Store = { id:string, name:string, active:boolean, flyer?:string, card?:boolean, webDaily?:boolean }
export type ProductLink={url:string,title:string,alternativeFor?:string}
export type Food = { web?:Record<string,ProductLink>, id:string, name:string, unit:string, icon:number, hidden?:boolean, sample?:boolean, dairy?:'prefer'|'only'|'any', accepted?:string[] }
export type Price = { pack?:string, id:string, food:string, store:string, cents:number, date:string, at:string, until?:string, source:'Ročno'|'Račun'|'Etiketa'|'Primer'|'Letak'|'Splet', promo?:boolean, regular?:number, offer?:{title:string, link:string, key:string, target:string, free:boolean, review:boolean, card?:string} }
export type FlyerCheck={store:string,at:string,signature:string,ids:string[],partial:boolean,suggestions?:Price[]}
export type Line = { qty:number, done:boolean, paid?:Price }
export type Basket = { id:string, date:string, lines:{food:string,name:string,unit:string,qty:number,price?:Price}[] }
export type Strategy={threshold:number,limit?:number,store?:string}
export type Data = { strategy?:Strategy, foods:Food[], stores:Store[], prices:Price[], list:Record<string,Line>, baskets:Basket[], demo:boolean, checks?:FlyerCheck[] }
export type Change = { strategy?:Strategy,
  id:string, foods?:Food[], stores?:Store[], prices?:Price[],
  lines?:{food:string,line:Line|null}[], basket?:Basket, clearDemo?:boolean,
  replace?:Data, checks?:FlyerCheck[]
}
export const uid = () => crypto.randomUUID()
const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Ljubljana',year:'numeric',month:'2-digit',day:'2-digit'})
export const localDate=(d:Date)=>formatter.format(d)
export function day(offset=0) {
  const today=localDate(new Date())
  if(!offset) return today
  const d=new Date(today+'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()+offset)
  return d.toISOString().slice(0,10)
}
export const dateText = (date:string) => date.split('-').reverse().map(Number).join('. ')
export function money(cents:number) { return (cents/100).toLocaleString('sl-SI',{minimumFractionDigits:2,maximumFractionDigits:2})+' €' }
export const count = (n:number) => n+' '+(n%100===1?'izdelek':n%100===2?'izdelka':[3,4].includes(n%100)?'izdelki':'izdelkov')
export function asCents(text:string) {
  const str = text.trim().replace(',','.')
  return /^\d{1,5}(\.\d{1,2})?$/.test(str) ? Math.round(Number(str)*100) : 0
}
export const norm=(s:string)=>s.toLocaleLowerCase('sl-SI').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
export const pics=['Banane','Mleko','Kruh','Jajca','Paradižnik','Jogurt','Avokado','Sir','Jabolka','Piščanec','Brokoli','Testenine','Maslo','Korenje','Namaz','Drugo']
export function picture(s:string){
  const found=['banan','mlek','kruh|zema|toast','jajc','paradiz','jogurt|puding|smetan|skut','avokad','sir|edam|gouda','jabol','piscan|file|meso','brokol','testen|makaron|spaget|fusill','maslo','koren','marmelad|namaz'].findIndex(p=>new RegExp(p).test(norm(s)))
  return found<0?15:found
}
export const shops:Store[]=[
  {id:'hofer',name:'Hofer',active:true,flyer:'https://www.hofer.si/aktualni-letaki-in-brosure'},
  {id:'lidl',name:'Lidl',active:true,flyer:'https://www.lidl.si/c/spletni-katalog/s10019133'},
  {id:'spar',name:'Spar',active:true,flyer:'https://www.spar.si/letak'},
  {id:'tus',name:'Tuš',active:true,flyer:'https://www.tus.si/katalog/'},
  {id:'dm',name:'dm',active:true,flyer:'https://www.dm.si/'},
  {id:'mueller',name:'Müller',active:true,flyer:'https://www.mueller.si/letaki-in-revije/'},
]

export function sample():Data {
  const d:Data={foods:[],stores:shops,prices:[],list:{},baskets:[],demo:true}
  const products:[string,string,number,number,number[],number?][]=[
    ['Banane','1 kg',0,1,[129,149,169,159],169],
    ['Alpsko mleko','3,5 % m. m. · 1 l',1,2,[159,139,149,169]],
    ['Polnozrnati kruh','500 g',2,1,[229,239,199,259]],
    ['Jajca iz proste reje','10 kos',3,1,[329,319,359,289],349],
    ['Češnjev paradižnik','250 g',4,2,[169,179,199,189]],
    ['Grški jogurt','400 g',5,1,[199,159,189,219],209],
    ['Avokado','1 kos',6,2,[139,159,149,169]],
    ['Sir gauda','250 g',7,1,[319,299,269,339]],
    ['Piščančji file','500 g',9,1,[529,479,569,549]],
    ['Jabolka gala','1 kg',8,1,[159,189,199,179]],
    ['Testenine','500 g',11,2,[159,179,139,169]],
    ['Maslo','250 g',12,1,[279,289,309,249]],
    ['Brokoli','1 kos',10,0,[189,159,179,199]],
    ['Korenje','1 kg',13,0,[139,159,129,169]],
    ['Jagodna marmelada','350 g',14,0,[279,299,319,349]]
  ]
  products.forEach(([name,unit,icon,qty,prices,regular],i)=>{
    const food='demo'+i
    d.foods.push({id:food,name,unit,icon,sample:true})
    prices.forEach((cents,j)=>{
      const store=shops[j].id
      const sale=regular && cents===Math.min(...prices)
      const date=day(-1-(i+j)%4)
      const common={food,store,source:'Primer' as const,at:date+'T09:00:00Z'}
      if(sale) d.prices.push({...common,date:day(-12),id:food+'reg',cents:regular})
      d.prices.push({...common,date,id:food+store,cents,until:sale?day(4):undefined})
    })
    if(qty) d.list[food]={qty,done:i>=9}
  })
  return d
}
function upsert<T extends {id:string}>(all:T[],items?:T[]){
  if(!items?.length) return all
  const map=new Map(all.map(x=>[x.id,x]))
  items.forEach(item=>map.set(item.id,item))
  return Array.from(map.values())
}
export function apply(data:Data, event:Change):Data {
  if(event.replace){
    const data=event.replace
    return {...data,stores:[...data.stores,...shops.slice(4).filter(s=>!data.stores.some(t=>t.id===s.id||norm(t.name)===norm(s.name)))]}
  }
  const list={...data.list}
  for(const {food,line} of event.lines||[]){
    if(line) list[food]=line
    else delete list[food]
  }
  let foods=upsert(data.foods,event.foods)
  const checks=event.checks?[...(data.checks||[]).filter(old=>!event.checks!.some(c=>c.store===old.store&&c.at>=old.at)),...event.checks.filter(c=>!(data.checks||[]).some(old=>old.store===c.store&&old.at>c.at))]:data.checks
  let prices=event.prices?.length ? upsert(data.prices,event.prices) : data.prices
  // A personal price replaces all fictional comparisons for this product.
  const real=new Set(event.foods?.filter(f=>!f.sample).map(f=>f.id))
  if(real.size){
    prices=prices.filter(p=>p.source!=='Primer'||!real.has(p.food))
    for(const id of real) if(list[id]?.paid?.source==='Primer')list[id]={...list[id],paid:undefined}
  }
  if(event.clearDemo){
    for(const f of foods) if(f.sample) delete list[f.id]
    foods=foods.filter(f=>!f.sample)
    prices=prices.filter(p=>p.source!=='Primer')
  }
  let baskets=event.basket?[...data.baskets,event.basket]:data.baskets
  if(event.clearDemo) baskets=baskets.map(b=>({...b,lines:b.lines.filter(l=>l.price?.source!=='Primer'&&foods.some(f=>f.id===l.food))})).filter(b=>b.lines.length)
  return {strategy:event.strategy??data.strategy,foods,list,prices,checks,stores:upsert(data.stores,event.stores),demo:data.demo&&!event.clearDemo,baskets}
}

export const isSale=(p:Price)=>!!(p.until||p.promo||(p.offer&&p.source!=='Splet'))
export const freeLabel=/\b(?:brez[ -]?laktoz\w*|lacto(?:se)?[ -]?(?:free|frei)|laktoz[ae]?\s*0(?:[,.]0+)?\s*%|0(?:[,.]0+)?\s*%\s*laktoz[ae]?\b)/
export const lactoseFree=(s:string)=>freeLabel.test(norm(s))
export const dairyFood=(s:string)=>/\b(mleko|mlecn\w*|jogurt\w*|skuta|smetan\w*|sir|kefir|maslo|puding\w*|mozzarella|mascarpone|burrata|ga[uv]da|ementalec|rikota|ricotta|parmezan|edamec|skyr|kislo mleko|pinjenec|sirotka|sircek|sirni)\b/.test(norm(s))&&!/rastlinsk|koko[sš]|mandljev|arasid|sojin|ovseni/.test(norm(s))
export function preference(f:Food){
  if(lactoseFree(f.name+' '+f.unit))return 'only'
  return f.dairy??(dairyFood(f.name)?'prefer':'any')
}
export function hash(s:string){
  let a=2166136261,b=5331
  for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b,33)^s.charCodeAt(i)}
  return (a>>>0).toString(36)+'-'+(b>>>0).toString(36)
}
export const foodKey=(f:Food)=>hash([norm(f.name),norm(f.unit),preference(f)].join('|'))
export function regularFor(prices:Price[],p:Price){
  if(p.regular)return p.regular
  // A brand variation or a lactose-free offer may have a different reference price.
  if(p.offer?.free||p.offer?.review)return undefined
  const at=p.offer?localDate(new Date(p.at)):p.date
  let found:Price|undefined
  for(const x of prices)if(x.store===p.store&&x.food===p.food&&x.pack===p.pack&&!isSale(x)&&x.date<=at&&x.at<=p.at&&
    (!found||x.date>found.date||x.date===found.date&&x.at>found.at))found=x
  return found?.cents
}
export function inDate(p:Price,today:string){
  return p.date<=today&&(p.until?p.until>=today:!isSale(p)||p.date===today)
}
export function isCurrent(data:Data,p:Price,f:Food,today:string){
  return !!p.offer&&p.food===f.id&&p.offer.target===foodKey(f)&&inDate(p,today)&&
    (preference(f)!=='only'||p.offer.free)&&!!data.checks?.some(c=>c.store===p.store&&c.ids.includes(p.id))
}
export function confirmed(f:Food,p:Price){
  return !p.offer?.review||!!f.accepted?.includes(p.offer.key)
}
export function permitted(f:Food,s:Store,p:Price){
  return (!p.offer?.card||!!s.card)&&confirmed(f,p)
}
// Keep alternatives for the latest review, separate from personal price history.
export function flyerChange(data:Data,check:FlyerCheck,prices:Price[],today:string){
  const ids=new Set(check.ids)
  const fresh:Price[]=[], suggestions:Price[]=[]
  const past=data.checks?.find(c=>c.store===check.store)
  if(check.partial&&past){
    for(const row of [...data.prices,...past.suggestions||[]]){
      if(!past.ids.includes(row.id)||!(row.until?row.until>=today:row.source==='Splet'&&row.date===today)||prices.some(p=>p.offer?.key===row.offer?.key&&p.food===row.food))continue
      ids.add(row.id)
      if(!data.prices.some(old=>old.id===row.id))suggestions.push(row)
    }
  }
  for(const p of prices){
    const food=data.foods.find(f=>f.id===p.food)
    if(!food||data.prices.some(old=>old.id===p.id))continue
    if(confirmed(food,p))fresh.push(p)
    else suggestions.push(p)
  }
  return {checks:[{...check,ids:[...ids],suggestions}],prices:fresh}
}
export function offers(data:Data,food:string,today=day()) {
  const current=new Map<string,Price>()
  const flyers:Price[]=[]
  const f=data.foods.find(x=>x.id===food)
  if(!f)return []
  for(const p of data.prices) {
    if(p.pack||p.food!==food||!inDate(p,today))continue
    if(p.offer){
      const s=data.stores.find(s=>s.id===p.store&&s.active)
      if(s&&isCurrent(data,p,f,today)&&permitted(f,s,p))flyers.push(p)
      continue
    }
    const old=current.get(p.store)
    if(!old||p.date>=old.date) current.set(p.store,p)
  }
  const prefer=preference(f)==='prefer'&&flyers.some(p=>p.offer?.free)
  for(const p of flyers){
    if(prefer&&!p.offer?.free)continue
    const old=current.get(p.store)
    if(!old || (old.offer?p.cents<old.cents:prefer||old.date<p.date&&(!isSale(old)||isSale(p))||p.cents<old.cents))current.set(p.store,p)
  }
  return data.stores.filter(s=>s.active && current.has(s.id)).map(s=>current.get(s.id)!)
    .filter(p=>!prefer||p.offer?.free).sort((a,b)=>a.cents-b.cents)
}
export function plan(data:Data,today=day()){
  return data.foods.filter(f=>data.list[f.id]&&!f.hidden).map(f=>{
    const line=data.list[f.id]
    const options=offers(data,f.id,today)
    const price=line.paid||options[0]
    const next=options.find(p=>p.store!==price?.store)
    return {f,line,price,store:data.stores.find(s=>s.id===price?.store),
      amount:price?Math.round(price.cents*line.qty):0,
      saved:price&&next?Math.round(Math.max(0,next.cents-price.cents)*line.qty):0}
  }).sort((a,b)=>Number(a.line.done)-Number(b.line.done))
}
export type Row=ReturnType<typeof plan>[number]
