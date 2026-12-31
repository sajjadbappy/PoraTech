
function driveRows(){return studio.rows()}
const studio=(()=>{
const dialog=document.createElement('dialog')
dialog.id='studio2';dialog.setAttribute('aria-label','Study workspace');document.body.append(dialog)
const d=id=>document.getElementById(id), e=esc, safe=id=>/^[\w-]{10,150}$/.test(id)
const action=(key,title,style='')=>`<button type="button" data-pt="${e(key)}" class="${style}">${e(title)}</button>`
const panel=html=>`<section class="pane">${html}</section>`
const note=s=>`<small class="muted2">${e(s)}</small>`
const info=s=>{const out=d('status2')||d('report2');if(out)out.textContent=s;else toast(s)}
let trackVersion=0,db,library=[],disk=[],files=new Map(),owner='',token='',expires=0,busy=false,filter='All',q='',folder='',limit=20,activeFile=null,session=0,cleanup=[],clientReady=false

let collection=null,group2='',unlocking=false
let googleStudy=false,isAdmin=false,remote=null,checking=false,lastRead=0,memberFiles=new Map(),serverCollection=false
async function callLibrary(op,body={},retry=true){
 const r=await fetch('/api/library',{method:'POST',headers:{'Content-Type':'application/json','X-Pora':'1'},cache:'no-store',body:JSON.stringify({...body,op})})
 if(r.status===409&&retry&&['read','label','block','unblock','profile'].includes(op))return callLibrary(op,body,false)
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Access unavailable. Check your sign-in.')
 return op==='media'?r:r.json()
}
function role(value){
 isAdmin=!!value
 document.documentElement.classList.toggle('ownerMode',isAdmin)
}
function roster(r){
 const people=[...(r.learners||[])].sort((a,b)=>(a.label||a.name||a.key).localeCompare(b.label||b.name||b.key))
 return panel('<div class="bar2"><h2>Learners · '+people.length+'</h2>'+action('reloadlist','Refresh list','outline')+'</div>'+
 note('PoraTech learner controls do not restrict access to the public Drive folders above.')+
 '<p class="muted2">Blocking stops PoraTech file requests, but does not block access to public Drive folders. Existing downloads stay on the learner’s device.</p>'+
 (people.map(x=>'<div class="learnerRow"><div><strong>'+e(x.label||x.name||'Name pending')+'</strong>'+
 (x.label&&x.name?note('Learner name · '+x.name):'')+'<code>'+e(x.key)+'</code>'+note(x.blocked?'Blocked':'Active')+'</div><div class="bar2">'+
 action('label:'+x.key,x.label?'Edit label':'Add label','outline')+action((x.blocked?'unblock:':'block:')+x.key,x.blocked?'Unblock':'Block',x.blocked?'tint':'outline')+'</div></div>').join('')||note('Learners appear when they open the study app.')))
}
function learnerProfile(){
 if(isAdmin||!remote?.key)return ''
 return panel('<h2>Library access</h2><code>'+e(remote.key)+'</code>'+
 (remote.blocked?'<p>Library access is blocked. Contact the administrator with this ID.</p>':
 '<p>'+e(remote.name||'Add your display name for the administrator.')+'</p>'+action('profile',remote.name?'Edit my name':'Add my name','tint'))+
 action('reloadlist','Refresh library','outline'))
}
function adminView(){
 if(!isAdmin)return panel('<h1>Account</h1>'+link('Personal settings','#settings','tint')+link('Sign in','/connect.html','outline'))
 const r=remote||{}
 const roots=Array.isArray(r.roots)?r.roots:[]
 const viewer=publicDriveViewer(roots,mode==='IELTS'?3:2)
 const ready=!!viewer
 return panel('<div class="driveHead"><div><span class="eyebrow">ADMIN · BUILT-IN VIEWER</span><h1>Google Drive</h1><p>Browse live folder contents here or open a folder in Drive.</p></div><span class="driveBadge '+(ready?'':'needsSetup')+'">'+(ready?'Folders configured':'Check folders')+'</span></div>'+
 (viewer||'<p class="driveError">Drive folder IDs are missing or invalid. Check PORA_ROOTS in Vercel.</p>')+
 '<section class="driveSetup"><strong>Enable public viewing</strong><p>For each folder, open Share in Google Drive and set General access to <b>Anyone with the link</b> and role <b>Viewer</b>. Verify the files inside are accessible.</p></section>'+
 '<p class="driveError">Anyone with a folder link can access its contents outside PoraTech. PoraTech learner blocks cannot restrict public Drive access.</p>')+roster(r)
}
async function readLibrary(force=false){
 if(checking||!navigator.onLine||document.hidden||!P.ready)return
 const who=P.owner
 checking=true
 try{
  const check=await callLibrary('role')
  googleStudy=!!check.google
  if(check.probe)window.startDeviceCheck?.(check.probe)
  role(check.admin)
  if(view==='admin'||view==='settings')render(false)
  const r=await callLibrary(force?'scan':'read')
  if(P.owner!==who)return
  role(r.admin);lastRead=Date.now()
  if(!isAdmin){collection=null;serverCollection=false;token='';expires=0;if(r.blocked&&dialog.open&&memberFiles.has(activeFile?.[1]))closeFile()}
  memberFiles.clear()
  if(r.access){token=r.access;expires=Date.now()+3000000;delete r.access}
  remote=r
  if(r.admin&&location.hash.startsWith('#library/'))await activate4()
  const fresh=r.rows.map(([i,id,name,path,mime])=>make(fromRoot(i,name,path),id,name,path,kind(mime,name)||'Other'))
  if(!r.admin){
   r.rows.forEach(x=>memberFiles.set(x[1],x))
   if(!isAdmin)collection=null
  }else if(fresh.length){
   collection={ids:r.roots,rows:fresh};serverCollection=true
   await store2('catalog','private4',collection)
  }else if(!collection&&r.roots)collection={ids:r.roots,rows:[]}
  if(started&&!dialog.open&&view==='lesson')paintMaterials()
  if(started&&!dialog.open&&['admin','home','materials','settings','ets'].includes(view))render(false)
 }catch(err){if(force||['materials','admin','settings','ets'].includes(view))info(err.message)}
 finally{checking=false}
}
const defaultClient='YOUR_CLIENT_ID.apps.googleusercontent.com'
function persist(){
 if(!window.google?.accounts?.oauth2)return info('Google is loading. Retry online.')
 google.accounts.oauth2.initCodeClient({client_id:defaultClient,scope:'openid email https://www.googleapis.com/auth/drive.readonly',include_granted_scopes:false,ux_mode:'popup',
 error_callback:r=>info(r.type==='popup_failed_to_open'?'Google sign-in popup was blocked. Allow pop-ups and try again.':r.type==='popup_closed'?'Google sign-in was closed before Drive connected.':'Google sign-in could not start. Try again.'),
 callback:async r=>{
 if(!r.code)return info('Google access was not granted.')
 try{info('Connecting…');await callLibrary('connect',{code:r.code});info('Refreshing four folders…');await readLibrary(true)}catch(err){info(err.message)}
 }}).requestCode()
}
async function manage(op,id){
 if(!isAdmin)return
 if(op==='persist')return persist()
 if(op==='refreshall'){info('Refreshing four folders…');return readLibrary(true)}
 if(op==='endadmin'){if((await callLibrary('role')).google){location.assign('/connect.html');return}await callLibrary('logout');role(false);token='';collection=null;location.replace('/study/#home');location.reload();return}
 if(op==='unlinkall'&&!confirm('Revoke Google access and stop sharing? Offline files will stay on this device.'))return

 const person=remote?.learners?.find(x=>x.key===id)
 if(op==='block'&&!confirm('Block library access for '+(person?.label||person?.name||id)+'? Their study progress and downloads will remain.'))return
 const payload={key:id}
 if(op==='label'){
  const label=prompt('Private label for '+id+' (leave blank to remove)',person?.label||'')
  if(label===null)return
  payload.label=label.trim()
 }
 await callLibrary(op==='unlinkall'?'disconnect':op,payload)
 if(op==='unlinkall'){token='';expires=0}
 if(dialog.open)closeFile()
 await readLibrary()
 toast('Saved')
}
function memberRows(){
 return [...memberFiles.values()].map(([i,id,name,path,mime])=>make(fromRoot(i,name,path),id,name,path,kind(mime,name)||'Other'))
}
setInterval(()=>readLibrary(),900000)
addEventListener('online',()=>readLibrary())
addEventListener('hashchange',()=>{if(/(materials|ets|admin|settings)$/.test(location.hash)&&Date.now()-lastRead>60000)readLibrary()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastRead>60000)readLibrary()})

const labels4=['PrepSwift+','GregMAT+','GRE','IELTS']
function publicDriveViewer(roots,defaultIndex){
 if(!Array.isArray(roots)||roots.length!==4||!roots.every(safe))return ''
 return '<section class="drivePublicLinks"><h2>Shared Drive files</h2><p>Browse live folders here, or open a folder in Google Drive.</p>'+
 labels4.map((name,i)=>'<details class="driveEmbed" '+(i===defaultIndex?'open':'')+'><summary>'+e(name)+'</summary><iframe src="https://drive.google.com/embeddedfolderview?id='+e(roots[i])+'#list" title="'+e(name)+' shared Google Drive folder" loading="lazy" referrerpolicy="no-referrer"></iframe><a class="driveOpen" href="https://drive.google.com/drive/folders/'+e(roots[i])+'" target="_blank" rel="noopener noreferrer">Open folder in Google Drive</a></details>').join('')+'</section>'
}
function officialETS(r){
 return r[0]==='GRE'||r[0]===2
  ?/(?:\bETS\b|Educational Testing Service|Official\s*(?:GRE|Guide)|GRE\s*Official|Power.?Prep)/i.test(r[2]+' '+r[3])
  :false
}
function fromRoot(i,name,path){
 if(i===3)return IELTS
 if(i===1&&/^GregMAT\+\/(?:\d+\.\s*)?IELTS\b/i.test(path+'/'+name))return IELTS
 return GRE
}
function subset4(rows){
 if(!group2)return rows
 return rows.filter(r=>r[3].split('/')[0]===group2)
}
function collectionPanel(){
 const active=(isAdmin?collection?.rows||[]:memberRows()).filter(r=>r[0]===mode)
 const chips=labels4.map((title,i)=>{
 const n=active.filter(r=>r[3].split('/')[0]===title).length
 return n?action('source:'+i,title+' · '+n,group2===title?'primary':'tint'):''
 }).join('')
 return `<div class="bar2">${action('source:all','All sources',group2?'tint':'primary')}${chips}</div>`
}
function catalogRows(input){
 if(!input||input.ids?.length!==4||!input.ids.every(safe)||new Set(input.ids).size!==4||!Array.isArray(input.items))throw Error('Invalid source list.')
 const rows=input.items.map(([i,id,name,path,k])=>{
 if(!labels4[i]||typeof path!=='string'||path.split('/')[0]!==labels4[i])throw Error('Invalid source.')
 return make(fromRoot(i,name,path),id,name,path,k)})
 if(!rows.length||!rows.every(validDriveRow))throw Error('Could not read the library.')
 return {ids:input.ids,rows}
}
async function unpack4(key){
 const raw=Uint8Array.from(key.match(/../g),v=>parseInt(v,16))
 const secret=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt'])
 const req=await fetch('/study/sources-v1.bin',{credentials:'omit',referrerPolicy:'no-referrer'})
 if(!req.ok)throw Error('Catalog unavailable')
 const buf=new Uint8Array(await req.arrayBuffer())
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},secret,buf.slice(12))
 const json=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 return catalogRows(json)
}
async function activate4(){
 const m=location.hash.match(/^#library\/([a-f0-9]{64})$/)
 if(!isAdmin||!m||!P.ready||unlocking)return
 unlocking=true
 const who=P.owner
 history.replaceState(null,'','#GRE/materials')
 try{
 const unpacked=await unpack4(m[1])
 if(who!==P.owner)return
 await store2('catalog','private4',unpacked)
 collection=unpacked;group2=folder=q='';filter='All';limit=20
 render();toast('Connected four folders · '+unpacked.rows.length+' files')
 }catch{toast('Unable to add the sources. Reopen your private link online.')}
 finally{unlocking=false}
}
addEventListener('hashchange',activate4)
function preview4(r,el){
 if(sharedGuideIds.includes(r[1])||memberFiles.has(r[1])||!safe(r[1])||r[1].startsWith('local_')||cached(r[1])||authorized()||!navigator.onLine)return false
 const frame=document.createElement('iframe')
 frame.src='https://drive.google.com/file/d/'+r[1]+'/preview'
 frame.title=r[2];frame.allowFullscreen=true;frame.referrerPolicy='no-referrer'
 frame.style.cssText='border:0;width:100%;height:'+(r[4]==='Audio'?'125px':'55dvh')+';border-radius:10px'
 el.replaceChildren(frame)
 const a=document.createElement('a');a.target='_blank';a.rel='noreferrer noopener';a.href='https://drive.google.com/open?id='+r[1];a.textContent='Open track in Drive';if(el.id==='player2')el.append(a)
 el.insertAdjacentHTML('beforeend',note('Google preview uses your Drive permissions. Connect Google Drive for native controls, saved positions and offline downloads.'))
 return true
}
async function scan4(v,who){
 const next=[],failed=[],seen=new Set(),addOld=i=>collection.rows.filter(r=>r[3].split('/')[0]===labels4[i])
 for(const [i,root] of collection.ids.entries()){
 const queue=[[root,labels4[i]]],visited=new Set([root]),fresh=[]
 try{
 while(queue.length){
 if(v!==version||who!==P.owner)return
 const batch=queue.splice(0,4),data=await Promise.all(batch.map(([folder])=>children(folder)))
 data.forEach((items,n)=>{
 const path=batch[n][1]
 for(const f of items){
 const id=f.shortcutDetails?.targetId||f.id,mime=f.shortcutDetails?.targetMimeType||f.mimeType
 if(!safe(id)||visited.has(id))continue
 if(i===1&&path===labels4[i]&&!/\b(GRE|IELTS)\b/i.test(f.name))continue
 visited.add(id)
 if(mime==='application/vnd.google-apps.folder')queue.push([id,path+'/'+f.name])
 else fresh.push(make(fromRoot(i,f.name,path),id,f.name,path,kind(mime,f.name)||'Other'))
 }
 })
 if(d('status2'))info(labels4[i]+' · '+fresh.length+' files')
 }
 if(!fresh.length||!fresh.every(validDriveRow))throw Error('Check folder permission.')
 }catch{failed.push(labels4[i]);fresh.splice(0,fresh.length,...addOld(i))}
 for(const r of fresh)if(!seen.has(r[1])){seen.add(r[1]);next.push(r)}
 }
 if(v!==version||who!==P.owner)return
 const snapshot={ids:collection.ids,rows:next}
 await store2('catalog','private4',snapshot);collection=snapshot
 info('Library · '+next.length+' files. '+(failed.length?'Kept previous list for '+failed.join(', ')+'. Check Drive access.':'All four folders refreshed.'))
 update()
}


const key=x=>P.owner+'|'+x
function openDB(){return db??=new Promise((ok,no)=>{
 let req=indexedDB.open('pora-media-v2',1)
 req.onupgradeneeded=()=>{for(const id of ['catalog','files','meta'])req.result.createObjectStore(id)}
 req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
})}
async function store2(table,id,value){
 const k=key(id),base=await openDB()
 return new Promise((ok,no)=>{
 const tx=base.transaction(table,value===undefined?'readonly':'readwrite'),s=tx.objectStore(table)
 const req=value===undefined?s.get(k):value===null?s.delete(k):s.put(value,k)
 tx.oncomplete=()=>ok(req.result);tx.onabort=()=>no(tx.error)
 })
}
async function init2(){
 if(!P.ready||owner===P.owner)return
 owner=P.owner;let who=owner;remote=null;memberFiles.clear();role(false)
 token='';library=[];disk=[];files.clear()
 try{let [list,saved,private4]=await Promise.all([store2('catalog','drive'),store2('meta','saved'),store2('catalog','private4')])
 if(who!==P.owner)return
 library=list||[];disk=saved||[];collection=null;await readLibrary();if(isAdmin&&!collection?.rows?.length&&private4)collection=private4
 if(location.hash.startsWith('#library/'))await activate4()
 else update()
 }catch{toast('Local media storage unavailable');if(who===P.owner)await readLibrary()}
}
P.subscribe(init2);queueMicrotask(init2)
function update(){if(started&&view==='lesson'&&!dialog.open)paintMaterials();if(started&&!dialog.open&&!modal.open&&!run&&['home','materials','course','ets'].includes(view)&&!document.activeElement?.matches('textarea,input,select'))render(false)}
function rows(){
 const merged=new Map()
 for(let list of [sharedGuideRows(),isAdmin?originalRows():[],isAdmin?library:[],Array.from(files.values(),x=>x.row),disk,isAdmin?collection?.rows||[]:memberRows()])for(let r of list)if(validDriveRow(r))merged.set(r[1],r)
 return [...merged.values()]
}
const pos=id=>get('note:pos.'+id)||{}
const cached=id=>disk.some(r=>r[1]===id)
const clock2=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const label=r=>{let x=pos(r[1]);return [cached(r[1])?'Offline':'',get('mark:resource.'+r[1])?'Completed':x.at?(r[4]==='PDF'?'Page '+x.at:clock2(x.at)):'',r[3]].filter(Boolean).join(' · ')}
const row=r=>`<button type="button" class="item2 drive-file" data-pt="open:${e(r[1])}"><span class="chip2 ${e(r[4])}">${e(r[4])}</span><span>${e(r[2])}${note(label(r))}</span><span aria-hidden="true">›</span></button>`
function recent(list){return list.filter(r=>pos(r[1]).ts&&!get('mark:resource.'+r[1])).sort((a,b)=>pos(b[1]).ts-pos(a[1]).ts)}
function stats(){
 if(!d('today2'))return
 const s=times().combined,t=T.totals(s),days=T.trend(s,'day').buckets,peak=Math.max(1,...days.map(x=>x.study))
 const dates=new Set(s.study.map(([from])=>new Date(from).toDateString()))
 let day=new Date(),streak=0
 if(!dates.has(day.toDateString()))day.setDate(day.getDate()-1)
 while(dates.has(day.toDateString())){streak++;day.setDate(day.getDate()-1)}
 d('today2').innerHTML=`<div class="counts">${[[T.format(t.todayStudy),'Today'],[T.format(t.weekStudy),'This week'],[streak+'d','Streak']].map(([v,k])=>`<div><strong>${v}</strong>${note(k)}</div>`).join('')}</div><div class="days">${days.map(b=>`<div title="${T.format(b.study)}"><i style="height:${4+40*b.study/peak}px"></i>${note(new Date(b.start).toLocaleDateString('en',{weekday:'short'}))}</div>`).join('')}</div>`
}
function dashboard(){
 const r=recent(rows()),n=all('resume').filter(x=>Number.isInteger(x.v?.u)&&units[x.v.u]&&!pathFinished(x.v.u)).sort((a,b)=>b.t-a.t)[0]?.v.u
 const first=r[0],i=n??units.findIndex((x,j)=>!pathFinished(j)),title=first?first[2]:n!=null?units[n][2]:'Ready to study?'
 const cards=[['Word Smart','Aa','Book & vocabulary','/#word-smart-i'],['GRE','∑','Quant & verbal','#GRE/course'],['IELTS','◖','Academic English','#IELTS/course']]
 queueMicrotask(stats)
 return `<section class="cover"><div><span class="eyebrow">${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</span><h1>${e(title)}</h1><p>${first?e(label(first)):n!=null?e(group(n)):'Pick up a lesson or open your study files.'}</p>${first?action('open:'+first[1],'Continue '+({Audio:'listening',Video:'watching',PDF:'reading'}[first[4]]||'studying')):link(i<0?'Practice':n!=null?'Continue lesson':'Start a lesson',i<0?'#GRE/practice':'#'+routeFor(i))}</div>${art}</section>
 <div class="tiles">${cards.map(([name,sign,text,url],j)=>{
 const us=units.map((x,k)=>k).filter(k=>exam(k)===name),count=us.filter(k=>pathFinished(k)).length
 return `<a class="tile" href="${url}"><i>${sign}</i><b>${name}</b>${note(j?count+' of '+us.length+' lessons':text)}${j?`<progress aria-label="${name} progress" max="${us.length}" value="${count}"></progress>`:''}</a>`}).join('')}</div>
 <div class="split2">${panel('<h2>Today’s plan</h2>'+plan())}${panel('<h2>Study time</h2><div id="today2"></div>'+link('View progress','#'+mode+'/progress'))}</div>
 ${panel(line('<h2>My library</h2>'+flex(link('GRE','#GRE/materials','tint')+link('IELTS','#IELTS/materials','tint')))+(r.length?r.slice(0,4).map(row).join(''):note('Read a PDF, play a lecture or practise with a listening track.'))+controls())}`
}
function controls(){if(!isAdmin)return learnerProfile()
 return `<div class="bar2">${link('Admin','#admin','primary')}${action('files','Open files','outline')}${action('folder','Open folder')}</div>`}
function totals(){
 const list=rows(),done=list.filter(r=>get('mark:resource.'+r[1]))
 return panel('<h2>Study library</h2><div class="counts">'+['PDF','Video','Audio'].map(t=>'<div><strong>'+done.filter(r=>r[4]===t).length+' / '+list.filter(r=>r[4]===t).length+'</strong>'+note(t+' reviewed')+'</div>').join('')+'</div>'+link('Open library','#'+mode+'/materials'))+'<br>'
}
function summary(){const list=rows().filter(r=>r[0]===mode)
 return box(line('<h2>Study library</h2>'+link('Browse all','#'+mode+'/materials','tint'))+(recent(list).slice(0,1).map(row).join('')||note(list.length?list.length+' materials':'Open PDFs, videos and listening tracks.'))+controls())}
function settings(){
 const signed=P.owner!=='guest'||isAdmin
 return box('<h2>Account</h2>'+note(googleStudy?'Google study account · Vercel sync':isAdmin?'Public Drive folder links':'Linked study account')+
 flex(link(googleStudy?'Check backup & sync':signed?'Manage account':'Sign in','/connect.html','tint')+
 (signed?'<button type="button" data-logout>Sign out</button>':'')+link('Word Smart & offline pack','/#settings')+
 (isAdmin?link('Public Drive folders','#admin','outline'):'')))+learnerProfile()
}
function results(){
 let list=subset4(rows()).filter(r=>r[0]===mode&&(filter==='All'||filter===r[4]||filter==='Official ETS'&&officialETS(r)||filter==='Offline'&&cached(r[1])||filter==='Reviewed'&&get('mark:resource.'+r[1]))&&(!folder||folder===r[3])&&q.toLowerCase().split(/\s+/).every(w=>(r[2]+' '+r[3]).toLowerCase().includes(w))).sort((a,b)=>mode==='GRE'?Number(officialETS(b))-Number(officialETS(a))||(a[3]+'/'+a[2]).localeCompare(b[3]+'/'+b[2],'en',{numeric:true}):(a[3]+'/'+a[2]).localeCompare(b[3]+'/'+b[2],'en',{numeric:true}))
 return (remote?.partial?note('Some folders could not refresh. Try again later.'):'')+note(list.length?list.length+' files':remote?.blocked?'Library access is blocked.':'No matching files.')+list.slice(0,limit).map(row).join('')+(limit<list.length?action('more','Show more'):'')
}
// Only section labels, page locators and whole-set checksums belong in git.
// All book text and answers come from the PDF the learner can already open.
const etsBooks=[{"name":"Official Guide · Fourth Edition","id":"19tyh7g-v4ssou","parts":[["Test overview",["mrwjfs-1pwnlvy","1m990qv-1svc5l5","r1l1xt-1rd1l73","1xa81mr-1wrdo3x"]],
["Analytical writing",["9p2ndg-1ltrmju","mzorre-17sp4vo","1fm2gz4-gdrdka","k4o7o9-owa863"]],
["Verbal reasoning",["hj2q45-1l0fsmj","wo8l16-1uk00ns","5ij396-wbxkbo","ywceh0-89gu2i"]],
["Verbal practice",["19eubuf-1vyzvad","xlxuqr-573fc9","1ab7ll2-v9vous","kvixz7-1ocmk0d"]],
["Verbal 1 · Completion & equivalence · Easy",["1rp81xk-1pbgqmy","ei1cef-yfepnd","1khessi-1eh9rts","oy2svz-1oh83v1"],"10993o1-19fz4ln"],
["Verbal 2 · Reading · Easy",["atwvtx-160x21j","1i5lrja-rxmlzc","1sccagr-1bzlt5x","1cyrblg-p5x5cy"],"hinmxc-1r0f4eu"],
["Verbal 3 · Completion & equivalence · Medium",["j79utj-i2np0p","1eug2e3-98khg9","w4t2ib-1iwzprt","bh6wfp-ckzmkr"],"t4tbrk-if578q"],
["Verbal 4 · Reading · Medium",["emm29i-1w81l4g","1q1emxp-154huej","1irz00h-s6y13n","pekvmi-kdcb7g"],"5dwtc1-13ye0wb"],
["Verbal 5 · Completion & equivalence · Hard",["12fnwlb-ci7wwd","622tpi-1mp97b8","wkc91e-16igjdk","1l22bu2-dehek4"],"2nkf46-1ofygms"],
["Verbal 6 · Reading · Hard",["12lgkws-12vkj76","pbzah3-1tu424d","5yeije-16k4x9k","12affgf-12n263d"],"1ub9ys6-j35d74"],
["Verbal · Answer key",["1bdmmio-cbby32","d278zx-1t8k45b","1ocatyg-xc3ep6","dn4uqm-hmm1qw"]],
["Verbal · Explanations",["1eppzbz-ancs7d"]],
["Verbal mixed practice",["3cquem-zeyib0","1ddmpgr-xiilu1","5helvx-1iva3a3","1ygr4x2-1qrfuuc"]],
["Verbal mixed set 1",["iz3pej-dyvsod","1vt9h5r-4tslj5","oy2svw-1oh83uy","uwuyne-1dlqkhc"]],
["Verbal mixed 1 · Answers",["1d7ku5l-17s45m3","51skhw-lv5ibu","vmhb6v-gfq91x","qdcbx5-ggmfr"]],
["Verbal mixed set 2",["xnhzmk-1s3tlfq","wkl1cn-1714iax","8f25jd-17pafmv","g0mnxd-1c08zgj"]],
["Verbal mixed 2 · Answers",["1d7lh54-17tgc92","170q0k6-1uf5kw8","vkoyet-1efkcmv","12y7dat-1k8qvcn"]],
["Verbal mixed set 3",["1cbw9ul-177nc7z","1p9uic5-1qffu6f","1n852nc-5its32","1hxcrfi-1mywauc"]],
["Verbal mixed 3 · Answers",["1d7m44n-17usiw1","1omcquh-1tlhxor","1dni4o8-8ehw8e","dwrwn2-1pzzn0o"]],
["Verbal mixed set 4",["1r0ak2m-mbh308","wklssa-172iwe0","1kmxt92-1v9a6j8","hupck-11fs222"]],
["Verbal mixed 4 · Answers",["1d7mr46-17w4pj0","7c4mtq-wzel6s","grgbkp-x3jlpv","1kmv1sp-1eqrau7"]],
["Verbal mixed set 5",["6nksbj-1fatsh","wkdblf-16l188h","1kw15b0-lx0wvy","1yk2kbm-7mbzyg"]],
["Verbal mixed 5 · Answers",["1d7ne3p-17xgw5z","15z4qgt-ffk7qb","1slksr8-1dsqnu","1ckwqxm-15yair0"]],
["Quantitative reasoning",["12sy9kj-ux8t1","bm030y-13nhgi0","19c5dc1-80l0mv","1tlcf70-ifg10e"]],
["Quantitative practice",["faszr-1oda14p","1otzits-ysgpv6","r7t1sk-bpaore","3dxg49-1211nwv"]],
["Quant 1 · Easy",["1wz8zag-shim9m","1fqu2xp-13au8ar","1fd47ge-79aqcs"],"1ysgxxs-suw16m"],
["Quant 2 · Medium",["2j6gku-scz3a0","12zpsjh-mmmz6v"],"hc31f8-nvov4i"],
["Quant 3 · Hard",["1v34zgx-qujcb7"],"urr8g9-123k4p7"],
["Quant 4 · Data interpretation",["1rqrk96-14cdlgk","1itwbr5-m2thdv","id08eu-mypr4k","1yxjq1q-5oojmw"],"1ov7als-1vh8082"],
["Quant · Answer key",["1yu0zev-13ih0vl","14lsur8-1qpinn2","ff9ph4-5zupzm","19ckqmh-sactbn"]],
["Quant · Explanations",["1eppz12-ancqwc","14r2gey-bp5ins","1gtfpm0-pv8rdu"]],
["Quant mixed set 1",["1py9abs-6x94h6","6thefc-19qmmw2","2v8bre-1f6klz8","1hqeitt-12q1saf"]],
["Quant mixed set 2",["11z1ub2-kan0k","1856u3r-l8xhx","tzxoep-zhiba7","6c11o3-pkju19"]],
["Quant mixed set 3",["bi8urt-1mxubyb","afs7t2-qgza2w","7pwyyx-x8vjgz","1n8w5xp-dl638j"]],
["Quant mixed set 4",["1sol7pg-ot53am","1brhnhh-1gcpmnv","1uxwtlx-30do0j","1os073i-1pxv0q4"]],
["Quant mixed set 5",["w2shs-1layfne","e2316s-77bx9q","9ninzu-121dn50","wekgp5-jy6ic3"]],
["Quant mixed · Answers",["xymixz-16gxnp5","11ttsj0-1y7jecm","k6leno-trxttu","1lhy4s5-19bzwpr"]],
["Math review · Arithmetic",["z8e3bo-5mq70e","dd8ba-u5g9ww","38dfox-1yr2q4f","cyatnl-1jqox4j"]],
["Math review · Algebra",["8ovi0r-1ckannp","1hslm89-16p7c5b","1dd3kw2-qc6z50","ssxwzr-5npbl"]],
["Math review · Geometry",["t7m8v-lnwhvp","1gt0rcl-r9wrw3","1bluyll-1k3ax1f","1iivlul-g6gyj3"]],
["Math review · Data analysis",["19m02ap-gouce7","2kgcpo-1wy9isy","3la4f4-u7pxb2","4c9rc4-cvu7py"]],
["Practice test 1",["1kj17oz-dmopn5","1edb9sw-m8wxjm","vssqd8-1o7wi1q","1u6thpf-64af9"]],
["Test 1 · Answers",["jgko17-w9d8f5","1uxvb7k-16jesoy","1ete16u-1mcituc","1p9xb3u-7039qw"]],
["Practice test 2",["1m16gxd-y9dr07","rtrz5u-15bjiks","18d07l9-aiqfgj","nplbi-1kl1h94"]],
["Test 2 · Answers",["1decxw4-sw4fdq","e345v1-dkx5e3","grgomn-1pexf3t","6uxxrs-12plyw2"]]]},{"name":"Math Review","id":"ca9rf-1xopqvl","parts":[["1.1 Integers",["6m7xjo-1owcd4m","1xg0a9s-hpfghu","b1ph1g-t2p8ci","1fph4qc-164012"]],
["1.2 Fractions",["fxkg7v-dvwf3t","rteh42-1qhbavk","43k6g9-10axxcf","1dyf574-1sw32tq"]],
["1.3 Exponents and Roots",["rx52k1-1oe2don","3wz06a-76kskk","lq0e9z-1rqo6ht","1qf3lxi-hwy3v8"]],
["1.4 Decimals",["jnsqvm-10t8g74","kx6izr-1g5bxo5","13qgja4-b6tzee","12s5v5w-e8zk3i"]],
["1.5 Real Numbers",["1prvzov-11asyvt","1t9ll1g-bvx9k2","3oiy7z-1pye111","vnqq5l-ytfhwv"]],
["1.6 Ratio",["nax2vl-1tp4ewb","12jdi6l-fsu8h7","71xobr-uhr62h","1ptbb0v-1kxu87h"]],
["1.7 Percent",["1dx48af-mtmlu1","1xsx72k-8ynx7u","1yu0208-ta7xxi","1unwbnj-co184x"]],
["ARITHMETIC EXERCISES",["142f696-187pems","1ouqn2h-87x2cn","1qwvcz5-m3rtjj","1c53m50-8f8cnu"]],
["ANSWERS TO ARITHMETIC EXERCISES",["1qplz60-1ys8hka","1orakne-1l6x178","8fvjw6-51ytss","7xthit-neq8av"]],
["2.1 Algebraic Expressions",["1v3t2la-1556g1c","1cjclnc-k9rigm","1ahcb0f-puzr1d","16bs79j-1bh250h"]],
["2.2 Rules of Exponents",["1kujrvg-nts9l2","1kkaa9r-1o91ubt","bb1chi-12cen1k","jqrfjz-1eowdv1"]],
["2.3 Solving Linear Equations",["198k538-1au0vq2","sel9ks-14j7jj2","1qkwhy8-xz4tve","1gxb5xf-34yctl"]],
["2.4 Solving Quadratic Equations",["qn29pm-15986ag","64mll3-1k961rd","1c2fnrm-h9rz0","vk30vy-1v8ew24"]],
["2.5 Solving Linear Inequalities",["unt1hr-8rwkfl","694uem-185g4r0","wwohke-1anohxw","1vev5dt-3pgbl3"]],
["2.6 Functions",["1tyhdj6-1bnmido","gjei2x-zh38fj","s15dgd-jly83","18a3nxw-iw86au"]],
["2.7 Applications",["qvm9g5-40ym2b","qfjisq-1p7kwcw","1survj9-zolr7n","tjnbxx-i2i8uf"]],
["2.8 Coordinate Geometry",["1a5qmw7-16nfq2l","mlle87-1xojsol","145d6xt-bex7i7","1ku8zkg-1gs67de"]],
["2.9 Graphs of Functions",["1aff2pi-mxhv4c","a81pwa-w0mkuo","7328xn-1e99nn1","fw2tvr-1ehk0gx"]],
["ALGEBRA EXERCISES",["xfecje-407vfk","sf2cp9-mhy6wr","v7cncx-984cpv","8ybph0-5r2wnu"]],
["ANSWERS TO ALGEBRA EXERCISES",["176jp8p-md9dc3","16titw8-685txy","1k6rwuq-123jz3s","xvzq11-14irbe7"]],
["3.1 Lines and Angles",["1yrjzx-1ckwms7","1a1ngtn-qkfdlh","161f6bf-nsfe7l","1hkf7k5-4ydtc3"]],
["3.2 Polygons",["1ilpi5t-1qc7h67","j3hs2q-12p5z4s","uffzlm-1ebp5fo","1py8xqe-xiawmg"]],
["3.3 Triangles",["1p0x895-gitmy7","608jlt-1rt8hwr","nopqmn-1p0dcjh","a96yo7-vk2ot5"]],
["3.4 Quadrilaterals",["a1m85q-xbxn1k","1rvdueu-cc3g4g","sgyf6o-1eq125m","gk528q-apqpzg"]],
["3.5 Circles",["1jwfcw-1bqc5l2","8qp0wi-13qeei0","1oyumy0-1dryfde","1vuka6w-68wj9y"]],
["3.6 Three-Dimensional Figures",["1ygm8e2-2l6vck","1em8btp-ya7jpf","13s45fa-h5whow","1xb982t-vbzgt7"]],
["GEOMETRY EXERCISES",["zajr1a-162rbek","8g7fkg-j6oet2","1nl3ah1-1itztnr","eveut1-2orrgn"]],
["ANSWERS TO GEOMETRY EXERCISES",["1h19xig-rzbfxa","ymezxt-jamjqj","s9ui5t-1qa4aaz","i3cnub-1poc39l"]],
["4.1 Methods for Presenting Data",["1am40fx-1mch2q3","z8pubp-eq8su3","1klc4rl-1ij2v2b","1iasupm-1g5rupg"]],
["4.2 Numerical Methods for Describing Data",["199s1ek-1jel0gy","1lvmu6v-6t19cp","pxajyt-9o7km7","j8ey7y-5sdz80"]],
["4.3 Counting Methods",["1hig1oq-1u1dlhs","9wtp9j-nv8fjx","1u75jk4-p5m6mu","cpsr3w-uyy3dq"]],
["4.4 Probability",["zzgy9d-awn6j","wfq5fp-1lqigwv","tjxdup-1lvcf2j","eu2thx-eqa2z7"]],
["4.5 Distributions of Data, Random Variables, and Probability Distributions",["1igd7no-b2o90i","29lp75-6lipe3","c8uup4-1vu47p6","hglr5-k9w227"]],
["4.6 Data Interpretation Examples",["nsrmhu-y2ukac","1paoz0t-546i0f","1dawthq-vzmpsw","ksiaja-1loogfc"]],
["DATA ANALYSIS EXERCISES",["blvfev-hqlcxp","17t1luv-166oou1","p0dv5h-1w3gxzb","fdbq0c-1229wp6"]],
["ANSWERS TO DATA ANALYSIS EXERCISES",["e656q-k6zw6s","2dsei-1frxm7c","1gk2q9e-2h84o4","ldlccs-1c315ou"]]]},{"name":"Official Guide · Earlier edition","id":"4trn8r-14cukk1","parts":[["Test overview",["mrwjm3-1pwnmlp","1fw1bl9-6t1qiv","5lqgea-1odq2xc","1h55y8m-3dbnqg"]],
["Analytical writing",["dyx8l0-1ktwhdm","1ccyd1g-5pw4qa","252ua4-huch9m","1547til-54s627"]],
["Verbal reasoning",["14p5xg8-60b1aa","e5jxuo-ka4im","8dmmxa-ogf51k","1g3koda-parkco"]],
["Verbal practice",["10wqazb-1jol185","uin3bh-71wx4b","5keba-120csm8","1v0m727-st74dh"]],
["Verbal 1 · Completion & equivalence · Easy",["qcpww3-1b88kat","642rx2-vkxi4o","1yce1hd-14j12rn","wd9y5t-xlze53"],"10993o1-19fz4ln"],
["Verbal 2 · Reading · Easy",["atwvtx-160x21j","1i5lrja-rxmlzc","1sccagr-1bzlt5x","1cyrblg-p5x5cy"],"hinmxc-1r0f4eu"],
["Verbal 3 · Completion & equivalence · Medium",["1viivx1-1snk2cj","wzcj09-6j7gf3","11f76gj-1knbowh","vprjzd-lpfb27"],"t4tbrk-if578q"],
["Verbal 4 · Reading · Medium",["emm29i-1w81l4g","1q1emxp-154huej","1irz00h-s6y13n","pekvmi-kdcb7g"],"5dwtc1-13ye0wb"],
["Verbal 5 · Completion & equivalence · Hard",["oglx2k-19l9ace","shswd3-f0tb2h","1espswa-1th4ohg","h3jdu5-dhgiwj"],"2nkf46-1ofygms"],
["Verbal 6 · Reading · Hard",["12lgkws-12vkj76","pbzah3-1tu424d","5yeije-16k4x9k","12affgf-12n263d"],"1ub9ys6-j35d74"],
["Verbal · Answer key",["tpwouh-1q62lj3","mgxehu-ljz1qg","1qgiwgc-18vsy3y","199dise-gr5780"]],
["Verbal · Explanations",["s7k8ds-1jn8adu"]],
["Quantitative reasoning",["xw28xn-10r3qyx","1rou09d-ahyt1n","uhvma1-12zld5b","19c5dc1-80l0mv"]],
["Quantitative practice",["2b1qj7-1v2fa9p","19dyzq5-myvynn","1iv0p31-q08663","3axn06-1h3c7t4"]],
["Quant 1 · Easy",["1w7z1j1-8nmoqf","1fqu2xp-13au8ar","1fd47ge-79aqcs"],"1ysgxxs-suw16m"],
["Quant 2 · Medium",["1rwitf-8j35qt","12zpsjh-mmmz6v"],"hc31f8-nvov4i"],
["Quant 3 · Hard",["1ubv1pi-70nes0","1riui53-md8xj1"],"urr8g9-123k4p7"],
["Quant 4 · Data interpretation",["1rqrk96-14cdlgk","1itwbr5-m2thdv","id08eu-mypr4k","1yxjy3m-5oskvo"],"1ov7als-1vh8082"],
["Quant · Answer key",["mkt6l5-101gqsf","r3ojct-mq1lmn","1sqd7bf-1lum4z1","k8346h-1nu12gb"]],
["Quant · Explanations",["1eppz12-ancqwc","14r2gey-bp5ins","1gtfpm0-pv8rdu"]],
["Math review",["181kt71-1yr308z","mf482a-1m5p808","1pxm6yk-wkn8um","852fq4-1xy4gmi"]],
["Practice test 1",["12xhq1h-y3o6ij","4kxqey-1iqy8aw","1h6osze-d74r8c","1rsa5rk-1pkyjia"]],
["Test 1 · Answers",["1ca753e-1tdzu98","19y3ijj-117s0ht","1btnh7-198qhbl","1p9xb3u-7039qw"]],
["Practice test 2",["1un80cz-1qenq35","4kxqfb-1iqy8b9","1gts3aq-8lao50","1y5plfj-1bnwdrp"]],
["Test 2 · Answers",["ypyno3-1dsaolh","96gjal-1oeo0jv","14v8pr7-w9yos5","1s84rt1-1kynbjj"]]]},{"name":"Quantitative Reasoning Practice","id":"1vvkf8r-1izmcpl","parts":[["Overview",["16vpysb-chpiad","l22hax-pafds7","1dj3km5-16x4fz7","5kg7gc-vwotu2"]],
["Test content",["1kgzf9e-1x2aqe0","5elpvy-j69108","1x1mgf9-1kg18en","39isad-3himif"]],
["Arithmetic",["1ywj8b0-12jiy4u","fiuxhh-143wty7","1yrlcqj-9oenfp","hurj23-1nlmhxd"],"15oovvr-1x7ya5l"],
["Arithmetic · Answers",["1g7rzfy-1g0z28k","1jbdnny-1glmswk","8m6j-1lb3r8t","17xzm5p-1cv5gwz"]],
["Arithmetic · Explanations",["1eppyz6-ancqow","pgmahw-1dptua2","656cfx-1940d7f","1sd30o8-p454dq"]],
["Algebra",["t0qv6n-1y47iit","4upjao-1b70lyy","6d4ivs-1tl7eye","esl0wp-on5pm7"],"yef44-r6tyve"],
["Algebra · Answers",["ne5idr-iwcgeh","y7t8sd-1mqa8e3","j3ks2e-1mkwlsc","191ie50-1fns3oq"]],
["Algebra · Explanations",["1eppxr5-anclj7","1eq1chl-p3g49z","1eplmfo-w6cq8m","seybf1-c7wfqb"]],
["Geometry",["1ofx0eb-w2mryp","1bnao1l-1af5rgr","1y8vioh-1w63mzv","1jlswge-1aqxgkg"],"9fzodl-11rykm7"],
["Geometry · Answers",["1by78qd-1mcnkkj","1e1yx3e-7poc7o","yyizur-1260nbp","s1rs57-k8hbj9"]],
["Geometry · Explanations",["1eppz3m-ancr78","vfps1x-1kjqhu7","1lj8gil-lkopwj","1lc2lei-414ovw"]],
["Data analysis",["4ixhhn-h23z2x","6sk63o-1o9o8e2","sn0j8e-1e1v704","11jhqyy-9m75n8"],"1hdj6u5-1i22sp7"],
["Data analysis · Answers",["tg2lic-14zy3z6","1s90hc5-fnw13","19cldm0-sbozym","r73pnp-1gh282n"]],
["Data analysis · Explanations",["1eppzcx-ancsb3","ghit0j-1c3526l","3y7f1l-24xudf","1qe89yh-c3ozib"]],
["Mixed practice",["hdi36k-441apy","hfxe15-10pqzf3","125tcm4-1i1acai","nhv504-18q32au"]],
["Mixed 1",["8y3usy-8inndg","k79xxu-7lum6w"],"1vii36b-1x0wwkd"],
["Mixed 1 · Answers",["y37f6w-m5k6g2","18mhye9-5stlz7","nyogxg-145t0ce","19cnakl-sfpjvj"]],
["Mixed 1 · Explanations",["1eppz9o-ancrwq","aq0725-smhlov","1i9zt5o-hb05bi","1cr3auh-1i4w3gn"]],
["Mixed 2",["43f7lf-qgcpvp"],"1912l1b-d48soh"],
["Mixed 2 · Answers",["59ky4p-1o21ml3","o1ebz4-otcgh6","12322wa-zcdnfc","15fqpzn-ghw81p"]],
["Mixed 2 · Explanations",["1eppzet-ancso3","4l8wft-1dfmu8n","9x80kn-1npgwnp","16cp735-hp9lzz"]],
["Mixed 3",["1y9umd0-18e1sdy"],"8ujm3v-9w5cmp"],
["Mixed 3 · Answers",["sbp17v-1z04ff1","151komn-1oef85x","1l6osap-lwxqkr","bxbhsu-1ds7ms0"]],
["Mixed 3 · Explanations",["1eppzfu-ancsrw","1qbiakl-8mw8nr","zpv49l-1j07gfj","6f06yg-1m9rwx2"]],
["Appendix A · Math review",["1ep4r6x-1pgof0v","14m7xm7-1ys3ylp","vc0ma1-xtlisb","oyji6e-1pfqhm0"]],
["Appendix B · Conventions",["vkpx39-1ucnaf3","1jrueci-10ude84","1gjhz22-1t69aqg","12wjqe4-4qu8sq"]]]},{"name":"Verbal Reasoning Practice","id":"zix4d4-htc172","parts":[["Overview",["1gygby5-9apa7r","1bteduf-1qavond","q9w6lw-8fyx6e","1zzfly-yv3sjc"]],
["Test content",["1kgzf9e-1x2aqe0","1sy0qdv-18v3spd","m9bl1q-kbbubs","gyeub-156741"]],
["Reading comprehension",["282ny1-jdgp17","roh62m-j8vx0s","1dy8t54-13hybrq","vrmd0d-zpkz8z"]],
["Reading · Easy",["g3guv6-181xxj4","1uaohmk-s8up8e","l2wvfl-3uryeb","hxho1u-1v16rnc"],"62jyxs-1elowl2"],
["Reading · Medium",["1glj9wv-1vkkao5","16vmsbq-bmlq10","15ciqfl-1881m8f","u6vabc-1uyakqy"],"1q3p8hw-ifvx5a"],
["Reading · Hard",["4hzkml-798qm3","4z5smv-15zja9d","4tym7n-1kidre5","6xs7ze-x6jnfg"],"5zf9y4-u2gbxa"],
["Reading · Answers",["ciih68-l0wdj2","d0qn11-29khdr","127i561-15ar59j","1b1scp5-w7wy13"]],
["Reading · Explanations",["1xg3ybo-aee6tm","15s314t-17y4bw3","c0x9ag-qazxsi","19hzxa9-qt6chn"]],
["Text completion",["au1dms-n0wlgu","15rkn73-jyhfih","msxry7-1u1ik9t","sidhg0-17m6v2a"]],
["Completion · Easy",["9w7gf8-xh17z2","okdzmp-1xx2dv3","il166g-10emiti","18g00ya-18ccxp0"],"1f7vhb4-fcfwiy"],
["Completion · Medium",["rqtojf-19o4iat","15gm3tg-20f8zq","1duuu9v-1cauo5","19f2uxb-1towoop"],"1bzyonp-ax7v8z"],
["Completion · Hard",["1euck33-90p8gt","17l785o-19ryaru","11qayq7-g356ul","1jhd4ny-1lsq2qc"],"723d70-1llexye"],
["Completion · Answers",["ciih66-l0wdj0","1xefmd-lwmbpj","neocu7-anidv5","1svb3un-iozwr5"]],
["Completion · Explanations",["5tdoij-1yd8tkp","d0mvio-1i0lfs6"]],
["Sentence equivalence",["1td94il-k8flen","2v6pa9-3p1pqz","16gbfbs-1upmk6e","u3sha6-11i3c60"]],
["Equivalence · Easy",["kolcfc-bcitje","bi66uy-143lh7c","1yldpam-1ewytr8","i8oj5x-138fa3n"],"4pfmi4-69e3oi"],
["Equivalence · Medium",["1rb2n4g-fz4a7y","1wnqwtq-5h21e4","c2il58-1rzfelm","1py2jra-zthx70"],"1ql9n99-5hmbf3"],
["Equivalence · Hard",["kpoxm2-l374q4","bi607i-143i64o","16g8fcw-162z2te","110fmy5-1icy6pb"],"t2j6b3-18tuy11"],
["Equivalence · Answers",["ciih64-l0wdiy","cmnvtx-137ehq3","17p5365-axes6r","186q6b0-3r3v5q"]],
["Equivalence · Explanations",["1ewuj06-16w4kt0","u7e39c-y7b04q","4ga93s-3y9uia","1gyd6hp-eii3cv"]],
["Mixed practice",["ihe9x9-8xoczf","u1e407-1hzcst","1escl76-10in6h0","1jmt14d-1r836dv"]],
["Mixed 1",["kjdrcj-k73nup","11bmlkz-ptwigh","18cvljv-192dqpd","wkl1cl-1714iav"],"txw8m-1dtd59g"],
["Mixed 1 · Answers",["1d7jexo-17rerqm","19rb5wb-1rrx9hp","1lcpwuj-txef5d","bgh87b-1y3ox8t"]],
["Mixed 1 · Explanations",["iup8a5-9td5lz"]],
["Mixed 2",["fop450-124sqcy","x3xssx-50squz","1gojl4l-1ymxj6f","9mzri2-3r1r5k"],"1shphdx-4wljr"],
["Mixed 2 · Answers",["1d7k1x7-17sqydl","ux1mmr-1i0f915","sq6ijo-g42u8y","1pscf18-m20vm"]],
["Mixed 2 · Explanations",["1nzp9gu-grr9l4"]],
["Mixed 3",["au0gxh-1k2hsv7","oy2swi-1oh83vk","14ahfih-203z6j","1k7t2bb-46yuo9"],"a1qj1y-1oifdfg"],
["Mixed 3 · Answers",["1d7kowq-17u350k","13qawn-wg7ko5","naoj3i-1mfd6ho","11rwweq-1x23qhk"]],
["Mixed 3 · Explanations",["u3l8of-nq5dk9"]],
["Analytical writing",["1n5l92k-qxht3i","6wem07-15a3551","1j1yw1q-t0z638","3n6emh-dtnuon"]]]}]
const etsPublisherFiles=new WeakSet()
const sharedGuideIds=/* ETS_LINKS */[]
function sharedGuideRows(){
 if(!remote||remote.blocked)return []
 return sharedGuideIds.flatMap((id,i)=>id&&safe(id)?[make(GRE,id,etsBooks[i].name+'.pdf','GRE/ETS Official Guides','PDF')]:[])
}
const etsSourceTags=["ueqhib-j3rugd","1r424tw-1rpja7u","1kds8y3-17lc62t","1bt4z2x-1wrmy0b","1ajcrip-39zfnz"]
function etsBook(r){
 if(r[0]!=='GRE'||r[4]!=='PDF')return
 const idx=etsSourceTags.indexOf(fileTag(r[1]))
 return idx<0?etsBooks.find(b=>b.id===fileTag(fileNameKey(r[2]))):etsBooks[idx]
}
function etsShelf(){
 if(mode!=='GRE')return ''
 const list=rows(),items=[0,2,1,3,4].map(i=>{
  const b=etsBooks[i],matches=list.filter(x=>etsBook(x)===b)
  const r=matches.find(x=>cached(x[1]))||matches.find(x=>files.has(x[1])||memberFiles.has(x[1]))||matches[0]
  const count=r?b.parts.filter((_,j)=>get('mark:ets.'+r[1]+'.'+j)).length:0
  const caption=r?count+' / '+b.parts.length+' sections'+(cached(r[1])?' · Offline':pos(r[1]).at?' · Page '+pos(r[1]).at:''):isAdmin?'Select original PDF':remote?.blocked?'Library access blocked':!navigator.onLine?'Connect once to download':!remote?'Checking library…':'Guide not found'
  const attr=r?'data-pt="open:'+e(r[1])+'"':isAdmin?'data-pt="etspick:'+i+'"':'disabled'
  return '<button type="button" '+attr+' style="display:flex;align-items:center;text-align:left;gap:12px;white-space:normal;width:100%;border:1px solid var(--line);border-radius:12px;padding:13px;background:var(--soft);color:var(--fg)"><span style="flex:1;min-width:0">'+e(b.name)+note(caption)+'</span><span aria-hidden="true">'+(r?'›':isAdmin?'+':'')+'</span></button>'
 }).join('')
 return panel(line('<h2>ETS Official Guides</h2>'+action('reloadlist','Refresh','outline'))+'<div id="etsList" style="display:grid;gap:8px;margin-top:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr))">'+items+'</div>')
}
function etsRead(s){
 const result={}
 let prev=0
 for(const m of s.replace(/\s/g,'').matchAll(/(\d*)\.Choice([A-I]):|Choice([A-I]):/g)){
  if(m[2]){
   const n=[1,2,3,4,5,6].map(x=>prev+x).find(x=>m[1].endsWith(String(x)))
   if(!n)return null
   prev=n;result[n]=m[2]
  }else if(prev)result[prev]+=m[3]
 }
 return result
}
function etsKey(text,signature){
 const clean=text.replace(/\s/g,'')
 for(const start of clean.matchAll(/1\.Choice[A-I]:/g)){
  const block=clean.slice(start.index).split(/(?:PRACTICE)?SET\d[:.]|AnswersandExplanations/i)[0]
  const answers=etsRead(block)
  if(answers&&fileTag(JSON.stringify(answers))===signature)return answers
 }
}
function etsScan(raw,lookup,pages,n){
 const s=raw.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'')
 for(let k=0;k+24<=s.length;k++){
  const idx=lookup.get(fileTag(s.slice(k,k+24)))
  if(idx!==undefined&&!pages[idx])pages[idx]=n
 }
}
function etsLines(items){
 const lines=[]
 let y,buf=''
 for(const t of items){
  if(!t.str)continue
  const h=t.transform[5]
  if(buf&&Math.abs(h-y)>Math.max(3,t.height*.55)){lines.push(buf);buf=''}
  y=h;buf+=t.str+' '
  if(t.hasEOL){lines.push(buf);buf=''}
 }
 if(buf)lines.push(buf)
 return lines.map(l=>l.trim()).filter(Boolean)
}
function etsReader(book,r,doc,el,serial,go,publisher){
 const alive=()=>session===serial&&P.owner===owner
 const root=document.createElement('section'),sheet=el.querySelector('.sheet2')
 root.innerHTML='<div class="bar2"><select style="min-width:0;flex:1;width:100%" aria-label="Guide contents"></select><button type="button">Original PDF</button></div>'+
 '<small role="status"></small><article tabindex="0" style="font:1.08rem/1.7 Georgia,serif;max-height:55vh;overflow:auto;overflow-wrap:anywhere;padding:0 1em;max-width:68ch;margin:auto"></article>'+
 '<div class="bar2"><button>Mark section read</button><button>Next section</button><button>Quick quiz</button><button>Answer key</button></div><div class="etsQuiz"></div>'
 el.prepend(root)
 const select=root.querySelector('select'),status=root.querySelector('small'),article=root.querySelector('article'),quiz=root.querySelector('.etsQuiz')
 const [toggle,done,next,start,answer]=root.querySelectorAll('button')
 const parts=book.parts,lookup=new Map(),cache='ets-index-2.'+book.id+'.'+doc.fingerprints?.[0]
 const prefix=r[1]+'.',marked=i=>get('mark:ets.'+prefix+i)
 let pages=parts.map(()=>0),reading=true,current=0,focus=-1,version=0,building=true,attempt=0
 parts.forEach((p,i)=>p[1].forEach(h=>lookup.set(h,i)))
 async function lines(n){
  const p=await doc.getPage(n)
  return etsLines((await p.getTextContent()).items)
 }
 function show(){
  article.hidden=!reading;sheet.hidden=reading
  sheet.style.display=reading?'none':''
  toggle.textContent=reading?'Original PDF':'Read text'
  for(const id of ['in2','out2','hi2'])d(id).hidden=reading
 }
 toggle.onclick=()=>{reading=!reading;show()}
 function keyIndex(i){
  return parts.findIndex(([label],j)=>j>i&&/answers|answer key/i.test(label))
 }
 function updateControls(){
  let i=-1
  pages.forEach((p,j)=>{if(p&&p<=current&&(i<0||p>=pages[i]))i=j})
  if(focus<0||pages[focus]!==current)focus=i
  const options=[new Option('Contents · first page','-1')]
  parts.forEach(([title,,sig],j)=>{
   const score=sig&&get('note:ets.'+prefix+j)?.score
   const opt=new Option((marked(j)?'✓ ':'')+title+(sig?' · Quiz':'')+(score?' '+score:'')+(pages[j]?' · p. '+pages[j]:' …'),String(j))
   opt.disabled=!pages[j];options.push(opt)
  })
  select.replaceChildren(...options);select.value=String(focus)
  done.disabled=focus<0;done.textContent=focus>=0&&marked(focus)?'Undo read':'Mark section read'
  next.disabled=!pages.some((p,j)=>p&&j>focus)
  const k=keyIndex(focus)
  start.hidden=!parts[focus]?.[2];start.disabled=!pages[k]
  answer.hidden=focus<0||k<0||!pages[k]||(!parts[focus][2]&&!/exercises|mixed set|practice test/i.test(parts[focus][0]))
  status.textContent=(building?'Finding sections… ':'')+pages.filter(Boolean).length+' / '+parts.length+' located. Check formulas and figures in Original PDF.'
 }
 function move(i){
  focus=i;go(pages[i]||1)
 }
 select.onchange=()=>move(Number(select.value))
 next.onclick=()=>move(pages.findIndex((p,j)=>p&&j>focus))
 done.onclick=()=>{if(alive()&&focus>=0){put('mark:ets.'+prefix+focus,!marked(focus));updateControls()}}
 answer.onclick=()=>move(keyIndex(focus))
 async function index(){
  if(publisher&&book===etsBooks[1]&&doc.numPages===198){
   // ETS 2024 has a cover before numbered page 1.
   pages=[3,7,11,14,16,20,21,28,32,36,40,43,48,51,53,54,61,72,80,86,92,95,96,102,106,112,115,123,125,139,149,157,164,180,185,194].map(n=>n+1)
   building=false;updateControls();return
  }
  if(doc.fingerprints?.[0])try{
   const saved=JSON.parse(localStorage.getItem(cache))
   if(Array.isArray(saved)&&saved.length===parts.length&&saved.every(n=>Number.isInteger(n)&&n>=0&&n<=doc.numPages)){
    pages=saved;building=false;updateControls();return
   }
  }catch{}
  let failed=false
  for(let n=1;n<=doc.numPages&&alive();n++){
   try{etsScan((await lines(n)).join(' '),lookup,pages,n)}catch{failed=true}
   if(n%8===0){if(document.activeElement!==select)updateControls();await new Promise(resolve=>setTimeout(resolve,12))}
   if(pages.every(Boolean))break
  }
  if(!alive())return
  building=false;updateControls()
  if(!failed&&doc.fingerprints?.[0])try{localStorage.setItem(cache,JSON.stringify(pages))}catch{}
 }
 start.onclick=async()=>{
  const i=focus,seq=++attempt,k=keyIndex(i),base=pages[k]
  if(!base)return
  quiz.textContent='Checking the answer key…'
  let raw='',map
  try{
   for(let n=Math.max(1,base-1);n<=Math.min(doc.numPages,base+6);n++){
    raw+=' '+(await lines(n)).join(' ')
    if(!alive()||seq!==attempt)return
    map=etsKey(raw,parts[i][2])
    if(map)break
   }
  }catch{}
  if(!alive()||seq!==attempt)return
  if(!map){quiz.textContent='Could not verify this set. Use the answer sheet and the original key.';return}
  const key='note:ets.'+prefix+i,record={...get(key)},draft={...record.draft}
  const nums=Object.keys(map)
  quiz.innerHTML='<h3>'+e(parts[i][0])+'</h3><p>Use the numbers in the book. Enter letters together for multiple choices. Only verified letter answers count. Check other items on the answer sheet.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(76px,1fr));gap:8px"></div><p role="status"></p><div class="bar2"><button>Grade</button><button>Questions</button><button>Review key</button><button>Close quiz</button></div>'
  const result=quiz.querySelector('[role=status]'),grid=quiz.querySelector('div')
  for(const n of nums){
   const label=document.createElement('label'),input=document.createElement('input')
   label.textContent='Q'+n;input.value=draft[n]||'';input.style.boxSizing='border-box';label.style.minWidth='0';input.maxLength=9;input.autocomplete='off'
   input.oninput=()=>{
    input.value=input.value.toUpperCase().replace(/[^A-I]/g,'')
    draft[n]=input.value;result.textContent=''
    if(alive())put(key,{draft:{...draft},score:record.score||''})
   }
   label.append(input);grid.append(label)
  }
  const [grade,questions,review,close]=quiz.querySelectorAll('button')
  grade.onclick=()=>{
   if(!alive())return
   const missed=nums.filter(n=>[...(draft[n]||'')].sort().join('')!==[...map[n]].sort().join(''))
   record.score=(nums.length-missed.length)+'/'+nums.length
   result.textContent=record.score+(missed.length?' · Review questions '+missed.join(', '):' · All correct')
   put(key,{draft:{...draft},score:record.score});updateControls()
  }
  questions.onclick=()=>move(i);review.onclick=()=>move(k)
  close.onclick=()=>{attempt++;quiz.replaceChildren()}
  quiz.scrollIntoView({block:'nearest'})
 }
 show();index().catch(()=>{building=false;updateControls()})
 return async n=>{
  current=n;const token=++version;updateControls()
  article.textContent='Reading…'
  let chunks=[]
  try{chunks=await lines(n)}catch{}
  if(!alive()||token!==version)return
  if(!chunks.length){article.textContent='No readable text here. See the original page.';reading=false;show();return}
  article.replaceChildren()
  let paragraph
  for(const line of chunks){
   if(!paragraph||/^(?:\d+[.)]|[A-I][.)]|\(?[A-I]\)|SET |Example |Exercise |Question |[A-Z ]{6,}$)/.test(line)||/[.!?]$/.test(paragraph.textContent)){
    paragraph=document.createElement('p');article.append(paragraph)
   }
   paragraph.append((paragraph.textContent?' ':'')+line)
  }
  article.scrollTop=0
 }
}
function libraryView(){
 if(group2&&!rows().some(r=>r[0]===mode&&r[3].split('/')[0]===group2))group2=''
 const list=subset4(rows()).filter(r=>r[0]===mode),folders=[...new Set(list.map(r=>r[3]))].sort()
 if(!folders.includes(folder))folder=''
 const publicFolders=publicDriveViewer(remote?.roots,mode==='GRE'?2:3)
 return `${line('<h1>'+mode+' library</h1>'+link('Continue course →','#'+mode+'/course','tint'))}

 ${publicFolders}
 ${panel(collectionPanel()+`<div class="filters2"><input type="search" autocomplete="off" id="search2" value="${e(q)}" aria-label="Search library" placeholder="Search titles and folders"><select id="type2" aria-label="Format">${options(['All',...(mode==='GRE'?['Official ETS']:[]),'PDF','Audio','Video','Offline','Reviewed'],filter)}</select><select id="folder2" aria-label="Folder"><option value="">All folders</option>${folders.map(f=>`<option value="${e(f)}" ${folder===f?'selected':''}>${e(f)}</option>`).join('')}</select></div><div id="list2">${results()}</div>`)}
 ${controls()}
`
}
function filterList(){if(d('list2'))d('list2').innerHTML=results()}
document.addEventListener('input',ev=>{let el=ev.target
 if(['search2','type2','folder2'].includes(el.id)){q=d('search2').value;folder=d('folder2').value;filter=d('type2').value;limit=20;filterList()}
})
function kind(mime,name){
 if(mime==='application/pdf'||/\.pdf$/i.test(name))return 'PDF'
 if(mime.startsWith('audio/')||/\.(mp3|wav|m4a|ogg|flac)$/i.test(name))return 'Audio'
 if(mime.startsWith('video/')||/\.(mp4|mkv|mov|webm|m4v)$/i.test(name))return 'Video'
}
function make(ex,id,name,path,type){let r=[ex,id,name.slice(0,350),path.slice(-350),type];return [...r,matchTopics(r)]}
async function pick(isFolder,guide=null){
 const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='application/pdf,audio/*,video/*'
 if(guide){input.multiple=false;input.accept='application/pdf'}
 if(isFolder)input.webkitdirectory=true
 input.onchange=async()=>{
 let first,who=P.owner;group2=''
 for(const file of input.files){
 if(guide&&fileTag(fileNameKey(file.name))!==guide.id)return toast('Select the original file for '+guide.name+'.')
 const k=kind(file.type,file.name);if(!k)continue
 const path=file.webkitRelativePath.split('/').slice(0,-1).join('/'),ex=/ielts/i.test(path+' '+file.name)?IELTS:/gre\b/i.test(path)?GRE:mode
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode([file.name,file.size,file.lastModified].join('|')))
 const id='local_'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
 if(who!==P.owner)return
 first??=id;files.set(id,{row:make(ex,id,file.name,path||'This device',k),file})
 }
 if(!first)return toast('Choose a PDF, audio or video file.')
 q=folder='';filter='All';update()
 if(input.files.length===1)openFile(first);else go(files.get(first).row[0]+'/materials')
 }
 input.click()
}


const authorized=()=>token&&expires>Date.now()
const config=()=>P.read('drive.client')||get('setting:googlePublicClient')||(location.origin==='https://poratech.vercel.app'?'YOUR_CLIENT_ID.apps.googleusercontent.com':'')
const target=()=>P.read('drive.root.'+P.owner)||''
function setup(){if(!isAdmin)return;
 closeFile()
 dialog.innerHTML=`<div class="title2"><h2>Google Drive</h2>${action('exit','Close')}</div>
 <p>Connect your own Google account to read PDFs and stream lectures. PoraTech requests read-only access across Drive. ${collection?'Your four folders are ready. Continue to refresh PrepSwift+, GregMAT+, GRE and IELTS.':'It looks for Pora_Tech and scans its GRE and IELTS folders, or a study folder you select.'}</p>
 <p>Files stay private. File names and paths are stored in this browser. Study positions, annotations and answers sync with your linked study account. Reconnect when Google access expires.</p>
 <details ${config()?'':'open'}><summary>Set up Google access</summary><ol>
 <li>In your Google Cloud project, <a target="_blank" rel="noreferrer" href="https://console.cloud.google.com/apis/library/drive.googleapis.com">enable Drive API</a>.</li>
 <li>In Google Auth Platform configure your audience and include your email as a test user. Allow the drive.readonly scope.</li>
 <li>Create a <a target="_blank" rel="noreferrer" href="https://console.cloud.google.com/auth/clients">Web application client</a> with this JavaScript origin <b>${e(location.origin)}</b>.</li>
 <li>Paste the public client ID below. Never enter a client secret.</li></ol>
 <label>Web client ID<input id="cid2" autocomplete="off" value="${e(config())}" placeholder="…apps.googleusercontent.com"></label></details>
 <label>Optional study folder link<input id="root2" value="${e(target())}" placeholder="${collection?'Add an extra folder':'Auto-detect Pora_Tech'}"></label>
 <div class="bar2">${action('auth',authorized()?'Refresh files':'Continue with Google','primary') }${action('forget','Disconnect Drive')}</div>
 <output id="status2" role="status"></output>`
 dialog.showModal()
 if(navigator.onLine&&!window.google?.accounts&&!d('gis2')){
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.id='gis2';script.async=true;script.onerror=()=>{script.remove();info('Google could not load. Check your network or use device files.')};document.head.append(script)}
}
let version=0
function auth(){if(!isAdmin)return;
 const id=d('cid2').value.trim(),root=d('root2').value.trim()
 if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id))return info('Enter your Google web client ID under Set up Google access.')
 if(root&&!/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/[\w-]{10,150}(?:[?#].*)?$/.test(root))return info('Choose a Google Drive folder link.')
 if(id!==config())token=''
 P.save('drive.client',id);if(P.owner!=='guest'&&id!==get('setting:googlePublicClient'))put('setting:googlePublicClient',id);P.save('drive.root.'+P.owner,root)
 if(authorized())return scan()
 if(!window.google?.accounts?.oauth2)return info('Google sign-in is loading. Retry online.')
 const current=++version,who=P.owner
 const client=google.accounts.oauth2.initTokenClient({client_id:id,scope:'https://www.googleapis.com/auth/drive.readonly',include_granted_scopes:false,
 callback:r=>{if(current!==version||who!==P.owner)return
 if(!r.access_token)return info('Access was not granted.')
 token=r.access_token;expires=Date.now()+(Number(r.expires_in)-30)*1000;scan()},
 error_callback:()=>info('Google sign-in closed. Allow pop-ups and try again.')})
 client.requestAccessToken({prompt:'select_account'})
}
async function drive(path,opts={}){
 if(!authorized())throw Error('Reconnect Google Drive to open this file.')
 const res=await fetch('https://www.googleapis.com/drive/v3/files'+path,{cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+token,...opts}})
 if(!res.ok){if(res.status===401)token='';throw Error(res.status===401?'Reconnect Google Drive.':res.status===403?'Google denied access. Check Drive permissions and API setup.':'Google Drive could not open this file ('+res.status+').')}
 return res
}
async function children(id,query){
 if(id&&!safe(id))throw Error('Invalid folder.')
 let page='',out=[]
 do{
 const params=new URLSearchParams({q:(query||`'${id}' in parents`)+' and trashed=false',fields:'nextPageToken,incompleteSearch,files(id,name,mimeType,shortcutDetails(targetId,targetMimeType))',pageSize:'1000',supportsAllDrives:'true',includeItemsFromAllDrives:'true'})
 if(page)params.set('pageToken',page)
 const data=await (await drive('?'+params)).json()
 if(data.incompleteSearch)throw Error('Google returned an incomplete list. Refresh to retry.')
 out.push(...(data.files||[]));page=data.nextPageToken
 }while(page)
 return out
}
async function scan(){
 if(busy||!authorized())return
 busy=true
 const v=version,who=P.owner
 try{
 info('Finding study folders…')
 if(collection){await scan4(v,who);if(!target()||!authorized())return}
 let root=target().match(/folders\/([\w-]+)/)?.[1]
 if(!root){
 const matches=await children(null,"name='Pora_Tech' and mimeType='application/vnd.google-apps.folder'")
 if(matches.length!==1)throw Error('Paste the link to your Pora_Tech folder and retry.')
 root=matches[0].id
 }
 const roots=await children(root),todo=[],out=[],seen=new Set(),selectedExam=mode
 const add=(item,ex,path)=>{
 const id=item.shortcutDetails?.targetId||item.id,m=item.shortcutDetails?.targetMimeType||item.mimeType
 if(!safe(id)||seen.has(id))return
 seen.add(id)
 if(m==='application/vnd.google-apps.folder')todo.push([id,ex,path?path+'/'+item.name:item.name])
 else if(kind(m,item.name))out.push(make(ex,id,item.name,path,kind(m,item.name)))
 }
 const exams=roots.filter(f=>/^(GRE|IELTS)$/i.test(f.name))
 if(exams.length)exams.forEach(f=>add(f,f.name.toUpperCase(),''))
 else if(target())roots.forEach(f=>add(f,selectedExam,selectedExam))
 else throw Error('No GRE or IELTS folders found. Check your folder link.')
 while(todo.length){
 if(v!==version||P.owner!==who)return
 const batch=todo.splice(0,4)
 const results=await Promise.all(batch.map(([id])=>children(id)))
 results.forEach((list,i)=>list.forEach(f=>add(f,batch[i][1],batch[i][2])))
 if(d('status2'))info('Found '+out.length+' files…')
 }
 if(!out.length)throw Error('No media files found. Saved files are unchanged.')
 if(v!==version||P.owner!==who)return
 await store2('catalog','drive',out);library=out;filter='All';folder=q=''
 info('Connected · '+out.length+' files. Refreshes every 15 minutes while open and authorized.')
 update()
 }catch(err){if(v===version)info(err.message)}finally{busy=false}
}
setInterval(()=>{if(!document.hidden&&navigator.onLine&&authorized()&&!remote?.connected)scan()},900000)
addEventListener('online',()=>{if(authorized()&&!remote?.connected)scan()})
async function forget(){
 if(authorized())window.google?.accounts?.oauth2.revoke(token,()=>{})
 version++;token='';expires=0;library=[]
 await store2('catalog','drive',null)
 info('Native Drive disconnected. Your offline files and earlier sync connection are unchanged.')
}
const streams=new Map()
navigator.serviceWorker?.addEventListener('message',async ev=>{
 if(ev.data?.op!=='pora-range'||!ev.ports[0])return
 const id=streams.get(ev.data.key),port=ev.ports[0]
 if(!id||!authorized()&&!memberFiles.has(id))return port.postMessage({error:true})
 try{
 const r=memberFiles.has(id)?await callLibrary('media',{id,range:ev.data.range}):await drive('/'+id+'?alt=media&supportsAllDrives=true',{Range:ev.data.range})
 if(r.status!==206){await r.body.cancel();throw Error('Streaming unavailable.')}
 const bytes=await r.arrayBuffer()
 port.postMessage({bytes},[bytes])
 }catch{port.postMessage({error:true});info('Playback interrupted. Check your connection and reconnect Drive.')}
})
async function source(r,download=false){
 const id=r[1]
 if(files.has(id))return files.get(id).file
 if(cached(id)){const copy=await store2('files',id);if(copy)return copy}
 if(sharedGuideIds.includes(id)&&!remote?.blocked){
  const res=await callLibrary('media',{id,guide:true})
  const blob=await res.blob()
  if(res.headers.get('X-Guide-Edition')==='ets-2024')etsPublisherFiles.add(blob)
  if(await blob.slice(0,5).text()!=='%PDF-')throw Error('Drive did not return a PDF.')
  return blob
 }
 if(memberFiles.has(id)){
 const x=memberFiles.get(id)
 if(!download&&x[5]&&/^(video|audio)\/[\w.+-]+$/.test(x[4])&&navigator.serviceWorker?.controller){
 const k=crypto.randomUUID();streams.set(k,id);return '/__pora_stream/'+k+'/'+x[5]+'/'+x[4]}
 return (await callLibrary('media',{id})).blob()
 }
 if(id.startsWith('local_'))throw Error('Select the file on your device again.')
 if(!authorized())throw Error('Connect Google Drive for offline saving and native playback.')
 if(!download&&r[4]!=='PDF'&&navigator.serviceWorker?.controller){
 const meta=await (await drive('/'+id+'?fields=size,mimeType&supportsAllDrives=true')).json()
 if(meta.size&&/^(video|audio)\/[\w.+-]+$/.test(meta.mimeType)){
 const k=crypto.randomUUID();streams.set(k,id)
 return '/__pora_stream/'+k+'/'+meta.size+'/'+meta.mimeType
 }
 }
 const res=await drive('/'+id+'?alt=media&supportsAllDrives=true')
 return res.blob()
}
function closeFile(){
 session++;trackVersion++;trackClose();trackClose=()=>{}
 for(const f of cleanup.splice(0))try{f()}catch{}
 streams.clear();activeFile=null
 if(dialog.open)dialog.close()
 dialog.replaceChildren()
}
dialog.oncancel=ev=>{ev.preventDefault();closeFile();update()}
addEventListener('hashchange',()=>{if(dialog.open)closeFile()})
const bookKey=r=>pickCode(r)===974||r[4]==='Audio'&&pickCode(r)!==undefined?'19':(r[3]+'/'+r[2]).match(/cambridge\s*(?:ielts)?\s*0?(\d{1,2})\b/i)?.[1]
const cacheBtn=r=>action('save:'+r[1],cached(r[1])?'Saved offline':'Save offline','tint')
async function saveFile2(id){
 const r=rows().find(r=>r[1]===id),who=P.owner
 if(!r||cached(id))return
 info('Saving '+r[2]+'…')
 const data=await source(r,true)
 if(!data.size||P.owner!==who)throw Error('Could not save this file.')
 if(r[4]==='PDF'){
 const engine=await Promise.all(['/chapter2/v1/pdf.min.mjs','/chapter2/v1/pdf.worker.min.mjs'].map(u=>fetch(u)))
 if(engine.some(x=>!x.ok))throw Error('Open this PDF online first to install its reader.')
 }
 const est=await navigator.storage?.estimate()
 if(est&&est.quota-est.usage<data.size*1.15)throw Error('Not enough storage. Your existing downloads are untouched.')
 const base=await openDB()
 if(P.owner!==who)return
 const next=await new Promise((yes,no)=>{
 const tx=base.transaction(['meta','files'],'readwrite'),idx=tx.objectStore('meta'),saved=tx.objectStore('files')
 let list
 const query=idx.get(who+'|saved')
 query.onsuccess=()=>{
 list=[...(query.result||[]).filter(x=>x[1]!==id),r]
 const k=who+'|'+id
 saved.put(data,k)
 const verify=saved.get(k)
 verify.onsuccess=()=>{if(verify.result?.size!==data.size)tx.abort();else idx.put(list,who+'|saved')}
 }
 tx.oncomplete=()=>yes(list);tx.onabort=()=>no(Error('Not saved. Check storage and retry. Existing files are unchanged.'))
 })
 if(P.owner!==who)return
 disk=next
 info('Saved offline on this device.')
 for(const b of dialog.querySelectorAll('[data-pt]'))if(b.dataset.pt==='save:'+id)b.textContent='Saved offline'
}


let jump=()=>{},readAt=()=>0,trackClose=()=>{}
function saveAt(r,at,total){
 if(!Number.isFinite(at)||P.owner!==owner)return
 put('note:pos.'+r[1],{at:Math.round(at),total:Math.round(total)||0,ts:Date.now()})
}
async function mountMedia(r,el,serial,secondary=false){
 const ver=trackVersion,src=await source(r)
 if(serial!==session||secondary&&ver!==trackVersion)return
 const media=document.createElement(r[4]==='Audio'?'audio':'video')
 media.controls=true;media.playsInline=true;media.preload='metadata'
 const url=typeof src==='string'?src:URL.createObjectURL(src)
 let last=0,from=null,to=null,ready=false
 const save=()=>{if(ready)saveAt(r,media.currentTime,media.duration)}
 media.onloadedmetadata=()=>{ready=true;let t=pos(r[1]).at;if(t>0&&t<media.duration-1)media.currentTime=t}
 media.ontimeupdate=()=>{if(to&&media.currentTime>=to)media.currentTime=from;if(!media.paused&&Date.now()-last>10000){last=Date.now();save()}}
 media.onpause=save;media.onended=()=>{save();put('mark:resource.'+r[1],true);if(r===activeFile||d('track2')?.value===r[1]&&d('done2')?.dataset?.audio===r[1])d('done2').checked=true}
 media.onerror=()=>info('Playback unavailable. Check Google access or open a supported MP4 or audio file.')
 media.src=url
 el.innerHTML=`<div class="bar2"><button class="back2">−10s</button><button class="next2">+10s</button><select aria-label="Playback speed">${[.5,.75,1,1.25,1.5,1.75,2].map(n=>`<option value="${n}" ${n===1?'selected':''}>${n}×</option>`).join('')}</select><button class="ab2">Set A</button>${secondary?cacheBtn(r):''}</div>`
 el.prepend(media)
 el.querySelector('.back2').onclick=()=>media.currentTime=Math.max(0,media.currentTime-10)
 el.querySelector('.next2').onclick=()=>media.currentTime+=10
 el.querySelector('select').onchange=ev=>media.playbackRate=Number(ev.target.value)
 el.querySelector('.ab2').onclick=ev=>{
 if(to){from=to=null;ev.target.textContent='Set A'}
 else if(from===null){from=media.currentTime;ev.target.textContent='Set B'}
 else if(media.currentTime>from){to=media.currentTime;media.currentTime=from;ev.target.textContent='Clear loop'}
 else info('Choose an end after the start point.')}
 const finish=()=>{save();ready=false;media.onerror=null;media.pause();media.removeAttribute('src');media.load();if(typeof src!=='string')URL.revokeObjectURL(url)}
 if(secondary)trackClose=finish
 else{readAt=()=>Math.floor(media.currentTime);jump=t=>media.currentTime=t;cleanup.push(finish)}
}
async function mountBook(r,el,serial,target=null){
 const [pdf,blob]=await Promise.all([import('/chapter2/v1/pdf.min.mjs'),source(r)])
 if(serial!==session)return
 pdf.GlobalWorkerOptions.workerSrc='/chapter2/v1/pdf.worker.min.mjs'
 const job=pdf.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false})
 cleanup.push(()=>job.destroy())
 const doc=await job.promise
 if(serial!==session)return
 const positionKey=target?r[1]+'.'+target.skill+'.'+target.test+'.'+target.part:r[1]
 let page=pos(positionKey).at,zoom=1,drawId=0
 if(!page&&target){
  page=await locateExercise(doc,target,()=>serial===session).catch(()=>0)
  if(serial!==session)return
  if(!page)info('Could not locate the exercise automatically. Use the test and section shown above.')
 }
 page=page||pos(r[1]).at||1
 el.innerHTML=`<div class="bar2"><button id="prev2">Prev</button><input type="number" id="pg2" aria-label="Page" min="1" max="${doc.numPages}"> / ${doc.numPages}<button id="next2">Next</button><button id="out2" aria-label="Zoom out">−</button><button id="in2" aria-label="Zoom in">+</button><button id="hi2">Highlight</button></div><div class="sheet2"><canvas></canvas></div>`
 if(sharedGuideIds[1]===r[1]){
  const src=document.createElement('div')
  src.innerHTML='<small>'+(etsPublisherFiles.has(blob)?'ETS 2024 · ':'')+'<a target="_blank" rel="noopener noreferrer" href="https://drive.google.com/file/d/'+r[1]+'/view">Original Drive PDF</a></small>'
  el.append(src)
 }
 const sheet=el.querySelector('.sheet2')
 const guide=etsBook(r),readGuide=guide&&etsReader(guide,r,doc,el,serial,paint,etsPublisherFiles.has(blob))
 async function paint(n){
 const task=++drawId;page=Math.min(doc.numPages,Math.max(1,Math.floor(n)||1));d('pg2').value=page
 const sheetPage=await doc.getPage(page)
 if(serial!==session||task!==drawId)return
 let viewport=sheetPage.getViewport({scale:1}),width=Math.min(2800,Math.max(400,sheet.clientWidth)*zoom*Math.min(2,devicePixelRatio))
 viewport=sheetPage.getViewport({scale:width/viewport.width})
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 canvas.width=viewport.width;canvas.height=viewport.height;canvas.style.width=(zoom*100)+'%'
 await sheetPage.render({canvasContext:ctx,viewport}).promise
 if(task!==drawId||serial!==session)return
 const hlKey='note:hl.'+r[1]+'.'+page,marks=get(hlKey)||[]
 ctx.fillStyle='rgba(255,205,0,.34)'
 for(const y of marks)ctx.fillRect(0,y*canvas.height,canvas.width,canvas.height*.022)
 canvas.onclick=ev=>{
 if(!d('hi2').classList.contains('tint'))return
 const y=Math.round((ev.offsetY/canvas.clientHeight-.011)*1000)/1000
 const near=marks.findIndex(x=>Math.abs(x-y)<.012)
 put(hlKey,near<0?[...marks,y]:marks.filter((_,i)=>i!==near));paint(page)}
 sheet.replaceChildren(canvas);if(readGuide)void readGuide(page);sheet.scrollTop=0;saveAt(target?[r[0],positionKey]:r,page,doc.numPages)
 }
 readAt=()=>page;jump=paint
 d('hi2').onclick=ev=>{ev.target.classList.toggle('tint');info('Tap a line to highlight it. Tap again to remove.')}
 d('prev2').onclick=()=>paint(page-1);d('next2').onclick=()=>paint(page+1)
 d('pg2').onchange=ev=>paint(+ev.target.value)
 d('in2').onclick=()=>{zoom=Math.min(3,zoom+.25);paint(page)}
 d('out2').onclick=()=>{zoom=Math.max(.75,zoom-.25);paint(page)}
 await paint(page)
}
function annotations(r){
 const list=d('marks2')
 list.replaceChildren()
 for(const {v,k} of all('note').filter(x=>x.k.startsWith('note:pin.'+r[1]+'.')&&x.v).sort((a,b)=>a.v.at-b.v.at)){
 const div=document.createElement('div'),b=document.createElement('button'),remove=document.createElement('button')
 b.textContent=(r[4]==='PDF'?'p. '+v.at:clock2(v.at))+' · '+v.text;b.onclick=()=>jump(v.at)
 remove.textContent='×';remove.ariaLabel='Remove note';remove.onclick=()=>{put(k,null);annotations(r)}
 div.append(b,remove);list.append(div)
 }
}
async function openFile(id,fromStep=false){
 const list=rows(),requested=list.find(x=>x[1]===id);if(!requested)return
 closeFile()
 const serial=session
 let r=requested
 const target=fromStep?camTarget(requested,u,stage(u)):null
 const book=r[0]===IELTS&&bookKey(r)
 if(book&&r[4]==='Audio')r=list.find(x=>x[4]==='PDF'&&bookKey(x)===book&&x[0]===IELTS&&(!target||pickCode(x)===974)&&(navigator.onLine||cached(x[1])||files.has(x[1]))&&!/answer|transcript/i.test(x[2]))||r
 const pdf=r[4]==='PDF',tracks=pdf&&r[0]===IELTS&&(!fromStep||requested!==r)?list.filter(x=>x[4]==='Audio'&&(!target||x[1]===requested[1])&&(!book||bookKey(x)===book)).sort((a,b)=>(a[3]+a[2]).localeCompare(b[3]+b[2],'en',{numeric:true})):[]
 const exercise=target?'Test '+target.test+' · '+target.skill+(target.skill==='Reading'?' passage ':' part ')+target.part:''
 activeFile=r;readAt=()=>pdf?1:0;jump=()=>{}
 const rid=r[1],answerKey='note:answers.'+rid
 dialog.innerHTML=`<div class="title2"><h2>${e(r[2])}</h2>${action('exit','Close')}</div>
 ${exercise?'<p class="exerciseName">'+e(exercise)+'</p>':''}
 <div class="workspace2"><div style="min-width:0"><div id="media2">Opening…</div>
 <div class="bar2">${cacheBtn(r)}${action('full','Full screen')}<label><input type="checkbox" id="done2" ${get('mark:resource.'+rid)?'checked':''}> Completed</label></div>
 <output role="status" id="status2"></output>
 ${!isAdmin||rid.startsWith('local_')?'':'<a href="https://drive.google.com/open?id='+e(rid)+'" target="_blank" rel="noopener noreferrer">View original</a>'}
 </div><div class="right2">
 ${tracks.length?`<label>Listening track<select id="track2"><option value="">Choose a track</option>${tracks.map(t=>`<option value="${e(t[1])}">${e(t[2]+' · '+t[3])}</option>`).join('')}</select></label><div id="player2"></div>`:''}
 <label>Notes<textarea rows="3" maxlength="3000" id="memo2" placeholder="Add a note or leave blank to bookmark"></textarea></label>
 ${'<button id="pin4" data-pt="pin" class="tint">Save note or bookmark</button>'}<div id="marks2"></div>
 <details ${pdf?'open':''}><summary>Answer sheet</summary><label>Test or section<input id="test2" maxlength="40" placeholder="Test 1"></label><textarea rows="6" id="answers2" aria-label="Answers" placeholder="1. …" maxlength="12000"></textarea><small id="count2"></small></details>
 </div></div>`
 dialog.showModal()
 const doneId=target&&requested!==r?requested[1]:rid
 d('done2').dataset.audio=target&&requested!==r?requested[1]:''
 const doneKey=fromStep&&requested[4]==='PDF'?'mark:lessonpdf.'+u+'.'+stage(u)+'.'+doneId:'mark:resource.'+doneId
 d('done2').checked=!!get(doneKey)
 d('done2').onchange=ev=>put(doneKey,ev.target.checked)
 annotations(r)
 const test=d('test2'),answers=d('answers2');test.value=exercise||get('setting:lastSheet.'+rid)||''
 const answerId=()=>answerKey+'.'+Array.from(new TextEncoder().encode(test.value.trim())).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,80)
 function count(){d('count2').textContent=(answers.value.trim().match(/\S+/g)||[]).length+' words · Autosave'}
 test.oninput=ev=>{if(ev)put('setting:lastSheet.'+rid,test.value);answers.value=get(answerId())||'';count()};test.oninput()
 answers.oninput=()=>{put(answerId(),answers.value);count()}
 let toggle=0
 if(tracks.length){
 const pick=d('track2')
 pick.onchange=async()=>{
 trackVersion++;const seq=++toggle
 trackClose();trackClose=()=>{};d('player2').replaceChildren()
 const track=tracks.find(t=>t[1]===pick.value);if(!track)return
 if(!target)put('setting:track.'+rid,track[1])
 try{if(!preview4(track,d('player2')))await mountMedia(track,d('player2'),serial,true)}catch(err){if(seq===toggle&&serial===session)info(err.message)}}
 pick.value=requested!==r?requested[1]:get('setting:track.'+rid)||tracks[0][1]
 if(pick.value&&(requested!==r||authorized()||memberFiles.has(pick.value)||cached(pick.value)||files.has(pick.value)))pick.onchange();else pick.value=''
 }
 try{
 if(preview4(r,d('media2'))){d('pin4').textContent='Save note';readAt=()=>0}
 else if(pdf)await mountBook(r,d('media2'),serial,target)
 else if(['Audio','Video'].includes(r[4]))await mountMedia(r,d('media2'),serial)
 else throw Error('Open this file in Google Drive.')
 }catch(err){if(serial===session){if(sharedGuideIds.includes(id)&&!remote?.blocked&&navigator.onLine){
 const frame=document.createElement('iframe')
 frame.src='https://drive.google.com/file/d/'+id+'/preview';frame.title=r[2];frame.allowFullscreen=true
 frame.style.cssText='border:0;width:100%;height:62dvh'
 const link=document.createElement('a');link.href='https://drive.google.com/file/d/'+id+'/view';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open in Google Drive'
 d('media2').replaceChildren(frame,link)
 info('Drive preview · Interactive reading is currently unavailable.')
 }else{d('media2').textContent='This file could not be opened.';info(err.message)}}}
}
document.addEventListener('click',async ev=>{
 const target=ev.target.closest('[data-pt]');if(!target)return
 let [op,id]=target.dataset.pt.split(':')
 try{
 if(op==='etspick'&&isAdmin&&etsBooks[+id])return pick(false,etsBooks[+id])
 if(op==='reloadlist'){if(!navigator.onLine)return info('Connect to refresh your library.');await readLibrary();update();return}
 if(op==='profile'&&!isAdmin&&remote?.key){
  const name=prompt('Display name visible to the library administrator',remote.name||'')
  if(name===null)return
  const r=await callLibrary('profile',{name})
  remote.name=r.name;render(false);toast('Name saved');return
 }
 if(op==='exit'){closeFile();update()}
 if(['persist','block','unblock','label','refreshall','endadmin','unlinkall'].includes(op))return await manage(op,id)
 if(!isAdmin&&['drive','auth','forget','folder','files'].includes(op))return
 if(op==='drive')setup()
 if(op==='auth')auth()
 if(op==='forget')await forget()
 if(op==='files'||op==='folder')pick(op==='folder')
 if(op==='lessonfile')await openFile(id,true)
 if(op==='open')await openFile(id)
 if(op==='source'){group2=labels4[+id]||'';q=folder='';limit=20;filter='All';render(false)}
 if(op==='more'){limit+=30;filterList()}
 if(op==='save'){target.disabled=true;try{await saveFile2(id)}finally{target.disabled=false}}
 if(op==='full'){if(document.fullscreenElement)await document.exitFullscreen();else await dialog.querySelector('.workspace2').requestFullscreen()}
 if(op==='pin'&&activeFile){put('note:pin.'+activeFile[1]+'.'+P.uid(),{at:readAt(),text:d('memo2').value.trim()||'Bookmark'});d('memo2').value='';annotations(activeFile)}
 }catch(err){info(err.message)}
})
addEventListener('pagehide',()=>{for(const m of dialog.querySelectorAll('audio,video'))m.pause()})
return {etsShelf,dashboard,stats,adminView,isOwner:()=>isAdmin,totals,settings,summary,rows,row,library:libraryView,playing:()=>[...dialog.querySelectorAll('audio,video')].some(m=>!m.paused)}
})()

