const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const base=path.resolve('elka-2027');
const live='https://olgazos.github.io/test/elka-2027/';
const offline=pathToFileURL(path.join(base,'Elka-2027.html')).href;
const demo=pathToFileURL(path.join(base,'T123-preview.html')).href;
const read=n=>fs.readFileSync(path.join(base,n));
const checks=[];
async function run(name,opts,where,mode,engine){
 let browser,context;
 try{
  browser=await engine.launch({headless:true});
  context=await browser.newContext({...opts,locale:'ru-RU',deviceScaleFactor:1,offline:where===offline&&engine!==webkit});
  if(where===offline&&engine===webkit)await context.route(/^https?:\/\//,r=>r.abort('internetdisconnected'));
  const page=await context.newPage(),errors=[],network=[];
  page.setDefaultTimeout(18000);
  page.on('crash',()=>console.error('BROWSER ERROR crashed',name));
  page.on('pageerror',e=>{console.log('BROWSER ERROR',name,e.message);errors.push(e.message)});
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  const go=await page.goto(where,{waitUntil:'load',timeout:26000});
  if(where===offline&&engine===webkit)await context.setOffline(true);
  if(where===live){assert.equal(go.status(),200);assert.equal(page.url(),live);assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),live+'elka.jpg')}
  let f=page;
  if(where===demo){
   await page.locator('iframe').waitFor();
   const fr=await page.locator('iframe').elementHandle();f=await fr.contentFrame();
   assert(f);assert.equal(f.url(),live);
   assert.equal(await page.locator('#code').inputValue(),read('T123.txt').toString());
   assert.equal(await page.locator('a').getAttribute('href'),live);
   await page.locator('#copy').click();await page.waitForFunction(()=>document.getElementById('status').textContent.length>0);
   if(await page.locator('details').getAttribute('open')!==null)await page.locator('summary').click();
  }
  async function tap(loc){
   if(!opts.hasTouch)return loc.click();
   if(mode!=='frame'){
    if(engine===webkit)await page.waitForTimeout(140);
    return loc.tap();
   }
   await loc.waitFor({state:'visible'});
   await page.waitForTimeout(220);
   const bb=await loc.boundingBox();
   const x=bb.x+bb.width/2,y=bb.y+bb.height/2;
   assert(x>0&&x<page.viewportSize().width&&y>0&&y<page.viewportSize().height,'offscreen iframe tap '+x+' '+y);
   assert(await loc.evaluate(b=>{let r=b.getBoundingClientRect();return !b.disabled && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'covered '+String(loc));
   const target=await loc.evaluate(b=>{
    window.__checkedTap=false;
    b.addEventListener('click',e=>{window.__checkedTap=e.isTrusted},{capture:true,once:true,passive:true});
    return b.getAttribute('aria-label')||b.innerText;
   });
   await page.touchscreen.tap(x,y);
   for(let i=0;i<50;i++){
    await page.waitForTimeout(95);
    if(await f.evaluate(()=>window.__checkedTap))return;
   }
   throw new Error('No click at '+x+','+y+' on '+target+' / '+await L('.note').textContent());
  }
  const L=s=>f.locator(s),bt=i=>L('.hot').nth(i),pbtn=i=>L('.play button').nth(i);
  const press=async s=>tap(L(s)),sel=async i=>tap(pbtn(i));
  await L('.hot').first().waitFor({state:'visible',timeout:10000});
  assert.equal(await L('.hot').count(),8);
  await f.waitForFunction(()=>document.querySelector('.plane img').naturalWidth>0);
  const layout=await f.evaluate(()=>{
   const img=document.querySelector('.plane img'),cv=document.querySelector('canvas');
   const toys=Array.from(document.querySelectorAll('.hot'));
   const blocked=toys.filter(b=>{const r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==b}).map(b=>b.getAttribute('aria-label'));
   return {screen:[innerWidth,innerHeight],width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,image:img.naturalWidth,blocked,canvas:cv.width};
  });
  console.log('LAYOUT',name,JSON.stringify(layout));
  assert.equal(layout.image,1088);assert(layout.width<=layout.screen[0]+1);assert(layout.canvas>100);
  if(where===offline)assert.equal(network.length,0);
  if(where===demo){assert(layout.height<=layout.screen[1]+2,'frame clipped');assert(network.includes(live+'elka.jpg'))}
  if(mode==='vk'||mode==='full'||mode==='frame'){
   let shot=await page.screenshot({type:'jpeg',quality:48});
   if(shot.length<106000){const txt=shot.toString('base64');for(let i=0;i<txt.length;i+=3500)console.log('SHOT:'+name+':'+i+':'+txt.slice(i,i+3500))}
  }
  const sheet=L('.sheet'),number=L('.num');
  async function open(i){await tap(bt(i));await sheet.waitFor({state:'visible'});assert(await sheet.evaluate(el=>{let r=el.getBoundingClientRect();return r.top>=-1&&r.left>=-1&&r.bottom<=window.innerHeight+1&&r.right<=window.innerWidth+1}),'dialog out of bounds '+i)}
  async function close(){await press('.close');await sheet.waitFor({state:'hidden'})}
  async function solved(n){await sheet.waitFor({state:'hidden'});assert.equal(await number.innerText(),n+' / 7')}
  if(mode==='frame'){
   let original=page.viewportSize();let sizes=[];
   for(const width of (opts.hasTouch?[320,375,390,430]:[320,375,509,510,599,760,765,860,935,936,1010,1250])){
    await page.setViewportSize({width,height:original.height});
    await page.waitForTimeout(330);
    let v=await f.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollHeight,document.documentElement.scrollWidth]);
    sizes.push(v);assert(v[0]===width,'width: '+v)
   }
   await page.setViewportSize(original);await page.waitForTimeout(450);
   console.log('SIZES',name,JSON.stringify(sizes));assert(sizes.every(([w,h,sh,sw])=>sh<=h+2&&sw<=w+1),'resize overflow '+name)
  }
  if(mode==='smoke'){
    await open(3);await close();await open(0);await sel(1);await solved(1);
  }else{
   assert.equal(layout.blocked.length,0);
   await tap(bt(7));assert(await sheet.isHidden());assert(await L('.msg').isVisible());
   if(await L('.zoom').isVisible()){const before=await L('.stage').getAttribute('class');await press('.zoom');assert.notEqual(before,await L('.stage').getAttribute('class'));await press('.zoom');assert.equal(before,await L('.stage').getAttribute('class'))}
   await press('.motion');assert.equal(await L('.motion').innerText(),'Оживить');await press('.motion');assert.equal(await L('.motion').innerText(),'Пауза');
   await press('.sound');assert.equal(await L('.sound').getAttribute('aria-pressed'),'true');
   const stage=L('.stage');const rect=await stage.boundingBox();
   for(let [x,y] of [[.65,.17],[.25,.25],[.4,.88]]){let position={x:rect.width*x,y:rect.height*y};if(opts.hasTouch&&mode==='frame'){await page.touchscreen.tap(rect.x+position.x,rect.y+position.y);await page.waitForTimeout(110)}else if(opts.hasTouch)await stage.tap({position});else await stage.click({position});if(await sheet.isVisible())await close()}
   await open(2);await close();await open(0);await sel(0);assert(await pbtn(0).isDisabled());await sel(1);await solved(1);
   await tap(bt(0));assert.equal(await number.innerText(),'1 / 7');assert(await sheet.isHidden());
   await open(1);await sel(0);await sel(4);await sel(5);assert((await L('.letters').textContent()).includes('· ·'));
   for(let i of [4,3,2,1,0]){await sel(i);if(i>0)assert(await pbtn(i).isDisabled(),'book '+i+' '+await L('.letters').textContent())}await solved(2);
   await open(2);await f.waitForFunction(()=>!document.querySelector('.play button').disabled,null,{polling:110});await sel(0);await sel(4);await f.waitForFunction(()=>!document.querySelector('.play button').disabled,null,{polling:110});for(let i of [1,3,0,2])await sel(i);await solved(3);
   await open(3);await tap(L('.board button[aria-label="Снежинка"]').first());
   for(let i=0;i<3;i++)await tap(L('.board button[aria-label="Звезда"]:enabled').first());await solved(4);
   await open(4);for(let i of [0,3,4,7,9,1,7])await sel(i);await solved(5);
   await open(5);
   // Read the actual card state. A background iframe may defer the timer that flips a wrong pair back.
   for(let pair=0;pair<3;pair++){
    const choices=await L('.play button').evaluateAll(list=>list.map((b,i)=>b.disabled?-1:i).filter(i=>i>=0));
    assert.equal(choices.length,6-2*pair);
    const first=choices.shift();
    for(const other of choices){
     await sel(first);
     await f.waitForFunction(i=>document.querySelectorAll('.play button')[i]?.classList.contains('live'),first,{polling:70});
     await sel(other);
     if(pair===2) break;
     await f.waitForFunction(i=>{let b=document.querySelectorAll('.play button')[i];return b&&(b.disabled||b.textContent==='?')},first,{polling:70});
     if(await pbtn(first).isDisabled())break;
    }
   }
   await solved(6);
   await open(6);await sel(0);await sel(5);await sel(16);await sel(10);await sel(3);await solved(7);
   await open(7);assert((await L('.wish').innerText()).includes('шапки'));await sel(0);await solved(7);
   await open(7);await sel(1);await solved(0);await press('.sound');assert.equal(await L('.sound').getAttribute('aria-pressed'),'false');
   if(where===offline)assert.equal(network.length,0);
   console.log('ALL-GAMES',name,7,'and replay OK');
  }
  assert.deepEqual(errors,[]);console.log('OK',name);checks.push([name,true]);
 }catch(e){console.error('FAIL '+name+' '+e.stack);checks.push([name,false]);}
 finally{if(browser)await browser.close()}
}
async function main(){
 let phone=devices['iPhone 13'],android=devices['Pixel 5'];
 const req=await require('playwright').request.newContext();
 try{
   const zip=await req.get('https://raw.githubusercontent.com/OlgaZos/test/'+process.env.GITHUB_SHA+'/elka-2027/Elka-2027.zip');
   console.log('DOWNLOAD ZIP',zip.status(),zip.headers()['content-type'],(await zip.body()).equals(read('Elka-2027.zip')));
   const preview=await req.get(live+'elka.jpg',{headers:{'User-Agent':'Mozilla/5.0 (compatible; vkShare; +http://vk.com/dev/Share)'}});
   console.log('PREVIEW VK',preview.status(),preview.headers()['content-type'],(await preview.body()).equals(read('Elka-VK.jpg')));
 }catch(err){console.log('Link check error',err.message)}
 finally{await req.dispose()}
 const cases=[
 ['iOS-file',phone,offline,'full',webkit],
 ['Android-file',android,offline,'full',chromium],
 ['iOS-site',phone,live,'full',webkit],
 ['Android-site',android,live,'full',chromium],
 ['iOS-VK',{...phone,userAgent:phone.userAgent+' VKApp/9.0',viewport:{width:390,height:680}},live,'vk',webkit],
 ['Android-VK',{...android,userAgent:android.userAgent.replace(') AppleWebKit','; wv) AppleWebKit')+' VKAndroidApp/9.0',viewport:{width:360,height:640}},live,'vk',chromium],
 ['T123-WebKit',{...phone,viewport:{width:430,height:890}},demo,'frame',webkit],
 ['T123-Chrome',{viewport:{width:1340,height:905}},demo,'frame',chromium],
 ['Desktop',{viewport:{width:1366,height:768}},offline,'full',chromium],
 ['Small',{...phone,viewport:{width:320,height:568}},offline,'smoke',webkit],
 ['Landscape',{...android,viewport:{width:820,height:370}},offline,'smoke',chromium]];
 cases.unshift(...cases.splice(6,2));
 await run(...cases.shift());
 const pool=async engine=>{for(let sample of cases.filter(c=>c[4]===engine))await run(...sample)};await Promise.all([pool(webkit),pool(chromium)]);
 console.log('CHECKS',JSON.stringify(checks));if(checks.some(x=>!x[1]))process.exitCode=1
}
main().catch(e=>{console.error(e);process.exitCode=1});
