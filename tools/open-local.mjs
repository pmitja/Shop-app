import {execFile} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
const url='http://127.0.0.1:5173/'
for(let attempt=0;attempt<30;attempt++){
  try {
    const res=await fetch(url,{signal:AbortSignal.timeout(1000)})
    if(res.ok&&(await res.text()).includes('Košarica')){
      execFile('explorer.exe',[url])
      break
    }
  } catch {}
  await delay(350)
}
