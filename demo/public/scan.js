const root=document.querySelector('#screen'),office=document.querySelector('#office'),kind=root.dataset.demo;
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,timer,error='',busy=false;
const hotel=kind==='hotel',tv=kind==='tv',time=value=>new Date(value).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const api=path=>'/api/scan/'+path+'?demo='+kind;
const inHand=matchMedia('(pointer:coarse)').matches;
const preview='<p class="quiet">Local preview: a phone cannot answer this code.</p>';
function qr(alt){return `${inHand&&state.mode==='real'?`<a class="in-app" href="${escape(state.app)}">Open in Passli on this phone</a>`:''}<div class="tv-qr"><img src="${escape(state.qr)}" width="300" height="300" alt="${alt}"></div>${tv?`<p>Scan with your phone’s camera.</p>${state.mode==='real'?'':preview}`:`<p class="quiet">Scan it with your phone’s camera. It opens in the Passli app. The code changes every minute.</p><p class="quiet">${state.kind==='hotel'?'No Passli on your phone? Check in at the desk.':'This demo needs the Passli app on your phone.'}</p>${state.mode==='real'?'':preview}`}`;}
// The two bank demos. A wire can also be signed in this browser, when the Passli extension is there.
let extension=false,asked=null,note='';
window.addEventListener('passli:ready',event=>{try{const ready=JSON.parse(event.detail);extension=ready?.v===2&&Array.isArray(ready.ops)&&ready.ops.includes('personal');if(state)render();}catch{}});
const refusals={not_available:'Passli did not find your personal signature. Check that you are logged in to Passli in this browser, or scan the code.',refused:'The signature was cancelled or refused.',expired:'This took too long. Try again.'};
window.addEventListener('passli:result',async event=>{
 let reply;try{reply=JSON.parse(event.detail);}catch{return;}if(!asked||reply?.id!==asked.page)return;
 const {id}=asked;clearTimeout(asked.timer);asked=null;note='';if(!reply.result){error=refusals[reply.error]||'Passli did not sign. Try again, or scan the code.';render();return;}
 await post('signed',{id,result:reply.result});
});
async function signHere(){
 if(asked||busy)return;clearTimeout(later);error='';const typed=document.querySelector('#amount')?.value;if(!sameAmount(typed)&&!await post('restart',{amount:typed}))return;
 try{const response=await fetch(api('ask'),{method:'POST',headers:{'Content-Type':'application/json','X-Demo-CSRF':state.csrf},body:'{}'}),answer=await response.json();if(!response.ok)throw Error(answer.error);
  const page=crypto.randomUUID();asked={id:answer.id,page,timer:setTimeout(()=>{asked=null;note='';error='No answer from Passli. Try again, or scan the code.';render();},300000)};note='Approve it in the Passli window.';render();window.dispatchEvent(new CustomEvent('passli:sign',{detail:JSON.stringify({id:page,request:answer.request})}));
 }catch(caught){error=caught.message;render();}
}
const signedBy=signed=>signed.agent?'Signed by the customer’s AI agent, at Level '+signed.level:'Signed at Level '+signed.level+(signed.level===3?', with Face ID':'');
const signedPart=signed=>`<p class="checked">Checked: ${escape(signedBy(signed))}, at ${escape(time(signed.signedAt))}.</p><p class="quiet">Key of the signature: ${escape(signed.key)}. A real bank compares it with the key that the customer registered.</p>`;
const sameAmount=value=>/^\d+(\.\d*)?$/.test(value??'')&&Number(value)===Number(state.amount);
const levelOf=amount=>Number(amount)<1000?1:3;
function bank(again){
 if(kind==='schwab')return state.state==='done'?`<h1>You both know who is there</h1><p>The agent said the code on your phone, and you confirmed that it is you.</p>${again('Start again')}`
  :state.state==='opened'?`<h1>Look at your phone</h1><p>Does the agent say the code that your phone shows? Then approve with Face ID. If not, decline and hang up.</p>${again('Start again')}`
  :`<h1>Is this call real?</h1><p>You are on the phone with somebody who says that they are from the bank. Scan this code.</p>${qr('QR code to check the call with Passli')}`;
 if(state.state==='done')return `<h1>Wire approved</h1><p class="amount">${escape(state.wire.amount)}</p><p>To <strong>OpenAI</strong>. The bank asked for Level ${state.wire.level}${state.wire.level<3?' or higher':''}.</p>${signedPart(state.signed)}<p class="quiet">Demonstration only. No money moved.</p>${again('New wire')}`;
 if(state.state==='opened')return `<h1>Look at your phone</h1><p>Your phone has the wire. Approve it there with Face ID.</p>${again('Start again')}`;
 return `<h1>Wire funds</h1><label for="amount">Amount (USD)</label><input id="amount" inputmode="decimal" autocomplete="off" value="${escape(state.amount)}"><div class="details"><span>Recipient</span><strong>OpenAI</strong><span>Routing number (fictional)</span><strong>000000000</strong><span>Account number (fictional)</span><strong>000123456789</strong><span>Approval level</span><strong id="level">Level ${levelOf(state.amount)}</strong></div>${extension&&state.mode==='real'?`<button data-action="sign">Approve with Passli</button><p class="quiet">Below $1,000 the bank asks for Level 1. From $1,000 it asks for Level 3: Face ID on your phone, or an AI agent that you gave Level 3. Your Passli settings may ask for more.</p><p>Or scan with your phone, always at Level 3:</p>`:'<p>Approve with your phone. That is always Level 3, with Face ID.</p>'}${qr('QR code to approve the wire with Passli')}`;
}
function render(){
 clearTimeout(timer);
 // A code that turns must not take the amount away while it is typed.
 const field=document.querySelector('#amount'),typing=field&&document.activeElement===field?[field.value,field.selectionStart]:null;
 const again=label=>`<button class="secondary" data-action="restart">${label}</button>`;
 if(kind==='schwab'||kind==='wire')root.innerHTML=bank(again);
 else if(state.state==='done')root.innerHTML=hotel?`<h1>Checked in, room ${escape(state.room)}</h1><p>Welcome, ${escape(state.firstName)}. Take your key below.</p>${again('Start again and delete my information')}`
  :`<h1>Logged in</h1><div class="preview-shelf"><div class="poster">NORTH OF HERE</div><div class="poster">THE LAST ORBIT</div><div class="poster">DEEP WATER</div></div>${again('Log out')}`;
 else if(state.state==='opened')root.innerHTML=`<h1>Look at your phone</h1><p>${hotel?'Your phone has the request. Approve it there.':'Log in there.'}</p><p class="quiet">Not your phone? Start again.</p>${again('Start again')}`;
 else root.innerHTML=hotel?`<h1>Scan to check in</h1><dl class="stay"><div><dt>Reservation</dt><dd>QM-2041</dd></div><div><dt>Stay</dt><dd>Friday to Sunday, two nights</dd></div><div><dt>Screen</dt><dd>${escape(state.desk)}</dd></div></dl>${qr('QR code to check in with Passli')}`
  :`<h1>Scan to log in</h1>${qr('QR code to log in with Passli')}<p>Passkey: <strong>${state.passkey?'created':'none'}</strong></p><div class="passkeys"><button data-action="create" ${state.passkey?'data-off':''}>Create a passkey</button><button class="secondary" data-action="delete" ${state.passkey?'':'data-off'}>Delete the passkey</button></div>`;
 const now=document.querySelector('#amount');if(typing&&now){now.value=typing[0];now.focus();try{now.setSelectionRange(typing[1],typing[1]);}catch{}document.querySelector('#level').textContent='Level '+levelOf(typing[0]);}
 if(note)root.insertAdjacentHTML('beforeend',`<p role="status">${escape(note)}</p>`);
 if(state.message&&state.state==='waiting')root.insertAdjacentHTML('beforeend',`<p role="status">${escape(state.message)}</p>`);
 if(error)root.insertAdjacentHTML('beforeend',`<p role="alert" class="error">${escape(error)}</p>`);
 for(const button of root.querySelectorAll('button'))button.disabled=busy||'off' in button.dataset;
 if(state.turnsIn!==undefined)timer=setTimeout(()=>{if(document.visibilityState==='visible')void refresh();},state.turnsIn+200);
}
// The page's own passkey. The browser's password manager makes it, and hears here, in the standard way, that the site deleted it.
async function gone(credentialId){
 // An answer that was late may not know the passkey yet: ask once more before a password manager drops it.
 try{const response=await fetch(api('state'));if(!response.ok||(await response.json()).passkey===credentialId)return;}catch{return;}
 try{await window.PublicKeyCredential?.signalUnknownCredential?.({rpId:location.hostname,credentialId});}catch{/* It keeps a passkey that no longer works. */}}
// The browser's quiet way first: a password manager may save it with no question, right after this click.
// Where it doesn't, the browser asks as usual.
async function made(ceremony,options){
 let quiet=false;try{quiet=(await window.PublicKeyCredential?.getClientCapabilities?.())?.conditionalCreate===true;}catch{/* An older browser. */}
 // Some browsers never answer it when there is nobody to save it.
 if(quiet){const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),3000);try{return await ceremony('register',options,{mediation:'conditional',signal:stop.signal});}catch{/* It asks. */}finally{clearTimeout(timer);}}
 return ceremony('register',options);
}
async function create(){
 if(busy)return;busy=true;error='';render();let answer;
 const call=async(path,body)=>{const response=await fetch(api('passkey/'+path),{method:'POST',headers:{'Content-Type':'application/json','X-Demo-CSRF':state.csrf},body:JSON.stringify(body)}),given=await response.json();if(!response.ok)throw Error(given.error);return given;};
 try{const {passkeyCeremony}=await import('/scan-passkey.js'),{requestId,options}=await call('options',{});answer=await call('verify',{requestId,response:await made(passkeyCeremony,options)});}
 catch(caught){error=caught.name==='NotAllowedError'?'No passkey was created.':caught.message;}
 busy=false;if(answer)await show(answer);else render();
}
const rows=list=>`<dl class="stay">${list.map(([label,value])=>`<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>`;
const cardPart=(card,problem)=>`<h3>Card to bill</h3>${rows([['Card',card.brand+' ending '+card.last4],['Token',card.token],['Limit',card.limit.amount+' '+card.limit.currency+', until '+card.until],...card.billed.map(bill=>['Billed',bill.amount+' '+card.limit.currency+', '+bill.for])])}<p class="quiet">The hotel gets this token, not the card number. The token and the card processor are simulated: no card is billed.</p><p class="bill"><button type="button" data-bill="stay" ${card.billed.some(bill=>bill.for!=='Extras')?'disabled':''}>Bill the stay, $423.36</button><button type="button" data-bill="extras">Bill $250 for extras</button></p>${problem?`<p role="alert" class="problem">${escape(problem)}</p>`:''}`;
const idPart=id=>id.signed?`<h3>Government ID</h3>${rows([['Name',id.facts.name],['Over 21',id.facts.over_21?'Yes':'No'],['Valid until',id.facts.valid_until]])}<p class="checked">Signed by ${escape(id.issuer)}, checked.</p><p class="quiet">The ID and the state are made up. Only these facts were asked for.</p>`:`<h3>Government ID</h3>${rows([['License, as typed',id.typed]])}<p class="quiet">Not signed by an issuer. Nobody has confirmed it.</p>`;
async function renderOffice(problem=''){
 if(!office)return;
 if(kind==='schwab'){office.innerHTML=state.state==='done'?`<h3>Customer confirmed</h3>${signedPart(state.signed)}`:`<p>Read this code to the customer:</p><p class="code">${escape(state.code)}</p><p>${state.state==='opened'?'The customer has the request on the phone.':'Waiting for the customer to scan.'}</p>`;return;}
 if(state.state!=='done'){office.textContent=state.state==='opened'?'Waiting for the phone.':'Nothing received yet.';return;}
 const response=await fetch(api('office')),got=await response.json();if(!response.ok||!got.received)return;
 office.innerHTML=`<dl class="stay">${got.received.map(({label,value})=>`<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl><p class="quiet">As the guest typed it in Passli. Nobody has confirmed it.</p>${cardPart(got.card,problem)}${idPart(got.id)}<h3>${escape(got.terms.title)}</h3><p class="checked">Checked: a person signed exactly this text, at Level ${escape(got.terms.level)}, at ${escape(time(got.terms.signedAt))}.</p><details><summary>Signed text</summary><p class="terms">${escape(got.terms.text)}</p><p class="quiet">Key of the signature: ${escape(got.terms.key)}</p></details><p class="quiet">Will be deleted at ${escape(time(got.deletedAt))}.</p>`;
}
async function show(next){const before=state;state=next;if(before?.passkey&&before.passkey!==next.passkey)void gone(before.passkey);render();if(before?.state!==next.state||before?.code!==next.code)await renderOffice();if(before&&before.csrf!==next.csrf)listen();}
async function refresh(){try{const response=await fetch(api('state')),body=await response.json();if(!response.ok)throw Error(body.error);error='';await show(body);}catch(caught){error=caught.message;if(state)render();else root.textContent=error;timer=setTimeout(refresh,5000);}}
async function post(path,body){
 if(busy)return;busy=true;error='';render();
 try{const response=await fetch(api(path),{method:'POST',headers:{'Content-Type':'application/json','X-Demo-CSRF':state.csrf},body:JSON.stringify(body)}),answer=await response.json();if(!response.ok)throw Error(answer.error);busy=false;await show(answer);return true;}catch(caught){error=caught.message;}finally{busy=false;render();}
}
root.addEventListener('click',event=>{const action=event.target.closest('[data-action]')?.dataset.action;if(!action)return;if(action==='sign')void signHere();else if(action==='create')void create();else void post(action==='delete'?'passkey/delete':'restart',{});});
// A new amount is a new request, so the QR code changes with it.
let later;root.addEventListener('input',event=>{if(event.target.id!=='amount')return;const {value}=event.target;document.querySelector('#level').textContent='Level '+levelOf(value);clearTimeout(later);later=setTimeout(function change(){if(busy){later=setTimeout(change,200);return;}if(state.state==='waiting'&&!asked&&value.trim()&&!sameAmount(value))void post('restart',{amount:value});},600);});
// The head office bills the token. The demo's card processor says yes or no; no card is billed.
office?.addEventListener('click',async event=>{
 const what=event.target.closest('[data-bill]')?.dataset.bill;if(!what)return;event.target.disabled=true;
 const response=await fetch(api('bill'),{method:'POST',headers:{'Content-Type':'application/json','X-Demo-CSRF':state.csrf},body:JSON.stringify({what})}),answer=await response.json();await renderOffice(response.ok?'':answer.error);
});
let events;function listen(){events?.close();events=new EventSource(api('events'));events.onmessage=event=>{error='';void show(JSON.parse(event.data));};}
await refresh();listen();if(kind==='wire')window.dispatchEvent(new CustomEvent('passli:hello'));
window.addEventListener('pagehide',()=>events.close());window.addEventListener('pageshow',event=>{if(event.persisted)listen();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();});
