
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
const publicDrive={rootIndex:null,folderId:'',breadcrumbs:[],files:[],nextPageToken:'',search:'',loading:false,error:'',loaded:false,initialized:false,mode:'',request:0}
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
 const viewer=publicDriveBrowser(mode==='IELTS'?3:2)
 const ready=roots.length===4&&roots.every(safe)
 return panel('<div class="driveHead"><div><span class="eyebrow">ADMIN · PORATECH FILE BROWSER</span><h1>Google Drive</h1><p>Browse, search, and preview public files here.</p></div><span class="driveBadge '+(ready?'':'needsSetup')+'">'+(ready?'Folders configured':'Check folders')+'</span></div>'+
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
  if(started&&!dialog.open&&['admin','home','materials','settings'].includes(view))render(false)
  if(started&&!dialog.open&&['admin','materials'].includes(view)){
   if(remote?.roots?.length===4&&(!publicDrive.initialized||publicDrive.mode!==mode||!remote.roots.includes(publicDrive.folderId))){
    publicDrive.rootIndex=mode==='IELTS'?3:2
    publicDrive.folderId=remote.roots[publicDrive.rootIndex]
    publicDrive.initialized=true;publicDrive.mode=mode;publicDrive.loaded=false
   }
   drawPublicDrive()
   if(remote?.roots?.length===4&&!publicDrive.loaded&&!publicDrive.loading)void loadPublicDrive()
  }
 }catch(err){if(force||['materials','admin','settings'].includes(view))info(err.message)}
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
addEventListener('hashchange',()=>{if(/(materials|admin|settings)$/.test(location.hash)&&Date.now()-lastRead>60000)readLibrary()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastRead>60000)readLibrary()})

const labels4=['PrepSwift+','GregMAT+','GRE','IELTS']
const driveFolderMime='application/vnd.google-apps.folder'
function publicDriveBrowser(defaultIndex){
 if(!Number.isInteger(publicDrive.rootIndex))publicDrive.rootIndex=defaultIndex
 return '<section class="drivePublicLinks" id="publicDriveBrowser" aria-label="Public Drive files"></section>'
}
function drawPublicDriveItems(){
 const host=d('publicDriveItems')
 if(!host)return
 const files=publicDrive.files.filter(file=>file.name.toLowerCase().includes(publicDrive.search.toLowerCase()))
 host.innerHTML=files.map(file=>{
  const isFolder=file.mimeType===driveFolderMime
  const type=isFolder?'Folder':file.mimeType==='application/pdf'?'PDF':file.mimeType.startsWith('audio/')?'Audio':file.mimeType.startsWith('video/')?'Video':'File'
  return '<button type="button" class="driveNativeItem" '+(isFolder?'data-drive-folder':'data-drive-file')+'="'+e(file.id)+'"><span class="driveNativeType">'+type+'</span><span class="driveNativeName">'+e(file.name)+'</span><span aria-hidden="true">›</span></button>'
 }).join('')||'<p class="driveNativeEmpty">'+(publicDrive.search?'No files match your search.':'This folder is empty.')+'</p>'
 const more=d('publicDriveMore')
 if(more)more.hidden=!publicDrive.nextPageToken
}
function drawPublicDrive(){
 const host=d('publicDriveBrowser')
 if(!host)return
 const roots=Array.isArray(remote?.roots)?remote.roots:[]
 if(roots.length!==4||!roots.every(safe)){
  host.innerHTML='<h2>Drive files</h2><p class="driveError">Public Drive folder IDs are missing or invalid. Check PORA_ROOTS in Vercel.</p>'
  return
 }
 const rootButtons=labels4.map((name,i)=>'<button type="button" class="driveRoot '+(publicDrive.rootIndex===i?'active':'')+'" data-drive-root="'+i+'" aria-pressed="'+(publicDrive.rootIndex===i)+'">'+e(name)+'</button>').join('')
 const crumbs=(publicDrive.breadcrumbs.length?publicDrive.breadcrumbs:[{id:roots[publicDrive.rootIndex],name:labels4[publicDrive.rootIndex]}])
 host.innerHTML='<div class="driveNativeHead"><div><h2>Drive files</h2><p>Browse and preview public files without leaving PoraTech.</p></div><button type="button" class="driveRefresh" data-drive-refresh>Refresh</button></div>'+
 '<nav class="driveRoots" aria-label="Drive folders">'+rootButtons+'</nav>'+
 '<nav class="driveCrumbs" aria-label="Current folder">'+crumbs.map((crumb,i)=>'<button type="button" data-drive-crumb="'+e(crumb.id)+'" '+(i===crumbs.length-1?'aria-current="page"':'')+'>'+e(crumb.name)+'</button>').join('<span aria-hidden="true">/</span>')+'</nav>'+
 '<label class="driveSearch">Search this folder<input id="publicDriveSearch" type="search" value="'+e(publicDrive.search)+'" autocomplete="off" placeholder="Search files and folders"></label>'+
 '<p class="driveNativeStatus" id="publicDriveStatus" role="status">'+e(publicDrive.loading?'Loading Drive files…':publicDrive.error)+'</p>'+
 '<div class="driveNativeItems" id="publicDriveItems"></div>'+
 '<button type="button" class="driveRefresh" id="publicDriveMore" data-drive-more hidden>Load more files</button>'
 drawPublicDriveItems()
}
async function loadPublicDrive(rootIndex=publicDrive.rootIndex,folderId=publicDrive.folderId,append=false){
 const roots=Array.isArray(remote?.roots)?remote.roots:[]
 if(!Number.isInteger(rootIndex)||!safe(roots[rootIndex]))return
 const root=roots[rootIndex],folderToLoad=folderId||root,request=++publicDrive.request
 publicDrive.rootIndex=rootIndex;publicDrive.folderId=folderToLoad;publicDrive.error='';publicDrive.loading=true
 if(!append){publicDrive.files=[];publicDrive.nextPageToken='';publicDrive.breadcrumbs=[{id:root,name:labels4[rootIndex]}];publicDrive.loaded=false}
 drawPublicDrive()
 const status=d('publicDriveStatus')
 if(status)status.textContent='Loading Drive files…'
 try{
  const body={op:'browse',root:rootIndex,folder:folderToLoad,...(append&&publicDrive.nextPageToken?{pageToken:publicDrive.nextPageToken}:{})}
  const response=await fetch('/api/library',{method:'POST',headers:{'Content-Type':'application/json','X-Pora':'1'},cache:'no-store',body:JSON.stringify(body)})
  const result=await response.json().catch(()=>({}))
  if(!response.ok)throw Error(result.error||'Drive files could not be loaded.')
  if(request!==publicDrive.request)return
  publicDrive.files=append?publicDrive.files.concat(result.files||[]):(result.files||[])
  publicDrive.breadcrumbs=result.breadcrumbs||publicDrive.breadcrumbs
  publicDrive.nextPageToken=result.nextPageToken||''
  publicDrive.loading=false;publicDrive.loaded=true
  drawPublicDrive()
  const out=d('publicDriveStatus')
  if(out)out.textContent=publicDrive.files.length?publicDrive.files.length+' files':'This folder is empty.'
 }catch(err){
  if(request!==publicDrive.request)return
  publicDrive.loading=false;publicDrive.loaded=false;publicDrive.error=err.message
  drawPublicDrive()
  const out=d('publicDriveStatus')
  if(out)out.textContent=err.message
 }
}
function openPublicDriveFile(id){
 const file=publicDrive.files.find(item=>item.id===id)
 if(!file)return
 closeFile()
 dialog.innerHTML='<div class="title2"><h2>'+e(file.name)+'</h2>'+action('exit','Close')+'</div>'+
 '<div class="driveNativePreview"><iframe src="https://drive.google.com/file/d/'+e(file.id)+'/preview" title="'+e(file.name)+'" allow="autoplay; fullscreen" referrerpolicy="no-referrer"></iframe></div>'+
 '<a class="driveOpen" href="https://drive.google.com/open?id='+e(file.id)+'" target="_blank" rel="noopener noreferrer">Open original in Google Drive</a>'
 dialog.showModal()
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
 if(memberFiles.has(r[1])||!safe(r[1])||r[1].startsWith('local_')||cached(r[1])||authorized()||!navigator.onLine)return false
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
 }catch{toast('Local media storage unavailable')}
}
P.subscribe(init2);queueMicrotask(init2)
function update(){if(started&&view==='lesson'&&!dialog.open)paintMaterials();if(started&&!dialog.open&&!modal.open&&!run&&['home','materials','course'].includes(view)&&!document.activeElement?.matches('textarea,input,select'))render(false)}
function rows(){
 const merged=new Map()
 for(let list of [isAdmin?originalRows():[],isAdmin?library:[],Array.from(files.values(),x=>x.row),disk,isAdmin?collection?.rows||[]:memberRows()])for(let r of list)if(validDriveRow(r))merged.set(r[1],r)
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
function libraryView(){
 if(group2&&!rows().some(r=>r[0]===mode&&r[3].split('/')[0]===group2))group2=''
 const list=subset4(rows()).filter(r=>r[0]===mode),folders=[...new Set(list.map(r=>r[3]))].sort()
 if(!folders.includes(folder))folder=''
 const publicFolders=publicDriveBrowser(mode==='GRE'?2:3)
 return `${line('<h1>'+mode+' library</h1>'+link('Continue course →','#'+mode+'/course','tint'))}
 ${publicFolders}
 ${panel(collectionPanel()+`<div class="filters2"><input type="search" autocomplete="off" id="search2" value="${e(q)}" aria-label="Search library" placeholder="Search titles and folders"><select id="type2" aria-label="Format">${options(['All',...(mode==='GRE'?['Official ETS']:[]),'PDF','Audio','Video','Offline','Reviewed'],filter)}</select><select id="folder2" aria-label="Folder"><option value="">All folders</option>${folders.map(f=>`<option value="${e(f)}" ${folder===f?'selected':''}>${e(f)}</option>`).join('')}</select></div><div id="list2">${results()}</div>`)}
 ${controls()}
`
}
function filterList(){if(d('list2'))d('list2').innerHTML=results()}
document.addEventListener('input',ev=>{let el=ev.target
 if(['search2','type2','folder2'].includes(el.id)){q=d('search2').value;folder=d('folder2').value;filter=d('type2').value;limit=20;filterList()}
 if(el.id==='publicDriveSearch'){publicDrive.search=el.value;drawPublicDriveItems()}
})
document.addEventListener('click',ev=>{
 const root=ev.target.closest('[data-drive-root]')
 if(root){publicDrive.rootIndex=Number(root.dataset.driveRoot);publicDrive.folderId=remote?.roots?.[publicDrive.rootIndex]||'';publicDrive.search='';publicDrive.loaded=false;publicDrive.initialized=true;void loadPublicDrive();return}
 const crumb=ev.target.closest('[data-drive-crumb]')
 if(crumb){publicDrive.search='';void loadPublicDrive(publicDrive.rootIndex,crumb.dataset.driveCrumb);return}
 const folderButton=ev.target.closest('[data-drive-folder]')
 if(folderButton){publicDrive.search='';void loadPublicDrive(publicDrive.rootIndex,folderButton.dataset.driveFolder);return}
 const fileButton=ev.target.closest('[data-drive-file]')
 if(fileButton){openPublicDriveFile(fileButton.dataset.driveFile);return}
 if(ev.target.closest('[data-drive-refresh]')){void loadPublicDrive();return}
 if(ev.target.closest('[data-drive-more]'))void loadPublicDrive(publicDrive.rootIndex,publicDrive.folderId,true)
})
function kind(mime,name){
 if(mime==='application/pdf'||/\.pdf$/i.test(name))return 'PDF'
 if(mime.startsWith('audio/')||/\.(mp3|wav|m4a|ogg|flac)$/i.test(name))return 'Audio'
 if(mime.startsWith('video/')||/\.(mp4|mkv|mov|webm|m4v)$/i.test(name))return 'Video'
}
function make(ex,id,name,path,type){let r=[ex,id,name.slice(0,350),path.slice(-350),type];return [...r,matchTopics(r)]}
async function pick(isFolder){
 const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='application/pdf,audio/*,video/*'
 if(isFolder)input.webkitdirectory=true
 input.onchange=async()=>{
 let first,who=P.owner;group2=''
 for(const file of input.files){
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
 const sheet=el.querySelector('.sheet2')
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
 sheet.replaceChildren(canvas);sheet.scrollTop=0;saveAt(target?[r[0],positionKey]:r,page,doc.numPages)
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
 }catch(err){if(serial===session){d('media2').textContent='This file could not be opened.';info(err.message)}}
}
document.addEventListener('click',async ev=>{
 const target=ev.target.closest('[data-pt]');if(!target)return
 let [op,id]=target.dataset.pt.split(':')
 try{
 if(op==='reloadlist'){await readLibrary();return}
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
return {dashboard,stats,adminView,isOwner:()=>isAdmin,totals,settings,summary,rows,row,library:libraryView,playing:()=>[...dialog.querySelectorAll('audio,video')].some(m=>!m.paused)}
})()

