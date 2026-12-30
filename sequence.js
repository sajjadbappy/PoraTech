function fileTag(s){
 let a=17,b=31
 for(let i=0;i<s.length;i++){a=(Math.imul(a,31)+s.charCodeAt(i))>>>0;b=(Math.imul(b,131)+s.charCodeAt(i))>>>0}
 return a.toString(36)+'-'+b.toString(36)
}
const fileNameKey=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
const guideData={"keys":{"1dinwfv-1wzhspl":0,"p70oio-1ssudwm":0,"13txrkr-ev1oa5":1,"11pxcx9-13xvtg3":1,"1gm2iv3-nmldch":74,"xgm1sz-myq8hx":74,"1f2uou4-1yxvw7m":75,"zbwbai-1254jvs":75,"6ukxds-wfvvs6":78,"1r424tw-1rpja7u":78,"1t6fv1w-6wgxpy":129,"11fjyvf-10d3bst":129,"6a7mgv-1bp7t35":130,"kz6i2e-1a99coo":130,"a0xss5-1e6bhof":131,"9ob12k-1rs19ca":131,"1cch6wm-nt5x64":132,"e855v2-pts0d8":132,"1d2fbtb-1km1b7d":133,"3rzpe5-hjr9fb":133,"10ku3sr-9vy84l":134,"g61s8g-fz6tyy":134,"gfmdrx-xw65wr":149,"yc1y8h-14qop9z":149,"peoyx6-16ua09c":150,"q0gvk3-u4sinl":150,"q9411m-kbh9c8":194,"nefcix-1vxam13":194,"1c0jsg8-1k0mtsu":195,"dksv15-u8o0lj":195,"1apg6ut-1b5no47":198,"1xpz3uy-82evok":198,"5r45nx-4l6xr":199,"1r2jbi2-hmulr4":199,"1xg8nm4-m81yaa":201,"12ov3z5-wi00kz":201,"1qtis14-utj1im":203,"14vnzoz-11op8r1":203,"11zde0m-11xvwnk":204,"wh8t9o-lfm8zq":204,"vryckd-18a0dv":205,"iys7l9-1st42kj":205,"otoc0j-12vc7dx":206,"1r9jpos-4ykrpu":206,"1b0xy40-kx5tqi":214,"1g3tnal-1i6uycz":231,"w76cad-uwgoob":235,"veuv2v-y748sp":270,"ytrfp-cokhbf":283,"16u727v-1b6u201":292,"1sakypt-1icav7v":293,"imbg4s-1nca2by":294,"li8yw5-8rxznz":296,"1jfyff3-10ctbsl":297,"1xxms6c-hbg99m":298,"1xkatin-1hapgnx":298,"pn0451-6gtn5b":299,"5k56km-h6sz48":299,"tsnbq8-1rxgr5q":301,"qkq8vn-3ndh5x":301,"zv9l2s-17khi0u":302,"h53cuo-1vd9316":302,"17cvlt7-15k6wnt":303,"iutc9v-12o3k2h":315,"16j2yjw-1t5mdsa":318,"1r458kw-11s5pda":320,"1op1obo-1ftg2sy":321,"10n1tf6-4urxt8":378,"1cjoffw-17i49vm":392,"1ajvs1e-1yh6lbg":397,"wxpjyl-5tp74r":411,"1j2fzfm-5cuxg0":423,"6240dk-1q342ia":432,"192uq0o-y48ziy":449,"1hpczfx-j8pqn3":463,"1y34udh-7c6zhb":481,"n0hix4-1hnzpo2":482,"5rw0qc-d75o5q":483,"sotvhn-1uyvobh":484,"11bpxeh-ho80pj":487,"7c5fc6-x53rjk":522,"1yc4pvk-1m8mvm":651,"mhw2v4-10l1aw2":661,"mvbjeb-1w4xyf1":706,"173qdc0-1oeacte":707,"1nin2c-xht52q":708,"1yo7xam-1jq5i3o":709,"157l684-deyifm":712,"bu8ub1-178db2n":713,"o0kr6i-da74q8":716,"1hth9p1-13bqr5v":717,"qecd13-1wzjztl":718,"p4ygex-lfh15j":719,"1h5ebhk-jwxoxy":720,"dbxz71-lxaebz":721,"ru86v0-qvk7eu":724,"fqqplt-5bwfnv":724,"sfd8kk-17qfm1q":725,"1x7a9nm-gcwexs":725,"1k6uxrb-1ue8emh":726,"1oha4le-1bpl0vk":726,"139klvn-eraqo9":727,"7b0a6q-frzn94":727,"8j086p-1tfp5wr":728,"1q0bsqj-yuhv5t":728,"1kmp0mj-19jabwd":729,"acz9hl-dmgylb":730,"1dgsto6-or5so0":731,"1hxga0o-zy9jx2":732,"swbmjh-rqckg3":734,"14qu2u1-9kyxn7":736,"19pzsnk-1iwfshm":739,"1ygkj10-18ggk3y":740,"me84z9-pxad13":748,"3c9o84-tbge1y":756,"1a8rso8-1diowd6":764,"u5dj4y-x1p6h8":771,"tzofnj-9y3uox":788,"m5lhi9-api3hb":790,"18ea0eb-1tghlo5":793,"brnu53-1se8jt":808,"a6dxkb-19cyj0d":810,"1udib14-18ds9ma":916,"flxvhb-v3d8ox":916,"14r0cg0-bc9rei":917,"6sbhvc-wrfe52":917,"8ctbsp-1b3efsb":918,"in39hy-ya7eho":918,"1gfoij1-1g6eij3":919,"1dfl5tg-btjgc6":919,"j5h8dm-wpxiho":920,"1s37lb4-1o63e36":920,"1owe5ni-ikr4po":921,"1h2fg5r-1x5hk8x":921,"1owp1i5-1f51qan":922,"brp9sm-vqv1b0":922,"ygbx0h-1n1oldr":923,"1r3688u-4dgzqw":923,"1ol9hq6-cmfyqw":974,"5m2my-1uptw24":974,"n52rp-8jcuhn":2404,"1fqdn1u-1tpfqw0":2404,"qvzq2a-oglc0w":2408,"11jaywp-10c8ftn":2408,"nlsfgj-154npt5":2412,"1algxtw-17obu52":2412,"1ph6oqu-1drfvjw":2413,"1k3t2zn-88r3bp":2413,"orh05e-1c5qekw":2414,"1mz1nab-6556m9":2414,"3bup9k-1bco3bq":2415,"144ly2h-10fwhor":2415,"1a2b0mv-127t1rh":2416,"xai6ix-d447bv":2416,"1bweyko-129wtym":2417,"1kl8edx-1ljoamv":2417,"1vytpy5-1xau5fr":2419,"1kle2o7-1w9sxv5":2419,"gavpi9-164142j":2472,"1rgv6a3-1bg806h":2491,"1hzs30x-hjhx1v":2500,"1bseadb-ni46mx":2502,"1cni7hy-wzh8m8":2507,"9ts3pe-1f7wy1o":2510,"1ejlpud-154tz4r":2884,"123741l-t0gbgz":2932,"gvo1cs-i3nahi":2951},"byName":{"3ivc6s-1k1buee":0,"twi63s-briqcq":1,"pvmuy8-35unqm":74,"mmbyfe-yeeu6o":75,"ca9rf-1xopqvl":78,"o1s3nx-1tse51j":129,"flvz5x-5zahi3":130,"k3qfu4-1kyoq3u":131,"mu6d42-1seyank":132,"hjjs0q-11hrxtc":133,"12q6bbl-r76frz":134,"1z0z5jj-150tepp":149,"de2dd4-rhqfk2":150,"2k0569-wmmgpn":194,"16v9e9e-sx6vdo":195,"14j8hzo-1nwb486":198,"1sq04rw-qya5kq":199,"o1z7mw-1qbh57a":201,"qzp08o-7rh3ei":203,"c00fof-wdtokd":204,"4xpyd5-1kz2m8r":205,"zq3vdk-1dism2y":206,"khky2-x4fczg":214,"plm1eh-1l0noyn":231,"1lwtb9w-1ojlq7q":235,"a205zs-1kng5e2":270,"1ihvyvi-1jsm1nw":283,"1m0iu6l-1xjdmg7":292,"e4hqvy-1sz0knk":293,"bcoj5q-2h1vws":294,"7helwa-3krm78":296,"g3yf7t-liutwf":297,"qkr8pu-195c0nk":298,"144yrjp-9c4a0n":299,"1cu5d93-1j82v41":301,"1fdtr84-1hq8xym":302,"ihhm6w-120u30m":303,"qp0phj-14t8qi9":315,"18shwnh-1q9vaiv":318,"1gnzukp-6h89lv":320,"hipwc2-3wlqow":321,"1ymq653-19mx9jx":378,"1nyq55b-1gj7tsx":392,"15suvxw-nhucza":397,"144rkgq-6ksmgo":411,"11vgltv-1dwynbd":423,"176glll-4f5aar":432,"oxvfn1-3axab":449,"yzsg13-76b529":463,"1yw4qs0-f9ush6":481,"nh2kdi-7hpzm0":482,"1btqtkt-1qiaeu3":483,"q0god4-1tokkd6":484,"1m0ek8-1q8ln5e":487,"1r7q0ac-1rv2nee":522,"tnmcst-1r4w7bf":651,"hk1n1n-1jgcq69":661,"1t0ewoy-qdukls":706,"ae95tm-1hiszdk":707,"103ahj0-1ai6496":708,"jdabd0-2xaki":709,"mdnqun-41hpfx":712,"arou3r-1bwxgnt":713,"1gxrxoz-9qofp9":716,"1dy5ogn-e73xuh":717,"tpjc6h-5j07lv":718,"nm33d-44tqmn":719,"uczens-1womju":720,"10yop7g-188h59a":721,"1kju3yf-19ohbhd":724,"7pvppu-1mjhb6w":725,"i7b26t-1f02h33":726,"c8i2b3-1u60d99":727,"9xxqsi-16qtew0":728,"1pgjt78-1s1bxni":729,"bo23hj-uzlqy5":730,"y52xr3-10vfh7t":731,"uzgnqp-1i8aaaj":732,"1tlx5gs-4zw85a":734,"bhx4tw-41n3zq":736,"1h5ikm4-18tn5ea":739,"113auzq-1ljiw54":740,"1xvmu92-1knjric":748,"izn1l9-16lf0cb":756,"cu29bx-2clqun":764,"1sf279h-109690j":771,"m371vz-1kh7x7x":788,"gqlchi-1thy8ek":790,"gizfet-h6huhv":793,"sh61ni-zgj0sk":808,"1fki5ms-1sre0ma":810,"4bd9g3-jwp219":916,"x4zqia-1h1bnvc":917,"5nk270-1by6ecu":918,"1rgpseu-n5m078":919,"1i6wirt-1rsonmj":920,"1i6vvsa-1rrcgzk":921,"1vqsjkm-1p0m568":922,"1ob9ism-3o2mw":923,"zybrh7-1mvcpnp":974,"ofmov3-3e9wj5":2404,"ofnbum-3fm364":2408,"1tkmq1s-aco0ia":2412,"ofm1vk-3cxpw6":2413,"5se1hf-o841tl":2414,"1tkm329-abbtvb":2415,"ofnyu5-3gy9t3":2416,"5seogy-o9g8gk":2417,"zoi29u-h9pxug":2419,"1jxbzbk-xaq18e":2472,"xy4jn3-um7h39":2491,"1wbgriv-6bc8k5":2500,"19ksad0-3wlmay":2502,"9auans-j8bpia":2507,"1vc2huw-1pfcyoq":2510,"hff2vb-ilat0p":2884,"hue4oj-1osu2k1":2932,"1mrlln0-ny5zte":2951},"series":{"214":"PrepSwift+","231":"PrepSwift+","235":"PrepSwift+","270":"PrepSwift+","283":"PrepSwift+","292":"PrepSwift+","293":"PrepSwift+","294":"PrepSwift+","296":"PrepSwift+","297":"PrepSwift+","303":"PrepSwift+","315":"PrepSwift+","318":"PrepSwift+","320":"PrepSwift+","321":"PrepSwift+","378":"PrepSwift+","392":"PrepSwift+","397":"PrepSwift+","411":"PrepSwift+","423":"PrepSwift+","432":"PrepSwift+","449":"PrepSwift+","463":"PrepSwift+","481":"PrepSwift+","482":"PrepSwift+","483":"PrepSwift+","484":"PrepSwift+","487":"PrepSwift+","522":"PrepSwift+","651":"PrepSwift+","661":"PrepSwift+","706":"PrepSwift+","707":"PrepSwift+","708":"PrepSwift+","709":"PrepSwift+","712":"GregMAT+","713":"GregMAT+","716":"GregMAT+","717":"GregMAT+","718":"GregMAT+","719":"GregMAT+","720":"GregMAT+","721":"GregMAT+","729":"GregMAT+","730":"GregMAT+","731":"GregMAT+","732":"GregMAT+","734":"GregMAT+","736":"GregMAT+","739":"GregMAT+","740":"GregMAT+","748":"GregMAT+","756":"GregMAT+","764":"GregMAT+","771":"GregMAT+","788":"GregMAT+","790":"GregMAT+","793":"GregMAT+","808":"GregMAT+","810":"GregMAT+","2472":"GregMAT+","2491":"GregMAT+","2500":"GregMAT+","2502":"GregMAT+","2507":"GregMAT+","2510":"GregMAT+","2884":"GregMAT+","2932":"GregMAT+","2951":"GregMAT+"},"map":[[[522,487,301],[484,483,810,206],[482,481,808,206]],[[411,397,302],[392,793,199],[378,790,788,199]],[[449,298,78],[463,771,205],[432,423,764,204]],[[709,708,706,299],[707,756,203],[661,651,748,201]],[[293,292,1],[283,2491,134],[270,2502,133,132]],[[297,150],[296,2500,149],[294,2884,129]],[[235,231,0],[214,2951,131],[2507,2510,130]],[[321,320,74],[318,315,2932,75],[303,2472,75]],[[713,2413,974],[721,2415,974],[2419,2414,974]],[[2404,974],[2412,2417,974],[2408,2416,974]],[[720,974],[729,974],[739,974]],[[730,195],[719,974],[740,974]],[[718,919],[916,921],[712,923,921]],[[922,198],[717,917],[712,918,920]],[[716,725],[728,731],[724,732,194]],[[727,725],[731,727],[724,734,194]],[[726,725],[731,726],[736,724,194]]]}
// Keys only classify rows already available to this learner. They grant no access.
const guideTasks=[
 ['Convert a fraction to a percentage before watching the solution.','Calculate the increase and decrease from the same starting amount.','Solve a reverse percentage problem and check it by substitution.'],
 ['Write one expression and one equation. Explain the difference.','Solve a linear equation before the instructor does.','Try an inequality with a negative coefficient and test a value.'],
 ['Label the sides and find the area of a rectangle.','Draw a right triangle and find its missing side.','Subtract the inner area from the outer area of a ring.'],
 ['Compute the mean and median of five values.','Reconstruct the total before combining two groups.','Compare drawing with replacement and without replacement.'],
 ['Cover the options and predict the blank.','Underline the contrast clue in a single-blank question.','Solve the most constrained blank first, then check the whole sentence.'],
 ['Make three synonym pairs.','Try a pair in context and compare the two sentences.','Eliminate a tempting synonym pair that changes the meaning.'],
 ['Paraphrase a short passage in one sentence.','Point to the line supporting each answer.','Reject one inference that goes beyond the evidence.'],
 ['Identify the instructions in a prompt.','Outline a claim, a reason and an example.','Write a concession and explain where your claim still holds.'],
 ['Predict the answer type before playing the recording.','Listen for a correction. Write down the final detail.','Attempt both recordings once. Compare the details you missed.'],
 ['Trace directions or stages in the order you hear them.','Note transitions before checking your answers.','Separate the speakers’ views, then outline the lecture.'],
 ['Find a sentence that supports a statement.','Compare time, quantity and subject in each claim.','Distinguish a contradiction from missing evidence.'],
 ['Locate proper nouns and numbers in a practice passage.','Match each question to a phrase with the same meaning.','Time your scan and check each answer against the word limit.'],
 ['Identify the units and main trends in a Task 1 chart.','Write two comparisons, then check the scoring criteria.','Draft a full report and revise its overview using the descriptors.'],
 ['Turn a Task 2 prompt into a one-sentence position.','Write a paragraph with a reason and an example.','Time a full essay before comparing it with a sample.'],
 ['Answer a familiar question aloud in two sentences.','Add a specific example before reading the model.','Record an answer that compares a past habit with today.'],
 ['Choose a cue card and jot down four keywords.','Speak for two minutes before reading the model.','Listen to your recording and improve the ending.'],
 ['Give a general answer and one reason.','Compare two groups and give an exception.','Evaluate a policy, then check your fluency against the descriptors.']
]
const readingPlan=[['1.1','1.2','1.3'],['','2.1','2.3']]
function pickCode(r){
 const exact=guideData.keys[fileTag(r[1])]
 if(exact!==undefined)return exact
 const n=guideData.byName[fileTag(fileNameKey(r[2]))]
 if(r[4]==='Audio'&&!/cambridge\s*(?:ielts)?\s*0?19\b/i.test(r[3]))return
 return n
}
function studyPicks(i,k,list){
 const order=guideData.map[i][k],found=new Map()
 for(const r of list){
  if(r[0]!==exam(i)||!['Audio','Video','PDF'].includes(r[4]))continue
  const n=pickCode(r)
  if(!order.includes(n))continue
  const old=found.get(n)
  if(!old||get('mark:resource.'+r[1])||(!get('mark:resource.'+old[1])&&guideData.keys[fileTag(r[1])]!==undefined))found.set(n,r)
 }
 const items=order.filter(n=>found.has(n)).map(n=>({n,r:found.get(n)}))
 if(!items.length){
  const match=list.filter(r=>r[0]===exam(i)&&r[5].includes(i)&&['PDF','Video'].includes(r[4])&&pickCode(r)===undefined)
   .sort((a,b)=>a[2].localeCompare(b[2],'en',{numeric:true}))
  const pattern=[/intro|basic|foundation|beginner/i,/example|strategy|practice|intermediate/i,/advanced|hard|challenge|timed/i][k]
  const r=match.find(x=>pattern.test(x[2]))
  if(r)items.push({r})
 }
 return items
}
function materialView(i,k){
 const items=studyPicks(i,k,driveRows())
 if(!items.length)return studio.isOwner()&&navigator.onLine?'<p class="call">No matching files synced for this step yet. '+link('Check Drive','#admin')+'</p>':'' 
 const book=items.find(x=>x.n===974),audio=items.filter(x=>x.r[4]==='Audio')
 const pair=book&&audio.length
 const shown=items.filter(x=>!pair||x!==book)
 const read=i===10||i===11?readingPlan[i-10][k]:''
 return '<details class="lessonPack"><summary>Study in order · ' +shown.length+' materials</summary><p>'+esc(guideTasks[i][k])+'</p>'+shown.map(({r,n},idx)=>{
  const target=camTarget(r,i,k)
  const done=get(r[4]==='PDF'?'mark:lessonpdf.'+i+'.'+k+'.'+r[1]:'mark:resource.'+r[1])
  const saved=get('note:pos.'+r[1]+(target&&r[4]==='PDF'?'.'+target.skill+'.'+target.test+'.'+target.part:''))?.at
  const title=r[2].replace(/ from Greg Mat on Vimeo/ig,'').replace(/(?:\.(?:mp4|mp3|pdf))+$/i,'').replace(/^\d+[.]\s*/,'')
  const label=r[4]==='Audio'?(pair?'Listen with PDF':'Listen')+' · Cambridge 19':r[4]==='PDF'?'Read':('Watch · '+(guideData.series[n]||'Video'))
  const detail=n===974&&read?' · Test '+read[0]+' · Passage '+read[2]:''
  return '<button class="lessonItem" data-pt="lessonfile:'+esc(r[1])+'"><span class="pathNo">'+(done?'✓':idx+1)+'</span><span><small>'+esc(label+detail)+(done?' · Completed':saved?' · Resume':'')+'</small>'+esc(title)+'</span><span aria-hidden="true">›</span></button>'
 }).join('')+(pair?'<details><summary>Open book separately</summary>'+studio.row(book.r)+'</details>':'')+'</details>'
}
function paintMaterials(){
 if(view!=='lesson'||!units[u])return
 const host=$('lessonPack')
 if(host){
 const expanded=host.querySelector?.('details')?.open
 host.innerHTML=materialView(u,stage(u))
 if(expanded&&host.querySelector('details'))host.querySelector('details').open=true
 }
}
function camTarget(r,i,k){
 const code=pickCode(r)
 if(code===974&&(i===10||i===11)){
  const ref=readingPlan[i-10][k]
  if(ref)return {test:+ref[0],part:+ref[2],skill:'Reading'}
 }
 if(r[4]==='Audio'&&guideData.map[i]?.[k]?.includes(code)){
  const match=r[2].match(/test\s*(\d+)\s*part\s*(\d+)/i)
  if(match)return {test:+match[1],part:+match[2],skill:'Listening'}
 }
}
async function locateExercise(doc,target,current){
 const start=[0,10,33,55,78][target.test],end=[0,33,55,78,101][target.test]
 if(!start||!current())return 0
 const textAt=async n=>(await (await doc.getPage(n)).getTextContent()).items.map(x=>x.str).join(' ').replace(/\s+/g,' ').toLowerCase()
 const opening=new RegExp('test *'+target.test+'\\b.{0,110}listening.{0,60}part *1\\b')
 let first=0
 for(const offset of [0,1,-1,2,-2,3,-3,4,-4]){
  const n=start+offset
  if(!current()||n>doc.numPages||n<1)continue
  if(opening.test(await textAt(n))){first=n;break}
 }
 if(!first)return 0
 if(target.skill==='Listening'&&target.part===1)return first
 const head=new RegExp(target.skill==='Listening'?'part *'+target.part+' *questions':'reading +passage *'+target.part+'\\b')
 for(let n=first+1;n<=Math.min(doc.numPages,first+end-start-1);n++){
  if(!current())return 0
  if(head.test((await textAt(n)).slice(0,360)))return n
 }
 return 0
}
