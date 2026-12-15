import {quoteBatch,search} from './shop-search.ts'
import {cartRoutes} from './cart.ts'
import express from 'express'
import {randomBytes,createHash,timingSafeEqual,scrypt} from 'node:crypto'
import {z} from 'zod'
import {gt,sql} from 'drizzle-orm'
import {connect,changes,database} from './database.ts'
import {eventSchema} from '../src/validation.ts'
import {day} from '../src/model.ts'
import {onlyFavorites,signature,chains} from '../src/flyers/match.ts'
import {source} from '../src/flyers/feeds.ts'
import {isIP} from 'node:net'
import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'

const lan=process.env.LOCAL_HTTPS_IP
const trusted=new Set(['127.0.0.1','::1','::ffff:127.0.0.1'])
const production='shop-app-neon-rho.vercel.app'
export function createApp(hosted:boolean){
  const pool=connect()
  const db=database(pool)
  const app=express()
  const local=(req:express.Request)=>!hosted&&trusted.has(req.socket.remoteAddress||'')
  const cloudHosts=new Set([production,process.env.VERCEL_PROJECT_PRODUCTION_URL,process.env.VERCEL_URL].filter(Boolean))
  const digest=(token:string)=>createHash('sha256').update(token).digest('hex')
  const cookie=(req:express.Request)=>req.headers.cookie?.match(/(?:^|;\s*)kosarica=([a-f0-9]{64})(?:;|$)/)?.[1]
  const sessionAge=30*86400000
  const authSchema=z.object({email:z.string().trim().email().max(254).toLowerCase(),password:z.string().min(12).max(200)})
  function derive(password:string,salt:string){
    return new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:180*1024*1024},(err,key)=>err?reject(err):resolve(key)))
  }
  async function loggedIn(req:express.Request){
    const token=cookie(req)
    if(!token)return false
    return !!(await pool.query('select 1 from kosarica.sessions where digest=$1 and expires>now()',[digest(token)])).rowCount
  }
  app.disable('x-powered-by')
  app.use((req,res,next)=>{
    if(hosted){
      if(!req.headers.host||!cloudHosts.has(req.headers.host)||req.headers['x-forwarded-proto']!=='https')return res.sendStatus(403)
    }else if(!['localhost','127.0.0.1',lan].includes(req.hostname)||(!local(req)&&!req.secure))return res.sendStatus(403)
    res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'"})
    if(req.method!=='GET'&&req.method!=='HEAD'){
      if(!req.is('application/json')||req.headers.origin!==(hosted?'https':req.protocol)+'://'+req.headers.host)return res.sendStatus(403)
    }
    next()
  })
  app.use('/api',express.json({limit:'1mb'}),(_req,res,next)=>{res.set('Cache-Control','private,no-store');next()})
  app.get('/api/session',async(req,res)=>{
    const setup=!(await pool.query('select 1 from kosarica.owner')).rowCount
    res.json({setup,local:local(req),authenticated:!setup&&await loggedIn(req)})
  })
  const attempts=new Map<string,number[]>()
  let hashing=false
  app.post('/api/login',async(req,res)=>{
    const ip=hosted?(req.get('x-vercel-forwarded-for')||req.get('x-forwarded-for')||'unknown').split(',')[0].trim():req.socket.remoteAddress||''
    if(attempts.size>=1024){
      for(const [key,times] of attempts)if(times.every(t=>t<=Date.now()-300000))attempts.delete(key)
      if(attempts.size>=1024&&!attempts.has(ip))return res.sendStatus(429)
    }
    const logs=(attempts.get(ip)||[]).filter(ts=>ts>Date.now()-300000)
    if(logs.length>=8||hashing)return res.sendStatus(429)
    attempts.set(ip,[...logs,Date.now()])
    const result=authSchema.safeParse(req.body)
    if(!result.success)return res.sendStatus(400)
    const {email,password}=result.data
    hashing=true
    try{
      if(req.body.setup===true){
        if(!local(req))return res.sendStatus(403)
        const salt=randomBytes(24).toString('hex')
        const hash=salt+'.'+(await derive(password,salt)).toString('hex')
        const created=await pool.query('insert into kosarica.owner(id,email,password_hash) values(1,$1,$2) on conflict do nothing',[email,hash])
        if(!created.rowCount)return res.sendStatus(409)
      }else{
        const owner=(await pool.query('select email,password_hash from kosarica.owner where id=1')).rows[0]
        if(!owner)return res.sendStatus(401)
        const [salt,hash]=owner.password_hash.split('.')
        if(!timingSafeEqual(await derive(password,salt),Buffer.from(hash,'hex'))||email!==owner.email)return res.sendStatus(401)
      }
      attempts.delete(ip)
      const token=randomBytes(32).toString('hex')
      await pool.query('delete from kosarica.sessions where expires<=now()')
      await pool.query('insert into kosarica.sessions values($1,$2)',[digest(token),new Date(Date.now()+sessionAge)])
      res.cookie('kosarica',token,{maxAge:sessionAge,httpOnly:true,sameSite:'strict',secure:hosted||req.secure,path:'/'}).sendStatus(200)
    }finally{hashing=false}
  })
  app.post('/api/logout',async(req,res)=>{
    await pool.query('delete from kosarica.sessions where digest=$1',[digest(cookie(req)||'')])
    res.clearCookie('kosarica',{path:'/',httpOnly:true,sameSite:'strict',secure:hosted||req.secure}).sendStatus(200)
  })
  app.use('/api',async(req,res,next)=>{
    if(!await loggedIn(req))return res.sendStatus(401)
    next()
  })
  app.all('/api/changes',async(req,res)=>{
    const cursor=Number(req.query.after||0)
    if(!Number.isSafeInteger(cursor)||cursor<0)return res.sendStatus(400)
    if(req.method==='POST'){
      const event=eventSchema.safeParse(req.body)
      if(!event.success)return res.sendStatus(422)
      await db.transaction(async tx=>{
        // Serialize commits so another device never advances past a pending sequence.
        await tx.execute(sql.raw('select pg_advisory_xact_lock(695493624)'))
        await tx.insert(changes).values({event:event.data.id,payload:event.data}).onConflictDoNothing()
      })
    }
    const rows=await db.select({seq:changes.seq,payload:changes.payload}).from(changes)
      .where(gt(changes.seq,cursor)).orderBy(changes.seq).limit(100)
    res.json({events:rows.map(r=>r.payload),cursor:rows.at(-1)?.seq??cursor,more:rows.length===100})
  })
  const selection=z.object({store:z.string().refine(s=>chains.includes(s)),
    foods:z.array(z.object({id:z.string().regex(/^[a-zA-Z0-9-]{1,60}$/),name:z.string().min(1).max(100),
    unit:z.string().min(1).max(100),dairy:z.enum(['prefer','only','any']).optional()})).min(1).max(1000)})
  app.post('/api/leaflets',async(req,res)=>{
    const input=selection.safeParse(req.body)
    if(!input.success)return res.sendStatus(400)
    const foods=input.data.foods.map(f=>({...f,icon:15}))
    const store=input.data.store
    const today=day()
    try{
      const {deals,partial}=await source(store,foods,today)
      const at=new Date().toISOString()
      const prices=onlyFavorites(deals,foods,store,today,at)
      res.json({prices,check:{store,at,partial,ids:prices.map(p=>p.id),signature:signature(foods)}})
    }catch{res.sendStatus(502)}
  })
  const favorite=selection.shape.foods.element.extend({
    accepted:z.array(z.string().max(60)).max(1000).optional(),
    link:z.object({url:z.string().max(512),title:z.string().max(260)}).optional()
  })
  const batch=z.object({store:z.enum(['spar','dm']),foods:z.array(favorite).min(1).max(6)})
  app.post('/api/web-prices',async(req,res)=>{
    const input=batch.safeParse(req.body)
    if(!input.success)return res.sendStatus(400)
    const {store,foods}=input.data
    const list=foods.map(({link,...f})=>({...f,icon:15,web:link?{[store]:link}:undefined}))
    res.json(await quoteBatch(store,list,day()))
  })
  if(hosted){
    app.post('/api/shop-search',async(req,res)=>{
      const payload=z.object({store:z.enum(['spar','dm']),term:z.string().trim().min(1).max(120)}).safeParse(req.body)
      if(!payload.success)return res.sendStatus(400)
      try{res.json(await search(payload.data.store,payload.data.term))}catch{res.sendStatus(502)}
    })
  }else{
    cartRoutes(app,req=>digest(cookie(req)!),local)
    app.use(express.static('local-dist',{dotfiles:'deny',index:'index.html'}))
  }
  const errors:express.ErrorRequestHandler=(err,_req,res,_next)=>{res.sendStatus(err.status===413?413:err.status===400?400:503)}
  app.use(errors)
  return app
}

// The Vercel function imports the factory without opening a listening socket.
if(import.meta.main){
  const port=Number(process.env.PORT||5173)
  const app=createApp(false)
  app.listen(port,'127.0.0.1',()=>console.log('Košarica http://127.0.0.1:'+port))
  if(lan&&isIP(lan)===4&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lan)){
    createServer({cert:readFileSync('.private/local.crt'),key:readFileSync('.private/local.key')},app).listen(port,lan)
  }
}
