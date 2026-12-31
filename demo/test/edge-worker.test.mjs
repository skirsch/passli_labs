import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../edge-worker.mjs';

async function sent(t,{path='/api/scan/state?demo=tv',headers={},env={}}={}){
  let seen;t.mock.method(globalThis,'fetch',async request=>{seen=request;return new Response('ok');});
  const response=await worker.fetch(new Request('https://demo.example'+path,{headers}),{DEMO_UPSTREAM:'https://server.example/_demo',...env});
  assert.equal(response.status,200);return seen;
}
test('the demo is called as it was asked for',async t=>{
  const request=await sent(t,{headers:{Cookie:'a=b'}});assert.equal(request.url,'https://server.example/_demo/api/scan/state?demo=tv');assert.equal(request.headers.get('Cookie'),'a=b');
});
test('each company is reached only by its own host name',async t=>{
  let seen=null;t.mock.method(globalThis,'fetch',async request=>{seen=request.url;return new Response('ok');});const go=async url=>{seen=null;const response=await worker.fetch(new Request(url),{DEMO_UPSTREAM:'https://server.example/_demo'});return [response.status,seen];};
  assert.deepEqual(await go('https://demo-hotel.passli.app/check-in/?place=lobby'),[200,'https://server.example/_demo/at/hotel/check-in/?place=lobby']);
  assert.deepEqual(await go('https://demo-airlines.passli.app/.well-known/passli-sign.json'),[200,'https://server.example/_demo/at/airlines/.well-known/passli-sign.json']);
  for(const path of ['/at/hotel/','/AT/hotel/','/%61t/hotel/','//at/hotel/','/at%2fhotel/','/at'])assert.deepEqual(await go('https://demo.passli.app'+path),[404,null],path);
  assert.deepEqual(await go('https://demo.passli.app/attic'),[200,'https://server.example/_demo/attic']);assert.deepEqual(await go('https://demo.passli.app/%zz'),[400,null]);
  for(const path of ['/x%20y','/x%0d%0aHost:','/x%00','/x%7f'])for(const host of ['demo','demo-hotel'])assert.deepEqual(await go('https://'+host+'.passli.app'+path),[400,null],path);
});
