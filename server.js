'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

// Minimal .env loader; no dependency required.
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');
const json = (res, status, data) => { res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'}); res.end(JSON.stringify(data)); };
const readBody = req => new Promise((resolve,reject)=>{let b=''; req.on('data',c=>{b+=c; if(b.length>1e6) reject(new Error('Request too large'));}); req.on('end',()=>{try{resolve(JSON.parse(b||'{}'));}catch{reject(new Error('Invalid JSON'));}});});
const missing = (...keys) => keys.filter(k=>!process.env[k]);
async function apiFetch(url, options={}) {
  const r = await fetch(url, options); const text = await r.text(); let data;
  try { data = JSON.parse(text); } catch { data = {raw:text}; }
  if (!r.ok) throw new Error(data?.error?.message || data?.message || `Upstream API returned ${r.status}`);
  return data;
}
async function route(req,res,url) {
  if (req.method==='GET' && url.pathname==='/api/status') {
    return json(res,200,{ok:true,integrations:{claude:!missing('ANTHROPIC_API_KEY').length,shopify:!missing('SHOPIFY_STORE_DOMAIN','SHOPIFY_ADMIN_ACCESS_TOKEN').length,metaPixel:!missing('META_PIXEL_ID').length,metaReporting:!missing('META_ACCESS_TOKEN','META_AD_ACCOUNT_ID').length}});
  }

  if (req.method==='GET' && url.pathname==='/api/trends/india') {
    try {
      const response = await fetch('https://trends.google.com/trending/rss?geo=IN', {
        headers: {'user-agent':'Mozilla/5.0','accept':'application/rss+xml, application/xml'},
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error(`Google Trends returned ${response.status}`);
      const xml = await response.text();

      const decode = value => value
        .replace(/<!\[CDATA\[|\]\]>/g,'')
        .replace(/&amp;/g,'&').replace(/&lt;/g,'<')
        .replace(/&gt;/g,'>').replace(/&quot;/g,'"')
        .replace(/&#39;|&apos;/g,"'");

      const read = (block, tag) => {
        const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'));
        return m ? decode(m[1].replace(/<[^>]*>/g,'')) : '';
      };

      const trends = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)]
        .map((match, index) => ({
          rank: index + 1,
          keyword: read(match[1], 'title'),
          approximateTraffic: read(match[1], 'ht:approx_traffic'),
          published: read(match[1], 'pubDate')
        }))
        .filter(item => item.keyword);

      return json(res, 200, {
        source: 'Google Trends RSS',
        country: 'India',
        checkedAt: new Date().toISOString(),
        note: 'Search trends are not product sales or confirmed demand.',
        trends
      });
    } catch (e) {
      return json(res, 502, {error: e.message});
    }
  }

  if (req.method==='GET' && url.pathname==='/api/products/discover') {
    try {
      const response = await fetch('https://trends.google.com/trending/rss?geo=IN', {
        headers: {'user-agent':'Mozilla/5.0','accept':'application/rss+xml, application/xml'},
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error(`Google Trends returned ${response.status}`);
      const xml = await response.text();

      const decode = value => value
        .replace(/<!\[CDATA\[|\]\]>/g,'')
        .replace(/&amp;/g,'&').replace(/&lt;/g,'<')
        .replace(/&gt;/g,'>').replace(/&quot;/g,'"')
        .replace(/&#39;|&apos;/g,"'");

      const read = (block, tag) => {
        const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'));
        return m ? decode(m[1].replace(/<[^>]*>/g,'')) : '';
      };

      const trends = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)]
        .map(m => ({
          keyword: read(m[1], 'title'),
          approximateTraffic: read(m[1], 'ht:approx_traffic')
        }))
        .filter(x => x.keyword);

      const rules = [
        {terms:['bottle','water bottle'],name:'Reusable water bottles'},
        {terms:['organizer','organiser'],name:'Home and desk organizers'},
        {terms:['storage','container'],name:'Kitchen storage products'},
        {terms:['travel bag','travel organizer'],name:'Travel organizers'},
        {terms:['phone case','mobile cover'],name:'Phone cases and accessories'},
        {terms:['lamp','study light'],name:'Study and decorative lamps'},
        {terms:['backpack','school bag'],name:'Bags and backpacks'},
        {terms:['lunch box','tiffin'],name:'Lunch boxes and food containers'},
        {terms:['pet accessories','dog toys'],name:'Pet accessories'},
        {terms:['stationery','notebook'],name:'Study and stationery accessories'}
      ];

      const matched = [];
      for (const trend of trends) {
        const keyword = trend.keyword.toLowerCase();
        for (const rule of rules) {
          if (rule.terms.some(term => keyword.includes(term))) {
            if (!matched.some(x => x.name === rule.name)) {
              matched.push({
                name: rule.name,
                matchedKeyword: trend.keyword,
                approximateTraffic: trend.approximateTraffic,
                score: null,
                verdict: 'Not enough data'
              });
            }
          }
        }
      }

      return json(res,200,{
        source:'Google Trends RSS',
        country:'India',
        checkedAt:new Date().toISOString(),
        totalTrends:trends.length,
        matchedProducts:matched,
        researchIdeas:rules.map((r,i)=>({
          name:r.name,
          score:null,
          verdict:'Research More',
          note:'No verified product demand or sales data available.',
          researchRank:i+1
        }))
      });
    } catch(e) {
      return json(res,502,{error:e.message});
    }
  }

  if (req.method==='GET' && url.pathname==='/api/shopify/products') {
    const miss=missing('SHOPIFY_STORE_DOMAIN','SHOPIFY_ADMIN_ACCESS_TOKEN'); if(miss.length) return json(res,400,{error:`Configure ${miss.join(', ')} in .env`});
    try {
      const domain=process.env.SHOPIFY_STORE_DOMAIN.replace(/^https?:\/\//,'');
      const endpoint=`https://${domain}/admin/api/${process.env.SHOPIFY_API_VERSION||'2025-10'}/products.json?limit=50`;
      const data=await apiFetch(endpoint,{headers:{'X-Shopify-Access-Token':process.env.SHOPIFY_ADMIN_ACCESS_TOKEN,'accept':'application/json'}});
      return json(res,200,{products:(data.products||[]).map(p=>({id:p.id,title:p.title,status:p.status,handle:p.handle,price:p.variants?.[0]?.price||null,image:p.image?.src||null}))});
    } catch(e){return json(res,502,{error:e.message});}
  }
  if (req.method==='POST' && url.pathname==='/api/claude/product-copy') {
    if(missing('ANTHROPIC_API_KEY').length) return json(res,400,{error:'Add ANTHROPIC_API_KEY to .env first.'});
    try {
      const body=await readBody(req); const title=String(body.title||'').slice(0,180); const details=String(body.details||'').slice(0,1500);
      if(!title) return json(res,400,{error:'Product title is required.'});
      const data=await apiFetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.ANTHROPIC_MODEL||'claude-3-5-haiku-latest',max_tokens:500,messages:[{role:'user',content:`Write a clear, honest ecommerce product description. Do not invent features, certifications, discounts or claims. Product: ${title}. Details supplied: ${details||'No extra details'}. Return a short title, 2-sentence description and 3 factual selling-point bullets. Clearly flag missing facts rather than inventing them.`}]})});
      return json(res,200,{text:(data.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('\n')});
    } catch(e){return json(res,502,{error:e.message});}
  }
  if (req.method==='GET' && url.pathname==='/api/meta/campaigns') {
    const miss=missing('META_ACCESS_TOKEN','META_AD_ACCOUNT_ID'); if(miss.length) return json(res,400,{error:`Configure ${miss.join(', ')} in .env. Use a business-managed token with reporting permission.`});
    try {
      const v=process.env.META_GRAPH_VERSION||'v23.0'; const account=process.env.META_AD_ACCOUNT_ID;
      const endpoint=`https://graph.facebook.com/${v}/${encodeURIComponent(account)}/campaigns?fields=id,name,status,effective_status,objective,created_time&limit=50&access_token=${encodeURIComponent(process.env.META_ACCESS_TOKEN)}`;
      const data=await apiFetch(endpoint); return json(res,200,{campaigns:data.data||[]});
    } catch(e){return json(res,502,{error:e.message});}
  }
  if (req.method==='GET' && url.pathname==='/api/meta/insights') {
    const miss=missing('META_ACCESS_TOKEN','META_AD_ACCOUNT_ID'); if(miss.length) return json(res,400,{error:`Configure ${miss.join(', ')} in .env.`});
    try {
      const v=process.env.META_GRAPH_VERSION||'v23.0'; const account=process.env.META_AD_ACCOUNT_ID;
      const endpoint=`https://graph.facebook.com/${v}/${encodeURIComponent(account)}/insights?fields=impressions,reach,clicks,spend,cpc,ctr&date_preset=last_7d&access_token=${encodeURIComponent(process.env.META_ACCESS_TOKEN)}`;
      const data=await apiFetch(endpoint); return json(res,200,{insights:data.data?.[0]||{}});
    } catch(e){return json(res,502,{error:e.message});}
  }
  return json(res,404,{error:'Not found'});
}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/')) { try{return await route(req,res,url);}catch(e){return json(res,500,{error:e.message});} }
  let pathname=decodeURIComponent(url.pathname); if(pathname==='/') pathname='/index.html';
  const file=path.resolve(PUBLIC,'.'+pathname); if(!file.startsWith(PUBLIC+path.sep)) return json(res,403,{error:'Forbidden'});
  fs.readFile(file,(err,buf)=>{if(err){res.writeHead(404);return res.end('Not found');} const ext=path.extname(file); const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};res.writeHead(200,{'content-type':types[ext]||'application/octet-stream'});res.end(buf);});
});
server.listen(PORT,()=>console.log(`Claude Commerce running at http://localhost:${PORT}`));
