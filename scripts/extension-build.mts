/**
 * Builds the browser extension (D280) for one ListenLoop site:
 *
 *   npm run extension:build                       # production site
 *   npm run extension:build -- --site http://localhost:3000
 *   npm run extension:build -- --store            # zip for the Web Store
 *
 * Copies extension/ to extension-dist/<host, dashed>/, points config.js and the
 * host permission at the site, and with --store leaves out the manifest's
 * `key` (the Web Store gives the listing its own) and zips the folder.
 * Load the folder in chrome://extensions ("Load unpacked").
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

export const PRODUCTION_SITE = "https://listenloop-three.vercel.app";

export type BuildOptions = { site: string; store: boolean };

export function parseArgs(args: readonly string[]): BuildOptions {
  let site = PRODUCTION_SITE;
  let store = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--site") site = args[++i] ?? "";
    else if (args[i] === "--store") store = true;
    else throw new Error(`Unknown option: ${args[i]}`);
  }
  const url = new URL(site);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new Error(`The site must be https (or http on localhost): ${site}`);
  }
  if (store && local) throw new Error("A store build is for a public site.");
  return { site: url.origin, store };
}

/** The manifest for `site`: its host permission instead of production's. */
export function manifestFor(
  manifest: Record<string, unknown>,
  { site, store }: BuildOptions,
): Record<string, unknown> {
  const hosts = (manifest.host_permissions as string[]).filter(
    (host) => host !== `${PRODUCTION_SITE}/*`,
  );
  const result: Record<string, unknown> = {
    ...manifest,
    host_permissions: [...hosts, `${site}/*`],
  };
  if (store) delete result.key;
  return result;
}

/**
 * The output folder's name for `site`: letters, digits and dashes only.
 * A folder whose name ends in ".app" (listenloop-three.vercel.app) is an
 * application to macOS, and Chrome's folder picker can't choose it.
 */
export const folderFor = (site: string) =>
  new URL(site).host.replace(/[^a-z0-9]+/gi, "-");

export const configFor = (site: string) =>
  `// Written by npm run extension:build.\nglobalThis.LISTENLOOP_CONFIG = { siteUrl: ${JSON.stringify(site)} };\n`;

function build(options: BuildOptions): string {
  const root = resolve(import.meta.dirname, "..");
  const out = join(root, "extension-dist", folderFor(options.site));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(root, "extension"), out, { recursive: true });
  const manifest = JSON.parse(
    readFileSync(join(root, "extension", "manifest.json"), "utf8"),
  ) as Record<string, unknown>;
  writeFileSync(
    join(out, "manifest.json"),
    `${JSON.stringify(manifestFor(manifest, options), null, 2)}\n`,
  );
  writeFileSync(join(out, "src", "config.js"), configFor(options.site));
  if (options.store) {
    const zip = `${out}.zip`;
    rmSync(zip, { force: true });
    execFileSync("zip", ["-qr", zip, "."], { cwd: out });
    return zip;
  }
  return out;
}

if (import.meta.main) {
  const options = parseArgs(process.argv.slice(2));
  console.log(`Built for ${options.site}: ${build(options)}`);
}
