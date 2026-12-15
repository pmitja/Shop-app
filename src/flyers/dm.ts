import {searchBrowser} from '../../server/search-browser.ts'
import {norm,asCents,type Food} from '../model.ts'
import type {Deal} from './match.ts'
import type {Feed} from './feeds.ts'

// Only fixed public categories are requested. Neither private food names nor credentials leave the app.
const categories=[
  {match:/aquafresh|zobn\w* (past|krem)|colgate|sensodyne|elmex/,url:'https://www.dm.si/zdravje/nega-zob/zobne-kreme'},
  {match:/deo(dorant)?\b|dezodorant|deodorant|roll[- ]?on|garnier|mineral|antiperspirant/,url:'https://www.dm.si/nega-in-disave/nega-telesa/dezodoranti'}
]
export function dmItem(label:string,link:string,today:string):Deal|undefined{
  const match=label.replace(/\s+/g,' ').match(/^(.+?);\s*Blagovna znamka:\s*([^;]+);\s*Cena:\s*([\d,]+)\s*€;/i)
  if(!match||!/^https:\/\/www\.dm\.si\/p\/d\/\d+\//.test(link)||/ni dobavljivo|trenutno ni na voljo|razprodano|kupon|prej[šs]nja cena/i.test(label))return
  const [,desc,brand,value]=match
  const title=brand+' '+desc
  const pack=desc.match(/\d+\s*[×x]\s*\d+(?:[.,]\d+)?\s*(ml|g|l)\b/i)?.[0]
  return {title,pack,link,cents:asCents(value),from:today,online:true}
}
export async function dm(foods:Food[],today:string):Promise<Feed>{
  const relevant=categories.filter(c=>foods.some(f=>c.match.test(norm(f.name))))
  if(!relevant.length)return {deals:[],partial:false}
  const browser=await searchBrowser()
  const timer=setTimeout(()=>void browser.close(),51000)
  try{
    const deals=new Map<string,Deal>()
    let partial=false,completed=0
    await Promise.all(relevant.map(async c=>{
      const page=await browser.newPage({locale:'sl-SI'})
      try{
        await page.route('**/*',r=>['image','font','media'].includes(r.request().resourceType())?r.abort():r.continue())
        await page.goto(c.url,{waitUntil:'domcontentloaded',timeout:15000})
        const cards=page.locator('a[href*="/p/d/"]')
        await cards.first().waitFor({state:'attached',timeout:11000})
        const more=page.getByText(/Naloži več/i).first()
        await more.waitFor({state:'visible',timeout:2400}).catch(()=>{})
        for(let i=0;i<16;i++){
          const count=await cards.count()
          if(!await more.isVisible())break
          try{
            const button=page.getByRole('button',{name:/Naloži več/i}).first()
            if(await button.isVisible())await button.press('Enter',{timeout:2400})
            else await more.click({timeout:2600})
            await cards.nth(count+8).waitFor({state:'attached',timeout:4500})
          }catch{if(await cards.count()<=count){partial=true;break}}
        }
        if(await more.isVisible())partial=true
        const rows=await cards.evaluateAll(links=>links.map(a=>[(a as HTMLAnchorElement).href,a.parentElement?.innerText.split('\n')[0]||'']))
        let ok=0
        for(const [url,label] of rows){
          const d=dmItem(label,url,today)
          if(d){deals.set(url,d);ok++}
        }
        if(ok)completed++
        else partial=true
      }catch{partial=true}finally{await page.close().catch(()=>{})}
    }))
    if(!completed)throw Error('Ni dostopnih izdelkov.')
    return {deals:[...deals.values()],partial}
  }finally{clearTimeout(timer);await browser.close()}
}
