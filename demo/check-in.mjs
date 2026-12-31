import {createHash,randomBytes,randomInt,scrypt,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {promisify} from 'node:util';
import {qrSvg} from './qr.mjs';
import {partsOf} from './scan-text.mjs';
import {createScanDesk,signLink} from './native-runtime/packages/scan-request-company.mjs';
import {createRPPasskeys,ordinaryPasskeyAlgorithms} from './native-runtime/scripts/fedcm/rp-passkeys.mjs';
import {passkeyCeremony} from './native-runtime/scripts/fedcm/rp-passkey-ceremony.mjs';

// Two made-up companies with a sign on the wall: a hotel and an airline. The sign's QR code never changes
// and could be printed. A phone with Passli makes its own request here and its owner approves once, with a
// passkey or with a saved password that becomes one. Everybody else comes to the ordinary page.
// Each company is a site of its own, with its own host name, passkeys and passwords. Everything here is
// only in this process's memory, for 30 minutes at most.
const minute=60000,keep=30*minute,codeFor=5*minute,most=2000,mostOfNetwork=100,mostTries=10,mostTriesOfNetwork=60,mostKeys=5;
const input=(name,label,more={})=>({name,label,autocomplete:'off',...more});
const items={
 name:{label:'Full name',inputs:[input('fullName','Full name',{autocomplete:'name'})]},
 address:{label:'Home address',inputs:[input('street','Street address',{autocomplete:'street-address'}),input('city','City',{autocomplete:'address-level2'}),input('region','State',{autocomplete:'address-level1'}),input('postalCode','ZIP code',{autocomplete:'postal-code'})]},
 phone:{label:'Cell phone',inputs:[input('phoneNumber','Cell phone',{autocomplete:'tel',type:'tel'})]},
 email:{label:'Email',inputs:[input('email','Email',{autocomplete:'email',type:'email'})]},
 known_traveler:{label:'Known Traveler Number',inputs:[input('knownTravelerNumber','Known Traveler Number')]},
};
const pick=list=>list[randomInt(list.length)];
/** The companies: only words and pictures. What they do is the same. */
export const companies={
 hotel:{id:'hotel',name:'Quillmere Hotel',logo:'demo-hotel.svg',asks:[['name',true],['address',true],['phone',true],['email',false]],
  booking:()=>({title:'Room '+randomInt(2,9)+String(randomInt(1,30)).padStart(2,'0'),about:'Friday to Sunday, two nights',facts:[['Reservation','QM-'+randomInt(1000,10000)]]})},
 airlines:{id:'airlines',name:'Demo Airlines',logo:'demo-airlines.svg',asks:[['name',true],['email',true],['phone',true],['known_traveler',false]],
  booking:()=>({title:'Seat '+randomInt(8,30)+pick(['A','B','C','D','E','F']),about:'Flight DEMO 27, Springfield to Riverton',facts:[['Gate','B'+randomInt(1,10)],['Boards','10:20 AM'],['Leaves','10:55 AM']]})},
};
export const sentence='Scan this QR code to check in';
const secret=()=>randomBytes(32).toString('base64url'),digest=value=>createHash('sha256').update(value).digest('hex'),isSecret=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
const stop=(status,message)=>{throw Object.assign(Error(message),{status,plain:true});};
const locked=promisify(scrypt),hashOf=(password,salt)=>locked(password,salt,32);
const html=value=>String(value).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const file=name=>readFileSync(new URL('./public/'+name,import.meta.url));
/** The user handle of an account, in the form of its passkeys. */
const handleOf=account=>Buffer.from(account).toString('base64url');

/** One company's whole site. `origin` is where its pages are; `host` is its name on the internet, the one on the sign. */
export function createCheckIn({company,origin,host,home='/',version='',now=Date.now,networkOf=()=>null,readBody}){
 const secure=origin.startsWith('https:'),cookieName=(secure?'__Host-':'')+'passli-demo-'+company.id,site='https://'+host;
 // `pages` are browsers, under the hash of their cookie. `codes` are the end pages that a phone may open once.
 // `accounts` are {id, username?, salt?, hash?, booking, ends}, and `keys` the public keys of their passkeys.
 const pages=new Map(),codes=new Map(),accounts=new Map(),keys=new Map(),tries=new Map();
 const forget=id=>{accounts.delete(id);for(const [key,value] of keys)if(value.account===id)keys.delete(key);};
 const old=map=>{for(const [key,value] of map)if(value.ends<=now())map.delete(key);};
 function sweep(){for(const account of [...accounts.values()])if(account.ends<=now())forget(account.id);old(pages);old(codes);old(tries);for(const page of pages.values()){if(page.stay?.ends<=now())page.stay=null;if(page.account&&!accounts.has(page.account))page.account=null;}desk.sweep();}
 const put=(map,key,value)=>{map.delete(key);if(map.size>=most)map.delete(map.keys().next().value);map.set(key,value);};
 const keysOf=account=>[...keys.values()].filter(value=>value.account===account),byName=username=>[...accounts.values()].find(account=>account.username===username);
 function newAccount(more={}){if(accounts.size>=most)stop(503,'Too many demo accounts. Try again later.');const account={id:randomBytes(16).toString('base64url'),booking:company.booking(),ends:now()+keep,...more};accounts.set(account.id,account);return account;}
 function addKey(account,key){if(keys.has(key.id))stop(400,'This passkey is in use.');if(keysOf(account).length>=mostKeys)stop(409,'This account has enough passkeys.');keys.set(key.id,{...key,account});}
 const passkeys=createRPPasskeys({origin,name:company.name,algorithms:ordinaryPasskeyAlgorithms,now,ledger:{
  passkey:id=>keys.get(id)??null,passkeys:keysOf,
  completePasskey({credential,account,register=false,previousCounter}){
   if(register){if(!accounts.has(account))stop(410,'This account ended.');addKey(account,credential);}
   else{const was=keys.get(credential.id);if(!was||was.account!==account||was.counter!==previousCounter)stop(400,'This passkey changed. Try again.');keys.set(credential.id,{...credential,account});}
   return {account};
  }}});

 // A name and a password, on the page or from a phone: the same check and the same limits.
 function count(key,max){const seen=tries.get(key);if(!seen){put(tries,key,{count:1,ends:now()+10*minute});return;}if(++seen.count>max)stop(429,'Too many tries. Try again in ten minutes.');}
 async function passwordOf(username,password,network){
  if(typeof username!=='string'||typeof password!=='string'||!username||username.length>200||!password||password.length>200)return null;
  count('name '+username,mostTries);if(network)count('network '+network,mostTriesOfNetwork);
  const account=byName(username),hash=await hashOf(password,account?.salt??'none');
  return account?.hash&&timingSafeEqual(hash,account.hash)&&accounts.has(account.id)?account:null;
 }

 /** What the company keeps of the values: only what it asked for, as text. */
 const received=values=>company.asks.flatMap(([item,required])=>{const parts=partsOf(item,values[item]);if(!parts.length){if(required)stop(400,'This is missing: '+items[item].label+'.');return [];}return [{label:items[item].label,value:parts.join(', ')}];});
 const stayOf=(info,account,more={})=>({...(account?.booking??company.booking()),info,ends:Math.min(now()+keep,account?.ends??Infinity),...more});
 function room(network){if(network&&[...pages.values(),...codes.values()].filter(each=>each.network===network&&(each.stay||each.code)).length>=mostOfNetwork)stop(429,'Too many check-ins from this network. Try again later.');}
 const desk=createScanDesk({host,timeKeys:async()=>[],now,sign:network=>{let password=null;return {
  company:company.name,purpose:'Check in',notice:'This is a demo. Everything is deleted within 30 minutes.',
  asks:[...company.asks.map(([item,required])=>({kind:'info',item,required})),{kind:'passkey',rp_id:host,password:true}],
  storedKey:id=>keys.get(id)?.publicKey??null,
  async onPassword({username,password:value}){const account=await passwordOf(username,value,network);if(!account)return null;password=account.id;return {user:{id:handleOf(account.id)}};},
  onAnswer({answers,passkey}){
   const account=accounts.get(passkey.isNew?password:keys.get(passkey.id)?.account);if(!account||passkey.isNew&&passkey.userId!==handleOf(account.id))stop(410,'This account ended.');
   const info=received(Object.fromEntries(answers.map(({item,value})=>[item,value])));room(network);
   if(passkey.isNew)addKey(account.id,{id:passkey.id,publicKey:passkey.coseKey,counter:0,transports:['internal','hybrid'],userHandle:handleOf(account.id)});
   const code=secret();put(codes,digest(code),{code:true,network,account:account.id,stay:stayOf(info,account,{passkeyMade:passkey.isNew}),ends:now()+codeFor});
   return {open:site+'/checked-in/#'+code};
  }};}});

 const cookie=req=>req.headers.cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 function pageFor(req,res,network){
  const value=cookie(req),known=isSecret(value)&&pages.has(digest(value)),mine=known?value:secret(),key=digest(mine);let page=pages.get(key);
  if(!page){if(network&&[...pages.values()].filter(other=>other.network===network).length>=mostOfNetwork)stop(429,'Too many demo pages are open on this network. Try again later.');page={key,account:null,stay:null,registering:null};}
  put(pages,key,page);page.network=network;page.ends=now()+keep;
  res.setHeader('Set-Cookie',cookieName+'='+mine+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+keep/1000+(secure?'; Secure':''));return page;
 }
 const view=page=>{const account=accounts.get(page.account);return {login:account?.username??null,passkeys:keysOf(account?.id).map(({id})=>id),stay:page.stay};};
 async function call(req,res,path,body,network){
  const page=pageFor(req,res,network),account=accounts.get(page.account),owner='page '+page.key;
  if(path==='state')return view(page);
  // The code from the phone works once, and logs this browser in.
  if(path==='arrive'){const at=isSecret(body.code)?digest(body.code):null,found=at&&codes.get(at);if(!found)stop(410,'This page was opened already, or it ended.');codes.delete(at);page.stay=found.stay;page.account=found.account;return view(page);}
  if(path==='check-in'){const info=received(body);if(!page.stay)room(network);page.stay=stayOf(info,account);return view(page);}
  if(path==='delete'){page.stay=null;return view(page);}
  // Only a made-up login: nobody's own password can get here.
  if(path==='join'){
   if(account?.username)stop(409,'This page has a login already.');
   if(!/^guest-\d{6}$/.test(body.username)||!/^[a-z0-9]{5}(?:-[a-z0-9]{5}){3}$/.test(body.password))stop(400,'Use the made-up user name and password.');
   const salt=randomBytes(16),hash=await hashOf(body.password,salt);if(byName(body.username))stop(409,'This user name is taken. Reload the page for another one.');
   const mine=accounts.get(page.account);if(mine?.username)stop(409,'This page has a login already.');
   if(mine)Object.assign(mine,{username:body.username,salt,hash});else page.account=newAccount({username:body.username,salt,hash}).id;return view(page);
  }
  if(path==='login'){const found=await passwordOf(body.username,body.password,network);if(!found)stop(400,'This user name or password is not right.');page.account=found.id;return view(page);}
  if(path==='logout'){page.account=null;page.stay=null;return view(page);}
  const checked=async(who,token)=>{try{return await passkeys.verify({requestId:body.requestId,response:body.response},owner,who,token);}catch(error){if(error.plain)throw error;return stop(400,error.code==='PASSKEY_NOT_REGISTERED'?company.name+' does not know this passkey.':'The passkey could not be checked. Try again.');}};
  // One open question for each page, so that no page can fill the list of challenges that all share.
  if(path==='passkey/login-options'){if(!(page.asked?.ends>now()))page.asked={ends:now()+4*minute,given:await passkeys.options({operation:'login'},owner,null)};return page.asked.given;}
  if(path==='passkey/login'){page.asked=null;page.account=(await checked(null)).account;return view(page);}
  if(path==='passkey/delete'){if(account){if(account.username)for(const {id} of keysOf(account.id))keys.delete(id);else{forget(account.id);page.account=null;}}return view(page);}
  if(path==='passkey/options'){
   if(account&&keysOf(account.id).length)stop(409,'This page has a passkey already.');
   if(!(page.registering?.ends>now()&&page.registering.account===page.account&&account)){
    const mine=account??newAccount();page.account=mine.id;const {requestId,options}=await passkeys.options({operation:'register'},owner,mine.id,owner),name=mine.username??'Guest';
    page.registering={account:mine.id,ends:now()+4*minute,given:{requestId,options:{...options,user:{...options.user,name,displayName:name}}}};
   }
   return page.registering.given;
  }
  if(path==='passkey/verify'){page.registering=null;if(!account)stop(410,'This took too long. Try again.');await checked(account.id,owner);return view(page);}
  return stop(404,'Not found.');
 }

 // The pages. The company's words go into them once, here.
 const form=company.asks.map(([item,required])=>items[item].inputs.map(({name,label,...more})=>`<label>${html(label)}${required?'':' (optional)'}<input name="${item}.${name}" maxlength="200" ${Object.entries(more).map(([key,value])=>key+'="'+html(value)+'"').join(' ')}${required?' required':''}></label>`).join('')).join('');
 const words={NAME:html(company.name),ID:company.id,SENTENCE:sentence,LINK:html(signLink(host)),HOME:html(home),FORM:form,DEMO_VERSION:version},fill=name=>Buffer.from(file(name).toString().replace(/\{\{([A-Z_]+)\}\}/g,(all,word)=>words[word]??all));
 const page=name=>['text/html; charset=utf-8',fill(name)],files=new Map([['/',page('check-in-sign.html')],['/demo-login/',page('check-in-login.html')],['/check-in/',page('check-in-page.html')],['/checked-in/',page('check-in-done.html')],
  ['/check-in.js',['text/javascript; charset=utf-8',file('check-in.js')]],['/check-in.css',['text/css; charset=utf-8',file('check-in.css')]],['/passkey.js',['text/javascript; charset=utf-8','export '+passkeyCeremony.toString()]],
  ['/logo.svg',['image/svg+xml',file(company.logo)]],['/sign.svg',['image/svg+xml',qrSvg(signLink(host),'M')]],
  // The file that shows whose site this is, and from which passli.app/make-a-sign makes this very code.
  ['/.well-known/passli-sign.json',['application/json; charset=utf-8',JSON.stringify({v:1,name:company.name,logo:site+'/logo.svg',sentence,page:site+'/check-in/'},null,1)]]]);
 return {host,origin,sweep,close(){passkeys.close();},
  /** For tests: everything that is kept. */
  kept:()=>[[...pages.values()],[...codes.values()],[...accounts.values()],[...keys.values()]],
  async handle(req,res,path){
   const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(typeof value==='string'?value:JSON.stringify(value));};
   try{
    const found=files.get(path);
    if(found){if(!['GET','HEAD'].includes(req.method))return json(405,{error:'Method not allowed.'});res.writeHead(200,{'Content-Type':found[0]});res.end(req.method==='HEAD'?undefined:found[1]);return;}
    if(files.has(path+'/')){res.writeHead(303,{Location:path+'/'});res.end();return;}
    sweep();const network=networkOf(req);
    if(path==='/.well-known/passli-request'||path.startsWith('/.well-known/passli-request/')){if(req.method!=='POST')return json(405,{error:'Method not allowed.'});const {status,body}=await desk.phone(path,await readBody(req,65536),network);return json(status,body);}
    if(!path.startsWith('/api/'))return json(404,{error:'Not found.'});
    if(req.method!=='POST')return json(405,{error:'Method not allowed.'});if(req.headers.origin!==origin)return json(403,{error:'Open this page again.'});
    return json(200,await call(req,res,path.slice(5),await readBody(req,65536),network));
   }catch(error){if(!error.plain)console.error('Check-in demo:',error?.message);if(!res.headersSent)return json(error.plain?error.status:400,{error:error.plain?error.message:'The demo could not do this. Try again.'});res.end();}
  }};
}

/**
 * Both sites, for one server. On the internet each has its own host name, and edge-worker.mjs sends its pages
 * here under /at/<company>/. On a computer they are demo-hotel.localhost and demo-airlines.localhost.
 */
export function createCheckIns({origin,...more}){
 const url=new URL(origin),secure=url.protocol==='https:',port=url.port?':'+url.port:'',sites=new Map(Object.values(companies).map(company=>{
  const host='demo-'+company.id+'.passli.app',at=secure?'https://'+host:'http://demo-'+company.id+'.localhost'+port;return [company.id,createCheckIn({company,host,origin:at,home:origin+'/',...more})];}));
 return {sites,sweep(){for(const site of sites.values())site.sweep();},close(){for(const site of sites.values())site.close();},
  async handle(req,res,path){
   const behind=/^\/at\/([a-z]+)(\/.*)$/.exec(path),local=secure?null:/^demo-([a-z]+)\.localhost(?::\d+)?$/.exec(req.headers.host??''),site=sites.get(behind?.[1]??local?.[1]);
   if(site){await site.handle(req,res,behind?behind[2]:path);return true;}
   // The old address of the hotel, and the start page's links.
   const name=/^\/(hotel|airlines)(?:\/.*)?$/.exec(path)?.[1];if(name){res.writeHead(303,{Location:sites.get(name).origin+'/'});res.end();return true;}
   return false;
  }};
}
