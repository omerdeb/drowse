// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("low-memory prefs include cross-platform Windows, macOS and Linux guards", () => {
  const yaml = fs.readFileSync(
    path.join(ROOT, "prefs/zen/zen-lite-memory.yaml"),
    "utf8"
  );
  for (const needle of [
    "dom.ipc.processPrelaunch.enabled",
    "dom.ipc.processCount.webIsolated",
    "zenlite.unloader.enabled",
    "browser.tabs.unloadOnLowMemory",
    "browser.low_commit_space_threshold_mb",
    "defined(XP_WIN) || defined(XP_LINUX)",
    "browser.low_commit_space_threshold_percent",
    "defined(XP_LINUX)",
  ]) {
    assert.ok(yaml.includes(needle), `Missing ${needle} in zen-lite-memory.yaml`);
  }
});

test("Windows, macOS and Linux launchers isolate remoting identity and profile", () => {
  const launchers = [
    "scripts/launchers/drowse.ps1",
    "scripts/launchers/install-windows.ps1",
    "scripts/launchers/install-macos.sh",
    "scripts/launchers/install-linux.sh",
  ];
  for (const rel of launchers) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing launcher ${rel}`);
    const body = fs.readFileSync(abs, "utf8");
    assert.ok(
      body.includes("MOZ_APP_REMOTINGNAME"),
      `${rel} must isolate MOZ_APP_REMOTINGNAME`
    );
    assert.ok(
      body.toLowerCase().includes("profile"),
      `${rel} must isolate profile directory`
    );
    if (rel.endsWith(".sh")) {
      execFileSync("bash", ["-n", abs], { stdio: "pipe" });
    }
  }
});

test("launcher options leave profiles and unrelated files alone", t => {
  const home = fs.mkdtempSync(path.join(tmpdir(), "drowse-home-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const run = (os, flag) =>
    execFileSync("bash", [path.join(ROOT, "scripts/launchers/install-" + os + ".sh"), flag], {
      env: { ...process.env, HOME: home },
      encoding: "utf8",
      stdio: "pipe",
    });

  for (const os of ["linux", "macos"]) {
    for (const flag of ["-h", "--help"]) {
      assert.match(run(os, flag), /--uninstall/);
    }
    assert.throws(() => run(os, "--unknown"), { status: 2 });
    assert.deepEqual(fs.readdirSync(home), []);
  }

  const files = [
    ".local/bin/drowse",
    ".local/share/applications/drowse.desktop",
    ".local/share/icons/hicolor/128x128/apps/drowse.png",
    "Applications/Drowse Launcher.app/Contents/MacOS/drowse",
  ];
  const keep = [
    ".local/share/drowse/profile/prefs.js",
    "Library/Application Support/Drowse/profile/prefs.js",
    ".local/bin/other",
  ];
  for (const file of [...files, ...keep]) {
    const target = path.join(home, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, "fixture");
  }
  const plist = path.join(home, "Applications/Drowse Launcher.app/Contents/Info.plist");
  fs.writeFileSync(plist, "<string>unrelated</string>");
  assert.throws(() => run("macos", "--uninstall"), { status: 1 });
  fs.writeFileSync(plist, "<string>io.github.omerdeb.drowse</string>");
  for (const os of ["linux", "macos"]) {
    run(os, "--uninstall");
    run(os, "--uninstall");
  }
  for (const file of files) assert.ok(!fs.existsSync(path.join(home, file)));
  for (const file of keep) assert.equal(fs.readFileSync(path.join(home, file), "utf8"), "fixture");
});

const onWindows = process.platform === "win32";

test("Windows launcher keeps the Zen Browser Lite profile and prefers a Drowse one", { skip: !onWindows }, (t) => {
  const home = fs.mkdtempSync(path.join(tmpdir(), "drowse-profile-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const bin = path.join(home, "zen.cmd");
  fs.writeFileSync(bin, "@echo %*\r\n");
  const launch = () =>
    execFileSync(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        path.join(ROOT, "scripts/launchers/drowse.ps1"),
        "-ZenExe",
        bin,
      ],
      { env: { ...process.env, APPDATA: home }, encoding: "utf8" }
    );
  fs.mkdirSync(path.join(home, "Zen Browser Lite/profile"), { recursive: true });
  assert.ok(launch().includes("Zen Browser Lite\\profile"));
  fs.mkdirSync(path.join(home, "Drowse/profile"), { recursive: true });
  assert.ok(launch().includes("Drowse\\profile"));
});

test("Linux launcher keeps the Zen Browser Lite profile and prefers a Drowse one", { skip: onWindows }, (t) => {
  const home = fs.mkdtempSync(path.join(tmpdir(), "drowse-profile-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: home };
  const bin = path.join(home, "app/zen");
  fs.mkdirSync(path.dirname(bin));
  fs.writeFileSync(bin, '#!/bin/sh\necho "$@"\n', { mode: 0o755 });
  execFileSync("bash", [path.join(ROOT, "scripts/launchers/install-linux.sh"), bin], { env });
  const launch = () =>
    execFileSync(path.join(home, ".local/bin/drowse"), [], { env, encoding: "utf8" });
  const data = path.join(home, ".local/share");
  fs.mkdirSync(path.join(data, "zen-lite/profile"), { recursive: true });
  assert.ok(launch().includes(`--profile ${data}/zen-lite/profile`));
  fs.mkdirSync(path.join(data, "drowse/profile"), { recursive: true });
  assert.ok(launch().includes(`--profile ${data}/drowse/profile`));
});

test("Drowse ships its own name and logo, and keeps the ids that profiles and updates need", () => {
  const surfer = JSON.parse(fs.readFileSync(path.join(ROOT, "surfer.json"), "utf8"));
  assert.equal(surfer.vendor, "Drowse contributors");
  for (const [channel, brand] of Object.entries(surfer.brands)) {
    assert.match(brand.brandFullName, /^Drowse/);
    assert.match(brand.brandShortName, /^Drowse/);
    const nsi = fs.readFileSync(path.join(ROOT, "configs/branding", channel, "branding.nsi"), "utf8");
    assert.ok(nsi.includes(`"${brand.brandFullName}"`) && !nsi.includes("zen-browser"));
  }
  assert.equal(surfer.appId, "zen");
  assert.equal(surfer.binaryName, "zen");
  const mozconfig = fs.readFileSync(path.join(ROOT, "configs/common/mozconfig"), "utf8");
  assert.ok(mozconfig.includes("--with-app-basename=Zen"));
});

test("GitHub Actions release, CI & watcher workflows use free runners and self-hosted updater", () => {
  const ci = fs.readFileSync(
    path.join(ROOT, ".github/workflows/zen-lite-ci.yml"),
    "utf8"
  );
  const rel = fs.readFileSync(
    path.join(ROOT, ".github/workflows/zen-lite-release.yml"),
    "utf8"
  );
  const watch = fs.readFileSync(
    path.join(ROOT, ".github/workflows/zen-lite-upstream-watch.yml"),
    "utf8"
  );
  for (const content of [ci, rel, watch]) {
    assert.ok(
      !content.toLowerCase().includes("blacksmith"),
      "Workflows must use free standard GitHub runners, not blacksmith"
    );
    assert.ok(
      !content.includes("DEPLOY_KEY"),
      "Workflows must not depend on private DEPLOY_KEY secret"
    );
  }
  assert.ok(ci.includes("x86_64-pc-windows-msvc"));
  assert.ok(ci.includes("aarch64-apple-darwin"));
  assert.ok(rel.includes("drowse-win-") && rel.includes("installer.exe"));
  assert.ok(rel.includes("drowse-macos-") && rel.includes(".dmg"));
  assert.ok(rel.includes("drowse-linux-"));
  assert.ok(rel.includes("zen_lite_mar_release.py"));
  assert.ok(rel.includes("zen-updates.nexguard.duckdns.org"));
  assert.ok(watch.includes("zen-browser/desktop"));
  assert.ok(watch.includes("zen-updates.nexguard.duckdns.org"));
});

test("surfer.json and public_key.der bind updates to Drowse self-hosted server", () => {
  const surfer = JSON.parse(
    fs.readFileSync(path.join(ROOT, "surfer.json"), "utf8")
  );
  assert.equal(surfer.updateHostname, "zen-updates.nexguard.duckdns.org");
  // moz.build does not see surfer's MOZ_APPUPDATE_HOST, so the patched default is what ships.
  const mozBuild = fs.readFileSync(path.join(ROOT, "src/build/moz-build.patch"), "utf8");
  const hosts = [...mozBuild.matchAll(/^\+.*MOZ_APPUPDATE_HOST"\] = "([^"]+)"/gm)].map(m => m[1]);
  assert.deepEqual(hosts, [surfer.updateHostname]);
  assert.equal(surfer.brands.release.release.github.repo, "omerdeb/drowse");
  assert.equal(surfer.brands.twilight.release.github.repo, "omerdeb/drowse");

  const derBytes = fs.readFileSync(path.join(ROOT, "build/signing/public_key.der"));
  const sha256 = crypto.createHash("sha256").update(derBytes).digest("hex");
  assert.equal(
    sha256,
    "460adb305b0f1297782ec54023b1712ef0560b7a13207ea145db9c95fca03852"
  );
  assert.notEqual(
    sha256,
    "036b2d0fb6d081023463ff4b26bbb48a8ec330414ab1eb36999d953d8523aa8b"
  );
});

test("all platform mozconfigs are present and not ignored by git", () => {
  for (const osName of ["common", "linux", "windows", "macos"]) {
    const relPath = `configs/${osName}/mozconfig`;
    assert.ok(fs.existsSync(path.join(ROOT, relPath)), `Missing ${relPath}`);
    const out = execFileSync("git", ["status", "--porcelain", "--", relPath], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.ok(!out.startsWith("!!"), `${relPath} must not be gitignored`);
  }
});
