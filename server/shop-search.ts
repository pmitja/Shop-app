import {chromium,type Page} from 'playwright'
import {type Market,sku,searchURL} from '../src/online.ts'
import type {SearchProduct} from '../src/online.ts'

// Limit the search to product links actually displayed by the selected store.
export async function visibleProducts(page:Page,key:Market,term:string){
  const prefix={dm:'/p/d/',spar:'/p/'}[key]
  const search=searchURL(key,term)
  await page.goto(search,{waitUntil:'domcontentloaded',timeout:17000})
  const cards=page.locator('a[href*="'+prefix+'"]:visible')
  await cards.first().waitFor({timeout:11000}).catch(()=>{})
  if(new URL(page.url()).origin!==new URL(search).origin)throw Error('wrong store')
  const rows=await cards.evaluateAll(links=>links.map(el=>({
    url:(el as HTMLAnchorElement).href.split(/[?#]/)[0],text:(el as HTMLElement).innerText,
    heading:el.querySelector('h3')?.innerText.trim(),imageName:el.querySelector('img')?.alt.trim(),
    unavailable:Array.from(el.closest('[data-testid$="-productCard"]')?.querySelectorAll('button')??el.parentElement?.querySelectorAll('button')??[]).some(b=>/^ni na voljo$/i.test(b.innerText.trim())),
    card:el.parentElement?.innerText.split('\n')[0]||''
  })))
  const products=new Map<string,SearchProduct>()
  for(const {url,text,card,heading,imageName,unavailable} of rows){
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
    if(title&&title.length<=260)products.set(id,key==='spar'&&unavailable?{url,title,unavailable:true}:{url,title})
  }
  return [...products.values()].slice(0,55)
}
export async function search(key:Market,term:string){
  const browser=await chromium.launch()
  try{
    const page=await browser.newPage({locale:'sl-SI'})
    await page.route('**/*',r=>['font','image','media'].includes(r.request().resourceType())?r.abort():r.continue())
    return await visibleProducts(page,key,term)
  }finally{await browser.close()}
}
