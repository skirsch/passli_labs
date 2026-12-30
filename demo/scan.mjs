import {createHash,createPublicKey,generateKeyPairSync,randomBytes,randomInt,sign,verify} from 'node:crypto';
import {isIPv4,isIPv6} from 'node:net';
import {qrSvg} from './qr.mjs';
import {checkPersonalSignature,createScanDesk,newScanKey,openScanCard,passliTimeKeys} from './native-runtime/packages/scan-request-company.mjs';
import {createRPPasskeys,ordinaryPasskeyAlgorithms} from './native-runtime/scripts/fedcm/rp-passkeys.mjs';
import {passkeyCeremony} from './native-runtime/scripts/fedcm/rp-passkey-ceremony.mjs';

// Four demos on one kind of request: a screen shows a QR code, the phone opens the
// request in Passli. The hotel asks for information, a card to bill, an ID and a
// signature, the TV for a login, and the two bank demos for a signature. A wire can also be signed in the browser. createScanDesk does the ticket and the encryption.
// Everything here is only in this process's memory: nothing outlives a restart, and
// `keep` ends the rest.
const minute=60000,keep=30*minute,turn=minute,maxScreens=1000,maxScreensOfNetwork=100,maxAccounts=2000,maxChallenges=20;
const words={name:'Full name',address:'Home address',home_phone:'Home phone',email:'Email'};
const fields={name:['fullName'],address:['street','city','region','postalCode','country'],home_phone:['phoneNumber'],email:['email'],typed:['name','valid_until']};
export const hotelItems=[['name',true],['address',true],['home_phone',false],['email',false]].map(([item,required])=>({kind:'info',item,required}));
export const hotelTerms=`These are the terms of a made-up hotel. They bind nobody.

1. Your stay is from Friday to Sunday, two nights, in one room for two people.
2. The price is $189 a night, plus tax. The hotel charges your card when you leave.
3. Check-out is before 11:00 on Sunday.
4. The room is non-smoking. Cleaning after smoking costs $250.
5. It is quiet in the hotel from 22:00 to 7:00.`;
const id=(bytes=32)=>randomBytes(bytes).toString('base64url'),digest=value=>createHash('sha256').update(value).digest(),token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
/** What the bank asks for: Level 1 below $1,000, Level 3 from there. */
export function wireDetails(value='1000.00'){
 if(typeof value!=='string'||!/^\d{1,8}(\.\d{1,2})?$/.test(value))stop(400,'Enter an amount in dollars, such as 250.00.');
 const [whole,fraction='']=value.split('.'),cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));if(cents<=0)stop(400,'Enter an amount greater than zero.');
 const amount=(cents/100).toFixed(2);return {amount,shown:'$'+amount.replace(/\B(?=(\d{3})+\.)/g,','),level:cents<100000?1:3};
}
const desks={hotel:'Lobby kiosk 1',tv:'Living room TV',schwab:'Call with an agent',wire:'Wire page'},bankNotice='This is a demo. What it receives is deleted within 30 minutes. No bank is connected and no money moves.';
const newCode=before=>{let code;do code=String(randomInt(0,100)).padStart(2,'0');while(code===before);return code;};
const receipt=({level,agent,signedAt,fingerprint})=>({level,agent:!!agent,signedAt,key:fingerprint});
const wireTo='OpenAI',wireAccount='Routing 000000000, account 000123456789';
const stop=(status,message)=>{throw Object.assign(Error(message),{status,plain:true});};
const readBody=async(req,max)=>{let text='';for await(const part of req){text+=part;if(Buffer.byteLength(text)>max)stop(413,'Request too large.');}let value;try{value=JSON.parse(text||'{}');}catch{stop(400,'This is not JSON.');}return value&&typeof value==='object'&&!Array.isArray(value)?value:stop(400,'This is not JSON.');};


const plainText=(value,max=200)=>typeof value==='string'?value.trim().slice(0,max):'';
const partsOf=(name,value)=>fields[name].filter(key=>plainText(value?.[key])).map(key=>plainText(value[key]));

/**
 * The hotel's card processor, made up like the hotel. It alone can open the card, and
 * keeps its last four digits and a token. It bills only up to the limit in the request
 * that the user approved.
 */
export function createDemoProcessor({now=Date.now}={}){
 const {publicKey,privateKey}=newScanKey(),tokens=new Map();
 const sweep=()=>{for(const [token,card] of tokens)if(card.ends<=now())tokens.delete(token);};
 return {
  name:'Example Card Processor (demo)',publicKey,sweep,kept:()=>[...tokens],
  tokenize({requestText,sealed}){
   const {card,limit,until}=openScanCard({requestText,privateKey,sealed}),number=plainText(card?.cardNumber).replace(/[ -]/g,'');
   if(!/^[0-9]{12,19}$/.test(number))stop(400,'This card cannot be billed. Choose another one.');
   const token='tok_demo_'+id(12),brand=plainText(card.cardType,20)||'Card';tokens.set(token,{brand,last4:number.slice(-4),limit:Math.round(Number(limit.amount)*100),currency:limit.currency,until,billed:0,ends:now()+keep});
   return {token,brand,last4:number.slice(-4)};
  },
  bill(token,cents){
   sweep();const card=tokens.get(token);if(!card)stop(410,'This token was deleted.');
   if(new Date(now()).toISOString().slice(0,10)>card.until)stop(400,'Refused: the token ended.');
   if(card.billed+cents>card.limit)stop(400,'Refused by the card processor: more than the guest approved.');card.billed+=cents;return card.billed;
  },
  forget:token=>tokens.delete(token),
 };
}
/** A made-up state that signs a made-up ID, and what a hotel does to check it. */
export function createDemoIssuer(){
 const pair=generateKeyPairSync('ed25519'),name='State of Example (made up)';
 return {name,holder:'Alex Sample',
  issue(facts){const all={name:'Alex Sample',birth_date:'1990-04-01',over_21:true,valid_until:'2031-04-01'},text=JSON.stringify({issuer:name,...Object.fromEntries(facts.map(fact=>[fact,all[fact]]))});return {text,signature:sign(null,Buffer.from(text),pair.privateKey).toString('base64url')};},
  check({text,signature}){if(!verify(null,Buffer.from(text),createPublicKey(pair.publicKey.export({format:'pem',type:'spki'})),Buffer.from(signature,'base64url')))stop(400,'The issuer did not sign this ID.');return JSON.parse(text);},
 };
}
/**
 * Where a browser is, as far as its address says: the IPv4 address, or the first half of an
 * IPv6 one. `header` is one that the web server in front always sets itself. Without it the
 * network is unknown: a visitor could write such a header too.
 */
export function networkOf(req,header=null){
 let address=(req.socket.remoteAddress||'').replace(/^::ffff:/,'');const local=value=>/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|169\.254\.)/.test(value)||/^(?:::1$|f[cd]|fe80)/i.test(value);
 if(local(address))address=header?String(req.headers[header]??'').trim().replace(/^::ffff:/,''):'';
 if(!address||local(address))return null;if(isIPv4(address))return address;if(!isIPv6(address))return null;
 const [head,tail='']=address.toLowerCase().split('::'),left=head?head.split(':'):[],right=tail?tail.split(':'):[],all=address.includes('::')?[...left,...Array(Math.max(0,8-left.length-right.length)).fill('0'),...right]:left;
 return all.slice(0,4).map(part=>parseInt(part,16).toString(16)).join(':')+'::/64';
}

/**
 * Whether two of these are one network. Undefined when it can't be known: one is missing, one is
 * IPv4 and the other IPv6, or they are neighbors on IPv6. A TV and a phone in one home can be all of that.
 */
export function sameNetwork(a,b){
 if(!a||!b||a.includes(':')!==b.includes(':'))return undefined;if(a===b)return true;if(!a.includes(':'))return false;
 const home=value=>value.split(':').slice(0,4).map((part,at)=>parseInt(part,16)>>(at===3?8:0)).join(':');return home(a)===home(b)?undefined:false;
}

// The same request in the form that opens the app on every phone that has it, like a pairing
// code. iPhones learn only after days that https://passli.app/s belongs to Passli; from then on
// the web link is better, because a phone without Passli gets a page that explains it.
const appLink=link=>link.replace('https://passli.app/s#','passli:s/');

export function createScan({origin,mode='real',now=Date.now,timeKeys=passliTimeKeys({now}),addressHeader=null}){
 // A local preview has no address that a phone can open. Its QR code names the public one.
 const secure=origin.startsWith('https:'),host=secure?new URL(origin).host:'demo.passli.app',cookieName=(secure?'__Host-':'')+'passli-demo-screen';
 const screens=new Map(),logins=new Map(),accounts=new Map(),keys=new Map(),listeners=new Map(),desk=createScanDesk({host,timeKeys,now}),processor=createDemoProcessor({now}),issuer=createDemoIssuer();
 const cookie=req=>req.headers.cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 const signatureKeys=async fresh=>typeof timeKeys==='function'?timeKeys(fresh):timeKeys;
 /** Ends every QR code and open request of a screen, and with `all` what it received. */
 function clear(screen,all=false){
  for(const code of [screen.shown,screen.before,screen.open])code?.end();screen.shown=screen.before=screen.open=null;if(screen.login)logins.delete(screen.login.secret);screen.login=null;
  if(all){if(screen.result?.office?.card)processor.forget(screen.result.office.card.token);screen.result=null;}
 }
 const drop=screen=>{clear(screen,true);screens.delete(screen.key);publish(screen);};
 function sweep(){
  const at=now();desk.sweep();processor.sweep();
  for(const screen of screens.values()){if(screen.ends<=at)drop(screen);else if(screen.result&&screen.result.ends<=at){clear(screen,true);publish(screen);}}
  for(const login of logins.values())if(login.ends<=at)logins.delete(login.secret);
  for(const account of accounts.values())if(account.ends<=at)forget(account.id);
  // The page hears that its passkey is gone.
  for(const screen of screens.values())if(screen.account&&!accounts.has(screen.account)){screen.account=null;publish(screen);}
 }
 function screenFor(req,res,kind){
  const value=cookie(req),mine=token(value)?value:id(),key=digest(mine).toString('hex')+kind,network=networkOf(req,addressHeader);let screen=screens.get(key);
  if(!screen){
   if(network&&[...screens.values()].filter(other=>other.network===network).length>=maxScreensOfNetwork)stop(429,'Too many demo screens are open on this network. Try again later.');
   // The one that was used longest ago, and that no phone is answering, makes room.
   if(screens.size>=maxScreens)drop([...screens.values()].find(old=>!old.open)??stop(503,'Too many demo screens are open. Try again later.'));
   screen={key,kind,csrf:id(),desk:desks[kind],...(kind==='wire'?{amount:'1000.00',asked:new Map()}:kind==='schwab'?{code:newCode()}:{}),shown:null,before:null,open:null,login:null,result:null,message:'',account:null,registering:null};
  }
  // Use keeps the screen and its cookie; an answer keeps its own end.
  screens.delete(key);screens.set(key,screen);screen.network=network;screen.ends=now()+keep;
  res.setHeader('Set-Cookie',cookieName+'='+mine+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+keep/1000+(secure?'; Secure':''));return screen;
 }
 // What a phone gets when it opens the QR code of this screen.
 function wanted(screen,code){
  const both={desk:screen.desk,
   onOpen(){for(const other of [screen.shown,screen.before])if(other&&other!==code())other.end();Object.assign(screen,{shown:null,before:null,open:code(),message:''});publish(screen);},
   onEnd(why){if(screen.open!==code())return;clear(screen);if(screen.kind==='schwab')screen.code=newCode(screen.code);screen.message=why==='declined'?'The request was declined on the phone.':'That request ended without an answer.';publish(screen);}};
  if(screen.kind==='tv'){
   // The login page opens with a secret, not with the ticket on the screen. Whoever opened the
   // code has it, and that may be somebody who then sends the page on to another person.
   const login={secret:id(),screen,ends:now()+5*minute,network:code().network,challenges:0,account:null,done:false};screen.login=login;logins.set(login.secret,login);
   return {...both,company:'TV Demo',purpose:'Log in to TV Demo',asks:[{kind:'login',url:'https://'+host+'/tv/login/#'+login.secret}],
    // A phone that can log in inside Passli does it here, without the page. `caller` is its network.
    // Only the passkey made on this page is asked for. Without one, an ID that nobody has says so:
    // an empty list would mean any passkey of this address, also a deleted one or Northstar's.
    async onPasskey(caller){usable(login);const {requestId,options}=await challenge(login),mine=passkeyOf(screen),near=isNear(login,caller);login.request=requestId;return {challenge:options.challenge,rp_id:options.rpId,allow:[mine?.id??id(16)],...(near===undefined?{}:{same_network:near})};},
    async onLogin({credential}){usable(login);const requestId=login.request;login.request=null;await check(login,{requestId,response:credential});}};
  }
  if(screen.kind==='schwab'){
   const said=screen.code;
   return {...both,company:'Schwab demonstration',purpose:'Check this call',about:'The agent must say this code: '+said,notice:bankNotice,
    asks:[{kind:'sign',title:'This call',text:'I am on a call with the Schwab demonstration. The agent told me the code '+said+'.\n\nThis says only who I am on this call. It approves no payment and changes no account.'}],
    onAnswer({signature}){Object.assign(screen,{open:null,result:{ends:now()+keep,signed:receipt(signature)}});publish(screen);}};
  }
  if(screen.kind==='wire'){
   const {amount,shown,level}=wireDetails(screen.amount);
   return {...both,company:'Bank Wire demonstration',purpose:'Approve a wire of '+shown,about:'To '+wireTo+'. '+wireAccount,notice:bankNotice,
    asks:[{kind:'sign',title:'Wire of '+shown,text:'Send '+shown+' to '+wireTo+'.\n'+wireAccount+'.\n\nThis is a demonstration. No money moves.'}],
    onAnswer({signature}){Object.assign(screen,{open:null,result:{ends:now()+keep,wire:{amount:shown,level},signed:receipt(signature)}});publish(screen);}};
  }
  return {...both,company:'Quillmere Hotel',purpose:'Check in',about:'Reservation QM-2041, two nights',notice:'This is a demo. Everything is deleted within 30 minutes. No card is billed. The card number is never stored, only its last 4 digits.',
   asks:[...hotelItems,{kind:'card',required:true,for:'your stay and extras',limit:{amount:'600.00',currency:'USD'},until:new Date(now()+14*86400000).toISOString().slice(0,10),processor:{name:processor.name,key:processor.publicKey}},
    {kind:'id',required:true,facts:['name','over_21','valid_until'],sample:{issuer:issuer.name,name:issuer.holder}},{kind:'sign',title:'Terms of your stay',text:hotelTerms}],
   onAnswer({answers,signature,requestText}){
    const received=[];for(const {item,value} of answers.filter(({kind})=>kind==='info')){const parts=partsOf(item,value);if(!parts.length)stop(400,'This item is empty: '+words[item]+'.');received.push({item,label:words[item],value:parts.join(', ')});}
    const sent=answers.find(({kind})=>kind==='id').value;let checked;
    if(sent?.sample===true)checked={signed:true,issuer:issuer.name,facts:issuer.check(issuer.issue(['name','over_21','valid_until']))};
    else{const parts=partsOf('typed',sent?.typed);if(!parts.length)stop(400,'The ID could not be read.');checked={signed:false,typed:parts.join(', ')};}
    const ask=JSON.parse(requestText).asks.find(({kind})=>kind==='card'),card={...processor.tokenize({requestText,sealed:answers.find(({kind})=>kind==='card').sealed}),limit:ask.limit,until:ask.until,billed:[]};
    Object.assign(screen,{open:null,result:{firstName:received[0].value.split(/\s+/)[0].slice(0,40),room:'412',ends:now()+keep,office:{received,card,id:checked,terms:{title:'Terms of your stay',text:hotelTerms,signedAt:signature.signedAt,level:signature.level,key:signature.fingerprint}}}});publish(screen);
   }};
 }
 /** A QR code is new every minute, works for one phone, and is for this screen. */
 function shownCode(screen){
  if(screen.result||screen.open)return null;
  if(!screen.shown||screen.shown.at+turn<=now()){let code;code=desk.start(()=>wanted(screen,()=>code));code.at=now();code.network=screen.network;screen.before?.end();screen.before=screen.shown;screen.shown=code;}
  return screen.shown;
 }
 // The screen itself learns only that it is done and a first name.
 function view(screen){
  const code=shownCode(screen),{result}=screen,wire=screen.kind==='wire'&&wireDetails(screen.amount);
  return {kind:screen.kind,csrf:screen.csrf,mode,desk:screen.desk,message:screen.message,state:result?'done':screen.open?'opened':'waiting',...(code?{qr:'/api/scan/qr?ticket='+code.ticket,app:appLink(code.link),turnsIn:Math.max(0,code.at+turn-now())}:{}),...(screen.kind==='tv'?{passkey:passkeyOf(screen)?.id??null}:{}),...(wire?{amount:wire.amount,level:wire.level}:{}),...(screen.kind==='schwab'?{code:screen.code}:{}),...(result?.signed?{signed:result.signed,wire:result.wire}:{}),...(result?.firstName!==undefined?{firstName:result.firstName,...(result.room?{room:result.room}:{})}:{})};
 }
 function publish(screen){for(const res of listeners.get(screen.key)||[])if(screens.has(screen.key))res.write('data: '+JSON.stringify(view(screen))+'\n\n');else res.end();}
 const passkeys=createRPPasskeys({origin,name:'TV Demo',algorithms:ordinaryPasskeyAlgorithms,now,ledger:{
  passkey:key=>keys.get(key)??null,passkeys:account=>[...keys.values()].filter(value=>value.account===account),
  completePasskey({credential,account,register=false,previousCounter}){
   if(register){if(accounts.size>=maxAccounts)stop(503,'Too many demo accounts. Try again later.');if(keys.has(credential.id))stop(400,'This passkey is in use.');accounts.set(account,{id:account,ends:now()+keep});keys.set(credential.id,{...credential,account});}
   else{const old=keys.get(credential.id);if(!old||old.account!==account||old.counter!==previousCounter)stop(400,'This passkey changed. Try again.');keys.set(credential.id,{...credential,account});}
   return {account};
  },
 }});
 // The TV page's own account: made by "Create a passkey", for the browser that shows the page.
 const passkeyOf=screen=>screen.account&&accounts.has(screen.account)?[...keys.values()].find(({account})=>account===screen.account):undefined;
 function forget(account){accounts.delete(account);for(const [key,value] of keys)if(value.account===account)keys.delete(key);}
 function loggedIn(login){const {screen}=login;login.done=true;screen.open?.end();screen.open=null;screen.login=null;screen.result={account:login.account,ends:Math.min(now()+keep,accounts.get(login.account)?.ends??0)};publish(screen);}
 // The screen counts from when it showed the code. If it changed its address since then, both must
 // say the same. Undefined when it can't be known: the phone warns only for false.
 const isNear=(login,network)=>{const was=sameNetwork(login.network,network);return was===sameNetwork(login.screen.network,network)?was:undefined;};
 function usable(login){
  if(logins.get(login.secret)!==login||login.ends<=now())stop(410,'This login ended. Scan the QR code on the TV again.');
  if(login.done)stop(409,'This passkey was used already. Look at the TV.');
 }
 async function challenge(login){if(++login.challenges>maxChallenges)stop(429,'Too many tries. Scan the QR code on the TV again.');return passkeys.options({operation:'login'},login.secret,null);}
 async function verified(answer,owner){
  try{return await passkeys.verify(answer,owner,null);}
  catch(error){if(error.plain)throw error;stop(400,error.code==='PASSKEY_NOT_REGISTERED'?'TV Demo does not know this passkey. Create a new one on its page.':'The passkey could not be checked. Try again.');}
 }
 // One scan and one passkey: nothing more is asked, on any network.
 async function check(login,answer){
  const done=await verified(answer,login.secret);usable(login);login.account=done.account;loggedIn(login);
 }
 async function loginCall(req,path,body){
  if(!token(body.login))stop(400,'This link is not complete. Scan the QR code on the TV again.');
  const login=logins.get(body.login);if(!login||login.ends<=now())stop(410,'This login ended. Scan the QR code on the TV again.');
  if(path==='/api/scan/login/state')return {done:login.done};
  usable(login);
  if(path==='/api/scan/login/options')return challenge(login);
  if(path!=='/api/scan/login/verify')stop(404,'Not found.');
  await check(login,{requestId:body.requestId,response:body.response});
  return {done:true};
 }
 const cleanup=setInterval(sweep,5000);cleanup.unref();
 return {
  sweep,
  /** For tests: everything that is kept, as text. */
  kept:()=>JSON.stringify([[...screens.values()].map(({shown,before,open,login,...screen})=>screen),[...accounts.values()],[...keys.values()],processor.kept()]),
  close(){clearInterval(cleanup);passkeys.close();for(const entries of listeners.values())for(const res of entries)res.end();listeners.clear();},
  async handle(req,res,path){
   const phone=path.startsWith('/.well-known/passli-request/');
   if(path==='/scan-passkey.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end('export '+passkeyCeremony.toString());return true;}
   if(path==='/tv/phone'||path==='/tv/phone/'){res.writeHead(303,{Location:'/tv/'});res.end();return true;}
   if(!phone&&!path.startsWith('/api/scan/'))return false;
   const send=(status,text)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(text);return true;},json=(status,value)=>send(status,JSON.stringify(value));
   try{
    sweep();
    if(phone){if(req.method!=='POST')return json(405,{error:'Method not allowed.'});const {status,body}=await desk.phone(path,await readBody(req,65536),networkOf(req,addressHeader));return send(status,body);}
    const url=new URL(req.url,origin),ownPage=()=>{if(req.method!=='POST')stop(405,'Method not allowed.');if(req.headers.origin!==origin)stop(403,'Open this page again.');};
    if(path.startsWith('/api/scan/login/')){ownPage();return json(200,await loginCall(req,path,await readBody(req,32768)));}
    const kind=Object.hasOwn(desks,url.searchParams.get('demo'))?url.searchParams.get('demo'):'hotel';
    if(req.method==='GET'&&path==='/api/scan/qr'){
     const value=cookie(req),own=token(value)?Object.keys(desks).map(name=>screens.get(digest(value).toString('hex')+name)):[],code=own.flatMap(screen=>[screen?.shown,screen?.before]).find(each=>each&&each.ticket===url.searchParams.get('ticket'));
     if(!code)stop(404,'This QR code ended.');res.writeHead(200,{'Content-Type':'image/svg+xml'});res.end(qrSvg(appLink(code.link),'M'));return true;
    }
    const screen=screenFor(req,res,kind);
    if(req.method==='GET'){
     if(path==='/api/scan/state')return json(200,view(screen));
     // The head office's side of the demo. A real one would never be in the lobby.
     if(path==='/api/scan/office')return json(200,screen.result?.office?{...screen.result.office,deletedAt:screen.result.ends}:{});
     if(path!=='/api/scan/events')return json(404,{error:'Not found.'});
     res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no',Connection:'keep-alive'});res.write('data: '+JSON.stringify(view(screen))+'\n\n');
     const entries=listeners.get(screen.key)||new Set();listeners.set(screen.key,entries);entries.add(res);const beat=setInterval(()=>res.write(': keepalive\n\n'),25000);beat.unref();
     res.once('close',()=>{clearInterval(beat);entries.delete(res);if(!entries.size&&listeners.get(screen.key)===entries)listeners.delete(screen.key);});return true;
    }
    ownPage();if(req.headers['x-demo-csrf']!==screen.csrf)stop(403,'Reload this page.');const body=await readBody(req,['/api/scan/signed','/api/scan/passkey/verify'].includes(path)?65536:4096);
    if(path==='/api/scan/restart'){
     // Start again: the answer is deleted now, and every QR code of this screen ends.
     const {amount}=wireDetails(kind==='wire'?body.amount??screen.amount:undefined);
     clear(screen,true);screen.message='';
     if(kind==='wire'){screen.asked=new Map();screen.amount=amount;}if(kind==='schwab')screen.code=newCode(screen.code);
     publish(screen);return json(200,view(screen));
    }
    if(kind==='tv'&&path.startsWith('/api/scan/passkey/')){
     const owner='page '+screen.key,mine=passkeyOf(screen);
     if(path==='/api/scan/passkey/delete'){
      if(mine){const {account}=mine;forget(account);screen.account=null;for(const other of screens.values())if(other.result?.account===account){clear(other,true);publish(other);}}
      publish(screen);return json(200,view(screen));
     }
     if(mine)stop(409,'This page has a passkey already.');
     if(path==='/api/scan/passkey/options'){
      // One open registration for each page, so that no page can fill the list of challenges that all share.
      if(!(screen.registering?.ends>now())){const {requestId,options}=await passkeys.options({operation:'register',createAccount:true},owner,null);screen.registering={ends:now()+4*minute,given:{requestId,options:{...options,user:{...options.user,name:'Viewer',displayName:'Viewer'}}}};}
      return json(200,screen.registering.given);
     }
     if(path==='/api/scan/passkey/verify'){
      screen.registering=null;const {account}=await verified({requestId:body.requestId,response:body.response},owner);
      // Another tab of this browser may have been faster, or the screen is gone.
      if(passkeyOf(screen)||screens.get(screen.key)!==screen){forget(account);stop(409,'This page has a passkey already.');}
      // A request that a phone has open was made without it.
      screen.account=account;publish(screen);return json(200,view(screen));
     }
    }
    // The same wire, signed in the browser: an AuthZ 2.0 request for the Passli extension.
    if(kind==='wire'&&path==='/api/scan/ask'){
     if(screen.result||screen.open)stop(409,'This wire is being approved already.');
     for(const [key,{ends}] of screen.asked)if(ends<=now())screen.asked.delete(key);if(screen.asked.size>=20)stop(429,'Too many tries. Wait a minute.');
     const {amount,shown,level}=wireDetails(screen.amount),exp=Math.floor(now()/1000)+300,name=id(16),request=JSON.stringify({v:2,rpId:host,signer:'personal',nonce:id(16),exp,...(level>1?{min_level:level}:{}),authorization_details:[{type:'transfer',amount,currency:'USD',to:wireTo,reference:wireAccount}]});
     screen.asked.set(name,{request,level,shown,ends:exp*1000});return json(200,{id:name,request});
    }
    if(kind==='wire'&&path==='/api/scan/signed'){
     const mine=screen.asked,asked=mine.get(body.id),end=()=>stop(410,'This request ended. Try again.');mine.delete(body.id);if(!asked||asked.ends<=now())end();
     const check=async fresh=>checkPersonalSignature({requestText:asked.request,origin,signature:typeof body.result==='string'?JSON.parse(body.result):body.result,timeKeys:await signatureKeys(fresh).catch(()=>stop(503,'The signature could not be checked now. Try again.')),minLevel:asked.level});let signature;
     // Passli may have a new time-stamp key since the last read.
     try{signature=await check(false).catch(error=>{if(error.code!=='SCAN_TIME_INVALID')throw error;return check(true);});}catch(error){if(error.plain)throw error;stop(400,'The bank refused this signature.');}
     // The amount may have changed, or the phone may have been faster, while the keys were read.
     if(screen.asked!==mine||screens.get(screen.key)!==screen)end();
     if(screen.result)stop(409,'This wire was approved already.');
     clear(screen);Object.assign(screen,{message:'',result:{ends:now()+keep,wire:{amount:asked.shown,level:asked.level},signed:receipt(signature)}});publish(screen);return json(200,view(screen));
    }
    if(path==='/api/scan/bill'){
     const {card}=screen.result?.office??{},bill={stay:['Two nights and tax',42336],extras:['Extras',25000]}[body.what];if(!card||!bill)stop(410,'There is nothing to bill.');
     processor.bill(card.token,bill[1]);card.billed.push({for:bill[0],amount:(bill[1]/100).toFixed(2)});return json(200,{billed:card.billed});
    }
    return json(404,{error:'Not found.'});
   }catch(error){if(!res.headersSent)return json(error.plain?error.status:400,{error:error.plain?error.message:'The demo could not do this. Try again.'});res.end();return true;}
  },
 };
}
