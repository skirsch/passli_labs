import {revision,reject} from './encoding.mjs';
import {validateAssurance} from './schema.mjs';

// Human-authorized retirement of level four (2026-11-21). Apply only to
// requirements, never to signed transactions or historical proof evidence.
export function activeAssurance(policy){
 validateAssurance(policy);
 // Level 3 is fresh Face ID only; a mobile tap without it is retired (2026-11-27).
 if(policy.requiredLevel===3&&!policy.factors.includes('fresh-biometric'))return {...policy,factors:[...policy.factors,'fresh-biometric']};
 if(policy.requiredLevel!==4)return policy;
 return {...policy,requiredLevel:3,achievedLevel:3,factors:['mobile-approval','fresh-biometric']};
}

// A per-request RP choice raises minima; it never edits user/provider policy.
export function requestedAssurance(base,level=1){
 base=activeAssurance(base);if(!Number.isInteger(level)||level<1||level>4)reject('IDENTITY_POLICY_INVALID');
 level=Math.min(level,3);
 const requiredLevel=Math.max(base.requiredLevel,level),extra=level===1?[]:level===2?['security-key']:['mobile-approval','fresh-biometric'];
 // Fresh phone biometrics satisfy the lower security-key requirement. This
 // chooses factors for a new request; historical signed evidence is unchanged.
 const joined=[...base.factors,...extra.filter(f=>!base.factors.includes(f))];
 const factors=requiredLevel>=3&&joined.includes('mobile-approval')&&joined.includes('fresh-biometric')?joined.filter(f=>f!=='security-key'):joined;
 const result={...base,requiredLevel,achievedLevel:requiredLevel,factors};validateAssurance(result);return result;
}
export function validateRequestedAssurance(base,requested){
 base=activeAssurance(base);validateAssurance(requested);
 if(requested.requiredLevel===4||requested.achievedLevel===4||requested.factors.includes('additional-method'))reject('IDENTITY_POLICY_CHANGED');
 const biometric=requested.requiredLevel>=3&&requested.factors.includes('mobile-approval')&&requested.factors.includes('fresh-biometric');
 if(requested.policyRevision!==base.policyRevision||requested.requiredLevel<base.requiredLevel||requested.achievedLevel!==requested.requiredLevel||base.factors.some(f=>!requested.factors.includes(f)&&!(f==='security-key'&&biometric))||requested.factors.includes('additional-method')&&requested.requiredLevel!==4)reject('IDENTITY_POLICY_CHANGED');
 return requested;
}

// Requirements compose by union, not by a numeric level alone: Security key
// at level 2 must not disappear when a different party requires phone approval.
export function combineAssurancePolicies(policies){
 if(!Array.isArray(policies)||!policies.length)reject('IDENTITY_POLICY_INVALID');
 policies=policies.map(activeAssurance);
 for(const policy of policies){validateAssurance(policy);if(policy.requiredLevel!==policy.achievedLevel)reject('IDENTITY_POLICY_INVALID');}
 const level=Math.max(...policies.map(p=>p.requiredLevel));
 const factors=['registered-device','security-key','mobile-approval','fresh-biometric','additional-method'].filter(f=>policies.some(p=>p.factors.includes(f)));
 // Each constituent revision is monotonic. Their checked sum advances whenever
 // any constituent changes; overflow fails closed instead of wrapping.
 const policyRevision=revision(policies.reduce((n,p)=>n+BigInt(p.policyRevision),0n).toString());
 const combined={schema:'passli:loa:four:v1',requiredLevel:level,achievedLevel:level,factors,policyRevision};
 validateAssurance(combined);return combined;
}
