import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import {Eye,EyeOff,ArrowRight} from 'lucide-react'
import Page from './page'
import {Brand} from './ui'
import './globals.css'
import './cart.css'
type Session={setup:boolean,local:boolean,authenticated:boolean}
function Root(){
  const [session,set]=useState<Session>()
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const [visible,reveal]=useState(false)
  const [email,identify]=useState('')
  const [password,secret]=useState('')
  async function check(){
    try{
      const res=await fetch('/api/session',{cache:'no-store'})
      if(res.status===404||!res.headers.get('content-type')?.includes('application/json')&&res.ok){
        warn('Strežnik za prijavo ni na voljo. Preveri objavo aplikacije.')
        return
      }
      if(!res.ok)throw Error()
      set(await res.json())
    }catch{warn('Povezava z zbirko ni uspela. Preveri povezavo in poskusi znova.')}
  }
  useEffect(()=>{
    void check()
    const expire=()=>set({setup:false,local:false,authenticated:false})
    window.addEventListener('expired',expire)
    function changed(e:StorageEvent){if(e.key==='signed-out')expire()}
    window.addEventListener('storage',changed)
    return ()=>{window.removeEventListener('expired',expire);window.removeEventListener('storage',changed)}
  },[])
  if(session?.authenticated)return <Page local={session.local}/>
  const first=session?.setup
  return <main className="signin">
    <div className="entrypanel panel">
      <Brand/>
      <img src="/bag.webp" alt=""/>
      {!session?<>{error?<><p role="alert">{error}</p><button className="btn full" onClick={()=>void check()}>Poskusi znova</button></>:<p>Povezujem …</p>}</>:
      first&&!session.local?<p>Najprej ustvari račun na računalniku, na katerem teče Košarica.</p>:
      <form onSubmit={async e=>{
        e.preventDefault()
        if(busy)return
        warn(''); wait(true)
        try{
          const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,setup:first})})
          if(r.ok){secret('');reveal(false);await check()}
          else if(r.status===409){await check();warn('Račun že obstaja. Prijavi se.')}
          else if(r.status===429)warn('Preveč poskusov. Poskusi čez nekaj minut.')
          else if(r.status===401)warn('E-naslov ali geslo ni pravilno.')
          else warn('Prijava ni uspela. Preveri vnos in poskusi znova.')
        }catch{warn('Preveri povezavo in poskusi znova.')}finally{wait(false)}
      }}>
        <h1>{first?'Ustvari račun':'Prijava'}</h1>
        <p>{first?'Izberi podatke za prijavo v svojo zasebno Košarico.':'Prijavi se za dostop do svojega seznama.'}</p>
        <label>E-naslov<input type="email" autoComplete="username" required maxLength={254} placeholder="ime@primer.si" value={email} onChange={e=>identify(e.target.value)}/></label>
        <label>Geslo<span className="passbox"><input type={visible?'text':'password'} required minLength={12} maxLength={200} placeholder={first?'Vsaj 12 znakov':'Vpiši geslo'} autoComplete={first?'new-password':'current-password'} value={password} onChange={e=>secret(e.target.value)}/>
          <button type="button" className="iconbtn" aria-label={visible?'Skrij geslo':'Pokaži geslo'} onClick={()=>reveal(v=>!v)}>{visible?<EyeOff/>:<Eye/>}</button></span></label>
        {error&&<p role="alert" className="error">{error}</p>}
        <button className="btn full primary" disabled={busy}>{busy?'Počakaj …':first?'Ustvari račun':'Prijavi se'}<ArrowRight size={17}/></button>
      </form>}
    </div>
  </main>
}
createRoot(document.getElementById('root')!).render(<Root/>)
