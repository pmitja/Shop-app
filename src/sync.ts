import {useState,useRef,useEffect,useCallback} from 'react'
import {apply,sample,uid,type Change,type Data} from './model'

type Replica={base:Data, queue:Change[], cursor:number}
const key='kosarica.local.v2'
function read():Replica {
  try {
    const raw=localStorage.getItem(key)
    if(raw) return JSON.parse(raw)
  } catch { /* The account can restore the saved entries. */ }
  return {base:sample(),queue:[],cursor:0}
}

export function useBasket(){
  const local=useRef<Replica|null>(null)
  const busy=useRef(false)
  const [data,setData]=useState<Data|null>(null)
  const [sync,setSync]=useState<'online'|'loading'|'offline'|'login'|'invalid'>('loading')
  const [storageError,setStorageError]=useState(false)
  const [todayTick,tick]=useState(0)
  const save=useCallback(()=>{
    const state=local.current!
    setData(state.queue.reduce(apply,state.base))
    try {localStorage.setItem(key,JSON.stringify(state)); setStorageError(false)}
    catch {setStorageError(true)}
  },[])
  const refresh=useCallback(async()=>{
    if(busy.current || !local.current) return
    busy.current=true
    const state=local.current
    try {
      let more=true
      while(more||state.queue.length){
        const next=state.queue[0]
        const res=await fetch('/api/changes?after='+state.cursor,{
          ...(next?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(next)}:{}),
          cache:'no-store',signal:AbortSignal.timeout(15000)
        })
        if(res.status===401 || res.redirected){ setSync('login');window.dispatchEvent(new Event('expired')); return }
        if([422,413].includes(res.status)){ setSync('invalid'); return }
        if(!res.ok) throw Error()
        const incoming:{events:Change[],cursor:number,more:boolean}=await res.json()
        more=incoming.more
        if(incoming.events.length) {
          state.base=incoming.events.reduce(apply,state.base)
          state.cursor=incoming.cursor
          const ids=new Set(incoming.events.map(e=>e.id))
          state.queue=state.queue.filter(e=>!ids.has(e.id))
          save()
        } else if(next){
          // A second tab already committed this event before our cursor.
          state.queue.shift()
          save()
        }
      }
      setSync('online')
    } catch { setSync('offline') }
    finally {busy.current=false}
  },[save])
  useEffect(()=>{
    local.current??=read()
    save()
    function update(){ if(!document.hidden){ void refresh(); tick(Date.now()) } }
    update()
    const poll=setInterval(update,15000)
    window.addEventListener('online',update)
    window.addEventListener('focus',update)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(poll);window.removeEventListener('online',update);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)}
  },[refresh,save])
  function commit(change:Omit<Change,'id'>){
    local.current!.queue.push({...change,id:uid()})
    save()
    void refresh()
  }
  return {data,commit,sync,refresh,storageError,todayTick}
}
