var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// aovivo.js
import { DurableObject } from "cloudflare:workers";
var MAX_VIEWERS = 5;
var MAX_LEN = 1500;
var Sala = class extends DurableObject {
  static {
    __name(this, "Sala");
  }
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  async fetch(request) {
    const role = request.headers.get("x-role");
    if (role === "viewer" && this.ctx.getWebSockets("viewer").length >= MAX_VIEWERS) return new Response("cheio", { status: 429 });
    if (role === "driver") for (const old of this.ctx.getWebSockets("driver")) {
      old.serializeAttachment(null);
      try {
        old.close(4e3, "substituido");
      } catch (e) {
      }
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment(role === "viewer" ? { see: 0 } : {});
    if (role === "viewer") {
      const d = this.ctx.getWebSockets("driver").map((w) => w.deserializeAttachment()).find((a) => a && a.last);
      server.send(JSON.stringify(d ? { d: d.last } : { off: 1 }));
    } else this.count();
    return new Response(null, { status: 101, webSocket: client, headers: { "sec-websocket-protocol": "garagem" } });
  }
  send(tag, msg) {
    for (const w of this.ctx.getWebSockets(tag)) try {
      w.send(msg);
    } catch (e) {
    }
  }
  count(gone) {
    const v = this.ctx.getWebSockets("viewer").filter((w) => w !== gone && (w.deserializeAttachment() || {}).see).length;
    this.send("driver", JSON.stringify({ v }));
  }
  webSocketMessage(ws, msg) {
    if (typeof msg !== "string" || msg.length > MAX_LEN) return ws.close(1009, "grande demais");
    if (this.ctx.getTags(ws)[0] === "driver") {
      if (!ws.deserializeAttachment()) return;
      ws.serializeAttachment({ last: msg });
      this.send("viewer", JSON.stringify({ d: msg }));
    } else if (msg === "1" || msg === "0") {
      ws.serializeAttachment({ see: +msg });
      this.count();
    }
  }
  gone(ws) {
    if (this.ctx.getTags(ws)[0] === "viewer") return this.count(ws);
    if (ws.deserializeAttachment()) this.send("viewer", JSON.stringify({ off: 1 }));
  }
  webSocketClose(ws) {
    this.gone(ws);
    try {
      ws.close(1e3);
    } catch (e) {
    }
  }
  webSocketError(ws) {
    this.gone(ws);
  }
};
var aovivo_default = {
  async fetch(request, env) {
    const url = new URL(request.url), m = url.pathname.match(/^\/r\/([0-9a-f]{32})$/);
    if (!m) return new Response(url.pathname === "/" ? "garagem-aovivo ok" : "n\xE3o encontrado", { status: url.pathname === "/" ? 200 : 404 });
    if (request.headers.get("upgrade") !== "websocket") return new Response("websocket", { status: 426 });
    if (!env.ORIGINS.split(",").includes(request.headers.get("origin"))) return new Response("origem", { status: 403 });
    const [proto, key] = (request.headers.get("sec-websocket-protocol") || "").split(",").map((s) => s.trim());
    if (proto !== "garagem") return new Response("protocolo", { status: 400 });
    let role = "viewer";
    if (key) {
      const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, "0")).join("");
      if (h.slice(0, 32) !== m[1]) return new Response("chave", { status: 403 });
      role = "driver";
    }
    const req = new Request(request);
    req.headers.set("x-role", role);
    return env.SALA.get(env.SALA.idFromName(m[1])).fetch(req);
  }
};

// ../../../../tmp/claude-0/s/386215609776/scratchpad/wr/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../tmp/claude-0/s/386215609776/scratchpad/wr/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-BhFyHq/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = aovivo_default;

// ../../../../tmp/claude-0/s/386215609776/scratchpad/wr/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-BhFyHq/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  Sala,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=aovivo.js.map
