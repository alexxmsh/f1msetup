import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
const root=path.resolve(process.argv[2]||'.')
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon'}
const html=await readFile(path.join(root,'index.html'),'utf8')
const metadata=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
assert.equal(metadata['@type'],'WebApplication')
assert.equal(metadata.offers.price,0)
assert.equal(metadata.url,'https://alexxmsh.github.io/f1msetup/')
assert.equal(metadata.softwareVersion,html.match(/F1M24 Setup · v([^<]+)<\/div>/)[1])
assert.match(html,/<title>F1 Manager 2024 Setup Calculator \| F1M24 Setup<\/title>/)
assert.match(html,/<link rel="canonical" href="https:\/\/alexxmsh.github.io\/f1msetup\/">/)
const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'))
const worker=await readFile(path.join(root,'service-worker.js'),'utf8')
const assets=JSON.parse(worker.match(/const assets = (\[[\s\S]*?\])/)[1])
for(const asset of assets) assert.ok((await readFile(path.join(root,asset))).length,asset)
for(const item of [...manifest.icons,...manifest.screenshots]){
 const data=await readFile(path.join(root,item.src))
 assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),item.sizes)
 assert.ok(assets.includes(item.src))
}
let simulateUpdate=false
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(!pathname.startsWith('/f1msetup/'))throw Error('Not found')
  const file=path.resolve(root,pathname.slice('/f1msetup/'.length)||'index.html')
  if(!file.startsWith(root+path.sep))throw Error('Not found')
  res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream')
  if(simulateUpdate && path.basename(file)==='service-worker.js'){
   res.end(worker.replace(/const cacheName = prefix \+ "([^"]+)"/,'const cacheName = prefix + "$1-test-update"'))
  }else res.end(await readFile(file))
 }catch{res.statusCode=404;res.end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'chrome'})
try{
 const ctx=await browser.newContext({locale:'de-DE',viewport:{width:390,height:844},hasTouch:true})
 const p=await ctx.newPage()
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(origin+'/f1msetup/')
 await p.waitForFunction(()=>navigator.serviceWorker.controller)
 const cdp=await ctx.newCDPSession(p)
 const {appId}=await cdp.send('Page.getAppId')
 assert.equal(appId,origin+'/index.html')
 assert.equal(await p.inputValue('#language'),'de')
 await p.selectOption('#preset-select',{index:1})
 await p.evaluate(()=>{for(const d of drivers){d.feedbackButtons.forEach((v,i)=>d.setJudgment(v,'ggggo'[i]));d.calcBtn.click()}})
 assert.deepEqual(await p.evaluate(()=>drivers.map(d=>d.validCount)),[49,49])
 const cacheCount=await p.evaluate(async()=>{const c=await caches.open((await caches.keys())[0]);return (await c.keys()).length})
 assert.equal(cacheCount,assets.length)
 await ctx.setOffline(true)
 await p.reload()
 assert.deepEqual(await p.evaluate(()=>drivers.map(d=>d.validCount)),[49,49])
 await p.goto(origin+'/f1msetup/privacy.html')
 assert.match(await p.title(),/Privacy policy/)
 await ctx.setOffline(false)
 await p.goto(origin+'/f1msetup/')
 simulateUpdate=true
 await p.evaluate(async()=>{const registration=await navigator.serviceWorker.ready;await registration.update()})
 await p.waitForFunction(()=>!document.getElementById('update-notice').hidden)
 assert.match(await p.locator('#update-notice').textContent(),/Update verfügbar/)
 assert.deepEqual(errors,[])
 console.log('Manifest, app identity, icons, language, both drivers, offline and privacy OK')
}finally{await browser.close();server.close()}


