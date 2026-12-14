import test from 'node:test'
import assert from 'node:assert/strict'
import {requestCart,checkSparQuantities} from '../server/cart.ts'
import {alternatePack,confirmedCount,searchMatches,compatible,chosenProduct,shopRows,sku,transferSize,sparStep,displayWeight} from '../src/online.ts'
import {foodKey} from '../src/model.ts'
import {eventSchema} from '../src/validation.ts'
const tomato={id:'tomato',icon:4,name:'Češnjev paradižnik',unit:'250 g'}
const lust={url:'https://online.spar.si/p/cesnjev-paradiznik-lust-200g-550810',title:'ČEŠNJEV PARADIŽNIK, LUŠT, 200G'}
test('SPAR offers other packs separately and excludes processed substitutes',()=>{
 const sold={title:'ČEŠNJEV PARADIŽNIK, 500G',unavailable:true}
 const exact={title:'ČEŠNJEV PARADIŽNIK, 250G'}
 const list=[sold,lust,{title:'BIO SALSA IZ ČEŠNJEVIH PARADIŽNIKOV, 330G'},{title:'SUŠENI ČEŠNJEV PARADIŽNIK V OLJU, 215 g'},exact]
 assert.deepEqual(searchMatches(tomato,2,tomato.name,'spar',list),[exact,lust,sold])
 assert.equal(compatible(tomato,lust.title),false)
 assert.deepEqual(alternatePack(tomato,2,lust.title,'spar').choices.map(c=>[c.count,c.label,c.difference]),[
   [2,'2 × 200 g = 400 g','100 g manj'],[3,'3 × 200 g = 600 g','100 g več']
 ])
 assert.deepEqual(alternatePack(tomato,2,sold.title,'spar').choices.map(c=>c.count),[1])
 for(const name of ['Paradižnik, 500 ml','Paradižnik, 2 × 200 g','Paradižnik, tehtano, enota 500 g'])assert.equal(alternatePack(tomato,2,name,'spar'),undefined)
 assert.equal(alternatePack({...tomato,dairy:'only'},2,'Jogurt, 200 g','spar'),undefined)
 assert.equal(alternatePack(tomato,2,lust.title,'dm'),undefined)
})
test('Remember the confirmed SPAR product but never silently round amounts or reuse a previous confirmation',()=>{
 const product={...lust,alternativeFor:foodKey(tomato)}
 const f=eventSchema.parse({id:'pick',foods:[{...tomato,web:{spar:product}}]}).foods[0]
 const saved=chosenProduct({f,line:{qty:2}},'spar')
 assert.deepEqual(saved,product)
 const confirmation={url:lust.url,count:3,requested:500}
 assert.equal(confirmedCount(f,2,saved,'spar'),undefined)
 assert.equal(confirmedCount(f,2,saved,'spar',confirmation),3)
 assert.equal(confirmedCount(f,1,saved,'spar',confirmation),undefined)
 assert.equal(confirmedCount(f,2,saved,'spar',{...confirmation,count:4}),undefined)
 assert.equal(confirmedCount(f,2,saved,'spar',{...confirmation,url:'other'}),undefined)
 assert.equal(chosenProduct({f:{...f,unit:'100 g'},line:{qty:2}},'spar'),undefined)
})
const milk={name:'Alpsko mleko',id:'milk',unit:'1 l',icon:1}
const item={title:'ALPSKO MLEKO POLNOMASTNO 3,5% M.M., 1L',url:'https://online.spar.si/p/alpsko-mleko-polnomastno-35-mm-1l-266388'}
const dm={title:'Garnier dezodorant, 50 ml',url:'https://www.dm.si/p/d/2251523/garnier-mineral-deodorant-antiperspirant-invisible'}
const row={store:{id:'spar'},f:milk,line:{qty:2,done:false}}
test('Only unpurchased, personal rows assigned to the selected store are preselected',()=>{
 const rows=[row,{...row,store:{id:'dm'}},{...row,store:{id:'tus'}},{...row,line:{qty:1,done:true}},{...row,f:{...milk,sample:true}},{...row,f:{...milk,hidden:true}}]
 assert.deepEqual(shopRows(rows,'spar'),[row])
 assert.deepEqual(shopRows(rows,'dm'),[rows[1]])
})
test('Keep packaging and lactose restrictions when choosing an online product',()=>{
 assert(compatible(milk,item.title))
 assert(!compatible({...milk,dairy:'only'},item.title))
 assert(!compatible(milk,'Alpsko mleko, 6x1 l'))
 assert(!compatible(milk,'Alpsko mleko, 500 ml'))
 assert(compatible({...milk,dairy:'only'},'Alpsko mleko brez laktoze 1 l'))
})
test('Saved item survives validation and belongs to just one store',()=>{
 const food={...milk,web:{spar:item}}
 const result=eventSchema.parse({id:'a',foods:[food]})
 const r={...row,f:result.foods[0]}
 assert.deepEqual(chosenProduct(r,'spar'),item)
 assert.equal(chosenProduct(r,'dm'),undefined)
 assert.equal(chosenProduct({...r,f:{...food,unit:'250 ml'}},'spar'),undefined)
 assert.equal(sku('spar','https://online.spar.si/ca/aktualno/iz-letaka/S17/S17-1'),undefined)
})
test('Only direct product pages in the selected store, whole packages, no duplicates, no checkout',()=>{
 const valid=(items,store='spar')=>requestCart.safeParse({store,items}).success
 const entry={id:'a',qty:2,...item}
 assert(valid([entry]))
 assert(valid([{...entry,...dm}],'dm'))
 assert(!valid([entry],'tus'))
 assert(!valid([entry],'dm'))
 assert(!valid([entry,{...entry,id:'b'}]))
 for(const qty of [0,-1,1.5,101])assert(!valid([{...entry,qty}]))
 for(const url of ['https://online.spar.si/checkout2','https://www.dm.si/cart','https://example.com/p/x-123','http://127.0.0.1:5173/'])assert(!valid([{...entry,url}]))
})
test('SPAR weighed items use exact store steps instead of matching the entire requested weight',()=>{
 const banana={name:'Banane',unit:'1 kg',id:'banana',icon:0}
 const product={title:'BANANE, TEHTANO, ENOTA 500G',url:'https://online.spar.si/p/banane-tehtano-enota-500g-11638'}
 assert.equal(sparStep(product.title),500)
 assert(compatible(banana,product.title,'spar'))
 assert(!compatible(banana,product.title,'dm'))
 assert(!compatible(banana,'BANANE PAKIRANE, 500G','spar'))
 assert(!compatible(banana,'BANANE, TEHTANO, ENOTA 2 × 500G','spar'))
 assert(!compatible({...banana,unit:'1 kos'},product.title,'spar'))
 assert(!compatible({...banana,unit:'1 l'},product.title,'spar'))
 assert.deepEqual(chosenProduct({...row,f:{...banana,web:{spar:product}}},'spar'),product)
 const result=transferSize(banana,1,product.title,'spar')
 assert.deepEqual(result,{count:2,total:1000,step:500,valid:true})
 assert.equal(displayWeight(result.total),'1 kg')
 assert.equal(displayWeight(result.step),'500 g')
 assert.equal(transferSize(banana,1.5,product.title,'spar').count,3)
 assert.equal(transferSize({...banana,unit:'500 g'},2,product.title,'spar').count,2)
 assert.equal(transferSize(banana,0.5,product.title,'spar').count,1)
 assert.equal(transferSize(banana,0.75,product.title,'spar').valid,false)
 assert.equal(transferSize(banana,0.75,'JABOLKA, TEHTANO, ENOTA 0,25 KG','spar').count,3)
 assert.equal(transferSize(milk,2,item.title,'spar').count,2)
 assert.equal(transferSize(milk,0.5,item.title,'spar').valid,false)
})

test('SPAR verifies each SKU and amount in the cart, including weighted items and missing rows',()=>{
 const items=[
   {id:'fruit',qty:2,title:'BANANE, TEHTANO, ENOTA 500G',url:'https://online.spar.si/p/banane-tehtano-enota-500g-11638'},
   {id:'milk',qty:2,...item}
 ]
 const banana={code:'11638',value:1,unit:'kg'}
 const dairy={code:'266388',value:2,unit:'kos'}
 function states(rows){
   const results={fruit:{state:'done'},milk:{state:'done'}}
   checkSparQuantities(items,results,rows)
   return [results.fruit.state,results.milk.state]
 }
 assert.deepEqual(states([dairy,banana,{code:'0',unit:'kos',value:1}]),['done','done'])
 assert.deepEqual(states([banana]),['done','review'])
 assert.deepEqual(states([{...banana,value:0.5},dairy]),['review','done'])
 assert.deepEqual(states([{...banana,unit:'kos'},dairy,dairy]),['review','review'])
 assert.deepEqual(states([]),['review','review'])
})
