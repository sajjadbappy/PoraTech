import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
const parts=fs.readdirSync('.').filter(x=>/^pack-\d+$/.test(x)).sort()
fs.mkdirSync('public',{recursive:true})
execFileSync('tar',['-xzf','-','-C','public'],{input:Buffer.concat(parts.map(f=>fs.readFileSync(f)))})
const old='756616fa2fb6d701cdbfbbeb',rev='e0b21647b135ff102d520654'
for(const file of ['index.html','study/index.html','preptech/index.html','book/v1/reader.html','chapter2/quick-quizzes/quiz.html','chapter3/v1/exam.html','chapter14/v1/answers.html']){
 const path='public/'+file
 let page=fs.readFileSync(path,'utf8')
 if(!page.includes('Vercel preview ·'))throw Error(file)
 page=page.replace(/<aside [^>]+>Vercel preview ·.*?<\/aside>/,'')
 .replaceAll("throw Error('401');let res=await fetch('/api/preptech'","let res=await fetch('/api/preptech'")
 .replaceAll("Local preview","Sign in to sync").replaceAll("Use the live app","Sign in")
 .replaceAll('https://preptech.solidwoodpecker1024.chatgpt.site/signin-with-chatgpt?return_to=','/connect.html?from=')
 .replaceAll('/signout-with-chatgpt?return_to=','/connect.html?from=')
 .replaceAll('>Sign out</a>','>Manage link</a>')
 .replaceAll('Sign in with ChatGPT','Sign in')
 .replaceAll('if(focused&&online()&&!signedOut)sync()},60000)','if(focused&&online()&&!signedOut)sync()},600000)')
 .replaceAll(old,rev)
 if(['index.html','book/v1/reader.html'].includes(file))page=page.replace('<head>','<head><meta name="vocatech-cloud" content="enabled">')
 if(!file.startsWith('study/')&&!file.startsWith('preptech/'))page=page.replace('</head>','<script src="/sync-queues-v1.js"></script></head>')
 if(page.includes("throw Error('401');let res=")||page.includes('Vercel preview')||!page.includes(rev))throw Error('Invalid release '+file)
 fs.writeFileSync(path,page)
}
fs.writeFileSync('public/sw.js',fs.readFileSync('public/sw.js','utf8').replace(old,rev))
fs.copyFileSync('connect.html','public/connect.html')
import {createHash} from 'node:crypto'
const digest=name=>createHash('sha256').update(fs.readFileSync('public/'+name)).digest('hex')
const brand=text=>text.replace(/(?<![a-zA-Z]|X-)PrepTech/g,'PoraTech')
let sw=fs.readFileSync('public/sw.js','utf8')
for(const name of ['index.html','study/index.html','preptech/index.html','chapter2/v1/reader.html','book/v1/reader.html','chapter2/quick-quizzes/quiz.html','chapter3/v1/exam.html','chapter14/v1/answers.html','manifest.webmanifest','sync-queues-v1.js']){
 const before=digest(name),file='public/'+name
 fs.writeFileSync(file,brand(fs.readFileSync(file,'utf8')))
 if(name==='chapter2/v1/reader.html'){
 const path='public/chapter2/v1/meta.json'
 fs.writeFileSync(path,fs.readFileSync(path,'utf8').replaceAll(before,digest(name)))
 }
 sw=sw.replaceAll(before,digest(name))
}
fs.writeFileSync('public/sw.js',brand(sw))
for(const group of ['SHELL_DIGESTS','VISUAL_DIGESTS','CHAPTER2_META']){
 const entries=JSON.parse(sw.split('const '+group+' = ')[1].split(/;(?=\n| const )/)[0])
 for(const [path,hash] of Object.entries(entries))if(digest(path.slice(1))!==(hash.sha256||hash))throw Error(path)
}
