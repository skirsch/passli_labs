import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../edge-worker.mjs';

async function sent(t,{path='/api/scan/state?demo=tv',headers={},env={}}={}){
  let seen;t.mock.method(globalThis,'fetch',async request=>{seen=request;return new Response('ok');});
  const response=await worker.fetch(new Request('https://demo.example'+path,{headers}),{DEMO_UPSTREAM:'https://server.example/_demo',...env});
  assert.equal(response.status,200);return seen;
}
const env={EDGE_KEY:'a-test-key'},visitor='203.0.113.7',forged={'X-Real-IP':'198.51.100.9','X-Passli-Visitor':'198.51.100.9','X-Passli-Edge-Key':'guess'};

test('the visitor\'s address goes to the server with the key, never what the visitor wrote',async t=>{
  const request=await sent(t,{env,headers:{'CF-Connecting-IP':visitor,...forged,Cookie:'a=b'}});
  assert.equal(request.url,'https://server.example/_demo/api/scan/state?demo=tv');
  assert.deepEqual(['X-Passli-Visitor','X-Passli-Edge-Key','X-Real-IP','Cookie'].map(name=>request.headers.get(name)),[visitor,'a-test-key',null,'a=b']);
});
test('without the key or the address, and out of the demo\'s folder, nothing is said about the visitor',async t=>{
  for(const options of [{headers:{'CF-Connecting-IP':visitor,...forged}},{env,headers:forged},{env,headers:{'CF-Connecting-IP':visitor,...forged},path:'/..%2Fother/'}]){
    const request=await sent(t,options);
    assert.deepEqual(['X-Passli-Visitor','X-Passli-Edge-Key','X-Real-IP'].map(name=>request.headers.get(name)),[null,null,null]);
  }
});
test('each company is reached only by its own host name',async t=>{
  let seen=null;t.mock.method(globalThis,'fetch',async request=>{seen=request.url;return new Response('ok');});const go=async url=>{seen=null;const response=await worker.fetch(new Request(url),{DEMO_UPSTREAM:'https://server.example/_demo'});return [response.status,seen];};
  assert.deepEqual(await go('https://demo-hotel.passli.app/check-in/?place=lobby'),[200,'https://server.example/_demo/at/hotel/check-in/?place=lobby']);
  assert.deepEqual(await go('https://demo-airlines.passli.app/.well-known/passli-sign.json'),[200,'https://server.example/_demo/at/airlines/.well-known/passli-sign.json']);
  for(const path of ['/at/hotel/','/AT/hotel/','/%61t/hotel/','//at/hotel/','/at%2fhotel/','/at'])assert.deepEqual(await go('https://demo.passli.app'+path),[404,null],path);
  assert.deepEqual(await go('https://demo.passli.app/attic'),[200,'https://server.example/_demo/attic']);assert.deepEqual(await go('https://demo.passli.app/%zz'),[400,null]);
});
