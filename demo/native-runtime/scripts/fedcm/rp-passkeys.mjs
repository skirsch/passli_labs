import {randomBytes} from 'node:crypto';
import {generateRegistrationOptions,generateAuthenticationOptions,verifyRegistrationResponse,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {fields,reject} from '../../packages/identity-protocol/encoding.mjs';

// RP2 and Northstar have no selector: they offer the two types that ordinary
// passkeys and Passli's both make, ES256 first.
export const ordinaryPasskeyAlgorithms=Object.freeze(['ES256','Ed25519']);
// RP1's algorithm selector sets the one COSE algorithm offered and accepted for
// a new passkey (IANA COSE registry; ML-DSA per RFC 9964). SimpleWebAuthn
// verifies all five, ML-DSA through the runtime's Web Crypto ML-DSA support.
export const rpPasskeyAlgorithms=Object.freeze({ES256:-7,Ed25519:-8,'ML-DSA-44':-48,'ML-DSA-65':-49,'ML-DSA-87':-50});

// The browser binding and any existing account are supplied by checked RP
// cookies, never by the caller's JSON. Challenges are one-use, including failures.
export function createRPPasskeys({ledger,origin,name='RP1',algorithms=null,now=()=>Date.now()}){
 const pending=new Map(),rpID=new URL(origin).hostname;
 function save(value){for(const [id,p]of pending)if(p.expires<=now())pending.delete(id);if(pending.size>=1000)reject('IDENTITY_SERVICE_BUSY');const id=randomBytes(32).toString('base64url');pending.set(id,{...value,expires:now()+300000});return id;}
 return {
  close(){pending.clear();},
  async options(body,browser,account,sessionToken=null){
   const register=body?.operation==='register';
   fields(body,['operation',...(register&&!algorithms?['algorithm']:[]),...(body.createAccount===true?['createAccount']:[])]);
   if(!['register','login'].includes(body.operation))reject();
   const accepted=register?(algorithms||[body.algorithm]).map(value=>rpPasskeyAlgorithms[Object.hasOwn(rpPasskeyAlgorithms,value)?value:reject('PASSKEY_ALGORITHM_UNSUPPORTED')]):null;
   if(register&&!account&&body.createAccount!==true)reject('IDENTITY_REGISTRATION_CONFIRMATION_REQUIRED');
   const target=register?(account||randomBytes(16).toString('base64url')):null;
   const options=register?await generateRegistrationOptions({rpName:name,rpID,userID:Buffer.from(target),userName:name+' account '+target,userDisplayName:name+' account '+target,attestationType:'none',supportedAlgorithmIDs:accepted,authenticatorSelection:{residentKey:'required',userVerification:'required'},excludeCredentials:ledger.passkeys(target).map(key=>({id:key.id,transports:key.transports}))}):await generateAuthenticationOptions({rpID,userVerification:'required'});
   return {requestId:save({browser,operation:body.operation,algorithms:accepted,challenge:options.challenge,account:target,existingAccount:register?account:null,sessionToken:register&&account?sessionToken:null}),options};
  },
  async verify(body,browser,account,sessionToken=null){
   fields(body,['requestId','response']);const p=pending.get(body.requestId);
   if(!p||p.browser!==browser||p.expires<=now())reject('PASSKEY_CHALLENGE_INVALID');
   pending.delete(body.requestId);
   const response=body.response;
   if(p.operation==='register'){
    // Losing/changing the authenticated account cannot attach a new credential.
    if(p.existingAccount!==account||(account&&p.sessionToken!==sessionToken))reject('IDENTITY_EXISTING_ACCOUNT_AUTHENTICATION_REQUIRED');
    const result=await verifyRegistrationResponse({response,expectedChallenge:p.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true,supportedAlgorithmIDs:p.algorithms});
    if(!result.verified||!result.registrationInfo)reject('PASSKEY_VERIFICATION_FAILED');
    const key=result.registrationInfo.credential;
    return ledger.completePasskey({register:true,account:p.account,existingSession:p.sessionToken,credential:{id:key.id,publicKey:Buffer.from(key.publicKey).toString('base64url'),counter:key.counter,transports:key.transports||[],userHandle:Buffer.from(p.account).toString('base64url')}});
   }
   const key=typeof response?.id==='string'?ledger.passkey(response.id):null;
   if(!key)reject('PASSKEY_NOT_REGISTERED');
   if(response.response?.userHandle!==key.userHandle)reject('PASSKEY_USER_MISMATCH');
   const result=await verifyAuthenticationResponse({response,expectedChallenge:p.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true,credential:{...key,publicKey:new Uint8Array(Buffer.from(key.publicKey,'base64url'))}});
   if(!result.verified)reject('PASSKEY_VERIFICATION_FAILED');
   const {account:target,...stored}=key;
   return ledger.completePasskey({account:target,previousCounter:key.counter,credential:{...stored,counter:result.authenticationInfo.newCounter}});
  },
 };
}
