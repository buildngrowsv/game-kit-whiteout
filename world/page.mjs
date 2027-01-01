export function webPage(title, locale, digest) {
  const safe = title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const integrity = Buffer.from(digest, "hex").toString("base64");
  return `<!doctype html>
<html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; script-src 'self'; connect-src 'self' blob: data:; style-src 'unsafe-inline'; img-src 'self' blob: data:">
<link rel="icon" href="data:,">
<title>${safe}</title>
<style>
html,body,#world{width:100%;height:100%;margin:0;overflow:hidden;overscroll-behavior:none}
body{background:#0b0d11;color:#fff;color-scheme:dark;font:1rem/1.55 system-ui}
#world{isolation:isolate;position:relative}
#world>progress{position:absolute;inset:0;margin:auto;width:min(60%,18rem);pointer-events:none}
#world>p{padding:2rem;max-width:38rem;margin:auto}
</style>
</head>
<body>
<main id="world"><progress></progress></main>
<script type="module" src="./world.js" integrity="sha256-${integrity}"></script>
</body>
</html>
`;
}
