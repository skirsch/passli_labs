import {createHash,randomBytes} from 'node:crypto';
import {qrSvg} from './qr.mjs';
import {partsOf} from './scan-text.mjs';

// The made-up Quillmere Hotel. Its sign shows one QR code that never changes and holds only this
// site's address, so it could be printed. A phone with Passli makes its own request here, and its
// owner approves once: the hotel gets the information, and the passkey that signed exactly this
// information. Any other phone comes to the ordinary form. Both end on the page of the stay.
// Everything is only in this process's memory, for 30 minutes at most.
const minute=60000,keep=30*minute,codeFor=5*minute,most=2000,mostOfNetwork=100;
const items=[['name','Full name',true],['address','Home address',true],['phone','Cell phone',true],['email','Email',false]];
const id=()=>randomBytes(32).toString('base64url'),digest=value=>createHash('sha256').update(value).digest('hex'),isId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
const stop=(status,message)=>{throw Object.assign(Error(message),{status,plain:true});};
export const hotelSign=host=>'https://passli.app/s#'+host;

export function createHotel({host,secure=true,now=Date.now}){
 // `stays` has one entry for each check-in, under the hash of its browser's secret or of the code
 // that the phone's browser exchanges for one. `guests` has the public key of each passkey.
 const stays=new Map(),guests=new Map(),cookieName=(secure?'__Host-':'')+'passli-demo-hotel';
 const cookie=req=>req.headers.cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 const sweep=()=>{for(const [key,stay] of stays)if(stay.ends<=now()||stay.code&&stay.code<=now())stays.delete(key);for(const [key,guest] of guests)if(guest.ends<=now())guests.delete(key);};
 // The oldest makes room.
 const put=(map,key,value)=>{map.delete(key);if(map.size>=most)map.delete(map.keys().next().value);map.set(key,value);};
 const setCookie=(res,value,seconds)=>res.setHeader('Set-Cookie',cookieName+'='+value+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+seconds+(secure?'; Secure':''));
 /** What the hotel keeps of the values: only what it asked for, as text. */
 function received(values){
  return items.flatMap(([item,label,required])=>{const parts=partsOf(item,values[item]);if(!parts.length){if(required)stop(400,'This is missing: '+label+'.');return [];}return [{label,value:parts.join(', ')}];});
 }
 const newStay=(info,more={})=>({info,ends:now()+keep,...more});
 function enter(res,stay){const secret=id();put(stays,digest(secret),{...stay,code:undefined});setCookie(res,secret,Math.ceil((stay.ends-now())/1000));return shown(stay);}
 const shown=({info,ends})=>({name:info[0].value,room:'412',stay:'Friday to Sunday, two nights',reservation:'QM-2041',info,deletedAt:ends});
 return {
  sweep,kept:()=>[[...stays.values()],[...guests.values()]],
  /** The request that one scan of the sign makes. */
  request:()=>({company:'Quillmere Hotel',purpose:'Check in',notice:'This is a demo. Everything is deleted within 30 minutes.',
   asks:[...items.map(([item,,required])=>({kind:'info',item,required})),{kind:'passkey',rp_id:host,user:{name:'Guest'}}],
   storedKey:passkey=>guests.get(passkey)?.publicKey??null,
   onAnswer({answers,passkey}){
    const info=received(Object.fromEntries(answers.map(({item,value})=>[item,value]))),code=id();
    put(guests,passkey.id,{publicKey:passkey.publicKey,ends:now()+keep});put(stays,digest(code),newStay(info,{guest:passkey.id,code:now()+codeFor}));
    return {open:'https://'+host+'/hotel/checked-in/#'+code};
   }}),
  image:()=>qrSvg(hotelSign(host),'M'),
  /** The calls of the hotel's own pages. */
  call(req,res,path,body,network=null){
   const mine=cookie(req),key=isId(mine)?digest(mine):null;
   if(path==='/api/hotel/stay'){const stay=key&&stays.get(key);return stay&&!stay.code?shown(stay):{};}
   // The code from the phone works once.
   if(path==='/api/hotel/arrive'){const at=isId(body.code)?digest(body.code):null,stay=at&&stays.get(at);if(!stay?.code)stop(410,'This page was opened already, or it ended.');stays.delete(at);if(key)stays.delete(key);return enter(res,stay);}
   if(path==='/api/hotel/check-in'){const info=received(body);if(key)stays.delete(key);if(network&&[...stays.values()].filter(stay=>stay.network===network).length>=mostOfNetwork)stop(429,'Too many check-ins from this network. Try again later.');return enter(res,newStay(info,{network}));}
   if(path==='/api/hotel/delete'){const stay=key&&stays.get(key);if(stay){stays.delete(key);if(stay.guest)guests.delete(stay.guest);}setCookie(res,'',0);return {};}
   return stop(404,'Not found.');
  },
 };
}
