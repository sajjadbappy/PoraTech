
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url),m=url.pathname.match(/^\/__pora_stream\/([a-f\d-]{36})\/(\d{1,15})\/((?:video|audio)\/[\w.+-]+)$/)
 if(url.origin!==self.location.origin||!m)return
 event.respondWith((async()=>{
 const client=await self.clients.get(event.clientId)
 if(!client)return new Response(null,{status:403})
 const size=Number(m[2]),range=event.request.headers.get('Range'),asked=/^bytes=(\d*)-(\d*)$/.exec(range||'')
 const start=asked?(asked[1]?+asked[1]:Math.max(0,size-Number(asked[2]))):0
 const end=asked?.[1]&&asked[2]?Math.min(size-1,+asked[2]):size-1
 if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
 const headers={'Content-Type':m[3],'Accept-Ranges':'bytes','Content-Length':end-start+1,'Cache-Control':'private,no-store'}
 if(asked)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 let at=start
 const body=new ReadableStream({async pull(controller){
 const to=Math.min(end,at+2097151),channel=new MessageChannel()
 const data=await new Promise(resolve=>{
 const t=setTimeout(()=>resolve({error:true}),45000)
 channel.port1.onmessage=ev=>{clearTimeout(t);resolve(ev.data)}
 client.postMessage({op:'pora-range',key:m[1],range:'bytes='+at+'-'+to},[channel.port2])
 })
 channel.port1.close()
 if(data.error||data.bytes?.byteLength!==to-at+1)return controller.error(Error('Incomplete range'))
 controller.enqueue(new Uint8Array(data.bytes));at=to+1;if(at>end)controller.close()
 }})
 return new Response(body,{headers,status:asked?206:200})
 })())
})

