import fs from 'node:fs'
const get=n=>fs.readFileSync(n,'utf8')
const css=get('v2.css'),native=get('native.js')
function fix(s,a,b){if(!s.includes(a))throw Error('Missing '+a);return s.replace(a,()=>b)}
const resetScript=`<script>
(function(){
var marker='pora-site-reset-v1',value=marker+'=1'
var done=document.cookie.split(';').some(function(x){return x.trim()===value})
try{done=done||sessionStorage.getItem(marker)==='1'}catch(e){}
if(done||navigator.onLine===false)return
try{localStorage.clear()}catch(e){}
try{sessionStorage.clear()}catch(e){}
var panel=document.createElement('div')
panel.textContent='Resetting PoraTech data on this device. Close other PoraTech tabs if this screen remains.'
panel.setAttribute('role','status')
panel.style.cssText='position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#fff;color:#172033;font:600 16px/1.5 system-ui,sans-serif;text-align:center'
document.documentElement.appendChild(panel)
var tasks=[]
try{if(window.indexedDB)tasks.push(new Promise(function(resolve){var r=indexedDB.deleteDatabase('pora-media-v2');r.onsuccess=function(){resolve(true)};r.onerror=function(){resolve(false)};r.onblocked=function(){}}))}catch(e){}
try{if(window.caches)tasks.push(caches.keys().then(function(keys){return Promise.all(keys.map(function(key){return caches.delete(key)})).then(function(){return true})}))}catch(e){}
try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)tasks.push(navigator.serviceWorker.getRegistrations().then(function(registrations){return Promise.all(registrations.map(function(registration){return registration.unregister()})).then(function(){return true})}))}catch(e){}
tasks.push(fetch('/api/logout',{method:'POST',headers:{'content-type':'application/json'},body:'{}',credentials:'same-origin',cache:'no-store'}).then(function(response){return response.ok}).catch(function(){return false}))
Promise.all(tasks.map(function(task){return Promise.resolve(task).catch(function(){return false})})).then(function(results){
 if(results.some(function(ok){return ok===false}))return
 document.cookie=value+'; Max-Age=31536000; Path=/; Secure; SameSite=Lax'
 try{sessionStorage.setItem(marker,'1')}catch(e){}
 location.reload()
})
})();
</script>`
for(const f of ['index.html','study/index.html','preptech/index.html']){
 let file='public/'+f,s=get(file),word=f==='index.html'
 s=fix(s,'</head>',resetScript+'<style>'+css+'</style></head>')
 const start=s.indexOf("const modules=['Word Smart'"),end=s.indexOf('window.prepModule=show',start)
 if(start<0||end<0)throw Error('navigation')
 s=s.slice(0,start)+`const bar=document.getElementById('pt-modules'),examPage=location.pathname.startsWith('/study/')||location.pathname.startsWith('/preptech/'),routes={course:'word-smart-i',progress:'progress',settings:'settings'}
 function show(active,tab){
 const section=location.hash.slice(1).split('/').pop()
 const current=section==='home'?'Home':section==='settings'?'Settings':section==='progress'?'Progress':active
 bar.replaceChildren()
 for(const [label,url] of [['Home','/study/#home'],['Word Smart','/#word-smart-i'],['GRE','/study/#GRE/course'],['IELTS','/study/#IELTS/course'],['Progress','/study/#'+(active==='IELTS'?'IELTS':'GRE')+'/progress'],['Admin','/study/#admin'],['Settings','/study/#settings']]){
 let el=document.createElement('a');el.href=url;el.textContent=label;if(current===label)el.setAttribute('aria-current','page');bar.append(el)
 }
 document.title='PoraTech · '+current
 }
 `+s.slice(end)
 s=fix(s,'</head>',`<style>html:not(.ownerMode) [href$="#admin"]{display:none!important}</style></head>`)
 s=fix(s,'</body>',`<script>
 document.addEventListener('click',async event=>{
 const control=event.target.closest?.('[data-logout],#cloud-sign-out')
 if(!control)return
 event.preventDefault()
 if(!navigator.onLine){alert('Go online to sign out. Your offline files stay on this device.');return}
 if(!confirm('Sign out on this device? Offline files and saved progress will stay here. Wait for any pending sync before signing out.'))return
 control.disabled=true
 try{
 const r=await fetch('/api/logout',{method:'POST',headers:{'content-type':'application/json'},body:'{}',cache:'no-store'})
 if(!r.ok)throw Error()
 try{localStorage.removeItem('pora.check');localStorage.setItem('pora.signedout',String(Date.now()))}catch{}
 location.replace('/connect.html?signedout=1')
 }catch{alert('Sign-out failed. Please retry online.');control.disabled=false}
 },true)
 addEventListener('storage',event=>{if(event.key==='pora.signedout')location.reload()})
 </script></body>`)
 if(word){
 s=fix(s,'>Manage link</a>','>Sign out</a>')
 s=fix(s,'</body>',`<script>fetch('/api/library',{method:'POST',headers:{'content-type':'application/json','x-pora':'1'},body:'{"op":"role"}'}).then(r=>r.json()).then(r=>{if(r.admin)document.documentElement.classList.add('ownerMode');}).catch(()=>{})</script></body>`)
 s=fix(s,'<head>',`<head><script>if(location.pathname==='/'&&!location.hash&&!location.search)location.replace('/study/#home')</script>`)
 }else{

 s=fix(s,"(P.owner==='guest'?link('Sign in','/connect.html?from=%2Fstudy%2F%23settings','primary'):'')+btn('Sync now'", "btn('Sync now'")
 s=fix(s,'class=brand href="#course"','class=brand href="#home"')
 s=fix(s,'function driveRows(){','function originalRows(){')
 s=fix(s,'presetRoots=setupFolders()',native+'\npresetRoots=setupFolders()')
 s=fix(s,'function driveLink(r){','function driveLink(r){if(r[4]!=="Other")return studio.row(r);')
 s=fix(s,'function materials(){','function oldMaterials(){')
 s=fix(s,'main.innerHTML=({materials,',`document.body.classList.toggle('desk',view==='home');document.body.classList.toggle('learnOnly',view==='lesson')
 main.innerHTML=({admin:studio.adminView,home:studio.dashboard,materials:studio.library,ets:studio.etsShelf,`)
 s=fix(s,"if(view==='progress'){chartView()",`if(view==='settings')main.insertAdjacentHTML('afterbegin',studio.settings())
 if(view==='progress'){main.insertAdjacentHTML('afterbegin',studio.totals());chartView()`)
 s=fix(s,'function driveSummary(){',`function driveSummary(){return studio.summary()}
 function oldSummary(){`)
 s=fix(s,'if(view===\'progress\'&&both)chartView()',`if(view==='progress'&&both)chartView();if(view==='home')studio.stats()`)
 s=fix(s,"now-active<180000","now-active<180000||studio.playing()")
 s=fix(s,"view==='session'){playUI()", "view==='session'){playUI()")
 s=fix(s,'<nav></nav>','<nav aria-label="Module tools"></nav>')
 s=fix(s,"'Course','Words','Practice','Progress','About'","'Course','Library','Practice','Words'")
 s=fix(s,"icon(n.toLowerCase())+n,'#'+n.toLowerCase(),tab===n.toLowerCase()",`icon(n==='Library'?'course':n.toLowerCase())+n,n==='Library'?'#'+mode+'/materials':n==='ETS'?'#GRE/ets':'#'+n.toLowerCase(),(view==='materials'?'library':tab)===n.toLowerCase()`)
 const replaceBlock=(start,end,body)=>{
 const a=s.indexOf(start),b=s.indexOf(end,a+start.length)
 if(a<0||b<0)throw Error('Missing '+start)
 s=s.slice(0,a)+body+'\n'+s.slice(b)
 }
 replaceBlock('function practice(){','let audio,recording,', 'function practice(){return focusedPractice()}')
 replaceBlock('function home(){','function plan(){',get('sequence.js')+'\n'+get('path.js')+'\nfunction home(){return journey()}')
 replaceBlock('function lesson(i){','function due(){','function lesson(i){return journeyLesson(i)}')
 s=fix(s,"btn('Study '+units[resume()][2],'lesson:'+resume(),'tint')","link('Continue '+mode,'#'+mode+'/course','tint')")
 s=fix(s,"if(a==='close')return","if(a.startsWith('skill'))return skillAction(a);if(['choosepath','advancepath','hearstep'].includes(a))return pathAction(a,n,button);if(a==='close')return")
 replaceBlock("if(a==='done'){","if(a==='save'||a==='learnword')","")

 s=fix(s,"nav.map(n=>link(icon(", "(mode===GRE?['Course','Library','ETS','Practice','Words']:nav).map(n=>link(icon(")
 s=fix(s,"'words','materials'].includes(arg)?arg:'course'","'words','materials'].includes(arg)||mode===GRE&&arg==='ets'?arg:'course'")
 s=fix(s,"const paths={course:", "const paths={ets:'M4 4h16v16H4z M8 4v16 M12 9h5 M12 13h4',course:")
 s=fix(s,"n==='Library'?'course':n.toLowerCase()","n==='Library'?'words':n==='Words'?'pen':n.toLowerCase()")

 }
 s=s.replaceAll("timer=setTimeout(sync,600)","timer=setTimeout(sync,2000)").replaceAll("e.message==='401'?'Sign in to sync':","e.message==='423'?'Sign in with Google':e.message==='401'?'Sign in to sync':")
 s=s.replaceAll('async function sync(){\n if(busy||document.hidden||!ready','let timeSent=0;async function sync(){\n if(busy||document.hidden||!ready')
 s=s.replaceAll('const pending=Array.from(data.values()).filter(x=>x.pending),items=[];',`const pending=Array.from(data.values()).filter(x=>x.pending),items=[];
 if(pending.length&&pending.every(x=>x.k.startsWith('time:'))&&Date.now()-timeSent<600000)pending.length=0;`).replaceAll('for(let x of items){let old=data.get(x.k);', "if(items.some(x=>x.k.startsWith('time:')))timeSent=Date.now();for(let x of items){let old=data.get(x.k);")
 if(!word)s=fix(s,'</body>','<script>'+get('probe.js')+'</script></body>')
 fs.writeFileSync(file,s)
}
fs.writeFileSync('public/connect.html',fix(get('public/connect.html'),'</head>',resetScript+'</head>'))
let sw=fix(get('public/sw.js'),"'/study','/study/index.html'","'/study','/study/connect','/study/index.html'")
sw=fix(sw,'if(shellResponse(saved,pageURL))return saved;','if(self.navigator?.onLine===false&&shellResponse(saved,pageURL))return saved;')
sw=fix(sw,`}catch(e){}
      return new Response('Connect once to restore PoraTech offline. The app will check for updates automatically.',{status:503});`,`}catch(e){}
      if(shellResponse(saved,pageURL))return saved;
      return new Response('Connect once to restore PoraTech offline. The app will check for updates automatically.',{status:503});`)
// The study shell changes independently of Word Smart and its offline packs.
const studyRevision=process.env.VERCEL_GIT_COMMIT_SHA||'ets-guest-v1'
sw=fix(sw,'if(await releaseShell(await cache.match(url),url))return;',`if(url===absolute('./study/')){
          const current=await cache.match(url)
          try{
            const fresh=await timedFetch(new Request(url+'?revision='+encodeURIComponent(${JSON.stringify(studyRevision)}),{cache:'reload',credentials:'same-origin'}),30000)
            if(!await releaseShell(fresh,url))throw Error('Invalid study page')
            await cache.put(url,fresh)
            return
          }catch(err){if(await releaseShell(current,url))return;throw err}
        }
        if(await releaseShell(await cache.match(url),url))return;`)
sw=fix(sw,'if(shellResponse(saved,key))return saved;',`if(key===absolute('./study/')&&self.navigator?.onLine!==false){
        try{
          const fresh=await timedFetch(new Request(key,{cache:'no-cache',credentials:'same-origin'}),6000)
          if(await releaseShell(fresh,key)){
            if(cache)try{await cache.put(key,fresh.clone())}catch{}
            return fresh
          }
        }catch{}
      }
      if(shellResponse(saved,key))return saved;`)
fs.writeFileSync('public/sw.js',sw)
fs.appendFileSync('public/sw.js','\n'+get('range.js'))
fs.copyFileSync('sources-v1.bin','public/study/sources-v1.bin')
