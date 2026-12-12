const STATE_KEY = 'main';

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET,POST,OPTIONS'
    }
  });
}

function contentType(key) {
  const ext = key.toLowerCase().split('.').pop();
  return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' })[ext] || 'application/octet-stream';
}

function decodeDataUrl(dataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' })[match[1]] || 'jpg';
  return { bytes, ext, mime: match[1] };
}

function mergeState(current, incoming) {
  if (!current) return incoming;
  const deletedOrderIds = new Set([...(current.deletedOrderIds || []), ...(incoming.deletedOrderIds || [])]);
  const byId = new Map((current.orders || []).map(order => [order.id, order]));
  for (const order of incoming.orders || []) byId.set(order.id, order);
  const orders = [...byId.values()].filter(order => !deletedOrderIds.has(order.id)).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || Number(a.createdAt || 0) - Number(b.createdAt || 0));
  return { ...incoming, orders, deletedOrderIds: [...deletedOrderIds] };
}

async function api(request, env) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' } });

  if (url.pathname === '/api/state' && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT state_json FROM app_state WHERE key = ?').bind(STATE_KEY).first();
    return json(row ? JSON.parse(row.state_json) : { categories: [], items: [], orders: [] });
  }

  if (url.pathname.startsWith('/api/orders/') && request.method === 'DELETE') {
    const id = decodeURIComponent(url.pathname.slice('/api/orders/'.length));
    const row = await env.DB.prepare('SELECT state_json FROM app_state WHERE key = ?').bind(STATE_KEY).first();
    const state = row ? JSON.parse(row.state_json) : { categories: [], items: [], orders: [] };
    state.orders = (state.orders || []).filter(order => order.id !== id);
    state.deletedOrderIds = [...new Set([...(state.deletedOrderIds || []), id])];
    await env.DB.prepare(`INSERT INTO app_state (key, state_json, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`)
      .bind(STATE_KEY, JSON.stringify(state), new Date().toISOString()).run();
    return json({ ok: true });
  }

  if (url.pathname === '/api/state' && request.method === 'POST') {
    const state = await request.json();
    if (!state || !Array.isArray(state.categories) || !Array.isArray(state.items) || !Array.isArray(state.orders)) return json({ error: 'invalid state' }, 400);
    const existing = await env.DB.prepare('SELECT state_json FROM app_state WHERE key = ?').bind(STATE_KEY).first();
    const merged = mergeState(existing ? JSON.parse(existing.state_json) : null, state);
    await env.DB.prepare(`INSERT INTO app_state (key, state_json, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`)
      .bind(STATE_KEY, JSON.stringify(merged), new Date().toISOString()).run();
    return json({ ok: true });
  }

  if (url.pathname === '/api/upload' && request.method === 'POST') {
    const { dataUrl } = await request.json();
    const image = decodeDataUrl(dataUrl);
    if (!image || image.bytes.byteLength > 8 * 1024 * 1024) return json({ error: 'invalid image or image is larger than 8MB' }, 400);
    const key = `uploads/${crypto.randomUUID()}.${image.ext}`;
    await env.IMAGES.put(key, image.bytes, { httpMetadata: { contentType: image.mime, cacheControl: 'public, max-age=31536000, immutable' } });
    return json({ url: `/${key}` });
  }

  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return api(request, env);
    if (url.pathname.startsWith('/uploads/')) {
      const object = await env.IMAGES.get(url.pathname.slice(1));
      if (object) return new Response(object.body, { headers: { 'content-type': object.httpMetadata?.contentType || contentType(url.pathname), 'cache-control': object.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable' } });
    }
    return env.ASSETS.fetch(request);
  }
};
