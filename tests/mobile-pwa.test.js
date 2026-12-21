import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
test('install manifest and native iPhone icon point to same application',()=>{
  const manifest=JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.id,'/');
  assert.equal(manifest.start_url,'/');
  assert.equal(manifest.scope,'/');
  assert.equal(manifest.display,'standalone');
  const html=read('index.html').toString();
  assert.match(html,/viewport-fit=cover/);
  assert.match(html,/rel="manifest" href="\/manifest.webmanifest"/);
  assert.match(html,/rel="apple-touch-icon" sizes="180x180" href="\/icons\/runcoach-180.png"/);
  for(const icon of [...manifest.icons,{src:'/icons/runcoach-180.png',sizes:'180x180'}]){
    const image=read('public'+icon.src),size=Number(icon.sizes.split('x')[0]);
    assert.equal(image.readUInt32BE(16),size);
    assert.equal(image.readUInt32BE(20),size);
  }
});
function loadWorker(network){
  const handlers={};
  const self={location:{origin:'https://runcoach.example'},addEventListener:(name,fn)=>{handlers[name]=fn},skipWaiting:()=>Promise.resolve(),clients:{claim:()=>Promise.resolve()}};
  vm.runInNewContext(read('public/sw.js').toString(),{self,fetch:network,URL,Response});
  const run=request=>{
    let response;
    handlers.fetch({request,respondWith:p=>{response=p}});
    return response;
  };
  return run;
}
test('worker does not intercept OAuth, private APIs, assets, posts or other origins',()=>{
  const run=loadWorker(()=>{throw Error('network must not be called')});
  for(const [path,method,mode] of [
    ['/api/account/state','GET','navigate'],['/api/strava/callback?code=fake','GET','navigate'],
    ['/?strava=connected','GET','navigate'],['/','POST','navigate'],['/','GET','cors'],
    ['/assets/index.js','GET','no-cors'],['https://other.example/','GET','navigate'],
    ['/mobile-preview.html','GET','navigate']
  ])assert.equal(run({url:new URL(path,'https://runcoach.example').href,method,mode}),undefined);
});
test('home navigation is always fetched online; network failure displays static offline message without personal data',async()=>{
  const req={url:'https://runcoach.example/',method:'GET',mode:'navigate'};
  const online=new Response('latest app');
  const fetchHome=loadWorker(async(request,options)=>{
    assert.equal(request,req);
    assert.equal(options.cache,'no-store');
    return online;
  });
  assert.equal(await fetchHome(req),online);
  const offline=await loadWorker(async()=>{throw Error('offline')})(req);
  assert.equal(offline.status,503);
  assert.equal(offline.headers.get('Cache-Control'),'no-store');
  assert.match(await offline.text(),/Non sei connesso a internet/);
  assert.doesNotMatch(read('public/sw.js').toString(),/caches\.|CacheStorage/);
});
