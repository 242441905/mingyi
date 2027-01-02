/* ============================================================
   鸣依 · CORS 中转 Worker（Cloudflare Workers 免费版）
   ------------------------------------------------------------
   用法：https://你的worker地址/?url=<encodeURIComponent(目标接口)>
   例  ：https://mayoi-api.xxx.workers.dev/?url=https%3A%2F%2Fapi.s01s.cn%2Fv1%2Fyiyan

   · 只放行 api.s01s.cn（别的地址一律 400）
   · 把浏览器发来的 Authorization 头原样转发给 s01s
   · 返回时补上 CORS 响应头，让任意网页都能读响应
   ============================================================ */
export default {
  async fetch(request) {
    const u = new URL(request.url);
    const target = u.searchParams.get('url');

    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization,Content-Type,Accept',
      'Access-Control-Max-Age': '86400'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (!target || !target.startsWith('https://api.s01s.cn/')) {
      return new Response('mayoi proxy: 用法 ?url=https://api.s01s.cn/v1/...', { status: 400, headers: cors });
    }

    const headers = new Headers();
    const auth = request.headers.get('Authorization');
    if (auth) headers.set('Authorization', auth);
    const ct = request.headers.get('Content-Type');
    if (ct) headers.set('Content-Type', ct);
    headers.set('User-Agent', 'mayoi-site-worker');

    try {
      const res = await fetch(target, {
        method: request.method,
        headers: headers,
        body: (request.method === 'GET' || request.method === 'HEAD') ? undefined : await request.text()
      });
      const out = new Headers(res.headers);
      for (const k in cors) out.set(k, cors[k]);
      return new Response(res.body, { status: res.status, headers: out });
    } catch (e) {
      return new Response('relay error: ' + e, { status: 502, headers: cors });
    }
  }
};
