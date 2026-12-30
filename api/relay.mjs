import {account} from '../account.mjs'
import {library} from '../library.mjs'
const source='https://preptech.solidwoodpecker1024.chatgpt.site'
const sites=new Set(['https://poratech.vercel.app','https://preptech-iota.vercel.app'])
const rules=/^(account|redeem|logout|preptech|drive\/(start|read|disconnect)|backup\/(status|download|recover-file)|study-time\/sync|(sync|book-resume|reading-position|exam-progress|original-quiz-progress|extra-study-progress|hit-parade-progress)\/(read|write))$/
const valid=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)
export default {
 async fetch(req){
 const url=new URL(req.url),h=req.headers
 const route=url.searchParams.get('route')||url.pathname.slice(5)
 if(route==='library'||route==='library-job')return library(req,route==='library-job')
 const reply=(body,status,cookie)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...(cookie?{'Set-Cookie':cookie}:{})}})
 if(route==='health'&&req.method==='GET'){
 try{const res=await fetch(source+'/device/preptech',{method:'POST',headers:{'content-type':'application/json'},body:'{}',redirect:'error'})
 const ok=res.status===401&&res.headers.get('content-type')?.includes('application/json')&&(await res.json()).error==='Link this browser again.'
 return reply({service:'PoraTech',linkAvailable:!!ok},ok?200:503)}catch{return reply({linkAvailable:false},503)}
 }
 if(req.method!=='POST'||!rules.test(route)||h.get('origin')!==url.origin||!sites.has(url.origin)||!h.get('content-type')?.startsWith('application/json'))return reply({},403)
 if(['drive/start','drive/read','drive/disconnect'].includes(route)){
 const auth=await library(new Request(req.url,{method:'POST',headers:{cookie:h.get('cookie')||'',origin:h.get('origin'),'content-type':'application/json','x-pora':'1'},body:'{"op":"role"}'}))
 if(!(await auth.json()).admin)return reply({},403)
 }
 if(url.origin==='https://poratech.vercel.app'){const out=await account(req,route);if(out)return out}
 const redeem=route==='redeem',logout=route==='logout'
 const session=h.get('cookie')?.match(/(?:^|;\s*)__Host-pt=([0-9a-f]{64})(?:;|$)/)?.[1]
 const cookie=value=>'__Host-pt='+value+'; Max-Age='+(value?7776000:0)+'; Secure; HttpOnly; Path=/; SameSite=Strict'
 try{
 const body=await req.text()
 const secret=redeem?JSON.parse(body).code:session
 if(!valid(secret))return reply({},401,logout?cookie(''):undefined)
 const headers={'content-type':'application/json','x-preptech-device':secret}
 for(const [k,v] of h)if(/^x-(preptech|vocatech-[a-z-]+)$/.test(k)&&v==='1')headers[k]=v
 const res=await fetch(source+'/device/'+route,{method:'POST',headers,body:redeem||logout?'{}':body,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000)})
 if(!res.headers.get('content-type')?.includes('application/json'))return reply({},502)
 const data=await res.json()
 if(redeem)return res.ok&&valid(data.session)?reply({ok:true},200,cookie(data.session)):reply({},res.ok?502:res.status)
 return reply(data,res.status,logout?cookie(''):undefined)
 }catch{return reply({error:'Sync unavailable. Retry online.'},503)}
 }}
