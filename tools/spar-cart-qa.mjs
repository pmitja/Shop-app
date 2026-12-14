import {run} from '../server/cart.ts'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

const items=[
 {id:'banana',qty:2,title:'BANANE, TEHTANO, ENOTA 500G',url:'https://online.spar.si/p/banane-tehtano-enota-500g-11638'},
 {id:'milk',qty:2,title:'ALPSKO MLEKO POLNOMASTNO 3,5% M.M., 1L',url:'https://online.spar.si/p/alpsko-mleko-polnomastno-35-mm-1l-266388'}
]
const progress={id:'qa',rows:items.map(i=>i.id),phase:'running',results:{},note:'',current:''}
const job={store:'spar',items,progress}
try {
  await run(job)
  assert.equal(progress.phase,'waiting',JSON.stringify(progress))
  const p=job.page
  const modal=p.locator('[role="dialog"]:visible').last()
  await modal.getByRole('combobox').first().click()
  await p.getByText('LJUBLJANA',{exact:true}).first().click()
  await modal.getByText('Ljubljana Interspar',{exact:true}).first().click()
  // Only select the pickup location. Do not trigger a manual resume.
  for(let n=0;n<240 && ['waiting','running'].includes(progress.phase);n++)await delay(250)
  console.log(progress)
  assert.equal(progress.phase,'finished')
  for(const item of items)assert.equal(progress.results[item.id].state,'done')
  const cart=p.locator('[data-testid="drawer-cart"]:visible')
  assert.equal(await cart.locator('[data-dtname="11638"] input[type=number]').inputValue(),'1')
  assert.equal(await cart.locator('[data-dtname="266388"] input[type=number]').inputValue(),'2')
  console.log('OK. SPAR cart contains both items and their exact quantities after pickup selection.')
}finally{
  await job.page?.context().browser()?.close()
}
