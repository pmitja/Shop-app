import {chromium} from 'playwright'
import {connect} from '../server/database.ts'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const db=connect(true)
const name='qa_'+randomBytes(8).toString('hex')
const s='server/'+name+'.ts', d='server/'+name+'db.ts'
const origin='http://127.0.0.1:5312'
let server,b
const user={email:'test@example.invalid',password:randomBytes(20).toString('hex')}
const read=file=>readFileSync('server/'+file,'utf8').replaceAll("kosarica.",name+".").replaceAll("'kosarica'","'"+name+"'").replaceAll("EXISTS kosarica;","EXISTS "+name+";")
try{
  const schema=read('schema.sql')
  assert(!schema.includes('kosarica'))
  await db.query(schema)
  writeFileSync(d,read('database.ts'))
  writeFileSync('server/'+name+'cart.ts',readFileSync('server/cart.ts','utf8').replace('headless:false','headless:true'))
  writeFileSync(s,read('main.ts').replace('./cart.ts','./'+name+'cart.ts').replace('./database.ts','./'+name+'db.ts').replaceAll("cookie('"+name+"'","cookie('kosarica'").replaceAll("clearCookie('"+name+"'","clearCookie('kosarica'"))
  server=spawn(process.execPath,[s],{env:{...process.env,PORT:'5312',LOCAL_HTTPS_IP:''},stdio:['ignore','pipe','inherit'],windowsHide:true})
  await once(server.stdout,'data')
  const call=(path,body,cookie='',site=origin)=>fetch(origin+path,{method:body?'POST':'GET',headers:{cookie,origin:site,'content-type':'application/json'},body:JSON.stringify(body)})
  assert.equal((await call('/api/changes')).status,401)
  assert.equal((await call('/api/leaflets',{})).status,401)
  assert.equal((await call('/api/login',{},'','https://example.invalid')).status,403)
  b=await chromium.launch()
  const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
  p.setDefaultTimeout(11000)
  p.on('pageerror',e=>console.log(e.message.slice(0,120)))
  await p.goto(origin)
  await p.waitForSelector('.entrypanel form')
  await p.screenshot({path:'tools/loginlocal.png'})
  await p.locator('input[type=email]').fill(user.email)
  await p.locator('input[type=password]').fill(user.password)
  await p.locator('form .primary').click()
  await p.waitForSelector('.listpanel')
  const post=await p.request.post(origin+'/api/changes',{headers:{origin},data:{id:'qa-initial',clearDemo:true,foods:[
    {name:'Dezodorant Garnier',id:'deo',icon:15,unit:'50 ml'},
    {name:'Alpsko mleko',id:'milk',icon:1,unit:'1 l'}
  ],lines:[{food:'deo',line:{qty:2,done:false}},{food:'milk',line:{qty:2,done:false}}],
  prices:[['dm','deo'],['spar','milk']].map(([store,food])=>({id:'p-'+food,store,food,cents:100,date:'2026-12-10',at:'2026-12-10T12:15:00Z',source:'Ročno'}))}})
  assert.equal(post.status(),200)
  await p.reload()
  await p.locator('.listrow').filter({hasText:'Dezodorant Garnier'}).waitFor()
  await p.screenshot({path:'tools/cartpage.png',fullPage:true})
  await p.locator('.shoplinks button').filter({hasText:'SPAR'}).click()
  await p.locator('.onsearch button').click()
  const milk=p.locator('.suggest button').filter({hasText:'ALPSKO MLEKO POLNOMASTNO 3,5%'})
  await milk.first().waitFor({timeout:30000})
  await p.screenshot({path:'tools/cartspar.png'})
  await milk.first().click()
  await p.locator('.onlinechosen').waitFor()
  await p.getByRole('button',{name:'Zapri'}).click()
  await p.locator('.shoplinks button').filter({hasText:'dm'}).click()
  await p.locator('.onsearch button').click()
  const deo=p.locator('.suggest button').filter({hasText:'Hyaluronic Care'})
  await deo.first().waitFor({timeout:30000})
  await deo.first().click()
  await p.screenshot({path:'tools/cartdm.png'})
  await p.locator('.onbottom .primary').click()
  await p.getByText('Naročilo še ni oddano.',{exact:false}).waitFor({timeout:38000})
  console.log(await p.locator('.online').innerText())
  await p.screenshot({path:'tools/cartadded.png'})
  await p.getByRole('button',{name:'Zapri'}).click()
  const second=await call('/api/login',user)
  assert.equal(second.status,200)
  const cookie=second.headers.get('set-cookie').split(';')[0]
  assert.equal((await call('/api/login',{...user,setup:true})).status,409)
  assert.equal((await call('/api/login',{...user,password:'Bad password!!'})).status,401)
  const result=await (await call('/api/changes',undefined,cookie)).json()
  assert(result.events.some(e=>e.foods?.some(f=>f.name==='Dezodorant Garnier')))
  await p.getByRole('button',{name:'Nastavitve'}).click()
  await p.getByText('Odjavi se').click()
  await p.waitForSelector('.entrypanel form')
  assert.equal((await p.request.get(origin+'/api/changes')).status(),401)
  assert.equal((await call('/api/logout',{},cookie)).status,200)
  assert.equal((await call('/api/changes',undefined,cookie)).status,401)
  console.log('OK. Setup, login, protected APIs, isolated sessions, synced list, dm, logout.')
}finally{
  await b?.close()
  server?.kill()
  for(const f of [d,s,'server/'+name+'cart.ts'])try{unlinkSync(f)}catch{}
  if(/^qa_[0-9a-f]{16}$/.test(name))await db.query('drop schema if exists '+name+' cascade')
  await db.end()
}
