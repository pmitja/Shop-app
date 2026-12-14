import {readFileSync,existsSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {connect} from './database.ts'
import {eventSchema} from '../src/validation.ts'
const db=connect(true)
const conn=await db.connect()
try{
  await conn.query('BEGIN')
  await conn.query(readFileSync(new URL('schema.sql',import.meta.url),'utf8'))
  if(process.argv.includes('--import-sites')){
    const filename='.private/sites-events.json'
    if(!existsSync(filename))throw Error('Missing backup')
    const events=eventSchema.array().parse(JSON.parse(readFileSync(filename,'utf8')))
    for(const ev of events){
      await conn.query('INSERT INTO kosarica.changes(event,payload) VALUES ($1,$2) ON CONFLICT(event) DO NOTHING',[ev.id,ev])
      const {rows}=await conn.query('SELECT payload FROM kosarica.changes WHERE event=$1',[ev.id])
      if(!isDeepStrictEqual(ev,rows[0].payload))throw Error('Import verification failed')
    }
    console.log('Preverjeni vnosi',events.length)
  }
  await conn.query(process.argv.includes('--dry-run')?'ROLLBACK':'COMMIT')
  console.log('OK')
}catch(e){await conn.query('ROLLBACK');console.error('Napaka pri pripravi zbirke', (e as Error).name);process.exitCode=1}
finally{conn.release();await db.end()}
