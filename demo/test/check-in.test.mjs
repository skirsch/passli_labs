import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {b64,box,fixture,minute,passkey,sha} from './scan-support.mjs';
import {qrSvg} from '../qr.mjs';

const values={hotel:()=>({name:{fullName:'Ada Example'},address:{street:'1 Main St',city:'Springfield',region:'CA',postalCode:'90000'},phone:{phoneNumber:'+1 555 0100'},email:{email:'ada@example.com'}}),airlines:()=>({name:{fullName:'Ada Example'},email:{email:'ada@example.com'},phone:{phoneNumber:'+1 555 0100'},known_traveler:{knownTravelerNumber:'TT0000000'}})};
const wellKnown='/.well-known/passli-request',login={username:'guest-123456',password:'abcde-fghij-kmnop-qrstu'};
/** What the phone and Passli make: the information, sealed, and a passkey's signature that covers it and the request. */
function answer(text,info,mine,{sealed=info,from=text}={}){
 const salt=b64(randomBytes(32)),plain=value=>JSON.stringify({v:1,answers:Object.entries(value).map(([item,one])=>({kind:'info',item,value:one})),salt}),request_hash=sha(text).toString('hex');
 const challenge=b64(sha(JSON.stringify(['passli:scan-passkey:v1',sha(from).toString('hex'),sha(plain(info)).toString('hex')]))),{id,response}=mine.get({challenge});
 return {request_hash,sealed:box('answer',text,JSON.parse(text).key,plain(sealed)),passkey:{id,clientDataJSON:response.clientDataJSON,authenticatorData:response.authenticatorData,signature:response.signature,publicKey:mine.publicKey}};
}
async function site(t,id='hotel',f){
 f??=await fixture(t);const origin='https://demo-'+id+'.passli.app',at=f.base+'/at/'+id;
 const post=async(path,body)=>{const reply=await fetch(at+path,{method:'POST',body:JSON.stringify(body)}),text=await reply.text();return {status:reply.status,text,data:JSON.parse(text)};};
 const scan=()=>post(wellKnown,{});
 async function open(){const {data:{ticket}}=await scan(),claim=b64(randomBytes(32)),ask=(action,body={})=>post(wellKnown+'/'+ticket+action,{claim,...body}),{text}=await ask('');return {text,password:(given=login)=>ask('/password',given),send:body=>ask('/answer',body)};}
 function browser({from=origin}={}){let cookie='';return {cookie:()=>cookie,async ask(path,body={}){const reply=await fetch(at+'/api/'+path,{method:'POST',headers:{Origin:from,Cookie:cookie},body:JSON.stringify(body)});cookie=reply.headers.get('set-cookie')?.split(';')[0]??cookie;return {status:reply.status,data:await reply.json()};}};}
 const mine=passkey(origin);
 return {...f,origin,at,info:values[id],mine,scan,open,browser,get:async path=>(await fetch(at+path)).text(),
  async create(page){const {requestId,options}=(await page.ask('passkey/options')).data;return page.ask('passkey/verify',{requestId,response:mine.create(options)});}};
}
const codeOf=reply=>new URL(reply.data.open).hash.slice(1);

test('each company has a sign that is the same for everybody, and the file from which the code is made',async t=>{
 for(const [id,name] of [['hotel','Quillmere Hotel'],['airlines','Demo Airlines']]){
  const f=await site(t,id),host='demo-'+id+'.passli.app',image=await f.get('/sign.svg');assert.equal(image,qrSvg('https://passli.app/s#'+host,'M'));f.advance(5*minute);assert.equal(await f.get('/sign.svg'),image);
  const page=await f.get('/'),sign=page.match(/<main.*<\/main>/s)[0];assert.equal(sign.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(),name+' Scan this QR code to check in');assert.match(sign,new RegExp('href="https://passli\\.app/s#'+host.replaceAll('.','\\.')+'"'));assert.doesNotMatch(page,/\{\{/);
  assert.deepEqual(JSON.parse(await f.get('/.well-known/passli-sign.json')),{v:1,name,logo:'https://'+host+'/logo.svg',sentence:'Scan this QR code to check in',page:'https://'+host+'/check-in/'});assert.match(await f.get('/logo.svg'),/^<svg/);
  for(const path of ['/check-in/','/checked-in/','/demo-login/']){const text=await f.get(path);assert.doesNotMatch(text,/\{\{/);assert.doesNotMatch(text.match(/<main.*<\/main>/s)[0],/Passli/,path);}
 }
});
test('the old address leads to the hotel’s own site, and only a host name of its own shows a company on a computer',async t=>{
 const f=await fixture(t);for(const [path,to] of [['/hotel/','https://demo-hotel.passli.app/'],['/hotel/check-in/','https://demo-hotel.passli.app/'],['/airlines','https://demo-airlines.passli.app/']])assert.equal((await fetch(f.base+path,{redirect:'manual'})).headers.get('location'),to);
 assert.equal((await fetch(f.base+wellKnown,{method:'POST',body:'{}'})).status,404,'no sign at this address');assert.equal((await fetch(f.base+'/at/constructor/')).status,404);
});
test('a passkey checks the guest in with one approval, and the reservation is the account’s',async t=>{
 const f=await site(t),desktop=f.browser(),made=await f.create(desktop);assert.equal(made.status,200,JSON.stringify(made.data));assert.equal(made.data.passkeys.length,1);
 const {text,send}=await f.open(),asked=JSON.parse(text);
 assert.deepEqual([asked.company,asked.purpose,asked.host,asked.desk,asked.asks.map(ask=>[ask.kind,ask.item,ask.required])],['Quillmere Hotel','Check in at','demo-hotel.passli.app','Sign',[['info','name',true],['info','address',true],['info','phone',true],['info','email',false],['passkey',undefined,undefined]]]);assert.deepEqual(asked.asks.at(-1),{kind:'passkey',rp_id:'demo-hotel.passli.app',password:true});
 const body=answer(text,f.info(),f.mine),sent=await send(body);assert.equal(sent.status,200,sent.text);assert.match(sent.data.open,/^https:\/\/demo-hotel\.passli\.app\/checked-in\/#[\w-]{43}$/);assert.equal((await send(body)).data.open,sent.data.open,'the phone did not hear back');
 const phone=f.browser(),{stay}=(await phone.ask('arrive',{code:codeOf(sent)})).data;assert.match(stay.title,/^Room \d{3}$/);assert.deepEqual([stay.passkeyMade,stay.info.map(({value})=>value)],[false,['Ada Example','1 Main St, Springfield, CA 90000','+1 555 0100','ada@example.com']]);assert.ok(!phone.cookie().includes(codeOf(sent)));
 assert.equal((await f.browser().ask('arrive',{code:codeOf(sent)})).status,410,'the code works once');assert.equal((await f.browser().ask('state')).data.stay,null,'another visitor sees nothing');for(const code of [undefined,'x',phone.cookie().split('=')[1]])assert.equal((await f.browser().ask('arrive',{code})).status,410);
 // Another day: the same reservation, though the name is another one.
 const again=await f.open(),{email,...less}=f.info(),back=await again.send(answer(again.text,{...less,name:{fullName:'A. Example'}},f.mine));assert.equal(back.status,200,back.text);const later=(await phone.ask('arrive',{code:codeOf(back)})).data.stay;assert.deepEqual([later.title,later.facts],[stay.title,stay.facts]);assert.equal(later.info.length,3);
 // Deleted on the page: it no longer counts.
 assert.deepEqual((await desktop.ask('passkey/delete')).data.passkeys,[]);const gone=await f.open();assert.equal((await gone.send(answer(gone.text,f.info(),f.mine))).status,400);
});
test('a saved password checks the guest in and makes a passkey for the next time',async t=>{
 const f=await site(t,'airlines'),desktop=f.browser();assert.equal((await desktop.ask('join',login)).data.login,login.username);
 const {text,password,send}=await f.open(),early=await send(answer(text,f.info(),f.mine));assert.equal(early.status,400,'a new passkey before the password');
 const entered=await password();assert.equal(entered.status,200,entered.text);assert.match(entered.data.user.id,/^[\w-]{22,86}$/);assert.doesNotMatch(entered.text,/123456/);
 const sent=await send(answer(text,f.info(),f.mine));assert.equal(sent.status,200,sent.text);const phone=f.browser(),{data}=await phone.ask('arrive',{code:codeOf(sent)});assert.equal(data.stay.passkeyMade,true);assert.match(data.stay.about,/DEMO 27/);assert.deepEqual([data.login,data.passkeys.length],[login.username,1]);
 // The page beside the sign knows the new passkey, the next scan needs no password, and the site's own login takes it too.
 assert.equal((await desktop.ask('state')).data.passkeys.length,1);const next=await f.open(),back=await next.send(answer(next.text,f.info(),f.mine));assert.equal(back.status,200,back.text);assert.equal((await phone.ask('arrive',{code:codeOf(back)})).data.stay.passkeyMade,false);
 const other=f.browser(),{requestId,options}=(await other.ask('passkey/login-options')).data,given=f.mine.get(options);given.response.userHandle=entered.data.user.id;assert.equal((await other.ask('passkey/login',{requestId,response:given})).data.login,login.username);
 // Deleting the passkey keeps the login: it can be tried again.
 const less=(await desktop.ask('passkey/delete')).data;assert.deepEqual([less.login,less.passkeys],[login.username,[]]);
});
test('a wrong name or password checks nobody in, makes nothing, and ends that scan',async t=>{
 const f=await site(t),desktop=f.browser();await desktop.ask('join',login);const said=new Set();
 for(const wrong of [{...login,password:login.password+'x'},{...login,username:'guest-999999'},{...login,username:'__proto__'}]){const {text,password,send}=await f.open(),reply=await password(wrong);assert.equal(reply.status,400);said.add(reply.text);assert.equal((await password()).status,410,'no second try');assert.equal((await send(answer(text,f.info(),f.mine))).status,410);}
 assert.equal(said.size,1,'nothing says which was wrong');assert.deepEqual((await desktop.ask('state')).data.passkeys,[]);
 // The same limit on the page and from phones.
 for(let at=0;at<10;at++)await f.browser().ask('login',{...login,password:'wrong'});const late=await f.open();assert.equal((await late.password()).status,400);assert.equal((await f.browser().ask('login',login)).status,429);
 f.advance(10*minute);assert.equal((await f.browser().ask('login',login)).data.login,login.username);
});
test('the signature is for exactly this request, this site and this information',async t=>{
 const f=await site(t);await f.create(f.browser());const {text,send}=await f.open(),other=(await f.open()).text,{phone,...without}=f.info(),good=()=>answer(text,f.info(),f.mine),stranger=passkey(f.origin);
 for(const [name,body] of [['other information',answer(text,f.info(),f.mine,{sealed:{...f.info(),name:{fullName:'Eve'}}})],['another request',answer(text,f.info(),f.mine,{from:other})],['no passkey',{...good(),passkey:undefined}],['a passkey that nobody knows',answer(text,f.info(),stranger)],['a stranger’s key under this passkey’s name',{...answer(text,f.info(),stranger),passkey:{...answer(text,f.info(),stranger).passkey,id:good().passkey.id}}],['a missing item',answer(text,without,f.mine)],['an empty item',answer(text,{...f.info(),name:{fullName:' '}},f.mine)],['an item not asked for',answer(text,{...f.info(),passport:{passportNumber:'1'}},f.mine)]])assert.equal((await send(body)).status,400,name);
 assert.equal((await send(good())).status,200);assert.equal((await send(good())).status,409,'another answer');
 // The airline knows neither the hotel's passkeys nor its passwords.
 const air=await site(t,'airlines',f);await f.browser().ask('join',login);const there=await air.open();assert.equal((await there.send(answer(there.text,air.info(),f.mine))).status,400);assert.equal((await there.password()).status,400);assert.equal((await f.browser().ask('login',login)).status,200);
});
test('the ordinary page checks in without Passli, and takes only made-up logins',async t=>{
 const f=await site(t),guest=f.browser();assert.equal((await guest.ask('check-in',{...f.info(),phone:{}})).status,400);const {data}=await guest.ask('check-in',{...f.info(),email:{email:''}});assert.equal(data.stay.info.length,3);assert.equal((await guest.ask('state')).data.stay.info[0].value,'Ada Example');
 assert.equal((await f.browser({from:'https://evil.example'}).ask('check-in',f.info())).status,403);assert.equal((await f.browser({from:'https://demo-airlines.passli.app'}).ask('state')).status,403);assert.equal((await fetch(f.at+'/api/state')).status,405);
 assert.equal((await guest.ask('delete')).data.stay,null);for(const bad of [{...login,username:'ada@example.com'},{...login,password:'my own password'},{}])assert.equal((await guest.ask('join',bad)).status,400);
 await guest.ask('join',login);assert.equal((await guest.ask('join',{...login,username:'guest-000001'})).status,409);assert.equal((await f.browser().ask('join',login)).status,409,'a name is for one');
 await f.create(guest);assert.equal((await f.create(guest).catch(()=>({status:409}))).status,409);assert.deepEqual((await guest.ask('logout')).data,{login:null,passkeys:[],stay:null});
});
test('an address from somebody else shows a check-in, but never takes over the login of this browser',async t=>{
 const f=await site(t),thief=f.browser();await f.create(thief);const {text,send}=await f.open(),sent=await send(answer(text,f.info(),f.mine)),guest=f.browser();await guest.ask('join',login);
 const {login:still,stay}=(await guest.ask('arrive',{code:codeOf(sent)})).data;assert.equal(still,login.username);assert.ok(stay);assert.equal((await guest.ask('state')).data.login,login.username);
});
test('a wrong answer leaves the page its one open question',async t=>{
 const f=await site(t),page=f.browser(),first=(await page.ask('passkey/options')).data;assert.equal((await page.ask('passkey/verify',{requestId:'other',response:{}})).status,400);assert.equal((await page.ask('passkey/options')).data.requestId,first.requestId);
 const asked=(await page.ask('passkey/login-options')).data;assert.equal((await page.ask('passkey/login',{requestId:'other',response:{}})).status,400);assert.equal((await page.ask('passkey/login-options')).data.requestId,asked.requestId);
});
test('only a few passwords are checked at once',async t=>{
 const f=await site(t),page=f.browser();await page.ask('join',login);const all=await Promise.all(Array.from({length:12},(_,at)=>f.browser().ask('login',{username:'guest-90000'+at%10,password:'x'}))),seen=new Set(all.map(({status})=>status));assert.ok(seen.has(503));assert.ok([...seen].every(status=>[400,503].includes(status)));assert.equal((await f.browser().ask('login',login)).data.login,login.username);
});
test('everything ends after 30 minutes, a code sooner',async t=>{
 const f=await site(t);await f.create(f.browser());const first=await f.open(),sent=await first.send(answer(first.text,f.info(),f.mine));f.advance(5*minute);assert.equal((await f.browser().ask('arrive',{code:codeOf(sent)})).status,410);
 const guest=f.browser();await guest.ask('check-in',f.info());await guest.ask('join',login);f.advance(24*minute);assert.equal((await guest.ask('state')).data.login,login.username);f.advance(6*minute);assert.deepEqual((await guest.ask('state')).data,{login:null,passkeys:[],stay:null},'looking does not keep it longer');
});
