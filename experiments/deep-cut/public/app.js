const app = document.querySelector('#app');
const MIN_QUESTIONS = 3;
const MAX_QUESTIONS = 7;
const MAX_ANSWERS = 20;
const tiers = [[10, 'Obvious'], [30, 'Not bad'], [60, 'Deep cut'], [100, 'Legendary']];
const tierLabel = Object.fromEntries(tiers);
let clock = null;
let routeVersion = 0;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'required' || key === 'hidden') node[key] = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}
function btn(label, className = '', onClick = null, extra = {}) { return el('button', {type: 'button', class: `btn ${className}`.trim(), onClick, ...extra}, label); }
function text(tag, value, className) { return el(tag, {class: className, text: value}); }
function page(...nodes) { clearInterval(clock); clock = null; app.replaceChildren(...nodes); app.focus({preventScroll:true}); }
function msgBox() { return el('p', {class:'feedback', hidden:true, role:'status', 'aria-live':'polite'}); }
function feedback(box, message='', success=false){ box.hidden = !message; box.textContent = message; box.classList.toggle('success', success); }
function errorText(error) { return error instanceof ApiError ? error.message : 'Couldn’t reach the quiz service. Check your connection and try again.'; }
class ApiError extends Error { constructor(message, status){ super(message); this.status = status; } }
async function api(path, {method='GET',body,token}={}) {
  const headers = {Accept:'application/json'};
  if(body !== undefined) headers['Content-Type'] = 'application/json';
  if(token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, {method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin',referrerPolicy:'no-referrer'});
  let data;
  try { data = await res.json(); } catch { throw new ApiError('The quiz service returned an unreadable response.',res.status); }
  if(!res.ok) {
    const serverMessage = typeof data?.error === 'string' ? data.error : typeof data?.message === 'string' ? data.message : '';
    throw new ApiError(serverMessage.slice(0,220) || (res.status===429?'The daily limit is reached. Please try again later.':res.status===404?'This quiz could not be found.':'This request couldn’t be completed.'),res.status);
  }
  return data;
}
function endpoint(id, suffix='') { return `/api/quizzes/${encodeURIComponent(id)}${suffix}`; }
function linkFor(id, token=null){ const url=new URL(location.href);url.search='';url.hash='';if(id)url.searchParams.set('q',id);if(token)url.hash=`edit=${encodeURIComponent(token)}`;return url; }
function field(label, input, className=''){return el('div',{class:`field ${className}`.trim()},el('label',{for:input.id},label),input);}
function check(label,id,checked=false){ const input=el('input',{id,type:'checkbox',checked});return [el('label',{class:'check-row'},input,el('span',{text:label})),input]; }
function go(url){ history.pushState(null,'',url); route(); window.scrollTo(0,0); }
function showError(message){page(el('section',{class:'narrow error-page'},text('span','LINK NOT FOUND','eyebrow'),text('h1','Well, that’s a plot twist.'),text('p',message,'muted'),el('a',{class:'btn btn-primary',href:'?'},'Make your own quiz')));}
function placeholderQuestion(){ return {prompt:'',answers:[{text:'',aliases:[],points:10},{text:'',aliases:[],points:60}]}; }
function defaults(){ return {title:'',creatorName:'',seconds:25,allowAiMatching:false,questions:Array.from({length:MIN_QUESTIONS},placeholderQuestion)}; }
function promptFromSuggestion(state, prompt){
  const blank=state.questions.find(q=>!q.prompt.trim() && q.answers.every(a=>!a.text.trim()));
  if (blank){blank.prompt=prompt;return true;}
  if (state.questions.length<MAX_QUESTIONS){state.questions.push({...placeholderQuestion(),prompt});return true;}
  return false;
}
function homeHero(){
  return [el('section',{class:'hero'},el('div',{class:'hero-copy'},text('span','A quiz about you, by you.','eyebrow'),el('h1',{},'How well do they ',el('strong',{},'really know you?')),text('p','Make a free-answer quiz for your friends. The obvious answer gets a few points. The little details only your closest people know? Those are worth more.'),el('a',{class:'btn btn-primary',href:'#create',onClick:e=>{e.preventDefault();document.getElementById('create')?.scrollIntoView({block:'start'});document.getElementById('quiz-title')?.focus({preventScroll:true});}},'Make your quiz →')),el('div',{class:'hero-visual','aria-hidden':'true'},text('span','✦','spark'),el('div',{class:'card-demo'},el('div',{class:'demo-top'},text('span','The travel round'),text('span','04 / 07')),text('h3','Name a place the creator has made unforgettable memories in.'),el('div',{class:'demo-answer'},'A little bookstore'),el('div',{class:'demo-score'},'Deep cut!',el('strong',{},'+60'))))),el('section',{class:'flow','aria-label':'How it works'},...[["01","Set the answers","Pick a prompt, accepted answers and their rarity."],["02","Send a link","Friends type what they know. No account needed."],["03","Compare scores","The rarest correct details earn the most points."]].map(([num,head,body])=>el('div',{},text('span',num,'num'),text('h3',head),text('p',body))))];
}
function builderView(data=null, editing=null){
  const state=data ? {title:data.title,creatorName:data.creatorName||'',seconds:data.seconds===0?0:25,allowAiMatching:data.allowAiMatching===true,questions:data.questions.map(q=>({prompt:q.prompt,answers:q.answers.map(a=>({text:a.text,aliases:Array.isArray(a.aliases)?a.aliases:[],points:a.points}))}))} : defaults();
  const form=el('form',{id:'create-form',class:'stack'});
  const view=el('section',{class:'builder create-anchor',id:'create'},el('div',{class:'builder-heading'},el('div',{},text('span',editing?'PRIVATE EDITING':'THE CREATOR STUDIO','eyebrow'),text('h2',editing?'Edit your quiz':'Start with the good stuff.')),text('span','3–7 questions','pill')),form);
  const topError=msgBox();
  const title=el('input',{id:'quiz-title',type:'text',maxlength:80,required:true,value:state.title,placeholder:'How well do you know me?'});
  const creator=el('input',{id:'creator-name',type:'text',maxlength:50,required:true,value:state.creatorName,placeholder:'Your first name or nickname'});
  const [timerLabel,timer]=check('Timed play: 25 seconds per prompt. Uncheck for untimed play.','timer',state.seconds!==0);
  const [consentLabel,creatorConsent]=check('This is an unlisted quiz intended for friends. I have not included sensitive or private information.','creator-consent');creatorConsent.required=true;
  const [matchingLabel,creatorMatching]=check('Allow friends to opt into AI-assisted matching. Their guesses and my accepted answer candidates may be processed by the AI service. Never include sensitive information.','creator-matching',state.allowAiMatching);creatorMatching.addEventListener('change',()=>state.allowAiMatching=creatorMatching.checked);
  title.addEventListener('input',()=>state.title=title.value);creator.addEventListener('input',()=>state.creatorName=creator.value);timer.addEventListener('change',()=>state.seconds=timer.checked?25:0);
  const basics=el('div',{class:'panel wizard-panel'},text('h3','1. The essentials'),el('div',{class:'form-grid'},field('Quiz title',title),field('Creator nickname',creator)),timerLabel,matchingLabel,consentLabel,text('p','Your quiz is unlisted, not password-protected. Anyone with its play link can see the prompts and play. Avoid private addresses, credentials, medical details or anything sensitive. Quiz links expire 30 days after creation; expired data may remain until cleanup runs.','fine-print'));
  const topic=el('input',{id:'topic',type:'text',maxlength:60,placeholder:'e.g. hobbies, travel, college life'});
  const [suggestOpt,suggestAi]=check('Use optional AI for generic question ideas; do not enter names or personal information.','suggest-ai');
  const suggestionError=msgBox(), suggestionList=el('div',{class:'suggestions'});
  const suggestButton=btn('Get ideas','btn-ghost',async()=>{
    suggestButton.disabled=true;feedback(suggestionError);suggestionList.replaceChildren();
    try{
      const res=await api('/api/suggestions',{method:'POST',body:{topic:topic.value.trim()||'general',allowAi:suggestAi.checked}});
      if(!Array.isArray(res.prompts)||!res.prompts.length)throw new ApiError('No question ideas were returned. Please write your own.');
      suggestionList.append(text('p',res.source==='ai'?'AI ideas · double-check every prompt':'Template ideas · customize them for your friends','fine-print'));
      for(const prompt of res.prompts.slice(0,7)){
        if(typeof prompt!=='string')continue;
        const add=btn('Add','btn-small',()=>{if(promptFromSuggestion(state,prompt.slice(0,160))){add.disabled=true;add.textContent='Added';renderQuestions();feedback(suggestionError,'Question added.',true);}else feedback(suggestionError,'All seven slots are filled. Edit or remove a question first.');});
        suggestionList.append(el('div',{class:'suggestion'},text('span',prompt),add));
      }
    }catch(err){feedback(suggestionError,errorText(err));}finally{suggestButton.disabled=false;}
  });
  const assistant=el('div',{class:'panel assist wizard-panel'},el('div',{},text('span','OPTIONAL HELP','eyebrow'),text('h3','Need a few question ideas?'),text('p','AI suggests generic prompts, not personal facts it cannot know. For a travel question, consider cities, trails or cafés you actually visited; for hobbies, consider activities or interests you genuinely enjoy. You supply and approve the answers and rarity tiers.','fine-print')),el('label',{for:'topic',class:'label'},'Theme or topic'),el('div',{class:'row'},topic,suggestButton),suggestOpt,suggestionError,suggestionList);
  const questionArea=el('div',{class:'stack'});
  const addQuestion=btn('+ Add question','btn-ghost',()=>{if(state.questions.length<MAX_QUESTIONS){state.questions.push(placeholderQuestion());renderQuestions();questionArea.lastElementChild?.querySelector('input')?.focus();}});
  const submit=btn(editing?'Save changes':'Publish unlisted quiz →','btn-primary',null,{type:'submit'});
  const count=text('span','','pill');
  function renderQuestions(){
    questionArea.replaceChildren();count.textContent=`${state.questions.length} / ${MAX_QUESTIONS}`;addQuestion.disabled=state.questions.length>=MAX_QUESTIONS;
    state.questions.forEach((q,qi)=>{
      const block=el('article',{class:'panel question-block'});
      const removeQ=btn('Remove','btn-ghost btn-small',()=>{if(state.questions.length>MIN_QUESTIONS){state.questions.splice(qi,1);renderQuestions();}},{disabled:state.questions.length<=MIN_QUESTIONS,'aria-label':`Remove question ${qi+1}`});
      block.append(el('div',{class:'question-head'},el('div',{class:'question-number'},text('span',String(qi+1).padStart(2,'0'),'question-index'),text('h3',`Question ${qi+1}`)),removeQ));
      const prompt=el('input',{id:`q-${qi}-prompt`,type:'text',maxlength:160,required:true,value:q.prompt,placeholder:'Name a place I’ve traveled to…'});prompt.addEventListener('input',()=>q.prompt=prompt.value);block.append(field('Open-ended prompt',prompt));
      const answerContainer=el('div',{class:'answers'});
      q.answers.forEach((a,ai)=>{
        const prefix=`q-${qi}-a-${ai}`;
        const answer=el('input',{id:prefix,type:'text',required:true,maxlength:80,value:a.text,placeholder:ai===0?'A common answer':'An obscure answer'});answer.addEventListener('input',()=>a.text=answer.value);
        const sel=el('select',{id:`${prefix}-tier`},...tiers.map(([points,label])=>el('option',{value:points},`${points} · ${label}`)));sel.value=String(a.points);sel.addEventListener('change',()=>a.points=Number(sel.value));
        const aliases=el('input',{id:`${prefix}-aliases`,type:'text',maxlength:647,value:a.aliases.join(', '),placeholder:'Alternate spellings, comma-separated'});aliases.addEventListener('input',()=>a.aliases=aliases.value.split(',').map(s=>s.trim()).filter(Boolean));
        const remove=el('button',{type:'button',class:'remove-answer',disabled:q.answers.length<=1,'aria-label':`Remove answer ${ai+1} from question ${qi+1}`,onClick:()=>{if(q.answers.length>1){q.answers.splice(ai,1);renderQuestions();}}},'×');
        answerContainer.append(el('div',{class:'answer-row'},el('div',{class:'answer-grid'},field(`Accepted answer ${ai+1}`,answer),field('Rarity points',sel,'tier-field'),remove),field('Aliases (optional)',aliases)));
      });
      const addAnswer=btn('+ Add answer','btn-small btn-ghost',()=>{if(q.answers.length<MAX_ANSWERS){q.answers.push({text:'',aliases:[],points:30});renderQuestions();document.getElementById(`q-${qi}-a-${q.answers.length-1}`)?.focus();}},{disabled:q.answers.length>=MAX_ANSWERS});
      block.append(el('div',{},text('h3','Accepted answers'),text('p','Assign points yourself: common answers earn less, deep cuts earn more.','fine-print')),answerContainer,el('div',{class:'row'},addAnswer));questionArea.append(block);
    });
  }
  renderQuestions();
  form.append(basics,assistant,el('div',{class:'row'},text('h3','2. Choose the answers'),count),el('div',{class:'tier-hints'},...tiers.map(([p,l])=>text('span',`${p} ${l}`))),questionArea,addQuestion,topError,el('div',{class:'submit-block'},text('p','A separate private edit link lets you modify or revoke your quiz. Save it somewhere safe.','fine-print'),submit));
  form.addEventListener('submit',async event=>{
    event.preventDefault();const startedRoute=routeVersion;feedback(topError);
    const payload={title:state.title.trim(),creatorName:state.creatorName.trim(),seconds:state.seconds,allowAiMatching:state.allowAiMatching,questions:state.questions.map(q=>({prompt:q.prompt.trim(),answers:q.answers.map(a=>({text:a.text.trim(),aliases:a.aliases.map(s=>s.trim()).filter(Boolean),points:a.points}))}))};
    if(!payload.title||!payload.creatorName||payload.questions.some(q=>!q.prompt||q.answers.some(a=>!a.text))){feedback(topError,'Please fill every title, prompt, and accepted answer.');return;}
    if(payload.questions.some(q=>q.answers.some(a=>a.aliases.length>8||a.aliases.some(alias=>alias.length>80)))){feedback(topError,'Each answer may have up to 8 aliases, 80 characters each.');return;}
    submit.disabled=true;submit.textContent=editing?'Saving…':'Creating…';
    try{
      const result=await api(editing?endpoint(editing.id):'/api/quizzes',{method:editing?'PUT':'POST',body:payload,token:editing?.token});
      if(startedRoute!==routeVersion)return;
      const id=result.id||editing?.id, token=result.editToken||editing?.token;
      if(!id||!token)throw new ApiError('The server did not return a complete quiz link.');
      history.replaceState(null,'',linkFor(id,token));createdView(id,token,payload.title,editing?'Quiz updated.':'Your quiz is ready.');window.scrollTo(0,0);
    }catch(err){feedback(topError,errorText(err));submit.disabled=false;submit.textContent=editing?'Save changes':'Publish unlisted quiz →';}
  });
  if(editing){
    const revokeError=msgBox();
    view.append(el('section',{class:'panel danger-zone wizard-panel'},text('h3','Revoke access'),text('p','This takes the play link offline. People with the old link won’t be able to open it.','fine-print'),btn('Revoke this quiz','btn-danger',async e=>{
      if(!window.confirm('Revoke this quiz? Its shared link will no longer work.'))return;
      const startedRoute=routeVersion,revokeButton=e.currentTarget;revokeButton.disabled=true;try{await api(endpoint(editing.id),{method:'DELETE',token:editing.token});if(startedRoute!==routeVersion)return;history.replaceState(null,'',linkFor(null));page(el('section',{class:'narrow panel wizard-panel'},text('span','REVOKED','eyebrow'),text('h2','Quiz revoked.'),text('p','Its shared play link is no longer active.'),el('a',{href:'?',class:'btn btn-primary'},'Make a new quiz')));}catch(err){feedback(revokeError,errorText(err));revokeButton.disabled=false;}
    }),revokeError));
  }
  page(...(editing?[]:homeHero()),view);
}
function copyControl(url,label,secret=false){
  const copyStatus=msgBox(); const input=el('input',{type:'text',value:url.toString(),readonly:'', 'aria-label':label,spellcheck:'false'});
  const button=btn('Copy','btn-small',async()=>{try{if(!navigator.clipboard?.writeText)throw new Error();await navigator.clipboard.writeText(input.value);feedback(copyStatus,'Link copied.',true);}catch{input.focus();input.select();feedback(copyStatus,'Select the link and copy it manually.',true);}});
  return el('div',{class:`link-box${secret?' secret-box':''}`},text('strong',label),el('div',{class:'row'},input,button),copyStatus);
}
function createdView(id,token,title,message){
  const playUrl=linkFor(id),editUrl=linkFor(id,token);
  const share=btn('Share quiz','btn-primary',async()=>{if(navigator.share){try{await navigator.share({title,text:'How well do you know me?',url:playUrl.toString()});}catch{}}else{try{await navigator.clipboard.writeText(playUrl.toString());share.textContent='Link copied';}catch{document.querySelector('input[aria-label="Friends’ play link"]')?.select();}}});
  page(el('section',{class:'narrow panel wizard-panel'},el('div',{class:'title-box'},text('span','READY TO SHARE','eyebrow'),text('h1',message),text('h3',title),text('p','Send the play link to friends. Keep the private edit link for yourself. Links expire 30 days after creation; expired data may remain until cleanup runs.','muted')),copyControl(playUrl,'Friends’ play link'),el('div',{class:'row'},share,el('a',{href:playUrl.toString(),class:'btn btn-ghost'},'Open quiz',el('span',{'aria-hidden':'true'},'>'))),copyControl(editUrl,'Private edit link · do not share',true),text('p','Anyone who obtains the edit link can edit or revoke this quiz. Save it in your password manager or another private place; it cannot be recovered here.','fine-print'),btn('Continue editing','btn-ghost',()=>route())));
}
function startView(quiz){
  const nickname=el('input',{id:'player-nick',type:'text',maxlength:30,required:true,value:'',placeholder:'A nickname'});
  const [aiLabel,allowAi]=check('Allow optional AI matching of unusual aliases. Don’t enter personal or sensitive details beyond the game’s intended answers.','play-ai');
  const status=msgBox();const start=btn('Begin quiz →','btn-primary',null,{type:'submit'});
  const form=el('form',{class:'stack'},field('Your nickname (visible on the leaderboard)',nickname),quiz.allowAiMatching ? aiLabel : text('p','The creator has left AI matching off. Only approved answers and local alias matching are used.','fine-print'), start,status);
  form.addEventListener('submit',async e=>{e.preventDefault();const startedRoute=routeVersion;feedback(status);if(!nickname.value.trim()){feedback(status,'Choose a nickname.');return;}start.disabled=true;start.textContent='Starting…';try{const play=await api(endpoint(quiz.id,'/plays'),{method:'POST',body:{nickname:nickname.value.trim()}});
      if(startedRoute!==routeVersion)return;
      const snapshot=play;
      if(!Number.isInteger(snapshot.questionCount)||snapshot.questionCount<MIN_QUESTIONS||snapshot.questionCount>MAX_QUESTIONS||typeof snapshot.title!=='string'||!snapshot.title||![0,25].includes(snapshot.seconds)||snapshot.version==null||!Number.isInteger(snapshot.maxPoints)||snapshot.maxPoints<snapshot.questionCount*10||snapshot.maxPoints>snapshot.questionCount*100||play.index!==0||typeof play.prompt!=='string')throw new ApiError('This attempt is missing updated quiz metadata. Reload the quiz before starting again.');
      const playQuiz={id:quiz.id,title:snapshot.title,seconds:snapshot.seconds,questionCount:snapshot.questionCount,maxPoints:snapshot.maxPoints,version:snapshot.version};
      playView(playQuiz,{...play,total:0,allowAi:quiz.allowAiMatching===true && snapshot.allowAiMatching!==false && allowAi.checked,nickname:nickname.value.trim(),previous:null});}catch(err){feedback(status,errorText(err));start.disabled=false;start.textContent='Begin quiz →';}});
  const details=el('div',{class:'quiz-info'},text('span',`${quiz.questionCount??quiz.questions.length} questions`,'pill'),text('span',quiz.seconds===0?'Untimed':`${quiz.seconds}s per question`,'pill'),text('span','Type your answers','pill'));
  page(el('section',{class:'narrow panel wizard-panel start-card'},el('div',{class:'title-box'},text('span',`A QUIZ BY ${quiz.creatorName||'A FRIEND'}`,'eyebrow'),text('h1',quiz.title),text('p','Go beyond the obvious. Type a correct answer; the more obscure it is, the more points the creator assigned it.','muted'),details),form,leaderboardPanel(quiz.id)));
}
function playView(quiz,play){
  const n=quiz.questionCount;
  if(!Number.isInteger(play.index)||play.index<0||play.index>=n||typeof play.prompt!=='string'){showError('This attempt is out of sync. Return to the quiz and start a new attempt.');return;}
  const index=play.index;
  let pending=false, uncertain=false, expired=false;
  const status=msgBox(), answer=el('input',{id:'guess',type:'text',maxlength:100,autocomplete:'off',placeholder:'Type your answer…','aria-label':'Your answer'}), submit=btn('Lock in →','btn-primary',null,{type:'submit'}), skip=btn('Skip','btn-ghost',()=>post(''));
  const timerText=text('span',play.deadline===null?'Untimed':'25s','clock');
  const progress=el('div',{class:'progress-track',role:'progressbar','aria-valuemin':'0','aria-valuemax':n,'aria-valuenow':index+1,'aria-label':'Quiz progress'},el('div',{class:'progress-fill',style:`width:${Math.min(100,(index+1)/n*100)}%`}));
  const previous=play.previous ? el('section',{class:`tier-result${play.previous.points===0?' zero':''}`,role:'status'},text('h3',play.previous.points===0?'No match this time':`${tierLabel[play.previous.points]||'Correct'} · +${play.previous.points}`),text('p',play.previous.matched?`Matched: ${play.previous.matched}`:'Try a different angle on the next question.')) : null;
  const form=el('form',{class:'answer-form'},answer,el('div',{class:'row'},submit,skip),status);
  form.addEventListener('submit',e=>{e.preventDefault();if(answer.value.trim()||expired)post(answer.value.trim());else feedback(status,'Type an answer or press Skip.');});
  async function post(value){
    if(pending||uncertain)return;const startedRoute=routeVersion;pending=true;submit.disabled=true;skip.disabled=true;answer.disabled=true;feedback(status);submit.textContent='Checking…';
    try{
      const result=await api(endpoint(quiz.id,`/plays/${encodeURIComponent(play.playId)}/answers`),{method:'POST',body:{playToken:play.playToken,index,answer:value,allowAi:play.allowAi===true}});
      if(startedRoute!==routeVersion)return;
      clearInterval(clock);clock=null;
      const nextPlay={...play,total:result.total,previous:{points:result.points,matched:result.matched}};
      if(result.complete===true){resultView(quiz,nextPlay);return;}
      if(!result.next||result.next.index!==index+1||result.next.index>=n||typeof result.next.prompt!=='string')throw new ApiError('This attempt is out of sync. Return to the quiz and start over.',409);
      playView(quiz,{...nextPlay,...result.next});
    }catch(err){
      if(startedRoute!==routeVersion)return;
      // A network/5xx error may follow a committed answer; never automatically resubmit.
      if(!(err instanceof ApiError)||err.status>=500){clearInterval(clock);clock=null;uncertain=true;feedback(status,'The answer may have been received, but the response was lost. To avoid double-counting, return to the quiz and start a new attempt.');form.append(btn('Return to quiz','btn-ghost',()=>go(linkFor(quiz.id))));return;}
      if(expired||err.status===409||err.status===410){clearInterval(clock);clock=null;uncertain=true;feedback(status,err.status===409?'An answer may already be processing or this attempt is out of sync. It won’t be sent again; return to the quiz to start a new attempt.':errorText(err));form.append(btn('Return to quiz','btn-ghost',()=>go(linkFor(quiz.id))));return;}
      feedback(status,errorText(err));
      pending=false;submit.disabled=false;skip.disabled=false;answer.disabled=false;submit.textContent='Lock in →';
    }
  }
  page(el('section',{class:'narrow stack'},el('div',{class:'panel wizard-panel'},el('div',{class:'play-status'},text('span',`Question ${index+1} of ${n}`),el('strong',{},`${play.total} pts`)),progress,el('div',{class:'row'},timerText,text('span','Rarity earns points','fine-print')),text('h2',play.prompt,'prompt'),form),previous));
  if(play.deadline!==null&&Number.isFinite(play.deadline)){
    const tick=()=>{const seconds=Math.max(0,Math.ceil((play.deadline-Date.now())/1000));timerText.textContent=`${seconds}s left`;timerText.classList.toggle('urgent',seconds<=5);if(seconds===0&&!expired){expired=true;clearInterval(clock);clock=null;post('');}};clock=setInterval(tick,200);tick();
  }else timerText.textContent='Untimed';
  if(!pending)answer.focus();
}
function leaderboardPanel(id){ const list=el('ol',{class:'leaderboard'});const status=text('p','Loading scores…','fine-print'); const panel=el('section',{class:'panel wizard-panel'},text('h3','Leaderboard'),status,list); api(endpoint(id,'/leaderboard')).then(data=>{if(!Array.isArray(data.scores))throw new Error();if(!data.scores.length){status.textContent='No completed plays yet. Be the first!';return;}status.textContent='Completed attempts';data.scores.slice(0,20).forEach((s,i)=>{list.append(el('li',{},text('span',`#${i+1}`,'rank'),text('span',String(s.nickname??'Guest'),'nick'),text('span',`${Number(s.total)||0} pts`,'score')));});}).catch(()=>status.textContent='Leaderboard unavailable right now.');return panel;}
function resultView(quiz,play){
  const total=Number(play.total)||0;
  const maximum=quiz.maxPoints;
  const summary=`I scored ${total}/${maximum} in ${quiz.title} on Deep Cut!`;
  const share=btn('Share score','btn-primary',async()=>{try{if(navigator.share)await navigator.share({title:quiz.title,text:summary,url:linkFor(quiz.id).toString()});else{await navigator.clipboard.writeText(`${summary}\n${linkFor(quiz.id)}`);share.textContent='Score copied';}}catch{share.textContent='Copy your score and link manually';}});
  page(el('section',{class:'narrow stack'},el('div',{class:'panel wizard-panel'},text('span','YOU MADE IT','eyebrow'),text('h1','That’s a deep cut.'),el('div',{class:'result-number'},total,el('small',{},` / ${maximum} pts`)),text('p',`${play.nickname}, you finished ${quiz.title}.`,'muted'),play.previous?text('p',play.previous.points?`Last answer: +${play.previous.points} points${play.previous.matched?` · ${play.previous.matched}`:''}`:'Last answer: no match.','fine-print'):null,el('div',{class:'row'},share,el('a',{class:'btn btn-ghost',href:'?'},'Make your own quiz'))),leaderboardPanel(quiz.id)));
}
function expiredOwnerView(data,id,token){
  const status=msgBox();let pending=false;
  const remove=btn('Delete expired quiz','btn-danger',async()=>{
    if(pending||!window.confirm('Permanently delete this expired quiz and its stored results?'))return;
    const startedRoute=routeVersion;pending=true;remove.disabled=true;feedback(status);
    try{
      await api(endpoint(id),{method:'DELETE',token});if(startedRoute!==routeVersion)return;
      history.replaceState(null,'',linkFor(null));page(el('section',{class:'narrow panel wizard-panel'},text('span','DELETED','eyebrow'),text('h2','Quiz deleted.'),text('p','The expired quiz and its stored results have been removed.'),el('a',{href:'?',class:'btn btn-primary'},'Make a new quiz')));
    }catch(err){if(startedRoute!==routeVersion)return;feedback(status,errorText(err));pending=false;remove.disabled=false;}
  });
  page(el('section',{class:'narrow panel wizard-panel'},el('div',{class:'title-box'},text('span','LINK EXPIRED','eyebrow'),text('h1','This quiz has expired.'),typeof data.title==='string'&&data.title?text('h3',data.title):null,text('p','The play link is no longer active and this quiz cannot be edited. If the stored quiz still exists, you can request permanent deletion below.','muted')),remove,status,el('a',{href:'?',class:'btn btn-ghost'},'Make a new quiz')));
}
async function route(){
  const version=++routeVersion;clearInterval(clock);clock=null;
  const id=new URL(location.href).searchParams.get('q');const token=new URLSearchParams(location.hash.slice(1)).get('edit');
  if(!id){builderView();return;}
  page(el('div',{class:'loading'},token?'Opening private editor…':'Loading quiz…'));
  try{
    const data=await api(endpoint(id,token?'/edit':''),{token:token||undefined});
    if(version!==routeVersion)return;
    if(token&&data.expired===true){expiredOwnerView(data,id,token);return;}
    const quiz={...data,id:data.id||id};if(!Array.isArray(quiz.questions)||!quiz.title)throw new ApiError('This quiz record is incomplete.');
    if(token)builderView(quiz,{id,token});else startView(quiz);
  }catch(err){if(version===routeVersion)showError(errorText(err));}
}
window.addEventListener('popstate',route);
route();
