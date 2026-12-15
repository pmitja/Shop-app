import {chromium} from 'playwright'

// Only public catalog lookups use this browser. Never pass the server's
// database credentials or deployment tokens to the browser process.
export async function searchBrowser(){
  if(process.platform==='linux'&&process.env.VERCEL==='1'){
    const {default:binary}=await import('@sparticuz/chromium')
    const executablePath=await binary.executablePath()
    const {PATH,LD_LIBRARY_PATH,FONTCONFIG_PATH,HOME,TMPDIR}=process.env
    return chromium.launch({executablePath,headless:true,
      args:binary.args.filter(arg=>!/^--(disable-web-security|single-process|allow-running-insecure-content|disable-site-isolation-trials|disable-features)(=|$)/.test(arg)),
      env:{PATH,LD_LIBRARY_PATH,FONTCONFIG_PATH,HOME,TMPDIR}})
  }
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^DATABASE_URL$/i.test(key)))
  return chromium.launch({env})
}
