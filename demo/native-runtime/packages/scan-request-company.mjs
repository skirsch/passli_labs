import {createDecipheriv,createHash,createPrivateKey,createPublicKey,diffieHellman,generateKeyPairSync,hkdfSync,randomBytes,timingSafeEqual,verify} from 'node:crypto';

// The company's half of a scan request (docs/specs/identity/scan_request.md): makes its
// key, opens the sealed answer and checks the personal signature in it. Only node:crypto,
// so a company's server needs nothing else.
const domain='passli:scan-request:v1',refuse=code=>{throw Object.assign(Error(code),{code});};
const hex=(value,min,max=min)=>typeof value==='string'&&value.length>=2*min&&value.length<=2*max&&value.length%2===0&&/^[0-9a-f]*$/.test(value)?Buffer.from(value,'hex'):refuse('SCAN_ANSWER_MALFORMED');
const sha256=data=>createHash('sha256').update(data).digest(),b64=value=>typeof value==='string'&&/^[A-Za-z0-9_-]+$/.test(value)?Buffer.from(value,'base64url'):refuse('SCAN_SIGNATURE_MALFORMED');
const PUBLIC=Buffer.from('302a300506032b656e032100','hex'),PRIVATE=Buffer.from('302e020100300506032b656e04220420','hex'),SIGNER=Buffer.from('30820a32300b060960864801650304031303820a2100','hex');
const PLACE=/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
/** What the QR code of a sign holds. It never changes. `place` says which sign was scanned, such as "chicago-lobby". */
export function signLink(host,place){if(place!==undefined&&!PLACE.test(place))throw Error('A place has at most 40 small letters, digits and hyphens.');return 'https://passli.app/s#'+host+(place===undefined?'':'?'+place);}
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
  return Buffer.concat([open.update(sealed.subarray(0,-16)),open.final()]).toString('utf8');
 }catch{refuse('SCAN_ANSWER_UNREADABLE');}
}
/** Opens an answer to exactly this request text. Throws when it was changed or is for another one. */
export const openScanAnswer=input=>openScanContents(input).answers;
/** The same, with `contents`: the SHA-256 of everything that was sealed, which the guest's passkey signs. */
export function openScanContents({requestText,privateKey,answer}){
 if(answer?.request_hash!==scanRequestHash(requestText))refuse('SCAN_REQUEST_CHANGED');
 const text=unseal('answer',{requestText,privateKey,sealed:answer.sealed}),opened=read(text),answers=opened?.answers;
 if(opened?.v!==1||!Array.isArray(answers)||answers.some(each=>!each||typeof each!=='object'))refuse('SCAN_ANSWER_MALFORMED');
 // Exactly what was asked for, once each, in the order of the request.
 const asked=JSON.parse(requestText).asks.filter(({kind})=>kind!=='login'&&kind!=='passkey');let at=0;
 for(const each of answers){while(at<asked.length&&!(asked[at].kind===each.kind&&asked[at].item===each.item)&&(asked[at].required===false||asked[at].kind==='sign'))at++;if(at>=asked.length||asked[at].kind!==each.kind||asked[at].item!==each.item)refuse('SCAN_ANSWER_OTHER_ITEMS');checkContents(asked[at],each);at++;}
 if(asked.some(ask=>(ask.kind==='sign'||ask.required===true)&&!answers.some(each=>each.kind===ask.kind&&each.item===ask.item)))refuse('SCAN_ANSWER_OTHER_ITEMS');
 return {answers,text,contents:sha256(text).toString('hex')};
}
const read=text=>{try{return JSON.parse(text);}catch{refuse('SCAN_ANSWER_UNREADABLE');}};
// The contents, as far as any company can rely on them: text in every field of an item.
const filled=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length>0&&Object.keys(value).length<=10&&Object.values(value).every(part=>typeof part==='string'&&part.trim()&&part.length<=500);
function checkContents(ask,each){
 const good=ask.kind==='info'?filled(each.value):ask.kind==='card'?!!each.sealed&&typeof each.sealed==='object':ask.kind==='id'?!!ask.sample&&each.value?.sample===true||filled(each.value?.typed):true;
 if(!good)refuse('SCAN_ANSWER_EMPTY');
}
/** For the card processor: the card that the phone sealed for it, and the limit that the user approved. */
export function openScanCard({requestText,privateKey,sealed}){
 const card=read(unseal('card',{requestText,privateKey,sealed})),ask=JSON.parse(requestText).asks.find(({kind})=>kind==='card');
 return {card,limit:ask.limit,until:ask.until,for:ask.for,host:JSON.parse(requestText).host};
}

// The public key of a passkey, as browsers and most libraries for sites give it (COSE), and in the usual form (SPKI). Both kinds have one fixed beginning.
const keyForms=[['a5010203262001215820','225820','3059301306072a8648ce3d020106082a8648ce3d03010703420004'],['a4010103272006215820','','302a300506032b6570032100']].map(parts=>parts.map(part=>Buffer.from(part,'hex')));
function spkiOf(key){for(const [head,middle,spki] of keyForms){const size=middle.length?64:32;if(key.length!==head.length+size+middle.length||!key.subarray(0,head.length).equals(head))continue;const first=key.subarray(head.length,head.length+32),rest=key.subarray(head.length+32);if(!rest.subarray(0,middle.length).equals(middle))continue;return Buffer.concat([spki,first,rest.subarray(middle.length)]);}return key;}
function coseOf(spki){for(const [head,middle,start] of keyForms)if(spki.length===start.length+(middle.length?64:32)&&spki.subarray(0,start.length).equals(start)){const key=spki.subarray(start.length);return Buffer.concat([head,key.subarray(0,32),middle,key.subarray(32)]);}return null;}
/** What the guest's passkey signs as its challenge: this one request, and exactly the information sent with it. */
export const scanPasskeyChallenge=(requestText,contents)=>sha256(JSON.stringify(['passli:scan-passkey:v1',scanRequestHash(requestText),contents])).toString('base64url');
/**
 * Checks the passkey's signature over this request and its contents, as a site checks any login.
 * `storedKey` is the public key that the site keeps for passkey.id, as SPKI or as COSE, or null when it knows none. The key that
 * came along counts only for a new passkey, which `newUser` {id} gets: the account whose password was right
 * for this same request. Gives {id, publicKey, coseKey, isNew, userId?}: the key in both forms.
 */
export function checkScanPasskey({requestText,contents,passkey,storedKey=null,newUser=null}){
 const bad=()=>refuse('SCAN_PASSKEY_INVALID'),{host,asks}=JSON.parse(requestText),ask=asks.find(({kind})=>kind==='passkey');
 const bytes=(value,max)=>typeof value==='string'&&value.length<=max&&/^[A-Za-z0-9_-]+$/.test(value)?Buffer.from(value,'base64url'):bad();
 if(!ask||!passkey||Object.keys(passkey).sort().join()!=='authenticatorData,clientDataJSON,id,publicKey,signature')bad();
 if(!storedKey&&!newUser)refuse('SCAN_PASSKEY_UNKNOWN');
 bytes(passkey.id,1366);const data=bytes(passkey.clientDataJSON,4096),about=bytes(passkey.authenticatorData,4096),signature=bytes(passkey.signature,1024),given=bytes(passkey.publicKey,1024);
 let client;try{client=JSON.parse(data.toString('utf8'));}catch{bad();}
 if(client?.type!=='webauthn.get'||client.challenge!==scanPasskeyChallenge(requestText,contents)||client.origin!=='https://'+host||client.crossOrigin!==false)bad();
 // Present and verified: a person approved it.
 if(about.length<37||!about.subarray(0,32).equals(sha256(ask.rp_id))||(about[32]&5)!==5)bad();
 const spki=storedKey?spkiOf(Buffer.from(storedKey,'base64url')):given,cose=coseOf(spki);let good=false;
 try{const key=createPublicKey({key:spki,format:'der',type:'spki'}),{asymmetricKeyType:type,asymmetricKeyDetails:details}=key;good=!!cose&&(type==='ed25519'||type==='ec'&&details.namedCurve==='prime256v1')&&verify(type==='ec'?'sha256':null,Buffer.concat([about,sha256(data)]),key,signature);}catch{/* It is not good. */}
 if(!good)bad();
 return {id:passkey.id,publicKey:spki.toString('base64url'),coseKey:cose.toString('base64url'),isNew:!storedKey,...(storedKey?{}:{userId:newUser.id})};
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
 * want: {company, desk, purpose, about?, notice?, asks, onOpen?, onAnswer?, onPasskey?, onLogin?, onEnd?}, or a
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
 * A request for a login never makes an account or a passkey: that is for the site's own page.
 *
 * A sign on the wall: `sign(caller, place)` gives the want for each scan of the one code that never changes,
 * signLink(host, place). With {kind:'passkey', rp_id} in its asks, onAnswer also gets passkey {id, publicKey,
 * coseKey, isNew, userId?}, checked over exactly this request and these answers, and gives {open}: the page of this
 * site that the phone opens then, with a code in it that works once. storedKey(id) gives the public key that
 * the site keeps for a passkey, in either form, or null. An account is found by that id, never by the name or email that was sent.
 * A guest without a passkey can use a saved password, where the ask has `password: true`:
 * onPassword({username, password, code?, caller}) checks it as the site's own login does, with the same limits,
 * and gives {user: {id}}, the user handle of that account for its new passkey (16 random bytes or more, base64url,
 * nothing personal). It gives null for a wrong name or password, and {open} with a page of this site when the
 * login needs another step there. One try for each scan. Only then can an answer have a new passkey: isNew,
 * with that userId. Save it only if its id is still free.
 * `caller` is what the server passes to `phone`, such as the network that the phone is on.
 * same_network: true or false only where the site knows both. With false the phone says "This TV is
 * not on your network.", or "This screen ..." unless `desk` has the word TV. Leave it out when an address is not known, or one is IPv4 and
 * the other IPv6, or two IPv6 networks share their first 56 bits: a TV and a phone in one home can
 * differ like that.
 */
export function createScanDesk({host,timeKeys,now=Date.now,showFor=75000,answerIn=300000,maxTickets=5000,sign=null,maxScansOfCaller=20,maxAnswersOfCaller=200}){
 const tickets=new Map(),reply=(status,body={})=>({status,body:typeof body==='string'?body:JSON.stringify(body)});
 // One site's error must not stop another person's call.
 const quietly=async work=>{try{await work();}catch(error){console.error('Scan request:',error?.message);}};
 const end=(ticket,why)=>{if(tickets.get(ticket.id)!==ticket)return;tickets.delete(ticket.id);ticket.privateKey=null;if(!ticket.answered&&!ticket.used)quietly(()=>ticket.want?.onEnd?.(why));};
 const same=(a,b)=>timingSafeEqual(sha256(a),sha256(b)),sweep=()=>{for(const ticket of tickets.values())if(ticket.ends<=now()&&!ticket.busy)end(ticket,'expired');};
 async function opened(ticket){
  const {company,desk,purpose,about,notice,asks,...more}=await(typeof ticket.make==='function'?ticket.make():ticket.make),pair=newScanKey();
  if(tickets.get(ticket.id)!==ticket)return;
  ticket.ends=now()+answerIn;ticket.privateKey=pair.privateKey;ticket.want=more;
  ticket.text=JSON.stringify({v:1,op:'passli-scan',host,nonce:randomBytes(16).toString('base64url'),exp:Math.floor(ticket.ends/1000),company,desk:desk??(ticket.scan?'Sign':undefined),purpose,about,notice,key:pair.publicKey,asks});await more.onOpen?.();
 }
 function start(want,scan){
  sweep();if(tickets.size>=maxTickets)refuse('SCAN_BUSY');
  const ticket={id:randomBytes(12).toString('base64url'),make:want,ends:now()+showFor,scan};tickets.set(ticket.id,ticket);
  return {ticket:ticket.id,link:'https://passli.app/s#'+host+'/'+ticket.id,expires:ticket.ends,end:()=>{tickets.delete(ticket.id);ticket.privateKey=null;}};
 }
 // Anybody can ask for a ticket of the sign. They have half of the room, so that screens keep theirs.
 function scanned(caller,place){
  if(typeof sign!=='function')return reply(404,{error:'There is no sign here.'});
  sweep();const open=[...tickets.values()].filter(({scan})=>scan),mine=open.filter(({scan})=>scan.caller===caller);
  if(open.length>=maxTickets/2||caller&&(mine.length>=maxAnswersOfCaller||mine.filter(({answered})=>!answered).length>=maxScansOfCaller))return reply(429,{error:'Too many scans. Try again in five minutes.'});
  return reply(200,{ticket:start(()=>sign(caller,typeof place==='string'&&PLACE.test(place)?place:null),{caller}).ticket});
 }
 const loginOnly=ticket=>JSON.parse(ticket.text).asks.every(({kind})=>kind==='login');
 const failed=(error,message)=>{if(error?.plain)return reply(400,{error:error.message});console.error('Scan request:',error?.message);return reply(503,{error:message});};
 // The page that the phone opens then is one of this site.
 const opens=given=>{if(given?.open===undefined)return {};const url=new URL(given.open);if(url.origin!=='https://'+host||url.href!==given.open||url.username||url.password)throw Error('The page to open is at another address.');return {open:given.open};};
 const part=(value,max)=>typeof value==='string'&&value.length<=max&&/^[A-Za-z0-9_-]+$/.test(value);
 async function phone(path,body,caller){
  if(path==='/.well-known/passli-request')return scanned(caller,body?.place);
  sweep();const match=/^\/\.well-known\/passli-request\/([A-Za-z0-9_-]{16})(?:\/(answer|decline|passkey|login|password))?$/.exec(path),ticket=match&&tickets.get(match[1]),action=match?.[2];
  if(!ticket)return reply(410,{error:'This QR code ended.'});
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
   const {id,...response}=body.credential??{};
   if(!part(id,1366)||Object.keys(response).sort().join()!=='authenticatorData,clientDataJSON,signature,userHandle'||!Object.values(response).every(value=>part(value,4096)))return reply(400,{error:'This passkey answer could not be read.'});
   ticket.busy=true;
   try{const number=(await ticket.want.onLogin({credential:{id,rawId:id,type:'public-key',clientExtensionResults:{},response},caller}))?.number;ticket.used=true;return reply(200,number===undefined?{done:true}:{number});}
   catch(error){return failed(error,'The login could not be checked now. Try again.');}
   finally{ticket.busy=false;}
  }
  if(action==='password'){
   const ask=JSON.parse(ticket.text).asks.find(({kind})=>kind==='passkey'),{username,password,code}=body,filled=(value,max)=>typeof value==='string'&&!!value&&value.length<=max;
   if(ask?.password!==true||typeof ticket.want.onPassword!=='function')return reply(404,{error:'A password can\u2019t be used here.'});
   if(ticket.answered||ticket.busy||ticket.tried)return reply(409,{error:'This request was answered.'});
   if(!filled(username,500)||!filled(password,2000)||code!==undefined&&!filled(code,20))return reply(400,{error:'This login could not be read.'});
   ticket.busy=ticket.tried=true;let given;
   try{given=await ticket.want.onPassword({username,password,...(code?{code}:{}),caller});}
   catch(error){if(!error?.plain){ticket.tried=false;return failed(error,'The login could not be checked now. Try again.');}given=null;}
   finally{ticket.busy=false;}
   // One try for each scan. Nothing says whether the name or the password was wrong.
   if(!given){end(ticket,'refused');return reply(400,{error:'This user name or password is not right.'});}
   try{const page=opens(given);if(page.open){end(ticket,'elsewhere');return reply(200,page);}}catch(error){return failed(error,'The login could not be checked now. Try again.');}
   if(!part(given.user?.id,86)||given.user.id.length<22)return failed(Error('onPassword gave no user handle.'),'The login could not be checked now. Try again.');
   ticket.user={id:given.user.id};return reply(200,{user:ticket.user});
  }
  if(loginOnly(ticket))return reply(400,{error:'This request is answered on the login page.'});
  // The same answer once more, because the phone did not hear that it arrived.
  const received=scanRequestHash(JSON.stringify([body.request_hash,body.sealed])),repeated=()=>ticket.answered===received?reply(200,ticket.done):reply(409,{error:'This request was answered.'});
  if(ticket.answered)return repeated();
  let signature=null,passkey,answers;
  try{
   const opened=openScanContents({requestText:ticket.text,privateKey:ticket.privateKey,answer:body});({answers}=opened);
   if(JSON.parse(ticket.text).asks.some(({kind})=>kind==='passkey'))passkey=checkScanPasskey({requestText:ticket.text,contents:opened.contents,passkey:body.passkey,storedKey:await ticket.want.storedKey?.(typeof body.passkey?.id==='string'?body.passkey.id:'')??null,newUser:ticket.user});
   const file=answers.find(({kind})=>kind==='sign')?.signature;
   if(answers.some(({kind})=>kind==='sign')){
    const check=async fresh=>checkScanSignature({requestText:ticket.text,origin:'https://'+host,signature:file,timeKeys:await timeKeys(fresh)});
    // Passli may have a newer time-stamp key than the ones read before.
    try{signature=await check(false);}catch(error){if(error.code!=='SCAN_TIME_INVALID')throw error;signature=await check(true);}
   }
  }catch(error){return error.code?.startsWith?.('SCAN_')?reply(400,{error:'This answer was not accepted ('+error.code+').'}):reply(503,{error:'This could not be checked now. Try again.'});}
  // While the keys were read, the request could have ended or been answered.
  if(tickets.get(ticket.id)!==ticket||ticket.ends<=now())return reply(410,{error:'This request ended.'});if(ticket.answered)return repeated();if(ticket.busy)return reply(503,{error:'An answer is being saved. Try again.'});
  ticket.busy=true;
  try{ticket.done=opens(await ticket.want.onAnswer?.({answers,signature,requestText:ticket.text,...(passkey?{passkey}:{})}));}
  catch(error){
   if(error?.plain||error?.code?.startsWith?.('SCAN_'))return reply(400,{error:error.plain?error.message:'This answer was not accepted ('+error.code+').'});
   console.error('Scan request:',error?.message);return reply(503,{error:'This could not be saved now. Try again.'});
  }
  finally{ticket.busy=false;}
  ticket.answered=received;ticket.privateKey=null;return reply(200,ticket.done);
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
