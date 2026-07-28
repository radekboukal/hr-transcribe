function osLabel(os) {
  if (os === "win32") return "Windows";
  if (os === "darwin") return "macOS";
  if (os === "linux") return "Linux";
  return os ?? "—";
}

function accelerationLabel(acc) {
  if (acc === "metal") return "Metal (Apple GPU)";
  if (acc === "cuda") return "CUDA (NVIDIA)";
  if (acc === "vulkan") return "Vulkan";
  if (acc === "cpu") return "CPU";
  return acc ?? "—";
}

/** @type {{ recommendedThreads?: number; maxManualThreads?: number; hw?: object } | null} */
let latestHwInfo = null;

/** @type {boolean} */
let savedSpeakerDiarizationEnabled = false;

function profileOverrideFromSelect() {
  const v = document.getElementById("profile-override")?.value;
  return v || undefined;
}

function setStatus(text, kind = "") {
  const el = document.getElementById("settings-status");
  if (!el) return;
  el.textContent = text;
  el.className = "feedback" + (kind ? ` ${kind}` : "");
}

function threadModeFromUI() {
  return document.getElementById("thread-mode-manual")?.checked ? "manual" : "auto";
}

function previewEffectiveThreads() {
  if (!latestHwInfo) return "—";
  if (threadModeFromUI() === "manual") {
    const n = Number(document.getElementById("manual-threads")?.value);
    if (Number.isFinite(n) && n >= 1) return String(Math.floor(n));
  }
  return String(latestHwInfo.recommendedThreads);
}

function updateManualThreadsVisibility() {
  const manual = threadModeFromUI() === "manual";
  const wrap = document.getElementById("manual-threads-wrap");
  if (wrap) wrap.hidden = !manual;
}

function fillDl(dl, rows) {
  if (!dl) return;
  dl.innerHTML = "";
  for (const [k, v] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.textContent = String(v);
    dl.append(dt, dd);
  }
}

async function refreshThreadSection() {
  if (!window.hrTranscribe?.getHardware) return;
  const hwInfo = await window.hrTranscribe.getHardware(profileOverrideFromSelect());
  latestHwInfo = hwInfo;
  const h = hwInfo.hw;
  fillDl(document.getElementById("thread-hw-info"), [
    ["Logická CPU jádra", h.cpuLogicalCores],
    ["Počet GPU", h.gpuCount > 0 ? h.gpuCount : "—"],
    ["GPU", h.gpu?.name ?? h.gpu?.vendor ?? "—"],
    ["Akcelerace profilu", accelerationLabel(hwInfo.effectiveAcceleration)],
  ]);
  const recEl = document.getElementById("recommended-threads-label");
  if (recEl) recEl.textContent = String(hwInfo.recommendedThreads);
  const manualInput = document.getElementById("manual-threads");
  if (manualInput) {
    manualInput.min = "1";
    manualInput.max = String(hwInfo.maxManualThreads);
    if (!manualInput.value || Number(manualInput.value) < 1) {
      manualInput.value = String(hwInfo.recommendedThreads);
    }
  }
  await refreshArtifactPreview();
}

async function refreshStoragePaths() {
  const dl = document.getElementById("storage-paths");
  if (!dl || !window.hrTranscribe?.getStorageInfo) return;
  const s = await window.hrTranscribe.getStorageInfo(
    profileOverrideFromSelect(),
    savedSpeakerDiarizationEnabled
  );
  fillDl(dl, [
    ["Datová složka aplikace", s.userDataDir],
    ["Runtime packy (whisper.cpp, ffmpeg)", s.runtimePacksDir],
    ["Jazykové modely Whisper", s.modelsDir],
    ["Dočasná cache při stahování", s.downloadCacheDir],
    ["Aktuální nástroj (po stažení)", s.packInstallPath ?? "—"],
    ["Aktuální model (po stažení)", s.modelInstallPath ?? "—"],
    ["Aktuální ffmpeg (po stažení)", s.ffmpegInstallPath ?? "—"],
    ["Diagnostický log", s.logFilePath],
  ]);
}

async function refreshArtifactPreview() {
  const dl = document.getElementById("artifact-preview");
  if (!dl || !window.hrTranscribe?.getReadiness) return;
  const r = await window.hrTranscribe.getReadiness(
    profileOverrideFromSelect(),
    savedSpeakerDiarizationEnabled
  );
  const mode = threadModeFromUI();
  const threadsLabel =
    mode === "manual"
      ? `${previewEffectiveThreads()} (vlastní)`
      : `${previewEffectiveThreads()} (automaticky)`;
  fillDl(dl, [
    ["Aktivní profil", r.profileId],
    ["Přepisovací nástroj", r.packId],
    ["Model", r.modelId],
    [
      "Rozpoznávání mluvčích",
      savedSpeakerDiarizationEnabled ? "zapnuto (tinydiarize)" : "vypnuto",
    ],
    ["Převod audio (ffmpeg pack)", r.ffmpegPackId],
    ["CPU vlákna při přepisu", threadsLabel],
    ["Nástroj nainstalován", r.packInstalled ? "ano" : "ne"],
    ["Model nainstalován", r.modelInstalled ? "ano" : "ne"],
    ["ffmpeg nainstalován", r.ffmpegInstalled ? "ano" : "ne"],
  ]);
}

async function init() {
  if (!window.hrTranscribe) {
    setStatus("Chybí připojení k aplikaci.", "error");
    return;
  }

  const hw = await window.hrTranscribe.getHardware();
  latestHwInfo = hw;
  const profiles = await window.hrTranscribe.listProfiles();
  const settings = await window.hrTranscribe.getSettings();
  savedSpeakerDiarizationEnabled = settings.speakerDiarizationEnabled === true;

  const detected = document.getElementById("detected-profile");
  if (detected && hw?.profileId) {
    detected.textContent = hw.profileId;
  }

  if (hw?.hw) {
    const h = hw.hw;
    fillDl(document.getElementById("hw-details"), [
      ["Systém", osLabel(h.os)],
      ["Architektura", h.arch ?? "—"],
      ["RAM", `${h.ramGb ?? "?"} GB`],
      ["Logická CPU jádra", h.cpuLogicalCores ?? "—"],
      ["GPU", h.gpu?.name ?? h.gpu?.vendor ?? "—"],
      ["Počet GPU", h.gpuCount > 0 ? h.gpuCount : "—"],
    ]);
  }

  const mode = settings.whisperThreadsMode === "manual" ? "manual" : "auto";
  const autoRadio = document.getElementById("thread-mode-auto");
  const manualRadio = document.getElementById("thread-mode-manual");
  if (autoRadio) autoRadio.checked = mode === "auto";
  if (manualRadio) manualRadio.checked = mode === "manual";
  const manualInput = document.getElementById("manual-threads");
  if (manualInput) {
    manualInput.value = String(
      settings.whisperThreads ?? hw.recommendedThreads ?? 4
    );
  }
  updateManualThreadsVisibility();

  const select = document.getElementById("profile-override");
  if (select) {
    for (const p of profiles) {
      const opt = document.createElement("option");
      opt.value = p.id;
      const note = p.notes ? ` — ${p.notes}` : "";
      opt.textContent = `${p.id}${note}`;
      select.appendChild(opt);
    }
    select.value = settings.profileOverrideId ?? "";
    select.addEventListener("change", () => {
      void refreshThreadSection();
      void refreshStoragePaths();
    });
  }

  for (const id of ["thread-mode-auto", "thread-mode-manual"]) {
    document.getElementById(id)?.addEventListener("change", () => {
      updateManualThreadsVisibility();
      void refreshArtifactPreview();
    });
  }
  document.getElementById("manual-threads")?.addEventListener("input", () => {
    void refreshArtifactPreview();
  });

  if (window.hrTranscribe.onSettingsChanged) {
    window.hrTranscribe.onSettingsChanged(() => {
      void (async () => {
        const s = await window.hrTranscribe.getSettings();
        savedSpeakerDiarizationEnabled = s.speakerDiarizationEnabled === true;
        await refreshArtifactPreview();
        await refreshStoragePaths();
      })();
    });
  }

  await refreshThreadSection();
  await refreshStoragePaths();
}

document.getElementById("btn-save")?.addEventListener("click", async () => {
  try {
    const mode = threadModeFromUI();
    const manualVal = Number(document.getElementById("manual-threads")?.value);
    await window.hrTranscribe.setSettings({
      profileOverrideId: profileOverrideFromSelect() ?? "",
      whisperThreadsMode: mode,
      whisperThreads: mode === "manual" ? manualVal : undefined,
    });
    setStatus("Uloženo.", "success");
    await refreshThreadSection();
    await refreshStoragePaths();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), "error");
  }
});

document.getElementById("btn-close")?.addEventListener("click", () => {
  window.close();
});

void init();
