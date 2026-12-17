import { handle } from '../../server/vercel-handler.js';
export default function handler(req, res) {
  return handle('/coach/generate', req, res);
}
