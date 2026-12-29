// TLS e assinatura de ingresso exclusivos do laboratório local.
const https = require("node:https");
const http = require("node:http");
const fs = require("node:fs");
const { createHmac, randomUUID } = require("node:crypto");
const next = require("next");
const home = process.env.SP35_HOME;
const gateway = http.createServer((request, response) => {
  const fields = ["v1", String(Math.floor(Date.now() / 1000)), randomUUID().replaceAll("-", ""), `192.0.2.${Math.max(1, Math.min(200, Number(request.headers["x-sp35-lab-client"]) || 1))}`];
  const signature = createHmac("sha256", Buffer.from(process.env.SP35_KEY, "hex"))
    .update([...fields, request.method, request.url].join("\n")).digest("hex");
  const headers = { ...request.headers, "x-servicopalavra-client-identity": [...fields, signature].join("|") };
  delete headers.host;
  delete headers["x-sp35-lab-client"];
  const upstream = http.request({ hostname: "127.0.0.1", port: Number(process.env.SP35_API),
    path: request.url, method: request.method, headers }, result => {
    response.writeHead(result.statusCode, result.headers);
    result.pipe(response);
  });
  upstream.on("error", () => { if (!response.headersSent) response.writeHead(503); response.end(); });
  request.pipe(upstream);
});
gateway.listen(Number(process.env.SP35_GATEWAY), "127.0.0.1");
const app = next({ dev: false, dir: process.env.SP35_FRONT, hostname: "127.0.0.1", port: Number(process.env.SP35_PORT) });
app.prepare().then(() => {
  https.createServer({ key: fs.readFileSync(home + "/tls-key.pem"), cert: fs.readFileSync(home + "/tls-cert.pem") }, app.getRequestHandler())
    .listen(Number(process.env.SP35_PORT), "127.0.0.1");
}).catch(() => { process.exitCode = 1; gateway.close(); });
