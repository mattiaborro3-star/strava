import { handle } from '../../server/vercel-handler.js';
export default function handler(req,res){return handle('/account/state',req,res);}
