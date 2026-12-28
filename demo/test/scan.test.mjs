import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createCipheriv,createHash,createPublicKey,diffieHellman,generateKeyPairSync,hkdfSync,randomBytes,sign} from 'node:crypto';
import jsQR from 'jsqr';
import {createDemo} from '../server.mjs';
import {hotelTerms,networkOf} from '../scan.mjs';
import {passliTimeKeys} from '../native-runtime/packages/scan-request-company.mjs';
import {qrSvg} from '../qr.mjs';

const minute=60000,origin='https://demo.passli.app',b64=value=>Buffer.from(value).toString('base64url'),sha=value=>createHash('sha256').update(value).digest();
const flat=value=>'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+JSON.stringify(value[key])).join(',')+'}';
const signer=()=>{const pair=generateKeyPairSync('ml-dsa-87'),spki=pair.publicKey.export({format:'der',type:'spki'});return {raw:spki.subarray(-2592),spki:b64(spki),sign:text=>b64(sign(null,Buffer.from(text),pair.privateKey))};};
const passli=signer(),guest=signer();
// What the phone and Passli make (packages/scan-request.mjs and the personal signature in skirsch/passli).
function personal(request,{level=3,agent,by=passli,site=origin}={}){
 const key=b64(sha(guest.raw)),statement=flat({type:'passli-official-request',origin:site,request,official_key:key,level,...(agent?{agent}:{})}),time=flat({type:'passli-official-time',key,statement:b64(sha(statement)),time:'2026-12-27T12:00:00.000Z'});
 return {format:'passli-official-signature-v2',public_key:b64(guest.raw),statement,signature:guest.sign(statement),time:{statement:time,signature:by.sign(time)}};
}
function box(part,text,theirs,plain){
 const hash=sha(text).toString('hex'),mine=generateKeyPairSync('x25519'),key=mine.publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex'),nonce=randomBytes(12);
 const shared=diffieHellman({privateKey:mine.privateKey,publicKey:createPublicKey({key:Buffer.from('302a300506032b656e032100'+theirs,'hex'),format:'der',type:'spki'})}),cipher=createCipheriv('aes-256-gcm',Buffer.from(hkdfSync('sha256',shared,Buffer.from(hash,'hex'),JSON.stringify(['passli:scan-request:v1',part,key,theirs]),32)),nonce);
 cipher.setAAD(Buffer.from(JSON.stringify(['passli:scan-request:v1',part,hash])));const body=Buffer.concat([cipher.update(JSON.stringify(plain)),cipher.final(),cipher.getAuthTag()]);
 return {key,nonce:nonce.toString('hex'),ciphertext:body.toString('hex')};
}
function seal(text,values,signature,cardText=text){
 const asked=JSON.parse(text),answers=asked.asks.filter(ask=>values[ask.item??ask.kind]).map(ask=>ask.kind==='info'?{kind:'info',item:ask.item,value:values[ask.item]}:ask.kind==='card'?{kind:'card',sealed:box('card',cardText,ask.processor.key,values.card)}:{kind:'id',value:values.id});if(signature)answers.push({kind:'sign',signature});
 for(const item of Object.keys(values).filter(name=>!asked.asks.some(ask=>(ask.item??ask.kind)===name)))answers.unshift({kind:'info',item,value:values[item]});
 return {request_hash:sha(text).toString('hex'),sealed:box('answer',text,asked.key,{v:1,answers})};
}
const values=()=>({name:{fullName:'Ada Example'},address:{street:'1 Main St',city:'Springfield',region:'CA',postalCode:'90000',country:'US'},id:{sample:true},card:{cardType:'Visa',cardholder:'Ada Example',cardNumber:'4111 1111 1111 1234',expiration:'2030-01'},email:{email:'ada@example.com'}});
const license={typed:{name:'Ada Example',valid_until:'2030-01-01'}};
async function fixture(t,{timeKeys=async()=>[passli.spki],addressHeader='x-real-ip'}={}){
 let clock=Date.now();const server=createDemo({mode:'real',origin,provider:{begin(){},complete(){},status(){}},now:()=>clock,timeKeys,addressHeader});server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
 t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const read=async response=>{const text=await response.text();let data;try{data=JSON.parse(text);}catch{}return {status:response.status,text,data,headers:response.headers};};
 function screen(kind,at='203.0.113.7'){let cookie='',csrf='';const ask=async(path,body,headers={})=>{const result=await read(await fetch(base+'/api/scan/'+path+(path.includes('?')?'&':'?')+'demo='+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:cookie,'X-Real-IP':typeof at==='function'?at():at,...(body===undefined?{}:{Origin:origin,'Content-Type':'application/json','X-Demo-CSRF':csrf}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}));cookie=result.headers.get('set-cookie')?.split(';')[0]??cookie;csrf=result.data?.csrf??csrf;return result;};
  return {ask,state:async()=>(await ask('state')).data,cookie:()=>cookie};}
 const ticketOf=state=>new URL(state.qr,origin).searchParams.get('ticket');
 const phone=(claim,at='203.0.113.7')=>({ask:async(ticket,action='',body={})=>read(await fetch(base+'/.well-known/passli-request/'+ticket+(action?'/'+action:''),{method:'POST',headers:{'X-Real-IP':at},body:JSON.stringify({claim,...body})}))});
 const login=async(path,body,{from=origin,at='203.0.113.7',held=''}={})=>read(await fetch(base+'/api/scan/login/'+path,{method:'POST',headers:{Origin:from,Cookie:held,'X-Real-IP':at,'Content-Type':'application/json'},body:JSON.stringify(body)}));
 return {server,base,screen,phone,login,ticketOf,advance:ms=>{clock+=ms;},newPhone:at=>phone(b64(randomBytes(32)),at)};
}

test('the QR code holds only the address and a ticket, and is for its own screen',async t=>{
 const f=await fixture(t),kiosk=f.screen('hotel'),state=await kiosk.state(),ticket=f.ticketOf(state);
 const image=await kiosk.ask('qr?ticket='+ticket);assert.equal(image.headers.get('content-type'),'image/svg+xml');assert.equal(image.text,qrSvg('passli:s/demo.passli.app/'+ticket,'M'));assert.match(image.text,/viewBox="0 0 37 37"/,'29 squares and the margin, however much is asked for');
 const other=f.screen('hotel');await other.state();assert.equal((await other.ask('qr?ticket='+ticket)).status,404);
 const link='passli:s/demo.passli.app/'+ticket,size=Number(image.text.match(/viewBox="0 0 (\d+)/)[1]),scale=6,side=size*scale,pixels=new Uint8ClampedArray(side*side*4).fill(255);
 for(const [,x,y,width] of image.text.matchAll(/M(\d+) (\d+)h(\d+)/g))for(let row=0;row<scale;row++)for(let column=0;column<width*scale;column++){const at=((Number(y)*scale+row)*side+Number(x)*scale+column)*4;pixels[at]=pixels[at+1]=pixels[at+2]=0;}
 assert.equal(jsQR(pixels,side,side).data,link);
});
test('one approval checks the guest in: the kiosk learns the first name, the office gets the rest',async t=>{
 const f=await fixture(t),kiosk=f.screen('hotel'),ticket=f.ticketOf(await kiosk.state()),phone=f.newPhone(),request=await phone.ask(ticket);
 assert.equal(request.status,200,request.text);const asked=JSON.parse(request.text);assert.deepEqual([asked.company,asked.desk,asked.host],['Quillmere Hotel','Lobby kiosk 1','demo.passli.app']);assert.match(asked.notice,/deleted within 30 minutes/);assert.match(asked.notice,/last 4/);assert.equal(asked.asks.at(-1).text,hotelTerms);
 assert.equal((await kiosk.state()).state,'opened');
 const answer=seal(request.text,values(),personal(request.text)),sent=await phone.ask(ticket,'answer',answer);assert.equal(sent.status,200,sent.text);
 const done=await kiosk.state();assert.deepEqual([done.state,done.firstName,done.room],['done','Ada','412']);assert.doesNotMatch(JSON.stringify(done),/Example|1234|Main/);
 const office=await kiosk.ask('office');assert.match(office.text,/1 Main St/);assert.doesNotMatch(office.text,/4111/);assert.equal(office.data.terms.level,3);const {card,id}=office.data;assert.match(card.token,/^tok_demo_/);assert.deepEqual([card.brand,card.last4,card.limit.amount],['Visa','1234','600.00']);assert.deepEqual([id.signed,id.facts.over_21,'birth_date' in id.facts],[true,true,false],'only the facts that were asked for');
 assert.equal((await kiosk.ask('bill',{what:'stay'})).data.billed.at(-1).amount,'423.36');const more=await kiosk.ask('bill',{what:'extras'});assert.equal(more.status,400);assert.match(more.data.error,/more than the guest approved/);
 assert.equal((await phone.ask(ticket,'answer',answer)).status,200,'the same answer again, when the phone did not hear back');assert.equal((await phone.ask(ticket,'answer',seal(request.text,values(),personal(request.text)))).status,409,'another answer');
 const other=f.screen('hotel');await other.state();assert.equal((await other.ask('office')).text,'{}','another visitor sees nothing');
 assert.equal((await f.screen('hotel').state()).state,'waiting');
});
test('a ticket is for one phone, once, and a QR code ends',async t=>{
 const f=await fixture(t),kiosk=f.screen('hotel'),first=f.ticketOf(await kiosk.state());
 f.advance(minute);const second=f.ticketOf(await kiosk.state());assert.notEqual(second,first);
 f.advance(10000);const mine=f.newPhone(),opened=await mine.ask(first);assert.equal(opened.status,200,'a code that was just replaced still opens');assert.equal((await mine.ask(first)).text,opened.text,'the same phone gets the same request');
 assert.equal((await f.newPhone().ask(first)).status,409);assert.equal((await f.newPhone().ask(second)).status,410,'the other code of this screen ended');
 assert.equal((await mine.ask(first,'decline')).status,200);const again=await kiosk.state();assert.equal(again.state,'waiting');assert.match(again.message,/declined/);assert.equal((await mine.ask(first)).status,410);
 const old=f.ticketOf(again);f.advance(minute+15000);assert.equal((await f.newPhone().ask(old)).status,410);
 const late=f.ticketOf(await kiosk.state()),slow=f.newPhone(),text=(await slow.ask(late)).text;f.advance(5*minute);assert.equal((await slow.ask(late,'answer',seal(text,values(),personal(text)))).status,410);assert.equal((await kiosk.state()).state,'waiting');
});
test('the hotel accepts only a person’s signature under exactly its request',async t=>{
 const f=await fixture(t),kiosk=f.screen('hotel'),ticket=f.ticketOf(await kiosk.state()),phone=f.newPhone(),{text}=await phone.ask(ticket),changed=text.replace('$189','$1'),raised=text.replace('600.00','900.00');
 const bad=[['no signature',seal(text,values(),null)],['another text',seal(text,values(),personal(changed))],['an agent',seal(text,values(),personal(text,{agent:'agent-1'}))],['Level 1',seal(text,values(),personal(text,{level:1}))],['a stranger’s time stamp',seal(text,values(),personal(text,{by:signer()}))],['another website',seal(text,values(),personal(text,{site:'https://evil.example'}))],['sealed for another request',{...seal(text,values(),personal(text)),sealed:seal(changed,values(),personal(text)).sealed}],['a card for a higher limit',seal(text,values(),personal(text),raised)],['no card number',seal(text,{...values(),card:{cardType:'Visa',cardNumber:'x'}},personal(text))],['an empty ID',seal(text,{...values(),id:{typed:{}}},personal(text))],['a missing item',seal(text,{name:{fullName:'Ada Example'}},personal(text))],['an item not asked for',seal(text,{...values(),passport:{passportNumber:'1'}},personal(text))]];
 for(const [name,answer] of bad)assert.equal((await phone.ask(ticket,'answer',answer)).status,400,name);
 assert.equal((await kiosk.state()).state,'opened');assert.equal((await f.newPhone().ask(ticket,'answer',seal(text,values(),personal(text)))).status,409,'another phone');
 assert.equal((await phone.ask(ticket,'answer',seal(text,values(),personal(text)))).status,200);
});
test('when Passli’s keys can’t be read, nothing is accepted and the phone can send again',async t=>{
 let up=false;const f=await fixture(t,{timeKeys:passliTimeKeys({request:async()=>up?new Response(JSON.stringify({timeKeys:[{publicKey:passli.spki}]})):new Response('',{status:500})})}),kiosk=f.screen('hotel'),ticket=f.ticketOf(await kiosk.state()),phone=f.newPhone(),{text}=await phone.ask(ticket),answer=seal(text,values(),personal(text));
 assert.equal((await phone.ask(ticket,'answer',answer)).status,503);up=true;assert.equal((await phone.ask(ticket,'answer',answer)).status,200);
});
test('everything is deleted after 30 minutes, or at once with Start again',async t=>{
 const f=await fixture(t),kiosk=f.screen('hotel');
 const checkIn=async()=>{const ticket=f.ticketOf(await kiosk.state()),phone=f.newPhone(),{text}=await phone.ask(ticket);assert.equal((await phone.ask(ticket,'answer',seal(text,values(),personal(text)))).status,200);};
 await checkIn();f.advance(29*minute);assert.equal((await kiosk.state()).state,'done');f.advance(minute);assert.equal((await kiosk.state()).state,'waiting','looking at the page does not keep it longer');assert.equal((await kiosk.ask('office')).text,'{}');
 await checkIn();assert.equal((await kiosk.ask('restart',{},{'X-Demo-CSRF':'wrong'})).status,403);assert.equal((await kiosk.ask('restart',{},{Origin:'https://evil.example'})).status,403);
 assert.equal((await kiosk.ask('restart',{})).data.state,'waiting');assert.equal((await kiosk.ask('office')).text,'{}');
});
test('the TV’s request is only a login, on the website’s own page, for the TV that was scanned',async t=>{
 const f=await fixture(t),tv=f.screen('tv');await tv.state();assert.equal((await tv.ask('restart',{name:'Bedroom <b>'})).data.desk,'Living room TV');assert.equal((await tv.ask('restart',{name:'Bedroom TV'})).data.desk,'Bedroom TV');
 const ticket=f.ticketOf(await tv.state()),phone=f.newPhone(),request=JSON.parse((await phone.ask(ticket)).text);assert.deepEqual([request.company,request.desk,request.asks.map(({kind})=>kind)],['Ploverbox TV','Bedroom TV',['login']]);
 const url=new URL(request.asks[0].url);assert.equal(url.origin,origin);assert.equal(url.pathname,'/tv/login/');const login=url.hash.slice(1);assert.ok(!url.href.includes(ticket),'the ticket on the screen does not open the login page');
 assert.equal((await phone.ask(ticket,'answer',{request_hash:'0',sealed:{}})).status,400);assert.deepEqual((await f.login('state',{login})).data,{desk:'Bedroom TV',done:false,near:true});
 assert.equal((await f.login('state',{login},{from:'https://evil.example'})).status,403);assert.equal((await f.login('state',{login:b64(randomBytes(32))})).status,410);
 const {data}=await f.login('options',{login,operation:'register'});assert.equal(data.options.rp.id,'demo.passli.app');assert.equal(data.options.rp.name,'Ploverbox TV');assert.equal((await f.login('verify',{login,requestId:data.requestId,response:{}})).status,400);assert.equal((await tv.state()).state,'opened');
 f.advance(5*minute);assert.equal((await f.login('state',{login})).status,410);
});
// A passkey in software: ES256, attestation "none".
function passkey(){
 const pair=generateKeyPairSync('ec',{namedCurve:'P-256'}),jwk=pair.publicKey.export({format:'jwk'}),id=randomBytes(16);let handle,count=0;
 const client=(type,challenge)=>Buffer.from(JSON.stringify({type,challenge,origin,crossOrigin:false})),data=(flags,rest=Buffer.alloc(0))=>{const counter=Buffer.alloc(4);counter.writeUInt32BE(++count);return Buffer.concat([sha('demo.passli.app'),Buffer.from([flags]),counter,rest]);};
 return {
  create(options){handle=options.user.id;const cose=Buffer.concat([Buffer.from('a5010203262001215820','hex'),Buffer.from(jwk.x,'base64url'),Buffer.from('225820','hex'),Buffer.from(jwk.y,'base64url')]),auth=data(0x45,Buffer.concat([Buffer.alloc(16),Buffer.from([0,16]),id,cose]));
   return {id:b64(id),rawId:b64(id),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(client('webauthn.create',options.challenge)),transports:['internal'],attestationObject:b64(Buffer.concat([Buffer.from('a363666d74646e6f6e656761747453746d74a068617574684461746158','hex'),Buffer.from([auth.length]),auth]))}};},
  get(options){const auth=data(0x05),json=client('webauthn.get',options.challenge);return {id:b64(id),rawId:b64(id),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(json),authenticatorData:b64(auth),signature:b64(sign('sha256',Buffer.concat([auth,sha(json)]),pair.privateKey)),userHandle:handle}};},
 };
}
test('a passkey logs in the scanned TV once; the account ends after 30 minutes',async t=>{
 const f=await fixture(t),tv=f.screen('tv'),mine=passkey();
 const scan=async()=>{const phone=f.newPhone();return new URL(JSON.parse((await phone.ask(f.ticketOf(await tv.state()))).text).asks[0].url).hash.slice(1);};
 const use=async(login,operation)=>{const {data}=await f.login('options',{login,operation});return f.login('verify',{login,requestId:data.requestId,response:operation==='register'?mine.create(data.options):mine.get(data.options)});};
 const login=await scan(),made=await use(login,'register');assert.equal(made.status,200,made.text);assert.equal(made.data.done,true);assert.equal((await tv.state()).state,'done');assert.equal((await f.login('options',{login,operation:'login'})).status,409);
 await tv.ask('restart',{});assert.equal((await tv.state()).state,'waiting');const second=await use(await scan(),'login');assert.equal(second.status,200,second.text);assert.equal((await tv.state()).state,'done');
 await tv.ask('restart',{});const from=await scan(),other=await scan().catch(()=>null);assert.equal(other,null,'no second code while a phone has the request');
 const {data}=await f.login('options',{login:from,operation:'login'}),response=mine.get(data.options);assert.equal((await f.login('verify',{login:b64(randomBytes(32)),requestId:data.requestId,response})).status,410);
 f.advance(30*minute);const late=await use(await scan(),'login');assert.equal(late.status,400);assert.match(late.data.error,/last 30 minutes/);assert.equal((await tv.state()).state,'opened');
});
test('the pages load without inline code, and the start page has both examples of the same scan',async t=>{
 const f=await fixture(t),home=await(await fetch(f.base+'/')).text();assert.match(home,/href="\/hotel\/"/);assert.match(home,/href="\/tv\/"/);assert.match(home,/same scan/);assert.match(home,/rp1\.passli\.com/);assert.doesNotMatch(home,/LoA|Netflix/i);for(const name of ['northstar','schwab','wire'])assert.match(home,new RegExp('href="/'+name+'/"'));
 for(const path of ['/hotel/','/tv/','/tv/login/']){const text=await(await fetch(f.base+path)).text();assert.doesNotMatch(text,/<script(?![^>]*src)|style=|NETFLIX/i);}
 for(const path of ['/scan.js','/tv-login.js','/scan-passkey.js'])assert.match((await fetch(f.base+path)).headers.get('content-type'),/javascript/);
 assert.equal((await fetch(f.base+'/tv/phone/?ticket=old',{redirect:'manual'})).headers.get('location'),'/tv/');
});
// Opens the TV's code and uses the passkey from `at`.
async function passkeyLogin(f,tv,mine,operation,at){
 const {text}=await f.newPhone().ask(f.ticketOf(await tv.state())),login=new URL(JSON.parse(text).asks[0].url).hash.slice(1),{data}=await f.login('options',{login,operation},{at});
 return {login,...await f.login('verify',{login,requestId:data.requestId,response:operation==='register'?mine.create(data.options):mine.get(data.options)},{at})};
}
test('from another network the TV asks for the number on the phone, once',async t=>{
 const f=await fixture(t),tv=f.screen('tv'),mine=passkey(),far='198.51.100.9';
 let done=await passkeyLogin(f,tv,mine,'register',far);assert.equal(done.data.done,false);assert.match(done.data.number,/^[0-9]{4}$/);let state=await tv.state();assert.equal(state.state,'number');assert.ok(!JSON.stringify(state).includes(done.data.number+'"'),'the TV does not show it');
 const held=done.headers.get('set-cookie');assert.match(held,/HttpOnly; SameSite=Strict/);assert.equal((await f.login('state',{login:done.login},{held:held.split(';')[0]})).data.number,done.data.number,'the page can be opened again');
 for(const other of ['',held.split('=')[0]+'='+b64(randomBytes(32))]){const seen=await f.login('state',{login:done.login},{held:other});assert.equal(seen.data.used,true);assert.ok(!seen.text.includes(done.data.number),'an attacker who opened the code of their own TV has the secret, and gets no number');}
 const wrong=String((Number(done.data.number)+1)%10000).padStart(4,'0');state=(await tv.ask('number',{number:wrong})).data;assert.equal(state.state,'waiting');assert.match(state.message,/Scan again/);assert.equal((await tv.ask('number',{number:done.data.number})).status,410,'one try');assert.equal((await f.login('state',{login:done.login})).data.wrong,true,'the phone says so');assert.equal((await f.login('options',{login:done.login,operation:'login'})).status,409);
 done=await passkeyLogin(f,tv,mine,'login',far);assert.equal((await tv.ask('number',{number:done.data.number})).data.state,'done');assert.deepEqual((await f.login('state',{login:done.login})).data,{desk:'Living room TV',near:true,done:true});
 // Another browser can't answer for this TV.
 const other=f.screen('tv');await other.state();assert.equal((await other.ask('number',{number:done.data.number})).status,410);
});
test('a TV that moves to the phone’s network after the scan still asks for the number',async t=>{
 const f=await fixture(t),mine=passkey(),far='198.51.100.9';let at=far;const tv=f.screen('tv',()=>at),{text}=await f.newPhone().ask(f.ticketOf(await tv.state())),login=new URL(JSON.parse(text).asks[0].url).hash.slice(1);
 assert.equal((await f.login('state',{login})).data.far,true,'the page warns before the passkey');at='203.0.113.7';await tv.state();assert.equal((await f.login('state',{login})).data.near,false);
 const {data}=await f.login('options',{login,operation:'register'});assert.ok((await f.login('verify',{login,requestId:data.requestId,response:mine.create(data.options)})).data.number);
});
test('without a trusted address the number is always asked for',async t=>{
 const f=await fixture(t,{addressHeader:null}),tv=f.screen('tv');assert.ok((await passkeyLogin(f,tv,passkey(),'register','203.0.113.7')).data.number,'a visitor’s own header counts for nothing');
 const at=(remoteAddress,value)=>networkOf({socket:{remoteAddress},headers:{'x-real-ip':value}},'x-real-ip');
 assert.equal(at('127.0.0.1','203.0.113.7'),'203.0.113.7');assert.equal(at('::1','2001:db8:1:2:aaaa::1'),at('::1','2001:db8:1:2::9'));assert.notEqual(at('::1','2001:db8:1:3::1'),at('::1','2001:db8:1:2::1'));assert.equal(at('::1','2001:db8::1'),at('::1','2001:db8::2'));for(const value of ['10.0.0.1','fd00::1','x',undefined])assert.equal(at('127.0.0.1',value),null,String(value));assert.equal(at('198.51.100.9','203.0.113.7'),'198.51.100.9','a direct visitor’s header counts for nothing');
});
test('a typed license is shown as unconfirmed, and no whole number is kept',async t=>{
 const f=await fixture(t),kiosk=f.screen('hotel'),ticket=f.ticketOf(await kiosk.state()),phone=f.newPhone(),{text}=await phone.ask(ticket);assert.equal((await phone.ask(ticket,'answer',seal(text,{...values(),id:license},personal(text)))).status,200);
 const office=await kiosk.ask('office');assert.equal(office.data.id.signed,false);assert.equal(office.data.id.typed,'Ada Example, 2030-01-01');assert.doesNotMatch(office.text,/D765|4111/);
});
test('a page left open keeps its screen, and one visitor does not push out the others',async t=>{
 const f=await fixture(t),kiosk=f.screen('hotel'),{csrf}=await kiosk.state();for(let i=0;i<4;i++){f.advance(20*minute);const reply=await kiosk.ask('state');assert.match(reply.headers.get('set-cookie'),/Max-Age=1800/);assert.equal(reply.data.csrf,csrf);}
 for(let i=0;i<100;i++)assert.equal((await f.screen('hotel','198.51.100.9').ask('state')).status,200);assert.equal((await f.screen('hotel','198.51.100.9').ask('state')).status,429);assert.equal((await kiosk.state()).csrf,csrf);
});
test('rows of the older TV demo still end by themselves',async t=>{
 const {DatabaseSync}=await import('node:sqlite'),{mkdtempSync,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),folder=mkdtempSync(join(tmpdir(),'demo-tv-')),file=join(folder,'demo.sqlite');
 let db=new DatabaseSync(file);db.exec('CREATE TABLE demo_tvs (key TEXT PRIMARY KEY, device TEXT, data TEXT NOT NULL)');for(const [key,expires] of [['old',1],['new',Date.now()+1e9]])db.prepare('INSERT INTO demo_tvs VALUES (?,?,?)').run(key,key,JSON.stringify({expires}));db.close();
 const server=createDemo({database:file});server.listen(0);await once(server,'listening');await new Promise(resolve=>server.close(resolve));db=new DatabaseSync(file);assert.deepEqual(db.prepare('SELECT key FROM demo_tvs').all().map(({key})=>key),['new']);db.close();rmSync(folder,{recursive:true,force:true});
});

test('a phone logs the TV in without the login page; from another network only the TV’s number does it',async t=>{
 const f=await fixture(t),mine=passkey(),far='198.51.100.9',tv=f.screen('tv');await passkeyLogin(f,tv,mine,'register');assert.equal((await tv.state()).state,'done');
 const inApp=async at=>{await tv.ask('restart',{});const phone=f.newPhone(at),ticket=f.ticketOf(await tv.state()),{text}=await phone.ask(ticket),page=new URL(JSON.parse(text).asks[0].url).hash.slice(1),asked=(await phone.ask(ticket,'passkey')).data,{response,id}=mine.get({challenge:asked.challenge});const {clientDataJSON,authenticatorData,signature,userHandle}=response;return {phone,ticket,page,asked,credential:{id,clientDataJSON,authenticatorData,signature,userHandle}};};
 const near=await inApp();assert.deepEqual([near.asked.rp_id,near.asked.same_network],['demo.passli.app',true]);
 assert.equal((await f.newPhone().ask(near.ticket,'passkey')).status,409,'another phone');assert.equal((await near.phone.ask(near.ticket,'login',{credential:{...near.credential,signature:'AAAA'}})).status,400);assert.equal((await near.phone.ask(near.ticket,'login',{credential:near.credential})).status,400,'a challenge is for one try');
 const again=await inApp();assert.deepEqual((await again.phone.ask(again.ticket,'login',{credential:again.credential})).data,{done:true});assert.equal((await tv.state()).state,'done');
 const away=await inApp(far);assert.equal(away.asked.same_network,false);const got=await away.phone.ask(away.ticket,'login',{credential:away.credential});assert.match(got.data.number,/^[0-9]{4}$/);
 const state=await tv.state();assert.equal(state.state,'number');assert.ok(!JSON.stringify(state).includes(got.data.number),'the screen does not show it');assert.ok(!(await f.login('state',{login:away.page})).text.includes(got.data.number),'nor does the page of the same request');
 assert.ok(!(await away.phone.ask(away.ticket)).text.includes(got.data.number),'opening it again does not give it');assert.equal((await away.phone.ask(away.ticket,'login',{credential:away.credential})).status,409);assert.equal((await f.login('options',{login:away.page,operation:'login'})).status,409);
 assert.equal((await tv.ask('number',{number:got.data.number})).data.state,'done');
});
test('a number that nobody types ends with its login, and a passkey of a deleted account leaves the TV free to try again',async t=>{
 const f=await fixture(t),mine=passkey(),tv=f.screen('tv');await passkeyLogin(f,tv,mine,'register');
 const start=async(at,key=mine)=>{await tv.ask('restart',{});const phone=f.newPhone(at),ticket=f.ticketOf(await tv.state());await phone.ask(ticket);const {challenge}=(await phone.ask(ticket,'passkey')).data,{id,response:{clientDataJSON,authenticatorData,signature,userHandle}}=key.get({challenge});return {phone,ticket,reply:await phone.ask(ticket,'login',{credential:{id,clientDataJSON,authenticatorData,signature,userHandle:userHandle??'AAAA'}})};};
 assert.ok((await start('198.51.100.9')).reply.data.number);assert.equal((await tv.state()).state,'number');f.advance(5*minute+1);const after=await tv.state();assert.equal(after.state,'waiting');assert.match(after.message,/without an answer/);
 const unknown=await start(undefined,passkey());assert.equal(unknown.reply.status,400);assert.equal((await unknown.phone.ask(unknown.ticket,'passkey')).status,200,'another passkey');assert.equal((await unknown.phone.ask(unknown.ticket,'decline')).status,200);assert.equal((await tv.state()).state,'waiting');
});
