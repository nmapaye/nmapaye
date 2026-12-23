import assert from 'node:assert/strict';
const base=process.env.PREVIEW_URL||'http://127.0.0.1:4173';
const q={
 title:'Synthetic test quiz',creatorName:'Demo Writer',seconds:0,
 questions:[
 {prompt:'Name a fictional pet.',answers:[{text:'Cloud cat',aliases:['Cloudcat'],points:100},{text:'Moon dog',aliases:[],points:10}]},
 {prompt:'Name a fictional snack.',answers:[{text:'Star cookie',aliases:[],points:60},{text:'Sun cracker',aliases:[],points:30}]},
 {prompt:'Name a fictional hobby.',answers:[{text:'Moon gardening',aliases:[],points:100},{text:'Space chess',aliases:[],points:30}]}
 ]
};
const call=async (path,method='GET',body,token)=>{
 const res=await fetch(base+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:res.status,body:await res.json()};
};
const root=await fetch(base+'/quiz/');assert.equal(root.status,200);
assert.match(await root.text(),/Deep Cut/i);
const created=await call('/api/quizzes','POST',q);assert.ok(created.status>=200&&created.status<300,JSON.stringify(created));
const {id,editToken}=created.body;assert.ok(id&&editToken);
const path='/api/quizzes/'+id;
const game=await call(path);assert.equal(game.status,200);assert.equal(game.body.questionCount,3);assert.ok(!JSON.stringify(game.body).includes('Cloud cat'));assert.ok(!JSON.stringify(game.body).includes(editToken));
const unauthorized=await call(path+'/edit');assert.ok(unauthorized.status>=400);
const owner=await call(path+'/edit','GET',undefined,editToken);assert.equal(owner.status,200);assert.match(JSON.stringify(owner.body),/Cloud cat/);
const p=await call(path+'/plays','POST',{nickname:'Demo Friend'});assert.ok(p.status<300,JSON.stringify(p));assert.equal(p.body.index,0);
const ap=path+'/plays/'+p.body.playId+'/answers';const playToken=p.body.playToken;
let a=await call(ap,'POST',{playToken,index:0,answer:'Cloudcat',allowAi:false});assert.equal(a.status,200);assert.equal(a.body.points,100);assert.equal(a.body.total,100);assert.equal(a.body.next.index,1);
const duplicate=await call(ap,'POST',{playToken,index:0,answer:'Cloudcat',allowAi:false});assert.ok(duplicate.status>=400||duplicate.body.total===100);
a=await call(ap,'POST',{playToken,index:1,answer:'totally unrelated',allowAi:true});assert.equal(a.status,200);assert.equal(a.body.points,0);assert.equal(a.body.next.index,2);
a=await call(ap,'POST',{playToken,index:2,answer:'Space chess',allowAi:false});assert.equal(a.status,200);assert.equal(a.body.total,130);assert.equal(a.body.complete,true);
const board=await call(path+'/leaderboard');assert.equal(board.status,200);assert.ok(board.body.scores.some(s=>s.nickname==='Demo Friend'&&s.total===130));
const suggestions=await call('/api/suggestions','POST',{topic:'Hobbies',allowAi:true});assert.equal(suggestions.status,200);assert.equal(suggestions.body.source,'template');assert.ok(suggestions.body.prompts.length);
const rev=await call(path,'DELETE',undefined,editToken);assert.ok(rev.status<300);assert.equal(rev.body.ok,true);
assert.ok((await call(path)).status>=400);
console.log('PASS HTTP create, no solution leakage, owner auth, play, alias, repeat, wrong answer, finish, board, AI-off fallback, revoke.');
