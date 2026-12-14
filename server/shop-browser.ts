import {existsSync} from 'node:fs'
import {win32} from 'node:path'
import {chromium} from 'playwright'

export function cartExecutables(env:NodeJS.ProcessEnv, bundled:string, exists:(file:string)=>boolean=existsSync){
  const paths=new Set<string>()
  for(const root of [env.ProgramFiles,env.LOCALAPPDATA,env['ProgramFiles(x86)']]){
    if(root&&win32.isAbsolute(root))paths.add(win32.join(root,'BraveSoftware','Brave-Browser','Application','brave.exe'))
  }
  paths.add(bundled)
  return [...paths].filter(exists)
}

export async function launchCartBrowser({headless}:{headless:boolean}){
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^DATABASE_URL$/i.test(key)))
  if(headless)return chromium.launch({headless,env})
  // The headless shell used for searches cannot display a pickup or checkout window.
  const paths=cartExecutables(process.platform==='win32'?process.env:{},chromium.executablePath())
  for(const executablePath of paths){
    try{
      return await chromium.launch({executablePath,headless,env})
    }catch(error){
      console.warn('Zagon okna trgovine ni uspel.',win32.basename(executablePath),error instanceof Error?error.name:'')
    }
  }
  throw new Error(paths.length
    ?'Okna trgovine ni bilo mogoče odpreti. Preveri, ali lahko na tem računalniku odpreš Brave, in poskusi znova.'
    :'Za okno trgovine potrebuješ nameščen Brave ali polni Chromium. Po namestitvi znova pritisni Napolni košarico.')
}
