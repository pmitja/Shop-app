import pg from 'pg'
import {drizzle} from 'drizzle-orm/node-postgres'
import {pgSchema,serial,text,jsonb} from 'drizzle-orm/pg-core'
import type {Change} from '../src/model.ts'
export function connect(direct=false){
  if(!process.env.DATABASE_URL)throw Error('Missing DATABASE_URL')
  const url=new URL(process.env.DATABASE_URL)
  if(direct)url.hostname=url.hostname.replace('-pooler.', '.')
  url.searchParams.set('sslmode','verify-full')
  const pool=new pg.Pool({connectionString:url.href,max:4,connectionTimeoutMillis:10000,idleTimeoutMillis:30000})
  pool.on('error',()=>console.error('Povezava s podatkovno zbirko je bila prekinjena.'))
  return pool
}
export const changes=pgSchema('kosarica').table('changes',{
  seq:serial('seq').primaryKey(),event:text('event').notNull().unique(),payload:jsonb('payload').$type<Change>().notNull()
})
export function database(pool:pg.Pool){return drizzle(pool)}
