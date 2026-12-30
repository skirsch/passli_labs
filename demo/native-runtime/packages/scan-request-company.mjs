import {createDecipheriv,createHash,createPrivateKey,createPublicKey,diffieHellman,generateKeyPairSync,hkdfSync,randomBytes,timingSafeEqual,verify} from 'node:crypto';

// The company's half of a scan request (docs/specs/identity/scan_request.md): makes its
// key, opens the sealed answer and checks the personal signature in it. Only node:crypto,
// so a company's server needs nothing else.
const domain='passli:scan-request:v1',refuse=code=>{throw Object.assign(Error(code),{code});};
const hex=(value,min,max=min)=>typeof value==='string'&&value.length>=2*min&&value.length<=2*max&&value.length%2===0&&/^[0-9a-f]*$/.test(value)?Buffer.from(value,'hex'):refuse('SCAN_ANSWER_MALFORMED');
const sha256=data=>createHash('sha256').update(data).digest(),b64=value=>typeof value==='string'&&/^[A-Za-z0-9_-]+$/.test(value)?Buffer.from(value,'base64url'):refuse('SCAN_SIGNATURE_MALFORMED');
const PUBLIC=Buffer.from('302a300506032b656e032100','hex'),PRIVATE=Buffer.from('302e020100300506032b656e04220420','hex'),SIGNER=Buffer.from('30820a32300b060960864801650304031303820a2100','hex');
export const scanRequestHash=text=>sha256(text).toString('hex');

/** A new key pair. `publicKey` goes in the request as key. */
export function newScanKey(){const {publicKey,privateKey}=generateKeyPairSync('x25519');return {publicKey:publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex'),privateKey:privateKey.export({format:'der',type:'pkcs8'}).subarray(-32).toString('hex')};}

function unseal(part,{requestText,privateKey,sealed:box}){
 const hash=scanRequestHash(requestText),{key:theirs,nonce,ciphertext}=box??{},peer=hex(theirs,32),sealed=hex(ciphertext,17,65536),iv=hex(nonce,12);
 const secret=createPrivateKey({key:Buffer.concat([PRIVATE,hex(privateKey,32)]),format:'der',type:'pkcs8'}),mine=createPublicKey(secret).export({format:'der',type:'spki'}).subarray(-32).toString('hex');
 try{
  const shared=diffieHellman({privateKey:secret,publicKey:createPublicKey({key:Buffer.concat([PUBLIC,peer]),format:'der',type:'spki'})});
  const key=Buffer.from(hkdfSync('sha256',shared,Buffer.from(hash,'hex'),JSON.stringify([domain,part,theirs,mine]),32)),open=createDecipheriv('aes-256-gcm',key,iv);
  open.setAAD(Buffer.from(JSON.stringify([domain,part,hash])));open.setAuthTag(sealed.subarray(-16));
  return JSON.parse(Buffer.concat([open.update(sealed.subarray(0,-16)),open.final()]).toString('utf8'));
 }catch{refuse('SCAN_ANSWER_UNREADABLE');}
}
/** Opens an answer to exactly this request text. Throws when it was changed or is for another one. */
export function openScanAnswer({requestText,privateKey,answer}){
 if(answer?.request_hash!==scanRequestHash(requestText))refuse('SCAN_REQUEST_CHANGED');
 const opened=unseal('answer',{requestText,privateKey,sealed:answer.sealed}),answers=opened?.answers;
 if(opened?.v!==1||!Array.isArray(answers)||answers.some(each=>!each||typeof each!=='object'))refuse('SCAN_ANSWER_MALFORMED');
 // Exactly what was asked for, once each, in the order of the request.
 const asked=JSON.parse(requestText).asks.filter(({kind})=>kind!=='login');let at=0;
 for(const each of answers){while(at<asked.length&&!(asked[at].kind===each.kind&&asked[at].item===each.item)&&(asked[at].required===false||asked[at].kind==='sign'))at++;if(at>=asked.length||asked[at].kind!==each.kind||asked[at].item!==each.item)refuse('SCAN_ANSWER_OTHER_ITEMS');checkContents(asked[at],each);at++;}
 if(asked.some(ask=>(ask.kind==='sign'||ask.required===true)&&!answers.some(each=>each.kind===ask.kind&&each.item===ask.item)))refuse('SCAN_ANSWER_OTHER_ITEMS');
 return answers;
}
// The contents, as far as any company can rely on them: text in every field of an item.
const filled=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length>0&&Object.keys(value).length<=10&&Object.values(value).every(part=>typeof part==='string'&&part.trim()&&part.length<=500);
function checkContents(ask,each){
 const good=ask.kind==='info'?filled(each.value):ask.kind==='card'?!!each.sealed&&typeof each.sealed==='object':ask.kind==='id'?!!ask.sample&&each.value?.sample===true||filled(each.value?.typed):true;
 if(!good)refuse('SCAN_ANSWER_EMPTY');
}
/** For the card processor: the card that the phone sealed for it, and the limit that the user approved. */
export function openScanCard({requestText,privateKey,sealed}){
 const card=unseal('card',{requestText,privateKey,sealed}),ask=JSON.parse(requestText).asks.find(({kind})=>kind==='card');
 return {card,limit:ask.limit,until:ask.until,for:ask.for,host:JSON.parse(requestText).host};
}

const flat=value=>'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+JSON.stringify(value[key])).join(',')+'}';
function signed(publicKey,message,signature){try{return publicKey.length===2592&&signature.length===4627&&verify(null,Buffer.from(message),{key:createPublicKey({key:Buffer.concat([SIGNER,publicKey]),format:'der',type:'spki'})},signature);}catch{return false;}}
/**
 * Checks a personal signature over a request's exact text: from a scan, or from the browser, where the
 * Passli extension signs an AuthZ 2.0 request with "signer": "personal". `timeKeys` are the publicKey
 * values of https://api.passli.app/api/official-key: anybody can make a key and write "Level 3",
 * and only Passli's time stamp says that the key and the level are Passli's. `agent`: an AI agent of
 * the user signed by itself; then `level` is the agent's. The caller checks that the request is its own, not
 * expired, and not used before. A request with "human" is refused here: packages/authz-verify checks those.
 */
export function checkPersonalSignature({requestText,origin,signature:file,timeKeys,minLevel=3}){
 if(file?.format!=='passli-official-signature-v2'||typeof file.statement!=='string'||typeof file.time?.statement!=='string')refuse('SCAN_SIGNATURE_MISSING');
 const publicKey=b64(file.public_key),fingerprint=sha256(publicKey).toString('base64url');
 let said;try{said=JSON.parse(file.statement);}catch{refuse('SCAN_SIGNATURE_OTHER_REQUEST');}
 const {level,agent}=said??{};
 if(file.statement!==flat({type:'passli-official-request',origin,request:requestText,official_key:fingerprint,level,...(agent===true?{agent}:{})})||![1,2,3].includes(level))refuse('SCAN_SIGNATURE_OTHER_REQUEST');
 if(level<minLevel)refuse('SCAN_SIGNATURE_LEVEL');
 if(!signed(publicKey,file.statement,b64(file.signature)))refuse('SCAN_SIGNATURE_INVALID');
 const stamped=b64(file.time.signature);
 if(!timeKeys?.some(key=>signed(Buffer.from(key,'base64url').subarray(-2592),file.time.statement,stamped)))refuse('SCAN_TIME_INVALID');
 let time;try{time=JSON.parse(file.time.statement);}catch{refuse('SCAN_TIME_INVALID');}
 if(time.type!=='passli-official-time'||time.key!==fingerprint||time.statement!==sha256(file.statement).toString('base64url')||Number.isNaN(Date.parse(time.time)))refuse('SCAN_TIME_INVALID');
 return {fingerprint,level,agent:agent===true,human:level===3&&agent!==true,signedAt:time.time};
}
/** The signature of a scan: always at Level 3 without an agent, so a person gave Face ID on the phone that scanned. */
export function checkScanSignature(input){
 const result=checkPersonalSignature({...input,minLevel:3});if(!result.human)refuse('SCAN_SIGNATURE_OTHER_REQUEST');
 return {fingerprint:result.fingerprint,level:3,human:true,signedAt:result.signedAt};
}
/**
 * All of a company's side but its own decisions. `start(want)` gives the QR code's link and the
 * ticket; `phone(path, body, caller)` answers the phone's calls to /.well-known/passli-request/...
 *
 * want: {company, desk, purpose, about?, notice?, asks, onOpen?, onAnswer?, onPasskey?, onAccount?, onLogin?, onEnd?}, or a
 * function that gives it when a phone opens the code. onAnswer gets {answers, signature} after
 * the signature was checked. The phone hears "done" only when it has finished; when it throws, the
 * phone may answer again, and an error with `plain: true` has a message for the user. onEnd is
 * called only for a request without an answer. All may be async. Everything is in memory.
 *
 * With onPasskey and onLogin, a request that only asks for a login works inside the app, without
 * the login page. onPasskey(caller) gives the site's own WebAuthn challenge: {challenge, rp_id,
 * allow?, same_network?}. onLogin({credential, caller}) gets the browser's AuthenticationResponseJSON,
 * checks it like any login, and gives nothing: the screen is logged in. A site can give {number}
 * instead, for the user to type on the screen. It protects against somebody who sends the user the
 * QR code of their own screen, to get it logged in as the user. It is off unless the site gives one. We recommend it
 * where a login opens money or private records, such as at a bank or a clinic.
 *
 * With onAccount the first login works the same way. onAccount(caller) gives the site's own WebAuthn
 * registration options (PublicKeyCredentialCreationOptionsJSON) with a new account's user ID, and
 * onLogin also gets `registration`, the browser's RegistrationResponseJSON. For a passkey that the
 * site doesn't know, it checks the registration, makes the account with the key in it, and then
 * checks the login with that key. Use the credential ID that the check of the registration gives, and
 * refuse it if it isn't the ID in `credential`. A site that knows the passkey ignores the registration. The
 * passkey can be an older one, of an account that was deleted: its userHandle is then not the new
 * user ID. Keep it with the key for later logins, and never look up an account by it. A site whose
 * onPasskey gives `allow` is not asked for an account.
 * `caller` is what the server passes to `phone`, such as the network that the phone is on.
 */
export function createScanDesk({host,timeKeys,now=Date.now,showFor=75000,answerIn=300000,maxTickets=5000}){
 const tickets=new Map(),reply=(status,body={})=>({status,body:typeof body==='string'?body:JSON.stringify(body)});
 // One site's error must not stop another person's call.
 const quietly=async work=>{try{await work();}catch(error){console.error('Scan request:',error?.message);}};
 const end=(ticket,why)=>{if(tickets.get(ticket.id)!==ticket)return;tickets.delete(ticket.id);ticket.privateKey=null;if(!ticket.answered&&!ticket.used)quietly(()=>ticket.want?.onEnd?.(why));};
 const same=(a,b)=>timingSafeEqual(sha256(a),sha256(b)),sweep=()=>{for(const ticket of tickets.values())if(ticket.ends<=now()&&!ticket.busy)end(ticket,'expired');};
 async function opened(ticket){
  const {company,desk,purpose,about,notice,asks,...more}=await(typeof ticket.make==='function'?ticket.make():ticket.make),pair=newScanKey();
  if(tickets.get(ticket.id)!==ticket)return;
  ticket.ends=now()+answerIn;ticket.privateKey=pair.privateKey;ticket.want=more;
  ticket.text=JSON.stringify({v:1,op:'passli-scan',host,nonce:randomBytes(16).toString('base64url'),exp:Math.floor(ticket.ends/1000),company,desk,purpose,about,notice,key:pair.publicKey,asks});await more.onOpen?.();
 }
 function start(want){
  sweep();if(tickets.size>=maxTickets)refuse('SCAN_BUSY');
  const ticket={id:randomBytes(12).toString('base64url'),make:want,ends:now()+showFor};tickets.set(ticket.id,ticket);
  return {ticket:ticket.id,link:'https://passli.app/s#'+host+'/'+ticket.id,expires:ticket.ends,end:()=>{tickets.delete(ticket.id);ticket.privateKey=null;}};
 }
 const loginOnly=ticket=>JSON.parse(ticket.text).asks.every(({kind})=>kind==='login');
 const failed=(error,message)=>{if(error?.plain)return reply(400,{error:error.message});console.error('Scan request:',error?.message);return reply(503,{error:message});};
 const part=(value,max)=>typeof value==='string'&&value.length<=max&&/^[A-Za-z0-9_-]+$/.test(value);
 async function phone(path,body,caller){
  sweep();const match=/^\/\.well-known\/passli-request\/([A-Za-z0-9_-]{16})(?:\/(answer|decline|passkey|login|account|register))?$/.exec(path),ticket=match&&tickets.get(match[1]),action=match?.[2];
  if(!ticket)return reply(410,{error:'This QR code ended.'});
  if(action==='account'||action==='register'){
   // The phone's app asks here, and its native code holds the claim. The text is as good: only the
   // phone that opened the code has it, and its nonce can't be guessed.
   if(!ticket.text||!loginOnly(ticket)||['onAccount','onPasskey','onLogin'].some(name=>typeof ticket.want[name]!=='function'))return reply(404,{error:'Make an account on the login page.'});
   if(typeof body?.request_hash!=='string'||!same(body.request_hash,scanRequestHash(ticket.text)))return reply(409,{error:'Another phone opened this QR code.'});
   if(ticket.used||ticket.busy)return reply(409,{error:'This request was answered.'});
   if(action==='account'){
    ticket.accounts=(ticket.accounts??0)+1;if(ticket.accounts>20)return reply(429,{error:'Too many tries. Scan the code on the screen again.'});
    try{return reply(200,await ticket.want.onAccount(caller));}catch(error){console.error('Scan request:',error?.message);return reply(503,{error:'The account could not be prepared. Try again.'});}
   }
   const {id,clientDataJSON,attestationObject}=body.credential??{};
   if(!part(id,1366)||!part(clientDataJSON,8192)||!part(attestationObject,8192))return reply(400,{error:'This passkey could not be read.'});
   ticket.registration={id,rawId:id,type:'public-key',clientExtensionResults:{},response:{clientDataJSON,attestationObject,transports:['internal']}};return reply(200);
  }
  if(typeof body?.claim!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(body.claim))return reply(400,{error:'This request has an unknown form.'});
  if(ticket.claim&&!same(ticket.claim,body.claim))return reply(409,{error:'Another phone opened this QR code.'});
  if(!action){
   if(!ticket.claim){ticket.claim=body.claim;ticket.opening=opened(ticket).finally(()=>{ticket.opening=null;});}
   // It failed: the code is free again, and the phone may ask once more.
   try{await ticket.opening;}catch(error){console.error('Scan request:',error?.message);ticket.claim=ticket.text=null;return reply(503,{error:'This could not be opened now. Try again.'});}
   if(!ticket.text||tickets.get(ticket.id)!==ticket)return reply(410,{error:'This QR code ended.'});
   return reply(200,ticket.text);
  }
  if(!ticket.text)return reply(410,{error:'This QR code ended.'});
  if(action==='decline'){if(ticket.answered||ticket.used||ticket.busy)return reply(409,{error:'This request was answered.'});end(ticket,'declined');return reply(200);}
  if(action==='passkey'||action==='login'){
   if(!loginOnly(ticket)||typeof ticket.want.onPasskey!=='function'||typeof ticket.want.onLogin!=='function')return reply(404,{error:'Log in on the login page.'});
   if(ticket.used||ticket.busy)return reply(409,{error:'This request was answered.'});
   if(action==='passkey'){ticket.challenges=(ticket.challenges??0)+1;if(ticket.challenges>20)return reply(429,{error:'Too many tries. Scan the code on the screen again.'});}
   if(action==='passkey')try{return reply(200,await ticket.want.onPasskey(caller));}catch(error){return failed(error,'The login could not start. Try again.');}
   const {id,...response}=body.credential??{},registration=ticket.registration?.id===id?ticket.registration:undefined;
   if(!part(id,1366)||Object.keys(response).sort().join()!=='authenticatorData,clientDataJSON,signature,userHandle'||!Object.values(response).every(value=>part(value,4096)))return reply(400,{error:'This passkey answer could not be read.'});
   ticket.busy=true;ticket.registration=null;
   try{const number=(await ticket.want.onLogin({credential:{id,rawId:id,type:'public-key',clientExtensionResults:{},response},...(registration?{registration}:{}),caller}))?.number;ticket.used=true;return reply(200,number===undefined?{done:true}:{number});}
   catch(error){return failed(error,'The login could not be checked now. Try again.');}
   finally{ticket.busy=false;}
  }
  if(loginOnly(ticket))return reply(400,{error:'This request is answered on the login page.'});
  // The same answer once more, because the phone did not hear that it arrived.
  const received=scanRequestHash(JSON.stringify([body.request_hash,body.sealed])),repeated=()=>ticket.answered===received?reply(200):reply(409,{error:'This request was answered.'});
  if(ticket.answered)return repeated();
  let signature=null,answers;
  try{
   answers=openScanAnswer({requestText:ticket.text,privateKey:ticket.privateKey,answer:body});const file=answers.find(({kind})=>kind==='sign')?.signature;
   if(answers.some(({kind})=>kind==='sign')){
    const check=async fresh=>checkScanSignature({requestText:ticket.text,origin:'https://'+host,signature:file,timeKeys:await timeKeys(fresh)});
    // Passli may have a newer time-stamp key than the ones read before.
    try{signature=await check(false);}catch(error){if(error.code!=='SCAN_TIME_INVALID')throw error;signature=await check(true);}
   }
  }catch(error){return error.code?.startsWith?.('SCAN_')?reply(400,{error:'This answer was not accepted ('+error.code+').'}):reply(503,{error:'This could not be checked now. Try again.'});}
  // While the keys were read, the request could have ended or been answered.
  if(tickets.get(ticket.id)!==ticket||ticket.ends<=now())return reply(410,{error:'This request ended.'});if(ticket.answered)return repeated();if(ticket.busy)return reply(503,{error:'An answer is being saved. Try again.'});
  ticket.busy=true;
  try{await ticket.want.onAnswer?.({answers,signature,requestText:ticket.text});}
  catch(error){
   if(error?.plain||error?.code?.startsWith?.('SCAN_'))return reply(400,{error:error.plain?error.message:'This answer was not accepted ('+error.code+').'});
   console.error('Scan request:',error?.message);return reply(503,{error:'This could not be saved now. Try again.'});
  }
  finally{ticket.busy=false;}
  ticket.answered=received;ticket.privateKey=null;return reply(200);
 }
 return {start,phone,sweep};
}
/** Passli's public time-stamp keys, read again after an hour or when `fresh` is asked for, at most once in 10 seconds. */
export function passliTimeKeys({request=fetch,now=Date.now}={}){
 let keys=null,at=0;
 return async fresh=>{
  if(keys&&now()-at<(fresh?10000:3600000))return keys;
  const response=await request('https://api.passli.app/api/official-key',{redirect:'error',signal:AbortSignal.timeout(5000)}),found=response.ok?(await response.json()).timeKeys?.map(key=>key?.publicKey):null;
  if(!found?.length||found.some(key=>typeof key!=='string'))throw Error('Passli\u2019s keys could not be read.');keys=found;at=now();return keys;
 };
}
