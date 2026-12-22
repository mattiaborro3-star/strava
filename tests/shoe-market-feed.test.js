import test from 'node:test';
import assert from 'node:assert/strict';
import {attachMarket,validateMarketFeed} from '../shared/shoe-market-feed.js';
import {REPLACEMENT_CATALOG,recommendReplacement} from '../shared/shoe-replacement.js';
import {authorizedShoeMarket} from '../server/shoe-market-feed.js';
const today='2026-12-22';
const item={id:'asics-novablast-5',min:95,max:140,priceSource:'https://example.com/product',imageUrl:'https://example.com/image.jpg',imageSource:'https://example.com/product'};
const raw={currency:'EUR',checkedAt:today,items:[item]};
test('market updates only curated exact models with dated, valid EUR prices and HTTPS source',()=>{
 const updates=validateMarketFeed({...raw,items:[item,{...item,id:'not-in-catalog'},{...item,id:'brooks-ghost-17',min:-10},{...item,id:'nike-pegasus-41',priceSource:'javascript:alert(1)'}]},{today});
 assert.deepEqual(Object.keys(updates),[item.id]);assert.equal(updates[item.id].min,95);
 assert.equal(updates[item.id].imageAuthorized,false);assert.equal(updates[item.id].imageUrl,undefined);
 assert.deepEqual(validateMarketFeed({...raw,checkedAt:'2026-12-01'},{today}),{});
 assert.deepEqual(validateMarketFeed({...raw,checkedAt:'2026-12-23'},{today}),{});
 assert.deepEqual(validateMarketFeed({...raw,currency:'USD'},{today}),{});
});
test('existing references remain usable and authorized images are opt-in',()=>{
 const fallback=attachMarket(REPLACEMENT_CATALOG);
 assert.ok(fallback.every(s=>s.market.imageAuthorized===false));
 assert.ok(fallback.every(s=>s.market.imageSource.startsWith('https://')));
 assert.ok(fallback.every(s=>s.market.imagePreview===true&&s.market.imageUrl.startsWith('https://')));
 const pricesOnly=attachMarket(REPLACEMENT_CATALOG,validateMarketFeed(raw,{today})).find(s=>s.id===item.id);
 const original=fallback.find(s=>s.id===item.id);
 assert.equal(pricesOnly.market.min,95);
 assert.equal(pricesOnly.market.imagePreview,true);
 assert.equal(pricesOnly.market.imageAuthorized,false);
 assert.equal(pricesOnly.market.imageUrl,original.market.imageUrl);
 assert.equal(pricesOnly.market.imageSource,original.market.imageSource);
 const updates=validateMarketFeed(raw,{today,allowImages:true});
 const catalog=attachMarket(REPLACEMENT_CATALOG,updates);
 const shoe=catalog.find(s=>s.id===item.id);
 assert.equal(shoe.market.imageAuthorized,true);assert.equal(shoe.market.imagePreview,false);assert.equal(shoe.market.imageUrl,item.imageUrl);
 assert.ok(catalog.filter(s=>s.market.imageAuthorized).length===1);
 const result=recommendReplacement({budget:140},catalog);
 assert.ok(result.choices.every(s=>s.market.max<=140));
});
test('unconfigured or unavailable provider silently falls back; configured provider receives no athlete data',async()=>{
 const nothing=await authorizedShoeMarket({env:{},fetcher:()=>{throw Error('should not fetch')}});
 assert.deepEqual(nothing,{});
 const env={SHOE_MARKET_FEED_URL:'https://example.com/market',SHOE_MARKET_IMAGES_AUTHORIZED:'true'};
 const updates=await authorizedShoeMarket({env,now:Date.parse(today),fetcher:async(url,options)=>{
   assert.equal(url,env.SHOE_MARKET_FEED_URL);assert.equal(options.redirect,'error');
   assert.equal(options.body,undefined);
   return new Response(JSON.stringify(raw),{status:200});
 }});
 assert.equal(updates[item.id].imageAuthorized,true);
 const fail=await authorizedShoeMarket({env:{SHOE_MARKET_FEED_URL:'https://example.com/broken'},now:Date.parse(today),fetcher:async()=>new Response('error',{status:500})});
 assert.deepEqual(fail,{});
});
