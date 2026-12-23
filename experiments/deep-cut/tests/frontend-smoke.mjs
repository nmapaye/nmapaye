import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createLocalEnv } from '../src/local-env.mjs';
import worker from '../src/worker.mjs';
class Element {
  constructor(tag=''){this.tagName=tag; this.children=[];this.attrs={};this.events={};this.dataset={};this.className='';this.hidden=false;this.disabled=false;this._text='';this._value='';this.classList={toggle:(name,force)=>{let list=this.className.split(/\s+/).filter(Boolean);if(force===false)list=list.filter(x=>x!==name);else if(!list.includes(name))list.push(name);this.className=list.join(' ');}};}
  setAttribute(k,v){this.attrs[k]=v;if(k==='id')this.id=v;}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=[...items];this._text='';}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
  set value(v){this._value=String(v);}
  get value(){return this._value;}
  get lastElementChild(){return this.children.filter(c=>c.tagName!=='#text').at(-1);}
  querySelector(s){return find(this,n=>s==='#app'?n.id==='app':s.startsWith('#')?n.id===s.slice(1):n.tagName===s);}
  addEventListener(k,v){(this.events[k]??=[]).push(v);}
  async emit(k){for(const f of this.events[k]||[])await f({preventDefault(){},currentTarget:this,target:this});}
  focus(){} select(){} scrollIntoView(){}
}
function find(node,pred){if(pred(node))return node;for(const c of node.children){const out=find(c,pred);if(out)return out;}return null;}
const app=new Element('main');app.id='app';
const document={querySelector:s=>app.querySelector(s),getElementById:id=>find(app,n=>n.id===id),createElement:t=>new Element(t),createTextNode:t=>{const n=new Element('#text');n.textContent=t;return n;}};
let url=new URL('http://localhost/quiz/');const location={get href(){return url.href},get hash(){return url.hash}};
const history={pushState(a,b,c){url=new URL(c,url)},replaceState(a,b,c){url=new URL(c,url)}};
const events={};const window={addEventListener:(k,v)=>events[k]=v,scrollTo(){},confirm:()=>true};
let syntheticNow=Date.now();
const env=createLocalEnv({clock:()=>syntheticNow});
let holdPath=null, release=null, conflictNext=false, answerCalls=0;
const fetchFn=async(path,opt)=>{
  if(path.endsWith('/answers')) {answerCalls++;if(conflictNext){conflictNext=false;return new Response(JSON.stringify({error:'Conflict'}),{status:409,headers:{'Content-Type':'application/json'}});}}
  const response=await worker.fetch(new Request(new URL(path,url),{method:opt.method,headers:opt.headers,body:opt.body}),env);
  if(holdPath && path.endsWith(holdPath)){holdPath=null;await new Promise(resolve=>release=resolve);release=null;}
  return response;
};
const ctx={document,location,history,window,Node:Element,navigator:{},console,fetch:fetchFn,URL,URLSearchParams,Date,Number,setInterval,clearInterval};vm.createContext(ctx);vm.runInContext(readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),ctx);
const id=s=>document.getElementById(s), btn=s=>find(app,n=>n.tagName==='button'&&n.textContent===s), has=s=>assert.ok(app.textContent.includes(s),s);
const set=async (idName,v)=>{const input=id(idName);assert.ok(input,idName);input.value=v;await input.emit('input');};
const change=async(idName,v)=>{const input=id(idName);input.checked=v;await input.emit('change');};
const wait=()=>new Promise(r=>setTimeout(r,15));
const until=async(test,label)=>{for(let i=0;i<100;i++){if(test())return;await wait();}throw new Error(`Timed out waiting for ${label}`);};
has('How well do they'); await set('quiz-title','Example quiz'); await set('creator-name','Creator'); await change('timer',false); await change('creator-consent',true);
assert.equal(id('creator-matching').checked,false);
await btn('Get ideas').emit('click');has('Template ideas');await btn('Add').emit('click');
for(let i=0;i<3;i++){await set(`q-${i}-prompt`,`Name an object ${i}`);await set(`q-${i}-a-0`,`Common${i}`);await set(`q-${i}-a-1`,`Rare${i}`);await set(`q-${i}-a-1-aliases`,`Deep ${i}`);const t=id(`q-${i}-a-1-tier`);t.value='100';await t.emit('change');}
await id('create-form').emit('submit');has('Your quiz is ready.'); const editUrl=url.href;const idValue=url.searchParams.get('q');const playLink=find(app,n=>n.attrs['aria-label']==='Friends’ play link').value;assert.ok(playLink.includes(idValue));assert.ok(!playLink.includes('#edit='));assert.ok(editUrl.includes('#edit='));
url=new URL(playLink);await events.popstate();has('Example quiz');assert.equal(id('play-ai'),null);assert.ok(!app.textContent.includes('Common0'));
// Simulate the creator editing between the public GET and actual start. New version has four questions and different maximum/title.
const editToken=new URLSearchParams(new URL(editUrl).hash.slice(1)).get('edit');
const revised={title:'New four-question title',creatorName:'Creator',seconds:0,allowAiMatching:false,questions:Array.from({length:4},(_,i)=>({prompt:`Name an object ${i}`,answers:[{text:`Common${i}`,aliases:[],points:10},{text:`Rare${i}`,aliases:[`Deep ${i}`],points:[100,60,100,30][i]}]}))};
const editResponse=await worker.fetch(new Request(new URL(`/api/quizzes/${idValue}`,url),{method:'PUT',headers:{'Content-Type':'application/json',Authorization:`Bearer ${editToken}`},body:JSON.stringify(revised)}),env);assert.equal(editResponse.status,200);
await set('player-nick','Guest');await find(app,n=>n.tagName==='form').emit('submit');has('Name an object 0');has('Question 1 of 4');
for(let i=0;i<4;i++){has(`Name an object ${i}`);await set('guess',`Deep ${i}`);await find(app,n=>n.tagName==='form').emit('submit');await until(()=>app.textContent.includes(i===3?'That’s a deep cut.':`Name an object ${i+1}`),`round ${i+1}`);}
await wait();has('That’s a deep cut.');has('290 / 290 pts');has('290 pts');has('New four-question title');
// An ambiguous conflict must not send this answer again even if a stale event fires.
url=new URL(playLink);await events.popstate();await set('player-nick','Conflict guest');await find(app,n=>n.tagName==='form').emit('submit');has('Question 1 of 4');conflictNext=true;let before=answerCalls;const oldForm=find(app,n=>n.tagName==='form');await set('guess','Deep 0');await oldForm.emit('submit');await until(()=>app.textContent.includes('It won’t be sent again'),'conflict state');await oldForm.emit('submit');await wait();assert.equal(answerCalls-before,1);has('Return to quiz');await btn('Return to quiz').emit('click');await until(()=>app.textContent.includes('New four-question title'),'return to start');
// A slow start callback must not re-render a player in an abandoned route.
await set('player-nick','Slow guest');holdPath='/plays';const slowStart=find(app,n=>n.tagName==='form').emit('submit');await until(()=>typeof release==='function','start response gate');url=new URL('http://localhost/quiz/');await events.popstate();has('How well do they');release();await slowStart;has('How well do they');
// Likewise for a successful answer response returned after navigation.
url=new URL(playLink);await events.popstate();await set('player-nick','Slow answer guest');await find(app,n=>n.tagName==='form').emit('submit');await set('guess','Deep 0');holdPath='/answers';await find(app,n=>n.tagName==='form').emit('submit');await until(()=>typeof release==='function','answer response gate');url=new URL('http://localhost/quiz/');await events.popstate();has('How well do they');release();await wait();has('How well do they');
url=new URL(editUrl);await events.popstate();has('Edit your quiz');await set('quiz-title','Updated quiz');await change('creator-consent',true);await change('creator-matching',true);await id('create-form').emit('submit');has('Quiz updated.');
url=new URL(playLink);await events.popstate();has('Updated quiz');assert.ok(id('play-ai'));assert.equal(id('play-ai').checked,false);
url=new URL(editUrl);await events.popstate();await btn('Revoke this quiz').emit('click');has('Quiz revoked.');url=new URL(playLink);await events.popstate();has('Well, that’s a plot twist.');// A retained expired quiz is never editable/playable, but its owner can explicitly delete it.
const expiredCreated=await worker.fetch(new Request(new URL('/api/quizzes',url),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(revised)}),env);assert.equal(expiredCreated.status,201);const expiredRecord=await expiredCreated.json();
syntheticNow+=31*24*60*60*1000;
const expiredPlayLink=new URL(`/quiz/?q=${expiredRecord.id}`,url),expiredEditLink=new URL(expiredPlayLink);expiredEditLink.hash=`edit=${expiredRecord.editToken}`;
url=expiredPlayLink;await events.popstate();has('Well, that’s a plot twist.');
url=expiredEditLink;await events.popstate();has('This quiz has expired.');assert.equal(id('create-form'),null);assert.equal(btn('Begin quiz →'),null);assert.equal(btn('Continue editing'),null);
window.confirm=()=>false;await btn('Delete expired quiz').emit('click');has('This quiz has expired.');
window.confirm=()=>true;await btn('Delete expired quiz').emit('click');has('Quiz deleted.');url=expiredEditLink;await events.popstate();has('Well, that’s a plot twist.');
env.DB.close();console.log('PASS: DOM fixture executed actual frontend against actual local Worker/SQLite; create, template ideas, stale public GET to updated 4-question snapshot with 290/290 score and updated title, leaderboard, conflict no duplicate resend, stale start/answer response guards, separate edit fragment, edit + AI flag transition, revoke, expired owner view + confirmation-protected deletion. No browser rendering assertion.');
