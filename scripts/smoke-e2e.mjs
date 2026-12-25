/**
 * Production E2E smoke test against the built Next.js server (`next start`).
 *
 * Boots the compiled app on an ephemeral localhost port and verifies HTTP status,
 * security headers, SSR HTML markers, SEO endpoints, PWA manifest/service worker,
 * custom 404 fallback, and unconfigured push API degradation.
 */
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";

const HOST = "127.0.0.1";
const STARTUP_TIMEOUT_MS = 25_000;
const REQUEST_TIMEOUT_MS = 5_000;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, HOST, () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => reject(new Error("Could not resolve ephemeral port")));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(baseUrl, child) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`next start exited early with code ${child.exitCode}`);
    }
    try {
      const res = await fetch(`${baseUrl}/`, {
        signal: AbortSignal.timeout(1_500),
      });
      if (res.status >= 200 && res.status < 500) return;
    } catch {
      // Server still booting; retry briefly.
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${baseUrl} after ${STARTUP_TIMEOUT_MS}ms`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Smoke test assertion failed: ${message}`);
  }
}

async function runChecks(baseUrl) {
  const home = await fetch(`${baseUrl}/`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const homeHtml = await home.text();
  assert(home.status === 200, `GET / expected 200, got ${home.status}`);
  assert(homeHtml.includes("YourNextReset"), "GET / missing app title");
  assert(
    home.headers.get("x-content-type-options") === "nosniff",
    "GET / missing X-Content-Type-Options: nosniff",
  );
  assert(
    home.headers.get("x-frame-options") === "DENY",
    "GET / missing X-Frame-Options: DENY",
  );
  const csp = home.headers.get("content-security-policy") ?? "";
  assert(
    csp.includes("script-src-attr 'none'") &&
      csp.includes("base-uri 'none'") &&
      csp.includes("frame-src 'none'") &&
      csp.includes("https://firestore.googleapis.com") &&
      !csp.includes("*.googleapis.com") &&
      !csp.includes("'unsafe-eval'") &&
      csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'"),
    "GET / missing expected Content-Security-Policy directives",
  );
  assert(
    (home.headers.get("strict-transport-security") ?? "").includes("max-age=63072000"),
    "GET / missing Strict-Transport-Security header",
  );

  const pocket = await fetch(`${baseUrl}/pocket`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const pocketHtml = await pocket.text();
  assert(pocket.status === 200, `GET /pocket expected 200, got ${pocket.status}`);
  assert(pocketHtml.includes("Pocket"), "GET /pocket missing Pocket marker");

  const changelog = await fetch(`${baseUrl}/changelog`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const changelogHtml = await changelog.text();
  assert(
    changelog.status === 200,
    `GET /changelog expected 200, got ${changelog.status}`,
  );
  assert(
    changelogHtml.includes("Changelog"),
    "GET /changelog missing Changelog marker",
  );

  const manifest = await fetch(`${baseUrl}/manifest.webmanifest`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const manifestJson = await manifest.json();
  assert(
    manifest.status === 200,
    `GET /manifest.webmanifest expected 200, got ${manifest.status}`,
  );
  assert(
    manifestJson.name === "YourNextReset" &&
      Array.isArray(manifestJson.icons) &&
      Array.isArray(manifestJson.shortcuts) &&
      manifestJson.shortcuts.some((item) => item?.url === "/pocket") &&
      manifestJson.shortcuts.some((item) => item?.url === "/?demo=1"),
    "manifest.webmanifest missing name, icons, or /pocket + /?demo=1 shortcuts",
  );

  const sw = await fetch(`${baseUrl}/sw.js`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const swText = await sw.text();
  assert(sw.status === 200, `GET /sw.js expected 200, got ${sw.status}`);
  assert(
    (sw.headers.get("cache-control") ?? "").includes("no-store"),
    "GET /sw.js missing no-store Cache-Control header",
  );
  assert(
    swText.includes("showNotification") && swText.includes('addEventListener("fetch"'),
    "GET /sw.js missing push notification or offline fetch handler",
  );

  const robots = await fetch(`${baseUrl}/robots.txt`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const robotsText = await robots.text();
  assert(robots.status === 200, `GET /robots.txt expected 200, got ${robots.status}`);
  assert(
    robotsText.includes("/api/"),
    "GET /robots.txt missing /api/ disallow rule",
  );

  const sitemap = await fetch(`${baseUrl}/sitemap.xml`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const sitemapText = await sitemap.text();
  assert(
    sitemap.status === 200,
    `GET /sitemap.xml expected 200, got ${sitemap.status}`,
  );
  assert(
    sitemapText.includes("/pocket") && sitemapText.includes("/changelog"),
    "GET /sitemap.xml missing /pocket or /changelog entries",
  );

  const missing = await fetch(`${baseUrl}/route-not-found-smoke-check`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const missingHtml = await missing.text();
  assert(missing.status === 404, `GET 404 route expected 404, got ${missing.status}`);
  assert(
    missingHtml.includes("Page not found"),
    "404 page missing custom NotFound copy",
  );

  // Verify push route returns a structured JSON error rather than crashing when unconfigured.
  const pushRes = await fetch(`${baseUrl}/api/push/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  assert(
    pushRes.status === 400 || pushRes.status === 503,
    `POST /api/push/subscribe expected 400 or 503, got ${pushRes.status}`,
  );
}

async function main() {
  const port = await findFreePort();
  const baseUrl = `http://${HOST}:${port}`;
  const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");

  const child = spawn(
    process.execPath,
    [nextBin, "start", "-H", HOST, "-p", String(port)],
    {
      cwd: process.cwd(),
      env: { ...process.env, NODE_ENV: "production" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let stderr = "";
  child.stderr?.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer(baseUrl, child);
    await runChecks(baseUrl);
    console.log(
      `E2E smoke check passed on ${baseUrl} (/, /pocket, /changelog, manifest, sw.js, robots, sitemap, 404, push API).`,
    );
  } catch (error) {
    if (stderr.trim()) {
      console.error("Next.js server stderr:\n" + stderr.trim());
    }
    throw error;
  } finally {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
