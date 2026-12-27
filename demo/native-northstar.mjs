import {randomBytes} from 'node:crypto';
import {createNativeRPLedger} from './native-runtime/scripts/fedcm/native-rp-ledger.mjs';
import {createNativeRPOperations} from './native-runtime/scripts/fedcm/native-rp-operations.mjs';
import {createNativeRPHttp} from './native-runtime/scripts/fedcm/native-rp-http.mjs';
import {createNativeRPPolicy} from './native-runtime/scripts/fedcm/native-rp-policy.mjs';
import {createRPPasskeys,ordinaryPasskeyAlgorithms} from './native-runtime/scripts/fedcm/rp-passkeys.mjs';
import {passkeyCeremony} from './native-runtime/scripts/fedcm/rp-passkey-ceremony.mjs';
import {nativeNorthstarPage} from './native-northstar-page.mjs';

// The account store and cryptographic ledger share a SQLite transaction. Neither
// a provider assertion nor a browser-supplied account ID can establish a link.
export function createNativeNorthstar({db,origin,config,version,now=Date.now}){
 const random=()=>randomBytes(32).toString('base64url'),cookieName='__Host-northstar-native',lifetime=30*60000;
 const fail=()=>{throw Object.assign(Error('Northstar account or approval changed. Start again.'),{code:'IDENTITY_LOCAL_SESSION_REQUIRED'});};
 db.exec('CREATE TABLE IF NOT EXISTS ns_accounts(id TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS ns_browsers(id TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS ns_contexts(id TEXT PRIMARY KEY,browser TEXT NOT NULL); CREATE TABLE IF NOT EXISTS ns_passkeys(id TEXT PRIMARY KEY,account TEXT NOT NULL,value TEXT NOT NULL);');
 const read=(table,id)=>{const row=db.prepare('SELECT value FROM '+table+' WHERE id=?').get(id);return row?JSON.parse(row.value):null;};
 const write=(table,id,value)=>db.prepare('INSERT INTO '+table+' VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').run(id,JSON.stringify(value));
 const account=id=>{const a=read('ns_accounts',id);return a&&a.expires>now()?a:null;};
 const browser=req=>{const values=String(req.headers.cookie||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(cookieName+'='));return values.length===1?values[0].slice(cookieName.length+1):null;};
 const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
 const policy=config.policyProvider?createNativeRPPolicy({origin,...config.policyProvider}):null;
 const settings=policy?{...config,algorithmPolicies:policy.algorithmPolicies,assuranceFor:policy.assuranceFor,signerPolicyFor:policy.signerPolicyFor,requireThreeKeys:true}:config;
 let operations;
 const ledger=createNativeRPLedger({...settings,path:config.path||':memory:',database:db,site:origin,origin,now:()=>Math.floor(now()/1000),beforeTransition({transaction:t}){
  if(['link','unlink'].includes(t.operation)){const id=db.prepare('SELECT browser FROM ns_contexts WHERE id=?').get(t.context.sessionBinding)?.browser,w=id&&read('ns_browsers',id);if(!validSession(w)||w.session.id!==w.pending?.sessionID)fail();}
 },onTransition({transaction:t,result}){
  const c=t.context,id=db.prepare('SELECT browser FROM ns_contexts WHERE id=?').get(c.sessionBinding)?.browser,w=id&&read('ns_browsers',id),p=w?.pending;
  if(!p||p.expires<=now()||ledger.handoff(p.ticket,c.sessionBinding).transaction?.requestID!==t.requestID)fail();
  if(p.operation==='discover'?!['login','create_account'].includes(t.operation):p.operation!==t.operation)fail();
  let a=account(c.localAccountID);
  if(['link','unlink'].includes(t.operation)){
   if(!a||!w.session||w.session.id!==p.sessionID||w.session.accountID!==c.localAccountID)fail();
  }
  if(t.operation==='create_account'){
   if(a||p.createAccount!==true)fail();a={id:c.localAccountID,name:'Passli member',email:'passli-'+c.localAccountID.toLowerCase()+'@example.test',notes:'',subject:null,created:now(),expires:now()+lifetime};
  }else if(!a)fail();
  if(['create_account','link'].includes(t.operation)){if(a.subject)fail();a.subject=c.userIdentifier;a.bindingID=c.bindingID;}
  else if(a.subject!==c.userIdentifier||a.bindingID!==c.bindingID)fail();
  if(t.operation==='unlink'){
   a.subject=null;a.bindingID=null;
   // The ledger has invalidated every session under this binding. Keep ordinary
   // Northstar password access and account data; never revoke another account.
   if(w.session.method==='passli')w.session=null;
  }else if(result.sessionToken){w.session={id:random(),accountID:a.id,method:'passli',token:result.sessionToken};}
  w.pending=null;w.setup=null;write('ns_accounts',a.id,a);write('ns_browsers',id,w);
 }});
 // Retire only links to obsolete demo bindings already retired by the ledger.
 if(settings.requireThreeKeys){
  for(const row of db.prepare('SELECT id,value FROM ns_accounts').all()){
   const a=JSON.parse(row.value);if(!a.bindingID)continue;
   const old=ledger.binding(a.bindingID);
   if(old&&(old.keys.length===2||!old.algorithmPolicy?.selectedAlgorithms)){a.subject=null;a.bindingID=null;write('ns_accounts',a.id,a);}
  }
 }
 function validSession(w){const a=w?.session&&account(w.session.accountID);if(!a)return null;if(w.session.method==='passli'){const s=ledger.session(w.session.token);if(!s||s.localAccountID!==a.id||s.userIdentifier!==a.subject)return null;}return a;}
 // Passkeys use RP1's and RP2's code (rp-passkeys.mjs) with Northstar's accounts.
 // A session is named by browser and session ID, so a sign-out or change of account
 // while the passkey is made leaves the account as it was.
 const passkeyRow=id=>{const row=db.prepare('SELECT account,value FROM ns_passkeys WHERE id=?').get(id);return row&&account(row.account)?{...JSON.parse(row.value),account:row.account}:null;};
 const passkeysOf=id=>db.prepare('SELECT value FROM ns_passkeys WHERE account=?').all(id).map(row=>JSON.parse(row.value));
 const passkeys=createRPPasskeys({origin,name:'Northstar',algorithms:ordinaryPasskeyAlgorithms,now,ledger:{passkey:passkeyRow,passkeys:passkeysOf,completePasskey({credential,account:id,register=false,previousCounter,existingSession=null}){
  const refuse=code=>{throw Object.assign(Error(code),{code});};
  db.exec('BEGIN IMMEDIATE');try{
   if(register){
    if(existingSession){const [name,session]=existingSession.split('.'),w=read('ns_browsers',name);if(validSession(w)?.id!==id||w.session.id!==session)fail();}
    else write('ns_accounts',id,{id,name:'Passkey member',email:'passkey-'+id.toLowerCase()+'@example.test',notes:'',subject:null,created:now(),expires:now()+lifetime});
    if(db.prepare('SELECT id FROM ns_passkeys WHERE id=?').get(credential.id))refuse('PASSKEY_ALREADY_REGISTERED');
    db.prepare('INSERT INTO ns_passkeys VALUES(?,?,?)').run(credential.id,id,JSON.stringify(credential));
   }else{
    const old=passkeyRow(credential.id);if(!old||old.account!==id||old.counter!==previousCounter)refuse('PASSKEY_CHANGED');
    db.prepare('UPDATE ns_passkeys SET value=? WHERE id=?').run(JSON.stringify(credential),credential.id);
   }
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  return {accountID:id,added:!!existingSession};
 }}});
 function localLink(s){const w=s&&read('ns_browsers',s.browser),a=validSession(w);if(!a||w.session.id!==s.sessionID||a.id!==s.localAccountID||a.subject)fail();return a.id;}
 const base=createNativeRPOperations({...settings,ledger,origin,now:()=>Math.floor(now()/1000),authorizeLocalLink:localLink});
 operations=policy?policy.bind(ledger,base):base;
 const start=operations.startHandoff,finish=operations.finishHandoff;
 operations={...operations,startHandoff(binding,input,s){
  const w=s&&read('ns_browsers',s.browser),operation=input.operation||'discover';if(!w||w.pending)fail();
  if(operation==='discover'){if(validSession(w))fail();}
  else if(!['link','unlink'].includes(operation)||!validSession(w))fail();
  const result=start(binding,operation==='unlink'?{...input,requestedLevel:4}:input,s);w.pending={ticket:result.ticket,operation,expires:result.expires*1000,sessionID:w.session?.id||null};write('ns_browsers',s.browser,w);return result;
 },async finishHandoff(ticket,binding,consent){
  const pending=ledger.handoff(ticket,binding);
  if(pending.transaction?.operation==='create_account'&&pending.stage!=='complete'){
   const id=db.prepare('SELECT browser FROM ns_contexts WHERE id=?').get(binding)?.browser,w=id&&read('ns_browsers',id);
   if(consent?.createAccount!==true||pending.stage!=='proof'||!w?.pending||w.pending.ticket!==ticket)fail();
   w.pending.createAccount=true;write('ns_browsers',id,w);
  }
  return finish(ticket,binding,consent);
 }};
 const http=createNativeRPHttp({origin,cookieKey:config.cookieKey,operations,localSessionFor(req,binding){
  const id=browser(req),w=id&&read('ns_browsers',id);if(!w)fail();const a=validSession(w);
  db.prepare('INSERT INTO ns_contexts VALUES(?,?) ON CONFLICT(id) DO UPDATE SET browser=excluded.browser').run(binding,id);
  return {browser:id,sessionID:w.session?.id||null,localAccountID:a?.id||null,userIdentifier:a?.subject||null};
 }});
 function state(w){const a=validSession(w);let accountChoice=false;if(w.pending&&w.pending.expires>now()){const p=ledger.handoff(w.pending.ticket);accountChoice=p.stage==='proof'&&p.transaction?.operation==='create_account';}return {csrf:w.csrf,account:a?{id:a.id,name:a.name,email:a.email,notes:a.notes,linked:!!a.subject,passkeys:passkeysOf(a.id).length,expires:a.expires}:null,pending:!!w.pending,pendingOperation:w.pending?.operation||null,ticket:w.pending?.ticket||null,accountChoice,setup:w.setup||null,protocol:'passli:identity-operations:v1'};}
 function expireAccounts(){
  const expired=db.prepare('SELECT id,value FROM ns_accounts').all().filter(r=>JSON.parse(r.value).expires<=now());
  if(!expired.length)return;
  db.exec('BEGIN IMMEDIATE');try{for(const a of expired){
   for(const row of db.prepare('SELECT id,value_json FROM native_bindings WHERE local_id=? AND active=1').all(a.id)){
    const b=JSON.parse(row.value_json);b.state='unlinked';b.keys=[];b.sessionGeneration=String(BigInt(b.sessionGeneration)+1n);
    db.prepare('UPDATE native_bindings SET active=0,value_json=? WHERE id=?').run(JSON.stringify(b),row.id);db.prepare('DELETE FROM native_sessions WHERE binding_id=?').run(row.id);
   }
   db.prepare('DELETE FROM ns_passkeys WHERE account=?').run(a.id);db.prepare('DELETE FROM ns_accounts WHERE id=?').run(a.id);
  }db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {close:()=>{passkeys.close();http.close();ledger.close();},async handle(req,res,path){
  expireAccounts();
  if(path==='/health'){json(res,200,{version,mode:'real',identityProtocol:'passli:identity-operations:v1'});return true;}
  if(path==='/northstar/'||path==='/northstar'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(nativeNorthstarPage(version));return true;}
  if(path==='/passkey-ceremony.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(passkeyCeremony.toString());return true;}
  if(path.startsWith('/api/identity/'))return http.handle(req,res);
  if(!path.startsWith('/api/northstar/')){
   // The old Northstar API/callback cannot issue sessions after native cutover.
   if(['/api/state','/api/private','/api/action','/auth/passli/callback','/auth/passli/pii-return'].includes(path)){json(res,410,{error:'This older Northstar address is closed. Open /northstar/.'});return true;}return false;
  }
  try{
   let id=browser(req),w=id&&read('ns_browsers',id);
   if(!w){id=random();w={csrf:random(),session:null,pending:null};write('ns_browsers',id,w);res.setHeader('Set-Cookie',`${cookieName}=${id}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=1800`);}
   if(req.method==='GET'&&path==='/api/northstar/state'){json(res,200,state(w));return true;}
   if(req.method!=='POST'||!['/api/northstar/action','/api/northstar/passkey/options','/api/northstar/passkey/verify'].includes(path)||req.headers.origin!==origin||req.headers['x-demo-csrf']!==w.csrf||!String(req.headers['content-type']).startsWith('application/json'))fail();
   let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>8192)fail();}const body=JSON.parse(text);
   w=read('ns_browsers',id);if(!w||req.headers['x-demo-csrf']!==w.csrf)fail();const a=validSession(w);
   if(path!=='/api/northstar/action'){
    // One ceremony at a time: an open request in Passli is finished or cancelled first.
    if(w.pending)fail();const session=a?id+'.'+w.session.id:null;
    if(path==='/api/northstar/passkey/options'){if(a&&(body.operation!=='register'||body.createAccount))fail();json(res,200,await passkeys.options(body,id,a?.id||null,session));return true;}
    const done=await passkeys.verify(body,id,a?.id||null,session);w=read('ns_browsers',id);
    if(!done.added){if(w.pending)fail();w.session={id:random(),accountID:done.accountID,method:'passkey'};w.setup=null;write('ns_browsers',id,w);}
    json(res,200,state(w));return true;
   }
   if(body.action==='password-login'){
    if(w.pending||body.password!=='demo'||typeof body.email!=='string'||body.email.length>254||!/^\S+@\S+\.\S+$/.test(body.email))fail();
    const email=body.email.trim().toLowerCase();let target=db.prepare('SELECT value FROM ns_accounts').all().map(r=>JSON.parse(r.value)).find(a=>a.email===email&&a.expires>now());
    if(!target){target={id:random(),name:email,email,notes:'',subject:null,created:now(),expires:now()+lifetime};write('ns_accounts',target.id,target);}
    w.session={id:random(),accountID:target.id,method:'password'};
   }else if(body.action==='choose-new'){
    if(a||w.pending)fail();w.setup='create-new';
   }else if(body.action==='choose-existing'){
    if(a)fail();if(w.pending){if(!state(w).accountChoice)fail();const pending=ledger.handoff(w.pending.ticket);operations.cancelHandoff(w.pending.ticket,pending.sessionBinding);w.pending=null;}w.setup='link-existing';
   }else if(body.action==='notes-save'){if(!a||typeof body.notes!=='string'||body.notes.length>2000)fail();a.notes=body.notes;write('ns_accounts',a.id,a);}
   else if(['logout','cancel'].includes(body.action)){
    if(w.pending){try{const p=ledger.handoff(w.pending.ticket);if(p.stage!=='complete')operations.cancelHandoff(w.pending.ticket,p.sessionBinding);}catch(e){if(e.code!=='IDENTITY_HANDOFF_EXPIRED')throw e;}w.pending=null;}
    w.setup=null;if(body.action==='logout'){if(w.session?.method==='passli')ledger.logout(w.session.token);w.session=null;}
   }else fail();
   write('ns_browsers',id,w);json(res,200,state(w));return true;
  }catch(error){json(res,409,{error:error.code||'Northstar request was not completed. Check the account state.'});return true;}
 }};
}
