// Local-only mail catcher for GoTrue: accepts SMTP on :2525 and writes each message to .stack/mail/.
// Also serves the email templates on :2526 (GoTrue loads templates by URL).
import net from "node:net";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const dir = path.join(root, ".stack/mail");
fs.mkdirSync(dir, { recursive: true });

net.createServer((sock) => {
  let data = false, buf = "", msg = "", rcpt = [];
  const say = (s) => sock.write(s + "\r\n");
  say("220 petach-sink ESMTP");
  sock.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (data) {
        if (line === ".") {
          data = false;
          const file = path.join(dir, `${Date.now()}-${rcpt.join(",").replace(/[^a-z0-9@.,-]/gi, "")}.eml`);
          fs.writeFileSync(file, msg);
          msg = "";
          say("250 OK");
        } else msg += (line.startsWith("..") ? line.slice(1) : line) + "\n";
        continue;
      }
      const cmd = line.slice(0, 4).toUpperCase();
      if (cmd === "EHLO" || cmd === "HELO") say("250 petach-sink");
      else if (cmd === "MAIL") { rcpt = []; say("250 OK"); }
      else if (cmd === "RCPT") { rcpt.push((line.match(/<([^>]+)>/) || [])[1] || ""); say("250 OK"); }
      else if (cmd === "DATA") { data = true; say("354 End data with <CR><LF>.<CR><LF>"); }
      else if (cmd === "QUIT") { say("221 Bye"); sock.end(); }
      else say("250 OK");
    }
  });
  sock.on("error", () => {});
}).listen(2525, "127.0.0.1");

http.createServer((req, res) => {
  const f = path.join(root, "supabase/email-templates", path.basename(req.url || ""));
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  fs.createReadStream(f).pipe(res);
}).listen(2526, "127.0.0.1", () => console.log("smtp sink :2525, templates :2526"));
