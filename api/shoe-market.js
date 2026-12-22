import {authorizedShoeMarket} from '../server/shoe-market-feed.js';
export default async function handler(req,res){
  if(req.method!=='GET'){res.setHeader('Allow','GET');res.statusCode=405;return res.end();}
  const items=await authorizedShoeMarket();
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','public, max-age=300, s-maxage=3600');
  res.statusCode=200;res.end(JSON.stringify({items}));
}
