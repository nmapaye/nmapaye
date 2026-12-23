import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{normalizeAnswer,matchLocally} from '../src/worker.mjs';
import {createLocalEnv} from '../src/local-env.mjs';

const ORIGIN='https://quiz.local';
const example=(seconds=0)=>({
  title:'Test quiz',creatorName:'Fictional creator',seconds,allowAiMatching:true,
  questions:[
    {prompt:'Name a fictional fruit.',answers:[{text:'Banana',aliases:['yellow fruit'],points:10},{text:'Pineapple',aliases:[],points:30},{text:'Dragonfruit',aliases:[],points:100}]},
    {prompt:'Name a language.',answers:[{text:'C++',aliases:['cpp'],points:100},{text:'Python',aliases:[],points:60},{text:'C#',aliases:['c sharp'],points:30}]},
    {prompt:'Name a color.',answers:[{text:'Blue',aliases:[],points:10},{text:'Magenta',aliases:['fuchsia'],points:100}]}
  ]
});
let clock=Date.UTC(2026,11,23,1);
function harness(opt={}){
  let time=clock; const env=createLocalEnv({...opt,clock:()=>time});
  return {env,setTime(n){time=n;},advance(ms){time+=ms;},async req(path,{method='GET',data,headers={},raw}={}){
    const h=new Headers(headers);
    if(data!==undefined||raw!==undefined)h.set('content-type','application/json');
    const response=await worker.fetch(new Request(ORIGIN+path,{method,headers:h,body:raw??(data===undefined?undefined:JSON.stringify(data))}),env);
    return {status:response.status,headers:response.headers,json:await response.json()};
  }};
}
async function newQuiz(h,seconds=0){
  const r=await h.req('/api/quizzes',{method:'POST',data:example(seconds)});
  assert.equal(r.status,201,JSON.stringify(r.json));
  assert.match(r.json.id,/^[a-f0-9]{32}$/);assert.match(r.json.editToken,/^[a-f0-9]{64}$/);
  return r.json;
}
async function start(h,id,nickname='Tester'){
  const r=await h.req('/api/quizzes/'+id+'/plays',{method:'POST',data:{nickname}});
  assert.equal(r.status,201,JSON.stringify(r.json));return r.json;
}
async function send(h,id,p,index,answer,allowAi=false,token=p.playToken){
  return h.req('/api/quizzes/'+id+'/plays/'+p.playId+'/answers',{method:'POST',data:{playToken:token,index,answer,allowAi}});
}
function auth(editToken){return {Authorization:'Bearer '+editToken};}
async function board(h,id){return h.req('/api/quizzes/'+id+'/leaderboard');}

test('real SQLite entry handler creates, hides answers, authenticates and stores only token hashes',async()=>{
  const h=harness();try{
    const q=await newQuiz(h);
    const pub=await h.req('/api/quizzes/'+q.id);
    assert.deepEqual(pub.json.questions,example().questions.map(({prompt})=>({prompt})));
    assert.equal(pub.json.questionCount,3);assert.equal(pub.json.maxPoints,300);assert.equal(pub.json.version,1);assert.equal(pub.json.allowAiMatching,true);assert.equal(pub.headers.get('cache-control'),'no-store');
    assert.equal(JSON.stringify(pub.json).includes('Dragonfruit'),false);
    assert.equal(JSON.stringify(pub.json).includes(q.editToken),false);
    assert.equal((await h.req('/api/quizzes/'+q.id+'/edit')).status,401);
    assert.equal((await h.req('/api/quizzes/'+q.id+'/edit',{headers:auth('a'.repeat(64))})).status,401);
    const full=await h.req('/api/quizzes/'+q.id+'/edit',{headers:auth(q.editToken)});
    assert.deepEqual(full.json.questions,example().questions);assert.equal(full.json.expired,false);
    const p=await start(h,q.id);
    const dbq=await h.env.DB.prepare('SELECT owner_hash FROM quizzes WHERE id=?').bind(q.id).first();
    const dbp=await h.env.DB.prepare('SELECT token_hash FROM plays WHERE id=?').bind(p.playId).first();
    assert.notEqual(dbq.owner_hash,q.editToken);assert.notEqual(dbp.token_hash,p.playToken);
    assert.match(dbq.owner_hash,/^[a-f0-9]{64}$/);assert.match(dbp.token_hash,/^[a-f0-9]{64}$/);
    assert.equal(p.deadline,null);assert.equal(p.title,example().title);assert.equal(p.creatorName,example().creatorName);assert.equal(p.questionCount,3);assert.equal(p.maxPoints,300);assert.equal(p.seconds,0);assert.equal(p.version,1);assert.equal((await board(h,q.id)).json.scores.length,0);
    const unauthorized=await send(h,q.id,p,0,'Banana',false,'f'.repeat(64));assert.equal(unauthorized.status,401);
    const wrongQuiz=await send(h,'a'.repeat(32),p,0,'Banana');assert.equal(wrongQuiz.status,404);
  }finally{h.env.DB.close();}
});
test('deterministic normalized matching, aliases, rarity, punctuation distinctions and conservative typos',async()=>{
  const h=harness();try{
    assert.equal(normalizeAnswer(' C++ '),'c++');assert.notEqual(normalizeAnswer('C#'),normalizeAnswer('C'));
    assert.equal(matchLocally('bananna',example().questions[0].answers)?.text,'Banana');
    assert.equal(matchLocally('pineappl',example().questions[0].answers)?.text,'Pineapple');
    assert.equal(matchLocally('orangf',[{text:'orange',aliases:[],points:10},{text:'oranga',aliases:[],points:100}]),null);
    assert.equal(matchLocally('12356',[{text:'123456',aliases:[],points:10}]),null);
    const q=await newQuiz(h), p=await start(h,q.id);
    const a=await send(h,q.id,p,0,'YELLOW   FRUIT!!');assert.equal(a.json.points,10);assert.equal(a.json.matched,'Banana');assert.equal(a.json.next.index,1);
    assert.equal((await send(h,q.id,p,0,'Dragonfruit')).status,409);
    const b=await send(h,q.id,p,1,'C++');assert.equal(b.json.points,100);assert.equal(b.json.total,110);
    const c=await send(h,q.id,p,2,'fuchsia');assert.equal(c.json.points,100);assert.equal(c.json.total,210);assert.equal(c.json.complete,true);
    assert.deepEqual((await board(h,q.id)).json.scores,[{nickname:'Tester',total:210}]);
    assert.equal((await send(h,q.id,p,2,'Magenta')).status,409);
  }finally{h.env.DB.close();}
});
test('timer uses server deadline, blank advances safely, and late accepted guesses score zero',async()=>{
  let aiCount=0;const h=harness({enableAi:true,ai:{run:async()=>{aiCount++;return {response:'{"match":0}'};}}});try{
    const q=await newQuiz(h,25),p=await start(h,q.id);
    assert.equal(p.deadline,clock+25000);
    h.advance(25000);
    const a=await send(h,q.id,p,0,'Dragonfruit',true);assert.equal(a.json.points,0);assert.equal(a.json.matched,null);
    assert.equal(a.json.next.deadline,clock+50000);
    const b=await send(h,q.id,p,1,'',true);assert.equal(b.json.points,0);assert.equal(aiCount,0);
    const c=await send(h,q.id,p,2,'Magenta');assert.equal(c.json.points,100);assert.equal(c.json.complete,true);
  }finally{h.env.DB.close();}
});
test('editing creates distinct leaderboard epoch and old plays retain snapshot; deletion cascades',async()=>{
  const h=harness();try{
    const q=await newQuiz(h),p=await start(h,q.id,'Old play');
    const update=example();update.questions[0].answers=[{text:'Apple',aliases:[],points:100}];update.title='Revised quiz';
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'PUT',data:update,headers:auth('a'.repeat(64))})).status,401);
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'PUT',data:update,headers:auth(q.editToken)})).status,200);
    assert.equal((await send(h,q.id,p,0,'Dragonfruit')).json.points,100);
    await send(h,q.id,p,1,'C++');await send(h,q.id,p,2,'Magenta');
    assert.deepEqual((await board(h,q.id)).json.scores,[]);
    const p2=await start(h,q.id,'New play');
    assert.equal((await send(h,q.id,p2,0,'Apple')).json.points,100);
    await send(h,q.id,p2,1,'C++');await send(h,q.id,p2,2,'Magenta');
    assert.deepEqual((await board(h,q.id)).json.scores,[{nickname:'New play',total:300}]);
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'DELETE',headers:auth('a'.repeat(64))})).status,401);
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'DELETE',headers:auth(q.editToken)})).status,200);
    assert.equal((await h.req('/api/quizzes/'+q.id)).status,404);
    assert.equal((await board(h,q.id)).status,404);
    assert.equal((await send(h,q.id,p2,2,'Magenta')).status,404);
    assert.equal((await h.env.DB.prepare('SELECT count(*) AS n FROM plays').bind().first()).n,0);
  }finally{h.env.DB.close();}
});
test('concurrent duplicate submissions can only score and advance once',async()=>{
  let release,entered,calls=0;
  const gate=new Promise(resolve=>{release=resolve;});
  const waiting=new Promise(resolve=>{entered=resolve;});
  const h=harness({enableAi:true,ai:{run:async()=>{calls++;entered();await gate;return {response:'{"match":2}'};}}});
  try{
    const q=await newQuiz(h),p=await start(h,q.id);
    const a=send(h,q.id,p,0,'pitaya',true);
    await waiting;
    const b=await send(h,q.id,p,0,'pitaya',true);
    assert.equal(b.status,409);assert.equal(calls,1);
    assert.equal((await send(h,q.id,p,0,'Dragonfruit',true)).status,409);
    release();
    const results=[await a,b];
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const winner=results.find(r=>r.status===200);assert.equal(winner.json.total,100);assert.equal(winner.json.matched,'Dragonfruit');assert.equal(calls,1);
    const replay=await send(h,q.id,p,0,'pitaya',true);assert.equal(replay.status,200);assert.deepEqual(replay.json,winner.json);assert.equal(calls,1);
    assert.equal((await send(h,q.id,p,1,'C++')).json.total,200);
    assert.equal((await send(h,q.id,p,2,'Magenta')).json.total,300);
    assert.equal((await board(h,q.id)).json.scores[0].total,300);
  }finally{h.env.DB.close();}
});
test('AI only selects approved answer, opt-in and malformed or unavailable responses fail to deterministic rules',async()=>{
  const records=[];let mode='valid';
  const h=harness({enableAi:true,ai:{run:async(model,params)=>{records.push({model,params});
    if(mode==='throw') throw new Error('429');
    if(mode==='invalid')return {response:'{"match":2,"points":999}'};
    return {response:'{"match":2}'};
  }}});
  try{
    const q=await newQuiz(h), p=await start(h,q.id);
    const a=await send(h,q.id,p,0,'pitaya',true);assert.equal(a.json.points,100);assert.equal(a.json.matched,'Dragonfruit');assert.equal(records.length,1);
    const prompt=records[0].params.messages[1].content;
    assert.equal(prompt.includes('Name a fictional fruit'),false);assert.equal(prompt.includes('Fictional creator'),false);assert.equal(prompt.includes('"points"'),false);assert.equal(prompt.includes(q.editToken),false);
    const b=await send(h,q.id,p,1,'unknown',false);assert.equal(b.json.points,0);assert.equal(records.length,1);
    const c=await send(h,q.id,p,2,'contact alice@example.org',true);assert.equal(c.json.points,0);assert.equal(records.length,1);
    const p2=await start(h,q.id);mode='invalid';assert.equal((await send(h,q.id,p2,0,'pitaya',true)).json.points,0);
    mode='throw';assert.equal((await send(h,q.id,p2,1,'unknown',true)).json.points,0);
    assert.equal((await send(h,q.id,p2,2,'Blue',true)).json.points,10);
  }finally{h.env.DB.close();}
});
test('AI suggestion category is generic and daily global cap is atomic; next UTC day resets',async()=>{
  let calls=0;
  const prompts=Array.from({length:7},(_,i)=>'Name a favorite item '+i);
  const h=harness({enableAi:true,ai:{run:async(model,params)=>{calls++;assert.equal(params.messages[1].content,'Topic category: general');return {response:JSON.stringify({prompts})};}}});
  try{
    const requests=Array.from({length:105},()=>h.req('/api/suggestions',{method:'POST',data:{topic:'private trip with friends',allowAi:true}}));
    const all=await Promise.all(requests);
    assert.equal(calls,100);assert.equal(all.filter(r=>r.json.source==='ai').length,100);assert.equal(all.filter(r=>r.json.source==='template').length,5);
    const off=await h.req('/api/suggestions',{method:'POST',data:{topic:'general',allowAi:false}});assert.equal(off.json.source,'template');assert.equal(calls,100);
    h.advance(86400000);
    assert.equal((await h.req('/api/suggestions',{method:'POST',data:{topic:'general',allowAi:true}})).json.source,'ai');assert.equal(calls,101);
  }finally{h.env.DB.close();}
});
test('AI is disabled by default and templates remain usable',async()=>{
  let calls=0;const h=harness({ai:{run:async()=>{calls++;return {response:'{"match":2}'};}}});try{
    const q=await newQuiz(h),p=await start(h,q.id);
    assert.equal((await send(h,q.id,p,0,'pitaya',true)).json.points,0);
    assert.equal((await h.req('/api/suggestions',{method:'POST',data:{topic:'general',allowAi:true}})).json.source,'template');
    assert.equal(calls,0);
  }finally{h.env.DB.close();}
});
test('malformed inputs, cross-origin requests, answer bounds, body size and duplicate aliases rejected',async()=>{
  const h=harness();try{
    assert.equal((await h.req('/api/quizzes',{method:'POST',data:example(),headers:{Origin:'https://other.invalid'}})).status,403);
    assert.equal((await h.req('/api/quizzes',{method:'POST',data:example(),headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
    assert.equal((await h.req('/api/quizzes',{method:'POST',raw:'{bad'})).status,400);
    assert.equal((await h.req('/api/quizzes',{method:'POST',raw:'x'.repeat(32769)})).status,413);
    const bad=example();bad.questions[0].answers[0].points=999;
    assert.equal((await h.req('/api/quizzes',{method:'POST',data:bad})).status,400);
    const duplicate=example();duplicate.questions[0].answers[1].aliases=['BANANA!!'];
    assert.equal((await h.req('/api/quizzes',{method:'POST',data:duplicate})).status,400);
    assert.equal((await h.req('/api/quizzes/abc')).status,404);
    const q=await newQuiz(h),p=await start(h,q.id);
    assert.equal((await send(h,q.id,p,7,'Banana')).status,400);
    assert.equal((await send(h,q.id,p,0,'x'.repeat(101))).status,400);
  }finally{h.env.DB.close();}
});
test('expired links/plays not visible; anonymous per-quiz daily cap',async()=>{
  const h=harness();try{
    const q=await newQuiz(h),p=await start(h,q.id);
    // Pre-fill counters via same D1 adapter; next 100th accepted, 101st denied.
    const day=new Date(clock).toISOString().slice(0,10);
    await h.env.DB.prepare('UPDATE daily_quota SET count=99 WHERE day=? AND scope=?').bind(day,'plays:'+q.id).run();
    assert.equal((await h.req('/api/quizzes/'+q.id+'/plays',{method:'POST',data:{nickname:'Allowed'}})).status,201);
    assert.equal((await h.req('/api/quizzes/'+q.id+'/plays',{method:'POST',data:{nickname:'Denied'}})).status,429);
    h.advance(86400001);
    assert.equal((await send(h,q.id,p,0,'Banana')).status,404);
    h.advance(30*86400000);
    assert.equal((await h.req('/api/quizzes/'+q.id)).status,404);
    assert.equal((await board(h,q.id)).status,404);
  }finally{h.env.DB.close();}
});

test('both creator and player consent required; current creator revocation also wins for existing play',async()=>{
  let calls=0;const h=harness({enableAi:true,ai:{run:async(model)=>{assert.equal(model,'@cf/ibm-granite/granite-4.0-h-micro');calls++;return {response:'{"match":2}'};}}});
  try{
    const input=example();delete input.allowAiMatching;
    const created=await h.req('/api/quizzes',{method:'POST',data:input});
    assert.equal(created.status,201);const q=created.json;
    assert.equal((await h.req('/api/quizzes/'+q.id)).json.allowAiMatching,false);
    const p=await start(h,q.id);
    assert.equal((await send(h,q.id,p,0,'pitaya',true)).json.points,0);assert.equal(calls,0);
    await h.req('/api/quizzes/'+q.id,{method:'PUT',data:example(),headers:auth(q.editToken)});
    // An old play snapshot cannot gain new permission just because the creator edited later.
    assert.equal((await send(h,q.id,p,1,'unknown',true)).json.points,0);assert.equal(calls,0);
    const p2=await start(h,q.id);
    assert.equal((await send(h,q.id,p2,0,'pitaya',false)).json.points,0);assert.equal(calls,0);
    const p3=await start(h,q.id);
    assert.equal((await send(h,q.id,p3,0,'pitaya',true)).json.points,100);assert.equal(calls,1);
    const p4=await start(h,q.id);
    await h.req('/api/quizzes/'+q.id,{method:'PUT',data:input,headers:auth(q.editToken)});
    assert.equal((await h.req('/api/quizzes/'+q.id)).json.allowAiMatching,false);
    assert.equal((await send(h,q.id,p4,0,'pitaya',true)).json.points,0);assert.equal(calls,1);
  }finally{h.env.DB.close();}
});

test('GET→start edit race returns exact snapshot metadata, timer, count and reachable maximum',async()=>{
  const h=harness();try{
    const q=await newQuiz(h);
    const old=(await h.req('/api/quizzes/'+q.id)).json;
    assert.equal(old.title,'Test quiz');assert.equal(old.questionCount,3);assert.equal(old.seconds,0);assert.equal(old.version,1);
    const update=example(25);update.title='Version Two';update.creatorName='Different fictional creator';
    update.questions=[...update.questions,{prompt:'New question',answers:[{text:'Cyan',aliases:[],points:30},{text:'Green',aliases:[],points:60}]}];
    update.questions[0]={prompt:'Updated first question',answers:[{text:'Apple',aliases:[],points:10},{text:'Orange',aliases:[],points:30}]};
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'PUT',data:update,headers:auth(q.editToken)})).status,200);
    const p=await start(h,q.id);
    assert.equal(p.title,'Version Two');assert.equal(p.creatorName,'Different fictional creator');
    assert.equal(p.questionCount,4);assert.equal(p.maxPoints,290);assert.equal(p.seconds,25);assert.equal(p.version,2);
    assert.equal(p.prompt,'Updated first question');assert.equal(p.deadline,clock+25000);
    // Verify reachable max, rather than question count multiplied by top tier.
    assert.equal((await send(h,q.id,p,0,'Orange')).json.points,30);
    assert.equal((await send(h,q.id,p,1,'C++')).json.points,100);
    assert.equal((await send(h,q.id,p,2,'Magenta')).json.points,100);
    assert.equal((await send(h,q.id,p,3,'Green')).json.total,p.maxPoints);
  }finally{h.env.DB.close();}
});
test('expired same-answer lease recovers deterministically without another provider call',async()=>{
  let release,entered,calls=0;
  const gate=new Promise(resolve=>{release=resolve;});
  const waiting=new Promise(resolve=>{entered=resolve;});
  const h=harness({enableAi:true,ai:{run:async()=>{calls++;entered();await gate;return {response:'{"match":2}'};}}});
  try{
    const q=await newQuiz(h),p=await start(h,q.id);
    const initial=send(h,q.id,p,0,'pitaya',true);
    await waiting;
    h.advance(15001);
    // A changed guess cannot take the expired lease.
    assert.equal((await send(h,q.id,p,0,'Dragonfruit',true)).status,409);
    // Exact same request may recover but must not reserve provider work twice.
    const recovered=await send(h,q.id,p,0,'pitaya',true);
    assert.equal(recovered.status,200);assert.equal(recovered.json.points,0);assert.equal(calls,1);
    release();
    assert.equal((await initial).status,409);
    const replay=await send(h,q.id,p,0,'pitaya',true);
    assert.deepEqual(replay.json,recovered.json);assert.equal(calls,1);
    assert.equal((await send(h,q.id,p,1,'C++')).json.total,100);
  }finally{h.env.DB.close();}
});
test('nonexistent IDs cannot consume global play quota; authorized removal works even after expiry',async()=>{
  const h=harness();try{
    const q=await newQuiz(h);await start(h,q.id);
    const unknowns=await Promise.all(Array.from({length:599},()=>h.req('/api/quizzes/'+'f'.repeat(32)+'/plays',{method:'POST',data:{nickname:'Nope'}})));
    assert.equal(unknowns.filter(r=>r.status===404).length,599);
    const day=new Date(clock).toISOString().slice(0,10);
    const count=await h.env.DB.prepare('SELECT count FROM daily_quota WHERE day=? AND scope=?').bind(day,'plays').first();
    assert.equal(count.count,1);
    await start(h,q.id,'Second valid play');
    h.advance(31*86400000);
    assert.equal((await h.req('/api/quizzes/'+q.id)).status,404);
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'DELETE',headers:auth('a'.repeat(64))})).status,401);
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'DELETE',headers:auth(q.editToken)})).status,200);
    assert.equal((await h.env.DB.prepare('SELECT count(*) AS n FROM quizzes').bind().first()).n,0);
    assert.equal((await h.env.DB.prepare('SELECT count(*) AS n FROM plays').bind().first()).n,0);
  }finally{h.env.DB.close();}
});

test('over-cap quiz requests do not starve other quizzes; global denial is conservative',async()=>{
  const h=harness();try{
    const a=await newQuiz(h),b=await newQuiz(h);
    const day=new Date(clock).toISOString().slice(0,10);
    await start(h,a.id);
    await h.env.DB.prepare('UPDATE daily_quota SET count=100 WHERE day=? AND scope=?').bind(day,'plays:'+a.id).run();
    const replies=await Promise.all(Array.from({length:500},()=>h.req('/api/quizzes/'+a.id+'/plays',{method:'POST',data:{nickname:'Over limit'}})));
    assert.equal(replies.filter(r=>r.status===429).length,500);
    const count=await h.env.DB.prepare('SELECT count FROM daily_quota WHERE day=? AND scope=?').bind(day,'plays').first();
    assert.equal(count.count,1);
    await start(h,b.id,'Unrelated quiz');
    const second=await h.env.DB.prepare('SELECT count FROM daily_quota WHERE day=? AND scope=?').bind(day,'plays').first();
    assert.equal(second.count,2);
    // At global exhaustion, a per-quiz reservation is consumed conservatively,
    // but no play is created and the global counter is not incremented.
    await h.env.DB.prepare('UPDATE daily_quota SET count=600 WHERE day=? AND scope=?').bind(day,'plays').run();
    assert.equal((await h.req('/api/quizzes/'+b.id+'/plays',{method:'POST',data:{nickname:'Global exhausted'}})).status,429);
    const global=await h.env.DB.prepare('SELECT count FROM daily_quota WHERE day=? AND scope=?').bind(day,'plays').first();
    const perQuiz=await h.env.DB.prepare('SELECT count FROM daily_quota WHERE day=? AND scope=?').bind(day,'plays:'+b.id).first();
    assert.equal(global.count,600);assert.equal(perQuiz.count,2);
    assert.equal((await h.env.DB.prepare('SELECT count(*) AS n FROM plays').bind().first()).n,2);
  }finally{h.env.DB.close();}
});
test('expired owner metadata requires exact token; public and PUT stay blocked, DELETE allowed',async()=>{
  const h=harness();try{
    const q=await newQuiz(h);
    await start(h,q.id);
    h.advance(31*86400000);
    assert.equal((await h.req('/api/quizzes/'+q.id)).status,404);
    assert.equal((await h.req('/api/quizzes/'+q.id+'/edit')).status,401);
    assert.equal((await h.req('/api/quizzes/'+q.id+'/edit',{headers:auth('a'.repeat(64))})).status,401);
    const expired=await h.req('/api/quizzes/'+q.id+'/edit',{headers:auth(q.editToken)});
    assert.equal(expired.status,200);assert.equal(expired.json.expired,true);
    assert.equal(expired.json.title,example().title);assert.deepEqual(expired.json.questions,example().questions);
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'PUT',data:example(),headers:auth(q.editToken)})).status,401);
    assert.equal((await board(h,q.id)).status,404);
    assert.equal((await h.req('/api/quizzes/'+q.id+'/plays',{method:'POST',data:{nickname:'Too late'}})).status,404);
    assert.equal((await h.req('/api/quizzes/'+q.id,{method:'DELETE',headers:auth(q.editToken)})).status,200);
    assert.equal((await h.req('/api/quizzes/'+q.id+'/edit',{headers:auth(q.editToken)})).status,404);
  }finally{h.env.DB.close();}
});
