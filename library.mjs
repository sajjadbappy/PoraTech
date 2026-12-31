import {createHash} from 'node:crypto'
const guideHashes=["132de2eaf00e9eb33b2dac8b82260f3b4595e16883f1726e73f8d5f763afaf51","0b223c2b9d16ae1adb2fff22d775ca3fcdbb6abe921f328dd06b0a3f42354e4d","aab9e54dac0deec9e9de8cce70356c1396f18297315868285432f2086c3e662d","c5153f7290735dd4e56f615988d826549b17b48a1d7a43bdddc9a871de038932","566f817f77fa7f5417dd15d48bcfe23d0204e1c2ec0fb518e8c0c99d70bcd541"]
async function publicGuide(id){
 if(!validDriveId(id)||!guideHashes.includes(createHash('sha256').update(id).digest('hex')))return null
 const key=process.env.GOOGLE_DRIVE_API_KEY?.trim()
 const urls=['https://drive.usercontent.google.com/download?id='+id+'&export=download']
 if(createHash('sha256').update(id).digest('hex')===guideHashes[1]){
  urls.unshift('https://www.ets.org/pdfs/gre/gre-math-review.pdf')
 }else if(key)urls.unshift('https://www.googleapis.com/drive/v3/files/'+id+'?alt=media&key='+encodeURIComponent(key))
 for(const url of urls){
  try{
   const res=await fetch(url,{signal:AbortSignal.timeout(60000),cache:'no-store'})
   if(res.ok&&/^application\/(pdf|octet-stream)/i.test(res.headers.get('content-type')||'')){
    return new Response(res.body,{headers:{'X-Guide-Edition':url.startsWith('https://www.ets.org/')?'ets-2024':'drive','Content-Type':'application/pdf','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'attachment'}})
   }
   await res.body?.cancel()
  }catch{}
 }
 return null
}
import {seal,unseal,mac,eq,login,value} from './storage.mjs'
const origin='https://poratech.vercel.app',client='YOUR_CLIENT_ID.apps.googleusercontent.com',scope='https://www.googleapis.com/auth/drive.readonly'
const names=['PrepSwift+','GregMAT+','GRE','IELTS'],path='library/state-v1.bin'
const reply=(body,status=200,headers={})=>Response.json(body,{status,headers:{'cache-control':'private, no-store',...headers}})
const fail=(s,status=400)=>{throw reply({error:s},status)}
const validKey=k=>typeof k==='string'&&/^[a-f0-9]{24}$/.test(k)
const validDriveId=id=>typeof id==='string'&&/^[\w-]{10,150}$/.test(id)
async function publicDriveJSON(path,params,key){
 const url=new URL('https://www.googleapis.com/drive/v3/'+path)
 for(const [name,value] of Object.entries(params))if(value!==undefined)url.searchParams.set(name,String(value))
 url.searchParams.set('key',key)
 const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!res.ok)fail(res.status===404?'This folder is not publicly accessible.':'Google Drive listing failed. Check the API key and Drive API access.',res.status===404?404:503)
 return res.json()
}
async function publicDriveFolderTrail(folder,root,rootName,key){
 if(folder===root)return [{id:root,name:rootName}]
 const trail=[]
 let current=folder
 for(let depth=0;depth<20&&current!==root;depth++){
  const metadata=await publicDriveJSON('files/'+encodeURIComponent(current),{fields:'id,name,mimeType,parents',supportsAllDrives:true},key)
  if(metadata.mimeType!=='application/vnd.google-apps.folder')fail('Choose a folder inside one of the configured Drive roots.',400)
  const name=typeof metadata.name==='string'?metadata.name.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,350):'Folder'
  trail.push({id:current,name:name||'Folder'})
  const parents=Array.isArray(metadata.parents)?metadata.parents.filter(validDriveId):[]
  if(parents.includes(root)){trail.push({id:root,name:rootName});return trail.reverse()}
  if(!parents.length)break
  current=parents[0]
 }
 fail('This folder is outside the configured public Drive folders.',403)
}
async function browsePublicDrive(req,b){
 const h=req.headers
 if(req.method!=='POST'||h.get('origin')!==origin||h.get('x-pora')!=='1'||!h.get('content-type')?.startsWith('application/json'))return reply({},403)
 const key=process.env.GOOGLE_DRIVE_API_KEY?.trim()
 if(!key)return reply({error:'Drive API setup is required. Add GOOGLE_DRIVE_API_KEY in Vercel to enable in-site browsing.'},503)
 const roots=(process.env.PORA_ROOTS||'').split(',')
 if(roots.length!==4||!roots.every(validDriveId))return reply({error:'Drive folder configuration is incomplete. Check PORA_ROOTS in Vercel.'},503)
 if(!Number.isInteger(b.root)||b.root<0||b.root>=roots.length)return reply({error:'Choose a configured Drive folder.'},400)
 const root=roots[b.root],folder=b.folder||root
 if(!validDriveId(folder))return reply({error:'Invalid Drive folder.'},400)
 if(b.pageToken!==undefined&&(typeof b.pageToken!=='string'||b.pageToken.length>4096))return reply({error:'Invalid Drive page token.'},400)
 const folderTrail=await publicDriveFolderTrail(folder,root,names[b.root],key)
 const params={
  q:"'"+folder+"' in parents and trashed=false",
  pageSize:1000,
  orderBy:'name',
  fields:'files(id,name,mimeType,size,modifiedTime),nextPageToken',
  supportsAllDrives:true,
  includeItemsFromAllDrives:true,
  pageToken:b.pageToken
 }
 const listing=await publicDriveJSON('files',params,key)
 const files=(Array.isArray(listing.files)?listing.files:[]).filter(file=>validDriveId(file.id)&&typeof file.name==='string').map(file=>({
  id:file.id,
  name:file.name.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,350)||'Untitled',
  mimeType:typeof file.mimeType==='string'?file.mimeType:'application/octet-stream',
  size:typeof file.size==='string'&&/^\d+$/.test(file.size)?file.size:'',
  modifiedTime:typeof file.modifiedTime==='string'?file.modifiedTime:''
 }))
 files.sort((a,b)=>Number(b.mimeType==='application/vnd.google-apps.folder')-Number(a.mimeType==='application/vnd.google-apps.folder')||a.name.localeCompare(b.name,'en',{numeric:true}))
 return Response.json({files,breadcrumbs:folderTrail,nextPageToken:typeof listing.nextPageToken==='string'?listing.nextPageToken:''},{headers:{'cache-control':'public, max-age=60, s-maxage=300, stale-while-revalidate=600','x-content-type-options':'nosniff'}})
}
function displayName(value){
 if(typeof value!=='string')fail('Enter a display name.')
 const name=value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/\s+/g,' ')
 if(!name||name.length>60)fail('Enter a name of up to 60 characters.')
 return name
}
const officialETS=row=>row[0]===2&&/(?:\bETS\b|Educational Testing Service|Official\s*(?:GRE|Guide)|GRE\s*Official|Power.?Prep)/i.test(row[2]+' '+row[3])
function eligible(data,row){
 return !!data.refresh&&data.catalogVersion===2&&row[6]===true&&row[7]===true&&
 Number.isInteger(row[0])&&!!names[row[0]]&&!data.failed?.includes(names[row[0]])&&
 /^(audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf)$/.test(row[4])&&
 /^[\w-]{10,150}$/.test(row[1])
}
async function state(){
 const {get,put}=await import('@vercel/blob')
 const r=await get(path,{access:'private',useCache:false})
 const data=r?unseal(Buffer.from(await new Response(r.stream).arrayBuffer())):{members:[],shared:[],rows:[],stamp:0}
 data.learners??=[]
 for(const key of data.members||[])if(validKey(key)&&!data.learners.some(x=>x.key===key))data.learners.push({key,name:'',blocked:false})
 async function save(){
 if(r&&!r.blob.etag)fail('Please retry.',409)
 await put(path,seal(data),{access:'private',addRandomSuffix:false,contentType:'application/octet-stream',allowOverwrite:!!r,...(r?{ifMatch:r.blob.etag}:{})})
 }
 return {data,save}
}
async function member(req){
 if(login(req))return mac('member:'+login(req).owner).slice(0,24)
 const session=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-pt=([0-9a-f]{64})(?:;|$)/)?.[1]
 if(!session)return ''
 const r=await fetch('https://preptech.solidwoodpecker1024.chatgpt.site/device/preptech',{method:'POST',headers:{'content-type':'application/json','x-preptech-device':session,'x-preptech':'1'},body:'{}',redirect:'error',cache:'no-store'})
 const id=r.ok&&(await r.json()).owner
 return typeof id==='string'&&id&&id!=='guest'?mac('member:'+id).slice(0,24):''
}
function sessionCookie(req,until){
 const binding=value(req,'pora')||req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-pt=([0-9a-f]{64})/)?.[1]||'guest'
 return until+'.'+mac('owner:'+process.env.PORA_ADMIN+':'+binding+':'+until)
}
const cookie=(req,on)=>({'Set-Cookie':'__Host-library='+(on?sessionCookie(req,Date.now()+2592000000):'')+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(on?2592000:0)})
export async function identity(jwt,nonce){
 const {OAuth2Client}=await import('google-auth-library')
 let user
 try{user=(await new OAuth2Client(client).verifyIdToken({idToken:jwt,audience:client})).getPayload()}catch{fail('Google sign-in failed.',401)}
 if(nonce!==undefined&&(!nonce||nonce!==user.nonce))fail("Restart Google sign-in.",403)
 if(!user.email_verified||user.email?.toLowerCase()!==process.env.PORA_ADMIN.toLowerCase())fail('This Google account is not the administrator.',403)
 return user.sub
}
async function exchange(params){
 if(!process.env.GOOGLE_CLIENT_SECRET)fail('Add GOOGLE_CLIENT_SECRET to Vercel Production and redeploy.',409)
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:client,client_secret:process.env.GOOGLE_CLIENT_SECRET,...params})})
 const t=await r.json()
 if(!r.ok||!t.access_token){
 const code=typeof t.error==='string'&&/^[a-z_]+$/.test(t.error)?t.error:'unknown'
 const message=code==='invalid_grant'?'Reconnect Google Drive.':code==='invalid_client'?'Google rejected the OAuth client credentials. Verify GOOGLE_CLIENT_SECRET in Vercel Production.':code==='redirect_uri_mismatch'?'Google rejected the redirect URI. Verify https://poratech.vercel.app in the OAuth client.':'Google rejected the OAuth configuration ('+code+').'
 fail(message,409)
 }
 return t
}
async function scan(data,token){
 const roots=process.env.PORA_ROOTS.split(','),next=[],seen=new Set(),failed=[]
 if(roots.length!==4||new Set(roots).size!==4)fail('Check folder configuration.')
 for(const [i,root] of roots.entries()){
 const queue=[[root,names[i],true]],visited=new Set([root]),fresh=[]
 try{
 while(queue.length){
 const batch=await Promise.all(queue.splice(0,6).map(async ([id,folder,direct])=>{
 let page='',list=[]
 do{
 const q=new URLSearchParams({q:"'"+id+"' in parents and trashed=false",pageSize:1000,fields:'files(id,name,mimeType,size,capabilities(canDownload),shortcutDetails(targetId,targetMimeType)),nextPageToken,incompleteSearch',supportsAllDrives:true,includeItemsFromAllDrives:true})
 if(page)q.set('pageToken',page)
 const r=await fetch('https://www.googleapis.com/drive/v3/files?'+q,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error()
 const out=await r.json()
 if(out.incompleteSearch)throw Error()
 list.push(...out.files);page=out.nextPageToken
 }while(page)
 return {list,folder,direct}
 }))
 for(const {list,folder,direct} of batch)for(const f of list){
 const id=f.shortcutDetails?.targetId||f.id,mime=f.shortcutDetails?.targetMimeType||f.mimeType
 if(!/^[\w-]{10,150}$/.test(id)||visited.has(id)||i===1&&folder===names[i]&&!/\b(GRE|IELTS)\b/i.test(f.name))continue
 visited.add(id)
 if(mime==='application/vnd.google-apps.folder')queue.push([id,folder+'/'+f.name,direct&&!f.shortcutDetails])
 else fresh.push([i,id,f.name,folder,mime,f.size||'',!!f.capabilities?.canDownload&&!f.shortcutDetails,direct])
 }
 }

 }catch{failed.push(names[i]);fresh.splice(0,fresh.length,...data.rows.filter(x=>x[0]===i))}
 for(const row of fresh)if(!seen.has(row[1])){seen.add(row[1]);next.push(row)}
 }
 data.catalogVersion=2;data.rows=next;data.failed=failed;data.stamp=Date.now()
 data.rows.sort((a,b)=>Number(officialETS(b))-Number(officialETS(a))||(a[3]+'/'+a[2]).localeCompare(b[3]+'/'+b[2],'en',{numeric:true}))
 data.shared=data.shared.filter(id=>seen.has(id))
}
export function adminSession(req){
 const h=req.headers
 const ticket=h.get('cookie')?.match(/(?:^|;\s*)__Host-library=(\d+)\.([a-f0-9]{64})(?:;|$)/)
 const admin=!!login(req)||!!ticket&&+ticket[1]>Date.now()&&eq(ticket[1]+'.'+ticket[2],sessionCookie(req,+ticket[1]))
 return admin
}
export async function library(req,cron=false){
 try{
 const env=process.env,h=req.headers
 if(!cron){
  let request
  try{request=await req.clone().json()}catch{}
  if(request?.op==='browse')return await browsePublicDrive(req,request)
 }
 if(!env.PORA_KEY||!env.PORA_ADMIN||!env.BLOB_READ_WRITE_TOKEN){
  let b
  try{b=cron?{op:'scan'}:await req.clone().json()}catch{b={}}
  if(!cron&&['read','role'].includes(b?.op))return reply(b.op==='role'?{admin:false,google:false,blocked:false}:{admin:false,rows:[],partial:true,error:'Library is temporarily unavailable.'})
  return reply({error:'Library unavailable'},503)
 }
 const admin=adminSession(req)
 if(cron){
 if(req.method!=='GET'||!env.CRON_SECRET||h.get('authorization')!=='Bearer '+env.CRON_SECRET)return reply({},403)
 }else if(req.method!=='POST'||h.get('origin')!==origin||h.get('x-pora')!=='1'||!h.get('content-type')?.startsWith('application/json'))return reply({},403)
 const b=cron?{op:'scan'}:await req.json(),op=b.op
 if(op==='login'){await identity(b.jwt);return reply({admin:true},200,cookie(req,true))}
 if(op==='logout')return reply({},200,cookie(req,false))
 if(op==='role'){
 const user=login(req)
 return reply({admin,google:!!user,...(user?{probe:mac('check:'+user.device).slice(0,24)}:{})})
 }
 if(!admin&&!cron&&!['read','media','profile'].includes(op))return reply({},403)
 const key=admin||cron?'':await member(req)
 if(!key&&!admin&&!cron){
  if(op==='profile'||op==='media'||op==='read'){}
  else return reply({},403)
 }
 const {data,save}=await state()
 const find=k=>data.learners.find(x=>x.key===k)
 if(['block','unblock','label'].includes(op)){
  const target=validKey(b.key)&&find(b.key)
  if(!target)fail('Refresh the learner list and try again.',404)
  if(op==='label')target.label=b.label===''?'':displayName(b.label)
  else target.blocked=op==='block'
  await save();return reply({ok:true})
 }
 let person=key&&find(key),dirty=false
 if(key&&!person){
  if(op==='media')return reply({},403)
  person={key,name:'',blocked:false}
  data.learners.push(person);dirty=true
 }
 if(person?.blocked)return op==='read'?reply({admin:false,key,blocked:true,rows:[]}):reply({error:'Library access blocked.'},403)
 if(op==='profile'){
  if(!person)fail('Sign in as a learner.',403)
  const name=displayName(b.name)
  if(person.name!==name||dirty){person.name=name;await save()}
  return reply({ok:true,name})
 }
 if(op==='disconnect'){
 if(data.refresh){const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:data.refresh})});if(!r.ok&&r.status!==400)fail('Try disconnecting again.',503)}
 delete data.refresh;delete data.catalogVersion;data.shared=[];await save();return reply({ok:true})
 }
 if(op==='connect'){
 const t=await exchange({code:b.code,grant_type:'authorization_code',redirect_uri:origin})
 await identity(t.id_token)
 if(!t.scope?.split(' ').includes(scope)||!t.refresh_token)fail('Persistent Drive access was not granted. Check permissions and reconnect.')
 data.refresh=t.refresh_token;delete data.catalogVersion;data.stamp=0;await save()
 return reply({ok:true})
 }
 if(op==='media'){
 if(!b.range&&b.guide===true){
  const pdf=await publicGuide(b.id)
  if(pdf)return pdf
 }
 const row=data.rows.find(x=>x[1]===b.id&&eligible(data,x))
 if(!row||!data.refresh||data.failed?.includes(names[row[0]]))return reply({},403)
 if(b.range&&!/^bytes=\d+-\d+$/.test(b.range))return reply({},400)
 const t=await exchange({grant_type:'refresh_token',refresh_token:data.refresh})
 const res=await fetch('https://www.googleapis.com/drive/v3/files/'+row[1]+'?alt=media&supportsAllDrives=true',{headers:{Authorization:'Bearer '+t.access_token,...(b.range?{Range:b.range}:{})}})
 if(!res.ok||b.range&&res.status!==206)return reply({},403)
 return new Response(res.body,{status:res.status,headers:{'content-type':row[4],'cache-control':'private,no-store','x-content-type-options':'nosniff','content-disposition':'attachment'}})
 }
 if(!['read','scan'].includes(op))return reply({},400)
 if(!data.refresh&&cron)return reply({connected:false})
 let access,problem
 const due=data.catalogVersion!==2||Date.now()-data.stamp>=900000
 if(data.refresh&&(op==='scan'||admin||due)){try{
 const t=await exchange({grant_type:'refresh_token',refresh_token:data.refresh})
 access=t.access_token
 if(op==='scan'||due){await scan(data,access);dirty=true}
 }catch(err){
 if(cron)throw err
 problem=err instanceof Response?(await err.json()).error:'Refresh failed. The previous catalog is still available.'
 }}
 if(dirty)await save()
 if(cron)return reply({stamp:data.stamp,failed:data.failed})
 const configuredRoots=(env.PORA_ROOTS||'').split(',')
 const roots=configuredRoots.length===4&&configuredRoots.every(id=>/^[\w-]{10,150}$/.test(id))?configuredRoots:[]
 const available=data.rows.filter(x=>eligible(data,x))
 if(!admin)return reply({admin:false,key,name:person?.name||'',stamp:data.stamp,partial:!!problem||!!data.failed?.length,rows:available.map(x=>x.slice(0,6)),roots})
 return reply({admin:true,stamp:data.stamp,rows:data.rows,configured:!!env.GOOGLE_CLIENT_SECRET,connected:!!data.refresh,problem,access,failed:data.failed,
 learners:data.learners,available:available.length,roots},200,cookie(req,true))
 }catch(e){if(/precondition|ifmatch|condition.*failed|412/i.test(e.name+' '+e.message))return reply({error:'Library changed. Retry.'},409);return e instanceof Response?e:reply({error:'Library unavailable. Retry online.'},503)}
}
