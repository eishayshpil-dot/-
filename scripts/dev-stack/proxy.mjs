// Mimics the Supabase gateway: /auth/v1 -> GoTrue, /rest/v1 -> PostgREST.
import http from "node:http";
const routes = [["/auth/v1", 9999], ["/rest/v1", 3001]];
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, prefer, accept-profile, content-profile, range, x-supabase-api-version",
  "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "access-control-expose-headers": "content-range, x-total-count",
};
http.createServer((req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  const r = routes.find(([p]) => req.url.startsWith(p));
  if (!r) { res.writeHead(404, cors); return res.end("not found"); }
  const path = req.url.slice(r[0].length) || "/";
  const up = http.request({ host: "127.0.0.1", port: r[1], path, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${r[1]}` } }, (u) => {
    res.writeHead(u.statusCode, { ...u.headers, ...cors });
    u.pipe(res);
  });
  up.on("error", (e) => { res.writeHead(502, cors); res.end(String(e)); });
  req.pipe(up);
}).listen(54321, () => console.log("supabase gateway on :54321"));
