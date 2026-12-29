import {roleAlgorithm} from './algorithm-policy.mjs';
import {isRPKey,keyReference,proofFields} from './key-slots.mjs';
// Node verifier adapter. Native/browser custody adapters do not import this file.
import {createHash,createPublicKey,sign,verify} from 'node:crypto';
import {canonical,decode64,fields,reject} from './encoding.mjs';
import {descriptor,operationScope,validateTransaction} from './schema.mjs';
const algorithms={'Ed25519-over-SHA256':{type:'ed25519',jwk:b=>({kty:'OKP',crv:'Ed25519',x:b}),length:64},'ML-DSA-44-pure-over-SHA256':{type:'ml-dsa-44',jwk:b=>({kty:'AKP',alg:'ML-DSA-44',pub:b}),length:2420},'ML-DSA-65-pure-over-SHA256':{type:'ml-dsa-65',jwk:b=>({kty:'AKP',alg:'ML-DSA-65',pub:b}),length:3309},'ML-DSA-87-pure-over-SHA256':{type:'ml-dsa-87',jwk:b=>({kty:'AKP',alg:'ML-DSA-87',pub:b}),length:4627}};
export const digest=value=>createHash('sha256').update(canonical(value)).digest();
export const digest64=value=>digest(value).toString('base64url');
export function publicDescriptor(publicKey,role,algorithm){
  const suite=algorithms[algorithm];if(!suite||publicKey.asymmetricKeyType!==suite.type)reject();
  const jwk=publicKey.export({format:'jwk'}),record={role,algorithm,publicKey:jwk.x||jwk.pub};
  return isRPKey(record)?record:{...record,keyID:digest64(record)};
}
export function validateDescriptor(record,role=record?.role){
  descriptor(record,role);const {algorithm,publicKey}=record;
  if(!isRPKey(record)&&digest64({role,algorithm,publicKey})!==record.keyID)reject('IDENTITY_KEY_ID_INVALID');
  try{return createPublicKey({format:'jwk',key:algorithms[algorithm].jwk(publicKey)});}catch{reject('IDENTITY_KEY_INVALID');}
}
export function signProof(value,privateKey,key){const publicKey=validateDescriptor(key);if(privateKey.asymmetricKeyType!==algorithms[key.algorithm].type)reject();const hash=digest(value),result={...keyReference(key),signature:sign(null,hash,privateKey).toString('base64url')};verifyPreparedProof(hash,result,key,publicKey);return result;}
// The same proof, signed elsewhere (the account signer): signHash(hash) signs
// the 32-byte digest; the result is verified before it is returned.
export async function signProofWith(value,signHash,key){const publicKey=validateDescriptor(key),hash=digest(value),signature=await signHash(hash),result={...keyReference(key),signature:Buffer.from(signature).toString('base64url')};verifyPreparedProof(hash,result,key,publicKey);return result;}
// The provider key in the account signer (system keys in the signer v2): the
// signer receives the statement itself, checks it is a provider statement and
// signs its digest; the result is verified here before it is returned.
export function signProofForValue(value,signValue,key){return signProofWith(value,()=>signValue(value),key);}
// Private helper: prepared hashes and keys never cross an API/trust boundary.
function verifyPreparedProof(hash,proof,key,publicKey){
  fields(proof,proofFields(key));
  if(proof.role!==key.role||!isRPKey(key)&&proof.keyID!==key.keyID)reject('IDENTITY_SIGNATURE_INVALID');
  const signature=decode64(proof.signature,algorithms[key.algorithm].length);
  if(!verify(null,hash,publicKey,signature))reject('IDENTITY_SIGNATURE_INVALID');return true;
}
export function verifyProof(value,proof,key){return verifyPreparedProof(digest(value),proof,key,validateDescriptor(key));}
export function verifyKeyPossession(transaction,proofs,keys,domain){
  if(!['passli:new-key-possession:v1','passli:control-key-possession:v1'].includes(domain)||!Array.isArray(proofs)||proofs.length!==keys.length)reject();
  verifyPreparedPossession(digest64(transaction),proofs,keys,domain,new Map(keys.map(key=>[key,validateDescriptor(key)])));
}
function verifyPreparedPossession(transactionDigest,proofs,keys,domain,publicKeys){
  for(const key of keys){const matches=proofs.filter(p=>p.role===key.role);if(matches.length!==1)reject();verifyPreparedProof(digest({domain,transactionDigest,...keyReference(key)}),matches[0],key,publicKeys.get(key));}
}
// Signature primitive only. The durable executor additionally checks current
// authority, device/factor evidence, enrollment and one-use challenge state.
export function verifyTransactionSignatures(response,{expected,keys,now,schemas={}}){
  fields(response,['transaction','signatures']);const t=validateTransaction(response.transaction,{schemas});validateTransaction(expected,{schemas});
  const encoded=canonical(t);if(encoded!==canonical(expected))reject('IDENTITY_TRANSACTION_MISMATCH');
  if(!Number.isSafeInteger(now)||now<t.issuedAt||now>=t.expiresAt)reject('IDENTITY_EXPIRED');
  if(!Array.isArray(keys)||new Set(keys.map(k=>k.publicKey)).size!==keys.length)reject();const publicKeys=new Map(keys.map(k=>[k,validateDescriptor(k)])),hash=createHash('sha256').update(encoded).digest();
  const proofs=response.signatures;if(!Array.isArray(proofs)||new Set(proofs.map(p=>p.role)).size!==proofs.length)reject('IDENTITY_SIGNATURE_INVALID');
  const rp=operationScope(t.operation)==='rp';
  if(rp&&t.operation!=='rekey'&&keys.some(k=>k.algorithm!==roleAlgorithm(t.context.algorithmPolicy,k.role)))reject('IDENTITY_ALGORITHM_MISMATCH');
  if(rp){const roles=t.operation==='suspend'?['cloud']:(t.context.signerPolicy?.requiredRoles||['user','cloud']);if(keys.length!==roles.length||proofs.length!==roles.length)reject();for(const role of roles){const key=keys.find(k=>k.role===role),proof=proofs.find(p=>p.role===role);if(!key||!proof)reject();verifyPreparedProof(hash,proof,key,publicKeys.get(key));}}
  else {const required=t.operation==='control_keys_replace'&&keys.length===3?2:1;
    if(![1,3].includes(keys.length)||proofs.length!==required||keys.some((k,i)=>k.role!=='control'+(i+1)||k.algorithm!=='ML-DSA-87-pure-over-SHA256'))reject();
    if(t.operation==='account_create'){
      if(canonical(keys)!==canonical(t.parameters.controlKeys))reject('IDENTITY_CONTROL_STATE_INVALID');
      verifyPreparedPossession(hash.toString('base64url'),proofs,keys,'passli:control-key-possession:v1',publicKeys);return t;
    }
    for(const proof of proofs){const key=keys.find(k=>k.keyID===proof.keyID);if(!key)reject();verifyPreparedProof(hash,proof,key,publicKeys.get(key));}
  }
  return t;
}
