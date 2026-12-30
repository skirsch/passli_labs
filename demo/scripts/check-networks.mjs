// Does the demo tell networks apart? Plays the TV and the phone; no phone and no account needed.
//   node scripts/check-networks.mjs https://demo.passli.app            both here: must say "same"
//   node scripts/check-networks.mjs https://demo.passli.app --tv       here is the TV: prints a command
//   node scripts/check-networks.mjs https://demo.passli.app <ticket>   the phone, on another network: must say "different"
// Add --forge X-Real-IP (the name of the header that the web server sets) to the first: the TV then
// sends that header itself, with a wrong address, and it must still say "same".
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export async function checkNetworks(origin,{ticket,tvOnly=false,forge,headers={}}={}){
 const read=async(path,options)=>{const response=await fetch(origin+path,options),body=await response.json().catch(()=>({}));if(!response.ok)throw Error(path.replace(ticket||/$^/,'<ticket>')+' answered '+response.status+(body.error?': '+body.error:''));return body;};
 if(!ticket)ticket=new URL((await read('/api/scan/state?demo=tv',{headers:{...headers,...(forge?{[forge]:'203.0.113.77'}:{})}})).qr,origin).searchParams.get('ticket');
 if(tvOnly)return {ticket};
 const call=action=>read('/.well-known/passli-request/'+ticket+action,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({claim})}),claim=randomBytes(32).toString('base64url');
 await call('');const {same_network:same}=await call('/passkey');await call('/decline');
 return {ticket,networks:same===undefined?'unknown':same?'same':'different'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [address,...rest]=process.argv.slice(2),at=rest.indexOf('--forge'),forge=at<0?undefined:rest.splice(at,2)[1],tvOnly=rest.includes('--tv'),ticket=rest.find(each=>!each.startsWith('--'));
 if(!address||at>=0&&!forge)throw Error('Give the address of the demo, such as https://demo.passli.app');
 const origin=new URL(address).origin,found=await checkNetworks(origin,{ticket,tvOnly,forge});
 console.log(tvOnly?'Within a minute, on another network: node scripts/check-networks.mjs '+origin+' '+found.ticket:found.networks);
}
