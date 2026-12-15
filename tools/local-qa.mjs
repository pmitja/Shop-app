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
  writeFileSync(s,read('main.ts').replace('./database.ts','./'+name+'db.ts').replaceAll("cookie('"+name+"'","cookie('kosarica'").replaceAll("clearCookie('"+name+"'","clearCookie('kosarica'"))
  server=spawn(process.execPath,[s],{env:{...process.env,PORT:'5312',LOCAL_HTTPS_IP:''},stdio:['ignore','pipe','inherit'],windowsHide:true})
  await once(server.stdout,'data')
  const call=(path,body,cookie='',site=origin)=>fetch(origin+path,{method:body?'POST':'GET',headers:{cookie,origin:site,'content-type':'application/json'},body:JSON.stringify(body)})
  assert.equal((await call('/api/changes')).status,401)
  assert.equal((await call('/api/leaflets',{})).status,401)
  assert.equal((await call('/api/web-prices',{})).status,401)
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
  await p.getByRole('button',{name:'Trgovine',exact:true}).click()
  await p.screenshot({path:'tools/dmlocal.png'})
  await p.locator('.pickbtn').first().click()
  await p.getByText('+ Dezodorant Garnier').click()
  await p.getByPlaceholder(/200 g/).fill('50 ml')
  await p.locator('dialog form .primary').click()
  await p.locator('.listrow').filter({hasText:'Dezodorant Garnier'}).first().waitFor()
  await p.getByRole('button',{name:'Trgovine',exact:true}).click()
  await p.locator('.pickbtn').click()
  await p.screenshot({path:'tools/pickuplocal.png'})
  await p.getByRole('button',{name:'Zapri'}).click()
  if(process.argv.includes('--dm')){
    await p.locator('.refreshbtn').click()
    const dmRow=p.locator('.dealrow').filter({hasText:'Garnier'}).filter({hasText:' · dm'}).first()
    await dmRow.waitFor({timeout:65000})
    await dmRow.getByLabel('To je moj izdelek').check()
    await p.locator('.flyers .btn.full:not(:disabled)').waitFor({timeout:65000})
    await p.getByRole('button',{name:'Zapri'}).click()
    await p.locator('.pickbtn').click()
    await p.getByText('Odpri izdelek').waitFor()
    await p.screenshot({path:'tools/confirmed-dm.png'})
    await p.getByRole('button',{name:'Zapri'}).click()
  }
  if(process.argv.includes('--vercel')){
    const {verifyHosted}=await import('./vercel-qa.mjs')
    const {createApp}=await import('../'+s)
    await verifyHosted(createApp,user)
  }
  const second=await call('/api/login',user)
  assert.equal(second.status,200)
  const cookie=second.headers.get('set-cookie').split(';')[0]
  assert.equal((await call('/api/login',{...user,setup:true})).status,409)
  assert.equal((await call('/api/login',{...user,password:'Bad password!!'})).status,401)
  if(process.argv.includes('--prices')){
    assert.equal((await call('/api/web-prices',{store:'tus',foods:[]},cookie)).status,400)
    const result=await call('/api/web-prices',{store:'spar',foods:[{id:'fruit',name:'Banane',unit:'1 kg'}]},cookie)
    assert.equal(result.status,200)
    const web=await result.json()
    assert(web.prices.some(p=>p.food==='fruit'&&p.cents>0&&!p.pack&&p.source==='Splet'))
    const saved=await call('/api/changes',{id:'planned',strategy:{threshold:200},prices:web.prices},cookie)
    assert.equal(saved.status,200)
    const read=await p.request.get(origin+'/api/changes')
    assert((await read.json()).events.some(e=>e.strategy?.threshold===200&&e.prices.length))
    console.log('OK. Live SPAR search, authenticated batch, saved prices and shared strategy.')
  }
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
  for(const f of [d,s])try{unlinkSync(f)}catch{}
  if(/^qa_[0-9a-f]{16}$/.test(name))await db.query('drop schema if exists '+name+' cascade')
  await db.end()
}
