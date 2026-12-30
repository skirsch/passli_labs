// The browser's half of a passkey registration or login, for the pages of RP1,
// RP2 and Northstar. The pages embed it as text, so it uses nothing outside
// itself. Takes the options from rp-passkeys.mjs, returns the response to verify.
export async function passkeyCeremony(operation,json,more={}){
 if(!navigator.credentials?.create||!navigator.credentials?.get)throw Error('This browser does not support passkeys.');
 const decode=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const encode=value=>btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const options={...json,challenge:decode(json.challenge)};
 if(options.user)options.user={...options.user,id:decode(options.user.id)};
 for(const name of ['excludeCredentials','allowCredentials'])if(options[name])options[name]=options[name].map(key=>({...key,id:decode(key.id)}));
 const credential=await navigator.credentials[operation==='register'?'create':'get']({...more,publicKey:options});
 if(!credential)throw Error('Passkey request cancelled.');
 const response={id:credential.id,rawId:encode(credential.rawId),type:credential.type,clientExtensionResults:credential.getClientExtensionResults(),response:{clientDataJSON:encode(credential.response.clientDataJSON)}};
 if(operation==='register'){response.response.attestationObject=encode(credential.response.attestationObject);response.response.transports=credential.response.getTransports?.()||[];}
 else{response.response.authenticatorData=encode(credential.response.authenticatorData);response.response.signature=encode(credential.response.signature);response.response.userHandle=credential.response.userHandle?encode(credential.response.userHandle):null;}
 return response;
}
