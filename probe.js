;(()=>{
const p=window.PrepStore
if(!p)return
let active=''
window.startDeviceCheck=id=>{
 if(!/^[0-9a-f]{24}$/.test(id)||active===id)return
 active=id
 const key='setting:check.'+id
 let busy=false,complete=false
 const text=document.createElement('p')
 text.setAttribute('role','status')
 text.style.cssText='text-align:center;font-size:.9rem;margin:12px auto;max-width:32rem;padding:0 16px'
 const visible=()=>['#home','#settings','#admin','#GRE/settings','#IELTS/settings'].includes(location.hash)
 function show(message){
 text.textContent=message;text.hidden=!visible()
 if(!text.isConnected)document.body.prepend(text)
 }
 async function check(){
 if(active!==id||complete||busy||!p.ready||document.hidden||p.owner==='guest')return
 busy=true
 try{
 if(p.status!=='Synced'){show('Device check · '+p.status);return}
 const rows=p.all('setting').filter(x=>/^setting:check\.[0-9a-f]{24}$/.test(x.k)&&Date.now()-x.t<86400000)
 const peer=rows.filter(x=>x.k!==key&&!x.pending).sort((a,b)=>b.t-a.t)[0]
 const mine=rows.find(x=>x.k===key)
 if(mine?.pending)return
 const seen=peer?.k.slice('setting:check.'.length)||''
 if(!mine||mine.v?.seen!==seen){
  show('Checking sync · Keep both devices online.')
  await p.put(key,{seen})
 }else if(peer?.v?.seen===id){
  show('Two-way sync verified · Both browsers exchanged a study record.')
  complete=true
 }else show('Waiting for the other browser · Keep both devices online.')
 }catch{show('Sync check paused. Retry online.')}finally{busy=false}
 }
 p.subscribe(check);check()
 addEventListener('hashchange',()=>{text.hidden=!visible();check()})
}
})()
