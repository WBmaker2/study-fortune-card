import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";

/** 빌드 결과에만 엄격한 CSP 메타 태그를 넣는다. (개발 서버의 HMR은 제외) */
function cspPlugin(): Plugin {
  return {
    name: "study-fortune-csp",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace(
        "<!--CSP-->",
        `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
  };
}

/** 빌드된 앱 셸을 오프라인 캐시하는 서비스 워커(sw.js)를 생성한다. */
function serviceWorkerPlugin(): Plugin {
  return {
    name: "study-fortune-sw",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const bundled = Object.keys(bundle)
        .filter((fileName) => fileName !== "sw.js" && !fileName.endsWith(".map") && !fileName.endsWith(".html"))
        .sort();
      const iconsDir = resolve(process.cwd(), "public/icons");
      const icons = existsSync(iconsDir)
        ? readdirSync(iconsDir)
            .filter((name) => !name.startsWith("."))
            .sort()
            .map((name) => `icons/${name}`)
        : [];
      const publicFiles = ["manifest.webmanifest", "favicon.svg", ...icons];
      const precache = [
        ...new Set(["./", "./index.html", ...publicFiles.map((file) => `./${file}`), ...bundled.map((file) => `./${file}`)]),
      ];

      const version = createHash("sha256")
        .update(precache.join("|"))
        .update(process.env.BUILD_ID ?? "")
        .update("sw-v2")
        .digest("hex")
        .slice(0, 12);

      const swSource = `/* 오늘의 공부 운세 카드 서비스 워커 — 빌드가 만든 파일입니다. 직접 고치지 마세요. */
const CACHE_PREFIX = "study-fortune-shell-";
const CACHE_NAME = CACHE_PREFIX + ${JSON.stringify(version)};
const PRECACHE = ${JSON.stringify(precache, null, 2)};

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const scope = self.registration.scope;
      const requests = PRECACHE.map(
        (url) => new Request(new URL(url, scope).href, { cache: "reload" }),
      );
      await cache.addAll(requests);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Vite가 붙인 crossorigin 속성 때문에 생기는 Vary(Origin) 불일치를 무시한다.
      const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (cached) return cached;

      if (request.mode === "navigate") {
        const shell =
          (await cache.match(new URL("./index.html", self.registration.scope).href, { ignoreVary: true })) ||
          (await cache.match(new URL("./", self.registration.scope).href, { ignoreVary: true }));
        if (shell) return shell;
      }
      return fetch(request);
    })(),
  );
});
`;

      this.emitFile({ type: "asset", fileName: "sw.js", source: swSource });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [cspPlugin(), serviceWorkerPlugin()],
  build: {
    target: "es2022",
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
