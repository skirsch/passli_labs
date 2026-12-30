import {passkeyCeremony} from '/scan-passkey.js';
// For a phone that can't log in inside the Passli app.
const root=document.querySelector('#login'),login=location.hash.slice(1),escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,busy=false,error='';
async function call(path,body={}){const response=await fetch('/api/scan/login/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,...body})}),answer=await response.json();if(!response.ok)throw Error(answer.error);return answer;}
function render(){
 root.innerHTML=state?.done?'<h1>Logged in</h1>':'<h1>Log in to TV Demo using your passkey?</h1>'+(state?'<button>Log in</button>':'');
 if(error)root.insertAdjacentHTML('beforeend',`<p role="alert" class="error">${escape(error)}</p>`);
 for(const button of root.querySelectorAll('button'))button.disabled=busy;
}
root.addEventListener('click',async event=>{
 if(!event.target.closest('button')||busy)return;busy=true;error='';render();
 try{const {requestId,options}=await call('options');state=await call('verify',{requestId,response:await passkeyCeremony('login',options)});}
 catch(caught){error=caught.name==='NotAllowedError'?'No passkey was used. Try again.':caught.message;}finally{busy=false;render();}
});
try{state=await call('state');}catch(caught){error=caught.message;}
render();
