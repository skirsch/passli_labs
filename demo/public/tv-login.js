import {passkeyCeremony} from '/scan-passkey.js';
const root=document.querySelector('#login'),login=location.hash.slice(1),escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,busy=false,error='';
async function call(path,body={}){const response=await fetch('/api/scan/login/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,...body})}),answer=await response.json();if(!response.ok)throw Error(answer.error);return answer;}
function render(){
 const tv='the TV named <strong>'+escape(state?.desk)+'</strong>';
 root.innerHTML=!state?'<h1>Log in to Ploverbox TV</h1>':state.done?`<h1>Logged in</h1><p>Look at ${tv}. You can close this page.</p>`
  :state.wrong?'<h1>Wrong number</h1><p class="error">Somebody typed a wrong number on the TV. If it was not you, stop: somebody may be trying to get into your account. Nobody was logged in.</p><p>If it was you, scan the new QR code on the TV.</p>'
  :state.number?`<h1>Enter ${escape(state.number)} on the TV</h1><p>Type it on ${tv}, in front of you. Then it is logged in.</p><p class="error">Never give this number to anybody. Whoever has it gets into your account.</p>`
  :state.used?'<h1>The passkey was used</h1><p>Go on in the browser where you used it, or scan the QR code on the TV again.</p>'
  :`<h1>Log in to Ploverbox TV</h1><p>This logs in ${tv}. The TV chose this name itself. Go on only if you scanned the code on a TV in front of you.</p>${state.near?'':`<p class="error">${state.far?'That TV is on another internet connection than your phone. ':''}If somebody sent you this page or a QR code, stop: they would get into your account.</p>`}<button data-operation="login">Log in with passkey</button><button class="secondary" data-operation="register">Create an account</button><p class="quiet">The first time, create an account. Save its passkey in Passli.</p>`;
 if(error)root.insertAdjacentHTML('beforeend',`<p role="alert" class="error">${escape(error)}</p>`);
 for(const button of root.querySelectorAll('button'))button.disabled=busy;
}
root.addEventListener('click',async event=>{
 const operation=event.target.closest('[data-operation]')?.dataset.operation;if(!operation||busy)return;busy=true;error='';render();
 try{const {requestId,options}=await call('options',{operation});state=await call('verify',{requestId,response:await passkeyCeremony(operation,options)});}
 catch(caught){error=caught.name==='NotAllowedError'?'No passkey was used. Try again.':caught.message;}finally{busy=false;render();}
});
try{state=await call('state');}catch(caught){error=caught.message;}
render();
// While the number is shown, the page follows what happens on the TV.
setInterval(async()=>{if(!state?.number||busy)return;try{const next=await call('state');if(next.number!==state.number){state=next;render();}}catch(caught){if(caught instanceof TypeError)return;state=null;error=caught.message;render();}},2000);
