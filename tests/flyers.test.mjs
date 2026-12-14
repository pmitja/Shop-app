import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,flyerChange,offers,regularFor,preference,sample} from '../src/model.ts'
import {identify,onlyFavorites,signature} from '../src/flyers/match.ts'
import {lidlPage,sparPage,tusDetail} from '../src/flyers/feeds.ts'
import {readSheet} from '../src/flyers/hofer-pdf.ts'
import {backup,eventSchema} from '../src/validation.ts'
import {candidate} from '../src/receipt.ts'

const today='2026-12-13', at=today+'T12:00:00.000Z'
const milk={id:'milk',name:'Mleko',unit:'1 l',icon:1}
const deal={title:'Mleko, 1 l',from:'2026-12-10',until:today,cents:120,regular:150,link:'https://www.lidl.si/p/mleko'}
const free={...deal,title:'Mleko brez laktoze, 1000 ml',cents:144}
const base=apply(sample(),{clearDemo:true,foods:[milk]})
const regular={id:'previous',store:'lidl',food:'milk',cents:162,date:'2026-12-11',at:'2026-12-11T08:00:00.000Z',source:'Ročno'}
function sync(data,deals,store='lidl',partial=false){
  const prices=onlyFavorites(deals,data.foods,store,today,at)
  const check={ids:prices.map(p=>p.id),store,at,partial,signature:signature(data.foods)}
  const event={id:'check',...flyerChange(data,check,prices,today)}
  assert(eventSchema.safeParse(event).success)
  const next=apply(data,event)
  assert(backup.safeParse(next).success)
  return next
}

test('Personal collection, packaging, brand and fat percentage must match',()=>{
  assert.equal(identify(milk,free),'exact')
  for(const title of ['Mleko, 6 x 1 l','Mleko 1+1 l','Mleko 0,5 l','Mleko 1 kg','Maslo, 1 l','Mleko']){
    assert.equal(identify(milk,{...deal,title}),null,title)
  }
  assert.equal(identify({...milk,name:'Alpsko mleko'},deal),null)
  assert.equal(identify({...milk,unit:'3,5 % m. m. · 1 l'},{...deal,title:'Mleko 1,5 % 1 l'}),null)
  assert.equal(identify({...milk,unit:'3,5 % m. m. · 1 l'},{...deal,title:'Mleko polnomastno 1 l'}),'review')
  assert.equal(identify({...milk,unit:'3,5 % m. m. · 1 l'},{...deal,title:'Mleko 3,5 % 1 l'}),'exact')
  assert.equal(identify({...milk,hidden:true},deal),null)
  assert.equal(identify({...milk,sample:true},deal),null)
  assert.equal(onlyFavorites([deal,{...deal,cents:90}],[milk],'spar',today,at).length,0)
})
test('Lactose-free milk takes priority until it expires. Explicit restrictions exclude ordinary milk.',()=>{
  assert.equal(preference(milk),'prefer')
  assert.equal(preference({...milk,name:'Ovseni napitek'}),'any')
  const normal=sync(base,[{...deal,until:'2026-12-15'}])
  const both=sync(normal,[free],'tus')
  assert.equal(offers(both,milk.id,today)[0].cents,144)
  assert.equal(offers(both,milk.id,'2026-12-14')[0].cents,120)
  for(const f of [{...milk,dairy:'only'},{...milk,name:'Mleko brez laktoze'}]){
    assert.equal(identify(f,deal),null)
    assert.equal(identify(f,free),'exact')
    assert.equal(identify(f,{...deal,title:'Mleko, 0 % laktoze, 1 l'}),'exact')
    assert.equal(candidate('MLEKO',[f]),'')
    assert.equal(candidate('MLEKO BREZ LAKTOZE',[f]),milk.id)
  }
})
test('Current dates include the final day. Ignore future, expired and invalid dates, never guess an end date.',()=>{
  const data=sync(apply(base,{prices:[regular]}),[deal,{...deal,from:'2026-12-14',until:'2026-12-22'},{...deal,until:'2026-12-12'},{...deal,until:'2026-02-31'}])
  assert.equal(data.prices.length,2)
  assert.equal(offers(data,milk.id,today)[0].cents,120)
  assert.equal(offers(data,milk.id,'2026-12-14')[0].cents,162)
  const unknown=sync(base,[{...deal,until:undefined}])
  assert.equal(offers(unknown,milk.id,today)[0].until,undefined)
  assert.equal(offers(unknown,milk.id,'2026-12-14').length,0)
})
test('Uncertain matches are only suggestions. Approval and membership transfer to the next offer.',()=>{
  const related={...deal,title:'Mleko Mu, 1 l',card:'Lidl Plus'}
  const data=sync(base,[related])
  const [p]=data.checks[0].suggestions
  assert.equal(data.prices.length,0)
  const accepted=apply(data,{prices:[p],foods:[{...milk,accepted:[p.offer.key]}]})
  assert.equal(offers(accepted,milk.id,today).length,0)
  const eligible=apply(accepted,{stores:[{...data.stores[1],card:true}]})
  assert.equal(offers(eligible,milk.id,today)[0].cents,120)
  const changed=sync(eligible,[{...related,cents:110}])
  assert.equal(offers(changed,milk.id,today)[0].cents,110)
  assert.equal(changed.checks[0].suggestions.length,0)
  assert.equal(offers(apply(changed,{foods:[{...milk,unit:'2 l'}]}),milk.id,today).length,0)
})
test('Partial update keeps a dated offer. Complete refresh removes it from comparison but preserves history.',()=>{
  let data=sync(sync(base,[deal]),[deal])
  assert.equal(data.prices.length,1)
  data=sync(data,[],'lidl',true)
  assert.equal(offers(data,milk.id,today).length,1)
  data=sync(data,[])
  assert.equal(offers(data,milk.id,today).length,0)
  assert.equal(data.prices.length,1)
})
test('Reference prices only come from the right shop, variant and date',()=>{
  const [p]=sync(base,[deal]).prices
  assert.equal(regularFor([regular],p),150)
  assert.equal(regularFor([regular],{...p,regular:undefined}),162)
  assert.equal(regularFor([{...regular,store:'tus'}],{...p,regular:undefined}),undefined)
  assert.equal(regularFor([regular],sync(base,[{...free,regular:undefined}]).prices[0]),undefined)
})
test('Lidl store dates and a conditional card price are read separately',()=>{
  const raw={title:'Mleko',canonicalPath:'/p/mleko',storeStartDate:Date.parse('2026-12-12T23:00:00Z')/1000,storeEndDate:Date.parse('2026-12-13T22:59:59Z')/1000,
    price:{price:1.55,packaging:{text:'1 l'}},lidlPlus:[{lidlPlusText:'Z Lidl Plus',price:{price:1.19}}]}
  const [,p]=lidlPage('<div data-grid-data="'+JSON.stringify(raw).replaceAll('"','&quot;')+'">')
  assert.deepEqual([p.from,p.until,p.card,p.cents,p.regular],[today,today,'Lidl Plus',119,155])
})
test('Spar single-unit discount and Tuš cross-year card dates',()=>{
  const p={isActive:true,type:'specialPrice',benefit:{type:'unitPrice',value:1.25},startDateTime:'2026-12-12T22:00:00Z',endDateTime:'2026-12-19T21:59:59Z'}
  const rows=[{__typename:'PaginationModel',page:1,pages:3},{__typename:'CatalogProductModel',name:'Mleko 1 l',price:1.45,promotions:[p,{...p,conditions:['two']}]}]
  const html='<script>self.__next_f.push('+JSON.stringify([1,'8:'+JSON.stringify(rows)])+')</script>'
  const {deals}=sparPage(html,1)
  assert.equal(deals.length,1)
  assert.deepEqual([deals[0].from,deals[0].until,deals[0].regular],[today,'2026-12-19',145])
  const [d]=tusDetail(deal,'Akcijska cena: 1,20 Veljavnost akcije: 22. 12. – 3. 1. 2027 s Tuš klub kartico')
  assert.deepEqual([d.from,d.until,d.card],['2026-12-22','2027-01-03','Tuš klub'])
})
test('Hofer dated text blocks need an associated product, quantity, price and date range',()=>{
  const items=[['MLEKO',431,12],['1 l',416,9],['za kos',364,8],['1,29',339,33]].map(([text,y,size])=>({text,x:35,y,size}))
  assert.equal(readSheet(items,today,deal.link).length,0)
  const [special]=readSheet([...items,{text:'OD PON 14. 12. POSEBNA PONUDBA',y:680,x:12,size:16}],today,deal.link)
  assert.deepEqual([special.from,special.until,special.cautious],['2026-12-14',undefined,true])
  assert.equal(onlyFavorites([special],[milk],'hofer',today,at).length,0)
  const [p]=readSheet([...items,{text:'od PON 28. 12. do SOB 2. 1.',y:680,x:12,size:16}],today,deal.link)
  assert.deepEqual([p.from,p.until,p.pack,p.cents],['2026-12-28','2027-01-02','1 l',129])
})
