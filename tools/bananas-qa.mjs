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
    {name:'Banane',id:'banana',icon:0,unit:'1 kg'}
  ],lines:[{food:'banana',line:{qty:1,done:false}}]}})
  assert.equal(post.status(),200)
  await p.reload()
  await p.locator('.listrow').filter({hasText:'Banane'}).waitFor()
  await p.locator('.shoplinks button').filter({hasText:'SPAR'}).click()
  await p.locator('.onextra label').filter({hasText:'Banane'}).click()
  await p.locator('.onsearch button').click()
  const item=p.locator('.suggest button').filter({hasText:/^BANANE, TEHTANO/})
  await item.first().waitFor({timeout:30000})
  await p.screenshot({path:'tools/bananas-found.png'})
  await item.first().click()
  await p.locator('.onlinechosen').waitFor()
  assert(await p.locator('.onbottom .primary').isEnabled())
  assert((await p.locator('.onrow').innerText()).includes('2 × 500 g = 1 kg'))
  await p.screenshot({path:'tools/bananas-ready.png'})
  console.log('Bananas ready')
}finally{
  await b?.close()
  server?.kill()
  for(const f of [d,s,'server/'+name+'cart.ts'])try{unlinkSync(f)}catch{}
  if(/^qa_[0-9a-f]{16}$/.test(name))await db.query('drop schema if exists '+name+' cascade')
  await db.end()
}
