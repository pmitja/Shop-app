import type {Page} from 'playwright'
import {launchCartBrowser} from './shop-browser.ts'
import {type Express,type Request} from 'express'
import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {norm} from '../src/model.ts'
import {markets,sku,sparStep,displayWeight,type Market,type CartEntry,type Progress,type Step} from '../src/online.ts'
import {search} from './shop-search.ts'

const added=(qty:number):Step=>({state:'done',note:'Dodano · '+qty+' kos.'})
const review=(note:string):Step=>({state:'review',note})
const wait=(note:string):Step=>({state:'wait',note})
const clean=(s:string)=>norm(s).replace(/[\s\u00ad]+/g,'')
async function loadProduct(page:Page,key:Market,item:CartEntry){
  const res=await page.goto(item.url,{waitUntil:'domcontentloaded',timeout:19000})
  const url=page.url().split(/[?#]/)[0]
  if(!res?.ok()||sku(key,url)!==sku(key,item.url))return false
  const titles=page.locator('h1:visible')
  await titles.first().waitFor({timeout:9500})
  return await page.waitForFunction(title=>Array.from(document.querySelectorAll('h1')).some(el=>
    el.offsetHeight&&el.innerText.toLocaleLowerCase('sl-SI').normalize('NFD').replace(/[\u0300-\u036f\s\u00ad]+/g,'')===title
  ),clean(item.title),{timeout:5400}).then(()=>true,()=>false)
}

export async function addDm(page:Page,item:CartEntry):Promise<Step>{
  if(!await loadProduct(page,'dm',item))return review('Preveri naziv in pakiranje.')
  const select=page.locator('select[title="Spremeni količino"]:visible').first()
  const button=page.locator('button#add-to-cart-button:visible').filter({hasText:/^V košarico$/}).first()
  await select.waitFor({timeout:6500})
  const promo=page.locator('[data-dmid="personalizationLayer-overlay"]:visible').first()
  await page.removeLocatorHandler(promo)
  await page.addLocatorHandler(promo,async()=>{
    await page.getByRole('button',{name:'Zapri',exact:true}).first().click({timeout:2000})
  })
  if(!await button.isEnabled()||!await select.locator('option[value="'+item.qty+'"]').count())return review('Preveri zalogo in količino v dm.')
  await select.selectOption(String(item.qty))
  if(await select.inputValue()!==String(item.qty))return review('Preveri količino.')
  await button.click({timeout:6000})
  // Never retry an uncertain click. Only a store acknowledgement counts.
  const positive=new RegExp('^'+item.qty+'\\s+izdel\\S*\\s+dodan\\S*\\s+v košarico','i')
  const ok=await page.getByText(positive).first().waitFor({state:'visible',timeout:6500}).then(()=>true,()=>false)
  return ok?added(item.qty):review('Preveri v košarici dm.')
}
export async function addSpar(page:Page,item:CartEntry,resume=false,hasCart=false):Promise<Step>{
  const id=sku('spar',item.url)
  const step=sparStep(item.title)
  if(/\btehtano\b/i.test(item.title)&&!step)return review('Preveri enoto tehtanega izdelka.')
  const modal=page.locator('[role="dialog"]:visible').last()
  const pickup=page.getByText(/Prevzem na:/i).first()
  const prompt='V oknu SPAR izberi mesto in poslovalnico. Prenos se bo nadaljeval sam. Če se ne, klikni Nadaljuj.'
  if(resume){
    if(await modal.isVisible()||!await pickup.isVisible())return wait(prompt)
    if(sku('spar',page.url().split(/[?#]/)[0])!==id)return review('Preveri izdelek v košarici SPAR.')
  }else{
    // A slow navigation can be retried before any store button has been pressed.
    const loaded=await loadProduct(page,'spar',item).catch(()=>loadProduct(page,'spar',item))
    if(!loaded)return review('Preveri naziv in pakiranje.')
    const reject=page.locator('button:visible').filter({hasText:/^Zavrni$/}).first()
    await reject.or(pickup).first().waitFor({state:'visible',timeout:4400}).catch(()=>{})
    if(await reject.isVisible())await reject.click()
    if(hasCart){
      // A product title can render before SPAR has restored the pickup cart.
      await pickup.waitFor({timeout:12000})
      await page.locator('[data-testid="header-cart-button"]:visible').filter({hasText:/[1-9]/}).first().waitFor({timeout:12000})
    }
  }
  const add=page.locator('button[data-add-button="true"][data-dtname="'+id+'"]:visible').filter({hasText:/^Dodaj$/}).first()
  const qty=page.locator('[data-testid="detail-cart-quantifier"][data-dtname="'+id+'"] input[type="number"]:visible')
  if(!await qty.count()&&!resume){
    await add.click({timeout:10500})
    const choice=page.getByText('Osebni prevzem (samo za živila)',{exact:true}).first()
    await choice.or(qty).first().waitFor({timeout:12000})
    if(await choice.isVisible()){
      await choice.click()
      await modal.getByRole('button',{name:'Naprej',exact:true}).click()
      return wait(prompt)
    }
  }
  await qty.waitFor({timeout:10500})
  if(!await pickup.isVisible())return review('Preveri način prevzema in količino.')
  const plus=page.locator('button[data-testid="Add__to__cart"][data-dtname="'+id+'"]:visible').first()
  const unit=(await page.locator('[data-testid="detail-cart-quantifier"][data-dtname="'+id+'"]').innerText()).trim().toLowerCase()
  if(step?unit!=='kg':unit!=='kos')return review('Preveri mersko enoto v SPAR.')
  const readCount=async()=>{
    const value=Number(await qty.inputValue())
    if(!step)return value
    const grams=value*1000
    return Math.abs(grams-Math.round(grams))<1e-7?Math.round(grams)/step:NaN
  }
  const start=await readCount()
  if(start<1||start>item.qty||!Number.isInteger(start))return review('Količino preveri ročno.')
  for(let n=start;n<item.qty;n++){
    await plus.click({timeout:6500})
    await page.waitForFunction(({id,value})=>
      Math.abs(Number(document.querySelector<HTMLInputElement>('[data-testid="detail-cart-quantifier"][data-dtname="'+id+'"] input')?.value)-value)<1e-8,
      {id,value:step?(n+1)*step/1000:n+1},{timeout:9000})
  }
  await page.waitForTimeout(660)
  if(await readCount()!==item.qty)return review('Preveri količino v SPAR.')
  return step?{state:'done',note:'Dodano · '+displayWeight(item.qty*step)}:added(item.qty)
}
export async function showCart(page:Page,key:Market){
  if(key==='dm'){
    await page.goto('https://www.dm.si/cart',{waitUntil:'domcontentloaded',timeout:18000})
  }else{
    if(new URL(page.url()).origin!=='https://online.spar.si')throw Error('wrong store')
    if(await page.locator('[data-testid="drawer-cart"]:visible').count())return
    await page.locator('button[data-testid="header-cart-button"]:visible').filter({hasText:/Košarica/i}).first().click({timeout:4500})
  }
}

type Job={progress:Progress,store:Market,items:CartEntry[],page?:Page}
const jobs=new Map<string,Job>()
async function resumeAfterPickup(job:Job,page:Page,entry:CartEntry,step:Step){
  // The store adds the first item when pickup is selected. Wait for the dialog
  // to close before adjusting its quantity and moving on to all remaining rows.
  await page.getByText(/Prevzem na:/i).first().waitFor({timeout:600000})
  await page.locator('[role="dialog"]:visible').first().waitFor({state:'hidden',timeout:600000})
  const {progress}=job
  if(progress.phase!=='waiting'||progress.results[entry.id]!==step||page.isClosed())return
  if(sku('spar',page.url().split(/[?#]/)[0])!==sku('spar',entry.url))return
  await run(job,true)
}

type CartQuantity={code:string|null,value:number,unit:string}
export function checkSparQuantities(items:CartEntry[],results:Progress['results'],quantities:CartQuantity[]){
  for(const entry of items){
    if(results[entry.id]?.state!=='done')continue
    const matches=quantities.filter(q=>q.code===sku('spar',entry.url))
    const step=sparStep(entry.title)
    const expected=step?entry.qty*step/1000:entry.qty
    if(matches.length!==1){
      results[entry.id]=review('Izdelka v košarici SPAR ni bilo mogoče potrditi. Preveri ga ročno.')
    }else if(matches[0].value!==expected||matches[0].unit!==(step?'kg':'kos')){
      results[entry.id]=review('Količina v košarici SPAR se razlikuje. Preveri jo ročno.')
    }
  }
}

async function verifySparCart(page:Page,job:Job){
  const rows=page.locator('[data-testid="drawer-cart"]:visible [data-testid="cart-quantifier"][data-dtname]:visible')
  await rows.first().waitFor({timeout:6500})
  const quantities=await rows.evaluateAll(nodes=>nodes.map(el=>({
    code:el.getAttribute('data-dtname'),
    value:el.querySelector<HTMLInputElement>('input[type="number"]')?.valueAsNumber??NaN,
    unit:(el as HTMLElement).innerText.trim().toLowerCase()
  })))
  checkSparQuantities(job.items,job.progress.results,quantities)
}

export async function run(job:Job,resume=false){
  const {progress,items,store}=job
  progress.phase='running'
  progress.note=''
  try{
    if(!job.page){
      // A new isolated store window leaves existing browser profiles and carts untouched.
      const browser=await launchCartBrowser({headless:false}).catch((error:Error)=>{
        progress.phase='closed'
        progress.note=error.message
      })
      if(!browser)return
      job.page=await browser.newPage({locale:'sl-SI',viewport:null}).catch(async error=>{
        await browser.close().catch(()=>{})
        throw error
      })
      job.page.setDefaultTimeout(5800)
      job.page.on('close',()=>{progress.phase='closed';void browser.close().catch(()=>{})})
    }
    const page=job.page
    for(const entry of items){
      if(page.isClosed()){progress.phase='closed';return}
      if(progress.results[entry.id]&&progress.results[entry.id].state!=='wait')continue
      progress.current=entry.id
      const hasCart=Object.values(progress.results).some(result=>result.state==='done')
      const step=await (store==='dm'?addDm(page,entry):addSpar(page,entry,resume,hasCart)).catch(()=>review('Dodajanje ni potrjeno. Preveri v trgovini.'))
      resume=false
      progress.results[entry.id]=step
      if(step.state==='wait'){
        if(page.isClosed()){progress.phase='closed';return}
        progress.phase='waiting'
        progress.note=step.note
        // Manual resume stays available if the pickup marker changes or times out.
        void resumeAfterPickup(job,page,entry,step).catch(()=>{})
        return
      }
    }
    if(page.isClosed()){progress.phase='closed';return}
    try{
      await showCart(page,store)
      if(store==='spar')await verifySparCart(page,job)
    }catch{
      if(store==='spar')checkSparQuantities(items,progress.results,[])
      progress.note='Odpri košarico v oknu trgovine in preveri vsebino.'
    }
    progress.phase=page.isClosed()?'closed':'finished'
  }catch{
    progress.phase='closed'
    progress.note=job.page?'Prenos se je prekinil. Pred ponovnim poskusom preveri košarico v trgovini.':'Zavihka trgovine ni bilo mogoče odpreti. Poskusi znova.'
  }
}

const store=z.enum(markets)
export const requestCart=z.object({store,items:z.array(z.object({
  id:z.string().regex(/^[a-zA-Z0-9-]{1,60}$/).refine(v=>!(v in Object.prototype)),
  url:z.string().max(512),title:z.string().min(1).max(260),qty:z.number().int().min(1).max(100)
})).min(1).max(150)}).refine(input=>{
  const ids=input.items.map(i=>sku(input.store,i.url))
  return ids.every(Boolean)&&new Set(ids).size===ids.length&&new Set(input.items.map(i=>i.id)).size===ids.length
})
export function cartRoutes(app:Express,session:(req:Request)=>string,local:(req:Request)=>boolean){
  app.use('/api/shop',(req,res,next)=>{if(!local(req))return res.sendStatus(403);next()})
  app.post('/api/shop/search',async(req,res)=>{
    const payload=z.object({store,term:z.string().trim().min(1).max(120)}).safeParse(req.body)
    if(!payload.success)return res.sendStatus(400)
    try{res.json(await search(payload.data.store,payload.data.term))}catch{res.sendStatus(502)}
  })
  app.post('/api/shop/:op',async(req,res)=>{
    const parsed=store.safeParse(req.body?.store)
    if(!parsed.success)return res.sendStatus(400)
    const key=session(req)+'-'+parsed.data
    const old=jobs.get(key)
    const op=req.params.op
    if(op==='start'){
      const input=requestCart.safeParse(req.body)
      if(!input.success)return res.sendStatus(400)
      if(old&&old.progress.phase!=='closed')return res.json(old.progress)
      const job:Job={...input.data,progress:{id:randomUUID(),rows:input.data.items.map(i=>i.id),phase:'running',results:{},note:'',current:''}}
      jobs.set(key,job)
      void run(job)
      return res.json(job.progress)
    }
    if(!old)return res.json(null)
    if(old.progress.phase==='closed')jobs.delete(key)
    if(op==='resume'&&old.progress.id===req.body.id&&old.progress.phase==='waiting')void run(old,true)
    if(op==='focus'&&old.page&&!old.page.isClosed())await old.page.bringToFront().catch(()=>{})
    res.json(old.progress)
  })
}
