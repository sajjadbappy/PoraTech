import {createCipheriv,createDecipheriv,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
export const mac=s=>createHmac('sha256',process.env.PORA_KEY).update(s).digest('hex')
export const eq=(a,b)=>Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
export function seal(value){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',Buffer.from(mac('store'),'hex'),iv)
 const body=Buffer.concat([cipher.update(gzipSync(JSON.stringify(value))),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),body])
}
export function unseal(b){
 const c=createDecipheriv('aes-256-gcm',Buffer.from(mac('store'),'hex'),b.subarray(0,12))
 c.setAuthTag(b.subarray(12,28))
 return JSON.parse(gunzipSync(Buffer.concat([c.update(b.subarray(28)),c.final()])))
}
export const value=(req,key)=>req.headers.get('cookie')?.split(/;\s*/).find(x=>x.startsWith('__Host-'+key+'='))?.split('=')[1]||''
export function login(req){
 try{
 const t=unseal(Buffer.from(value(req,'pora'),'base64url'))
 if(t.type==='google-v1'&&t.exp>Date.now()&&t.email===process.env.PORA_ADMIN.toLowerCase()&&t.owner&&t.sub)return t
 }catch{}
}
