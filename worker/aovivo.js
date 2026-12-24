// Retransmissor da corrida ao vivo (Cloudflare Workers + Durable Objects).
// Só repassa texto já criptografado no aparelho: não lê, não grava histórico, não guarda posição em disco.
import { DurableObject } from 'cloudflare:workers';

const MAX_VIEWERS = 5, MAX_LEN = 1500;

export class Sala extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async fetch(request) {
    const role = request.headers.get('x-role');
    if (role === 'viewer' && this.ctx.getWebSockets('viewer').length >= MAX_VIEWERS) return new Response('cheio', { status: 429 });
    if (role === 'driver') for (const old of this.ctx.getWebSockets('driver')) { old.serializeAttachment(null); try { old.close(4000, 'substituido'); } catch (e) {} }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment(role === 'viewer' ? { see: 0 } : {});
    if (role === 'viewer') {
      const d = this.ctx.getWebSockets('driver').map(w => w.deserializeAttachment()).find(a => a && a.last);
      server.send(JSON.stringify(d ? { d: d.last } : { off: 1 }));
    } else this.count();
    return new Response(null, { status: 101, webSocket: client, headers: { 'sec-websocket-protocol': 'garagem' } });
  }
  send(tag, msg) { for (const w of this.ctx.getWebSockets(tag)) try { w.send(msg); } catch (e) {} }
  count(gone) { // quantas pessoas estão com a página aberta na tela agora
    const v = this.ctx.getWebSockets('viewer').filter(w => w !== gone && (w.deserializeAttachment() || {}).see).length;
    this.send('driver', JSON.stringify({ v }));
  }
  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_LEN) return ws.close(1009, 'grande demais');
    if (this.ctx.getTags(ws)[0] === 'driver') {
      if (!ws.deserializeAttachment()) return;
      ws.serializeAttachment({ last: msg });
      this.send('viewer', JSON.stringify({ d: msg }));
    } else if (msg === '1' || msg === '0') { ws.serializeAttachment({ see: +msg }); this.count(); }
  }
  gone(ws) {
    if (this.ctx.getTags(ws)[0] === 'viewer') return this.count(ws);
    if (ws.deserializeAttachment()) this.send('viewer', JSON.stringify({ off: 1 }));
  }
  webSocketClose(ws) { this.gone(ws); try { ws.close(1000); } catch (e) {} }
  webSocketError(ws) { this.gone(ws); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), m = url.pathname.match(/^\/r\/([0-9a-f]{32})$/);
    if (!m) return new Response(url.pathname === '/' ? 'garagem-aovivo ok' : 'não encontrado', { status: url.pathname === '/' ? 200 : 404 });
    if (request.headers.get('upgrade') !== 'websocket') return new Response('websocket', { status: 426 });
    if (!env.ORIGINS.split(',').includes(request.headers.get('origin'))) return new Response('origem', { status: 403 });
    const [proto, key] = (request.headers.get('sec-websocket-protocol') || '').split(',').map(s => s.trim());
    if (proto !== 'garagem') return new Response('protocolo', { status: 400 });
    let role = 'viewer';
    if (key) { // quem transmite prova que tem a chave: o código da sala é o resumo (SHA-256) dela
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (h.slice(0, 32) !== m[1]) return new Response('chave', { status: 403 });
      role = 'driver';
    }
    const req = new Request(request);
    req.headers.set('x-role', role);
    return env.SALA.get(env.SALA.idFromName(m[1])).fetch(req);
  }
};
