import {DatabaseSync} from 'node:sqlite'
import app,{schema} from './engine.mjs'
import {seal,unseal} from './storage.mjs'
import {isDeepStrictEqual} from 'node:util'
const tables=[...schema.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)/g)].map(m=>m[1])
const triggers=schema.match(/CREATE TRIGGER[^]*?\nEND;/g)||[]
const setup=triggers.reduce((s,q)=>s.replace(q,''),schema)
const primary='progress/admin-v1.bin'
const backup='progress/before-google-v1.bin'
const resetPath='progress/site-reset-v1.bin'
export const check=(ok,message='Progress verification failed.')=>{if(!ok)throw new Error(message)}
const opts={access:'private',addRandomSuffix:false,contentType:'application/octet-stream'}
let cached,reading
async function load(path){
 const {get}=await import('@vercel/blob')
 const r=await get(path,{access:'private',useCache:false})
 if(!r)return null
 check(r.stream&&r.blob.etag)
 const data=unseal(Buffer.from(await new Response(r.stream).arrayBuffer()))
 check(data.path===path)
 return {data,etag:r.blob.etag,at:Date.now()}
}
async function remove(path){
 const {del,get}=await import('@vercel/blob')
 const r=await get(path,{access:'private',useCache:false})
 if(r)await del(r.blob.url)
}
async function store(path,data,etag){
 const {put}=await import('@vercel/blob')
 check(data.path===path)
 const out=await put(path,seal(data),{...opts,allowOverwrite:!!etag,...(etag?{ifMatch:etag}:{})})
 check(out.etag)
 return {data,etag:out.etag,at:Date.now()}
}
export async function live(force=false){
 if(!force&&cached&&Date.now()-cached.at<60000)return cached
 if(!force&&reading)return reading
 const prev=cached
 const task=load(primary).then(r=>{
 if(cached===prev)cached=r||{data:null,at:Date.now()}
 return r||{data:null}
 })
 if(!force)reading=task
 try{return await task}finally{if(reading===task)reading=null}
}
function extract(db){
 return Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all().map(r=>({...r}))]))
}
function open(data,verify=false){
 const db=new DatabaseSync(':memory:')
 try{
 db.exec(setup)
 check(data.owner&&data.owner!=='guest'&&Object.keys(data.tables).length===tables.length)
 for(const t of tables){
 const columns=db.prepare('PRAGMA table_info('+t+')').all().map(r=>r.name)
 const insert=db.prepare('INSERT INTO '+t+' VALUES ('+columns.map(()=>'?').join()+')')
 for(const row of data.tables[t]){
 check((row.user_id??row.owner)===data.owner)
 if(t==='preptech_drive')Object.assign(row,{pairing:null,expires:null,writer:null})
 insert.run(...columns.map(k=>row[k]))
 }
 }
 db.exec(triggers.join('\n'))
 if(verify){
 check(db.prepare('pragma integrity_check').get().integrity_check==='ok')
 check(isDeepStrictEqual(data.tables,extract(db)))
 }
 return db
 }catch(e){db.close();throw e}
}
export async function migrate(sub,snapshot){
 const reset=(await load(resetPath))?.data
 const old=(await live(true)).data
 if(reset){
  if(old?.resetAt===reset.resetAt){check(old.sub===sub);return old}
  if(old)await remove(primary)
  await remove(backup)
  const data={path:primary,owner:sub,sub,date:Date.now(),version:1,resetAt:reset.resetAt,tables:Object.fromEntries(tables.map(t=>[t,[]]))}
  open(data,true).close()
  await store(primary,data)
  const verified=(await live(true)).data
  check(isDeepStrictEqual(data,verified))
  return verified
 }
 if(old){check(old.sub===sub);return old}
 const source=await snapshot()
 if(!source){
  const owner=sub
  const data={path:primary,owner,sub,date:Date.now(),version:1,tables:Object.fromEntries(tables.map(t=>[t,[]]))}
  open(data,true).close()
  await store(primary,data)
  const verified=(await live(true)).data
  check(isDeepStrictEqual(data,verified))
  return verified
 }
 const data={...source,path:backup,sub,date:Date.now(),version:1}
 check(Object.values(data.tables).some(rows=>rows.length))
 open(data,true).close()
 let archive=await load(backup)
 if(!archive){
 await store(backup,data)
 archive=await load(backup)
 check(isDeepStrictEqual(data,archive.data))
 }
 check(archive.data.owner===data.owner&&archive.data.sub===sub)
 open(archive.data,true).close()
 const final=await snapshot()
 const active={...data,...final,path:primary}
 check(active.owner===data.owner)
 open(active,true).close()
 await store(primary,active)
 const verified=(await live(true)).data
 check(isDeepStrictEqual(active,verified))
 return verified
}
export async function resetAll(){
 const marker=await load(resetPath)
 await store(resetPath,{path:resetPath,resetAt:Date.now()},marker?.etag)
 await remove(primary)
 await remove(backup)
 cached=null;reading=null
}
function database(db){
 return {prepare(sql){return {bind(...args){
 const st=db.prepare(sql)
 return {first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>({success:true,meta:{changes:Number(st.run(...args).changes)}})}
 }}},batch:async q=>Promise.all(q.map(x=>x.run()))}
}
export async function sync(req,route,session){
 const body=await req.text()
 const headers={'content-type':'application/json','oai-authenticated-user-id':session.owner,'oai-authenticated-user-email':session.email}
 for(const [k,v] of req.headers)if(/^x-(preptech|vocatech-[a-z-]+)$/.test(k)&&v==='1')headers[k]=v
 for(let n=0;n<4;n++){
 const {data,etag}=await live(n>0)
 check(data?.owner===session.owner&&data.sub===session.sub)
 const db=open(data)
 try{
 const changes=()=>db.prepare('select total_changes() as n').get().n
 const before=changes()
 const out=await app.fetch(new Request('https://poratech.vercel.app/api/'+route,{method:'POST',headers,body}),{DB:database(db)})
 if(!out.ok||changes()===before)return out
 const next={...data,tables:extract(db),version:data.version+1}
 try{cached=await store(primary,next,etag);return out}
 catch(e){if(!/precondition|ifmatch|condition.*failed|412/i.test(e.name+' '+e.message))throw e}
 }finally{db.close()}
 }
 throw Error('Sync busy')
}

export async function audit(currentData){
 const [a,b]=await Promise.all([load(backup),currentData?{data:currentData}:load(primary)])
 if(!a||!b)return {archive:!!a,active:!!b}
 const left=a.data,right=b.data
 open(left,true).close()
 open(right,true).close()
 const current=right.tables.preptech_records
 const events=new Map(current.filter(r=>r.name.startsWith('setting:check.')).map(r=>[r.name.slice(14),JSON.parse(r.payload).seen]))
 const pair=Array.from(events).some(([id,other])=>id!==other&&other&&events.get(other)===id)
 const match=left.owner===right.owner&&left.sub===right.sub
 const preserved=Object.entries(left.tables).every(([table,rows])=>{
   const active=right.tables[table]
   if(table==='vocatech_account_backup')return rows.filter(r=>r.slot==='latest').every(r=>active.some(s=>s.area===r.area&&s.slot==='latest'&&s.revision>=r.revision))
   if(table==='preptech_records')return rows.every(r=>active.some(s=>s.name===r.name&&s.stamp>=r.stamp))
   if(table==='preptech_drive')return true
   return rows.every(r=>active.some(s=>s.chapter_id===r.chapter_id&&(s.revision??s.changed_at)>=(r.revision??r.changed_at)))
 })
 return {archive:true,active:true,match,preserved,pair,progress:current.some(x=>!x.name.startsWith('setting:check.')),word:right.tables.vocatech_account_backup.length>0}
}
