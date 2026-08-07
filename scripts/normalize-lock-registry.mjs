/**
 * Přepíše `resolved` URL v package-lock.json z interní Nexus proxy na registry.npmjs.org.
 * Lokální `npm install` za firemní proxy zapíše do locku hostname Nexusu; `npm ci` na runneru
 * pak stahuje právě z něj a padá na E401 (Nexus vyžaduje BASIC auth). Tarbally jsou identické —
 * `integrity` hashe zůstávají v platnosti.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROXY_PATTERN = /https:\/\/repo\.plus4u\.net\/[^"]*?\/repository\/[^/"]+\//g;
const PUBLIC_REGISTRY = "https://registry.npmjs.org/";

const lockPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "package-lock.json");
const original = fs.readFileSync(lockPath, "utf8");
const normalized = original.replace(PROXY_PATTERN, PUBLIC_REGISTRY);

if (normalized === original) {
  console.log("package-lock.json: všechny resolved URL už míří na veřejný registry");
} else {
  const count = original.match(PROXY_PATTERN).length;
  fs.writeFileSync(lockPath, normalized);
  console.log(`package-lock.json: přepsáno ${count} resolved URL na ${PUBLIC_REGISTRY}`);
}
