/* ============================================================
   Wii Event — public API client (plain JS, no build step)
   Talks to the admin platform's /api/v1/public/* endpoints.
   Base URL: <meta name="wii-api-base" content="https://admin.wiievent.com">
   Exposes window.WiiApi.
   ============================================================ */
(function () {
  "use strict";

  var DEFAULT_BASE = "https://admin.wiievent.com";

  /**
   * Production: the <meta name="wii-api-base"> value.
   * Local preview (page served from localhost / 127.0.0.1): `?api=<url>` if given, else http://localhost:3000.
   * The override is ignored on any other host so a crafted link cannot redirect submissions.
   */
  function baseUrl() {
    var host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      var override = null;
      try { override = new URLSearchParams(window.location.search).get("api"); } catch (e) { override = null; }
      if (override && /^https?:\/\/[^\s/]+$/.test(override)) return override;
      return "http://localhost:3000";
    }
    var meta = document.querySelector('meta[name="wii-api-base"]');
    var v = (meta && meta.getAttribute("content")) || DEFAULT_BASE;
    return v.replace(/\/+$/, "");
  }

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    // RFC 4122 v4 fallback for older browsers
    var b = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(b) : b.forEach(function (_, i) { b[i] = Math.floor(Math.random() * 256); });
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  var FRIENDLY = {
    VALIDATION_ERROR: "Some details need your attention.",
    RATE_LIMITED: "Too many attempts. Please wait a few minutes and try again.",
    INSUFFICIENT_STOCK: "Some items are no longer available for these dates.",
    NOT_FOUND: "This item is no longer available.",
    FORBIDDEN: "This site is not allowed to reach the booking service.",
    IDEMPOTENCY_CONFLICT: "This request was already sent with different details. Please reload the page.",
    INTEGRATION_UNAVAILABLE: "Online booking is temporarily unavailable. Please call or e-mail us.",
    INTERNAL_ERROR: "Something went wrong on our side. Please try again.",
    NETWORK: "We could not reach Wii Event. Check your connection and try again.",
  };

  /** Error with a friendly message, the API code and field-level issues ({ "contact.email": "…" }). */
  function ApiError(code, message, status, details) {
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details || null;
    this.message = message || FRIENDLY[code] || FRIENDLY.INTERNAL_ERROR;
    this.fields = {};
    if (Array.isArray(details)) {
      for (var i = 0; i < details.length; i++) {
        var d = details[i];
        if (d && d.path && !this.fields[d.path]) this.fields[d.path] = d.message;
      }
    }
  }
  ApiError.prototype = Object.create(Error.prototype);

  function request(method, path, body, opts) {
    opts = opts || {};
    var headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, opts.timeoutMs || 20000) : null;
    return fetch(baseUrl() + "/api/v1/public" + path, {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      mode: "cors",
      credentials: "omit",
      signal: controller ? controller.signal : undefined,
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        if (!res.ok) {
          var err = (json && json.error) || {};
          var code = err.code || (res.status === 429 ? "RATE_LIMITED" : "INTERNAL_ERROR");
          var msg = code === "VALIDATION_ERROR" && err.message && err.message !== "Validation failed" ? err.message : FRIENDLY[code];
          throw new ApiError(code, msg, res.status, err.details);
        }
        return json;
      });
    }, function () {
      if (timer) clearTimeout(timer);
      throw new ApiError("NETWORK", FRIENDLY.NETWORK, 0);
    });
  }

  function qs(params) {
    var parts = [];
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (v !== undefined && v !== null && v !== "") parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(v));
    });
    return parts.length ? "?" + parts.join("&") : "";
  }

  /** "1250.5" → "1 250.500 TND" (dinar has 3 decimals; space-grouped, point decimal). compact: "90 TND" for whole amounts. */
  function formatTnd(value, opts) {
    var n = Number(value);
    if (!isFinite(n)) return "—";
    var fixed = Math.abs(n).toFixed(3);
    var parts = fixed.split(".");
    var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
    var dec = opts && opts.compact && parts[1] === "000" ? "" : "." + parts[1];
    return (n < 0 ? "-" : "") + int + dec + " TND";
  }

  window.WiiApi = {
    baseUrl: baseUrl,
    uuid: uuid,
    ApiError: ApiError,
    formatTnd: formatTnd,
    get: function (path, params) { return request("GET", path + qs(params)); },
    post: function (path, body, opts) { return request("POST", path, body, opts); },
    catalog: function (params) { return request("GET", "/catalog" + qs(params)); },
    equipment: function (slug) { return request("GET", "/equipment/" + encodeURIComponent(slug)).then(function (r) { return r.data; }); },
    availability: function (body) { return request("POST", "/availability", body).then(function (r) { return r.data; }); },
    quote: function (body) { return request("POST", "/quote", body).then(function (r) { return r.data; }); },
    submitRentalRequest: function (body) {
      return request("POST", "/rental-requests", body, { idempotencyKey: body.idempotencyKey }).then(function (r) { return r.data; });
    },
    submitEventBrief: function (body) {
      return request("POST", "/event-briefs", body, { idempotencyKey: body.idempotencyKey }).then(function (r) { return r.data; });
    },
    config: function () { return request("GET", "/config").then(function (r) { return r.data; }); },
  };
})();
