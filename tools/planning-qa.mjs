import {chromium} from 'playwright'
import {eventSchema} from '../src/validation.ts'
import {day} from '../src/model.ts'
import {signature} from '../src/flyers/match.ts'
import {webPrices} from '../server/quotes.ts'
import assert from 'node:assert/strict'
const origin='http://127.0.0.1:5173'
const browser=await chromium.launch()
try{
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 const food={id:'banane',name:'Banane',unit:'1 kg',icon:0}
 const events=[]
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.setDefaultTimeout(5000)
 let requests=0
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
   if(url.pathname==='/api/leaflets')result={prices:[],check:{store:body.store,at:new Date().toISOString(),ids:[],partial:false,signature:signature(body.foods)}}
   if(url.pathname==='/api/web-prices'){
      requests++
      assert.deepEqual(body.foods.map(f=>f.id),[food.id])
      const product={title:'BANANE, TEHTANO, ENOTA 500G',url:'https://online.spar.si/p/banane-tehtano-enota-500g-11638',quote:{cents:75,kilo:149}}
      result={prices:body.store==='spar'?webPrices(food,'spar',[product],day(),new Date().toISOString()):[],failed:[]}
   }
   await route.fulfill({json:result})
 })
 await p.goto(origin)
 await p.locator('.planbutton').click()
 await p.locator('.planner input').fill('2,50')
 await p.screenshot({path:'tools/plan-mobile.png'})
 assert(await p.locator('.planner .primary').isEnabled())
 await p.locator('.planner .primary').click()
 await p.waitForTimeout(200)
 assert.equal(events.at(-1).strategy.threshold,250)
 await p.setViewportSize({width:1320,height:950})
 await p.reload()
 await p.locator('.planbutton').waitFor()
 await p.screenshot({path:'tools/planned.png'})
 await p.locator('.planbutton').click()
 assert.equal(await p.locator('.planner input').inputValue(),'2,5')
 await p.locator('.routeoption:not(.recommended)').first().click()
 await p.locator('.planner .primary').click()
 await p.waitForTimeout(200)
 assert.equal(events.at(-1).strategy.limit,1)
 events.push({id:'food',clearDemo:true,foods:[food],lines:[{food:food.id,line:{qty:1,done:false}}]})
 await p.reload()
 await p.locator('.listrow').filter({hasText:'Banane'}).waitFor()
 await p.locator('.refreshbtn').click()
 await p.locator('.dealrow').first().waitFor()
 assert.equal(requests,2)
 await p.getByRole('button',{name:'Zapri',exact:true}).click()
 assert((await p.locator('.rowstore').innerText()).includes('Spar'))
 await p.locator('.foodinfo').click()
 assert((await p.locator('.logrow').first().innerText()).includes('1,49 € / kg'))
 await p.getByText('Vnesi novo ceno').click()
 await p.getByLabel('Pakiranje v trgovini').fill('500 g')
 await p.locator('form input[inputmode=decimal]').first().fill('0,60')
 await p.getByText('Shrani ceno').click()
 await p.getByText('1,20 € / kg',{exact:true}).waitFor()
 await p.screenshot({path:'tools/units.png'})
 assert.deepEqual(errors,[])
 console.log('OK. Planner, threshold, persisted settings, refresh, different packs and unit prices.')
}finally{await browser.close()}
