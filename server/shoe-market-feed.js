import {validateMarketFeed} from '../shared/shoe-market-feed.js';
let cache={key:'',until:0,value:{}};
const MAX_BYTES=200000;
export async function authorizedShoeMarket({env=process.env,fetcher=fetch,now=Date.now()}={}){
  const key=env.SHOE_MARKET_FEED_URL||'';
  if(!key)return {};
  const cacheKey=key+'|'+(env.SHOE_MARKET_IMAGES_AUTHORIZED==='true');
  if(cache.key===cacheKey&&cache.until>now)return cache.value;
  let value={};
  try{
    const url=new URL(key);
    if(url.protocol!=='https:'||url.username||url.password)throw Error('Feed non valido');
    const headers={Accept:'application/json'};
    if(env.SHOE_MARKET_FEED_TOKEN)headers.Authorization='Bearer '+env.SHOE_MARKET_FEED_TOKEN;
    const response=await fetcher(url.href,{headers,redirect:'error',signal:AbortSignal.timeout(6000)});
    if(!response.ok||!response.body)throw Error('Feed non disponibile');
    const reader=response.body.getReader(), chunks=[];
    let size=0;
    while(true){
      const {done,value:chunk}=await reader.read();if(done)break;
      size+=chunk.byteLength;
      if(size>MAX_BYTES){await reader.cancel();throw Error('Feed troppo grande');}
      chunks.push(chunk);
    }
    const raw=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    value=validateMarketFeed(raw,{today:new Date(now).toISOString().slice(0,10),allowImages:env.SHOE_MARKET_IMAGES_AUTHORIZED==='true'});
  }catch{value={};}
  cache={key:cacheKey,until:now+(Object.keys(value).length?3600000:300000),value};
  return value;
}
