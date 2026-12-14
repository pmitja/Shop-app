import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,day,offers,sample,flyerChange,isSale} from '../src/model.ts'
import {eventSchema,backup} from '../src/validation.ts'
import {perUnit,comparisons} from '../src/units.ts'
import {routes,pickRoute,applyRoute} from '../src/planning.ts'
import {readQuote,webPrices} from '../server/quotes.ts'
const date=day(),at=new Date().toISOString()
const price=(food,store,cents,pack)=>({food,store,cents,pack,id:crypto.randomUUID(),date,at,source:'Ročno'})
const foods=['a','b','c','d'].map(id=>({id,name:'Izdelek '+id,unit:'250 g',icon:2}))
const data=apply(sample(),{clearDemo:true,foods,lines:foods.map(({id})=>({food:id,line:{qty:id==='a'?2:1,done:id==='d'}})),
  prices:[price('a','spar',149),price('a','hofer',129),price('b','spar',200),price('b','hofer',349),price('d','dm',79)]})
test('Compare complete plans, exclude missing and purchased products, and reuse the selected route',()=>{
  const plans=routes(data)
  assert.deepEqual(plans.missing.map(r=>r.f.id),['c'])
  assert.deepEqual(plans.efficient.map(p=>[p.stores.length,p.total]),[[1,498],[2,458]])
  assert.equal(pickRoute(plans,{threshold:39}).total,458)
  assert.equal(pickRoute(plans,{threshold:41}).total,498)
  assert.equal(pickRoute(plans,{threshold:0,limit:1}).total,498)
  assert.equal(pickRoute(plans,{threshold:0,store:'dm'}),undefined)
  const strategy={threshold:0,store:'hofer'}
  assert.equal(pickRoute(plans,strategy).total,607)
  const saved=apply(data,eventSchema.parse({id:'s',strategy}))
  assert.deepEqual(backup.parse(saved).strategy,strategy)
  const rows=applyRoute(saved,plans,pickRoute(plans,saved.strategy))
  assert.deepEqual(rows.map(r=>r.store?.id),['hofer','hofer',undefined,'dm'])
  assert.equal(rows[1].amount,349)
  assert.equal(rows[1].saved,0)
})
test('Required stops are kept, unavailable single-store plans are omitted and fewer stores win ties',()=>{
 const a={...data,prices:[price('a','dm',150),price('b','spar',120)]}
 assert.deepEqual(routes(a).efficient.map(r=>r.total),[420])
 assert.equal(routes(a).singles.length,0)
 const b=apply(a,{prices:[price('a','spar',150)]})
 assert.deepEqual(routes(b).efficient.map(r=>r.stores),[['spar']])
 assert.equal(routes({...b,list:{}}).known,0)
})
test('Unit comparisons include alternate packages and never charge their prices for the listed pack',()=>{
 const updated=apply(data,eventSchema.parse({id:'x',prices:[price('a','lidl',180,'500 g'),price('a','spar',99,'100 g')]}))
 assert.equal(offers(updated,'a').length,2)
 const list=comparisons(updated,foods[0])
 assert.deepEqual(list.map(r=>r.unit.value),[360,516,596,990])
 assert.equal(perUnit(150,'6 × 250 ml').value,100)
 assert.equal(perUnit(360,'12 kos').value,30)
 assert.equal(perUnit(99,'brez enote'),undefined)
 assert.equal(perUnit(199,'250 g ali 500 g'),undefined)
})
const url='https://online.spar.si/p/banane-tehtano-enota-500g-11638'
const title='BANANE, TEHTANO, ENOTA 500G'
const f={id:'banane',name:'Banane',unit:'1 kg',icon:0}
test('SPAR uses the store unit price for weighed goods. Discount labels, PC30 and loyalty conditions are not regular prices',()=>{
 const quote=readQuote('spar',title,url,'0,75 €\n1,49 €/KG\nDodaj')
 const [p]=webPrices(f,'spar',[{url,title,quote}],date,at)
 assert.equal(p.cents,149)
 assert(!p.offer.review)
 assert(!isSale(p))
 const promo=readQuote('spar','MLEKO, 6x1L',url,'Prihranek 3,51 €\nPrej 9,49 €\nPC30:5,69 €\n5,98 €\n6L (L za 1,00 €)')
 assert.equal(promo.cents,598)
 assert.equal(promo.regular,949)
 assert(promo.promo)
 for(const line of ['Kupon','Ni na voljo','SPAR plus'])assert(!readQuote('spar',title,url,'2,99 €\n'+line))
 const ch=flyerChange({...data,foods:[f]},{store:'spar',at,signature:'x',partial:false,ids:[p.id]},[p],date)
 const updated=apply(apply(data,{foods:[f]}),eventSchema.parse({id:'batch',...ch}))
 assert.equal(offers(updated,f.id)[0].cents,149)
})
test('Do not silently substitute other sizes, flavors, out-of-stock products or lactose-containing dairy',()=>{
 const quote={cents:100}
 assert.equal(webPrices(f,'spar',[{title,url,quote,unavailable:true},{title:'ČOKOLADNE BANANE, 250G',url,quote}],date,at).length,0)
 const food={...f,name:'Mleko',unit:'1 l',dairy:'only'}
 const [p]=webPrices(food,'spar',[{title:'MLEKO, 1L',url,quote},{title:'MLEKO BREZ LAKTOZE, 500ML',url,quote}],date,at)
 assert.equal(p.pack,'500 ml')
 assert(p.offer.review)
})
test('dm reads regular prices outside the original categories and remembers an explicit SKU',()=>{
 const link='https://www.dm.si/p/d/123/balea-sampon'
 const label='Šampon za sijaj, 300 ml; Blagovna znamka: Balea; Cena: 1,25 €; Osnovna cena: 1 l'
 const quote=readQuote('dm','',link,label)
 const product={title:'Balea Šampon za sijaj, 300 ml',url:link}
 const [p]=webPrices({...f,name:'Šampon',unit:'300 ml',web:{dm:product}},'dm',[{...product,quote}],date,at)
 assert.equal(p.cents,125)
 assert(!p.offer.review)
})
