import {once} from 'node:events';
import {createCipheriv,createHash,createPublicKey,diffieHellman,generateKeyPairSync,hkdfSync,randomBytes,sign} from 'node:crypto';
import {createDemo} from '../server.mjs';
export const minute=60000,origin='https://demo.passli.app',b64=value=>Buffer.from(value).toString('base64url'),sha=value=>createHash('sha256').update(value).digest();
export function box(part,text,theirs,plain){
 const hash=sha(text).toString('hex'),mine=generateKeyPairSync('x25519'),key=mine.publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex'),nonce=randomBytes(12);
 const shared=diffieHellman({privateKey:mine.privateKey,publicKey:createPublicKey({key:Buffer.from('302a300506032b656e032100'+theirs,'hex'),format:'der',type:'spki'})}),cipher=createCipheriv('aes-256-gcm',Buffer.from(hkdfSync('sha256',shared,Buffer.from(hash,'hex'),JSON.stringify(['passli:scan-request:v1',part,key,theirs]),32)),nonce);
 cipher.setAAD(Buffer.from(JSON.stringify(['passli:scan-request:v1',part,hash])));const body=Buffer.concat([cipher.update(typeof plain==='string'?plain:JSON.stringify(plain)),cipher.final(),cipher.getAuthTag()]);
 return {key,nonce:nonce.toString('hex'),ciphertext:body.toString('hex')};
}
export async function fixture(t,{timeKeys=async()=>[],addressHeader='x-real-ip'}={}){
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
// A passkey in software: ES256, attestation "none".
export function passkey(at=origin){
 const pair=generateKeyPairSync('ec',{namedCurve:'P-256'}),jwk=pair.publicKey.export({format:'jwk'}),id=randomBytes(16);let handle,count=0;
 const client=(type,challenge)=>Buffer.from(JSON.stringify({type,challenge,origin:at,crossOrigin:false})),data=(flags,rest=Buffer.alloc(0))=>{const counter=Buffer.alloc(4);counter.writeUInt32BE(++count);return Buffer.concat([sha(new URL(at).hostname),Buffer.from([flags]),counter,rest]);};
 return {publicKey:b64(pair.publicKey.export({format:'der',type:'spki'})),
  create(options){handle??=options.user.id;const cose=Buffer.concat([Buffer.from('a5010203262001215820','hex'),Buffer.from(jwk.x,'base64url'),Buffer.from('225820','hex'),Buffer.from(jwk.y,'base64url')]),auth=data(0x45,Buffer.concat([Buffer.alloc(16),Buffer.from([0,16]),id,cose]));
   return {id:b64(id),rawId:b64(id),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(client('webauthn.create',options.challenge)),transports:['internal'],attestationObject:b64(Buffer.concat([Buffer.from('a363666d74646e6f6e656761747453746d74a068617574684461746158','hex'),Buffer.from([auth.length]),auth]))}};},
  get(options){const auth=data(0x05),json=client('webauthn.get',options.challenge);return {id:b64(id),rawId:b64(id),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:b64(json),authenticatorData:b64(auth),signature:b64(sign('sha256',Buffer.concat([auth,sha(json)]),pair.privateKey)),userHandle:handle}};},
 };
}
