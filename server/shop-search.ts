import type {Page} from 'playwright'
import {searchBrowser} from './search-browser.ts'
import {type Market,type SearchProduct,sku,searchURL} from '../src/online.ts'
import type {Food} from '../src/model.ts'
import {readQuote,webPrices} from './quotes.ts'

// Limit the search to product links actually displayed by the selected store.
export async function visibleProducts(page:Page,key:Market,term:string){
  const prefix={dm:'/p/d/',spar:'/p/'}[key]
  const search=searchURL(key,term)
  const response=await page.goto(search,{waitUntil:'domcontentloaded',timeout:17000})
  if(!response?.ok())throw Error('Search unavailable')
  const cards=page.locator('a[href*="'+prefix+'"]:visible')
  const empty=page.getByText(/ni zadetkov|ni bilo mogoče najti|ni rezultatov|nismo našli|ni izdelkov za/i).first()
  await cards.first().or(empty).first().waitFor({timeout:11000}).catch(()=>{})
  if(new URL(page.url()).origin!==new URL(search).origin)throw Error('wrong store')
  const rows=await cards.evaluateAll(links=>links.map(el=>({
    url:(el as HTMLAnchorElement).href.split(/[?#]/)[0],text:(el as HTMLElement).innerText,
    heading:el.querySelector('h3')?.innerText.trim(),imageName:el.querySelector('img')?.alt.trim(),
    unavailable:Array.from(el.closest('[data-testid$="-productCard"]')?.querySelectorAll('button')??el.parentElement?.querySelectorAll('button')??[]).some(b=>/^ni na voljo$/i.test(b.innerText.trim())),
    label:el.parentElement?.innerText||'',
    card:el.parentElement?.innerText.split('\n')[0]||''
  })))
  const products=new Map<string,SearchProduct>()
  for(const {url,text,card,heading,imageName,unavailable,label} of rows){
    const id=sku(key,url)
    if(!id||products.has(id))continue
    const lines=text.split(/\n/).map(x=>x.trim()).filter(Boolean)
    let title=''
    if(key==='dm'){
      const m=card.match(/^(.+?);\s*Blagovna znamka:\s*([^;]+);/i)
      if(m)title=m[2]+' '+m[1]
    }else{
      title=heading||lines.find(s=>!s.includes('€')&&!/^prihranek|^prej|^pc30/i.test(s))||''
      const prefix=title.replace(/(?:\.{3}|…)\s*$/,'').trim()
      if(prefix&&prefix!==title&&imageName?.startsWith(prefix))title=imageName

    }
    if(title&&title.length<=260)products.set(id,key==='spar'&&unavailable?{url,title,unavailable:true}:{url,title,quote:readQuote(key,title,url,label)})
  }
  return [...products.values()].slice(0,55)
}
export async function search(key:Market,term:string){
  const browser=await searchBrowser()
  try{
    const page=await browser.newPage({locale:'sl-SI'})
    await page.route('**/*',r=>['font','image','media'].includes(r.request().resourceType())?r.abort():r.continue())
    return await visibleProducts(page,key,term)
  }finally{await browser.close()}
}

// Process a bounded batch in isolated pages. A failing query never drops the
// prices from other favorites. Only the search term goes to the retailer.
export async function quoteBatch(store:Market,foods:Food[],today:string){
  const browser=await searchBrowser()
  const at=new Date().toISOString()
  const timer=setTimeout(()=>void browser.close().catch(()=>{}),75000)
  const prices:ReturnType<typeof webPrices>=[]
  const failed:string[]=[]
  const work=foods.slice()
  async function worker(){
    while(work.length){
      const f=work.shift()!
      let page:Page|undefined
      try{
        page=await browser.newPage({locale:'sl-SI'})
        await page.route('**/*',r=>['font','image','media'].includes(r.request().resourceType())?r.abort():r.continue())
        let products=await visibleProducts(page,store,f.name)
        const saved=f.web?.[store]
        if(saved&&sku(store,saved.url)&&!products.some(p=>sku(store,p.url)===sku(store,saved.url))){
          // A favorite can be stored under a personal nickname. Only search on
          // the retailer's own origin and verify the saved SKU on the returned card.
          const query=saved.title.split(',')[0].trim().slice(0,120)
          if(query&&query!==f.name){
            const more=await visibleProducts(page,store,query)
            products.push(...more.filter(p=>sku(store,p.url)===sku(store,saved.url)))
          }
        }
        if(!products.length&&store==='dm'&&/^aquafresh\s/i.test(f.name))products=await visibleProducts(page,store,'Aquafresh')
        if(products.length&&products.every(p=>!p.unavailable&&!p.quote))failed.push(f.id)
        prices.push(...webPrices(f,store,products,today,at))
      }catch{failed.push(f.id)}
      finally{await page?.close().catch(()=>{})}
    }
  }
  try{
    await Promise.all([worker(),worker()])
    return {prices,failed}
  }finally{clearTimeout(timer);await browser.close()}
}
