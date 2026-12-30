import {randomBytes} from 'node:crypto'
import {identity,adminSession} from './library.mjs'
import {login,mac,seal,value} from './storage.mjs'
import {check,live,migrate,sync,audit} from './vault.mjs'
const cookie=(k,v='',s=0)=>'__Host-'+k+'='+v+'; Max-Age='+s+'; HttpOnly; Secure; SameSite=Strict; Path=/'
function result(data,status=200,cookies=[]){
 const h=new Headers({'cache-control':'private, no-store'})
 for(const c of cookies)h.append('set-cookie',c)
 return Response.json(data,{status,headers:h})
}
async function legacy(key,route){
 check(/^[0-9a-f]{64}$/.test(key))
 const r=await fetch('https://preptech.solidwoodpecker1024.chatgpt.site/device/'+route,{method:'POST',headers:{'content-type':'application/json','x-preptech-device':key,'x-preptech':'1'},body:'{}',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(16000)})
 if(r.status===401)return null
 check(r.ok)
 if(route==='logout')return true
 const s=await r.json()
 check(typeof s.owner==='string'&&s.owner&&s.owner!=='guest')
 return s
}
const details=data=>({connected:true,records:data.tables.preptech_records.length,checkpoints:data.tables.vocatech_account_backup.length,version:data.version,created:data.date})
const blocked=()=>result({error:'Sign in with Google on this device to resume sync.'},423)
export async function account(req,route){
 if(route==='account'){
  let status
  try{status=(await req.clone().json()).op==='status'}catch{}
  if(status){
   const user=login(req)
   if(user)return result({connected:true,authenticated:true,records:0,checkpoints:0,version:0,verified:false,pair:false})
   const nonce=randomBytes(32).toString('hex')
   const key=value(req,'pt')
   return result({connected:false,linked:!!key,nonce,admin:adminSession(req)},200,[cookie('challenge',nonce,600)])
  }
 }
 const user=login(req),key=value(req,'pt')
 try{
 if(route==='logout'){
 let legacyCleared=true
 if(key&&/^[0-9a-f]{64}$/.test(key)&&!user)try{await legacy(key,'logout')}catch{legacyCleared=false}
 return result({ok:true,legacyCleared},200,['pora','challenge','pt','library'].map(k=>cookie(k)))
 }
 if(route==='account'){
 const b=await req.json()
 if(b.op==='status'){
 if(user){
 let data
 try{
 const liveResult=await live(true)
 data=liveResult.data
 }catch{
 return result({connected:true,authenticated:true,records:0,checkpoints:0,version:0,verified:false,pair:false,error:'Cloud backup is temporarily unavailable. Keep local progress and retry.'})
 }
 check(data?.sub===user.sub&&data.owner===user.owner)
 let verified=false,pair=false
 try{
 const report=await audit(data)
 verified=!!(report.archive&&report.active&&report.preserved&&report.match)
 pair=!!report.pair
 }catch{}
 return result({...details(data),verified,pair,probe:mac("check:"+user.device).slice(0,24)})
 }
 const nonce=randomBytes(32).toString('hex')
 const linked=!!key
 return result({linked,nonce,admin:adminSession(req)},200,[cookie('challenge',nonce,600)])
 }
 if(b.op!=='google'||user||typeof b.jwt!=='string'||b.jwt.length>8000)return result({},400)
 const nonce=value(req,'challenge')
 if(!nonce)return result({error:'Refresh and try again.'},403)
 const sub=mac('google:'+await identity(b.jwt,nonce))
 let current=null
 try{current=(await live(true)).data}catch{}
 const previous=key?await legacy(key,'preptech'):null
 if(current&&previous&&current.owner!==previous.owner)return result({error:'This browser is linked to a different study account.'},409)
 const data=await migrate(sub,async()=>{
 if(!key||!previous)return null
 const s=await legacy(key,'snapshot')
 if(!s||s.owner!==previous.owner)return null
 return s
 })
 check(data.sub===sub&&(!previous||previous.owner===data.owner))
 const ttl=90*86400
 const t=seal({type:'google-v1',owner:data.owner,sub,email:process.env.PORA_ADMIN.toLowerCase(),exp:Date.now()+ttl*1000,device:randomBytes(16).toString('hex')})
 return result(details(data),200,[cookie('pora',t.toString('base64url'),ttl),cookie('challenge'),cookie('pt'),cookie('library')])
 }

 if(user){
 if(route==='redeem')return result({},409)
 return await sync(req,route,user)
 }
 if(value(req,'pora'))return blocked()
 if(key&&route!=='logout'&&route!=='redeem'){
 const {data}=await live()
 if(data&&data.owner===(await legacy(key,'preptech'))?.owner)return blocked()
 }
 return null
 }catch(e){
 if(e instanceof Response)return e
 return result({error:'Could not verify cloud storage. Keep local files and retry online.'},503)
 }
}
