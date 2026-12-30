import {passkeyCeremony} from '/scan-passkey.js';
const root=document.querySelector('#login'),login=location.hash.slice(1),escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,busy=false,error='';
async function call(path,body={}){const response=await fetch('/api/scan/login/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,...body})}),answer=await response.json();if(!response.ok)throw Error(answer.error);return answer;}
function render(){
 const tv='the TV named <strong>'+escape(state?.desk)+'</strong>';
 root.innerHTML=!state?'<h1>Log in to Ploverbox TV</h1>':state.done?`<h1>Logged in</h1><p>Look at ${tv}. You can close this page.</p>`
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
