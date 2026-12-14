import {chromium} from 'playwright'
import {search} from '../server/shop-search.ts'
import assert from 'node:assert/strict'
import {eventSchema} from '../src/validation.ts'
const events=[{id:'tomato-test',clearDemo:true,foods:[{name:'Češnjev paradižnik',id:'tomato',icon:4,unit:'250 g'}],lines:[{food:'tomato',line:{qty:2,done:false}}]}]
const b=await chromium.launch()
try{
 const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 p.setDefaultTimeout(15000)
 let start,results
 p.on('pageerror',e=>console.log(e.message))
 await p.route('**/api/**',async route=>{
   const req=route.request()
   const url=new URL(req.url())
   const body=req.postDataJSON()
   let result=null
   if(url.pathname==='/api/session')result={local:true,authenticated:true,setup:false}
   if(url.pathname==='/api/changes'){
     if(body)events.push(eventSchema.parse(body))
     result={events:events.slice(Number(url.searchParams.get('after'))),cursor:events.length,more:false}
   }
   if(url.pathname==='/api/shop/search')result=results=await search('spar',body.term)
   if(url.pathname==='/api/shop/start')start=body
   await route.fulfill({json:result})
 })
 async function open(){
   await p.goto('http://127.0.0.1:5173/')
   await p.locator('.listrow').filter({hasText:'Češnjev paradižnik'}).waitFor()
   await p.locator('.shoplinks button').filter({hasText:'SPAR'}).click()
   await p.locator('.onextra label').filter({hasText:'Češnjev paradižnik'}).click()
 }
 await open()
 await p.locator('.onsearch button').click()
 const choices=p.locator('.suggest .packoption').filter({has:p.locator('a[href$="550810"]')}).locator('button')
 await choices.first().waitFor({timeout:30000})
 assert.equal(await choices.count(),2)
 const larger=results.find(d=>d.url.endsWith('647267'))
 if(larger){
   const option=p.locator('.suggest .packoption').filter({has:p.locator('a[href$="647267"]')})
   assert.equal(await option.getByText('Ni na voljo').count(),larger.unavailable?1:0)
   assert.equal(await option.locator('button').count(),larger.unavailable?0:1)
 }
 assert.equal(await p.locator('.suggest').getByText(/SALSA|MUTTI/).count(),0)
 const action=p.locator('.onbottom .primary')
 assert(await action.isDisabled())
 await p.screenshot({path:'tools/tomato-found.png'})
 await choices.nth(1).click()
 await p.locator('.onlinechosen').waitFor()
 assert(await action.isEnabled())
 await p.screenshot({path:'tools/tomato-ready.png'})
 await action.click()
 await p.waitForTimeout(300)
 assert.equal(start.items[0].qty,3)
 assert(start.items[0].url.endsWith('550810'))
 await open()
 await p.locator('.onlinechosen').waitFor()
 assert(await action.isDisabled())
 await p.locator('.packbuttons button').first().click()
 await action.click()
 await p.waitForTimeout(300)
 assert.equal(start.items[0].qty,2)
 assert.equal(events.at(-1).foods[0].unit,'250 g')
 console.log('OK. Alternative pack, both quantities, no silent substitution on next visit, no change to shopping list.')
}finally{await b.close()}
