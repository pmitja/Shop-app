import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

// Run after npm run build. Use the bundled Slovenian OCR in a real browser,
// without a database, a user account or a saved photograph of an order.
const server=await preview({preview:{host:'127.0.0.1',port:5319}})
const browser=await chromium.launch()
try{
  const page=await browser.newPage({viewport:{width:960,height:680}})
  await page.setContent(`<style>
    body {margin:0;font:28px Arial;color:#222}
    header {text-align:center;line-height:110px}
    section {display:grid;grid-template-columns:21% 65% 14%;align-items:center;height:190px;box-shadow:inset 0 2px #ddd}
    aside {text-align:center;color:#444}
    b {display:block;margin-top:8px;font-size:32px}
    span {text-align:center;border-radius:50%;background:#333;color:white;width:96px;font-size:36px;line-height:96px}
    </style>
    <header>Izdelki v tem naročilu</header>
    <section><aside>LOGO</aside><div>MASLO SPAR,<br>250G<b>2,69€</b></div><span>1</span></section>
    <section><aside>LOGO</aside><div>JOGURT SKYR,<br>2X140G<b>1,99€</b></div><span>2</span></section>
    <section><aside>LOGO</aside><div>PUDING, 125G<b>0,49€</b></div><span>3</span></section>`)
  const buffer=await page.screenshot()
  await page.setContent('<main style="font:36px Arial;padding:40px">BANANE 1,29<br>SKUPAJ 1,29</main>')
  const receipt=await page.screenshot()
  await page.route('**/api/**',route=>{
    const url=new URL(route.request().url())
    if(url.pathname==='/api/session')return route.fulfill({json:{local:true,authenticated:true,setup:false}})
    if(url.pathname==='/api/changes')return route.fulfill({json:{events:[],cursor:0,more:false}})
    return route.fulfill({status:503})
  })
  await page.setViewportSize({width:390,height:844})
  await page.goto(server.resolvedUrls.local[0])
  await page.getByRole('button',{name:'Skeniraj račun'}).click()
  await page.getByLabel('Izberi sliko').setInputFiles({name:'order.png',mimeType:'image/png',buffer})
  const rows=page.locator('.reviewrow')
  await rows.first().waitFor()
  assert.deepEqual(await rows.locator('b').allTextContents(),[
    'MASLO SPAR, 250G 1 × 2,69 €',
    'JOGURT SKYR, 2X140G 2 × 1,99 €',
    'PUDING, 125G 3 × 0,49 €'
  ])
  assert.equal(await page.getByLabel('Trgovina',{exact:true}).inputValue(),'spar')
  const yogurt=rows.nth(1)
  await yogurt.locator('select').selectOption('new')
  assert.equal(await yogurt.getByLabel('Pakiranje').inputValue(),'2 × 140 g')
  assert.equal(await yogurt.getByLabel('Količina').inputValue(),'2')
  assert.equal(await yogurt.getByLabel('Cena na enoto (€)').inputValue(),'1,99')
  await page.getByLabel('Izberi sliko').setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:receipt})
  await rows.filter({hasText:'BANANE'}).waitFor()
  assert.equal(await rows.count(),1)
  assert.equal(await rows.getByLabel('Cena na enoto (€)').inputValue(),'1,29')
  console.log('OK. Order screenshot, wrapped titles, pack sizes, quantities, prices and regular receipt.')
}finally{
  await browser.close()
  await server.close()
}
