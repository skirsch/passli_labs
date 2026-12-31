// Route only demo.passli.app/*, demo-hotel.passli.app/* and demo-airlines.passli.app/* to this worker.
// TLS to the origin is verified. The two companies are sites of their own: the server has each under /at/.
const companies={'demo-hotel.passli.app':'hotel','demo-airlines.passli.app':'airlines'};
export default {
  async fetch(request, env) {
    const incoming=new URL(request.url);
    if(incoming.protocol!=='https:') {incoming.protocol='https:';return Response.redirect(incoming.href,308);}
    const upstream=new URL(env.DEMO_UPSTREAM);
    if(upstream.protocol!=='https:')return new Response('HTTPS origin required',{status:503});
    // Under another host name, a company's pages are not there. The web server behind reads %61t as at.
    const company=companies[incoming.hostname];let plain;try{plain=decodeURIComponent(incoming.pathname);}catch{return new Response('Bad address',{status:400});}
    if(!company&&/^\/+at(?:\/|$)/i.test(plain))return new Response('Not found',{status:404});
    upstream.pathname=upstream.pathname.replace(/\/$/,'')+(company?'/at/'+company:'')+incoming.pathname;
    upstream.search=incoming.search;
    const headers=new Headers(request.headers);headers.set('Host',upstream.host);
    // The web server behind believes the visitor's address only with this Worker's key, a secret of its settings.
    // What a visitor sends under these names is dropped. Without the key, the demo doesn't know the address.
    const visitor=request.headers.get('CF-Connecting-IP');
    for(const name of ['X-Passli-Visitor','X-Passli-Edge-Key','X-Real-IP'])headers.delete(name);
    // An encoded slash could lead out of the demo's own folder there: no key for that.
    if(visitor&&env.EDGE_KEY&&!/%2f/i.test(incoming.pathname)){headers.set('X-Passli-Visitor',visitor);headers.set('X-Passli-Edge-Key',env.EDGE_KEY);}
    const response=await fetch(new Request(upstream,{method:request.method,headers,body:['GET','HEAD'].includes(request.method)?undefined:request.body,redirect:'manual'}));
    const result=new Response(response.body,response);
    result.headers.set('Strict-Transport-Security','max-age=31536000');
    result.headers.set('Cache-Control','no-store');
    return result;
  }
};
