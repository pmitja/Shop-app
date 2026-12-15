import {request} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'

// Run against the same disposable schema as local-qa. The reverse proxy is
// simulated on a random loopback port without contacting a hosted account.
export async function verifyHosted(createApp,user){
  const server=createApp(true).listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='shop-app-neon-rho.vercel.app'
  const call=(path,data,cookie='',headers={})=>new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:server.address().port,path:'/api/'+path,method:data?'POST':'GET',
      headers:{host,origin:'https://'+host,'x-forwarded-proto':'https',cookie,'content-type':'application/json',...headers}
    },res=>{
      let body=''
      res.setEncoding('utf8').on('data',s=>body+=s).on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}))
    })
    req.on('error',reject)
    req.end(data&&JSON.stringify(data))
  })
  try{
    assert.equal((await call('session',null,'',{host:'localhost'})).status,403)
    assert.equal((await call('session',null,'',{'x-forwarded-proto':'http'})).status,403)
    const session=await call('session')
    assert.equal(session.status,200)
    assert.deepEqual(JSON.parse(session.body),{local:false,authenticated:false,setup:false})
    assert.equal((await call('changes')).status,401)
    assert.equal((await call('login',user,'',{origin:'https://example.invalid'})).status,403)
    assert.equal((await call('login',{...user,setup:true})).status,403)
    const login=await call('login',user)
    assert.equal(login.status,200)
    const setCookie=login.headers['set-cookie'][0]
    for(const option of ['HttpOnly','Secure','SameSite=Strict'])assert(setCookie.includes(option))
    const cookie=setCookie.split(';')[0]
    assert.equal(JSON.parse((await call('session',null,cookie)).body).authenticated,true)
    assert.equal((await call('shop/start',{},cookie)).status,404)
    assert.equal((await call('changes',{id:'cloud-test',strategy:{threshold:170}},cookie)).status,200)
    assert(JSON.parse((await call('changes?after=0',null,cookie)).body).events.some(e=>e.id==='cloud-test'))
    assert.equal((await call('logout',{},cookie)).status,200)
    assert.equal((await call('changes',null,cookie)).status,401)
    console.log('OK. Hosted HTTPS, session, login, cookie, sync, local-only features and logout.')
  }finally{server.close()}
}
