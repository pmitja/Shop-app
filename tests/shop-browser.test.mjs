import test from 'node:test'
import assert from 'node:assert/strict'
import {cartExecutables} from '../server/shop-browser.ts'

const env={ProgramFiles:'C:\\Program Files',LOCALAPPDATA:'C:\\Users\\Me\\AppData\\Local','ProgramFiles(x86)':'C:\\Program Files (x86)'}
const brave='\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'
const bundled='C:\\ms-playwright\\chromium\\chrome.exe'
const present=(...files)=>path=>files.includes(path)
test('Prefer installed Brave, with full Playwright Chromium as fallback',()=>{
  const system=env.ProgramFiles+brave
  assert.deepEqual(cartExecutables(env,bundled,present(bundled,system)),[system,bundled])
  assert.deepEqual(cartExecutables(env,bundled,present(bundled)),[bundled])
})
test('Brave can open carts without a bundled Chromium, including per-user and x86 installs',()=>{
  for(const base of Object.values(env)){
    assert.deepEqual(cartExecutables(env,bundled,present(base+brave)),[base+brave])
  }
})
test('Do not use the headless shell or resolve Brave relative to the project',()=>{
  assert.deepEqual(cartExecutables({ProgramFiles:'.'},bundled,present('BraveSoftware\\Brave-Browser\\Application\\brave.exe','C:\\ms-playwright\\chromium_headless_shell\\headless_shell.exe')),[])
})
