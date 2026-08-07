/**
 * Souběžná distribuce: Windows lokálně + macOS na vzdáleném Macu (SSH).
 * electron-builder neumí macOS balíčky na Windows — viz https://electron.build/multi-platform-build
 *
 * Env (volitelné):
 *   PREPISOVAC_MAC_BUILD_SSH  např. user@macbook.local
 *   PREPISOVAC_MAC_REPO_PATH  cesta k prepisovac na Macu (default: ~/prepisovac)
 *   PREPISOVAC_MAC_FETCH=1    po Mac buildu stáhne apps/desktop/release/*.dmg a *.zip přes scp
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hrRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(command, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: hrRoot,
      stdio: "inherit",
      shell: process.platform === "win32",
      ...opts,
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited with ${code}`));
    });
  });
}

function npmWorkspaceScript(script) {
  return run("npm", ["run", script, "-w", "@prepisovac/desktop"]);
}

async function buildWindows() {
  console.log("\n[distro] Windows (lokálně)…\n");
  await npmWorkspaceScript("dist:win");
}

async function buildMacRemote() {
  const ssh = process.env.PREPISOVAC_MAC_BUILD_SSH?.trim();
  if (!ssh) {
    return false;
  }
  const macRepo =
    process.env.PREPISOVAC_MAC_REPO_PATH?.trim() || "~/prepisovac";
  const remoteCmd = [
    `cd ${macRepo}`,
    "&& npm run dist:mac -w @prepisovac/desktop",
  ].join(" ");

  console.log(`\n[distro] macOS (SSH ${ssh})…\n`);
  await run("ssh", [ssh, remoteCmd]);

  if (process.env.PREPISOVAC_MAC_FETCH === "1") {
    const releaseGlob = "apps/desktop/release/*";
    const localRelease = path.join(hrRoot, "apps", "desktop", "release");
    console.log(`\n[distro] Stahuji Mac artefakty do ${localRelease}…\n`);
    await run("scp", [
      `${ssh}:${macRepo}/${releaseGlob}`,
      localRelease,
    ]);
  }
  return true;
}

function printMacHint() {
  console.log(`
[distro] macOS z tohoto PC bez Macu nejde (omezení electron-builder).

Možnosti:
  1) Nastavte vzdálený Mac a spusťte znovu:
       set PREPISOVAC_MAC_BUILD_SSH=user@mac.local
       npm run distro
     (na Macu musí být stejný klon repo a Node 20+)

  2) Na Macu lokálně: npm run distro:mac

  3) CI: prepisovac/.github/workflows/desktop-release.yml (matrix win + mac)
`);
}

const macPromise = buildMacRemote().catch((err) => {
  console.error("[distro] Mac build přes SSH selhal:", err.message);
  throw err;
});

const winPromise = buildWindows();

const macConfigured = Boolean(process.env.PREPISOVAC_MAC_BUILD_SSH?.trim());

try {
  if (macConfigured) {
    await Promise.all([winPromise, macPromise]);
    console.log("\n[distro] Hotovo (Windows + macOS).\n");
  } else {
    await winPromise;
    printMacHint();
  }
} catch (err) {
  console.error("\n[distro] Selhalo:", err.message);
  process.exit(1);
}
