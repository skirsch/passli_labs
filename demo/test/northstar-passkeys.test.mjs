import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {encodeCBOR} from '@levischuck/tiny-cbor';
import {mkdtemp,rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDemo} from '../server.mjs';
import {pair,defaultAlgorithmPolicies} from './native-support.mjs';

const origin='https://demo.passli.app',rpID='demo.passli.app',b64=v=>Buffer.from(v).toString('base64url'),hash=v=>createHash('sha256').update(v).digest(),raw=v=>new Uint8Array(Buffer.from(v,'base64url'));
// A made-up authenticator, as any browser's own passkeys.
function authenticator(type='ES256'){
 const ec=type==='ES256',keys=ec?generateKeyPairSync('ec',{namedCurve:'prime256v1'}):generateKeyPairSync('ed25519'),jwk=keys.publicKey.export({format:'jwk'}),id=randomBytes(32);let userHandle;
 const cose=encodeCBOR(new Map(ec?[[1,2],[3,-7],[-1,1],[-2,raw(jwk.x)],[-3,raw(jwk.y)]]:[[1,1],[3,-8],[-1,6],[-2,raw(jwk.x)]]));
 return {id:b64(id),
  register(options){userHandle=options.user.id;const length=Buffer.alloc(2);length.writeUInt16BE(id.length);const data=Buffer.concat([hash(rpID),Buffer.from([0x45]),Buffer.alloc(20),length,id,Buffer.from(cose)]);
   return {id:b64(id),rawId:b64(id),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(JSON.stringify({type:'webauthn.create',challenge:options.challenge,origin})),attestationObject:b64(encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',new Uint8Array(data)]]))),transports:['internal']}};},
  login(options,{from=origin,bad=false}={}){const client=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:options.challenge,origin:from})),data=Buffer.concat([hash(rpID),Buffer.from([5]),Buffer.alloc(4)]),signature=sign(ec?'sha256':null,Buffer.concat([data,hash(client)]),keys.privateKey);if(bad)signature[signature.length-1]^=1;
   return {id:b64(id),rawId:b64(id),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(client),authenticatorData:b64(data),signature:b64(signature),userHandle}};},
 };
}
async function site(t,{database=':memory:',now=Date.now}={}){
 const root=pair('provider','ml-dsa-87'),assuranceFor=()=>({schema:'passli:loa:four:v1',requiredLevel:1,achievedLevel:1,factors:['registered-device'],policyRevision:'1'});
 const server=createDemo({origin,mode:'real',database,now,nativeIdentity:{path:database,provider:{issuer:'https://api.passli.app',roots:[root.key]},cookieKey:Buffer.alloc(32,7),algorithmPolicies:defaultAlgorithmPolicies,assuranceFor,requireThreeKeys:true,signerPolicyFor:()=>({user:{minimum:2,revision:'0'},rp:{minimum:2,revision:'0'}})}});
 const close=async()=>{if(server.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}};
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(close);const base='http://127.0.0.1:'+server.address().port;
 async function client(){
  const cookies=new Map();let csrf;
  const request=async(path,body,headers={})=>{const response=await fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),...(body?{'Content-Type':'application/json',Origin:origin,'X-Demo-CSRF':csrf||''}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});for(const value of response.headers.getSetCookie()){const [k,v]=value.split(';')[0].split('=');cookies.set(k,v);}const data=await response.json();if(data.csrf)csrf=data.csrf;return {status:response.status,data};};
  const c={request,state:async()=>(await request('/api/northstar/state')).data,action:async(action,extra={})=>{const r=await request('/api/northstar/action',{action,...extra});assert.equal(r.status,200,JSON.stringify(r.data));return r.data;},
   ask:(operation,extra={})=>request('/api/northstar/passkey/options',{operation,...extra}),verify:(asked,response)=>request('/api/northstar/passkey/verify',{requestId:asked.data.requestId,response}),
   async register(key,extra={}){const asked=await c.ask('register',extra);assert.equal(asked.status,200,JSON.stringify(asked.data));return c.verify(asked,key.register(asked.data.options));},
   async login(key,options){const asked=await c.ask('login');assert.equal(asked.status,200,JSON.stringify(asked.data));return c.verify(asked,key.login(asked.data.options,options));}};
  await c.state();return c;
 }
 return {base,client,close};
}

for(const type of ['ES256','Ed25519'])test('a visitor creates an account with a '+type+' passkey and signs in again from another browser, also after a restart',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'northstar-passkey-')),database=join(directory,'demo.sqlite');
 let s=await site(t,{database});t.after(async()=>{await s.close();await rm(directory,{recursive:true,force:true});});const c=await s.client(),key=authenticator(type);
 assert.equal((await c.ask('register')).data.error,'IDENTITY_REGISTRATION_CONFIRMATION_REQUIRED','no account without asking for one');
 const asked=await c.ask('register',{createAccount:true});assert.equal(asked.data.options.rp.id,rpID);assert.equal(asked.data.options.rp.name,'Northstar');assert.deepEqual(asked.data.options.pubKeyCredParams.map(p=>p.alg),[-7,-8]);assert.equal((await c.state()).account,null);
 const made=await c.verify(asked,key.register(asked.data.options));assert.equal(made.status,200,JSON.stringify(made.data));assert.equal(made.data.account.passkeys,1);assert.equal(made.data.account.linked,false);
 assert.equal((await c.verify(asked,key.register(asked.data.options))).status,409,'one use');
 await c.action('notes-save',{notes:'Keep this'});await c.action('logout');assert.equal((await c.state()).account,null);
 await s.close();s=await site(t,{database});const other=await s.client(),signed=await other.login(key);
 assert.equal(signed.status,200,JSON.stringify(signed.data));assert.equal(signed.data.account.id,made.data.account.id);assert.equal(signed.data.account.notes,'Keep this');
 // The email shown on the page still works with the demo password.
 await other.action('logout');assert.equal((await other.action('password-login',{email:made.data.account.email,password:'demo'})).account.id,made.data.account.id);
});

test('an existing account gets passkeys, keeps its session and notes, and each passkey signs in to it',async t=>{
 const s=await site(t),c=await s.client(),first=authenticator(),second=authenticator('Ed25519');
 const account=(await c.action('password-login',{email:'existing@example.test',password:'demo'})).account;assert.equal(account.passkeys,0);await c.action('notes-save',{notes:'Mine'});
 assert.equal((await c.ask('login')).status,409,'signed in already');
 assert.equal((await c.ask('register',{createAccount:true})).status,409,'a new account is not made while signed in, nor the passkey added here');
 assert.equal((await c.register(first)).data.account.passkeys,1);const added=await c.register(second);assert.equal(added.data.account.passkeys,2);assert.equal(added.data.account.id,account.id);
 const again=await c.ask('register');assert.deepEqual(again.data.options.excludeCredentials.map(k=>k.id).sort(),[first.id,second.id].sort());
 assert.equal((await c.verify(again,first.register(again.data.options))).data.error,'PASSKEY_ALREADY_REGISTERED');
 for(const key of [first,second]){await c.action('logout');assert.deepEqual((({id,notes})=>({id,notes}))((await c.login(key)).data.account),{id:account.id,notes:'Mine'});}
});

test('a passkey is added only to the account and session that asked, in the browser that asked',async t=>{
 const s=await site(t),c=await s.client(),other=await s.client();
 await c.action('password-login',{email:'first@example.test',password:'demo'});
 for(const change of [()=>c.action('logout'),async()=>{await c.action('logout');await c.action('password-login',{email:'second@example.test',password:'demo'});},async()=>{await c.action('logout');await c.action('password-login',{email:'first@example.test',password:'demo'});}]){
  const key=authenticator(),asked=await c.ask('register');await change();const refused=await c.verify(asked,key.register(asked.data.options));
  assert.equal(refused.data.error,'IDENTITY_EXISTING_ACCOUNT_AUTHENTICATION_REQUIRED');assert.notEqual((await c.state()).account?.passkeys,1);
  if(!(await c.state()).account)await c.action('password-login',{email:'first@example.test',password:'demo'});
 }
 const key=authenticator(),asked=await other.ask('register',{createAccount:true});assert.equal((await c.verify(asked,key.register(asked.data.options))).data.error,'PASSKEY_CHALLENGE_INVALID');
 assert.equal((await other.request('/api/northstar/passkey/options',{operation:'login'},{Origin:'https://evil.example'})).status,409);
 assert.equal((await other.request('/api/northstar/passkey/options',{operation:'login'},{'X-Demo-CSRF':'wrong'})).status,409);
});

test('wrong passkeys do not sign in, and an open request in Passli is not disturbed',async t=>{
 const s=await site(t),c=await s.client(),key=authenticator();assert.equal((await c.register(key,{createAccount:true})).status,200);await c.action('logout');
 for(const [who,options] of [[key,{bad:true}],[key,{from:'https://evil.example'}]]){assert.equal((await c.login(who,options)).status,409);assert.equal((await c.state()).account,null);}
 const asked=await c.ask('login'),stranger=authenticator();stranger.register({challenge:'x',user:{id:'x'}});assert.equal((await c.verify(asked,stranger.login(asked.data.options))).data.error,'PASSKEY_NOT_REGISTERED');
 const open=await c.ask('login');await c.request('/api/identity/context');assert.equal((await c.request('/api/identity/handoff',{operation:'discover'})).status,200);
 assert.equal((await c.ask('login')).status,409);assert.equal((await c.verify(open,key.login(open.data.options))).status,409);assert.equal((await c.state()).pending,true);
 await c.action('cancel');assert.equal((await c.login(key)).status,200);
});

test('passkeys are forgotten with their account after 30 minutes',async t=>{
 let time=Date.now();const s=await site(t,{now:()=>time}),c=await s.client(),key=authenticator();const made=await c.register(key,{createAccount:true});assert.equal(made.status,200,JSON.stringify(made.data));
 time+=30*60000+1;assert.equal((await c.state()).account,null);assert.equal((await c.login(key)).data.error,'PASSKEY_NOT_REGISTERED');
});

test('the page creates an account, adds a passkey and signs in, with passkeys before the older way',async t=>{
 const s=await site(t),c=await s.client(),html=await (await fetch(s.base+'/northstar/')).text(),ids=new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]));
 const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(scripts,['/passkey-ceremony.js','/native-northstar.js']);
 assert.ok(html.indexOf('id="passkey-login"')<html.indexOf('Continue with Passli'));assert.match(html,/does not work in browsers paired with Passli recently; use a passkey there/);assert.doesNotMatch(html,/On your first visit, choose whether to link/);
 const elements=new Map(),el=id=>{if(!ids.has(id))return null;if(!elements.has(id))elements.set(id,{focus(){}});return elements.get(id);};let key=authenticator(),cancel=false;
 const credential=v=>({id:v.id,rawId:Buffer.from(v.rawId,'base64url'),type:v.type,getClientExtensionResults:()=>({}),response:{...Object.fromEntries(Object.entries(v.response).filter(([k])=>k!=='transports').map(([k,x])=>[k,Buffer.from(x,'base64url')])),getTransports:()=>['internal']}});
 const wire=o=>({...o,challenge:b64(o.challenge),...(o.user?{user:{...o.user,id:b64(o.user.id)}}:{})}),stop=()=>{if(cancel)throw Object.assign(Error('no'),{name:'NotAllowedError'});};
 const context=vm.createContext({location:{origin,hash:'',pathname:'/northstar/',search:''},document:{getElementById:el,querySelectorAll:()=>[]},URLSearchParams,Uint8Array,atob,btoa,window:{addEventListener(){}},
  navigator:{credentials:{create:async({publicKey})=>{stop();return credential(key.register(wire(publicKey)));},get:async({publicKey})=>{stop();return credential(key.login(wire(publicKey)));}}},
  fetch:async(path,options)=>{const r=await c.request(path,options?.body?JSON.parse(options.body):undefined);return {ok:r.status===200,status:r.status,headers:{get:()=>'application/json'},json:async()=>r.data};}});
 for(const path of scripts)vm.runInContext(path==='/passkey-ceremony.js'?await (await fetch(s.base+path)).text():readFileSync(new URL('../public'+path,import.meta.url),'utf8'),context);
 const until=async check=>{for(let i=0;i<200&&!check();i++)await new Promise(r=>setTimeout(r,10));assert.ok(check(),el('error').textContent||el('status').textContent);};
 await until(()=>el('signed-in').hidden===true);
 cancel=true;el('passkey-create').onclick();await until(()=>/cancelled/.test(el('error').textContent));assert.equal((await c.state()).account,null);cancel=false;
 el('passkey-create').onclick();await until(()=>el('status').textContent==='Your Northstar account is ready.');assert.equal(el('signed-in').hidden,false);assert.match(el('passkey-state').textContent,/^1 passkey can/);assert.equal(el('error').textContent,'');
 const id=(await c.state()).account.id;key=authenticator('Ed25519');el('passkey-add').onclick();await until(()=>el('status').textContent==='Passkey added.');assert.match(el('passkey-state').textContent,/^2 passkeys can/);
 el('logout').onclick();await until(()=>el('signed-in').hidden===true);el('passkey-login').onclick();await until(()=>el('status').textContent==='Signed in with your passkey.');assert.equal((await c.state()).account.id,id);
 el('logout').onclick();await until(()=>el('signed-in').hidden===true);key=authenticator();key.register({challenge:'x',user:{id:'x'}});el('passkey-login').onclick();await until(()=>/does not know this passkey/.test(el('error').textContent));
});
