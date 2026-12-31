// The company's own pages: the sign with the demo's buttons, the ordinary form, and the page of a guest who is checked in.
const $=selector=>document.querySelector(selector),all=selector=>document.querySelectorAll(selector);
const call=async(path,body={})=>{const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),given=await response.json();if(!response.ok)throw Error(given.error);return given;};
const add=(parent,tag,text,name)=>{const part=document.createElement(tag);if(text!==undefined)part.textContent=text;if(name)part.className=name;parent.append(part);return part;};
let state=null,busy=false;
const problemOf=place=>(place?.querySelector(':scope > .problem')??$('.problem'));
function say(place,error){for(const each of all('.problem'))each.hidden=true;const shown=problemOf(place);if(!error||!shown)return;shown.textContent=error.name==='NotAllowedError'?'No passkey was used.':error.message;shown.hidden=false;}
function show(next){
 const before=state;state=next;for(const id of before?.passkeys??[])if(!next.passkeys.includes(id))void gone(id);
 const some=next.passkeys.length>0;for(const each of all('[data-passkey]'))each.textContent=some?'created':'none';for(const each of all('[data-login]'))each.textContent=next.login??'none';
 const join=$('[data-join]');if(join)join.hidden=!!next.login;const who=$('.who');if(who)who.hidden=!next.login;const login=$('.log-in');if(login)login.hidden=!!next.login;
 for(const button of all('[data-action=create]'))button.disabled=busy||some;for(const button of all('[data-action=remove]'))button.disabled=busy||!some;
}
async function work(place,job){if(busy)return;busy=true;for(const button of all('button'))button.disabled=true;say(place);try{const next=await job();if(next)show(next);}catch(error){say(place,error);}busy=false;for(const button of all('button'))button.disabled=false;if(state)show(state);}
// The browser's password manager hears in the standard way that the site deleted a passkey.
async function gone(credentialId){
 // An answer that was late may not know the passkey yet: ask once more before a password manager drops it.
 try{if((await call('state')).passkeys.includes(credentialId))return;await window.PublicKeyCredential?.signalUnknownCredential?.({rpId:location.hostname,credentialId});}catch{/* It keeps a passkey that no longer works. */}
}
// The browser's quiet way first: a password manager may save it with no question, right after this click.
async function made(ceremony,options){
 let quiet=false;try{quiet=(await window.PublicKeyCredential?.getClientCapabilities?.())?.conditionalCreate===true;}catch{/* An older browser. */}
 // Some browsers never answer it when there is nobody to save it.
 if(quiet){const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),3000);try{return await ceremony('register',options,{mediation:'conditional',signal:stop.signal});}catch{/* It asks. */}finally{clearTimeout(timer);}}
 return ceremony('register',options);
}
const actions={
 async create(){const {passkeyCeremony}=await import('/passkey.js'),{requestId,options}=await call('passkey/options');return call('passkey/verify',{requestId,response:await made(passkeyCeremony,options)});},
 remove:()=>call('passkey/delete'),logout:()=>call('logout'),
 async 'log-in'(){const {passkeyCeremony}=await import('/passkey.js'),{requestId,options}=await call('passkey/login-options');return call('passkey/login',{requestId,response:await passkeyCeremony('login',options)});},
};
document.addEventListener('click',event=>{const button=event.target.closest('[data-action]'),job=actions[button?.dataset.action];if(job)void work(button.closest('form,section,aside'),job);});
const values=form=>{const body={};for(const [name,value] of new FormData(form)){const [item,key]=name.split('.');if(key)(body[item]??={})[key]=value;else body[item]=value;}return body;};
const onSubmit=(form,job)=>form?.addEventListener('submit',event=>{event.preventDefault();const body=values(form);void work(form,()=>job(body));});
onSubmit($('#check-in'),async body=>{await call('check-in',body);location.assign('/checked-in/');});
onSubmit($('#log-in'),body=>call('login',body));
const join=$('#join');onSubmit(join,async body=>{await call('join',body);location.assign('/');});
if(join){
 const random=(count,from)=>Array.from(crypto.getRandomValues(new Uint32Array(count)),value=>from[value%from.length]).join('');
 join.username.value='guest-'+random(6,'0123456789');join.password.value=[1,2,3,4].map(()=>random(5,'abcdefghjkmnpqrstuvwxyz23456789')).join('-');
}
const place=$('#stay');
function showStay(stay,message){
 place.replaceChildren();
 if(!stay){add(place,'h1',message??'You’re not checked in here.');add(place,'a','Check in','button').href='/check-in/';return;}
 add(place,'h1','Thanks, you’re checked in.');const room=add(place,'div',undefined,'room');add(room,'strong',stay.title);add(room,'div',stay.about);
 const facts=add(room,'dl');for(const [name,value] of stay.facts){const part=add(facts,'div');add(part,'dt',name);add(part,'dd',value);}
 if(stay.passkeyMade)add(place,'p','Next time you won’t need your password.');
 add(place,'h2','Your information');const list=add(place,'dl',undefined,'info');for(const {label,value} of stay.info){const row=add(list,'div');add(row,'dt',label);add(row,'dd',value);}
 add(place,'button','Delete my information','plain').addEventListener('click',async()=>{try{await call('delete');showStay(null,'Your information is deleted.');}catch{showStay(null);}});
}
if(place){
 // The code in the address works once. It leaves the address before anything else happens.
 const code=location.hash.slice(1);if(code)history.replaceState(null,'',location.pathname);
 try{showStay((code?await call('arrive',{code}):await call('state')).stay);}catch(error){showStay(null,error.message);}
}else if($('[data-passkey]')){
 const refresh=async()=>{if(busy||document.visibilityState!=='visible')return;try{const next=await call('state');if(!busy)show(next);}catch(error){if(!state)say(null,error);}};
 await refresh();
 // A phone that scans this sign may make the passkey.
 if($('.sign')){setInterval(refresh,5000);document.addEventListener('visibilitychange',refresh);}
}
