// Import this handler into the existing counter worker. Do not replace the counter routes.
const ORIGINS = new Set(['https://diggunifesp.github.io', 'https://75cs.com.br', 'https://www.75cs.com.br', 'https://cancer.75cs.com.br', 'https://lung.75cs.com.br']);
const SCHEMA = '75cs-feedback-v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function handleResearchFeedback(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== '/feedback') return null;
  const origin = request.headers.get('Origin');
  const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'};
  if (ORIGINS.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
  const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers});
  if (origin && !ORIGINS.has(origin)) return json({error:'origin_not_allowed'},403);
  if (request.method === 'OPTIONS') {
    if (!ORIGINS.has(origin)) return json({error:'origin_not_allowed'},403);
    return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
  }
  if (request.method === 'GET') {
    try {
      if (!env.FEEDBACK_DB || env.FEEDBACK_ENABLED !== 'true') return json({ready:false,schema:SCHEMA},503);
      await env.FEEDBACK_DB.prepare('SELECT id FROM research_feedback LIMIT 1').first();
      return json({ready:true,schema:SCHEMA});
    } catch { return json({ready:false,schema:SCHEMA},503); }
  }
  if (request.method !== 'POST') return json({error:'method_not_allowed'},405);
  if (!ORIGINS.has(origin)) return json({error:'origin_not_allowed'},403);
  if (!env.FEEDBACK_DB || env.FEEDBACK_ENABLED !== 'true') return json({error:'not_enabled'},503);
  if (!(request.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json')) return json({error:'content_type'},415);
  let d;
  try {
    // Bound the streamed body, not just Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return json({error:'invalid_body'},400);
    const chunks=[]; let size=0;
    while (true) {
      const {done,value}=await reader.read(); if(done) break;
      size += value.byteLength;
      if(size>16384){ await reader.cancel(); return json({error:'too_large'},413); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset=0;
    for(const chunk of chunks){ bytes.set(chunk,offset);offset+=chunk.byteLength; }
    d=JSON.parse(new TextDecoder().decode(bytes));
  } catch { return json({error:'invalid_body'},400); }
  const allowed=['id','calculator','language','profession','usefulness','perceived_time','comments','elapsed_seconds','version'];
  const likert=x=>Number.isInteger(x)&&x>=1&&x<=5;
  if (!d || typeof d!=='object' || Array.isArray(d) || Object.keys(d).length!==allowed.length || Object.keys(d).some(k=>!allowed.includes(k)) ||
    typeof d.id!=='string' || !UUID.test(d.id) || !['75CS','75LungCS'].includes(d.calculator) || !['pt','en'].includes(d.language) ||
    !['geriatrician','other'].includes(d.profession) || !likert(d.usefulness) || !likert(d.perceived_time) ||
    typeof d.comments!=='string' || d.comments.length>2000 || !Number.isSafeInteger(d.elapsed_seconds) || d.elapsed_seconds<0 ||
    d.version!=='feedback-v1') return json({error:'invalid_feedback'},400);
  try {
    const vals=[d.id,d.calculator,d.language,d.profession,d.usefulness,d.perceived_time,d.comments,d.elapsed_seconds,d.version];
    const result=await env.FEEDBACK_DB.prepare('INSERT INTO research_feedback (id,calculator,language,profession,usefulness,perceived_time,comments,elapsed_seconds,version) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(...vals).run();
    if(result.meta?.changes===0){
      const existing=await env.FEEDBACK_DB.prepare('SELECT id,calculator,language,profession,usefulness,perceived_time,comments,elapsed_seconds,version FROM research_feedback WHERE id=?').bind(d.id).first();
      if(!existing || allowed.some(k=>existing[k]!==d[k])) return json({error:'id_conflict'},409);
    }
    return json({saved:true,id:d.id},201);
  } catch { return json({error:'storage_unavailable'},503); }
}
