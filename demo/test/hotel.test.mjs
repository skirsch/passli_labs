import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {b64,box,fixture,minute,origin,passkey,sha} from './scan-support.mjs';
import {createHotel,hotelSign} from '../hotel.mjs';
import {qrSvg} from '../qr.mjs';

const info=()=>({name:{fullName:'Ada Example'},address:{street:'1 Main St',city:'Springfield',region:'CA',postalCode:'90000'},phone:{phoneNumber:'+1 555 0100'},email:{email:'ada@example.com'}});
/** What the phone and Passli make: the information, sealed, and a passkey's signature that covers it and the request. */
function answer(text,values,mine,{sealed=values,from=text}={}){
 const plain=value=>JSON.stringify({v:1,answers:Object.entries(value).map(([item,one])=>({kind:'info',item,value:one})),salt}),salt=b64(randomBytes(32)),request_hash=sha(text).toString('hex');
 const challenge=b64(sha(JSON.stringify(['passli:scan-passkey:v1',sha(from).toString('hex'),sha(plain(values)).toString('hex')]))),{id,response}=mine.get({challenge});
 return {request_hash,sealed:box('answer',text,JSON.parse(text).key,plain(sealed)),passkey:{id,clientDataJSON:response.clientDataJSON,authenticatorData:response.authenticatorData,signature:response.signature,publicKey:mine.publicKey}};
}
async function hotel(t){
 const f=await fixture(t),scan=async(at='203.0.113.7')=>(await fetch(f.base+'/.well-known/passli-request',{method:'POST',headers:{'X-Real-IP':at},body:'{}'}));
 const open=async(at)=>{const {ticket}=await(await scan(at)).json(),phone=f.newPhone(at),{text}=await phone.ask(ticket);return {text,send:body=>phone.ask(ticket,'answer',body)};};
 const browser=(from=origin)=>{let cookie='';return {cookie:()=>cookie,async ask(path,body={}){const reply=await fetch(f.base+'/api/hotel/'+path,{method:'POST',headers:{Origin:from,Cookie:cookie},body:JSON.stringify(body)});cookie=reply.headers.get('set-cookie')?.split(';')[0]??cookie;return {status:reply.status,data:await reply.json()};}};};
 return {...f,scan,open,browser};
}
const codeOf=reply=>new URL(reply.data.open).hash.slice(1);

test('the sign is the same for everybody and holds only the address',async t=>{
 const f=await hotel(t),get=async path=>(await fetch(f.base+path)).text(),image=await get('/hotel/sign.svg');assert.equal(image,qrSvg('https://passli.app/s#demo.passli.app','M'));assert.equal(hotelSign('demo.passli.app'),'https://passli.app/s#demo.passli.app');f.advance(5*minute);assert.equal(await get('/hotel/sign.svg'),image);
 const page=await get('/hotel/'),sign=page.match(/<main.*<\/main>/s)[0];assert.equal(sign.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(),'Quillmere Hotel Scan this QR code to check in');assert.doesNotMatch(page,/<script/);assert.match(sign,/href="https:\/\/passli\.app\/s#demo\.passli\.app"/);
});
test('one approval checks the guest in, and the phone’s page has the stay',async t=>{
 const f=await hotel(t),mine=passkey(),{text,send}=await f.open(),asked=JSON.parse(text);
 assert.deepEqual([asked.company,asked.purpose,asked.host,asked.asks.map(ask=>[ask.kind,ask.item,ask.required])],['Quillmere Hotel','Check in','demo.passli.app',[['info','name',true],['info','address',true],['info','phone',true],['info','email',false],['passkey',undefined,undefined]]]);
 // The phone refuses a request without any of these.
 assert.deepEqual(['v','op','host','nonce','exp','company','desk','purpose','key','asks'].filter(key=>!asked[key]),[]);
 const body=answer(text,info(),mine),sent=await send(body);assert.equal(sent.status,200,sent.text);assert.match(sent.data.open,/^https:\/\/demo\.passli\.app\/hotel\/checked-in\/#[\w-]{43}$/);assert.equal((await send(body)).data.open,sent.data.open,'the phone did not hear back');
 const phone=f.browser(),stay=(await phone.ask('arrive',{code:codeOf(sent)})).data;assert.deepEqual([stay.name,stay.room,stay.reservation,stay.info.map(({value})=>value)],['Ada Example','412','QM-2041',['Ada Example','1 Main St, Springfield, CA 90000','+1 555 0100','ada@example.com']]);
 assert.ok(!phone.cookie().includes(codeOf(sent)));assert.equal((await phone.ask('stay')).data.name,'Ada Example');
 assert.equal((await f.browser().ask('arrive',{code:codeOf(sent)})).status,410,'the code works once');assert.deepEqual((await f.browser().ask('stay')).data,{},'another visitor sees nothing');
 const other=f.browser();await other.ask('stay');for(const code of [undefined,'x',phone.cookie().split('=')[1]])assert.equal((await other.ask('arrive',{code})).status,410);
 // The same guest later: with the key that the hotel has, and no other.
 const again=await f.open();assert.equal((await again.send({...answer(again.text,info(),passkey()),passkey:{...answer(again.text,info(),passkey()).passkey,id:body.passkey.id}})).status,400,'a stranger’s key under this passkey’s name');
 const {email,...less}=info(),back=await again.send(answer(again.text,less,mine));assert.equal(back.status,200,back.text);assert.equal((await phone.ask('arrive',{code:codeOf(back)})).data.info.length,3);
});
test('the signature is for exactly this request and this information',async t=>{
 const f=await hotel(t),mine=passkey(),{text,send}=await f.open(),other=(await f.open()).text,{phone,...without}=info(),good=()=>answer(text,info(),mine);
 for(const [name,body] of [['other information',answer(text,info(),mine,{sealed:{...info(),name:{fullName:'Eve'}}})],['another request',answer(text,info(),mine,{from:other})],['no passkey',{...good(),passkey:undefined}],['another person’s passkey',{...good(),passkey:{...good().passkey,publicKey:passkey().publicKey}}],['a missing item',answer(text,without,mine)],['an empty item',answer(text,{...info(),name:{fullName:' '}},mine)],['an item not asked for',answer(text,{...info(),passport:{passportNumber:'1'}},mine)]])assert.equal((await send(body)).status,400,name);
 assert.equal((await send(good())).status,200);assert.equal((await send(good())).status,409,'another answer');
});
test('without Passli the ordinary form does the same',async t=>{
 const f=await hotel(t),guest=f.browser();assert.equal((await guest.ask('check-in',{...info(),phone:{}})).status,400);const {data}=await guest.ask('check-in',{...info(),email:{email:''}});assert.deepEqual([data.room,data.info.length],['412',3]);assert.equal((await guest.ask('stay')).data.name,'Ada Example');
 assert.equal((await f.browser('https://evil.example').ask('check-in',info())).status,403);assert.equal((await fetch(f.base+'/api/hotel/stay')).status,405);
 await guest.ask('delete');assert.deepEqual((await guest.ask('stay')).data,{});
 const page=await(await fetch(f.base+'/hotel/check-in/')).text();assert.doesNotMatch(page.match(/<main.*<\/main>/s)[0],/Passli/);assert.equal((await fetch(f.base+'/hotel/check-in',{redirect:'manual'})).headers.get('location'),'/hotel/check-in/');
});
test('everything ends after 30 minutes, a code sooner, and one network can’t take every scan',async t=>{
 const f=await hotel(t),mine=passkey(),first=await f.open(),sent=await first.send(answer(first.text,info(),mine));f.advance(5*minute);assert.equal((await f.browser().ask('arrive',{code:codeOf(sent)})).status,410);
 const guest=f.browser();await guest.ask('check-in',info());f.advance(29*minute);assert.equal((await guest.ask('stay')).data.name,'Ada Example');f.advance(minute);assert.deepEqual((await guest.ask('stay')).data,{},'looking does not keep it longer');
 let clock=0;const own=createHotel({host:'demo.passli.app',now:()=>clock}),request=own.request();request.onAnswer({answers:Object.entries(info()).map(([item,value])=>({item,value})),passkey:{id:'a',publicKey:'k'}});assert.match(JSON.stringify(own.kept()),/Ada/);clock=30*minute;own.sweep();assert.deepEqual(own.kept(),[[],[]]);assert.equal(request.storedKey('a'),null);
 for(let at=0;at<20;at++)assert.equal((await f.scan('198.51.100.9')).status,200);assert.equal((await f.scan('198.51.100.9')).status,429);assert.equal((await f.scan()).status,200);
 const form=at=>fetch(f.base+'/api/hotel/check-in',{method:'POST',headers:{Origin:origin,'X-Real-IP':at},body:JSON.stringify(info())});for(let at=0;at<100;at++)assert.equal((await form('198.51.100.9')).status,200);assert.equal((await form('198.51.100.9')).status,429);assert.equal((await form('198.51.100.8')).status,200);
});
