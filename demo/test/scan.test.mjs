import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import jsQR from 'jsqr';
import {createDemo} from '../server.mjs';
import {b64,box,fixture as anyFixture,minute,origin,passkey,sha} from './scan-support.mjs';
import {networkOf,wireDetails} from '../scan.mjs';
import {checkNetworks} from '../scripts/check-networks.mjs';
import {passliTimeKeys} from '../native-runtime/packages/scan-request-company.mjs';
import {qrSvg} from '../qr.mjs';

const flat=value=>'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+JSON.stringify(value[key])).join(',')+'}';
const signer=()=>{const pair=generateKeyPairSync('ml-dsa-87'),spki=pair.publicKey.export({format:'der',type:'spki'});return {raw:spki.subarray(-2592),spki:b64(spki),sign:text=>b64(sign(null,Buffer.from(text),pair.privateKey))};};
const passli=signer(),guest=signer();
// What the phone and Passli make (packages/scan-request.mjs and the personal signature in skirsch/passli).
function personal(request,{level=3,agent,by=passli,site=origin}={}){
 const key=b64(sha(guest.raw)),statement=flat({type:'passli-official-request',origin:site,request,official_key:key,level,...(agent?{agent}:{})}),time=flat({type:'passli-official-time',key,statement:b64(sha(statement)),time:'2026-12-27T12:00:00.000Z'});
 return {format:'passli-official-signature-v2',public_key:b64(guest.raw),statement,signature:guest.sign(statement),time:{statement:time,signature:by.sign(time)}};
}
const fixture=(t,more={})=>anyFixture(t,{timeKeys:async()=>[passli.spki],...more});
/** The answer to a request that asks only for a signature. */
const seal=(text,signature,more=[])=>({request_hash:sha(text).toString('hex'),sealed:box('answer',text,JSON.parse(text).key,{v:1,answers:[...more,...(signature?[{kind:'sign',signature}]:[])]})});

test('the QR code holds only the address and a ticket, and is for its own screen',async t=>{
 const f=await fixture(t),page=f.screen('wire'),state=await page.state(),ticket=f.ticketOf(state);
 const image=await page.ask('qr?ticket='+ticket);assert.equal(image.headers.get('content-type'),'image/svg+xml');assert.equal(image.text,qrSvg('passli:s/demo.passli.app/'+ticket,'M'));assert.match(image.text,/viewBox="0 0 37 37"/,'29 squares and the margin, however much is asked for');
 const other=f.screen('wire');await other.state();assert.equal((await other.ask('qr?ticket='+ticket)).status,404);
 const link='passli:s/demo.passli.app/'+ticket,size=Number(image.text.match(/viewBox="0 0 (\d+)/)[1]),scale=6,side=size*scale,pixels=new Uint8ClampedArray(side*side*4).fill(255);
 for(const [,x,y,width] of image.text.matchAll(/M(\d+) (\d+)h(\d+)/g))for(let row=0;row<scale;row++)for(let column=0;column<width*scale;column++){const at=((Number(y)*scale+row)*side+Number(x)*scale+column)*4;pixels[at]=pixels[at+1]=pixels[at+2]=0;}
 assert.equal(jsQR(pixels,side,side).data,link);
});
test('a ticket is for one phone, once, and a QR code ends',async t=>{
 const f=await fixture(t),page=f.screen('wire'),first=f.ticketOf(await page.state());
 f.advance(minute);const second=f.ticketOf(await page.state());assert.notEqual(second,first);
 f.advance(10000);const mine=f.newPhone(),opened=await mine.ask(first);assert.equal(opened.status,200,'a code that was just replaced still opens');assert.equal((await mine.ask(first)).text,opened.text,'the same phone gets the same request');
 assert.equal((await f.newPhone().ask(first)).status,409);assert.equal((await f.newPhone().ask(second)).status,410,'the other code of this screen ended');
 assert.equal((await mine.ask(first,'decline')).status,200);const again=await page.state();assert.equal(again.state,'waiting');assert.match(again.message,/declined/);assert.equal((await mine.ask(first)).status,410);
 const old=f.ticketOf(again);f.advance(minute+15000);assert.equal((await f.newPhone().ask(old)).status,410);
 const late=f.ticketOf(await page.state()),slow=f.newPhone(),text=(await slow.ask(late)).text;f.advance(5*minute);assert.equal((await slow.ask(late,'answer',seal(text,personal(text)))).status,410);assert.equal((await page.state()).state,'waiting');
});
test('the bank accepts only a person’s signature under exactly its request',async t=>{
 const f=await fixture(t),page=f.screen('wire'),ticket=f.ticketOf(await page.state()),phone=f.newPhone(),{text}=await phone.ask(ticket),changed=text.replace('$1,000','$1');
 const bad=[['no signature',seal(text,null)],['another text',seal(text,personal(changed))],['an agent',seal(text,personal(text,{agent:'agent-1'}))],['Level 1',seal(text,personal(text,{level:1}))],['a stranger’s time stamp',seal(text,personal(text,{by:signer()}))],['another website',seal(text,personal(text,{site:'https://evil.example'}))],['sealed for another request',{...seal(text,personal(text)),sealed:seal(changed,personal(text)).sealed}],['an item not asked for',seal(text,personal(text),[{kind:'info',item:'name',value:{fullName:'A'}}])]];
 for(const [name,answer] of bad)assert.equal((await phone.ask(ticket,'answer',answer)).status,400,name);
 assert.equal((await page.state()).state,'opened');assert.equal((await f.newPhone().ask(ticket,'answer',seal(text,personal(text)))).status,409,'another phone');
 assert.equal((await phone.ask(ticket,'answer',seal(text,personal(text)))).status,200);
});
test('when Passli’s keys can’t be read, nothing is accepted and the phone can send again',async t=>{
 let up=false;const f=await fixture(t,{timeKeys:passliTimeKeys({request:async()=>up?new Response(JSON.stringify({timeKeys:[{publicKey:passli.spki}]})):new Response('',{status:500})})}),page=f.screen('wire'),ticket=f.ticketOf(await page.state()),phone=f.newPhone(),{text}=await phone.ask(ticket),answer=seal(text,personal(text));
 assert.equal((await phone.ask(ticket,'answer',answer)).status,503);up=true;assert.equal((await phone.ask(ticket,'answer',answer)).status,200);
});
test('everything is deleted after 30 minutes, or at once with Start again',async t=>{
 const f=await fixture(t),page=f.screen('wire');
 const approve=async()=>{const ticket=f.ticketOf(await page.state()),phone=f.newPhone(),{text}=await phone.ask(ticket);assert.equal((await phone.ask(ticket,'answer',seal(text,personal(text)))).status,200);};
 await approve();f.advance(29*minute);assert.equal((await page.state()).state,'done');f.advance(minute);assert.equal((await page.state()).state,'waiting','looking at the page does not keep it longer');
 await approve();assert.equal((await page.ask('restart',{},{'X-Demo-CSRF':'wrong'})).status,403);assert.equal((await page.ask('restart',{},{Origin:'https://evil.example'})).status,403);
 assert.equal((await page.ask('restart',{})).data.state,'waiting');
});
// "Create a passkey" on the TV page.
async function createPasskey(tv,mine){const {data}=await tv.ask('passkey/options',{});return tv.ask('passkey/verify',{requestId:data.requestId,response:mine.create(data.options)});}
const loginSecret=text=>new URL(JSON.parse(text).asks[0].url).hash.slice(1);
test('the TV’s request is only a login, in a few words, on the website’s own page',async t=>{
 const f=await fixture(t),tv=f.screen('tv'),ticket=f.ticketOf(await tv.state()),phone=f.newPhone(),request=JSON.parse((await phone.ask(ticket)).text);assert.deepEqual([request.company,request.purpose,request.asks.map(({kind})=>kind),request.about,request.notice],['TV Demo','Log in to TV Demo',['login'],undefined,undefined]);
 const url=new URL(request.asks[0].url);assert.equal(url.origin,origin);assert.equal(url.pathname,'/tv/login/');const login=url.hash.slice(1);assert.ok(!url.href.includes(ticket),'the ticket on the screen does not open the login page');
 assert.equal((await phone.ask(ticket,'answer',{request_hash:'0',sealed:{}})).status,400);assert.deepEqual((await f.login('state',{login})).data,{done:false});
 assert.equal((await f.login('state',{login},{from:'https://evil.example'})).status,403);assert.equal((await f.login('state',{login:b64(randomBytes(32))})).status,410);
 const {data}=await f.login('options',{login,operation:'register'});assert.equal(data.options.user,undefined,'a login makes no account');assert.equal((await f.login('verify',{login,requestId:data.requestId,response:{}})).status,400);assert.equal((await tv.state()).state,'opened');
 f.advance(5*minute);assert.equal((await f.login('state',{login})).status,410);
});
test('two buttons: one passkey for this browser, made and deleted here',async t=>{
 const f=await fixture(t),tv=f.screen('tv'),mine=passkey();assert.equal((await tv.state()).passkey,null);
 const {data}=await tv.ask('passkey/options',{});assert.deepEqual([data.options.rp,data.options.user.name],[{id:'demo.passli.app',name:'TV Demo'},'Viewer']);
 const again=await tv.ask('passkey/options',{});assert.equal(again.data.requestId,data.requestId,'one open registration for each page');
 const response=mine.create(data.options),other=f.screen('tv');await other.state();assert.equal((await other.ask('passkey/verify',{requestId:data.requestId,response})).status,400,'another browser’s challenge');
 for(const headers of [{'X-Demo-CSRF':'wrong'},{Origin:'https://evil.example'}])for(const step of ['options','verify','delete'])assert.equal((await tv.ask('passkey/'+step,{},headers)).status,403);
 const made=await createPasskey(tv,mine);assert.equal(made.status,200,made.text);assert.equal(made.data.passkey,response.id);assert.equal((await other.state()).passkey,null);
 assert.equal((await tv.ask('passkey/options',{})).status,409,'one at a time');
 await other.ask('passkey/delete',{});assert.equal((await tv.state()).passkey,response.id,'another browser deletes nothing');
 assert.equal((await tv.ask('passkey/delete',{})).data.passkey,null);assert.equal((await tv.ask('passkey/delete',{})).status,200,'twice is no error');
 assert.equal((await createPasskey(tv,mine)).status,200);f.advance(31*minute);assert.equal((await tv.state()).passkey,null,'gone after 30 minutes');
 const wire=f.screen('wire');await wire.state();assert.equal((await wire.ask('passkey/options',{})).status,404);
});
test('on the login page a passkey logs in the scanned TV once',async t=>{
 const f=await fixture(t),tv=f.screen('tv'),mine=passkey();await tv.state();await createPasskey(tv,mine);
 const scan=async()=>loginSecret((await f.newPhone().ask(f.ticketOf(await tv.state()))).text),use=async login=>{const {data}=await f.login('options',{login});return f.login('verify',{login,requestId:data.requestId,response:mine.get(data.options)});};
 const login=await scan(),done=await use(login);assert.deepEqual([done.status,done.data],[200,{done:true}],done.text);assert.equal((await tv.state()).state,'done');assert.equal((await f.login('options',{login})).status,409);
 await tv.ask('restart',{});const from=await scan();assert.equal(await scan().catch(()=>null),null,'no second code while a phone has the request');
 const {data}=await f.login('options',{login:from}),response=mine.get(data.options);assert.equal((await f.login('verify',{login:b64(randomBytes(32)),requestId:data.requestId,response})).status,410);
 await tv.ask('passkey/delete',{});const late=await use(from);assert.equal(late.status,400);assert.match(late.data.error,/does not know this passkey/);assert.equal((await tv.state()).state,'opened');
});
test('the pages load without inline code, and the start page has both examples of the same scan',async t=>{
 const f=await fixture(t),home=await(await fetch(f.base+'/')).text();assert.match(home,/href="\/hotel\/"/);assert.match(home,/href="\/tv\/"/);assert.match(home,/same scan/);assert.match(home,/rp1\.passli\.com/);assert.doesNotMatch(home,/LoA|Netflix/i);for(const name of ['northstar','schwab','wire'])assert.match(home,new RegExp('href="/'+name+'/"'));
 for(const path of ['/at/hotel/','/at/hotel/check-in/','/at/hotel/checked-in/','/at/airlines/demo-login/','/tv/','/tv/login/']){const text=await(await fetch(f.base+path)).text();assert.doesNotMatch(text,/<script(?![^>]*src)|style=|NETFLIX/i);}
 for(const path of ['/scan.js','/tv-login.js','/scan-passkey.js'])assert.match((await fetch(f.base+path)).headers.get('content-type'),/javascript/);
 assert.equal((await fetch(f.base+'/tv/phone/?ticket=old',{redirect:'manual'})).headers.get('location'),'/tv/');
});
test('an address counts as the same network by its first half, and a visitor’s own header for nothing',()=>{
 const at=(remoteAddress,value)=>networkOf({socket:{remoteAddress},headers:{'x-real-ip':value}},'x-real-ip');
 assert.equal(at('127.0.0.1','203.0.113.7'),'203.0.113.7');assert.equal(at('::1','2001:db8:1:2:aaaa::1'),at('::1','2001:db8:1:2::9'));assert.notEqual(at('::1','2001:db8:1:3::1'),at('::1','2001:db8:1:2::1'));assert.equal(at('::1','2001:db8::1'),at('::1','2001:db8::2'));for(const value of ['10.0.0.1','fd00::1','x',undefined])assert.equal(at('127.0.0.1',value),null,String(value));assert.equal(at('198.51.100.9','203.0.113.7'),'198.51.100.9','a direct visitor’s header counts for nothing');
});
test('a page left open keeps its screen, and one visitor does not push out the others',async t=>{
 const f=await fixture(t),page=f.screen('wire'),{csrf}=await page.state();for(let i=0;i<4;i++){f.advance(20*minute);const reply=await page.ask('state');assert.match(reply.headers.get('set-cookie'),/Max-Age=1800/);assert.equal(reply.data.csrf,csrf);}
 for(let i=0;i<100;i++)assert.equal((await f.screen('wire','198.51.100.9').ask('state')).status,200);assert.equal((await f.screen('wire','198.51.100.9').ask('state')).status,429);assert.equal((await page.state()).csrf,csrf);
});
test('rows of the older TV demo still end by themselves',async t=>{
 const {DatabaseSync}=await import('node:sqlite'),{mkdtempSync,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),folder=mkdtempSync(join(tmpdir(),'demo-tv-')),file=join(folder,'demo.sqlite');
 let db=new DatabaseSync(file);db.exec('CREATE TABLE demo_tvs (key TEXT PRIMARY KEY, device TEXT, data TEXT NOT NULL)');for(const [key,expires] of [['old',1],['new',Date.now()+1e9]])db.prepare('INSERT INTO demo_tvs VALUES (?,?,?)').run(key,key,JSON.stringify({expires}));db.close();
 const server=createDemo({database:file});server.listen(0);await once(server,'listening');await new Promise(resolve=>server.close(resolve));db=new DatabaseSync(file);assert.deepEqual(db.prepare('SELECT key FROM demo_tvs').all().map(({key})=>key),['new']);db.close();rmSync(folder,{recursive:true,force:true});
});

// What the Passli app does after a scan: one login.
async function inApp(f,tv,mine,at){
 await tv.ask('restart',{});const phone=f.newPhone(at),ticket=f.ticketOf(await tv.state());await phone.ask(ticket);const asked=(await phone.ask(ticket,'passkey')).data;
 const {id,response:{clientDataJSON,authenticatorData,signature,userHandle}}=mine.get({challenge:asked.challenge}),credential={id,clientDataJSON,authenticatorData,signature,userHandle};
 return {phone,ticket,asked,credential,send:(change={})=>phone.ask(ticket,'login',{credential:{...credential,...change}})};
}
test('one scan logs the TV in with the passkey of the page, and makes no account',async t=>{
 const f=await fixture(t),mine=passkey(),tv=f.screen('tv');await tv.state();
 mine.create({user:{id:b64('somebody')},challenge:'x'});const none=await inApp(f,tv,mine);assert.equal(none.asked.allow.length,1,'an ID that nobody has: the phone then says that there is no passkey');assert.notEqual(none.asked.allow[0],none.credential.id);const refused=await none.send();assert.equal(refused.status,400);assert.match(refused.data.error,/does not know this passkey/);assert.equal((await none.phone.ask(none.ticket,'account',{request_hash:'0'.repeat(64)})).status,410);assert.equal((await tv.state()).state,'opened');
 await tv.ask('restart',{});const own=passkey(),made=await createPasskey(tv,own);assert.equal(made.status,200,made.text);
 const first=await inApp(f,tv,own);assert.deepEqual([first.asked.rp_id,first.asked.same_network,first.asked.allow],['demo.passli.app',true,[made.data.passkey]]);
 assert.deepEqual((await first.send()).data,{done:true});assert.equal((await tv.state()).state,'done');assert.equal((await first.send()).status,410,'once');
 const far=await inApp(f,tv,own,'198.51.100.9');assert.equal(far.asked.same_network,false);assert.deepEqual((await far.send()).data,{done:true});
 assert.equal((await tv.ask('passkey/delete',{})).data.state,'waiting','deleting the passkey logs the TV out');
});
test('the phone hears "another network" only where that is known',async t=>{
 const f=await fixture(t),mine=passkey(),near='2001:db8:1:2::7',of=async(screenAt,phoneAt,fixed=f)=>{const tv=fixed.screen('tv',screenAt);await tv.state();return (await inApp(fixed,tv,mine,phoneAt)).asked;};mine.create({user:{id:b64('somebody')},challenge:'x'});
 for(const [tv,phone,same] of [['203.0.113.7','203.0.113.7',true],['203.0.113.7','198.51.100.9',false],[near,'2001:db8:1:2:aaaa::1',true],[near,'2001:db8:2:2::7',false],[near,'2001:db8:1:102::7',false]])assert.equal((await of(tv,phone)).same_network,same,tv+' '+phone);
 // One home can have a TV on IPv4 and a phone on IPv6. An address that is missing or changed says nothing either.
 for(const [tv,phone] of [['203.0.113.7',near],[near,'203.0.113.7'],[near,'2001:db8:1:3::7'],['203.0.113.7','10.0.0.4'],['','203.0.113.7']])assert.equal('same_network' in await of(tv,phone),false,tv+' '+phone);
 // The TV changes its address after the scan: the first one still counts.
 for(const [first,later,same] of [['203.0.113.7','198.51.100.9',undefined],['198.51.100.9','203.0.113.7',undefined],['198.51.100.9','198.51.100.10',false],['198.51.100.9','',undefined]]){let at=first;const moved=f.screen('tv',()=>at);await moved.state();const phone=f.newPhone('203.0.113.7'),ticket=f.ticketOf(await moved.state());await phone.ask(ticket);at=later;await moved.state();assert.equal((await phone.ask(ticket,'passkey')).data.same_network,same,first+' '+later);}
 const plain=await fixture(t,{addressHeader:null});assert.equal('same_network' in await of('203.0.113.7','198.51.100.9',plain),false,'no header is set');
 // The check of the README. A TV that sends the header itself counts only where the web server lets it.
 const check=(options,where=f)=>checkNetworks(where.base,options).then(({networks})=>networks);
 assert.equal(await check({headers:{'X-Real-IP':'203.0.113.7'}}),'same');assert.equal(await check({headers:{'X-Real-IP':'203.0.113.7'},forge:'X-Real-IP'}),'different','a header that is not overwritten is found');assert.equal(await check({},plain),'unknown');
 const {ticket:shown}=await checkNetworks(f.base,{tvOnly:true,headers:{'X-Real-IP':'203.0.113.7'}});assert.equal(await check({ticket:shown,headers:{'X-Real-IP':'198.51.100.9'}}),'different');
});
test('a wrong signature logs nobody in, and leaves the TV free to try again',async t=>{
 const f=await fixture(t),mine=passkey(),tv=f.screen('tv');await tv.state();await createPasskey(tv,mine);
 const bad=await inApp(f,tv,mine);assert.equal((await bad.send({signature:'AAAA'})).status,400);assert.equal((await bad.send()).status,400,'a challenge is for one try');
 assert.equal((await bad.phone.ask(bad.ticket,'passkey')).status,200);assert.equal((await bad.phone.ask(bad.ticket,'decline')).status,200);assert.equal((await tv.state()).state,'waiting');
});
// What the Passli extension gives a page for its request.
const signHere=(state,level,more)=>({request:state.request,result:personal(state.request,{level,...more})});
test('the wire: one scan at Level 3, or the browser at the level that the bank asks for',async t=>{
 for(const [amount,level] of [['0.01',1],['999.99',1],['1000',3],['5000.01',3]])assert.equal(wireDetails(amount).level,level);for(const amount of ['0','-1','1e3','NaN','1000.001','1,000',1000])assert.throws(()=>wireDetails(amount));
 const f=await fixture(t),page=f.screen('wire');let state=await page.state();assert.deepEqual([state.amount,state.level,state.state],['1000.00',3,'waiting'],'no login first');
 // The phone.
 state=(await page.ask('restart',{amount:'2500'})).data;const phone=f.newPhone(),ticket=f.ticketOf(state),{text}=await phone.ask(ticket),asked=JSON.parse(text);assert.match(asked.purpose,/\$2,500\.00/);assert.match(asked.asks[0].text,/\$2,500\.00 to OpenAI/);assert.deepEqual(asked.asks.map(({kind})=>kind),['sign']);
 assert.equal((await page.ask('ask',{})).status,409,'one way at a time');assert.equal((await phone.ask(ticket,'answer',seal(text,personal(text,{level:1})))).status,400);assert.equal((await phone.ask(ticket,'answer',seal(text,personal(text)))).status,200);
 state=await page.state();assert.deepEqual([state.state,state.wire,state.signed.level],['done',{amount:'$2,500.00',level:3},3]);
 // The browser.
 const inBrowser=async(amount,level,more={},change=x=>x)=>{await page.ask('restart',{amount});const got=(await page.ask('ask',{})).data,{result}=signHere(got,level,more);return {got,result,reply:await page.ask('signed',change({id:got.id,result}))};};
 const small=await inBrowser('250.00',1);assert.deepEqual([small.reply.data.state,small.reply.data.signed.level],['done',1]);assert.equal(JSON.parse(small.got.request).min_level,undefined);assert.equal(JSON.parse(small.got.request).authorization_details[0].amount,'250.00');
 assert.equal((await page.ask('signed',{id:small.got.id,result:small.result})).status,410,'once');
 const agent=await inBrowser('250.00',1,{agent:true});assert.equal(agent.reply.data.signed.agent,true,'an AI agent is named');
 for(const level of [1,2])assert.equal((await inBrowser('1000.00',level)).reply.status,400,'too low');assert.equal((await inBrowser('1000.00',3)).reply.data.state,'done');
 for(const more of [{by:signer()},{site:'https://evil.example'}])assert.equal((await inBrowser('1000.00',3,more)).reply.status,400);
 await page.ask('restart',{amount:'5.00'});const cheap=(await page.ask('ask',{})).data;await page.ask('restart',{amount:'900000.00'});assert.equal((await page.ask('signed',{id:cheap.id,result:personal(cheap.request,{level:1})})).status,410,'a new amount ends the old request');
 const shown=f.ticketOf(await page.state());assert.equal((await page.ask('restart',{amount:'5,000'})).status,400);assert.equal((await page.ask('qr?ticket='+shown)).status,200,'the code on the page still works');
 const other=f.screen('wire');await other.state();const mine=(await page.ask('ask',{})).data;assert.equal((await other.ask('signed',{id:mine.id,result:personal(mine.request)})).status,410,'another browser');
 f.advance(5*minute+1);assert.equal((await page.ask('signed',{id:mine.id,result:personal(mine.request)})).status,410);
});
test('the browser way: new time-stamp keys are read, and an amount that changed meanwhile ends the request',async t=>{
 const old=signer();let fresh=0,held=null;const f=await fixture(t,{timeKeys:async again=>{if(held)await held;if(again)fresh++;return [again?passli.spki:old.spki];}}),page=f.screen('wire');await page.state();
 let got=(await page.ask('ask',{})).data;assert.equal((await page.ask('signed',{id:got.id,result:personal(got.request)})).data.state,'done');assert.equal(fresh,1);
 await page.ask('restart',{amount:'5'});got=(await page.ask('ask',{})).data;let go;held=new Promise(resolve=>{go=resolve;});const late=page.ask('signed',{id:got.id,result:personal(got.request,{level:1})});await new Promise(resolve=>setTimeout(resolve,50));
 await page.ask('restart',{amount:'900000'});go();assert.equal((await late).status,410);const state=await page.state();assert.deepEqual([state.state,state.amount],['waiting','900000.00']);
 held=null;got=(await page.ask('ask',{})).data;await f.newPhone().ask(f.ticketOf(await page.state()));assert.equal((await page.ask('signed',{id:got.id,result:personal(got.request)})).data.state,'done','a phone that only looked does not stop it');
});
test('the bank call: the phone and the agent have the same code, and one approval confirms the customer',async t=>{
 const f=await fixture(t),page=f.screen('schwab'),state=await page.state();assert.match(state.code,/^\d\d$/);
 const phone=f.newPhone(),ticket=f.ticketOf(state),{text}=await phone.ask(ticket),asked=JSON.parse(text);assert.equal(asked.host,'demo.passli.app');assert.ok(asked.about.includes(state.code)&&asked.asks[0].text.includes('the code '+state.code));
 await phone.ask(ticket,'decline');const next=await page.state();assert.notEqual(next.code,state.code,'a new call, a new code');assert.match(next.message,/declined/);
 const again=f.newPhone(),second=f.ticketOf(next),request=(await again.ask(second)).text;assert.equal((await again.ask(second,'answer',seal(request,personal(request)))).status,200);const done=await page.state();assert.deepEqual([done.state,done.signed.level],['done',3]);
 f.advance(30*minute);assert.equal((await page.state()).state,'waiting');
});
test('the start page leads to every demo, and nothing asks for the older login',async t=>{
 const f=await fixture(t),home=await(await fetch(f.base+'/')).text();assert.doesNotMatch(home,/Sign in with Passli/);
 for(const name of ['northstar','hotel','airlines','tv','schwab','wire']){assert.match(home,new RegExp('href="/'+name+'/"'));const at=['hotel','airlines'].includes(name)?'/at/'+name:'',reply=await fetch(f.base+(at?at+'/':'/'+name+'/'));assert.equal(reply.status,200,name);const html=await reply.text();assert.match(html,/<main/);for(const [,path] of name==='northstar'?[]:html.matchAll(/(?:src|href)="(\/[^"]*)"/g))assert.ok((await fetch(f.base+at+path)).ok,name+' '+path);}
});
