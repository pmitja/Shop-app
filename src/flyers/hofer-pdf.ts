import {asCents} from '../model.ts'
import {type Deal,isDay} from './match.ts'
import {page,slDate} from './feeds.ts'

type Fragment={text:string,x:number,y:number,size:number}
// Use the promotion header on the same page. The publication date is not a sale period.
export function readSheet(items:Fragment[],issue:string,link:string):Deal[]{
  const header=items.filter(i=>i.y>620&&i.size>=12).map(i=>i.text).join(' ')
  const range=header.match(/\bod\s*(?:[a-zčšž]+,?\s*)?(\d{1,2})\.\s*(\d{1,2})\.\s*do\s*(?:[a-zčšž]+,?\s*)?(\d{1,2})\.\s*(\d{1,2})\./i)
  const start=!range&&/posebna ponudba/i.test(header)&&!/\bdo\b/i.test(header)
    ?header.match(/\bod\s*(?:[a-zčšž]+,?\s*)?(\d{1,2})\.\s*(\d{1,2})\./i):null
  if(!range&&!start)return []
  const [,fd,fm,td,tm]=(range||start)!
  const year=Number(issue.slice(0,4))+(issue.slice(5,7)==='12'&&Number(fm)===1?1:0)
  const from=slDate(fd+'.'+fm+'.'+year)
  const until=range?slDate(td+'.'+tm+'.'+(year+(Number(tm)<Number(fm)?1:0))):undefined
  if(!isDay(from)||until&&(!isDay(until)||from>until||Date.parse(until)-Date.parse(from)>21*86400000))return []
  if(start&&Math.abs(Date.parse(from)-Date.parse(issue))>10*86400000)return []
  const result:Deal[]=[]
  const currency=items.filter(w=>w.size>=25&&/^\d{1,3},\d{2}$/.test(w.text))
  for(const price of currency){
    const labels=items.filter(w=>w.y>price.y+30&&w.y<price.y+230&&w.size>=9&&w.size<14&&Math.abs(w.x-price.x)<24&&/[A-ZČŠŽ]{3}/.test(w.text))
      .sort((a,b)=>a.y-b.y)
    if(!labels.length)continue
    const base=labels[0]
    const nearby=items.filter(w=>Math.abs(w.x-base.x)<7&&w.y>=base.y-41&&w.y<=base.y+40).sort((a,b)=>b.y-a.y)
    const name=nearby.filter(w=>w.y>=base.y-1&&w.size>=9&&w.size<14).map(w=>w.text).join(' ')
    const brand=nearby.find(w=>w.y>base.y&&w.size<=7&&w.text===w.text.toUpperCase())?.text
    const label=items.find(w=>Math.abs(w.x-price.x)<37&&w.y>price.y+19&&w.y<price.y+34&&/^za /i.test(w.text))
    if(!label||/[+/]|\bgratis\b/i.test(label.text)||nearby.some(w=>/\d\s*[+×x]\s*\d/.test(w.text)))continue
    const quantity=nearby.find(w=>w.y<base.y&&/^\d+([,.]\d+)?\s*(g|kg|ml|l|kos)$/i.test(w.text))
    const pack=quantity?.text??label.text.replace(/^za /i,'')
    if(!name||!/^(?:\d+([,.]\d+)?\s*)?(?:g|kg|ml|l|kos)$/i.test(pack))continue
    result.push({title:[brand,name,pack].filter(Boolean).join(' '),pack,from,until,link,cents:asCents(price.text),cautious:!!start})
  }
  return result
}
const memo=new Map<string,Deal[]>()
async function readIssue(url:string,issue:string){
  const html=await page(url)
  const file=html.match(/"downloadPdfUrl":"(https:\/\/view\.publitas\.com\/\d+\/\d+\/pdfs\/[a-z0-9-]+\.pdf[^"]*)"/)?.[1]
  if(!file)throw Error('Ni dokumenta.')
  const cached=memo.get(file)
  if(cached)return cached
  // A new document has a new asset UUID. Only public, dated blocks are cached.
  const cache=typeof caches==='undefined'?undefined:(caches as unknown as {default?:Cache}).default
  const key=file.split('?')[0]+'?format=deals-v2'
  const previous=await cache?.match(key).catch(()=>undefined)
  if(previous)return await previous.json() as Deal[]
  const response=await fetch(file,{headers:{'user-agent':'Kosarica/1.1 (personal grocery planner)'},signal:AbortSignal.timeout(21000),redirect:'manual'})
  if(!response.ok||Number(response.headers.get('content-length'))>35000000)throw Error('Nedostopen dokument.')
  const {getDocumentProxy}=await import('unpdf')
  const pdf=await getDocumentProxy(new Uint8Array(await response.arrayBuffer()),{useSystemFonts:false,disableFontFace:true})
  const result:Deal[]=[]
  try{
    for(let i=2;i<=Math.min(40,pdf.numPages);i++){
      const sheet=await pdf.getPage(i)
      const content=await sheet.getTextContent()
      const seen=new Set<string>()
      const parts:Fragment[]=[]
      for(const token of content.items){
        if(!('str' in token)||!token.str.trim()||token.transform[0]<=0)continue
        const part={text:token.str.trim(),x:Math.round(token.transform[4]),y:Math.round(token.transform[5]),size:Math.round(token.height)}
        const key=part.text+':'+part.x+':'+part.y
        if(seen.has(key)||part.x<0||part.y<0)continue
        seen.add(key);parts.push(part)
      }
      result.push(...readSheet(parts,issue,url+'/page/'+i))
      sheet.cleanup()
    }
  }finally{await pdf.cleanup()}
  if(!result.length)throw Error('Ni zanesljivih blokov.')
  if(memo.size>=3)memo.clear()
  memo.set(file,result)
  await cache?.put(key,Response.json(result,{headers:{'Cache-Control':'public, max-age=86400'}})).catch(()=>{})
  return result
}
export async function readBooklet(html:string,today:string){
  const books=Array.from(html.matchAll(/>Letak od ([\d. ]+)<\/p>.{0,180}?href="(https:\/\/letaki\.hofer\.si\/[\w-]+)"/g),m=>({issue:slDate(m[1]),url:m[2]}))
    .filter(x=>isDay(x.issue)&&x.issue<=today&&Date.parse(today)-Date.parse(x.issue)<12*86400000)
  if(!books.length){
    // Publitas links directly to the current issue on the retailer's flyer subdomain.
    const host='https://letaki.hofer.si/'
    const root=await fetch(host,{redirect:'manual',signal:AbortSignal.timeout(8000)})
    const to=new URL(root.headers.get('location')||'/',host)
    if(to.origin!==new URL(host).origin||!/^\/[\w-]+\/?$/.test(to.pathname))throw Error('Ni letakov.')
    const issue=slDate((await page(to.href)).match(/Letak velja od ([\d. ]+)/)?.[1]||'')
    if(!isDay(issue)||issue>today||Date.parse(today)-Date.parse(issue)>12*86400000)throw Error('Ni aktualnega letaka.')
    books.push({url:to.href.replace(/\/$/,''),issue})
  }
  const deals:Deal[]=[]
  let partial=false
  for(const b of books.slice(0,2)){
    try{deals.push(...await readIssue(b.url,b.issue))}catch(e){if(import.meta.env?.DEV)console.warn('Letak',e instanceof Error?e.message:'error');partial=true}
  }
  if(!deals.length)throw Error('Brez razpoznavnih cen.')
  return {deals,partial}
}
