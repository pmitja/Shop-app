import test from 'node:test'
import assert from 'node:assert/strict'
import {apply, offers, plan, sample, asCents} from '../src/model.ts'
import {parse} from '../src/receipt.ts'

const price=(store,cents,date,until)=>({store,cents,date,until,food:'x',id:crypto.randomUUID(),source:'Ročno',at:new Date().toISOString()})
function list(){
  return apply(sample(),{clearDemo:true,foods:[{id:'x',name:'Puding',unit:'150 g',icon:5}],lines:[{food:'x',line:{qty:2,done:false}}],
    prices:[price('lidl',129,'2026-02-01'),price('hofer',119,'2026-02-01'),price('lidl',89,'2026-02-10','2026-02-15')]})
}
test('Na zadnji dan akcije velja znižana cena, nato spet redna',()=>{
  const data=list()
  const sale=plan(data,'2026-02-15')[0]
  assert.equal(sale.amount,178)
  assert.equal(sale.saved,60)
  assert.equal(sale.store.name,'Lidl')
  assert.equal(plan(data,'2026-02-16')[0].store.name,'Hofer')
  assert.equal(offers(data,'x','2026-02-16')[1].cents,129)
})
test('Pozneje vnesena stara cena ne nadomesti novejše. Zadnji vnos istega dne zmaga.',()=>{
  const changed=apply(list(),{prices:[price('hofer',98,'2026-02-12'),price('hofer',84,'2026-02-12'),price('hofer',60,'2026-01-03')]})
  assert.equal(offers(changed,'x','2026-02-14')[0].cents,84)
  assert.equal(changed.prices.length,6)
})
test('Spreminjanje izbire trgovin ne izbriše zgodovine',()=>{
  const changed=apply(list(),{stores:[{id:'lidl',active:false,name:'Lidl'}]})
  assert.equal(plan(changed,'2026-02-12')[0].store.name,'Hofer')
  assert.equal(changed.prices.length,3)
})
test('Živila brez cen ostanejo na seznamu',()=>{
  const changed=apply(list(),{lines:[{food:'x',line:{qty:1,done:true}}]})
  const [row]=plan(changed,'2024-01-01')
  assert.equal(row.price,undefined)
  assert.equal(row.line.done,true)
})
test('Lastni vnos ohrani živilo in zamenja izmišljene cene',()=>{
  const d=sample()
  const f={...d.foods[0],sample:false}
  const p={...price('hofer',145,'2026-01-01'),food:f.id}
  const updated=apply(d,{foods:[f],prices:[p]})
  assert.deepEqual(updated.prices.filter(x=>x.food===f.id),[p])
  const empty=apply(updated,{clearDemo:true})
  assert.deepEqual(empty.foods,[f])
  assert.deepEqual(empty.prices,[p])
})
test('Zneski so v centih',()=>{
  assert.equal(asCents('1,29'),129)
  assert.equal(asCents('1.2'),120)
  assert.equal(asCents('1.999'),0)
  assert.equal(asCents('-2'),0)
  assert.equal(asCents(''),0)
})
test('Račun prepozna enote, izpusti seštevek ter zahteva potrditev neznanega artikla',()=>{
  const rows=parse('BANANE 1,29 A\nALPSKO MLEKO 2 x 1,39 2,78\nNOV IZDELEK 3,99\nSKUPAJ 8,06\nDDV 0,70\nGOTOVINA 10,00',sample().foods)
  assert.equal(rows.length,3)
  assert.equal(rows[1].amount,'1,39')
  assert.equal(rows[1].qty,'2')
  assert.equal(rows[2].enabled,false)
})
test('Etiketa lahko vsebuje ceno v drugi vrstici',()=>{
  const [r]=parse('Alpsko mleko\nAkcija 1,19 €',sample().foods,true)
  assert.equal(r.food,'demo1')
  assert.equal(r.amount,'1,19')
  assert.equal(r.sale,true)
})
test('Pri naročilu je večdelno pakiranje ločeno od kupljene količine in cene',()=>{
  const rows=parse([
    'JOGURT SKYR, MU, 2X140G 1 × 1,99 €',
    'PUDING ČOKOLADA, 125G 2 × 0,49 €',
    'KOKOŠJA PAŠTETA, 4X95G 1 × 5,68 €',
    'BIO VREČKA 2 × 0,20 €'
  ].join('\n'),[{id:'small',name:'Puding',unit:'125 g'},{id:'large',name:'Puding',unit:'200 g'}])
  assert.deepEqual(rows.map(r=>[r.name,r.unit,r.qty,r.amount,r.food]),[
    ['JOGURT SKYR, MU','2 × 140 g','1','1,99',''],
    ['PUDING ČOKOLADA','125 g','2','0,49','small'],
    ['KOKOŠJA PAŠTETA','4 × 95 g','1','5,68',''],
    ['BIO VREČKA','','2','0,20','']
  ])
})
test('Neprebrana količina ali cena ostane prazna in postavka neoznačena',()=>{
  const rows=parse('MASLO, 250G ? × 2,69 €\nMASLO, 250G 2 × ? €\nMASLO, 200G 1 × 2,00 €',sample().foods)
  assert.deepEqual(rows.map(r=>[r.qty,r.amount,r.enabled]),[
    ['','2,69',false],['2','',false],['1','2,00',false]
  ])
})
test('Pri več enako dobrih ujemanjih izbiro prepusti kupcu',()=>{
  const foods=[{name:'Čokoladni puding',id:'a'},{name:'Vaniljev puding',id:'b'}]
  assert.equal(parse('PUDING 0,99',foods)[0].enabled,false)
})
