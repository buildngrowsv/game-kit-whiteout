import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".png": "image/png", ".json": "application/json", ".glb": "model/gltf-binary" };

// Serve only the files produced by this build, on the loopback interface.
export function preview(files) {
  return createServer((request, response) => {
    const host = "127.0.0.1:" + request.socket.localPort;
    const key = request.url.split("?")[0].slice(1) || "index.html";
    const bytes = files.get(key);
    if (request.headers.host !== host || !["GET", "HEAD"].includes(request.method) || !bytes) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": types[extname(key)] || "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
      "Content-Length": bytes.length, "Cross-Origin-Resource-Policy": "same-origin",
    }).end(request.method === "HEAD" ? undefined : bytes);
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { compile } = await import("./build.mjs");
  const { files, receipt } = await compile();
  const server = preview(files);
  server.listen(0, "127.0.0.1", () => {
    console.log(receipt.id + "  " + receipt.sha256);
    console.log("http://127.0.0.1:" + server.address().port + "/");
  });
}
