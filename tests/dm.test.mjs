import test from 'node:test'
import assert from 'node:assert/strict'
import {dmItem} from '../src/flyers/dm.ts'
import {identify,onlyFavorites} from '../src/flyers/match.ts'
import {sample,isSale,apply,offers,day,flyerChange} from '../src/model.ts'
import {eventSchema} from '../src/validation.ts'
const link='https://www.dm.si/p/d/2251523/garnier-mineral-deodorant-antiperspirant-invisible'
test('dm. A matched web price is regular, a variant needs confirmation and a different size is excluded',()=>{
  const food={name:'Dezodorant Garnier',id:'deo',unit:'50 ml',icon:15}
  const item=dmItem('Deodorant antiperspirant Invisible, 50 ml; Blagovna znamka: GARNIER mineral; Cena: 3,25 €; Osnovna cena: 50 ml',link,day())
  assert.equal(identify(food,item),'review')
  assert.equal(identify({...food,unit:'150 ml'},item),null)
  const at=new Date().toISOString()
  const [p]=onlyFavorites([item],[food],'dm',day(),at)
  assert.equal(p.cents,325)
  assert(!isSale(p))
  const data=apply(sample(),{clearDemo:true,foods:[food]})
  const ch=flyerChange(data,{at,store:'dm',ids:[p.id],signature:'ok',partial:false},[p],day())
  assert(eventSchema.safeParse({id:'dm',...ch}).success)
  const pending=apply(data,ch)
  assert.equal(offers(pending,food.id).length,0)
  const confirmed=apply(pending,{foods:[{...food,accepted:[p.offer.key]}],prices:[p]})
  assert.equal(offers(confirmed,food.id)[0].offer.link,link)
})
test('Aquafresh Triple Action is never confused with Colgate or a different multi-pack',()=>{
 const f={id:'a',name:'Aquafresh Triple Action',unit:'75 ml'}
 const item=dmItem('Zobna pasta Triple Action, 75 ml; Blagovna znamka: Colgate; Cena: 2,10 €;',link,day())
 assert.equal(identify(f,item),null)
 assert.equal(identify(f,{...item,title:'Aquafresh Triple Action 2 x 75 ml'}),null)
 assert.equal(dmItem('Krtača; Blagovna znamka: Z; Cena: 1,00 €; Ni dobavljivo',link,day()),undefined)
})
test('A previous four-store backup also gets dm and Müller without changing existing prices',()=>{
 const original=sample()
 const next=apply(original,{replace:{...original,stores:original.stores.slice(0,4)}})
 assert.deepEqual(next.stores.map(s=>s.id),['hofer','lidl','spar','tus','dm','mueller'])
 assert.deepEqual(next.prices,original.prices)
})
