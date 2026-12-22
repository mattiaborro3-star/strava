// Feed schema: curated model ID, EUR reference range, authorized source URL,
// as-of ISO timestamp. No user/athlete data is needed or accepted.
import {SHOE_MARKET,MARKET_CHECKED} from './shoe-market.js';
export const SNAPSHOT_DATE=MARKET_CHECKED.split('/').reverse().join('-');
const https=value=>{
  if(typeof value!=='string'||value.length>1500)return null;
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}
};
const validAmount=n=>typeof n==='number'&&Number.isFinite(n)&&n>=10&&n<=1000;
const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export function validateMarketFeed(raw,{today=new Date().toISOString().slice(0,10),allowImages=false}={}){
  if(!raw||raw.currency!=='EUR'||!day(raw.checkedAt)||raw.checkedAt>today||raw.checkedAt<SNAPSHOT_DATE||Date.parse(today)-Date.parse(raw.checkedAt)>14*86400000||!Array.isArray(raw.items))return {};
  const out={};
  for(const item of raw.items.slice(0,250)){
    if(!item||typeof item.id!=='string'||!Object.hasOwn(SHOE_MARKET,item.id)||!validAmount(item.min)||!validAmount(item.max)||item.max<item.min)continue;
    const priceSource=https(item.priceSource);if(!priceSource)continue;
    const imageUrl=allowImages?https(item.imageUrl):null;
    const imageSource=https(item.imageSource)||priceSource;
    out[item.id]={min:item.min,max:item.max,priceSource,imageSource,checkedAt:raw.checkedAt,source:'feed',...(imageUrl?{imageUrl,imageAuthorized:true}:{imageAuthorized:false})};
  }
  return out;
}
export function attachMarket(catalog,overrides={}){
  return catalog.map(shoe=>{
    const fallback={...shoe.market,checkedAt:SNAPSHOT_DATE,source:'snapshot',imageAuthorized:false,imagePreview:Boolean(https(shoe.market.imageUrl)&&https(shoe.market.imageSource))};
    const update=overrides[shoe.id];
    if(!update)return {...shoe,market:fallback};
    const authorized=update.imageAuthorized===true&&Boolean(https(update.imageUrl)&&https(update.imageSource));
    return {...shoe,market:{...fallback,...update,imageAuthorized:authorized,imagePreview:!authorized&&fallback.imagePreview,imageUrl:authorized?update.imageUrl:fallback.imageUrl,imageSource:authorized?update.imageSource:fallback.imageSource}};
  });
}
