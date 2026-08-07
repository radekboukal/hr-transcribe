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

/** @type {{ decodeModes: object[]; audioNormalizations: object[]; maxVocabularyChars: number } | null} */
let appOptions = null;

function fillSelect(selectId, options, selectedId) {
  const select = document.getElementById(selectId);
  if (!select) return;
  select.innerHTML = "";
  for (const option of options) {
    const el = document.createElement("option");
    el.value = option.id;
    el.textContent = option.label;
    el.title = option.description;
    select.appendChild(el);
  }
  select.value = selectedId ?? options[0]?.id ?? "";
}

function updateOptionHint(selectId, hintId, options) {
  const select = document.getElementById(selectId);
  const hint = document.getElementById(hintId);
  if (!select || !hint) return;
  const found = options.find((option) => option.id === select.value);
  hint.textContent = found?.description ?? "";
}

function updateVocabularyCount() {
  const input = document.getElementById("whisper-vocabulary");
  const label = document.getElementById("vocabulary-count");
  if (!input || !label) return;
  const max = appOptions?.maxVocabularyChars ?? 600;
  const used = input.value.length;
  label.textContent = `${used} / ${max} znaků`;
  label.className = used > max ? "small error" : "muted small";
}

function setLocalSummaryStatus(text, kind = "") {
  const el = document.getElementById("local-summary-status");
  if (!el) return;
  el.textContent = text;
  el.className = "feedback" + (kind ? ` ${kind}` : "");
}

async function refreshLocalSummary() {
  if (!window.hrTranscribe?.getLocalSummaryStatus) return;
  const status = await window.hrTranscribe.getLocalSummaryStatus();
  fillDl(document.getElementById("local-summary-info"), [
    ["Balíček llama.cpp", status.packId],
    ["Model", status.modelId],
    ["Nástroj stažen", status.packInstalled ? "ano" : "ne"],
    ["Model stažen", status.modelInstalled ? "ano" : "ne"],
    ["RAM počítače", `${status.ramGb} GB`],
  ]);

  const checkbox = document.getElementById("local-summary-enabled");
  const button = document.getElementById("btn-download-llm");
  const ready = status.packInstalled && status.modelInstalled;

  if (checkbox) {
    checkbox.checked = status.enabled;
    checkbox.disabled = !status.supported;
  }
  if (button) {
    button.disabled = ready;
    button.textContent = ready ? "Vše staženo" : "Stáhnout nástroj a model (~5 GB)";
  }

  if (!status.supported) {
    setLocalSummaryStatus(
      `Lokální shrnutí potřebuje aspoň 16 GB RAM, počítač má ${status.ramGb} GB. Použijte uuAiChat.`,
      "warning"
    );
  }
  return status;
}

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
  const packLabel = r.packFallbackUsed
    ? `${r.packId} (náhrada za ${r.packChain[0]})`
    : r.packId;
  fillDl(dl, [
    ["Aktivní profil", r.profileId],
    ["Akcelerace profilu", accelerationLabel(r.acceleration)],
    ["Přepisovací nástroj", packLabel],
    ["Pořadí balíčků", r.packChain.join(" → ")],
    ["Model", r.modelId],
    [
      "Rozpoznávání mluvčích",
      savedSpeakerDiarizationEnabled
        ? "zapnuto (tinydiarize — přepis jen anglicky)"
        : "vypnuto",
    ],
    [
      "Ořez ticha (VAD)",
      r.vadModelId
        ? r.vadInstalled
          ? `zapnuto (${r.vadModelId})`
          : `zapnuto — model se stáhne při prvním přepisu`
        : "vypnuto",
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
  appOptions = await window.hrTranscribe.getOptions();

  const vadCheckbox = document.getElementById("vad-enabled");
  if (vadCheckbox) vadCheckbox.checked = settings.vadEnabled !== false;

  const retryCheckbox = document.getElementById("retry-weak");
  if (retryCheckbox) retryCheckbox.checked = settings.retryOnWeakTranscript !== false;

  fillSelect("decode-mode", appOptions.decodeModes, settings.decodeMode);
  updateOptionHint("decode-mode", "decode-mode-hint", appOptions.decodeModes);
  document.getElementById("decode-mode")?.addEventListener("change", () => {
    updateOptionHint("decode-mode", "decode-mode-hint", appOptions.decodeModes);
  });

  fillSelect("audio-normalization", appOptions.audioNormalizations, settings.audioNormalization);
  updateOptionHint("audio-normalization", "audio-normalization-hint", appOptions.audioNormalizations);
  document.getElementById("audio-normalization")?.addEventListener("change", () => {
    updateOptionHint(
      "audio-normalization",
      "audio-normalization-hint",
      appOptions.audioNormalizations
    );
  });

  const vocabularyInput = document.getElementById("whisper-vocabulary");
  if (vocabularyInput) {
    vocabularyInput.value = settings.whisperVocabulary ?? "";
    vocabularyInput.maxLength = appOptions.maxVocabularyChars;
    vocabularyInput.addEventListener("input", updateVocabularyCount);
  }
  const vocabularyMax = document.getElementById("vocabulary-max");
  if (vocabularyMax) vocabularyMax.textContent = String(appOptions.maxVocabularyChars);
  updateVocabularyCount();

  await refreshLocalSummary();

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
      vadEnabled: document.getElementById("vad-enabled")?.checked === true,
      retryOnWeakTranscript: document.getElementById("retry-weak")?.checked === true,
      decodeMode: document.getElementById("decode-mode")?.value,
      audioNormalization: document.getElementById("audio-normalization")?.value,
      whisperVocabulary: document.getElementById("whisper-vocabulary")?.value ?? "",
      localSummaryEnabled:
        document.getElementById("local-summary-enabled")?.checked === true,
    });
    setStatus("Uloženo.", "success");
    await refreshThreadSection();
    await refreshStoragePaths();
    await refreshLocalSummary();
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), "error");
  }
});

document.getElementById("btn-download-llm")?.addEventListener("click", async () => {
  const button = document.getElementById("btn-download-llm");
  if (button) button.disabled = true;
  try {
    const status = await window.hrTranscribe.getLocalSummaryStatus();
    if (!status.packInstalled) {
      setLocalSummaryStatus("Stahuji llama.cpp… (1/2)");
      await window.hrTranscribe.ensureArtifact("pack", status.packId);
    }
    if (!status.modelInstalled) {
      setLocalSummaryStatus("Stahuji jazykový model, může to trvat i desítky minut… (2/2)");
      await window.hrTranscribe.ensureArtifact("model", status.modelId);
    }
    setLocalSummaryStatus("Hotovo — lokální shrnutí je připravené.", "success");
  } catch (err) {
    setLocalSummaryStatus(err instanceof Error ? err.message : String(err), "error");
  } finally {
    await refreshLocalSummary();
  }
});

document.getElementById("btn-close")?.addEventListener("click", () => {
  window.close();
});

void init();
