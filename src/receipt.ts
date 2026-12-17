import {norm,uid,asCents,preference,lactoseFree,type Food} from './model.ts'
import {packLabel} from './units.ts'

export type Entry={id:string,original:string,food:string,name:string,unit:string,amount:string,qty:string,regular:string,sale:boolean,enabled:boolean}
export function candidate(text:string,foods:Food[],unit='') {
  const clean=(s:string)=>norm(s).replace(/[^a-z0-9]+/g,' ').trim()
  const t=clean(text)
  if(!t) return ''
  const words=t.split(' ').filter(w=>w.length>=3)
  const free=lactoseFree(text)
  const rated=foods.filter(f=>{
    if(f.hidden||(!free&&preference(f)==='only'))return false
    const size=unit&&(packLabel(f.unit)||packLabel(f.name))
    return !size||size===unit
  }).map(f=>{
    const n=clean(f.name)
    const parts=n.split(' ').filter(w=>w.length>=3)
    const match=parts.filter(w=>words.some(x=>x===w||(x.length>=4&&w.length>=4&&(x.startsWith(w)||w.startsWith(x))))).length
    const points=n===t?100:n.length>2&&(' '+t+' ').includes(' '+n+' ')?80+Math.min(n.length,18):match?Math.round(65*match/parts.length):0
    return {f,points}
  }).sort((a,b)=>b.points-a.points)
  if(!rated[0]||rated[0].points<30||rated[0].points===rated[1]?.points) return ''
  return rated[0].f.id
}

export function entry(food='',name='',amount='',qty='1',original=''):Entry{
  return {id:uid(),food,name:name.slice(0,100),amount,qty,unit:'',regular:'',enabled:!!food,sale:false,original}
}
const price=/\b(\d{1,5})\s*[,\.]\s*(\d{2})(?!\d)/g
const ignore=/\b(skupaj|vmesni|gotovina|placilo|placati|placano|vracilo|kartica|karticno|dobroimetje|popust|osnova|davek|ddv|total|znesek|racun|davcna|prejeli|prihranek|zaokrozitev|terminal|visa|mastercard|menjava|vrnjeno|sestevek|hvala|blagajna)\b/
const mult=/(\d{1,4}(?:[.,]\d{1,3})?)\s*(?:kg|kos|kom)?\s*[x×*]\s*(\d{1,5}[.,]\d{2})/i
function describe(text:string) {
  return text.replace(mult,' ').replace(price,' ').replace(/^\s*\d{5,}\s*/, '').replace(/\s+(?:eur|[a-z])\s*$/i,'').replace(/[€*]/g,'').trim()
}
// In an order the last multiplier is the purchased quantity. An earlier
// multiplier (e.g. 2X140G) is part of the product's retail pack.
function orderEntry(line:string,foods:Food[]){
  const match=line.match(/^(.+?)\s+(\d{1,4}|\?)\s*×\s*(\d{1,5}[.,]\d{2}|\?)\s*€$/)
  if(!match)return
  const [,title,qty,price]=match
  const suffix=title.match(/[\s,]+((?:\d+\s*[x×*]\s*)?\d+(?:[.,]\d+)?\s*[a-z]+)$/i)
  const unit=suffix?packLabel(suffix[1])||'':''
  const name=unit&&suffix?title.slice(0,suffix.index):title
  const food=candidate(name,foods,unit)
  const row=entry(food,name,price==='?'?'':price.replace('.',','),qty==='?'?'':qty,line)
  row.unit=unit
  row.sale=/akcij|znizan/i.test(norm(name))
  if(!row.qty||!row.amount)row.enabled=false
  return row
}
export function parse(text:string,foods:Food[],label=false,preselect='') {
  const lines=text.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean)
  const rows:Entry[]=[]
  let prev=''
  for(const line of lines){
    if(ignore.test(norm(line)) || /-\s*\d+[.,]\d{2}/.test(line)){prev='';continue}
    const order=!label&&orderEntry(line,foods)
    if(order){rows.push(order);prev='';continue}
    const matches=Array.from(line.matchAll(price))
    if(!matches.length){prev=line;continue}
    const multMatch=line.match(mult)
    const q=multMatch?.[1].replace('.',',')||'1'
    const amount=multMatch?.[2].replace('.',',')||(matches.at(-1)![1]+','+matches.at(-1)![2])
    if(!asCents(amount))continue
    let name=describe(line)
    if(!/[a-z]{2}/.test(norm(name)))name=describe(prev)
    if(!label&&!/[a-z]{2}/.test(norm(name))) continue
    const product=label?preselect||candidate(lines.join(' '),foods):candidate(name,foods)
    const row=entry(product,name,amount,q,line)
    row.sale=/akcij|znizan/i.test(norm(label?text:line))
    rows.push(row)
    if(label)break
    prev=''
  }
  if(label&&!rows.length)rows.push(entry(preselect||candidate(text,foods),describe(lines[0]||'')))
  return rows
}

