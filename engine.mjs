const studyOwner=req=>req.headers.get("oai-authenticated-user-id")
// Independent chapter study model shared by the two browser views and the Worker.
const ExtraStudyCore=(()=>{
 const counts={6:200,7:26,8:104,9:33,10:66,11:34,12:33,13:49},chapters=Object.keys(counts),names=['Word Roots You Should Know','Common Usage Errors','Abbreviations','The Arts','Computers and Technology','Finance','Foreign Words and Phrases','Science'],limit=20,round=10,day=86400000;
 const empty=()=>Object.fromEntries(chapters.map(n=>[n,{review:{},tested:{},attempts:{}}]));
 const obj=o=>o&&typeof o==='object'&&!Array.isArray(o),valid=(n,id)=>Number.isInteger(id)&&id>=1&&id<=counts[n],stamp=(at,now)=>Number.isSafeInteger(at)&&at>0&&at<=now+300000;
 const list=s=>Object.values(s.attempts).sort((a,b)=>b.started-a.started||b.id.localeCompare(a.id));
 const keep=arr=>Object.fromEntries(arr.sort((a,b)=>b.started-a.started||b.id.localeCompare(a.id)).slice(0,limit).map(a=>[a.id,a]));
 function normalize(input,now=Date.now()){
  if(!obj(input)||Object.keys(input).length!==chapters.length)return null;
  const out=empty();
  for(const n of chapters){
   const s=input[n],o=out[n];if(!obj(s)||!obj(s.review)||!obj(s.tested)||!obj(s.attempts)||Object.keys(s.review).length>counts[n]||Object.keys(s.tested).length>counts[n]||Object.keys(s.attempts).length>limit)return null;
   for(const [id,r] of Object.entries(s.review)){if(!valid(n,+id)||id!==String(+id)||!obj(r)||!stamp(r.at,now)||!Number.isInteger(r.level)||r.level<0||r.level>3)return null;o.review[id]={at:r.at,level:r.level}}
   for(const [id,r] of Object.entries(s.tested)){if(!valid(n,+id)||id!==String(+id)||!obj(r)||!stamp(r.at,now)||typeof r.correct!=='boolean')return null;o.tested[id]={at:r.at,correct:r.correct}}
   for(const [id,a] of Object.entries(s.attempts)){
    if(!obj(a)||!/^[\w-]{8,80}$/.test(id)||a.id!==id||!stamp(a.started,now)||!Array.isArray(a.questions)||a.questions.length!==round||!obj(a.answers))return null;
    const seen=new Set(),questions=[],answers={};
    for(const q of a.questions){
     if(!obj(q)||!valid(n,q.word)||seen.has(q.word)||![0,1].includes(q.kind)||!Number.isInteger(q.sample)||q.sample<0||q.sample>100||!Array.isArray(q.options)||q.options.length!==4||new Set(q.options).size!==4||!q.options.includes(q.word)||!q.options.every(id=>valid(n,id)))return null;
     seen.add(q.word);questions.push({word:q.word,kind:q.kind,sample:q.sample,options:q.options.slice()})
    }
    for(const [i,r] of Object.entries(a.answers)){if(String(+i)!==i||!Number.isInteger(+i)||+i<0||+i>=round||!obj(r)||!stamp(r.at,now)||r.at<a.started||!questions[i].options.includes(r.choice))return null;answers[i]={at:r.at,choice:r.choice}}
    o.attempts[id]={id,started:a.started,questions,answers};
   }
  }
  return out;
 }
 const latest=(a,b,field)=>!a?b:!b?a:b.at>a.at||(b.at===a.at&&Number(b[field])<Number(a[field]))?b:a;
 function mergeAttempt(a,b){
  if(!a||!b)return a||b;
  if(a.started!==b.started||JSON.stringify(a.questions)!==JSON.stringify(b.questions))return a.started<b.started||(a.started===b.started&&JSON.stringify(a.questions)<JSON.stringify(b.questions))?a:b;
  const answers={...a.answers};for(const [i,r] of Object.entries(b.answers)){const old=answers[i];if(!old||r.at<old.at||r.at===old.at&&r.choice<old.choice)answers[i]=r}
  return {...a,answers};
 }
 function merge(a,b){
  if(!a||!b)return a||b||empty();
  const o=empty();for(const n of chapters){
   for(const [k,f] of [['review','level'],['tested','correct']])for(const id of new Set([...Object.keys(a[n][k]),...Object.keys(b[n][k])]))o[n][k][id]=latest(a[n][k][id],b[n][k][id],f);
   o[n].attempts=keep([...new Set([...Object.keys(a[n].attempts),...Object.keys(b[n].attempts)])].map(id=>mergeAttempt(a[n].attempts[id],b[n].attempts[id])));
  }return o
 }
 const grade=a=>a&&Object.keys(a.answers).length===a.questions.length?{correct:a.questions.filter((q,i)=>a.answers[i].choice===q.word).length,total:a.questions.length}:null;
 const due=(r,now)=>r&&r.at+[0,day,3*day,7*day][r.level]<=now;
 function summary(s,n,now=Date.now()){
  const attempts=list(s),history=attempts.filter(grade),latest=grade(history[0]),best=history.length?Math.max(...history.map(a=>grade(a).correct)):null;
  return {total:counts[n],reviewed:Object.keys(s.review).length,known:Object.values(s.review).filter(r=>r.level>0).length,due:Object.values(s.review).filter(r=>due(r,now)).length,tested:Object.keys(s.tested).length,missed:Object.values(s.tested).filter(r=>!r.correct).length,history,latest,best,active:attempts.find(a=>!grade(a))||null}
 }
 function studyOrder(s,n,now=Date.now()){
  const priority=id=>s.tested[id]&&!s.tested[id].correct&&(!s.review[id]||s.review[id].at<s.tested[id].at)?0:due(s.review[id],now)?1:!s.review[id]?2:3;
  return Array.from({length:counts[n]},(_,i)=>i+1).sort((a,b)=>priority(a)-priority(b)||(s.review[a]?.at||0)-(s.review[b]?.at||0)||a-b)
 }
 const rate=(s,id,known,at)=>s.review[id]={at,level:known?Math.min(3,(s.review[id]?.level||0)+1):0};
 function shuffle(arr,random){arr=[...arr];for(let i=arr.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}return arr}
 const norm=s=>s.toLowerCase().trim().replace(/\s+/g,' ');
 function makeQuiz(s,n,deck,id,at,random=Math.random){
  const priority=id=>!s.tested[id]?0:!s.tested[id].correct?1:2;
  const ids=deck.map(e=>e.id).sort((a,b)=>priority(a)-priority(b)||(s.tested[a]?.at||0)-(s.tested[b]?.at||0)||a-b).slice(0,round);
  const questions=shuffle(ids,random).map((word,i)=>{
   const entry=deck[word-1],kind=+n===7?0:i%2,sample=+n===6?Math.floor(random()*entry.examples.length):0,opts=[word],labels=new Set([norm(kind&&+n!==6?entry.term:entry.meaning)]);
   for(const e of shuffle(deck,random)){
    if(opts.length===4)break;
    const label=norm(kind&&+n!==6?e.term:e.meaning);
    if(e.id===word||labels.has(label)||norm(e.term)===norm(entry.term))continue;
    if(+n===6&&(e.examples.some(x=>norm(x)===norm(entry.examples[sample]))||e.term.split('/').some(x=>entry.term.split('/').includes(x))))continue;
    labels.add(label);opts.push(e.id)
   }
   if(opts.length<4)throw Error('Not enough distinct quiz choices');
   return {word,kind,sample,options:shuffle(opts,random)}
  });
  const a={id,started:at,questions,answers:{}};s.attempts=keep([a,...list(s)]);return a
 }
 function answer(s,a,i,choice,at){const q=a.questions[i];if(!q||a.answers[i]||!q.options.includes(choice))return false;a.answers[i]={at,choice};s.tested[q.word]=latest(s.tested[q.word],{at,correct:choice===q.word},'correct');return true}
 return {counts,chapters,names,round,limit,empty,normalize,merge,grade,summary,studyOrder,rate,makeQuiz,answer};
})();

async function extraStudyProgress(request,env,path){
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 if(request.headers.get('x-vocatech-extra-study')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
 (origin&&origin!==new URL(request.url).origin&&site!=='same-origin')||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Invalid request.'},403);
 const account=studyOwner(request);if(!account)return json({error:'Sign in to sync Chapter study progress.'},401);
 let body;try{body=await readBody(request,500000)}catch(e){return json({error:'Invalid request.'},400)}
 if(!body||typeof body!=='object')return json({error:'Invalid request.'},400);
 try{
  const read=()=>protectedRead(env,account,'chapter-study');
  let row=await read();
  if(path.endsWith('/read'))return json({account,state:row?JSON.parse(row.payload):null,serverTime:Date.now()});
  if(body.account!==account)return json({error:'Account changed.'},409);
  const incoming=ExtraStudyCore.normalize(body.state);if(!incoming)return json({error:'Invalid Chapter study progress.'},400);
  for(let i=0;i<5;i++){
   const state=ExtraStudyCore.merge(row?JSON.parse(row.payload):null,incoming),payload=JSON.stringify(state);
   if(row&&row.payload===payload)return json({account,state,serverTime:Date.now()});
   const result=row?await env.DB.prepare('UPDATE vocatech_extra_study_progress SET revision=?,payload=? WHERE user_id=? AND revision=?').bind(row.revision+1,payload,account,row.revision).run():
    await env.DB.prepare('INSERT INTO vocatech_extra_study_progress(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,1,payload).run();
   if(result.meta.changes===1)return json({account,state,serverTime:Date.now()});
   row=await read();
  }
  return json({error:'Retry sync.'},503);
 }catch(e){return json({error:'Chapter study cloud sync unavailable. Local progress is safe.'},503)}
}

// Shared browser/server model. These records never enter the custom quiz,
// Chapter 2 matching quiz or Chapter 3 exam storage.
const HitParadeCore=(()=>{
 const counts={sat:244,gre:200},decks=Object.keys(counts),LIMIT=30,ROUND=10,DAY=86400000,interval=[0,DAY,3*DAY,7*DAY];
 const empty=()=>Object.fromEntries(decks.map(d=>[d,{words:{},attempts:{}}]));
 const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const stamp=(n,now)=>Number.isSafeInteger(n)&&n>0&&n<=now+300000;
 const valid=(n,d)=>Number.isInteger(n)&&n>=1&&n<=counts[d];
 const order=(a,b)=>b.started-a.started||b.id.localeCompare(a.id);
 const attempts=s=>Object.values(s.attempts).sort(order);
 const keep=a=>Object.fromEntries(a.sort(order).slice(0,LIMIT).map(x=>[x.id,x]));
 function normalize(input,now=Date.now()){
  if(!obj(input)||Object.keys(input).length!==2)return null;
  const result=empty();
  for(const d of decks){
   const s=input[d];if(!obj(s)||!obj(s.words)||!obj(s.attempts)||Object.keys(s.words).length>counts[d]||Object.keys(s.attempts).length>LIMIT)return null;
   for(const [id,r] of Object.entries(s.words)){
    if(!valid(+id,d)||String(+id)!==id||!obj(r)||!stamp(r.at,now)||!Number.isInteger(r.level)||r.level<0||r.level>3)return null;
    result[d].words[id]={at:r.at,level:r.level};
   }
   for(const [id,a] of Object.entries(s.attempts)){
    if(!/^[a-zA-Z0-9-]{8,80}$/.test(id)||!obj(a)||a.id!==id||!stamp(a.started,now)||!Array.isArray(a.questions)||a.questions.length!==ROUND||!obj(a.answers)||Object.keys(a.answers).length>ROUND)return null;
    const questions=[],seen=new Set(),answers={};
    for(const q of a.questions){
     if(!obj(q)||!valid(q.word,d)||seen.has(q.word)||!Array.isArray(q.options)||q.options.length!==4||new Set(q.options).size!==4||!q.options.includes(q.word)||!q.options.every(x=>valid(x,d)))return null;
     questions.push({word:q.word,options:[...q.options]});seen.add(q.word);
    }
    for(const [i,r] of Object.entries(a.answers)){
     if(String(+i)!==i||!Number.isInteger(+i)||+i<0||+i>=ROUND||!obj(r)||!stamp(r.at,now)||r.at<a.started||!questions[i].options.includes(r.choice))return null;
     answers[i]={choice:r.choice,at:r.at};
    }
    result[d].attempts[id]={id,started:a.started,questions,answers};
   }
  }
  return result;
 }
 function latest(a,b){return !a?b:!b?a:b.at>a.at||(b.at===a.at&&b.level<a.level)?b:a}
 function mergeAttempt(a,b){
  if(!a||!b)return a||b;
  if(a.started!==b.started||JSON.stringify(a.questions)!==JSON.stringify(b.questions))return a.started<b.started||(a.started===b.started&&JSON.stringify(a.questions)<JSON.stringify(b.questions))?a:b;
  const answers={...a.answers};
  for(const [i,r] of Object.entries(b.answers)){const old=answers[i];if(!old||r.at<old.at||(r.at===old.at&&r.choice<old.choice))answers[i]=r}
  return {...a,answers};
 }
 function merge(a,b){
  if(!a||!b)return a||b||empty();
  const out=empty();
  for(const d of decks){
   for(const k of new Set([...Object.keys(a[d].words),...Object.keys(b[d].words)]))out[d].words[k]=latest(a[d].words[k],b[d].words[k]);
   out[d].attempts=keep([...new Set([...Object.keys(a[d].attempts),...Object.keys(b[d].attempts)])].map(k=>mergeAttempt(a[d].attempts[k],b[d].attempts[k])));
  }
  return out;
 }
 const complete=a=>!!a&&Object.keys(a.answers).length===a.questions.length;
 function grade(a){
  if(!complete(a))return null;
  const correct=a.questions.reduce((n,q,i)=>n+(a.answers[i].choice===q.word?1:0),0);
  return {correct,total:a.questions.length,percent:Math.round(correct*100/a.questions.length)};
 }
 const due=(r,now)=>!!r&&r.at+interval[r.level]<=now;
 function summary(s,d,now=Date.now()){
  const records=Object.values(s.words),all=attempts(s),history=all.filter(complete),seen=new Set();
  for(const a of all)for(const i of Object.keys(a.answers))seen.add(a.questions[i].word);
  return {total:counts[d],reviewed:records.length,known:records.filter(r=>r.level>=1).length,due:records.filter(r=>due(r,now)).length,tested:seen.size,completed:history.length,latest:grade(history[0]),best:history.length?Math.max(...history.map(a=>grade(a).percent)):null,history,active:all[0]&&!complete(all[0])?all[0]:null};
 }
 function learningOrder(s,d,now=Date.now()){
  const ids=Array.from({length:counts[d]},(_,i)=>i+1);
  const priority=i=>s.words[i]?due(s.words[i],now)?0:2:1;
  return ids.sort((a,b)=>priority(a)-priority(b)||(s.words[a]?.at||0)-(s.words[b]?.at||0)||a-b);
 }
 function rate(s,id,known,at){s.words[id]={at,level:known?Math.min(3,(s.words[id]?.level||0)+1):0}}
 function shuffle(a,random){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 function makeQuiz(s,entries,id,at,random=Math.random){
  const seen={};
  for(const a of attempts(s))for(const i of Object.keys(a.answers)){const w=a.questions[i].word;seen[w]=(seen[w]||0)+1}
  const ids=entries.map(x=>x.id).sort((a,b)=>(seen[a]||0)-(seen[b]||0)||a-b).slice(0,ROUND);
  const questions=shuffle(ids,random).map(word=>{
   const definitions=new Set([entries[word-1].meaning.trim().toLowerCase()]),options=[word];
   for(const e of shuffle(entries,random)){
    const def=e.meaning.trim().toLowerCase();
    if(options.length===4)break;
    if(!options.includes(e.id)&&!definitions.has(def)){options.push(e.id);definitions.add(def)}
   }
   if(options.length!==4)throw Error('Not enough distinct definitions');
   return {word,options:shuffle(options,random)};
  });
  const a={id,started:at,questions,answers:{}};s.attempts=keep([a,...attempts(s)]);return a;
 }
 return {counts,decks,LIMIT,ROUND,empty,normalize,merge,summary,learningOrder,rate,makeQuiz,complete,grade,attempts};
})();

async function hitParadeProgress(request,env,path){
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 if(request.headers.get('x-vocatech-hit-parade')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
 (origin&&origin!==new URL(request.url).origin&&site!=='same-origin')||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Invalid request.'},403);
 const account=studyOwner(request);if(!account)return json({error:'Sign in to sync Hit Parade progress.'},401);
 let body;try{body=await readBody(request,200000)}catch(e){return json({error:'Invalid request.'},400)}
 if(!body||typeof body!=='object')return json({error:'Invalid request.'},400);
 try{
  const read=()=>protectedRead(env,account,'sat-gre');
  let row=await read();
  if(path.endsWith('/read'))return json({account,state:row?JSON.parse(row.payload):null,serverTime:Date.now()});
  if(body.account!==account)return json({error:'Account changed.'},409);
  const incoming=HitParadeCore.normalize(body.state);if(!incoming)return json({error:'Invalid Hit Parade progress.'},400);
  for(let i=0;i<5;i++){
   const state=HitParadeCore.merge(row?JSON.parse(row.payload):null,incoming),payload=JSON.stringify(state);
   if(row&&row.payload===payload)return json({account,state,serverTime:Date.now()});
   const result=row?await env.DB.prepare('UPDATE vocatech_hit_parade_progress SET revision=?,payload=? WHERE user_id=? AND revision=?').bind(row.revision+1,payload,account,row.revision).run():
    await env.DB.prepare('INSERT INTO vocatech_hit_parade_progress(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,1,payload).run();
   if(result.meta.changes===1)return json({account,state,serverTime:Date.now()});
   row=await read();
  }
  return json({error:'Retry sync.'},503);
 }catch(e){return json({error:'Hit Parade cloud sync unavailable. Local progress is safe.'},503)}
}

const ORIGINAL_QUIZ_SCHEMA = {"1":{"count":11,"labels":"abcdefghijk"},"2":{"count":11,"labels":"abcdefghijk"},"3":{"count":9,"labels":"abcdefgh"},"4":{"count":9,"labels":"abcdefghi"},"5":{"count":11,"labels":"abcdefghijk"},"6":{"count":6,"labels":"abcdef"},"7":{"count":11,"labels":"abcdefghijk"},"8":{"count":10,"labels":"abcdefghij"},"9":{"count":10,"labels":"abcdefghij"},"10":{"count":10,"labels":"abcdefghij"},"11":{"count":9,"labels":"abcdefghi"},"12":{"count":9,"labels":"abcdefghi"},"13":{"count":6,"labels":"abcdef"},"14":{"count":8,"labels":"abcdefgh"},"15":{"count":10,"labels":"abcdefghij"},"16":{"count":6,"labels":"abcdef"},"17":{"count":16,"labels":"abcdefghijklmnop"},"18":{"count":12,"labels":"abcdefghijkl"},"19":{"count":9,"labels":"abcdefghi"},"20":{"count":10,"labels":"abcdefghij"},"21":{"count":10,"labels":"abcdefghij"},"22":{"count":12,"labels":"abcdefghijkl"},"23":{"count":9,"labels":"abcdefgh"},"24":{"count":9,"labels":"abcdefghi"},"25":{"count":9,"labels":"abcdefghi"},"26":{"count":10,"labels":"abcdefghij"},"27":{"count":8,"labels":"abcdefgh"},"28":{"count":10,"labels":"abcdefghij"},"29":{"count":5,"labels":"abcde"},"30":{"count":10,"labels":"abcdefghij"},"31":{"count":12,"labels":"abcdefghijkl"},"32":{"count":13,"labels":"abcdefghijklm"},"33":{"count":8,"labels":"abcdefgh"},"34":{"count":11,"labels":"abcdefghijk"},"35":{"count":3,"labels":"abc"},"36":{"count":10,"labels":"abcdefghij"},"37":{"count":7,"labels":"abcdefg"},"38":{"count":10,"labels":"abcdefghij"},"39":{"count":10,"labels":"abcdefghij"},"40":{"count":12,"labels":"abcdefghijkl"},"41":{"count":15,"labels":"abcdefghijklmno"},"42":{"count":11,"labels":"abcdefghijk"},"43":{"count":12,"labels":"abcdefghijkl"},"44":{"count":10,"labels":"abcdefghij"},"45":{"count":13,"labels":"abcdefghijklm"},"46":{"count":17,"labels":"abcdefghijklmnopq"},"47":{"count":12,"labels":"abcdefghijkl"},"48":{"count":7,"labels":"abcdefg"},"49":{"count":10,"labels":"abcdefghij"},"50":{"count":11,"labels":"abcdefghijk"},"51":{"count":10,"labels":"abcdefghij"},"52":{"count":11,"labels":"abcdefghijk"},"53":{"count":10,"labels":"abcdefghij"},"54":{"count":13,"labels":"abcdefghijklm"},"55":{"count":7,"labels":"abcdefg"},"56":{"count":16,"labels":"abcdefghijklmnop"},"57":{"count":11,"labels":"abcdefghijk"},"58":{"count":14,"labels":"abcdefghijklmn"},"59":{"count":12,"labels":"abcdefghijkl"},"60":{"count":15,"labels":"abcdefghijklmno"},"61":{"count":11,"labels":"abcdefghijk"},"62":{"count":14,"labels":"abcdefghijklmn"},"63":{"count":14,"labels":"abcdefghijklmn"},"64":{"count":12,"labels":"abcdefghijkl"},"65":{"count":11,"labels":"abcdefghijk"},"66":{"count":11,"labels":"abcdefghijk"},"67":{"count":11,"labels":"abcdefghijk"},"68":{"count":12,"labels":"abcdefghijkl"},"69":{"count":6,"labels":"abcdef"},"70":{"count":5,"labels":"abcde"},"71":{"count":10,"labels":"abcdefghij"},"72":{"count":10,"labels":"abcdefghij"},"73":{"count":11,"labels":"abcdefghijk"},"74":{"count":10,"labels":"abcdefghij"},"75":{"count":10,"labels":"abcdefghij"},"76":{"count":11,"labels":"abcdefghijk"},"77":{"count":11,"labels":"abcdefghijk"},"78":{"count":15,"labels":"abcdefghijklmn"},"79":{"count":11,"labels":"abcdefghijk"},"80":{"count":9,"labels":"abcdefghi"},"81":{"count":10,"labels":"abcdefghij"},"82":{"count":16,"labels":"abcdefghijklmno"},"83":{"count":10,"labels":"abcdefghij"},"84":{"count":15,"labels":"abcdefghijklmno"},"85":{"count":11,"labels":"abcdefghijk"},"86":{"count":4,"labels":"abcd"}};
// Original Chapter 2 matching quizzes have independent, per-quiz attempts.
// The Chapter 14 answer key is used only after submission.
const OriginalQuizCore=(()=>{
 const schema=quizzes=>Object.fromEntries(quizzes.map(q=>[q.number,{count:q.words.length,labels:q.bank.map(o=>o.label).join('')}]));
 const idOk=s=>typeof s==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(s);
 const stamp=(n,now)=>Number.isSafeInteger(n)&&n>0&&n<=now+300000;
 function normalize(s,map,now=Date.now()){
  if(!s||!s.selected||!Object.hasOwn(map,s.selected.v)||typeof s.selected.v!=='number'||!stamp(s.selected.at,now)||!s.quizzes||typeof s.quizzes!=='object'||Array.isArray(s.quizzes)||Object.keys(s.quizzes).length>86)return null;
  const out={selected:{v:s.selected.v,at:s.selected.at},quizzes:{}};
  for(const [n,a] of Object.entries(s.quizzes)){
   if(!Object.hasOwn(map,n)||!a||!idOk(a.id)||!stamp(a.started,now)||!(a.submitted===0||stamp(a.submitted,now))||!a.answers||typeof a.answers!=='object'||Array.isArray(a.answers)||Object.keys(a.answers).length>map[n].count)return null;
   const answers={};
   for(const [k,r] of Object.entries(a.answers)){
    if(!/^([1-9]\d*)$/.test(k)||Number(k)>map[n].count||!r||!stamp(r.at,now)||!(r.v===null||(typeof r.v==='string'&&r.v.length===1&&map[n].labels.includes(r.v))))return null;
    if(a.submitted&&r.at>a.submitted)return null;
    answers[k]={v:r.v,at:r.at};
   }
   out.quizzes[n]={id:a.id,started:a.started,submitted:a.submitted,answers};
  }
  return out;
 }
 function newer(a,b){if(!a)return b;if(!b)return a;return b.at>a.at||(b.at===a.at&&JSON.stringify(b.v)>JSON.stringify(a.v))?b:a}
 function mergeAttempt(a,b){
  if(!a||!b)return a||b||null;
  if(a.id!==b.id){
   // A deliberate retry (or an existing legacy attempt) must not be erased
   // by a first attempt created on a device that never saw the synced state.
   if(a.id.startsWith('initial-quiz-')!==b.id.startsWith('initial-quiz-'))return a.id.startsWith('initial-quiz-')?b:a;
   return b.started>a.started||(b.started===a.started&&b.id>a.id)?b:a;
  }
  if(a.submitted)return a;
  const out={...a,started:Math.min(a.started,b.started),submitted:b.submitted,answers:{}};
  for(const k of new Set([...Object.keys(a.answers),...Object.keys(b.answers)])){
   const old=a.answers[k],next=b.answers[k],record=newer(old&&(!b.submitted||old.at<=b.submitted)?old:null,next);
   if(record)out.answers[k]=record;
  }
  return out;
 }
 function merge(a,b){
  if(!a||!b)return a||b||null;
  const out={selected:newer(a.selected,b.selected),quizzes:{}};
  for(const k of new Set([...Object.keys(a.quizzes),...Object.keys(b.quizzes)]))out.quizzes[k]=mergeAttempt(a.quizzes[k],b.quizzes[k]);
  return out;
 }
 function grade(a,key){
  if(!a?.submitted)return null;
  let correct=0,incorrect=0,unanswered=0;
  for(let i=0;i<key.length;i++){const v=a.answers[i+1]?.v;if(v==null)unanswered++;else if(v===key[i])correct++;else incorrect++}
  return {correct,incorrect,unanswered,total:key.length,percent:100*correct/key.length};
 }
 return {schema,normalize,merge,grade};
})();

// Separate durable progress table for original matching quizzes, not custom quizzes or exams.
async function originalQuizProgress(request,env,path){
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 if(request.headers.get('x-vocatech-original-quiz')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
  (origin&&origin!==new URL(request.url).origin&&site!=='same-origin')||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Invalid quiz request.'},403);
 const account=studyOwner(request);
 if(!account)return json({error:'Sign in to sync original quizzes.'},401);
 let body;try{body=await readBody(request,120000)}catch(e){return json({error:'Invalid request.'},400)}
 if(!body||typeof body!=='object')return json({error:'Invalid request.'},400);
 try{
  const read=()=>protectedRead(env,account,'quick-quizzes');
  let row=await read();
  if(path.endsWith('/read'))return json({account,state:row?JSON.parse(row.payload):null,serverTime:Date.now()});
  if(body.account!==account)return json({error:'Account changed.'},409);
  const incoming=OriginalQuizCore.normalize(body.state,ORIGINAL_QUIZ_SCHEMA);
  if(!incoming)return json({error:'Invalid quiz progress.'},400);
  for(let i=0;i<5;i++){
   const state=OriginalQuizCore.merge(row?JSON.parse(row.payload):null,incoming),payload=JSON.stringify(state);
   if(row&&row.payload===payload)return json({account,state,serverTime:Date.now()});
   const result=row?await env.DB.prepare('UPDATE vocatech_original_quiz_progress SET revision=?,payload=? WHERE user_id=? AND revision=?').bind(row.revision+1,payload,account,row.revision).run():
    await env.DB.prepare('INSERT INTO vocatech_original_quiz_progress(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,1,payload).run();
   if(result.meta.changes===1)return json({account,state,serverTime:Date.now()});
   row=await read();
  }
  return json({error:'Retry sync.'},503);
 }catch(e){return json({error:'Quiz sync temporarily unavailable. Local progress is safe.'},503)}
}

const EXAM_SCHEMA = {"1-1":"abcde","1-2":"abcde","1-3":"abcde","1-4":"abcde","1-5":"abcde","2-1":"abcdefghij","2-2":"abcdefghij","2-3":"abcdefghij","2-4":"abcdefghij","2-5":"abcdefghij","2-6":"abcdefghij","2-7":"abcdefghij","2-8":"abcdefghij","2-9":"abcdefghij","2-10":"abcdefghij","3-1":"abcd","3-2":"abcd","3-3":"abcd","3-4":"abcd","3-5":"abcd","3-6":"abcd","3-7":"abcd","3-8":"abcd","3-9":"abcd","3-10":"abcd","4-1":"SOU","4-2":"SOU","4-3":"SOU","4-4":"SOU","4-5":"SOU","4-6":"SOU","4-7":"SOU","4-8":"SOU","4-9":"SOU","4-10":"SOU","5-1":"abcde","5-2":"abcde","5-3":"abcde","5-4":"abcde","5-5":"abcde","6-1":"SOU","6-2":"SOU","6-3":"SOU","6-4":"SOU","6-5":"SOU","6-6":"SOU","6-7":"SOU","6-8":"SOU","6-9":"SOU","6-10":"SOU","7-1":"abcd","7-2":"abcd","7-3":"abcd","7-4":"abcd","7-5":"abcd","7-6":"abcd","7-7":"abcd","7-8":"abcd","7-9":"abcd","7-10":"abcd","8-1":"SOU","8-2":"SOU","8-3":"SOU","8-4":"SOU","8-5":"SOU","8-6":"SOU","8-7":"SOU","8-8":"SOU","8-9":"SOU","8-10":"SOU","9-1":"abcde","9-2":"abcde","9-3":"abcde","9-4":"abcde","9-5":"abcde","10-1":"SOU","10-2":"SOU","10-3":"SOU","10-4":"SOU","10-5":"SOU","10-6":"SOU","10-7":"SOU","10-8":"SOU","10-9":"SOU","10-10":"SOU","11-1":"SOU","11-2":"SOU","11-3":"SOU","11-4":"SOU","11-5":"SOU","11-6":"SOU","11-7":"SOU","11-8":"SOU","11-9":"SOU","11-10":"SOU","12-1":"abcd","12-2":"abcd","12-3":"abcd","12-4":"abcd","12-5":"abcd","12-6":"abcd","12-7":"abcd","12-8":"abcd","12-9":"abcd","12-10":"abcd","13-1":"SOU","13-2":"SOU","13-3":"SOU","13-4":"SOU","13-5":"SOU","13-6":"SOU","13-7":"SOU","13-8":"SOU","13-9":"SOU","13-10":"SOU","14-1":"abcde","14-2":"abcde","14-3":"abcde","14-4":"abcde","14-5":"abcde","15-1":"abcdefghij","15-2":"abcdefghij","15-3":"abcdefghij","15-4":"abcdefghij","15-5":"abcdefghij","15-6":"abcdefghij","15-7":"abcdefghij","15-8":"abcdefghij","15-9":"abcdefghij","15-10":"abcdefghij","16-1":"SOU","16-2":"SOU","16-3":"SOU","16-4":"SOU","16-5":"SOU","16-6":"SOU","16-7":"SOU","16-8":"SOU","16-9":"SOU","16-10":"SOU","17-1":"abcd","17-2":"abcd","17-3":"abcd","17-4":"abcd","17-5":"abcd","17-6":"abcd","17-7":"abcd","17-8":"abcd","17-9":"abcd","17-10":"abcd","18-1":"SOU","18-2":"SOU","18-3":"SOU","18-4":"SOU","18-5":"SOU","18-6":"SOU","18-7":"SOU","18-8":"SOU","18-9":"SOU","18-10":"SOU","19-1":"abcde","19-2":"abcde","19-3":"abcde","19-4":"abcde","19-5":"abcde","20-1":"SOU","20-2":"SOU","20-3":"SOU","20-4":"SOU","20-5":"SOU","20-6":"SOU","20-7":"SOU","20-8":"SOU","20-9":"SOU","20-10":"SOU","21-1":"abcd","21-2":"abcd","21-3":"abcd","21-4":"abcd","21-5":"abcd","21-6":"abcd","21-7":"abcd","21-8":"abcd","21-9":"abcd","21-10":"abcd","22-1":"SOU","22-2":"SOU","22-3":"SOU","22-4":"SOU","22-5":"SOU","22-6":"SOU","22-7":"SOU","22-8":"SOU","22-9":"SOU","22-10":"SOU","23-1":"abcde","23-2":"abcde","23-3":"abcde","23-4":"abcde","23-5":"abcde","24-1":"SOU","24-2":"SOU","24-3":"SOU","24-4":"SOU","24-5":"SOU","24-6":"SOU","24-7":"SOU","24-8":"SOU","24-9":"SOU","24-10":"SOU","25-1":"abcd","25-2":"abcd","25-3":"abcd","25-4":"abcd","25-5":"abcd","25-6":"abcd","25-7":"abcd","25-8":"abcd","25-9":"abcd","25-10":"abcd","26-1":"SOU","26-2":"SOU","26-3":"SOU","26-4":"SOU","26-5":"SOU","26-6":"SOU","26-7":"SOU","26-8":"SOU","26-9":"SOU","26-10":"SOU","27-1":"abcde","27-2":"abcde","27-3":"abcde","27-4":"abcde","27-5":"abcde","28-1":"SOU","28-2":"SOU","28-3":"SOU","28-4":"SOU","28-5":"SOU","28-6":"SOU","28-7":"SOU","28-8":"SOU","28-9":"SOU","28-10":"SOU","29-1":"abcd","29-2":"abcd","29-3":"abcd","29-4":"abcd","29-5":"abcd","29-6":"abcd","29-7":"abcd","29-8":"abcd","29-9":"abcd","29-10":"abcd","30-1":"SOU","30-2":"SOU","30-3":"SOU","30-4":"SOU","30-5":"SOU","30-6":"SOU","30-7":"SOU","30-8":"SOU","30-9":"SOU","30-10":"SOU","31-1":"abcde","31-2":"abcde","31-3":"abcde","31-4":"abcde","31-5":"abcde","32-1":"SOU","32-2":"SOU","32-3":"SOU","32-4":"SOU","32-5":"SOU","32-6":"SOU","32-7":"SOU","32-8":"SOU","32-9":"SOU","32-10":"SOU","33-1":"abcd","33-2":"abcd","33-3":"abcd","33-4":"abcd","33-5":"abcd","33-6":"abcd","33-7":"abcd","33-8":"abcd","33-9":"abcd","33-10":"abcd","34-1":"SOU","34-2":"SOU","34-3":"SOU","34-4":"SOU","34-5":"SOU","34-6":"SOU","34-7":"SOU","34-8":"SOU","34-9":"SOU","34-10":"SOU","35-1":"abcdefghij","35-2":"abcdefghij","35-3":"abcdefghij","35-4":"abcdefghij","35-5":"abcdefghij","35-6":"abcdefghij","35-7":"abcdefghij","35-8":"abcdefghij","35-9":"abcdefghij","35-10":"abcdefghij","36-1":"SOU","36-2":"SOU","36-3":"SOU","36-4":"SOU","36-5":"SOU","36-6":"SOU","36-7":"SOU","36-8":"SOU","36-9":"SOU","36-10":"SOU","37-1":"abcde","37-2":"abcde","37-3":"abcde","37-4":"abcde","37-5":"abcde","38-1":"SOU","38-2":"SOU","38-3":"SOU","38-4":"SOU","38-5":"SOU","38-6":"SOU","38-7":"SOU","38-8":"SOU","38-9":"SOU","38-10":"SOU","39-1":"abcd","39-2":"abcd","39-3":"abcd","39-4":"abcd","39-5":"abcd","39-6":"abcd","39-7":"abcd","39-8":"abcd","39-9":"abcd","39-10":"abcd","40-1":"SOU","40-2":"SOU","40-3":"SOU","40-4":"SOU","40-5":"SOU","40-6":"SOU","40-7":"SOU","40-8":"SOU","40-9":"SOU","40-10":"SOU","41-1":"abcde","41-2":"abcde","41-3":"abcde","41-4":"abcde","41-5":"abcde","42-1":"SOU","42-2":"SOU","42-3":"SOU","42-4":"SOU","42-5":"SOU","42-6":"SOU","42-7":"SOU","42-8":"SOU","42-9":"SOU","42-10":"SOU","43-1":"abcd","43-2":"abcd","43-3":"abcd","43-4":"abcd","43-5":"abcd","43-6":"abcd","43-7":"abcd","43-8":"abcd","43-9":"abcd","43-10":"abcd","44-1":"abcdefghij","44-2":"abcdefghij","44-3":"abcdefghij","44-4":"abcdefghij","44-5":"abcdefghij","44-6":"abcdefghij","44-7":"abcdefghij","44-8":"abcdefghij","44-9":"abcdefghij","44-10":"abcdefghij","45-1":"SOU","45-2":"SOU","45-3":"SOU","45-4":"SOU","45-5":"SOU","45-6":"SOU","45-7":"SOU","45-8":"SOU","45-9":"SOU","45-10":"SOU","46-1":"abcde","46-2":"abcde","46-3":"abcde","46-4":"abcde","46-5":"abcde","47-1":"SOU","47-2":"SOU","47-3":"SOU","47-4":"SOU","47-5":"SOU","47-6":"SOU","47-7":"SOU","47-8":"SOU","47-9":"SOU","47-10":"SOU","48-1":"abcde","48-2":"abcde","48-3":"abcde","48-4":"abcde","48-5":"abcde"};
// Shared by the exam UI and authenticated sync endpoint. Grading uses the supplied official key, separate from attempt storage.
const ExamCore = (() => {
  const validId = s => typeof s==='string' && /^[a-zA-Z0-9-]{8,80}$/.test(s);
  const stamp = (n,now) => Number.isSafeInteger(n)&&n>0&&n<=now+300000;
  const id = (d,q) => d+'-'+q;
  function schema(drills){
    const map={};
    for(const d of drills)for(const q of d.questions)map[id(d.number,q.number)]=d.type==='COMPLETIONS'?'abcde':d.type==='BUDDY CHECK'?'abcdefghij':d.type==='ODD MAN OUT'?'abcd':'SOU';
    return map;
  }
  function normalize(s,map,now=Date.now()){
    if(!s||!validId(s.id)||!stamp(s.started,now)||!Number.isInteger(s.drill)||s.drill<1||s.drill>48||!stamp(s.drillAt,now)||!(s.submitted===0||stamp(s.submitted,now))||!s.answers||!s.flags)return null;
    const result={id:s.id,started:s.started,drill:s.drill,drillAt:s.drillAt,submitted:s.submitted,answers:{},flags:{}};
    for(const field of ['answers','flags']){
      const records=s[field];
      if(typeof records!=='object'||Array.isArray(records)||Object.keys(records).length>420)return null;
      for(const [k,r] of Object.entries(records)){
        if(!Object.hasOwn(map,k)||!r||!stamp(r.at,now)||!(field==='answers'?(r.v===null||(typeof r.v==='string'&&r.v.length===1&&map[k].includes(r.v))):typeof r.v==='boolean'))return null;
        result[field][k]={v:r.v,at:r.at};
      }
    }
    return result;
  }
  function newer(a,b){if(!a)return b;if(!b)return a;return b.at>a.at||(b.at===a.at&&JSON.stringify(b.v)>JSON.stringify(a.v))?b:a;}
  function merge(a,b){
    if(!a||!b)return a||b||null;
    if(a.id!==b.id)return b.started>a.started||(b.started===a.started&&b.id>a.id)?b:a;
    // Submission freezes this attempt; a stale offline client may not overwrite it.
    if(a.submitted)return a;
    const cursor=newer({v:a.drill,at:a.drillAt},{v:b.drill,at:b.drillAt});
    const out={...a,submitted:b.submitted,drill:b.submitted?b.drill:cursor.v,drillAt:b.submitted?b.drillAt:cursor.at,answers:{},flags:{}};
    for(const field of ['answers','flags'])for(const key of new Set([...Object.keys(a[field]),...Object.keys(b[field])])){
      const prior=a[field][key],next=b[field][key];
      const record=newer(prior&&(!b.submitted||prior.at<=b.submitted)?prior:null,next);
      if(record)out[field][key]=record;
    }
    return out;
  }
  // Never expose marks for an in-progress attempt. Scores are derived, not
  // stored or synced, so existing saved attempts are graded automatically.
  function grade(state,key,ids=Object.keys(key)){
    if(!state?.submitted)return null;
    let correct=0,incorrect=0,unanswered=0;
    for(const id of ids){
      const answer=state.answers[id]?.v;
      if(answer==null)unanswered++;
      else if(answer===key[id])correct++;
      else incorrect++;
    }
    return {correct,incorrect,unanswered,total:ids.length,percent:ids.length?100*correct/ids.length:0};
  }
  return {id,schema,normalize,merge,grade};
})();

// A separate record prevents exam synchronization from touching custom vocabulary.
async function examProgress(request,env,path){
  if(request.method!=='POST')return json({error:'Use POST.'},405);
  const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
  if(request.headers.get('x-vocatech-exam')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
    (origin&&origin!==new URL(request.url).origin&&site!=='same-origin')||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Invalid exam request.'},403);
  const account=studyOwner(request);
  if(!account)return json({error:'Sign in to sync exam progress.'},401);
  let body;try{body=await readBody(request,100000);}catch(e){return json({error:'Invalid exam request.'},400);}
  if(!body||typeof body!=='object')return json({error:'Invalid exam request.'},400);
  try{
    const read=()=>protectedRead(env,account,'final-exam');
    let row=await read();
    if(path.endsWith('/read'))return json({account,state:row?JSON.parse(row.payload):null,serverTime:Date.now()});
    if(body.account!==account)return json({error:'Account changed.'},409);
    const incoming=ExamCore.normalize(body.state,EXAM_SCHEMA);
    if(!incoming)return json({error:'Invalid exam state.'},400);
    for(let i=0;i<5;i++){
      const state=ExamCore.merge(row?JSON.parse(row.payload):null,incoming);
      const payload=JSON.stringify(state);
      if(row&&row.payload===payload)return json({account,state,serverTime:Date.now()});
      const result=row?await env.DB.prepare('UPDATE vocatech_exam_progress SET revision=?,payload=? WHERE user_id=? AND revision=?').bind(row.revision+1,payload,account,row.revision).run():
        await env.DB.prepare('INSERT INTO vocatech_exam_progress(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,1,payload).run();
      if(result.meta.changes===1)return json({account,state,serverTime:Date.now()});
      row=await read();
    }
    return json({error:'Please retry sync.'},503);
  }catch(e){return json({error:'Exam sync temporarily unavailable. Local answers are safe.'},503);}
}

const window = {VocaBook:{stories:{"QZ1":{},"QZ2":{},"QZ3":{},"QZ4":{},"QZ5":{},"QZ6":{},"QZ7":{},"QZ8":{},"QZ9":{},"QZ10":{},"QZ11":{},"QZ12":{},"QZ13":{},"QZ14":{},"QZ15":{},"QZ16":{},"QZ17":{},"QZ18":{},"QZ19":{},"QZ20":{},"QZ21":{},"QZ22":{},"QZ23":{},"QZ24":{},"QZ25":{},"QZ26":{},"QZ27":{},"QZ28":{},"QZ29":{},"QZ30":{},"QZ31":{},"QZ32":{},"QZ33":{},"QZ34":{},"QZ35":{},"QZ36":{},"QZ37":{},"QZ38":{},"QZ39":{},"QZ40":{},"QZ41":{},"QZ42":{},"QZ43":{},"QZ44":{},"QZ45":{},"QZ46":{},"QZ47":{},"QZ48":{},"QZ49":{},"QZ50":{},"QZ51":{},"QZ52":{},"QZ53":{},"QZ54":{},"QZ55":{},"QZ56":{},"QZ57":{},"QZ58":{},"QZ59":{},"QZ60":{},"QZ61":{},"QZ62":{},"QZ63":{},"QZ64":{},"QZ65":{},"QZ66":{},"QZ67":{},"QZ68":{},"QZ69":{},"QZ70":{},"QZ71":{},"QZ72":{},"QZ73":{},"QZ74":{},"QZ75":{},"QZ76":{},"QZ77":{},"QZ78":{},"QZ79":{},"QZ80":{},"QZ81":{},"QZ82":{},"QZ83":{},"QZ84":{},"QZ85":{},"QZ86":{}}}};
/* VocaTech I core logic - pure data/logic helpers shared by the UI and tests. */
(function (global) {
  'use strict';

  var QUIZ_COUNT = 86;
  var OTHER_QUIZ = 'OTHER';
  var STORAGE_VERSION = 2;
  var APP_NAME = 'VocaTech I';
  var LEGACY_APP_NAME = 'VocaTech';
  var MODES = ['word-sentence', 'words-only', 'definitions', 'sentences-only', 'recall', 'story'];
  var STORY_WORD_ID = 'STORY';
  var THEMES = ['system', 'light', 'dark', 'sepia'];
  var PARTS_OF_SPEECH = ['Noun', 'Pronoun', 'Adjective', 'Verb', 'Adverb', 'Preposition', 'Conjunction', 'Interjection'];

  // Resolve a stored theme preference ('system' | 'light' | 'dark' | 'sepia')
  // to the concrete theme that should be displayed. Unknown values fall back
  // to System Default.
  function resolveTheme(preference, systemPrefersDark) {
    if (preference === 'dark') { return 'dark'; }
    if (preference === 'light') { return 'light'; }
    if (preference === 'sepia') { return 'sepia'; }
    return systemPrefersDark ? 'dark' : 'light';
  }

  var QZ1_STARTERS = [
    { word: 'abash', meaning: 'to make someone feel embarrassed or ashamed', example: 'The sudden applause seemed to abash the shy speaker, who stared at the podium in silence.', usage: 'Her elder cousins abashed her by commenting on her shyness.' },
    { word: 'abate', meaning: 'to lessen in force or intensity', example: 'By midnight the howling wind began to abate, and the shutters stopped rattling.', usage: 'By the weekend, the storms had abated.' },
    { word: 'abdicate', meaning: 'to give up a throne, duty, or responsibility formally', example: 'Rather than face a rebellion, the aging king chose to abdicate and retire to a quiet coastal estate.', usage: 'She abdicated all responsibility for the project.' },
    { word: 'aberration', meaning: 'a temporary departure from what is normal or expected', example: 'The warm spell in December was an aberration that confused the garden\'s early bulbs.', usage: 'I\'m sorry I\'m late - I had a mental aberration and forgot we had a meeting today.' },
    { word: 'abhor', meaning: 'to dislike something intensely', example: 'She abhors the waste of fresh water and refuses to leave the tap running.', usage: 'His opponent abhors the death penalty.' },
    { word: 'abject', meaning: 'extremely bad or severe; without dignity', example: 'After losing his job, he fell into abject poverty and slept in the station.', usage: 'They live in abject poverty.' },
    { word: 'abnegate', meaning: 'to give up or deny oneself something desired', example: 'To finish the novel, he had to abnegate his evening habit of watching television.', usage: 'We would be abnegating our responsibilities.' },
    { word: 'abortive', meaning: 'unsuccessful or cut short before completion', example: 'Their abortive attempt to build a raft ended with two soaked volunteers on the riverbank.', usage: 'He made two abortive attempts on the French throne.' },
    { word: 'abridge', meaning: 'to shorten a text while keeping its main points', example: 'The publisher decided to abridge the long memoir for readers who prefer a shorter edition.', usage: 'The book was abridged for children.' },
    { word: 'absolute', meaning: 'complete and without limits or exceptions', example: 'The captain had absolute authority over the vessel once it left the harbor.', usage: 'His room is an absolute dump!' },
    { word: 'absolve', meaning: 'to clear someone of blame or guilt', example: 'The review board voted to absolve the engineer of any fault in the accident.', usage: 'He was absolved of all wrongdoing.' }
  ];

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isList(value) {
    return Object.prototype.toString.call(value) === '[object Array]';
  }

  function trim(s) {
    return String(s === null || s === undefined ? '' : s).replace(/^\s+|\s+$/g, '');
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makeId(prefix, len) {
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var out = prefix || '';
    var i;
    for (i = 0; i < (len || 8); i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  function pad2(n) {
    n = String(n);
    return n.length < 2 ? '0' + n : n;
  }

  function quizIdForNumber(n) {
    return 'QZ' + n;
  }

  function quizNumber(quizId) {
    if (quizId === OTHER_QUIZ) { return null; }
    var m = /^QZ(\d+)$/.exec(String(quizId || ''));
    return m ? parseInt(m[1], 10) : null;
  }

  function quizLabel(quizId) {
    if (quizId === OTHER_QUIZ) { return 'Other words'; }
    if (quizId === 'LEARN') { return 'Flashcard recall'; }
    if (quizId === 'MISSED') { return 'Missed review'; }
    if (quizId === 'MASTERED') { return 'Mastered practice'; }
    if (quizId === 'MISTAKES') { return 'Session mistakes retry'; }
    var n = quizNumber(quizId);
    return n ? 'Quick Quiz ' + n : String(quizId);
  }

  function displayQuizLabel(quizId, state) {
    var names = state && state.settings && state.settings.quizNames;
    var label = quizLabel(quizId);
    return names && names[quizId] ? label + ' · ' + names[quizId] : label;
  }

  function normalizeSessionQuizId(raw) {
    if (raw === 'LEARN') { return 'LEARN'; }
    if (raw === 'MISSED') { return 'MISSED'; }
    if (raw === 'MASTERED') { return 'MASTERED'; }
    if (raw === 'MISTAKES') { return 'MISTAKES'; }
    return normalizeQuizKey(raw);
  }

  function wordIdFor(quizId, n) {
    return quizId + '- ' + n;
  }

  function parseWordNumber(id) {
    var m = /-\s*(\d+)\s*$/.exec(String(id || ''));
    return m ? parseInt(m[1], 10) : 0;
  }

  function getQuizIds(state) {
    var ids = [];
    var i;
    for (i = 1; i <= QUIZ_COUNT; i++) { ids.push(quizIdForNumber(i)); }
    if (state && state.quizzes) Object.keys(state.quizzes).filter(function(k){return /^QZ[1-9]\d*$/.test(k) && ids.indexOf(k)<0;}).sort(function(a,b){return quizNumber(a)-quizNumber(b);}).forEach(function(k){ids.push(k);});
    ids.push(OTHER_QUIZ);
    return ids;
  }

  function normalizeQuizKey(raw) {
    if (raw === null || raw === undefined) { return OTHER_QUIZ; }
    var s = trim(raw);
    if (!s) { return OTHER_QUIZ; }
    var upper = s.toUpperCase().replace(/\s+/g, ' ');
    if (upper === 'OTHER' || upper === 'OTHER WORDS' || upper === 'UNASSIGNED' || upper === 'LEGACY') {
      return OTHER_QUIZ;
    }
    var m = /^QZ\s*0*(\d+)$/.exec(upper);
    if (!m) { m = /^QUICK\s+QUIZ\s+0*(\d+)$/.exec(upper); }
    if (!m) { m = /^QUIZ\s+0*(\d+)$/.exec(upper); }
    if (!m && /^\d+$/.test(s)) {
      var only = parseInt(s, 10);
      if (only >= 1 && Number.isSafeInteger(only)) { return quizIdForNumber(only); }
    }
    if (m) {
      var n = parseInt(m[1], 10);
      if (n >= 1 && Number.isSafeInteger(n)) { return quizIdForNumber(n); }
    }
    return OTHER_QUIZ;
  }

  function createEmptyState() {
    var st = {
      version: STORAGE_VERSION,
      quizzes: {},
      history: [],
      missed: {},
      pausedSession: null,
      settings: { currentQuiz: 'QZ1', wordsGroup: { quizId: 'QZ1', changedAt: 0 }, mode: 'word-sentence', typingPunctuation: true, theme: 'system', showPartsOfSpeech: true, dailyGoal: 10, learnMethod: 'smart' }
    };
    var ids = getQuizIds();
    var i;
    for (i = 0; i < ids.length; i++) { st.quizzes[ids[i]] = []; }
    return st;
  }

  function createDefaultState() {
    var st = createEmptyState();
    var i, item;
    for (i = 0; i < QZ1_STARTERS.length; i++) {
      item = {
        id: wordIdFor('QZ1', i + 1),
        word: QZ1_STARTERS[i].word,
        meaning: QZ1_STARTERS[i].meaning,
        example: QZ1_STARTERS[i].example,
        usage: QZ1_STARTERS[i].usage,
        variants: [],
        partsOfSpeech: [],
        masteryPasses: 0,
        status: 'active'
      };
      st.quizzes.QZ1.push(item);
    }
    return st;
  }

  // Merge the book by spelling within each quiz. An installed index can be
  // edited or deleted without reappearing on the next load.
  function installBook(state) {
    if (state.settings.bookEdition === 2) { return false; }
    var upgrade = state.settings.bookEdition === 1;
    global.VocaBook.quizzes.forEach(function (words, index) {
      var quizId = quizIdForNumber(index + 1);
      var quiz = state.quizzes[quizId];
      words.forEach(function (word, position) {
        var existing = findWordIndexByWord(quiz, word);
        if (upgrade && (existing < 0 || !quiz[existing].bookNumber)) { return; }
        var item = existing < 0 ? addWord(state, quizId, word).item : quiz[existing];
        item.bookNumber = position + 1;
        var study = global.VocaBook.study[word];
        if (!item.meaning) { item.meaning = study[0]; }
        if (!item.example) { item.example = study[1]; }
      });
      quiz.sort(function (a, b) {
        return (a.bookNumber || Infinity) - (b.bookNumber || Infinity);
      });
    });
    state.settings.bookEdition = 2;
    return true;
  }

  // One-time backfill of blank Quick Quiz 1 starter fields in existing saved
  // data. Saved meanings, examples, and usage sentences are never replaced,
  // and fields cleared later stay cleared once the backfill has run.
  function fillQuickQuiz1StarterFields(state) {
    if (!state || !state.settings || state.settings.qz1SentencesEdition === 1) { return false; }
    state.settings.qz1SentencesEdition = 1;
    var quiz = state.quizzes && state.quizzes.QZ1;
    if (!isList(quiz)) { return true; }
    var starters = {};
    var i, starter, item, word;
    for (i = 0; i < QZ1_STARTERS.length; i++) {
      starters[QZ1_STARTERS[i].word.toLowerCase()] = QZ1_STARTERS[i];
    }
    for (i = 0; i < quiz.length; i++) {
      item = quiz[i];
      if (!item || typeof item !== 'object') { continue; }
      word = trim(item.word).toLowerCase();
      starter = starters[word];
      if (!starter) { continue; }
      if (!trim(item.example)) { item.example = starter.example; }
      if (!trim(item.usage)) { item.usage = starter.usage; }
    }
    return true;
  }

  function dictionaryEntry(word) {
    var entries = global.VocaBook && global.VocaBook.entries;
    var key = trim(word).toLowerCase();
    return entries && has(entries, key) ? entries[key] : null;
  }

  // ---------- Markdown book content helpers ----------
  // Stories are keyed by quiz ID (one memory story per quiz), typing rows by
  // quiz ID and numbered position, and dictionary notes by quiz ID. The index
  // key (quiz number, position) stays separate from saved app word IDs.
  function getBookMeta() {
    var meta = global.VocaBook && global.VocaBook.meta;
    return meta && typeof meta === 'object' ? meta : null;
  }

  function getStory(quizId) {
    var stories = global.VocaBook && global.VocaBook.stories;
    var id = normalizeQuizKey(quizId);
    return stories && has(stories, id) && stories[id] && typeof stories[id] === 'object' ? stories[id] : null;
  }

  function getStoryText(quizId) {
    var story = getStory(quizId);
    if (!story) { return ''; }
    var text = typeof story.text === 'string' ? story.text : '';
    return text || parseStoryMarkdown(story.markdown || '').text;
  }

  function getStoryTypingTarget(quizId, typingPunctuation) {
    return getTypingTarget({ text: singleLine(getStoryText(quizId)) }, 'story', true, typingPunctuation);
  }

  // Return the story prompt pieces used by Story practice: plain typing target
  // (headwords and all) plus bold character ranges for visual emphasis.
  function getStoryPrompt(quizId) {
    var story = getStory(quizId);
    if (!story) { return null; }
    var markdown = typeof story.markdown === 'string' && story.markdown ? story.markdown : getStoryText(quizId);
    var parsed = parseStoryMarkdown(markdown);
    return {
      title: typeof story.title === 'string' ? story.title : '',
      text: singleLine(parsed.text),
      boldRanges: parsed.boldRanges
    };
  }

  // Split the limited Markdown used in memory stories (**bold** target words)
  // into plain text plus bold character ranges for the typing prompt.
  function parseStoryMarkdown(markdown) {
    var parts = String(markdown === null || markdown === undefined ? '' : markdown).split('**');
    var text = '';
    var ranges = [];
    var i, chunk;
    for (i = 0; i < parts.length; i++) {
      chunk = parts[i];
      if (!chunk) { continue; }
      if (i % 2 === 1) {
        ranges.push({ start: text.length, end: text.length + chunk.length });
      }
      text += chunk;
    }
    return { text: text, boldRanges: ranges };
  }

  function getTypingRow(quizId, position) {
    var typing = global.VocaBook && global.VocaBook.typing;
    var rows = typing ? typing[normalizeQuizKey(quizId)] : null;
    var pos = parseInt(position, 10);
    if (!rows || !isList(rows) || isNaN(pos) || pos < 1 || pos > rows.length) { return null; }
    return rows[pos - 1];
  }

  function getTypingRowForItem(item) {
    if (!item || typeof item !== 'object') { return null; }
    if (!Number.isSafeInteger(item.bookNumber)) { return null; }
    var row = getTypingRow(quizIdFromWordId(item.id), item.bookNumber);
    if (!row) { return null; }
    if (trim(row.word).toLowerCase() !== trim(item.word).toLowerCase()) { return null; }
    return row;
  }

  function getTypingSentence(item) {
    if (!item || typeof item !== 'object') { return ''; }
    var row = getTypingRowForItem(item);
    if (row && trim(row.sentence)) { return trim(row.sentence); }
    return trim(item.example);
  }

  function getLookupLinks(item) {
    var row = getTypingRowForItem(item);
    if (!row || !row.links) { return []; }
    var out = [];
    if (row.links.cambridge) { out.push({ label: 'Cambridge', url: row.links.cambridge }); }
    if (row.links.oxford) { out.push({ label: 'Oxford', url: row.links.oxford }); }
    if (row.links.wiktionary) { out.push({ label: 'Wiktionary', url: row.links.wiktionary }); }
    return out;
  }

  // Small manually verified starter set of UK phonetic facts, not a dictionary/audio mirror.
  var STARTER_UK_IPA = {
    abash:'/əˈbæʃ/', abate:'/əˈbeɪt/', abdicate:'/ˈæb.dɪ.keɪt/',
    aberration:'/ˌæb.əˈreɪ.ʃən/', abhor:'/əˈbhɔː(r)/, /əˈbɔː(r)/',
    abject:'/ˈæb.dʒekt/', abnegate:'/ˈæb.nɪ.ɡeɪt/', abortive:'/əˈbɔː.tɪv/',
    abridge:'/əˈbrɪdʒ/', absolute:'/ˈæb.sə.luːt/', absolve:'/əbˈzɒlv/'
  };
  function validPronunciationNote(raw) {
    return !!raw && typeof raw === 'object' && !isList(raw) &&
      typeof raw.ipa === 'string' && raw.ipa.length <= 120 && !!trim(raw.ipa) &&
      !/[\u0000-\u001f\u007f]/.test(raw.ipa) &&
      ['cambridge','oxford','personal'].indexOf(raw.source) >= 0;
  }
  function getPronunciation(item) {
    var word=trim(item && item.word), lower=word.toLowerCase();
    var starter=Object.prototype.hasOwnProperty.call(STARTER_UK_IPA,lower)?STARTER_UK_IPA[lower]:'';
    var cambridge='https://dictionary.cambridge.org/search/english/direct/?q='+encodeURIComponent(word);
    var oxford='https://www.oxfordlearnersdictionaries.com/search/english/?q='+encodeURIComponent(word);
    // Exact pronunciation pages for verified entries; official search for every other word.
    if(starter)cambridge='https://dictionary.cambridge.org/pronunciation/english/'+encodeURIComponent(lower);
    var note=item&&validPronunciationNote(item.pronunciation)?item.pronunciation:null;
    return {ipa:note?note.ipa:starter,source:note?note.source:starter?'cambridge':'',
      personal:!!note,cambridgeUrl:cambridge,oxfordUrl:oxford};
  }

  function getUsageNotes(quizId) {
    var usage = global.VocaBook && global.VocaBook.usage;
    var notes = usage ? usage[normalizeQuizKey(quizId)] : null;
    return isList(notes) ? notes.slice() : [];
  }

  function quizIdFromWordId(id) {
    var m = /^(.+)-\s*\d+$/.exec(trim(id));
    return m ? normalizeQuizKey(m[1]) : '';
  }

  // Optional alternate spellings accepted only in Recall from clue. Accepts
  // an array or a comma/semicolon/newline separated string. Trims, removes
  // blanks, removes the main spelling, and de-duplicates case-insensitively.
  function normalizeVariants(raw, mainWord) {
    var list = [];
    var i;
    if (Object.prototype.toString.call(raw) === '[object Array]') {
      for (i = 0; i < raw.length; i++) { list.push(raw[i]); }
    } else if (typeof raw === 'string') {
      list = raw.split(/[,;\r\n]+/);
    } else if (raw !== null && raw !== undefined) {
      list.push(raw);
    }
    var mainLower = trim(mainWord).toLowerCase();
    var out = [];
    var seen = {};
    if (mainLower) { seen[':' + mainLower] = true; }
    for (i = 0; i < list.length; i++) {
      var v = trim(list[i]);
      if (!v) { continue; }
      var lower = v.toLowerCase();
      if (seen[':' + lower]) { continue; }
      seen[':' + lower] = true;
      out.push(v);
    }
    return out;
  }

  function normalizePartsOfSpeech(raw) {
    if (!isList(raw)) { return []; }
    return PARTS_OF_SPEECH.filter(function (part) { return raw.indexOf(part) >= 0; });
  }

  // Keep optional study details separate from accepted Recall answers.
  // Omitted fields survive older edit calls. Empty values explicitly clear them.
  function setStudyDetails(item, details) {
    if (!details) { return; }
    ['synonyms', 'antonyms'].forEach(function (key) {
      if (!has(details, key)) { return; }
      var list = normalizeVariants(details[key], item.word);
      if (list.length) { item[key] = list; }
      else { delete item[key]; }
    });
    if (has(details, 'notes')) {
      var notes = trim(details.notes);
      if (notes) { item.notes = notes; }
      else { delete item.notes; }
    }
    if (has(details, 'usage')) {
      var usage = trim(details.usage);
      if (usage) { item.usage = usage; }
      else { delete item.usage; }
    }
  }

  function savedWordNumber(raw, quizId) {
    var id = trim(raw && raw.id);
    var num = parseWordNumber(id);
    return num <= 9007199254740990 && /^[A-Za-z0-9]+-\s*\d+$/.test(id) &&
      normalizeQuizKey(id.split('-')[0]) === quizId ? num : 0;
  }

  function wordText(entry) {
    if (!entry || typeof entry !== 'object') { return ''; }
    if (entry.word !== undefined) { return entry.word; }
    if (entry.term !== undefined) { return entry.term; }
    return entry.text !== undefined ? entry.text : entry.name;
  }

  // Adaptive spaced review, separate from the three-pass typing archive.
  var DAY_MS = 86400000;
  var AGAIN_MS = 600000;
  var LEARN_METHODS = ['smart','flashcard','recall','context'];
  var DAILY_GOALS = [5,10,15,20,30];
  function validReview(raw) {
    return !!raw && typeof raw === 'object' && !isList(raw) &&
      Number.isSafeInteger(raw.reviewedAt) && raw.reviewedAt > 0 &&
      Number.isSafeInteger(raw.dueAt) && raw.dueAt >= raw.reviewedAt &&
      Number.isSafeInteger(raw.intervalDays) && raw.intervalDays >= 0 && raw.intervalDays <= 60 &&
      Number.isSafeInteger(raw.count) && raw.count >= 1 &&
      ['again','good','easy'].indexOf(raw.lastRating) >= 0 &&
      ['streak','lapses','objectiveCorrect'].every(function(k){
        return raw[k] == null || (Number.isSafeInteger(raw[k]) && raw[k]>=0 && raw[k]<=raw.count);
      });
  }
  function reviewEvidence(raw) {
    var old=validReview(raw)?raw:null;
    return {streak:old?(old.streak!=null?old.streak:old.lastRating==='again'?0:1):0,
      lapses:old?(old.lapses!=null?old.lapses:old.lastRating==='again'?1:0):0,
      objectiveCorrect:old?(old.objectiveCorrect||0):0};
  }
  function reviewSchedule(previous, rating, now, objective) {
    if (['again','good','easy'].indexOf(rating) < 0) { return null; }
    now = Number.isSafeInteger(now) && now > 0 ? now : Date.now();
    var old = validReview(previous) ? previous : null, evidence=reviewEvidence(old);
    var interval = old ? old.intervalDays : 0;
    var early=old&&now<old.dueAt;
    var days=rating==='again'?0:
      early?interval:
      rating==='good'?(interval?Math.min(60,Math.max(interval+1,Math.round(interval*2))):1):
      (interval?Math.min(60,Math.max(interval+2,Math.round(interval*2.5))):3);
    // After a lapse, require short successful intervals before speeding up.
    if(rating!=='again'&&!early&&evidence.lapses>0&&evidence.streak<2)days=Math.min(days,evidence.streak===0?1:3);
    var count=old?Math.min(Number.MAX_SAFE_INTEGER,old.count+1):1;
    return {reviewedAt:now,dueAt:rating!=='again'&&early?old.dueAt:now+(days?days*DAY_MS:AGAIN_MS),intervalDays:days,
      count:count,lastRating:rating,streak:rating==='again'?0:Math.min(count,evidence.streak+(early?0:1)),
      lapses:Math.min(count,evidence.lapses+(rating==='again'?1:0)),
      objectiveCorrect:Math.min(count,evidence.objectiveCorrect+(objective&&rating!=='again'&&!early?1:0))};
  }
  function reviewLevel(item) {
    var r=item&&item.review;if(!validReview(r))return 'New';
    var e=reviewEvidence(r);
    if(r.lastRating==='again')return 'Learning';
    if(e.streak>=4&&r.intervalDays>=14&&e.objectiveCorrect>=2)return 'Mastered';
    return e.streak>=2&&r.intervalDays>=2?'Familiar':'Learning';
  }
  function reviewDifficulty(state,item) {
    var e=reviewEvidence(item.review);
    var typing=state.missed&&state.missed[item.id]?Math.max(0,Number(state.missed[item.id].count)||0):0;
    var lastAgain=validReview(item.review)&&item.review.lastRating==='again';
    var score=reviewLevel(item)==='Mastered'&&!typing?0:Math.max(0,e.lapses*3+typing-e.streak*3)+(lastAgain?6:0);
    return {score:score,lapses:e.lapses,typing:typing};
  }
  function getClozePrompt(item) {
    if(!item||!trim(item.word))return '';
    var exact=trim(item.word).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    // Do not blank substrings, inflected spellings, or make up a sentence.
    var match=new RegExp('(^|[^\\p{L}\\p{N}_])('+exact+')(?=$|[^\\p{L}\\p{N}_])','giu');
    var candidates=[item.example,getTypingSentence(item),item.usage];
    for(var i=0;i<candidates.length;i++){
      var text=trim(candidates[i]);if(!text)continue;
      var count=0;
      var cloze=text.replace(match,function(all,lead){count++;return lead+'______';});
      if(count&&/[\p{L}\p{N}]/u.test(cloze.replace(/______/g,'')))return cloze;
    }
    return '';
  }
  function reviewQuestion(item,method) {
    var mode=LEARN_METHODS.indexOf(method)>=0?method:'smart';
    var context=getClozePrompt(item);
    if(mode==='smart'){
      if(!validReview(item.review))mode='flashcard';
      else if(item.review.lastRating==='again')mode='recall';
      else mode=context&&item.review.count%2===0?'context':'recall';
    }
    if(mode==='context'&&!context)mode='recall';
    return {type:mode,prompt:mode==='context'?context:mode==='recall'?item.meaning:item.word};
  }
  function reviewSummary(state, quizId, now) {
    now = Number.isSafeInteger(now) ? now : Date.now();
    var today = formatDate(new Date(now));
    var out = {due:[],unreviewed:[],allNew:[],quizDue:[],quizUpcoming:[],studied:0,today:0,missing:0,nextDue:null,
      levels:{New:0,Learning:0,Familiar:0,Mastered:0},weak:[]};
    getQuizIds(state).forEach(function(qid) {
      (state.quizzes[qid]||[]).forEach(function(item) {
        out.levels[reviewLevel(item)]++;
        if(!hasMeaning(item)){if(qid===quizId)out.missing++;return;}
        var entry={quizId:qid,wordId:item.id};
        var difficulty=reviewDifficulty(state,item);
        if(difficulty.score>0)out.weak.push({quizId:qid,wordId:item.id,score:difficulty.score,lapses:difficulty.lapses,typing:difficulty.typing});
        var r=validReview(item.review)?item.review:null;
        if(!r){out.allNew.push(entry);if(qid===quizId)out.unreviewed.push(entry);return;}
        out.studied++;
        if(formatDate(new Date(r.reviewedAt))===today)out.today++;
        if(r.dueAt<=now){out.due.push(entry);if(qid===quizId)out.quizDue.push(entry);}
        else {
          out.nextDue=out.nextDue===null?r.dueAt:Math.min(out.nextDue,r.dueAt);
          if(qid===quizId)out.quizUpcoming.push(entry);
        }
      });
    });
    function itemFor(ref){return state.quizzes[ref.quizId][findWordIndexById(state.quizzes[ref.quizId],ref.wordId)];}
    function order(a,b){
      var x=itemFor(a),y=itemFor(b);
      return reviewDifficulty(state,y).score-reviewDifficulty(state,x).score||x.review.dueAt-y.review.dueAt;
    }
    out.due.sort(order);out.quizDue.sort(order);
    out.quizUpcoming.sort(function(a,b){return itemFor(a).review.dueAt-itemFor(b).review.dueAt;});
    out.weak.sort(function(a,b){return b.score-a.score||b.lapses-a.lapses;});
    return out;
  }
  function reviewPlan(state, quizId, now, selectedOnly, limit, method) {
    var summary=reviewSummary(state,quizId,now);
    function eligible(ref){
      if(method!=='context')return true;
      var quiz=state.quizzes[ref.quizId]||[],idx=findWordIndexById(quiz,ref.wordId);
      return idx>=0&&!!getClozePrompt(quiz[idx]);
    }
    var next=summary.unreviewed;
    if(!selectedOnly)next=next.concat(summary.allNew.filter(function(ref){return ref.quizId!==quizId;}));
    var plan=(selectedOnly?summary.quizDue:summary.due).concat(next).filter(eligible);
    // Deliberate practice can revisit upcoming cards without inflating their intervals.
    if(selectedOnly&&!plan.length)plan=summary.quizUpcoming.filter(eligible);
    return plan.slice(0,limit||10);
  }

  // Common traditional British teaching phonemes. Examples are short, original
  // teaching selections; vowel systems and dictionary conventions can vary.
  function getIpaSounds(){
    return [
      {group:'Vowels',sounds:[
        ['iː','s','ea','t'],['ɪ','s','i','t'],['e','b','e','d'],['æ','c','a','t'],
        ['ɑː','f','a','ther'],['ɒ','h','o','t'],['ɔː','s','aw',''],['ʊ','p','u','t'],
        ['uː','f','oo','d'],['ʌ','c','u','p'],['ɜː','b','ir','d'],['ə','','a','bout']
      ]},
      {group:'Diphthongs',sounds:[
        ['eɪ','d','ay',''],['aɪ','t','i','me'],['ɔɪ','c','oi','n'],['əʊ','g','o',''],
        ['aʊ','n','ow',''],['ɪə','n','ear',''],['eə','h','air',''],['ʊə','t','our','']
      ]},
      {group:'Consonants',sounds:[
        ['p','','p','en'],['b','','b','at'],['t','','t','en'],['d','','d','og'],
        ['k','','c','at'],['ɡ','','g','o'],['f','','f','an'],['v','','v','an'],
        ['θ','','th','in'],['ð','','th','is'],['s','','s','un'],['z','','z','oo'],
        ['ʃ','','sh','ip'],['ʒ','vi','s','ion'],['h','','h','at'],['tʃ','','ch','ip'],
        ['dʒ','','j','am'],['m','','m','an'],['n','','n','et'],['ŋ','si','ng',''],
        ['l','','l','eg'],['r','','r','ed'],['j','','y','es'],['w','','w','et']
      ]}
    ];
  }

  // One original AI illustration per saved Quick Quiz 1 headword.
  var QUIZ1_VISUALS = [
    ['abash','A shy speaker lowers her head in embarrassment as the audience applauds.'],
    ['abate','A heavy storm subsides as sunlight breaks through the clouds.'],
    ['abdicate','A monarch hands over his crown and steps away from the throne.'],
    ['aberration','An unexpected yellow flower blooms in a snowy winter garden.'],
    ['abhor','A woman reacts with intense disgust to a tap wasting fresh water.'],
    ['abject','A person in severe poverty sits dejected on a station bench with an empty wallet.'],
    ['abnegate','A writer gives up television to concentrate on his novel.'],
    ['abortive','Two disappointed volunteers sit beside their failed raft-building attempt.'],
    ['abridge','An editor condenses a large pile of manuscript pages into a much thinner book.'],
    ['absolute','A captain has complete command of the ship and its crew.'],
    ['absolve','A relieved engineer shakes hands with a review board after being cleared of blame.']
  ];
  // GENERATED VISUAL MAP START
  var EXTRA_VISUALS = {};
  // GENERATED VISUAL MAP END
  function getVisualMemory(item){
    if(!item||!getTypingRowForItem(item))return null;
    var qid=quizIdFromWordId(item.id), index=item.bookNumber-1;
    if(qid==='QZ1'){
      var first=QUIZ1_VISUALS[index], starter=QZ1_STARTERS[index];
      if(!first||!starter||trim(item.word).toLowerCase()!==first[0]||trim(item.meaning).toLowerCase()!==starter.meaning.toLowerCase())return null;
      return {index:index,description:first[1],asset:'quiz1-visuals.webp',columns:4,rows:3,ratio:1};
    }
    var entry=EXTRA_VISUALS[qid+'-'+item.bookNumber];
    // An edited entry may refer to a different sense. Do not show a mismatched image.
    if(!entry||trim(item.word).toLowerCase()!==entry[0].toLowerCase()||trim(item.meaning).toLowerCase()!==entry[1].toLowerCase())return null;
    return {index:entry[3],description:entry[4],asset:entry[2],columns:entry[5],rows:entry[6],ratio:entry[7]};
  }

  function normalizeWordItem(raw, quizId, usedNumbers, reserved) {
    var item = {};
    var word = trim(wordText(raw));
    if (!word) { return null; }
    var num = savedWordNumber(raw, quizId);
    if (!num || usedNumbers[num]) {
      num = 1;
      while (usedNumbers[num] || reserved[num]) { num++; }
    }
    usedNumbers[num] = true;
    item.id = wordIdFor(quizId, num);
    item.word = word;
    if (Number.isSafeInteger(raw.bookNumber) && raw.bookNumber > 0) { item.bookNumber = raw.bookNumber; }
    item.meaning = trim(raw.meaning !== undefined ? raw.meaning : (raw.definition !== undefined ? raw.definition : raw.def));
    item.example = trim(raw.example !== undefined ? raw.example : (raw.sentence !== undefined ? raw.sentence : raw.exampleSentence));
    var usage = trim(raw.usage !== undefined ? raw.usage : raw.usageSentence);
    if (usage) { item.usage = usage; }
    item.variants = normalizeVariants(raw.variants !== undefined ? raw.variants : (raw.acceptedSpellings !== undefined ? raw.acceptedSpellings : raw.accepted), item.word);
    item.partsOfSpeech = normalizePartsOfSpeech(raw.partsOfSpeech);
    var passes = parseInt(raw.masteryPasses, 10);
    if (isNaN(passes) || passes < 0) { passes = 0; }
    if (passes > 3) { passes = 3; }
    item.masteryPasses = passes;
    var status = raw.status === 'archived' || raw.archived === true ? 'archived' : 'active';
    if (status === 'archived' && item.masteryPasses < 3) { item.masteryPasses = 3; }
    item.status = status;
    setStudyDetails(item, raw);
    if (validReview(raw.review)) { item.review = clone(raw.review); }
    if (validPronunciationNote(raw.pronunciation)) { item.pronunciation = {ipa:trim(raw.pronunciation.ipa),source:raw.pronunciation.source}; }
    return item;
  }

  function rebuildMissed(state) {
    var missed = {};
    var keys = Object.keys(state.quizzes || {});
    var i, j, q, item, src;
    for (i = 0; i < keys.length; i++) {
      q = state.quizzes[keys[i]];
      if (!q) { continue; }
      for (j = 0; j < q.length; j++) {
        item = q[j];
        if (item.status !== 'active') { continue; }
        src = state.missed && (state.missed[item.id] || state.missed[keys[i] + '::' + item.word]);
        var count = src && parseInt(src.count, 10);
        if (count > 0 && isFinite(count)) {
          missed[item.id] = { quizId: keys[i], wordId: item.id, word: item.word, count: count };
        }
      }
    }
    state.missed = missed;
  }

  function normalizeState(raw) {
    var st = createEmptyState();
    if (!raw || typeof raw !== 'object') { return st; }
    var sourceQuizzes = raw.quizzes || raw.vocabulary || {};
    var isArrayQuizzes = Object.prototype.toString.call(sourceQuizzes) === '[object Array]';
    var keys = isArrayQuizzes ? null : Object.keys(sourceQuizzes);
    var ids = getQuizIds();
    var i, j, quizId, rawQuiz, rawWords, item, used, normalized;
    var quizBuckets = {};
    for (i = 0; i < ids.length; i++) { quizBuckets[ids[i]] = []; }
    if (isArrayQuizzes) {
      for (i = 0; i < sourceQuizzes.length; i++) {
        rawQuiz = sourceQuizzes[i] || {};
        quizId = normalizeQuizKey(rawQuiz.id !== undefined ? rawQuiz.id : (rawQuiz.quizId !== undefined ? rawQuiz.quizId : rawQuiz.quiz));
        rawWords = rawQuiz.words || rawQuiz.items || [];
        if (!quizBuckets[quizId]) { quizBuckets[quizId] = []; st.quizzes[quizId] = []; ids.push(quizId); }
        quizBuckets[quizId] = quizBuckets[quizId].concat(rawWords);
      }
    } else {
      for (i = 0; i < keys.length; i++) {
        quizId = normalizeQuizKey(keys[i]);
        rawQuiz = sourceQuizzes[keys[i]];
        rawWords = Object.prototype.toString.call(rawQuiz) === '[object Array]' ? rawQuiz : (rawQuiz && (rawQuiz.words || rawQuiz.items) || []);
        if (!quizBuckets[quizId]) { quizBuckets[quizId] = []; st.quizzes[quizId] = []; ids.push(quizId); }
        quizBuckets[quizId] = quizBuckets[quizId].concat(rawWords);
      }
    }
    for (i = 0; i < ids.length; i++) {
      quizId = ids[i];
      rawWords = quizBuckets[quizId];
      used = {};
      // An unnumbered legacy entry must not take a later word's saved ID.
      var reserved = {};
      for (j = 0; j < rawWords.length; j++) {
        var number = savedWordNumber(rawWords[j], quizId);
        if (number) { reserved[number] = true; }
      }
      for (j = 0; j < rawWords.length; j++) {
        item = rawWords[j];
        if (typeof item === 'string') { item = { word: item }; }
        if (!item || typeof item !== 'object') { continue; }
        normalized = normalizeWordItem(item, quizId, used, reserved);
        if (normalized) {
          var dup = false;
          var k;
          for (k = 0; k < st.quizzes[quizId].length; k++) {
            if (st.quizzes[quizId][k].word.toLowerCase() === normalized.word.toLowerCase()) { dup = true; break; }
          }
          if (!dup) { st.quizzes[quizId].push(normalized); }
        }
      }
    }
    // history
    if (Object.prototype.toString.call(raw.history) === '[object Array]') {
      for (i = 0; i < raw.history.length; i++) {
        var h = raw.history[i];
        if (!h || typeof h !== 'object') { continue; }
        var rec = {
          id: trim(h.id) || makeId('H', 10),
          timestamp: typeof h.timestamp === 'number' ? h.timestamp : 0,
          date: trim(h.date) || '',
          time: trim(h.time) || '',
          quizId: normalizeSessionQuizId(h.quizId),
          mode: MODES.indexOf(h.mode) >= 0 ? h.mode : 'word-sentence',
          wordsTyped: parseInt(h.wordsTyped, 10) || 0,
          charsTyped: parseInt(h.charsTyped, 10) || 0,
          correctChars: parseInt(h.correctChars, 10) || 0,
          accuracy: Math.round((parseFloat(h.accuracy) || 0) * 10) / 10,
          wpm: parseInt(h.wpm, 10) || 0,
          durationMs: parseInt(h.durationMs, 10) || 0
        };
        if (!rec.date && rec.timestamp) {
          var dd = new Date(rec.timestamp);
          rec.date = formatDate(dd);
          rec.time = formatTime(dd);
        }
        st.history.push(rec);
      }
    }
    if (raw.missed && typeof raw.missed === 'object') {
      st.missed = {};
      var mk = Object.keys(raw.missed);
      for (i = 0; i < mk.length; i++) {
        st.missed[mk[i]] = raw.missed[mk[i]];
      }
    }
    if (raw.settings && typeof raw.settings === 'object') {
      if (raw.settings.bookEdition === 1 || raw.settings.bookEdition === 2) { st.settings.bookEdition = raw.settings.bookEdition; }
      if (raw.settings.qz1SentencesEdition === 1) { st.settings.qz1SentencesEdition = 1; }
      if (raw.settings.currentQuiz) { st.settings.currentQuiz = normalizeQuizKey(raw.settings.currentQuiz); }
      st.settings.mode = MODES.indexOf(raw.settings.mode) >= 0 ? raw.settings.mode : 'word-sentence';
      st.settings.typingPunctuation = raw.settings.typingPunctuation !== false;
      st.settings.theme = THEMES.indexOf(raw.settings.theme) >= 0 ? raw.settings.theme : 'system';
      if (DAILY_GOALS.indexOf(raw.settings.dailyGoal)>=0)st.settings.dailyGoal=raw.settings.dailyGoal;
      if (LEARN_METHODS.indexOf(raw.settings.learnMethod)>=0)st.settings.learnMethod=raw.settings.learnMethod;
      if (typeof raw.settings.showPartsOfSpeech === 'boolean') {
        st.settings.showPartsOfSpeech = raw.settings.showPartsOfSpeech;
      }
    }
    st.settings.quizNames = {};
    Object.keys((raw.settings && raw.settings.quizNames) || {}).forEach(function(k){if(st.quizzes[k] && typeof raw.settings.quizNames[k] === "string") st.settings.quizNames[k]=raw.settings.quizNames[k].slice(0,80);});
    if (!st.quizzes[st.settings.currentQuiz]) st.settings.currentQuiz="QZ1";
    // An older save used the shared currentQuiz for both Words and Practice.
    // Migrate that selection without inventing a new reading activity.
    var wordsGroup = raw.settings && raw.settings.wordsGroup;
    st.settings.wordsGroup = wordsGroup && typeof wordsGroup.quizId === 'string' &&
      getQuizIds(st).indexOf(wordsGroup.quizId) >= 0 && st.quizzes[wordsGroup.quizId] &&
      Number.isSafeInteger(wordsGroup.changedAt) && wordsGroup.changedAt >= 0
      ? { quizId: wordsGroup.quizId, changedAt: wordsGroup.changedAt }
      : { quizId: st.settings.currentQuiz, changedAt: 0 };
    rebuildMissed(st);
    st.pausedSession = normalizePausedSession(raw.pausedSession, st);
    // A completed session already in history cannot also be resumed. This
    // protects interrupted writes, stale offline backups and old cached builds.
    if (st.pausedSession && st.pausedSession.sessionId &&
        st.history.some(function(h){ return h.id === st.pausedSession.sessionId; })) {
      st.pausedSession = null;
    }
    return st;
  }

  // Normalize the list of unique words missed during one session.
  function normalizeSessionMistakes(raw, state, storyQuiz) {
    var out = [];
    var seen = {};
    var list = Object.prototype.toString.call(raw) === '[object Array]' ? raw : [];
    var i, e, qid, wid, quiz, idx, key;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (!e || typeof e !== 'object') { continue; }
      qid = normalizeQuizKey(e.quizId);
      wid = trim(e.wordId);
      if (wid === STORY_WORD_ID) {
        if (qid !== storyQuiz || !getStory(qid)) { continue; }
        key = qid + '::' + wid;
        if (seen[key]) { continue; }
        seen[key] = true;
        out.push({ quizId: qid, wordId: wid });
        continue;
      }
      if (storyQuiz) { continue; }
      quiz = state && state.quizzes ? state.quizzes[qid] : null;
      if (!quiz) { continue; }
      idx = findWordIndexById(quiz, wid);
      if (idx < 0) { continue; }
      key = qid + '::' + quiz[idx].id;
      if (seen[key]) { continue; }
      seen[key] = true;
      out.push({ quizId: qid, wordId: quiz[idx].id });
    }
    return out;
  }

  // Normalize an auto-saved / paused unfinished practice session. Invalid queue
  // entries (for example, a word deleted while paused) are dropped; if no
  // remaining work is valid, the paused session is discarded.
  function normalizePausedSession(raw, state) {
    if (!raw || typeof raw !== 'object' || !state) { return null; }
    var rawQueue = Object.prototype.toString.call(raw.queue) === '[object Array]' ? raw.queue : [];
    var queue = [];
    var i, e, qid, wid, quiz, idx;
    var oldIndex = parseInt(raw.index, 10);
    if (isNaN(oldIndex) || oldIndex < 0) { oldIndex = 0; }
    var validBefore = 0, sameItem = false;
    var quizId = normalizeSessionQuizId(raw.quizId);
    var mode = MODES.indexOf(raw.mode) >= 0 ? raw.mode : 'word-sentence';
    var allowArchived = raw.allowArchived === true || quizId === 'MASTERED';
    for (i = 0; i < rawQueue.length; i++) {
      e = rawQueue[i];
      if (!e || typeof e !== 'object') { continue; }
      qid = normalizeQuizKey(e.quizId);
      wid = trim(e.wordId);
      if (wid === STORY_WORD_ID) {
        // Story practice has one story item per quiz; the sentinel ID is kept
        // separate from saved word IDs and only valid in Story mode.
        if (mode !== 'story' || !getStory(qid)) { continue; }
        if (i === oldIndex) { sameItem = true; }
        queue.push({ quizId: qid, wordId: STORY_WORD_ID });
        if (i < oldIndex) { validBefore++; }
        continue;
      }
      if (mode === 'story') { continue; }
      quiz = state.quizzes ? state.quizzes[qid] : null;
      if (!quiz) { continue; }
      idx = findWordIndexById(quiz, wid);
      if (idx < 0) { continue; }
      if (i >= oldIndex && (quiz[idx].status === 'archived') !== allowArchived) { continue; }
      if (i === oldIndex) { sameItem = true; }
      queue.push({ quizId: qid, wordId: quiz[idx].id });
      if (i < oldIndex) { validBefore++; }
    }
    if (!queue.length || validBefore >= queue.length) { return null; }
    if (mode === 'story') {
      if (rawQueue.length !== 1 || queue[0].wordId !== STORY_WORD_ID) { return null; }
      quizId = queue[0].quizId;
    }
    var statsRaw = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    var stats = {};
    var statNames = ['typed', 'correct', 'errors'];
    var n;
    for (i = 0; i < statNames.length; i++) {
      n = parseInt(statsRaw[statNames[i]], 10);
      stats[statNames[i]] = (!isNaN(n) && n > 0) ? n : 0;
    }
    var itemsDone = parseInt(raw.itemsDone, 10);
    if (isNaN(itemsDone) || itemsDone < 0 || mode === 'story') { itemsDone = 0; }
    // A completed word may have been deleted since its keystrokes were counted.
    var elapsedMs = parseFloat(raw.elapsedMs);
    if (isNaN(elapsedMs) || elapsedMs < 0) { elapsedMs = 0; }
    elapsedMs = Math.round(elapsedMs);
    var label = trim(raw.label) || quizLabel(quizId);
    var normalizedPause = {
      queue: queue,
      index: validBefore,
      quizId: quizId,
      mode: mode,
      // Old snapshots were always typed with punctuation; keep their prompt unchanged.
      typingPunctuation: raw.typingPunctuation !== false,
      label: label,
      stats: stats,
      itemsDone: itemsDone,
      elapsedMs: elapsedMs,
      itemPrevInput: sameItem && typeof raw.itemPrevInput === 'string' ? raw.itemPrevInput : '',
      // Pre-story snapshots used the editable example. Finish that partial
      // prompt before switching to the new sentence table.
      storySentences: raw.storySentences === true || !sameItem || !raw.itemPrevInput,
      itemHadMistake: sameItem && !!raw.itemHadMistake,
      itemMistakeRecorded: sameItem && !!raw.itemMistakeRecorded,
      mistakes: normalizeSessionMistakes(raw.mistakes, state, mode === 'story' ? quizId : null),
      allowArchived: allowArchived,
      preserveMissed: raw.preserveMissed === true || quizId === 'MISTAKES'
    };
    if (typeof raw.sessionId === 'string' && /^H[a-zA-Z0-9-]{8,100}$/.test(raw.sessionId)) { normalizedPause.sessionId = raw.sessionId; }
    return normalizedPause;
  }

  function nextWordNumber(quiz) {
    var max = 0;
    var i, n;
    for (i = 0; i < quiz.length; i++) {
      n = parseWordNumber(quiz[i].id);
      if (n > max) { max = n; }
    }
    return max + 1;
  }

  function findWordIndexByWord(quiz, word) {
    var lower = trim(word).toLowerCase();
    var i;
    for (i = 0; i < quiz.length; i++) {
      if (trim(quiz[i].word).toLowerCase() === lower) { return i; }
    }
    return -1;
  }

  function findWordIndexById(quiz, id) {
    var i;
    for (i = 0; i < quiz.length; i++) {
      if (quiz[i].id === id) { return i; }
    }
    return -1;
  }

  function addWord(state, quizId, word, meaning, example, variants, partsOfSpeech, details) {
    quizId = normalizeQuizKey(quizId);
    if (!state.quizzes[quizId]) { state.quizzes[quizId] = []; }
    var quiz = state.quizzes[quizId];
    var w = trim(word);
    if (!w) { return { ok: false, reason: 'empty', message: 'Enter a word first.' }; }
    if (findWordIndexByWord(quiz, w) >= 0) {
      return { ok: false, reason: 'duplicate', message: 'Duplicate word in ' + quizLabel(quizId) + ': ' + w };
    }
    var num = nextWordNumber(quiz);
    var item = {
      id: wordIdFor(quizId, num),
      word: w,
      meaning: trim(meaning),
      example: trim(example),
      variants: normalizeVariants(variants, w),
      partsOfSpeech: normalizePartsOfSpeech(partsOfSpeech),
      masteryPasses: 0,
      status: 'active'
    };
    setStudyDetails(item, details);
    quiz.push(item);
    return { ok: true, item: item, quizId: quizId };
  }

  function editWord(state, quizId, wordId, word, meaning, example, variants, partsOfSpeech, details) {
    quizId = normalizeQuizKey(quizId);
    var quiz = state.quizzes[quizId];
    if (!quiz) { return { ok: false, message: 'Quiz not found.' }; }
    var idx = findWordIndexById(quiz, wordId);
    if (idx < 0) { return { ok: false, message: 'Word not found.' }; }
    var w = trim(word);
    if (!w) { return { ok: false, message: 'Word cannot be empty.' }; }
    var lower = w.toLowerCase();
    var i;
    for (i = 0; i < quiz.length; i++) {
      if (i !== idx && trim(quiz[i].word).toLowerCase() === lower) {
        return { ok: false, message: 'Duplicate word in ' + quizLabel(quizId) + ': ' + w };
      }
    }
    var paused = state.pausedSession;
    var current = paused && paused.queue[paused.index];
    var editingCurrent = current && current.quizId === quizId && current.wordId === wordId;
    var oldTarget = editingCurrent && getTypingTarget(quiz[idx], paused.mode, paused.storySentences, paused.typingPunctuation);
    if (quiz[idx].review && (quiz[idx].word !== w || quiz[idx].meaning !== trim(meaning))) { var r=quiz[idx].review;r.dueAt=Math.max(r.reviewedAt,Date.now());r.intervalDays=0;r.streak=0;r.objectiveCorrect=0; }
    if (trim(quiz[idx].word).toLowerCase() !== lower) { delete quiz[idx].pronunciation; }
    quiz[idx].word = w;
    quiz[idx].meaning = trim(meaning);
    quiz[idx].example = trim(example);
    quiz[idx].variants = normalizeVariants(variants !== undefined ? variants : quiz[idx].variants, w);
    if (partsOfSpeech !== undefined) { quiz[idx].partsOfSpeech = normalizePartsOfSpeech(partsOfSpeech); }
    setStudyDetails(quiz[idx], details);
    if (state.missed[wordId]) { state.missed[wordId].word = w; }
    if (editingCurrent && getTypingTarget(quiz[idx], paused.mode, paused.storySentences, paused.typingPunctuation) !== oldTarget) {
      paused.itemPrevInput = '';
      if (paused.label.indexOf('Single word: ') === 0) { paused.label = 'Single word: ' + w; }
    }
    return { ok: true, item: quiz[idx] };
  }

  function parseBulkEntries(text) {
    var entries = [];
    var lines = String(text || '').split(/\r?\n/);
    var i, j, line, parts, words, w;
    for (i = 0; i < lines.length; i++) {
      line = trim(lines[i]);
      if (!line) { continue; }
      if (line.indexOf('|') >= 0) {
        parts = line.split('|');
        entries.push({
          word: trim(parts[0]),
          meaning: trim(parts[1] || ''),
          example: trim(parts.slice(2).join('|'))
        });
      } else if (line.indexOf(',') >= 0) {
        words = line.split(',');
        for (j = 0; j < words.length; j++) {
          w = trim(words[j]);
          if (w) { entries.push({ word: w, meaning: '', example: '' }); }
        }
      } else {
        entries.push({ word: line, meaning: '', example: '' });
      }
    }
    return entries;
  }

  function previewBulk(state, quizId, text) {
    quizId = normalizeQuizKey(quizId);
    var seen = {};
    var plan = { quizId: quizId, rows: parseBulkEntries(text), ready: 0, incomplete: 0, duplicates: [], empty: 0 };
    (state.quizzes[quizId] || []).forEach(function (item) {
      seen[':' + item.word.toLowerCase()] = 'saved';
    });
    plan.rows.forEach(function (row) {
      var key = ':' + row.word.toLowerCase();
      if (!row.word) {
        row.issue = 'missing-word';
        plan.empty++;
      } else if (seen[key]) {
        row.issue = seen[key];
        plan.duplicates.push(row.word);
      } else {
        seen[key] = 'repeated';
        plan.ready++;
        if (!row.meaning || !row.example) { plan.incomplete++; }
      }
    });
    return plan;
  }

  function bulkAdd(state, quizId, text) {
    var plan = previewBulk(state, quizId, text);
    var added = [];
    plan.rows.forEach(function (row) {
      if (row.issue) { return; }
      var res = addWord(state, plan.quizId, row.word, row.meaning, row.example);
      if (res.ok) { added.push(res.item); }
    });
    return { ok: true, parsed: plan.rows.length, added: added, duplicates: plan.duplicates, empty: plan.empty, quizId: plan.quizId };
  }

  // ---------- Mastery ----------
  function getMasteryTarget(item) {
    return getTypingTarget(item, 'word-sentence');
  }

  function masterySubmit(state, quizId, wordId, input, hadTypo) {
    quizId = normalizeQuizKey(quizId);
    var quiz = state.quizzes[quizId];
    if (!quiz) { return { ok: false, message: 'Quiz not found.' }; }
    var idx = findWordIndexById(quiz, wordId);
    if (idx < 0) { return { ok: false, message: 'Word not found.' }; }
    var item = quiz[idx];
    if (item.status === 'archived') {
      return { ok: false, message: 'This word is already in the Mastered Archive.', archived: true };
    }
    var target = getMasteryTarget(item);
    var clean = (input === target) && !hadTypo;
    if (!clean) {
      return {
        ok: true, pass: false, passes: item.masteryPasses, archived: false, item: item,
        message: input === target ? 'Typo detected during the attempt - no pass earned. Try again cleanly.' : 'Exact match required - no pass earned. Try again.'
      };
    }
    item.masteryPasses = (item.masteryPasses || 0) + 1;
    var archived = false;
    if (item.masteryPasses >= 3) {
      item.masteryPasses = 3;
      item.status = 'archived';
      delete state.missed[item.id];
      state.pausedSession = normalizePausedSession(state.pausedSession, state);
      archived = true;
    }
    return {
      ok: true, pass: true, passes: item.masteryPasses, archived: archived, item: item,
      message: archived ? 'Third clean pass - moved to Mastered Archive.' : 'Clean pass! ' + item.masteryPasses + '/3'
    };
  }

  function restoreWord(state, quizId, wordId) {
    quizId = normalizeQuizKey(quizId);
    var quiz = state.quizzes[quizId];
    if (!quiz) { return { ok: false, message: 'Quiz not found.' }; }
    var idx = findWordIndexById(quiz, wordId);
    if (idx < 0) { return { ok: false, message: 'Word not found.' }; }
    quiz[idx].status = 'active';
    quiz[idx].masteryPasses = 0;
    state.pausedSession = normalizePausedSession(state.pausedSession, state);
    return { ok: true, item: quiz[idx], quizId: quizId };
  }

  // ---------- Permanent word deletion / statistics reset ----------
  function deleteWord(state, quizId, wordId) {
    quizId = normalizeQuizKey(quizId);
    var quiz = state.quizzes[quizId];
    if (!quiz) { return { ok: false, message: 'Quiz not found.' }; }
    var idx = findWordIndexById(quiz, wordId);
    if (idx < 0) { return { ok: false, message: 'Word not found.' }; }
    var item = quiz[idx];
    var hadMissed = !!(state.missed && state.missed[item.id]);
    var missedCount = hadMissed ? (state.missed[item.id].count || 0) : 0;
    var removed = {
      id: item.id,
      word: item.word,
      meaning: item.meaning,
      example: item.example,
      usage: item.usage,
      status: item.status,
      masteryPasses: item.masteryPasses
    };
    // Remove the word itself; remaining words keep their existing IDs.
    quiz.splice(idx, 1);
    // Remove the word's associated missed-word tracking record (including any
    // older qz::word key that might still exist in memory).
    if (state.missed && typeof state.missed === 'object') {
      delete state.missed[item.id];
      var legacyMissedKey = quizId + '::' + item.word;
      if (state.missed[legacyMissedKey]) { delete state.missed[legacyMissedKey]; }
    }
    state.pausedSession = normalizePausedSession(state.pausedSession, state);
    return { ok: true, item: removed, quizId: quizId, hadMissed: hadMissed, missedCount: missedCount };
  }

  function clearStats(state) {
    var sessions = Object.prototype.toString.call(state.history) === '[object Array]' ? state.history.length : 0;
    var missedWords = state.missed && typeof state.missed === 'object' ? Object.keys(state.missed).length : 0;
    var missedCounts = 0;
    var i, keys;
    if (missedWords && state.missed) {
      keys = Object.keys(state.missed);
      for (i = 0; i < keys.length; i++) {
        missedCounts += (state.missed[keys[i]] && state.missed[keys[i]].count) || 0;
      }
    }
    // A paused session also contains statistics that would reappear on resume.
    // Quizzes (words, IDs, meanings, examples, mastery passes, archive status) and
    // preferences (settings: theme, current quiz, practice mode) are untouched.
    state.history = [];
    state.missed = {};
    state.pausedSession = null;
    return { ok: true, sessions: sessions, missedWords: missedWords, missedCounts: missedCounts };
  }

  function getArchivedByQuiz(state) {
    var groups = [];
    var ids = getQuizIds(state);
    var i, j, quiz, item, group;
    for (i = 0; i < ids.length; i++) {
      quiz = state.quizzes[ids[i]] || [];
      group = { quizId: ids[i], label: displayQuizLabel(ids[i], state), items: [] };
      for (j = 0; j < quiz.length; j++) {
        item = quiz[j];
        if (item.status === 'archived') { group.items.push(item); }
      }
      group.items.sort(function (a, b) {
        return parseWordNumber(a.id) - parseWordNumber(b.id);
      });
      if (group.items.length > 0) { groups.push(group); }
    }
    return groups;
  }

  // ---------- Search, missing fields, recall variants, mastered practice ----------
  function hasMeaning(item) {
    return !!(item && trim(item.meaning));
  }

  function hasExample(item) {
    return !!(item && trim(item.example));
  }

  function isMissingField(item, field) {
    if (!item) { return false; }
    if (field === 'meaning') { return !hasMeaning(item); }
    if (field === 'example') { return !hasExample(item); }
    return false;
  }

  // Search every saved word (active and mastered) across all quizzes. With no
  // query and no filters selected, returns an empty list.
  function searchWords(state, query, options) {
    options = options || {};
    var q = trim(query).toLowerCase();
    var qCompact = q.replace(/[^a-z0-9]+/g, '');
    var fullId = /^(qz\d+|other)\s*-\s*(\d+)$/.exec(q);
    var missingMeaning = !!options.missingMeaning;
    var missingExample = !!options.missingExample;
    var out = [];
    var part = options.partOfSpeech;
    var mastery = options.mastery;
    if (!q && !missingMeaning && !missingExample && !options.quizId && !part && !mastery) { return out; }
    var ids = getQuizIds(state);
    var i, j, quizId, quiz, item, hay, idCompact, variants;
    for (i = 0; i < ids.length; i++) {
      quizId = ids[i];
      if (options.quizId && options.quizId !== quizId) { continue; }
      quiz = (state.quizzes && state.quizzes[quizId]) || [];
      for (j = 0; j < quiz.length; j++) {
        item = quiz[j];
        if (missingMeaning && hasMeaning(item)) { continue; }
        if (missingExample && hasExample(item)) { continue; }
        var entry = dictionaryEntry(item.word);
        var parts = (item.partsOfSpeech || []).slice();
        if (entry) {
          entry.parts.forEach(function (partName) {
            if (parts.indexOf(partName) < 0) { parts.push(partName); }
          });
        }
        if (part && (part === 'none' ? parts.length : parts.indexOf(part) < 0)) { continue; }
        if (mastery === 'active' || mastery === 'archived') {
          if (item.status !== mastery) { continue; }
        } else if (mastery && (item.status !== 'active' || String(item.masteryPasses || 0) !== mastery)) {
          continue;
        }
        if (fullId) {
          if (item.id.toLowerCase() !== wordIdFor(fullId[1], fullId[2])) { continue; }
        } else if (q) {
          variants = item.variants || [];
          hay = [item.word || '', item.meaning || '', item.usage || '', item.id || '', item.notes || '']
            .concat(variants, item.synonyms || [], item.antonyms || [], entry ? entry.synonyms : [], entry ? entry.antonyms : []).join('\n').toLowerCase();
          idCompact = String(item.id || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
          if (hay.indexOf(q) < 0 && !(qCompact && idCompact.indexOf(qCompact) >= 0)) { continue; }
        }
        out.push({
          quizId: quizId,
          quizLabel: displayQuizLabel(quizId, state),
          wordId: item.id,
          id: item.id,
          word: item.word,
          meaning: item.meaning,
          example: item.example,
          usage: item.usage || '',
          variants: (item.variants || []).slice(),
          partsOfSpeech: (item.partsOfSpeech || []).slice(),
          synonyms: (item.synonyms || []).slice(),
          antonyms: (item.antonyms || []).slice(),
          notes: item.notes || '',
          status: item.status,
          masteryPasses: item.masteryPasses || 0,
          missingMeaning: !hasMeaning(item),
          missingExample: !hasExample(item)
        });
      }
    }
    return out;
  }

  function getMissingWords(state, field) {
    if (field !== 'meaning' && field !== 'example') { return []; }
    return searchWords(state, '', {
      missingMeaning: field === 'meaning',
      missingExample: field === 'example'
    });
  }

  // Recall accepts the main spelling or any saved accepted spelling, ignoring
  // case and surrounding spaces. Exact-match typing modes never use this.
  function isRecallAnswerCorrect(item, input, typingPunctuation) {
    if (!item) { return false; }
    function comparable(value) {
      var text = trim(value).toLowerCase();
      return normalizePracticeKeyboard(typingPunctuation === false ? (punctuationFreePrompt(text).text || text) : text, false);
    }
    var answer = comparable(input);
    if (!answer) { return false; }
    if (answer === comparable(item.word)) { return true; }
    var variants = item.variants || [];
    var i;
    for (i = 0; i < variants.length; i++) {
      if (answer === comparable(variants[i])) { return true; }
    }
    return false;
  }

  // Queue of archived words for a quiz, or all quizzes when quizId is null/'ALL'.
  // Practising these words never changes their archived status or mastery passes.
  function getMasteredPracticeQueue(state, quizId) {
    var filter = null;
    if (quizId && quizId !== 'ALL') { filter = normalizeQuizKey(quizId); }
    var ids = getQuizIds(state);
    var queue = [];
    var i, j, quizIdLoop, quiz, item;
    for (i = 0; i < ids.length; i++) {
      quizIdLoop = ids[i];
      if (filter && quizIdLoop !== filter) { continue; }
      quiz = (state.quizzes && state.quizzes[quizIdLoop]) || [];
      for (j = 0; j < quiz.length; j++) {
        item = quiz[j];
        if (item.status === 'archived') {
          queue.push({ quizId: quizIdLoop, wordId: item.id });
        }
      }
    }
    return queue;
  }

  // ---------- Practice text helpers ----------
  // Enter submits a response and Tab moves focus. Keep the original saved
  // text for editing and export, but use ordinary spaces in typing prompts.
  function singleLine(text) {
    return text.replace(/[ \t]*[\r\n\t]+[ \t\r\n]*/g, ' ');
  }

  function getDisplayText(item, mode) {
    if (mode === 'recall') { return item.meaning || item.example || item.word; }
    return getTypingTarget(item, mode);
  }

  // Only transform the typing exercise, never the saved vocabulary or book text.
  // Use spaces for separators (e.g. well-known -> well known) and omit quotes
  // and apostrophes (don't -> dont). Track original story emphasis as we go.
  function punctuationFreePrompt(text, ranges) {
    var output = '', pos = 0, pendingSpace = false, rangeIndex = 0;
    var mapped = [], sourceRanges = ranges || [];
    for (var ch of text) {
      var index = pos;
      pos += ch.length;
      if (/[\s,;:\/‐-―-]/u.test(ch)) {
        pendingSpace = output.length > 0;
        continue;
      }
      if (/[\p{P}ʼ]/u.test(ch)) { continue; }
      if (pendingSpace) { output += ' '; pendingSpace = false; }
      while (sourceRanges[rangeIndex] && index >= sourceRanges[rangeIndex].end) { rangeIndex++; }
      var start = output.length;
      output += ch.toLowerCase();
      if (sourceRanges[rangeIndex] && index >= sourceRanges[rangeIndex].start) {
        if (!mapped[rangeIndex]) { mapped[rangeIndex] = { start: start, end: output.length }; }
        else { mapped[rangeIndex].end = output.length; }
      }
    }
    return { text: output, boldRanges: ranges ? mapped.filter(Boolean) : undefined };
  }

  function rawTypingTarget(item, mode, storySentences) {
    if (mode === 'story') { return item.text || ''; }
    if (mode === 'words-only' || mode === 'recall') { return singleLine(item.word); }
    if (mode === 'definitions') { return singleLine(item.meaning || item.word); }
    var sentence = storySentences === false ? item.example : getTypingSentence(item);
    if (mode === 'sentences-only') { return singleLine(sentence || item.word); }
    return singleLine(sentence ? item.word + ' ' + sentence : item.word);
  }

  function getPracticePrompt(item, mode, storySentences, typingPunctuation) {
    var text = rawTypingTarget(item, mode, storySentences);
    if (typingPunctuation === false) {
      var simplified = punctuationFreePrompt(text, item.boldRanges);
      // A custom entry consisting entirely of punctuation must still be typable.
      if (simplified.text) { return simplified; }
    }
    return { text: text, boldRanges: item.boldRanges };
  }

  function getTypingTarget(item, mode, storySentences, typingPunctuation) {
    return getPracticePrompt(item, mode, storySentences, typingPunctuation).text;
  }

  // Keep required spelling, case and punctuation, but accept equivalent
  // typographic characters that mobile and desktop keyboards may output.
  function normalizePracticeKeyboard(text, typingPunctuation) {
    var result = String(text || '')
      .replace(/[\u2018\u2019\u02bc]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ');
    return typingPunctuation === false ? result.toLowerCase() : result;
  }

  function comparePracticeInput(target, value, typingPunctuation, allowWrongFinal) {
    var expected = normalizePracticeKeyboard(target, typingPunctuation);
    var typed = normalizePracticeKeyboard(value, typingPunctuation);
    // Match by word slot, not by absolute character offset. A short or long
    // misspelling must not turn all the following words into mistakes.
    function words(text) {
      var result = [], re = /\S+/g, m;
      while ((m = re.exec(text))) {
        result.push({ text: m[0], start: m.index, end: re.lastIndex });
      }
      return result;
    }
    var targets = words(expected), entries = words(typed);
    var lastTarget = targets[targets.length - 1], lastEntry = entries[entries.length - 1];
    var reachedEnd = !!lastTarget && entries.length >= targets.length;
    // A mobile keyboard's double-space shortcut may append punctuation.
    // In the punctuation-free mode the correctly spelled final word can
    // still finish; additional punctuation remains an accuracy error.
    // In the capitals/punctuation mode the final token stays exact.
    var lastCorrect = reachedEnd && (lastEntry.text === lastTarget.text ||
      (typingPunctuation === false && lastEntry.text.replace(/[.!?,;:]+$/, '') === lastTarget.text));
    var complete = lastCorrect || (allowWrongFinal && reachedEnd && /\s$/.test(typed));
    // A mobile keyboard can append a space to a correct final word.
    if (lastCorrect) { typed = typed.slice(0, lastEntry.end); }
    var marks = Array(expected.length).fill('pending');
    var typedCorrect = Array(typed.length).fill(false);
    var extras = Object.create(null);
    var missing = false;
    function addExtra(at, text) {
      if (text) { extras[at] = (extras[at] || '') + text; }
    }
    function markSpan(tStart, tEnd, oStart, oEnd, closed, shortPrevious) {
      var tLen = tEnd - tStart, oLen = oEnd - oStart, n = Math.min(tLen, oLen), i;
      for (i = 0; i < n; i++) {
        var ok = expected.charAt(tStart + i) === typed.charAt(oStart + i) && !(i === 0 && shortPrevious);
        marks[tStart + i] = ok ? 'correct' : 'wrong';
        typedCorrect[oStart + i] = ok;
      }
      if (oLen > tLen) { addExtra(tEnd, typed.slice(oStart + tLen, oEnd)); }
      if (closed && oLen < tLen) {
        missing = true;
        for (i = oLen; i < tLen; i++) { marks[tStart + i] = 'wrong'; }
      }
    }
    if (targets.length && entries.length) {
      markSpan(0, targets[0].start, 0, entries[0].start, true, false);
      for (var i = 0; i < Math.min(entries.length, targets.length); i++) {
        var tw = targets[i];
        // At the final slot, allow another attempt after a space. Extra words
        // stay visible as errors, and only the latest word can finish the test.
        var oi = i === targets.length - 1 ? entries.length - 1 : i;
        var ow = entries[oi], next = targets[i + 1];
        var after = entries[oi + 1] ? entries[oi + 1].start : typed.length;
        if (oi > i) { addExtra(tw.start, typed.slice(entries[i].start, ow.start)); }
        var closed = after > ow.end;
        markSpan(tw.start, tw.end, ow.start, ow.end, closed, false);
        markSpan(tw.end, next ? next.start : expected.length, ow.end, after, !!entries[oi + 1], closed && ow.text.length < tw.text.length);
      }
    } else if (typed.length) {
      markSpan(0, targets.length ? targets[0].start : expected.length, 0, typed.length, false, false);
    }
    var cursor = marks.indexOf('pending');
    if (cursor >= 0) { marks[cursor] = 'next'; }
    return { target: expected, typed: typed, complete: !!complete, marks: marks, extras: extras,
      typedCorrect: typedCorrect, hadMistake: missing || typedCorrect.some(function(ok){ return !ok; }) };
  }

  function applyPracticeInput(stats, previous, value, target, typingPunctuation, allowWrongFinal) {
    var before = comparePracticeInput(target, previous, typingPunctuation, allowWrongFinal);
    var next = comparePracticeInput(target, value, typingPunctuation, allowWrongFinal);
    // Count newly typed characters only, using the word-aligned comparison.
    // Backspacing or editing does not erase mistakes already counted.
    var p = before.typed, n = next.typed, start = 0, oldEnd = p.length, end = n.length;
    while (start < oldEnd && start < end && p.charAt(start) === n.charAt(start)) { start++; }
    while (oldEnd > start && end > start && p.charAt(oldEnd - 1) === n.charAt(end - 1)) { oldEnd--; end--; }
    var deltaTyped = end - start, deltaCorrect = 0;
    for (var i = start; i < end; i++) { if (next.typedCorrect[i]) { deltaCorrect++; } }
    var deltaErrors = deltaTyped - deltaCorrect, editPenalty = 0;
    // A deletion or cursor edit can introduce a mistake without adding an
    // incorrect character. E.g. "alpha " -> "alph " -> "alph beta" formerly
    // completed at 100% accuracy. Charge one error for the edit, reclassifying
    // a credited character instead of inventing a keystroke or inflating WPM.
    if (next.hadMistake && !deltaErrors && (stats.correct || 0) + deltaCorrect > 0) {
      var retainedMistake = false;
      for (i = 0; i < start; i++) {
        if (before.typedCorrect[i] && !next.typedCorrect[i]) { retainedMistake = true; break; }
      }
      for (i = 0; !retainedMistake && oldEnd + i < p.length; i++) {
        if (before.typedCorrect[oldEnd + i] && !next.typedCorrect[end + i]) { retainedMistake = true; }
      }
      if (retainedMistake || !before.hadMistake ||
          (stats.correct || 0) + deltaCorrect === (stats.typed || 0) + deltaTyped) {
        editPenalty = 1;
      }
    }
    stats.typed = (stats.typed || 0) + deltaTyped;
    stats.correct = (stats.correct || 0) + deltaCorrect - editPenalty;
    stats.errors = (stats.errors || 0) + deltaErrors + editPenalty;
    return { deltaTyped: deltaTyped, deltaCorrect: deltaCorrect, hadMistake: next.hadMistake,
      complete: next.complete, comparison: next };
  }

  // A sentence shared by several words only needs one repetition in ordinary
  // Sentences Only practice. When resuming, keep the completed prefix and the
  // current item, then remove only repeated prompts from the remaining tail.
  function uniqueSentenceQueue(state, queue, typingPunctuation, keepThrough, currentStorySentences) {
    var seen = new Set();
    return queue.filter(function(entry, index) {
      var quiz = state.quizzes[entry.quizId] || [];
      var wordIndex = findWordIndexById(quiz, entry.wordId);
      if (wordIndex < 0) { return true; }
      var useBookSentence = index === keepThrough ? currentStorySentences : true;
      var target = getTypingTarget(quiz[wordIndex], 'sentences-only', useBookSentence, typingPunctuation);
      var key = normalizePracticeKeyboard(target, typingPunctuation);
      var repeated = seen.has(key);
      seen.add(key);
      return index <= keepThrough || !repeated;
    });
  }

  function applyTypingInput(stats, prevInput, newInput, target) {
    // stats: { typed, correct, errors } mutated in place. Returns delta info.
    var prev = String(prevInput || '');
    var next = String(newInput || '');
    var i, deltaTyped = 0, deltaCorrect = 0;
    // Ignore unchanged text on both sides of a selection or cursor edit.
    // Removing text does not refund an earlier error or add a keystroke.
    var start = 0, oldEnd = prev.length, end = next.length;
    while (start < oldEnd && start < end && prev.charAt(start) === next.charAt(start)) { start++; }
    while (oldEnd > start && end > start && prev.charAt(oldEnd - 1) === next.charAt(end - 1)) {
      oldEnd--;
      end--;
    }
    for (i = start; i < end; i++) {
      deltaTyped++;
      if (i < target.length && next.charAt(i) === target.charAt(i)) { deltaCorrect++; }
      else { stats.errors = (stats.errors || 0) + 1; }
    }
    stats.typed = (stats.typed || 0) + deltaTyped;
    stats.correct = (stats.correct || 0) + deltaCorrect;
    return {
      deltaTyped: deltaTyped,
      deltaCorrect: deltaCorrect,
      hadMistake: next !== target.slice(0, next.length)
    };
  }

  function accuracyFromStats(stats) {
    if (!stats || !stats.typed) { return 100; }
    // One decimal so a corrected typo is always visible (never rounds up to 100%).
    var rounded = Math.round((stats.correct / stats.typed) * 1000) / 10;
    return stats.correct < stats.typed ? Math.min(99.9, rounded) : 100;
  }

  function computeWpm(charsTyped, durationMs) {
    if (!charsTyped || !durationMs || durationMs < 1) { return 0; }
    var minutes = durationMs / 60000;
    return Math.max(0, Math.round((charsTyped / 5) / minutes));
  }

  // ---------- Dates & statistics ----------
  function formatDate(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function formatTime(d) {
    d = d || new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  // 12-hour display clock (used only for the UI; stored history times stay 24-hour).
  function formatClock12(d) {
    d = d || new Date();
    var h = d.getHours();
    var suffix = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) { h = 12; }
    return h + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + ' ' + suffix;
  }

  function isoNow() {
    var d = new Date();
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + 'T' +
      pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds()) + 'Z';
  }

  function parseDate(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) { return null; }
    return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  }

  function addDays(date, days) {
    var d = new Date(date.getTime());
    d.setDate(d.getDate() + days);
    return d;
  }

  function daysBetween(a, b) {
    var da = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
    var db = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
    return Math.round((db - da) / 86400000);
  }

  function monthMatrix(year, month) {
    // month: 0-11. Returns array of 42 cell objects {dateStr, day, inMonth}.
    var first = new Date(year, month, 1);
    var startOffset = first.getDay(); // Sunday = 0
    var start = new Date(year, month, 1 - startOffset);
    var cells = [];
    var i, d;
    for (i = 0; i < 42; i++) {
      d = addDays(start, i);
      cells.push({
        dateStr: formatDate(d),
        day: d.getDate(),
        inMonth: d.getMonth() === month,
        year: d.getFullYear(),
        month: d.getMonth()
      });
    }
    return cells;
  }

  function recordSession(state, quizId, mode, wordsTyped, stats, durationMs, sessionId) {
    if (sessionId) {
      for (var si=0; si<state.history.length; si++) { if (state.history[si].id===sessionId) { return state.history[si]; } }
    }
    var d = new Date();
    var charsTyped = stats.typed || 0;
    var correctChars = stats.correct || 0;
    var rec = {
      id: sessionId || (makeId('H', 10) + d.getTime().toString(36)),
      timestamp: d.getTime(),
      date: formatDate(d),
      time: formatTime(d),
      quizId: normalizeSessionQuizId(quizId),
      mode: MODES.indexOf(mode) >= 0 ? mode : 'word-sentence',
      wordsTyped: wordsTyped,
      charsTyped: charsTyped,
      correctChars: correctChars,
      accuracy: accuracyFromStats(stats),
      wpm: computeWpm(charsTyped, durationMs),
      durationMs: durationMs
    };
    state.history.push(rec);
    return rec;
  }

  function getDailyStats(history) {
    var map = {};
    var i, rec, day;
    for (i = 0; i < history.length; i++) {
      rec = history[i];
      if (!parseDate(rec.date)) { continue; }
      if (!map[rec.date]) {
        map[rec.date] = { date: rec.date, wordsTyped: 0, sessions: 0, charsTyped: 0, correctChars: 0, accuracy: 0, wpmSum: 0, wpmCount: 0, durationMs: 0 };
      }
      day = map[rec.date];
      day.wordsTyped += rec.wordsTyped || 0;
      day.sessions += 1;
      day.charsTyped += rec.charsTyped || 0;
      day.correctChars += rec.correctChars || 0;
      day.wpmSum += rec.wpm || 0;
      day.wpmCount += 1;
      day.durationMs += rec.durationMs || 0;
    }
    var keys = Object.keys(map);
    for (i = 0; i < keys.length; i++) {
      day = map[keys[i]];
      day.accuracy = day.charsTyped > 0 ? accuracyFromStats({ typed: day.charsTyped, correct: day.correctChars }) : 0;
      day.avgWpm = day.wpmCount > 0 ? Math.round(day.wpmSum / day.wpmCount) : 0;
    }
    return map;
  }

  function getOverallStats(state) {
    var ids = getQuizIds(state);
    var i, j, q, item, totalWords = 0, activeWords = 0, masteredWords = 0, remainingPasses = 0;
    for (i = 0; i < ids.length; i++) {
      q = state.quizzes[ids[i]] || [];
      for (j = 0; j < q.length; j++) {
        item = q[j];
        totalWords++;
        if (item.status === 'archived') { masteredWords++; }
        else {
          activeWords++;
          remainingPasses += Math.max(0, 3 - (item.masteryPasses || 0));
        }
      }
    }
    var history = state.history || [];
    var charsTyped = 0, correctChars = 0, wordsTyped = 0, wpmWeighted = 0, wpmChars = 0;
    for (i = 0; i < history.length; i++) {
      charsTyped += history[i].charsTyped || 0;
      correctChars += history[i].correctChars || 0;
      wordsTyped += history[i].wordsTyped || 0;
      wpmWeighted += (history[i].wpm || 0) * (history[i].charsTyped || 0);
      wpmChars += history[i].charsTyped || 0;
    }
    var daily = getDailyStats(history);
    var today = formatDate(new Date());
    var streak = 0;
    var cursor = new Date();
    if (!daily[today]) { cursor = addDays(cursor, -1); }
    while (daily[formatDate(cursor)]) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return {
      totalWords: totalWords,
      activeWords: activeWords,
      masteredWords: masteredWords,
      otherWords: (state.quizzes[OTHER_QUIZ] || []).length,
      remainingPasses: remainingPasses,
      avgAccuracy: charsTyped > 0 ? accuracyFromStats({ typed: charsTyped, correct: correctChars }) : 0,
      avgWpm: wpmChars > 0 ? Math.round(wpmWeighted / wpmChars) : 0,
      totalWordsTyped: wordsTyped,
      totalSessions: history.length,
      todayWords: daily[today] ? daily[today].wordsTyped : 0,
      streakDays: streak,
      daily: daily
    };
  }

  function getLastNDays(daily, n, endDate) {
    var end = endDate || new Date();
    var out = [];
    var i, d, key, day;
    for (i = n - 1; i >= 0; i--) {
      d = addDays(end, -i);
      key = formatDate(d);
      day = daily[key];
      out.push({
        date: key,
        label: (d.getMonth() + 1) + '/' + d.getDate(),
        wordsTyped: day ? day.wordsTyped : 0,
        accuracy: day && day.charsTyped > 0 ? day.accuracy : null,
        sessions: day ? day.sessions : 0,
        charsTyped: day ? day.charsTyped : 0
      });
    }
    return out;
  }

  function linearRegression(values) {
    // values in chronological order, y = a + b*x
    var n = values.length;
    if (n < 2) { return { slope: 0, intercept: values[0] || 0 }; }
    var sumX = 0, sumY = 0, sumXY = 0, sumXX = 0, i;
    for (i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
    }
    var denom = (n * sumXX - sumX * sumX);
    var slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
    var intercept = (sumY - slope * sumX) / n;
    return { slope: slope, intercept: intercept };
  }

  function getPrediction(state) {
    var overall = getOverallStats(state);
    var today = new Date();
    var last7 = getLastNDays(overall.daily, 7, today);
    var sum7 = 0, activeDays = 0, i;
    var wordsSeries = [];
    for (i = 0; i < last7.length; i++) {
      sum7 += last7[i].wordsTyped;
      if (last7[i].wordsTyped > 0) { activeDays++; }
      wordsSeries.push(last7[i].wordsTyped);
    }
    var avgPerDay = sum7 / 7;
    var reg = linearRegression(wordsSeries);
    var labels14 = getLastNDays(overall.daily, 14, today);
    var series14 = [];
    for (i = 0; i < labels14.length; i++) { series14.push(labels14[i].wordsTyped); }
    var reg14 = linearRegression(series14);
    var forecastNext7 = 0;
    for (i = series14.length; i < series14.length + 7; i++) {
      var f = reg14.intercept + reg14.slope * i;
      forecastNext7 += Math.max(0, f);
    }
    var result = {
      avgPerDay7: Math.round(avgPerDay * 10) / 10,
      activeDaysLast7: activeDays,
      activeWords: overall.activeWords,
      remainingPasses: overall.remainingPasses,
      trendSlope14: Math.round(reg14.slope * 10) / 10,
      forecastNext7: Math.round(forecastNext7),
      daysToTypeActiveOnce: null,
      daysToMasterAll: null,
      etaMasteryDate: null,
      note: ''
    };
    if (avgPerDay >= 0.1) {
      result.daysToTypeActiveOnce = Math.max(1, Math.ceil(overall.activeWords / avgPerDay));
      // wordsTyped counts words typed; mastery requires 3 clean passes per word, each pass types the word.
      result.daysToMasterAll = Math.max(1, Math.ceil(overall.remainingPasses / avgPerDay));
      result.etaMasteryDate = formatDate(addDays(today, result.daysToMasterAll));
    } else {
      result.note = 'Not enough recent activity for a prediction yet. Complete a practice session to start the forecast.';
    }
    return result;
  }

  // ---------- Backup / restore ----------
  function exportBackupObject(state) {
    return {
      app: APP_NAME,
      format: 'vocatech-backup',
      version: STORAGE_VERSION,
      exportedAt: isoNow(),
      data: clone(state)
    };
  }

  // Validate lists before normalizing. Treating a flat vocabulary list as
  // quiz groups would silently turn every word into an empty quiz.
  function readBackupQuizzes(raw) {
    var groups = raw.quizzes !== undefined ? raw.quizzes : raw.vocabulary;
    var quizzes = {};
    var i, keys, group, bucket, quizKey;

    function addEntry(entry, key) {
      var word = typeof entry === 'string' ? entry : wordText(entry);
      if (typeof word !== 'string' || !trim(word)) { return false; }
      var id = normalizeQuizKey(key);
      if (!quizzes[id]) { quizzes[id] = []; }
      quizzes[id].push(entry);
      return true;
    }

    function addList(list, key, flat) {
      if (!isList(list)) { return false; }
      var id = normalizeQuizKey(key);
      if (!flat && !quizzes[id]) { quizzes[id] = []; }
      for (var j = 0; j < list.length; j++) {
        if (!addEntry(list[j], flat ? legacyQuizKey(list[j]) : key)) { return false; }
      }
      return true;
    }

    if (isList(groups)) {
      for (i = 0; i < groups.length; i++) {
        group = groups[i];
        if (group && (has(group, 'words') || has(group, 'items'))) {
          quizKey = group.id !== undefined ? group.id : legacyQuizKey(group);
          if (!addList(has(group, 'words') ? group.words : group.items, quizKey, false)) { return null; }
        } else if (raw.quizzes !== undefined || !addEntry(group, legacyQuizKey(group))) {
          return null;
        }
      }
    } else if (groups && typeof groups === 'object') {
      keys = Object.keys(groups);
      for (i = 0; i < keys.length; i++) {
        bucket = groups[keys[i]];
        if (bucket && !isList(bucket)) { bucket = has(bucket, 'words') ? bucket.words : bucket.items; }
        if (!addList(bucket, keys[i], false)) { return null; }
      }
    } else if (groups === undefined) {
      var flat = isList(raw) ? raw : (raw.words || raw.items || raw.entries);
      if (flat && !isList(flat) && flat.items) { flat = flat.items; }
      if (flat !== undefined && !addList(flat, null, true)) { return null; }
    } else {
      return null;
    }
    return quizzes;
  }

  function legacyQuizKey(entry) {
    if (!entry || typeof entry !== 'object') { return OTHER_QUIZ; }
    if (entry.quizId !== undefined) { return entry.quizId; }
    if (entry.quiz !== undefined) { return entry.quiz; }
    return entry.list !== undefined ? entry.list : entry.category;
  }

  function recoverRecycleIntoState(st, raw) {
    var recovered = 0, skipped = 0;
    var bins = [raw.recycleBin, raw.recycle_bin, raw.trash, raw.deleted, raw.deletedWords, raw.bin];
    var i, j, bin, list, e, word, quizKey, res;
    for (i = 0; i < bins.length; i++) {
      bin = bins[i];
      if (!bin) { continue; }
      list = Object.prototype.toString.call(bin) === '[object Array]' ? bin : (bin.items || []);
      if (Object.prototype.toString.call(list) !== '[object Array]') { continue; }
      for (j = 0; j < list.length; j++) {
        e = list[j];
        if (typeof e === 'string') {
          word = trim(e);
          if (!word) { continue; }
          res = addWord(st, OTHER_QUIZ, word, '', '');
          if (res.ok) { recovered++; } else { skipped++; }
          continue;
        }
        if (!e || typeof e !== 'object') { continue; }
        word = trim(wordText(e));
        if (!word) { continue; }
        quizKey = legacyQuizKey(e);
        res = addWord(st, normalizeQuizKey(quizKey), word, trim(e.meaning !== undefined ? e.meaning : (e.definition !== undefined ? e.definition : e.def)), trim(e.example !== undefined ? e.example : (e.sentence !== undefined ? e.sentence : e.exampleSentence)));
        if (res.ok) { recovered++; } else { skipped++; }
      }
    }
    return { recovered: recovered, skipped: skipped };
  }

  // Reject damaged v2 records before normalization can silently discard data.
  // Missing optional fields from earlier releases are valid.
  function checkBackupRecords(data, quizzes) {
    var ids = Object.keys(quizzes);
    if(data.settings&&data.settings.dailyGoal!=null&&DAILY_GOALS.indexOf(data.settings.dailyGoal)<0)return 'Invalid daily learning target.';
    if(data.settings&&data.settings.learnMethod!=null&&LEARN_METHODS.indexOf(data.settings.learnMethod)<0)return 'Invalid learning method.';
    var i, j, k, item, field, value, seen, num;
    var lists = ['variants', 'synonyms', 'antonyms', 'partsOfSpeech'];
    var texts = ['meaning', 'example', 'usage', 'notes'];
    for (i = 0; i < ids.length; i++) {
      seen = {};
      for (j = 0; j < quizzes[ids[i]].length; j++) {
        item = quizzes[ids[i]][j];
        if (typeof item === 'string') { continue; }
        var where = ' in ' + quizLabel(ids[i]) + ' at entry ' + (j + 1) + '.';
        if (item.id) {
          num = savedWordNumber(item, ids[i]);
          if (!num || seen[num]) { return 'Invalid or repeated word ID' + where; }
          seen[num] = true;
        }
        if (item.status != null && item.status !== 'active' && item.status !== 'archived') {
          return 'Invalid mastery status' + where;
        }
        if (item.masteryPasses != null && !/^[0-3]$/.test(String(item.masteryPasses))) {
          return 'Invalid mastery progress' + where;
        }
        if (item.review != null && !validReview(item.review)) { return 'Invalid flashcard review schedule' + where; }
        if (item.pronunciation != null && !validPronunciationNote(item.pronunciation)) { return 'Invalid pronunciation note' + where; }
        for (k = 0; k < texts.length; k++) {
          field = texts[k];
          if (item[field] != null && typeof item[field] !== 'string') { return 'Invalid ' + field + where; }
        }
        for (k = 0; k < lists.length; k++) {
          field = lists[k];
          value = item[field];
          if (value == null || (field !== 'partsOfSpeech' && typeof value === 'string')) { continue; }
          if (!isList(value)) { return 'Invalid ' + field + where; }
          for (var n = 0; n < value.length; n++) {
            if (typeof value[n] !== 'string' || (field === 'partsOfSpeech' && PARTS_OF_SPEECH.indexOf(value[n]) < 0)) {
              return 'Invalid ' + field + where;
            }
          }
        }
      }
    }
    var prefs = data.settings || {};
    if ((prefs.mode != null && MODES.indexOf(prefs.mode) < 0) ||
        (prefs.theme != null && THEMES.indexOf(prefs.theme) < 0) ||
        (prefs.showPartsOfSpeech != null && typeof prefs.showPartsOfSpeech !== 'boolean') ||
        (prefs.typingPunctuation != null && typeof prefs.typingPunctuation !== 'boolean')) {
      return 'Invalid practice or display preferences.';
    }
    var missed = data.missed || {};
    var missedIds = Object.keys(missed);
    for (i = 0; i < missedIds.length; i++) {
      item = missed[missedIds[i]];
      value = item && item.count;
      // Older backups can store an integer as text.
      if (!item || (typeof value !== 'number' && typeof value !== 'string') ||
          !/^\d+$/.test(String(value)) || Number(value) > 9007199254740991) {
        return 'Invalid missed-word count at entry ' + (i + 1) + '.';
      }
    }
    var history = data.history || [];
    var numbers = ['wordsTyped', 'charsTyped', 'correctChars', 'accuracy', 'wpm', 'durationMs'];
    for (i = 0; i < history.length; i++) {
      item = history[i];
      var error = 'Invalid practice history at entry ' + (i + 1) + '.';
      if (!item || typeof item !== 'object' || isList(item) || !Object.keys(item).length) { return error; }
      for (j = 0; j < numbers.length; j++) {
        value = item[numbers[j]];
        if (value != null && (typeof value !== 'number' || !isFinite(value) || value < 0)) { return error; }
      }
      if (item.accuracy > 100 || item.correctChars > item.charsTyped) { return error; }
    }
    var paused = data.pausedSession;
    if (paused != null) {
      if (typeof paused !== 'object' || isList(paused)) { return 'Invalid paused practice queue.'; }
      if (paused.mode != null && MODES.indexOf(paused.mode) < 0) { return 'Invalid paused practice mode.'; }
      if (paused.typingPunctuation != null && typeof paused.typingPunctuation !== 'boolean') { return 'Invalid paused practice punctuation setting.'; }
      if (!isList(paused.queue) || !paused.queue.length ||
          (paused.index != null && (!/^\d+$/.test(String(paused.index)) || paused.index >= paused.queue.length))) {
        return 'Invalid paused practice queue.';
      }
      var pausedMode = paused.mode == null ? 'word-sentence' : paused.mode;
      for (i = 0; i < paused.queue.length; i++) {
        item = paused.queue[i];
        if (!item || typeof item !== 'object' || isList(item)) { return 'Invalid paused word reference.'; }
        if (typeof item.quizId !== 'string' || !trim(item.quizId) ||
            typeof item.wordId !== 'string' || !trim(item.wordId)) {
          return 'Invalid paused word reference.';
        }
        if (trim(item.wordId) === STORY_WORD_ID) {
          if (pausedMode !== 'story' || !getStory(item.quizId)) { return 'Invalid paused story reference.'; }
        } else if (pausedMode === 'story') {
          return 'Invalid paused story queue.';
        }
      }
      if (pausedMode === 'story') {
        if (paused.queue.length !== 1 || trim(paused.queue[0].wordId) !== STORY_WORD_ID ||
            (paused.quizId != null && normalizeSessionQuizId(paused.quizId) !== normalizeQuizKey(paused.queue[0].quizId))) {
          return 'Invalid paused story queue.';
        }
      }
    }
    return '';
  }

  function validateAndNormalizeImport(raw, existingState) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Backup is not a JSON object.' };
    }
    var wrapped = (raw.app === APP_NAME || raw.app === LEGACY_APP_NAME) && has(raw, 'data');
    if (wrapped && raw.format != null && raw.format !== 'vocatech-backup') {
      return { ok: false, error: 'Unrecognized Word Smart backup format.' };
    }
    var candidate = wrapped ? raw.data : raw;
    if (!candidate || typeof candidate !== 'object') {
      return { ok: false, error: 'Backup has no quiz data.' };
    }
    if (raw.version > STORAGE_VERSION || candidate.version > STORAGE_VERSION) {
      var version = raw.version > STORAGE_VERSION ? raw.version : candidate.version;
      return { ok: false, error: 'Backup version ' + version + ' is newer than this app supports.' };
    }
    var current = wrapped || (Number(candidate.version) === STORAGE_VERSION && has(candidate, 'quizzes'));
    var source = current ? 'vocatech-backup' : 'legacy';
    if (current && !candidate.quizzes && !candidate.vocabulary) {
      return { ok: false, error: 'Backup has no quiz data.' };
    }
    var quizzes = readBackupQuizzes(candidate);
    if (!quizzes || (current && !Object.keys(quizzes).length)) {
      return { ok: false, error: 'Unrecognized backup format or invalid quiz data. Check that each list contains valid words.' };
    }
    if (current && ((candidate.history != null && !isList(candidate.history)) ||
        (candidate.settings != null && (typeof candidate.settings !== 'object' || isList(candidate.settings))) ||
        (candidate.missed != null && (typeof candidate.missed !== 'object' || isList(candidate.missed))))) {
      return { ok: false, error: 'Invalid practice history, missed words or settings in backup.' };
    }
    var error = current && checkBackupRecords(candidate, quizzes);
    if (error) { return { ok: false, error: error }; }
    var st = normalizeState({
      quizzes: quizzes, history: candidate.history, missed: candidate.missed,
      settings: candidate.settings, pausedSession: candidate.pausedSession
    });
    if (!current) {
      // Legacy lists can omit QZ1 entirely. On first load there is no live state to inherit.
      if (!has(quizzes, 'QZ1')) {
        st.quizzes.QZ1 = existingState && existingState.quizzes && existingState.quizzes.QZ1
          ? clone(existingState.quizzes.QZ1) : createDefaultState().quizzes.QZ1;
      }
      var recovery = recoverRecycleIntoState(st, candidate);
      if (!Object.keys(quizzes).length && !recovery.recovered) {
        return { ok: false, error: 'Unrecognized backup format or no recoverable words.' };
      }
    }
    var counts = { total: 0, archived: 0, history: st.history.length };
    var ids = getQuizIds(st);
    var k, q, j;
    for (k = 0; k < ids.length; k++) {
      q = st.quizzes[ids[k]] || [];
      if (current && quizzes[ids[k]] && quizzes[ids[k]].length !== q.length) {
        return { ok: false, error: 'Duplicate words in ' + quizLabel(ids[k]) + '. Check the backup before restoring.' };
      }
      for (j = 0; j < q.length; j++) {
        counts.total++;
        if (q[j].status === 'archived') { counts.archived++; }
      }
    }
    return {
      ok: true,
      state: st,
      meta: {
        source: source,
        counts: counts,
        summary: source === 'vocatech-backup'
          ? 'Valid Word Smart backup: ' + counts.total + ' words (' + counts.archived + ' archived), ' + counts.history + ' history entries.'
          : 'Legacy VocabType backup recognized: ' + counts.total + ' words (' + counts.archived + ' archived), ' + counts.history + ' history entries. Unassigned words are in Other words and recycle-bin entries were recovered as active.'
      }
    };
  }

  // ---------- DOCX archive export ----------
  function xmlEscape(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function buildArchiveDocumentXml(state) {
    var groups = getArchivedByQuiz(state);
    var out = [];
    out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
    out.push('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>');
    out.push('<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Word Smart - Mastered Archive</w:t></w:r></w:p>');
    var total = 0, i, j, g, item;
    for (i = 0; i < groups.length; i++) { total += groups[i].items.length; }
    if (total === 0) {
      out.push('<w:p><w:r><w:t>No mastered words in the archive yet.</w:t></w:r></w:p>');
    }
    for (i = 0; i < groups.length; i++) {
      g = groups[i];
      out.push('<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>' + xmlEscape(g.label + ' (' + g.quizId + ')') + '</w:t></w:r></w:p>');
      for (j = 0; j < g.items.length; j++) {
        item = g.items[j];
        out.push('<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>' + xmlEscape(item.id + ' \u2014 ' + item.word) + '</w:t></w:r></w:p>');
        out.push('<w:p><w:r><w:t xml:space="preserve">Meaning: ' + xmlEscape(item.meaning || '(none)') + '</w:t></w:r></w:p>');
        out.push('<w:p><w:r><w:t xml:space="preserve">Example: ' + xmlEscape(item.example || '(none)') + '</w:t></w:r></w:p>');
        if (item.usage) {
          out.push('<w:p><w:r><w:t xml:space="preserve">Usage: ' + xmlEscape(item.usage) + '</w:t></w:r></w:p>');
        }
      }
    }
    out.push('<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>');
    out.push('</w:body></w:document>');
    return out.join('');
  }

  function buildContentTypesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>';
  }

  function buildRelsXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';
  }

  function buildDocumentRelsXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';
  }

  function buildStylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:color w:val="1F4E79"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="2E75B6"/></w:rPr></w:style>' +
      '</w:styles>';
  }

  function utf8Bytes(str) {
    var s = String(str);
    var bytes = [];
    var i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 0x80) { bytes.push(c); }
      else if (c < 0x800) {
        bytes.push(0xC0 | (c >> 6));
        bytes.push(0x80 | (c & 0x3F));
      } else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var c2 = s.charCodeAt(i + 1);
        var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        i++;
        bytes.push(0xF0 | (cp >> 18));
        bytes.push(0x80 | ((cp >> 12) & 0x3F));
        bytes.push(0x80 | ((cp >> 6) & 0x3F));
        bytes.push(0x80 | (cp & 0x3F));
      } else {
        bytes.push(0xE0 | (c >> 12));
        bytes.push(0x80 | ((c >> 6) & 0x3F));
        bytes.push(0x80 | (c & 0x3F));
      }
    }
    return bytes;
  }

  var CRC_TABLE = null;
  function makeCrcTable() {
    var table = [];
    var c, n, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c >>> 0;
    }
    return table;
  }

  function crc32(bytes) {
    if (!CRC_TABLE) { CRC_TABLE = makeCrcTable(); }
    var crc = 0xFFFFFFFF;
    var i;
    for (i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function writeUint16(arr, v) {
    arr.push(v & 0xFF, (v >>> 8) & 0xFF);
  }

  function writeUint32(arr, v) {
    arr.push(v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF);
  }

  function buildZip(entries) {
    // entries: [{name:'...', data:'string'}], stored (no compression).
    var out = [];
    var central = [];
    var offset = 0;
    var dosTime = 0x6000; // 12:00:00
    var dosDate = 0x58A5; // 2024-05-05 (arbitrary valid date)
    var i, e, nameBytes, dataBytes, crc, local, j;
    for (i = 0; i < entries.length; i++) {
      e = entries[i];
      nameBytes = utf8Bytes(e.name);
      dataBytes = utf8Bytes(e.data);
      crc = crc32(dataBytes);
      local = [];
      writeUint32(local, 0x04034B50);
      writeUint16(local, 20);
      writeUint16(local, 0x0800);
      writeUint16(local, 0); // stored
      writeUint16(local, dosTime);
      writeUint16(local, dosDate);
      writeUint32(local, crc);
      writeUint32(local, dataBytes.length);
      writeUint32(local, dataBytes.length);
      writeUint16(local, nameBytes.length);
      writeUint16(local, 0);
      local = local.concat(nameBytes).concat(dataBytes);
      for (j = 0; j < local.length; j++) { out.push(local[j]); }
      central.push({
        nameBytes: nameBytes,
        crc: crc,
        size: dataBytes.length,
        offset: offset
      });
      offset += local.length;
    }
    var centralStart = offset;
    var cd = [];
    var c;
    for (i = 0; i < central.length; i++) {
      c = central[i];
      writeUint32(cd, 0x02014B50);
      writeUint16(cd, 20);
      writeUint16(cd, 20);
      writeUint16(cd, 0x0800);
      writeUint16(cd, 0);
      writeUint16(cd, dosTime);
      writeUint16(cd, dosDate);
      writeUint32(cd, c.crc);
      writeUint32(cd, c.size);
      writeUint32(cd, c.size);
      writeUint16(cd, c.nameBytes.length);
      writeUint16(cd, 0);
      writeUint16(cd, 0);
      writeUint16(cd, 0);
      writeUint16(cd, 0);
      writeUint32(cd, 0);
      writeUint32(cd, c.offset);
      for (j = 0; j < c.nameBytes.length; j++) { cd.push(c.nameBytes[j]); }
    }
    for (j = 0; j < cd.length; j++) { out.push(cd[j]); }
    // End of central directory
    writeUint32(out, 0x06054B50);
    writeUint16(out, 0);
    writeUint16(out, 0);
    writeUint16(out, central.length);
    writeUint16(out, central.length);
    writeUint32(out, cd.length);
    writeUint32(out, centralStart);
    writeUint16(out, 0);
    return out;
  }

  function buildArchiveDocxBytes(state) {
    var entries = [
      { name: '[Content_Types].xml', data: buildContentTypesXml() },
      { name: '_rels/.rels', data: buildRelsXml() },
      { name: 'word/document.xml', data: buildArchiveDocumentXml(state) },
      { name: 'word/styles.xml', data: buildStylesXml() },
      { name: 'word/_rels/document.xml.rels', data: buildDocumentRelsXml() }
    ];
    return buildZip(entries);
  }

  var api = {
    QUIZ_COUNT: QUIZ_COUNT,
    OTHER_QUIZ: OTHER_QUIZ,
    STORAGE_VERSION: STORAGE_VERSION,
    MODES: MODES,
    STORY_WORD_ID: STORY_WORD_ID,
    THEMES: THEMES,
    PARTS_OF_SPEECH: PARTS_OF_SPEECH,
    resolveTheme: resolveTheme,
    QZ1_STARTERS: QZ1_STARTERS,
    quizIdForNumber: quizIdForNumber,
    quizNumber: quizNumber,
    quizLabel: quizLabel,
    displayQuizLabel: displayQuizLabel,
    normalizeSessionQuizId: normalizeSessionQuizId,
    normalizeVariants: normalizeVariants,
    normalizePausedSession: normalizePausedSession,
    normalizeSessionMistakes: normalizeSessionMistakes,
    wordIdFor: wordIdFor,
    parseWordNumber: parseWordNumber,
    getQuizIds: getQuizIds,
    normalizeQuizKey: normalizeQuizKey,
    createEmptyState: createEmptyState,
    createDefaultState: createDefaultState,
    installBook: installBook,
    fillQuickQuiz1StarterFields: fillQuickQuiz1StarterFields,
    dictionaryEntry: dictionaryEntry,
    getBookMeta: getBookMeta,
    getStory: getStory,
    getStoryText: getStoryText,
    getStoryTypingTarget: getStoryTypingTarget,
    getStoryPrompt: getStoryPrompt,
    parseStoryMarkdown: parseStoryMarkdown,
    getTypingRow: getTypingRow,
    getTypingRowForItem: getTypingRowForItem,
    getTypingSentence: getTypingSentence,
    getLookupLinks: getLookupLinks,
    getPronunciation: getPronunciation,
    validPronunciationNote: validPronunciationNote,
    getUsageNotes: getUsageNotes,
    quizIdFromWordId: quizIdFromWordId,
    normalizeState: normalizeState,
    validReview: validReview,
    reviewSchedule: reviewSchedule,
    reviewSummary: reviewSummary,
    reviewPlan: reviewPlan,
    reviewLevel: reviewLevel,
    reviewDifficulty: reviewDifficulty,
    getClozePrompt: getClozePrompt,
    reviewQuestion: reviewQuestion,
    getIpaSounds: getIpaSounds,
    getVisualMemory: getVisualMemory,
    nextWordNumber: nextWordNumber,
    findWordIndexByWord: findWordIndexByWord,
    findWordIndexById: findWordIndexById,
    addWord: addWord,
    editWord: editWord,
    parseBulkEntries: parseBulkEntries,
    previewBulk: previewBulk,
    bulkAdd: bulkAdd,
    getMasteryTarget: getMasteryTarget,
    masterySubmit: masterySubmit,
    restoreWord: restoreWord,
    deleteWord: deleteWord,
    clearStats: clearStats,
    getArchivedByQuiz: getArchivedByQuiz,
    hasMeaning: hasMeaning,
    hasExample: hasExample,
    isMissingField: isMissingField,
    searchWords: searchWords,
    getMissingWords: getMissingWords,
    isRecallAnswerCorrect: isRecallAnswerCorrect,
    getMasteredPracticeQueue: getMasteredPracticeQueue,
    getDisplayText: getDisplayText,
    getTypingTarget: getTypingTarget,
    getPracticePrompt: getPracticePrompt,
    comparePracticeInput: comparePracticeInput,
    applyPracticeInput: applyPracticeInput,
    uniqueSentenceQueue: uniqueSentenceQueue,
    applyTypingInput: applyTypingInput,
    accuracyFromStats: accuracyFromStats,
    computeWpm: computeWpm,
    formatDate: formatDate,
    formatTime: formatTime,
    formatClock12: formatClock12,
    isoNow: isoNow,
    parseDate: parseDate,
    addDays: addDays,
    daysBetween: daysBetween,
    monthMatrix: monthMatrix,
    recordSession: recordSession,
    getDailyStats: getDailyStats,
    getOverallStats: getOverallStats,
    getLastNDays: getLastNDays,
    linearRegression: linearRegression,
    getPrediction: getPrediction,
    exportBackupObject: exportBackupObject,
    validateAndNormalizeImport: validateAndNormalizeImport,
    buildArchiveDocumentXml: buildArchiveDocumentXml,
    buildArchiveDocxBytes: buildArchiveDocxBytes,
    xmlEscape: xmlEscape,
    clone: clone
  };

  if (global) { global.VocaCore = api; }
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
}(typeof window !== 'undefined' ? window : this));

// Account-independent time intervals, not counters: union is associative,
// idempotent and counts simultaneous activity on multiple devices only once.
(function(root){
 'use strict';
 const STUDY_IDLE=300000,TYPING_IDLE=60000,CHECKPOINT=10000,MAX_GAP=20000;
 const empty=()=>({version:1,study:[],typing:[]});
 function ranges(list){
  const sorted=list.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),out=[];
  for(const [start,end] of sorted){
   const last=out[out.length-1];
   if(last&&start<=last[1])last[1]=Math.max(last[1],end);
   else out.push([start,end]);
  }
  return out;
 }
 function normalize(raw,max=Number.MAX_SAFE_INTEGER){
  if(!raw||raw.version!==1||!Array.isArray(raw.study)||!Array.isArray(raw.typing))return null;
  for(const rows of [raw.study,raw.typing]){
   if(rows.length>40000||rows.some(r=>!Array.isArray(r)||r.length!==2||
    !Number.isSafeInteger(r[0])||!Number.isSafeInteger(r[1])||r[0]<0||r[1]<=r[0]||r[1]>max))return null;
  }
  const typing=ranges(raw.typing);
  return {version:1,study:ranges([...raw.study,...typing]),typing};
 }
 function merge(...items){
  let study=[],typing=[];
  for(const item of items){if(!item)continue;for(const r of item.study)study.push(r);for(const r of item.typing)typing.push(r);}
  return {version:1,study:ranges([...study,...typing]),typing:ranges(typing)};
 }
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const has=s=>s.study.length>0;
 function total(rows,start=0,end=Number.MAX_SAFE_INTEGER){
  return rows.reduce((n,r)=>n+Math.max(0,Math.min(end,r[1])-Math.max(start,r[0])),0);
 }
 // All displayed periods share the same local calendar boundaries. Use
 // calendar dates instead of millisecond multiples (DST can shift midnight).
 function periodStart(now,period){
  const d=new Date(now),y=d.getFullYear(),m=d.getMonth();
  const day=period==='month'?1:d.getDate()-(period==='week'?(d.getDay()+6)%7:0);
  return new Date(y,m,day);
 }
 function shiftPeriod(d,period,n){
  return new Date(d.getFullYear(),d.getMonth()+(period==='month'?n:0),
   period==='month'?1:d.getDate()+n*(period==='week'?7:1));
 }
 function totals(s,now=Date.now()){
  const day=periodStart(now,'day'),week=periodStart(now,'week'),month=periodStart(now,'month');
  const next=shiftPeriod(day,'day',1),nextWeek=shiftPeriod(week,'week',1),nextMonth=shiftPeriod(month,'month',1);
  return {
   study:total(s.study),typing:total(s.typing),
   todayStudy:total(s.study,+day,+next),todayTyping:total(s.typing,+day,+next),
   weekStudy:total(s.study,+week,+nextWeek),weekTyping:total(s.typing,+week,+nextWeek),
   monthStudy:total(s.study,+month,+nextMonth),monthTyping:total(s.typing,+month,+nextMonth)
  };
 }
 // Read-only chart buckets computed from the already unioned intervals.
 // Include empty periods, oldest first, and the current partial period.
 function trend(s,period='day',now=Date.now()){
  const count=period==='day'?7:6;
  if(!['day','week','month'].includes(period))return trend(s,'day',now);
  const current=periodStart(now,period),buckets=[];
  for(let i=1-count;i<=0;i++){
   const start=+shiftPeriod(current,period,i),end=+shiftPeriod(current,period,i+1);
   buckets.push({start,end,study:total(s.study,start,end),typing:total(s.typing,start,end)});
  }
  const peak=Math.max(...buckets.map(b=>b.study),...buckets.map(b=>b.typing));
  const steps=[1,5,10,15,30,60,120,300,600,900,1800,3600,7200,10800,21600,43200,86400,172800,259200,432000,864000,1728000,2592000];
  const half=(steps.find(step=>step*2000>=peak)||Math.ceil(peak/2000))*1000 || 1000;
  return {buckets,ceiling:2*half};
 }
 function format(ms){
  const seconds=Math.max(0,Math.floor(ms/1000)),minutes=Math.floor(seconds/60);
  return minutes>=60?Math.floor(minutes/60)+'h '+minutes%60+'m':minutes?minutes+'m '+seconds%60+'s':seconds+'s';
 }
 // Activity is credited only until its idle deadline. A delayed/frozen timer
 // credits at most one checkpoint, never the whole time the device slept.
 function clock(now,active=true){
  let last=now,activity=active?now:null,typed=null,live=false,foreground=active;
  function advance(t){
   const result=empty();
   if(!Number.isSafeInteger(t))return result;
   if(t<last){last=t;activity=foreground?t:null;typed=null;return result;}
   const from=last,to=t-last>MAX_GAP?last+CHECKPOINT:t;last=t;
   if(!foreground||activity===null)return result;
   const end=Math.min(to,activity+STUDY_IDLE);
   if(end>from)result.study.push([from,end]);
   if(live&&typed!==null){const stop=Math.min(end,typed+TYPING_IDLE);if(stop>from)result.typing.push([from,stop]);}
   return result;
  }
  function input(t,typing=false){
   const r=advance(t);
   if(foreground){activity=t;if(typing&&live)typed=t;}
   return r;
  }
  function visible(t,value){
   const r=advance(t);
   if(foreground!==value){foreground=value;activity=value?t:null;typed=null;}
   return r;
  }
  function practice(t,value){
   const r=advance(t);
   if(live!==value){live=value;typed=null;}
   return r;
  }
  return {advance,input,visible,practice};
 }
 root.VocaStudyTimeCore={empty,normalize,merge,equal,has,totals,trend,format,clock,CHECKPOINT};
})(typeof window!=='undefined'?window:globalThis);

// Compact bookmarks use the existing first-party identity and D1 binding.
// No study data, book bytes or client-supplied account identity are stored here.
const BOOK_CHAPTER_ID='word-smart-i-chapter2';
function positionRecord(row){return row?{page:row.page,changedAt:row.changed_at,changeId:row.change_id}:null;}
async function readingPosition(request,env,path){
  if(request.method!=='POST')return json({error:'Use POST.'},405);
  const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
  if(request.headers.get('x-vocatech-reader')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
    (origin&&origin!==new URL(request.url).origin&&site!=='same-origin')||(site&&site!=='same-origin'&&site!=='none'))
    return json({error:'Invalid bookmark request.'},403);
  const account=studyOwner(request);
  if(!account)return json({error:'Sign in to sync reading position.'},401);
  let body;
  try{body=await readBody(request,2048);}catch(e){return json({error:'Invalid bookmark request.'},400);}
  if(!body||body.chapter!==BOOK_CHAPTER_ID)return json({error:'Unknown chapter.'},400);
  try{
    const read=()=>protectedRead(env,account,'reading-position');
    if(path==='/api/reading-position/read')return json({account,position:positionRecord(await read()),serverTime:Date.now()});
    if(body.account!==account)return json({error:'Account changed. Check the new account before syncing.'},409);
    const p=body.position,now=Date.now();
    if(!p||!Number.isInteger(p.page)||p.page<1||p.page>216||!Number.isSafeInteger(p.changedAt)||p.changedAt<=0||p.changedAt>now+300000||
      typeof p.changeId!=='string'||!/^[A-Za-z0-9-]{8,80}$/.test(p.changeId))return json({error:'Invalid bookmark.'},400);
    await read();
    // A delayed offline write cannot replace a newer navigation. A tie is stable
    // even if separate devices edit during the same millisecond.
    await env.DB.prepare('INSERT INTO vocatech_book_reading_position (user_id,chapter_id,page,changed_at,change_id) VALUES (?,?,?,?,?) ON CONFLICT(user_id,chapter_id) DO UPDATE SET page=excluded.page,changed_at=excluded.changed_at,change_id=excluded.change_id WHERE excluded.changed_at > vocatech_book_reading_position.changed_at OR (excluded.changed_at = vocatech_book_reading_position.changed_at AND excluded.change_id > vocatech_book_reading_position.change_id)').bind(account,BOOK_CHAPTER_ID,p.page,p.changedAt,p.changeId).run();
    return json({account,position:positionRecord(await read()),serverTime:Date.now()});
  }catch(e){return json({error:'Bookmark sync is temporarily unavailable. Your local page is safe.'},503);}
}

// Shared bounded schema and deterministic per-chapter merge. No book text or
// account data is embedded in a bookmark; only numeric layout anchors.
const BookResumeCore=(()=>{
  const views={'word-smart-i-introduction':0,'word-smart-i-learning-new-words':1,'word-smart-i-sat-hit-parade':4,'word-smart-i-gre-hit-parade':5};
  const empty=()=>({version:1,records:{}});
  const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  const number=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
  function key(r){
    if(!r||typeof r!=='object')return null;
    if(r.kind==='view'&&Object.hasOwn(views,r.view))return String(views[r.view]);
    if(r.kind==='chapter'&&int(r.chapter,6,13))return String(r.chapter);
    if(['words','pdf'].includes(r.kind))return '2';
    if(r.kind==='exam')return '3';
    if(r.kind==='answers')return '14';
    return null;
  }
  function position(r){
    const k=key(r);if(k===null)return null;
    const x={kind:r.kind,scroll:number(r.scroll,1e7)?Math.round(r.scroll):0};
    if(r.kind==='view')x.view=r.view;
    if(r.kind==='chapter')x.chapter=r.chapter;
    if(r.kind==='words'&&int(r.group,1,86))x.group=r.group;
    if(r.kind==='pdf'&&int(r.page,1,216))x.page=r.page;
    if(r.kind==='exam'){if(int(r.drill,1,48))x.drill=r.drill;if(r.review===true)x.review=true;}
    if(r.kind==='answers'){if(!['quick','final'].includes(r.mode)||!int(r.number,1,r.mode==='quick'?86:48))return null;x.mode=r.mode;x.number=r.number;}
    if(int(r.anchor,0,20000)&&number(r.fraction,1)){x.anchor=r.anchor;x.fraction=Math.round(r.fraction*1000)/1000;}
    if(number(r.ratio,1))x.ratio=Math.round(r.ratio*10000)/10000;
    return x;
  }
  function record(r,max=Number.MAX_SAFE_INTEGER){
    const p=position(r);
    return p&&Number.isSafeInteger(r.changedAt)&&r.changedAt>=0&&r.changedAt<=max&&typeof r.changeId==='string'&&/^[A-Za-z0-9-]{8,80}$/.test(r.changeId)?{...p,changedAt:r.changedAt,changeId:r.changeId}:null;
  }
  function normalize(s,max=Number.MAX_SAFE_INTEGER){
    if(!s||s.version!==1||!s.records||Array.isArray(s.records)||typeof s.records!=='object')return null;
    const output=empty(),entries=Object.entries(s.records);
    if(entries.length>15)return null;
    for(const [k,r] of entries){const p=record(r,max);if(!p||key(p)!==k)return null;output.records[k]=p;}
    return output;
  }
  function compare(a,b){if(!a)return b?-1:0;if(!b)return 1;return a.changedAt-b.changedAt||(a.changeId>b.changeId?1:a.changeId<b.changeId?-1:JSON.stringify(a).localeCompare(JSON.stringify(b)));}
  function merge(a,b){const x=empty();for(const s of [normalize(a),normalize(b)])if(s)for(const [k,r] of Object.entries(s.records))if(compare(r,x.records[k])>0)x.records[k]=r;return x;}
  function latest(s){return Object.values(s?.records||{}).reduce((a,b)=>compare(b,a)>0?b:a,null);}
  const equal=(a,b)=>JSON.stringify(normalize(a)||empty())===JSON.stringify(normalize(b)||empty());
  return {empty,key,position,record,normalize,compare,merge,latest,equal};
})();

// Independent account-private reading history; merges individual chapter
// positions with optimistic revision control. Existing study tables untouched.
async function bookResumeRoute(request,env,path){
  if(request.method!=='POST')return json({error:'Use POST.'},405);
  const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
  if(request.headers.get('x-vocatech-resume')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
     (origin&&origin!==new URL(request.url).origin)||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Invalid reading request.'},403);
  const account=studyOwner(request);
  if(!account)return json({error:'Sign in to sync reading position.'},401);
  try{
    let body;try{body=await readBody(request,24000)}catch(e){return json({error:'Invalid reading request.'},400)}
    if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Invalid reading request.'},400);
    const read=()=>protectedRead(env,account,'book-resume');
    const response=row=>json({account,revision:row?.revision||0,state:row?JSON.parse(row.payload):BookResumeCore.empty(),serverTime:Date.now()});
    if(path.endsWith('/read'))return response(await read());
    if(body.account!==account)return json({error:'Account changed.'},409);
    const incoming=BookResumeCore.normalize(body.state,Date.now()+300000);
    if(!incoming)return json({error:'Invalid reading bookmark.'},400);
    for(let attempt=0;attempt<5;attempt++){
      const row=await read(),previous=row?BookResumeCore.normalize(JSON.parse(row.payload)):BookResumeCore.empty();
      if(!previous)throw Error('Invalid stored record');
      const merged=BookResumeCore.merge(previous,incoming);
      if(BookResumeCore.equal(merged,previous))return response(row);
      const payload=JSON.stringify(merged),revision=(row?.revision||0)+1;
      const result=row?await env.DB.prepare('UPDATE vocatech_book_resume SET revision=?,payload=? WHERE user_id=? AND revision=?').bind(revision,payload,account,row.revision).run():
        await env.DB.prepare('INSERT INTO vocatech_book_resume(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,revision,payload).run();
      if(result.meta.changes===1)return response({revision,payload});
    }
    return json({error:'Reading position changed on another device. Retry.'},409);
  }catch(e){return json({error:'Reading position sync is temporarily unavailable. Your device copy is safe.'},503)}
}

// Account backups use the same first-party authentication and durable D1.
// Triggers save latest + prior checkpoints atomically with each live mutation.
// No user-controlled table names, accounts, or payloads in SQL identifiers.
const BACKUP_AREAS={
 'vocabulary':{table:'vocatech_cloud_sync',columns:'revision,payload,updated_at',revision:'revision',payload:'payload'},
 'quick-quizzes':{table:'vocatech_original_quiz_progress',columns:'revision,payload',revision:'revision',payload:'payload'},
 'final-exam':{table:'vocatech_exam_progress',columns:'revision,payload',revision:'revision',payload:'payload'},
 'sat-gre':{table:'vocatech_hit_parade_progress',columns:'revision,payload',revision:'revision',payload:'payload'},
 'chapter-study':{table:'vocatech_extra_study_progress',columns:'revision,payload',revision:'revision',payload:'payload'},
 'study-time':{table:'vocatech_study_time',columns:'revision,payload',revision:'revision',payload:'payload'},
 'book-resume':{table:'vocatech_book_resume',columns:'revision,payload',revision:'revision',payload:'payload'},
 'reading-position':{table:'vocatech_book_reading_position',columns:'page,changed_at,change_id',revision:'changed_at',payload:"json_object('page',page,'changedAt',changed_at,'changeId',change_id)",where:" AND chapter_id='word-smart-i-chapter2'"}
};
const BACKUP_STAMP="strftime('%Y-%m-%dT%H:%M:%fZ','now')";
async function latestBackup(env,account,area){
 return env.DB.prepare("SELECT revision,payload,saved_at FROM vocatech_account_backup WHERE user_id=? AND area=? AND slot='latest'").bind(account,area).first();
}
function backupInsert(env,account,area,row,stamp){
 const m=BACKUP_AREAS[area];
 if(area==='reading-position'){
  const p=JSON.parse(row.payload);
  return env.DB.prepare("INSERT INTO "+m.table+"(user_id,chapter_id,page,changed_at,change_id) VALUES (?,'word-smart-i-chapter2',?,?,?) ON CONFLICT(user_id,chapter_id) DO NOTHING").bind(account,p.page,p.changedAt,p.changeId);
 }
 if(area==='vocabulary')return env.DB.prepare('INSERT INTO '+m.table+'(user_id,revision,payload,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,row.revision,row.payload,stamp);
 return env.DB.prepare('INSERT INTO '+m.table+'(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,row.revision,row.payload);
}
// Lazily protect rows created before v36; never copy all learners at migration.
// When the primary copy is absent, recover the exact last acknowledged revision.
// No replacement of existing data, even if another device writes concurrently.
async function protectedRead(env,account,area){
 const m=BACKUP_AREAS[area],where='user_id=?'+(m.where||'');
 const select=()=>env.DB.prepare('SELECT '+m.columns+", EXISTS(SELECT 1 FROM vocatech_account_backup b WHERE b.user_id=? AND b.area=? AND b.slot='latest') AS protected FROM "+m.table+' WHERE '+where).bind(account,area,account).first();
 let row=await select();
 if(!row){
  const copy=await latestBackup(env,account,area);
  if(!copy)return null;
  await backupInsert(env,account,area,copy,copy.saved_at).run();
  row=await select();
 }
 if(row&&!row.protected){
  // SELECT server-side so a concurrent update cannot seed an outdated copy.
  await env.DB.prepare("INSERT OR IGNORE INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at) SELECT user_id,?,'latest',"+m.revision+','+m.payload+','+BACKUP_STAMP+' FROM '+m.table+' WHERE '+where).bind(area,account).run();
 }
 return row;
}
async function backupState(area,row){
 return area==='vocabulary'?decode(row.payload):JSON.parse(row.payload);
}
async function backupRoute(request,env,path){
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 if(request.headers.get('x-vocatech-backup')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
 (origin&&origin!==new URL(request.url).origin)||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Invalid backup request.'},403);
 const account=studyOwner(request);
 if(!account)return json({error:'Sign in to enable backups.'},401);
 try{
  const body=await readBody(request,path.endsWith('/recover-file')?6500000:2048);
  if(!body||body.account!==account)return json({error:'Account changed. Reconnect before using backups.'},409);
  // This also initializes any legacy snapshots and repairs missing primary rows.
  await Promise.all(Object.keys(BACKUP_AREAS).map(area=>protectedRead(env,account,area)));
  if(path.endsWith('/status')){
   const result=await env.DB.prepare('SELECT area,slot,revision,saved_at FROM vocatech_account_backup WHERE user_id=? ORDER BY area,slot DESC').bind(account).all();
   const sections={},history=[];
   for(const row of result.results){
    if(row.slot==='latest')sections[row.area]={revision:row.revision,savedAt:row.saved_at};
    else history.push({area:row.area,slot:row.slot,revision:row.revision,savedAt:row.saved_at});
   }
   return json({account,sections,history});
  }
  if(path.endsWith('/download')){
   const areas=body.area===undefined?Object.keys(BACKUP_AREAS):[body.area],slot=body.slot||'latest';
   if(areas.some(a=>!Object.hasOwn(BACKUP_AREAS,a))||typeof slot!=='string'||!(/^(latest|previous|day:[0-9]{4}-[0-9]{2}-[0-9]{2})$/.test(slot))||(areas.length!==1&&slot!=='latest'))return json({error:'Unknown backup.'},400);
   const sections={};
   // Serial decoding bounds memory when a learner has large snapshots.
   for(const area of areas){
    const row=await env.DB.prepare('SELECT revision,payload,saved_at FROM vocatech_account_backup WHERE user_id=? AND area=? AND slot=?').bind(account,area,slot).first();
    if(row)sections[area]={revision:row.revision,savedAt:row.saved_at,state:await backupState(area,row)};
   }
   if(!Object.keys(sections).length)return json({error:'No saved backup yet.'},404);
   return json({format:'vocatech-account-backup',version:1,account,createdAt:new Date().toISOString(),sections});
  }
  if(path.endsWith('/recover-file')){
   // Never roll back an existing section or trust foreign-account archives.
   const file=body.backup;
   if(!file||file.format!=='vocatech-account-backup'||file.version!==1||file.account!==account||!file.sections||Array.isArray(file.sections)||typeof file.sections!=='object')return json({error:'Use a PrepTech account backup from this same account.'},400);
   const entries=Object.entries(file.sections);
   if(!entries.length||entries.length>Object.keys(BACKUP_AREAS).length||entries.some(([area])=>!Object.hasOwn(BACKUP_AREAS,area)))return json({error:'Invalid backup sections.'},400);
   const restored=[],kept=[],validated=[];
   for(const [area,entry] of entries){
    let s=entry?.state,payload,revision=Date.now();
    if(area==='vocabulary'){
     if(!s||s.version!==2||!s.quizzes||Array.isArray(s.quizzes)||!Array.isArray(s.history)||!window.VocaCore.validateAndNormalizeImport(s,null).ok)return json({error:'Invalid vocabulary backup.'},400);
     payload=await encode(s);if(payload.length>MAX_DB_CHARS)return json({error:'Vocabulary backup is too large.'},413);
    }else if(area==='study-time'){
     s=window.VocaStudyTimeCore.normalize(s,Date.now()+300000);if(!s)return json({error:'Invalid time backup.'},400);payload=JSON.stringify(s);if(payload.length>1500000)return json({error:'Time backup too large.'},413);
    }else if(area==='book-resume'){
     s=BookResumeCore.normalize(s,Date.now()+300000);if(!s)return json({error:'Invalid reading bookmark backup.'},400);payload=JSON.stringify(s);
    }else if(area==='reading-position'){
     if(!s||!Number.isInteger(s.page)||s.page<1||s.page>216||!Number.isSafeInteger(s.changedAt)||s.changedAt<=0||s.changedAt>Date.now()+300000||typeof s.changeId!=='string'||!/^[A-Za-z0-9-]{8,80}$/.test(s.changeId))return json({error:'Invalid reading backup.'},400);
     revision=s.changedAt;payload=JSON.stringify(s);
    }else{
     s=area==='quick-quizzes'?OriginalQuizCore.normalize(s,ORIGINAL_QUIZ_SCHEMA):area==='final-exam'?ExamCore.normalize(s,EXAM_SCHEMA):area==='sat-gre'?HitParadeCore.normalize(s):ExtraStudyCore.normalize(s);
     if(!s)return json({error:'Invalid study backup.'},400);
     payload=JSON.stringify(s);
     const max={'quick-quizzes':120000,'final-exam':100000,'sat-gre':200000,'chapter-study':500000}[area];
     if(new TextEncoder().encode(payload).length>max)return json({error:'Study backup too large.'},413);
    }
    validated.push([area,{revision,payload}]);
   }
   for(const [area,row] of validated){
    if(await protectedRead(env,account,area)){kept.push(area);continue}
    const r=await backupInsert(env,account,area,row,new Date().toISOString()).run();
    (r.meta.changes===1?restored:kept).push(area);
   }
   return json({account,restored,kept});
  }
  return json({error:'Not found.'},404);
 }catch(e){return json({error:'Backups are temporarily unavailable. Existing study data is safe. You can retry recovery without overwriting saved sections.'},503)}
}

// Monotonic time merge with account authentication and optimistic writes.
// The same D1 transaction protects latest/daily backups through triggers.
async function studyTimeRoute(request,env){
 if(request.method!=='POST')return json({error:'Use POST.'},405);
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 if(request.headers.get('x-vocatech-time')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
    (origin&&origin!==new URL(request.url).origin)||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Invalid time request.'},403);
 const account=studyOwner(request);
 if(!account)return json({error:'Sign in to sync time.'},401);
 const C=window.VocaStudyTimeCore;
 try{
  const body=await readBody(request,1800000);
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Invalid time request.'},400);
  if(body.account!==undefined&&body.account!==account)return json({error:'Account changed.'},409);
  if(body.state!==undefined&&body.account!==account)return json({error:'Account required.'},409);
  const incoming=body.state===undefined?C.empty():C.normalize(body.state,Date.now()+300000);
  if(!incoming)return json({error:'Invalid time intervals.'},400);
  const read=()=>protectedRead(env,account,'study-time');
  for(let i=0;i<5;i++){
   const row=await read(),previous=row?C.normalize(JSON.parse(row.payload)):C.empty();
   if(!previous)throw Error('Invalid saved time');
   const next=C.merge(previous,incoming);
   const response=(state,revision)=>json({account,state,revision});
   if(C.equal(next,previous))return response(previous,row?.revision||0);
   const payload=JSON.stringify(next),revision=(row?.revision||0)+1;
   if(payload.length>1500000||!C.normalize(next))return json({error:'Time log is too large. Device data is unchanged.'},413);
   const r=row?await env.DB.prepare('UPDATE vocatech_study_time SET revision=?,payload=? WHERE user_id=? AND revision=?').bind(revision,payload,account,row.revision).run():
    await env.DB.prepare('INSERT INTO vocatech_study_time(user_id,revision,payload) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(account,revision,payload).run();
   if(r.meta.changes===1)return response(next,revision);
  }
  return json({error:'Time changed on another device. Retry.'},409);
 }catch(e){return json({error:'Time sync unavailable. Device data is unchanged.'},503)}
}

// Separate account-only snapshots. The narrow Google-side credential can only replace a catalog.
async function driveRoute(request,env,path){
 if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json'))return json({},405)
 const owner=studyOwner(request),op=path.slice('/api/drive/'.length)
 const db=env.DB,now=Date.now()
 const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('')
 const key=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
 const one=(sql,...params)=>db.prepare(sql).bind(...params).first()
 const write=async(sql,...params)=>(await db.prepare(sql).bind(...params).run()).meta.changes===1
 try{
 if(op==='pair'||op==='publish'){
 const data=await readBody(request,op==='pair'?1024:4000000)
 if(!/^[a-f0-9]{64}$/.test(data?.token||''))return json({},403)
 const hash=await digest(data.token)
 if(op==='pair'){
 const writer=key()
 if(!await write('UPDATE preptech_drive SET writer=?,pairing=NULL,expires=NULL WHERE pairing=? AND expires>?',await digest(writer),hash,now))return json({},403)
 return json({writer})
 }
 if(!await one('SELECT 1 AS ok FROM preptech_drive WHERE writer=?',hash))return json({},403)
 const rows=data.files
 if(!Array.isArray(rows)||!rows.length||rows.length>12000||!rows.every(r=>Array.isArray(r)&&r.length===5&&['GRE','IELTS'].includes(r[0])&&typeof r[1]==='string'&&/^[\w-]{10,150}$/.test(r[1])&&[r[2],r[3]].every(v=>typeof v==='string'&&v.length<=350)&&['Video','PDF','Audio','Other'].includes(r[4]))||new Set(rows.map(r=>r[1])).size!==rows.length)return json({},422)
 const revision=await digest(JSON.stringify(rows)),payload=await encode(rows)
 if(payload.length>MAX_DB_CHARS)return json({},413)
 if(!await write('UPDATE preptech_drive SET revision=?,payload=?,checked=?,total=? WHERE writer=? AND (checked IS NULL OR checked<=?)',revision,payload,now,rows.length,hash,now))return json({},409)
 return json({saved:rows.length})
 }
 if(!owner)return json({},401)
 if(request.headers.get('x-preptech')!=='1'||request.headers.get('origin')!==new URL(request.url).origin)return json({},403)
 const body=await readBody(request,1024)
 if(body.account!==owner)return json({},409)
 if(op==='start'){
 const token=key()
 await write('INSERT INTO preptech_drive(owner,pairing,expires) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET pairing=excluded.pairing,expires=excluded.expires',owner,await digest(token),now+30*60000)
 return json({token})
 }
 if(op==='disconnect'){
 await write('DELETE FROM preptech_drive WHERE owner=?',owner)
 return json({connected:false})
 }
 if(op==='read'){
 const r=await one('SELECT writer IS NOT NULL AS connected,revision,checked,total FROM preptech_drive WHERE owner=?',owner)
 if(!r?.connected)return json({connected:false})
 if(r.revision&&r.revision!==body.revision){
 const copy=await one('SELECT payload FROM preptech_drive WHERE owner=? AND revision=? AND writer IS NOT NULL',owner,r.revision)
 if(!copy)return json({},409)
 r.files=await decode(copy.payload)
 }
 return json(r)
 }
 return json({},404)
 }catch{return json({error:'Unable to complete Drive sync.'},400)}
}

async function prepRoute(req,env){
 const h=req.headers,owner=studyOwner(req)
 if(req.method!=='POST'||h.get('x-preptech')!=='1'||!h.get('content-type')?.startsWith('application/json')||
 (h.get('origin')&&h.get('origin')!==new URL(req.url).origin&&h.get('sec-fetch-site')!=='same-origin'))return json({},403)
 if(!owner)return json({},401)
 try{
  const {account,items,after}=await readBody(req,950000)
  if(account===undefined)return json({owner})
  if(owner!==account)return json({},409)
  if(!Number.isSafeInteger(after)||after<0||!Array.isArray(items)||items.length>20)return json({},400)
  const queries=[]
  for(const x of items){
   if(!x||typeof x.k!=='string'||!/^(word|tag|review|draft|finish|note|resume|time|setting|bookmark|attempt|done|mark):[A-Za-z0-9_.:-]{1,180}$/.test(x.k)||
    !Number.isSafeInteger(x.t)||x.t<1||x.t>Date.now()+86400000||typeof x.id!=='string'||!/^[-a-z0-9]{8,60}$/.test(x.id)||!Object.hasOwn(x,'v')||new TextEncoder().encode(JSON.stringify(x.v)).length>90000)return json({},400)
   queries.push(env.DB.prepare('INSERT OR REPLACE INTO preptech_records(owner,name,stamp,nonce,payload) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM preptech_records WHERE owner=? AND name=? AND (stamp>? OR (stamp=? AND nonce>=?)))').bind(owner,x.k,x.t,x.id,JSON.stringify(x.v),owner,x.k,x.t,x.t,x.id))
  }
  if(queries.length)await env.DB.batch(queries)
  const rows=(await env.DB.prepare('SELECT seq,name,stamp,nonce,payload FROM preptech_records WHERE owner=? AND seq>? ORDER BY seq LIMIT 32').bind(owner,after).all()).results
  return json({owner,items:rows.map(x=>({k:x.name,t:x.stamp,id:x.nonce,v:JSON.parse(x.payload)})),cursor:rows.at(-1)?.seq??after,more:rows.length===32})
 }catch{return json({error:'Sync paused. Saved on device.'},503)}
}

// Built-in Sites identity and D1; no external services or keys.
const MAX_BYTES = 4500000;
const MAX_DB_CHARS = 1800000;
const JSON_HEADERS = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'};
function json(data, status=200) {
  return new Response(JSON.stringify(data), {status, headers:JSON_HEADERS});
}
async function readBody(request, limit=MAX_BYTES) {
  const reader=request.body?.getReader();
  if(!reader) throw new Error('Invalid request.');
  let size=0, chunks=[];
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>limit) {await reader.cancel(); throw new Error('Data is too large. Export a local backup.');}
      chunks.push(value);
    }
    const bytes=new Uint8Array(size);let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return JSON.parse(new TextDecoder().decode(bytes));
  } finally {reader.releaseLock();}
}
async function encode(state) {
  const compressed = await new Response(new Blob([JSON.stringify(state)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const bytes = new Uint8Array(compressed);
  let str='';
  for(let i=0;i<bytes.length;i+=16384) str+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(str);
}
async function decode(payload) {
  const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
async function readRecord(env,userId,known) {
  const row = await protectedRead(env,userId,'vocabulary');
  if(!row) return {account:userId, revision:0, updatedAt:null,state:null};
  if(known===row.revision) return {account:userId,revision:row.revision,updatedAt:row.updated_at,unchanged:true};
  return {account:userId,revision:row.revision,updatedAt:row.updated_at,state:await decode(row.payload)};
}
async function sync(request,env,path) {
  if(request.method!=='POST') return json({error:'Use POST.'},405);
  if(request.headers.get('x-vocatech-sync')!=='1' || !request.headers.get('content-type')?.startsWith('application/json')) return json({error:'Invalid sync request.'},403);
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin && request.headers.get('sec-fetch-site')!=='same-origin') return json({error:'Cross-origin request rejected.'},403);
  const account=studyOwner(request);
  if(!account) return json({error:'Sign in with ChatGPT to enable sync.'},401);
  try {
    const body=await readBody(request);
    if(!body || typeof body!=='object') return json({error:'Invalid sync request.'},400);
    if(body.clientVersion!==4)return json({error:'Update PrepTech to the latest version by refreshing the site, then sync again. Your local data is unchanged.'},426);
    // Account comes only from the signed-in request, never from client input.
    if(path==='/api/sync/read'){
      const record=await readRecord(env,account,body.account===account ? body.revision : undefined);
      return json({...record,email:request.headers.get('oai-authenticated-user-email')||''});
    }
    if(body.account!==account) return json({error:'Account changed. Reconnect safely.'},409);
    if(!Number.isSafeInteger(body.revision)||body.revision<0||!body.state||body.state.version!==2||!body.state.quizzes||Array.isArray(body.state.quizzes)||!Array.isArray(body.state.history)) return json({error:'Invalid PrepTech state.'},400);
    let normalized;
    try{normalized=window.VocaCore.validateAndNormalizeImport(body.state,null);}catch(e){return json({error:'Unreadable vocabulary data.'},400);}
    if(!normalized.ok) return json({error:normalized.error||'Invalid vocabulary data.'},400);
    const prior=await protectedRead(env,account,'vocabulary');
    // Clients on an older cached release cannot serialize the new bookmark.
    // Preserve it when the old client writes unrelated vocabulary or progress.
    if(!body.state.settings?.wordsGroup && prior && prior.revision===body.revision){
      const saved=(await decode(prior.payload)).settings?.wordsGroup;
      if(saved && body.state.quizzes[saved.quizId] && Number.isSafeInteger(saved.changedAt) && saved.changedAt>0){
        body.state.settings={...(body.state.settings||{}),wordsGroup:saved};
      }
    }
    const payload=await encode(body.state);
    if(payload.length>MAX_DB_CHARS) return json({error:'Cloud backup is too large. Your local data is unchanged; export a JSON backup.'},413);
    const updatedAt=new Date().toISOString(), next=body.revision+1;
    // One atomic conditional statement: old revisions can never overwrite newer ones.
    let result;
    if(body.revision===0){
      result=await env.DB.prepare('INSERT INTO vocatech_cloud_sync(user_id, revision, payload, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING').bind(account,next,payload,updatedAt).run();
    } else {
      result=await env.DB.prepare('UPDATE vocatech_cloud_sync SET revision = ?, payload = ?, updated_at = ? WHERE user_id = ? AND revision = ?').bind(next,payload,updatedAt,account,body.revision).run();
    }
    if(result.meta.changes!==1) return json(await readRecord(env,account),409);
    return json({account, revision:next,updatedAt});
  } catch(e) {
    // Do not log user vocabulary or return database internals.
    return json({error:'Cloud sync temporarily unavailable or the request was too large. Your local data is safe.'},503);
  }
}
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path.startsWith('/api/drive/'))return driveRoute(request,env,path);
    if(path==='/api/preptech')return prepRoute(request,env);
    if(['/api/backup/status','/api/backup/download','/api/backup/recover-file'].includes(path))return backupRoute(request,env,path);
    if(path==='/api/sync/read'||path==='/api/sync/write') return sync(request,env,path);
    if(path==='/api/study-time/sync')return studyTimeRoute(request,env);
    if(path==='/api/book-resume/read'||path==='/api/book-resume/write')return bookResumeRoute(request,env,path);
    if(path==='/api/reading-position/read'||path==='/api/reading-position/write')return readingPosition(request,env,path);
    if(path==='/api/exam-progress/read'||path==='/api/exam-progress/write')return examProgress(request,env,path);
    if(path==='/api/original-quiz-progress/read'||path==='/api/original-quiz-progress/write')return originalQuizProgress(request,env,path);
    if(path==='/api/extra-study-progress/read'||path==='/api/extra-study-progress/write')return extraStudyProgress(request,env,path);
    if(path==='/api/hit-parade-progress/read'||path==='/api/hit-parade-progress/write')return hitParadeProgress(request,env,path);
    return json({},404)
  }
}

export const schema="CREATE TABLE vocatech_cloud_sync (\n  user_id TEXT PRIMARY KEY NOT NULL,\n  revision INTEGER NOT NULL,\n  payload TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n);\n\nCREATE TABLE vocatech_book_reading_position (\n  user_id TEXT NOT NULL,\n  chapter_id TEXT NOT NULL,\n  page INTEGER NOT NULL CHECK (page BETWEEN 1 AND 216),\n  changed_at INTEGER NOT NULL,\n  change_id TEXT NOT NULL,\n  PRIMARY KEY (user_id, chapter_id)\n);\n\nCREATE TABLE vocatech_exam_progress (\n  user_id TEXT PRIMARY KEY NOT NULL,\n  revision INTEGER NOT NULL,\n  payload TEXT NOT NULL\n);\n\nCREATE TABLE vocatech_original_quiz_progress (\n user_id TEXT PRIMARY KEY NOT NULL,\n revision INTEGER NOT NULL,\n payload TEXT NOT NULL\n);\n\nCREATE TABLE vocatech_hit_parade_progress (\n user_id TEXT PRIMARY KEY NOT NULL,\n revision INTEGER NOT NULL,\n payload TEXT NOT NULL\n);\n\nCREATE TABLE vocatech_extra_study_progress (\n user_id TEXT PRIMARY KEY NOT NULL,\n revision INTEGER NOT NULL,\n payload TEXT NOT NULL\n);\n\n-- Account-private redundant copies. Every committed live save and its\n-- backup commit together. Bounded history: prior revision and 7 active dates.\nCREATE TABLE vocatech_account_backup (\n  user_id TEXT NOT NULL,\n  area TEXT NOT NULL,\n  slot TEXT NOT NULL,\n  revision INTEGER NOT NULL,\n  payload TEXT NOT NULL,\n  saved_at TEXT NOT NULL,\n  PRIMARY KEY (user_id, area, slot)\n);\n\nCREATE TRIGGER backup_vocabulary_insert AFTER INSERT ON vocatech_cloud_sync\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'vocabulary','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_vocabulary_update AFTER UPDATE ON vocatech_cloud_sync\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'vocabulary','day:' || date('now'),OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'vocabulary','previous',OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'vocabulary','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='vocabulary' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='vocabulary' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\nCREATE TRIGGER backup_quick_quizzes_insert AFTER INSERT ON vocatech_original_quiz_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'quick-quizzes','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_quick_quizzes_update AFTER UPDATE ON vocatech_original_quiz_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'quick-quizzes','day:' || date('now'),OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'quick-quizzes','previous',OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'quick-quizzes','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='quick-quizzes' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='quick-quizzes' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\nCREATE TRIGGER backup_final_exam_insert AFTER INSERT ON vocatech_exam_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'final-exam','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_final_exam_update AFTER UPDATE ON vocatech_exam_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'final-exam','day:' || date('now'),OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'final-exam','previous',OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'final-exam','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='final-exam' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='final-exam' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\nCREATE TRIGGER backup_sat_gre_insert AFTER INSERT ON vocatech_hit_parade_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'sat-gre','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_sat_gre_update AFTER UPDATE ON vocatech_hit_parade_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'sat-gre','day:' || date('now'),OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'sat-gre','previous',OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'sat-gre','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='sat-gre' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='sat-gre' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\nCREATE TRIGGER backup_chapter_study_insert AFTER INSERT ON vocatech_extra_study_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'chapter-study','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_chapter_study_update AFTER UPDATE ON vocatech_extra_study_progress\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'chapter-study','day:' || date('now'),OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'chapter-study','previous',OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'chapter-study','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='chapter-study' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='chapter-study' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\nCREATE TRIGGER backup_reading_position_insert AFTER INSERT ON vocatech_book_reading_position WHEN NEW.chapter_id='word-smart-i-chapter2'\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'reading-position','latest',NEW.changed_at,json_object('page',NEW.page,'changedAt',NEW.changed_at,'changeId',NEW.change_id),strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_reading_position_update AFTER UPDATE ON vocatech_book_reading_position WHEN NEW.chapter_id='word-smart-i-chapter2'\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'reading-position','day:' || date('now'),OLD.changed_at,json_object('page',OLD.page,'changedAt',OLD.changed_at,'changeId',OLD.change_id),strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'reading-position','previous',OLD.changed_at,json_object('page',OLD.page,'changedAt',OLD.changed_at,'changeId',OLD.change_id),strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'reading-position','latest',NEW.changed_at,json_object('page',NEW.page,'changedAt',NEW.changed_at,'changeId',NEW.change_id),strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='reading-position' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='reading-position' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\n-- Independent reading bookmarks for Introduction and all fourteen chapters.\nCREATE TABLE vocatech_book_resume (\n user_id TEXT PRIMARY KEY NOT NULL,\n revision INTEGER NOT NULL,\n payload TEXT NOT NULL\n);\n\nCREATE TRIGGER backup_book_resume_insert AFTER INSERT ON vocatech_book_resume\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'book-resume','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_book_resume_update AFTER UPDATE ON vocatech_book_resume\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'book-resume','day:' || date('now'),OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'book-resume','previous',OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'book-resume','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='book-resume' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='book-resume' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\n\n-- Independent study and typing time for the entire site.\nCREATE TABLE vocatech_study_time (\n user_id TEXT PRIMARY KEY NOT NULL,\n revision INTEGER NOT NULL,\n payload TEXT NOT NULL\n);\n\nCREATE TRIGGER backup_study_time_insert AFTER INSERT ON vocatech_study_time\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'study-time','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\nEND;\nCREATE TRIGGER backup_study_time_update AFTER UPDATE ON vocatech_study_time\nBEGIN\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'study-time','day:' || date('now'),OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO NOTHING;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'study-time','previous',OLD.revision,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  INSERT INTO vocatech_account_backup(user_id,area,slot,revision,payload,saved_at)\n  VALUES (NEW.user_id,'study-time','latest',NEW.revision,NEW.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now'))\n  ON CONFLICT(user_id,area,slot) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,saved_at=excluded.saved_at;\n  DELETE FROM vocatech_account_backup\n  WHERE user_id=NEW.user_id AND area='study-time' AND slot LIKE 'day:%'\n    AND slot NOT IN (SELECT slot FROM vocatech_account_backup\n                     WHERE user_id=NEW.user_id AND area='study-time' AND slot LIKE 'day:%'\n                     ORDER BY slot DESC LIMIT 7);\nEND;\n\n\nCREATE TABLE IF NOT EXISTS preptech_records (\n seq INTEGER PRIMARY KEY AUTOINCREMENT,\n owner TEXT NOT NULL,\n name TEXT NOT NULL,\n stamp INTEGER NOT NULL,\n nonce TEXT NOT NULL,\n payload TEXT NOT NULL,\n UNIQUE(owner,name)\n);\nCREATE INDEX IF NOT EXISTS preptech_changes ON preptech_records(owner,seq);\n\nCREATE TABLE preptech_drive (\n owner TEXT PRIMARY KEY,\n pairing TEXT UNIQUE,\n expires INTEGER,\n writer TEXT UNIQUE,\n revision TEXT,\n checked INTEGER,\n payload TEXT,\n total INTEGER\n);\n"
