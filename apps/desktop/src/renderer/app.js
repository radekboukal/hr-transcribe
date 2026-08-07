let lastTranscriptPath = "";
let lastTranscript = "";
let lastReadiness = null;
let localSummaryEnabled = false;
let appOptions = null;
let speakerDiarizationEnabled = false;
/** When true, user expanded setup panel while ready; do not auto-collapse. */
let setupPinnedOpen = false;

function setSetupCollapsed(collapsed) {
  const panel = document.getElementById("panel-setup");
  const toggle = document.getElementById("setup-toggle");
  const body = document.getElementById("setup-body");
  if (!panel || !toggle || !body) return;
  panel.classList.toggle("is-collapsed", collapsed);
  toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
  body.hidden = collapsed;
}

function basename(filePath) {
  const norm = filePath.replace(/\\/g, "/");
  const i = norm.lastIndexOf("/");
  return i >= 0 ? norm.slice(i + 1) : filePath;
}

function setTranscriptResult(transcriptPath) {
  lastTranscriptPath = transcriptPath ?? "";
  const empty = document.getElementById("transcript-empty");
  const link = document.getElementById("transcript-link");
  const folderLink = document.getElementById("transcript-folder-link");

  if (!lastTranscriptPath) {
    if (empty) empty.hidden = false;
    if (link) link.hidden = true;
    if (folderLink) folderLink.hidden = true;
    return;
  }

  if (empty) empty.hidden = true;
  if (link) {
    link.hidden = false;
    link.textContent = basename(lastTranscriptPath);
    link.title = lastTranscriptPath;
  }
  if (folderLink) folderLink.hidden = false;
}

function setAudioPath(path) {
  const el = document.getElementById("audio-path");
  if (!el) return;
  if (path) {
    el.textContent = path;
    el.setAttribute("data-path", path);
    el.classList.remove("muted");
  } else {
    el.textContent = "Přetáhněte audio sem nebo vyberte soubor";
    el.removeAttribute("data-path");
    el.classList.add("muted");
  }
}

function setTranscribeStatus(text, kind = "") {
  const status = document.getElementById("status");
  if (!status) return;
  status.textContent = text;
  status.className = "feedback" + (kind ? ` ${kind}` : "");
}

async function applyAudioPath(filePath) {
  if (!filePath) {
    setAudioPath("");
    return;
  }
  const result = await window.hrTranscribe.validateAudioPath(filePath);
  if (!result.ok) {
    setAudioPath("");
    setTranscribeStatus(result.message, "error");
    return;
  }
  setAudioPath(filePath);
  if (result.warning) {
    setTranscribeStatus(result.warning, "warning");
  } else {
    const status = document.getElementById("status");
    if (status?.classList.contains("error") || status?.classList.contains("warning")) {
      setTranscribeStatus("");
    }
  }
}

function isTranscriptionEmptyError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return /TRANSCRIPTION_EMPTY:/i.test(raw) || /TranscriptionEmptyError/i.test(raw);
}

async function runTranscribeJobUi(audioPath, language, templateSection, options = {}) {
  const { transcriptAnchorPath, successMessage } = options;
  const result = await window.hrTranscribe.runJob({
    audioPath,
    language,
    templateSection,
    transcriptAnchorPath,
  });
  const hasTranscript =
    Boolean(result.transcriptPath) && Boolean(result.transcript?.trim());
  if (hasTranscript) {
    lastTranscript = result.transcript;
    setTranscriptResult(result.transcriptPath);
    updateLocalSummaryVisibility();
    setTranscribeStatus(
      successMessage ?? "Přepis je hotový.",
      "success"
    );
  } else {
    lastTranscript = "";
    updateLocalSummaryVisibility();
    setTranscriptResult("");
    throw new Error(
      "TRANSCRIPTION_EMPTY: Přepis se nevytvořil — zkuste jiný formát nebo převod na WAV."
    );
  }
  resetTranscribeProgress();
  return result;
}

async function offerTranscodeAndRetry(originalPath, language, templateSection) {
  const detail =
    "Aplikace nahrávku nepřečetla (často špatný kodek nebo nesoulad přípony s obsahem). Převod na WAV vyžaduje stažený ffmpeg v kroku 1. Přepis se uloží vedle původní nahrávky.";
  const accepted = await window.hrTranscribe.offerTranscode(detail);
  if (!accepted) return false;

  setTranscribeStatus("Převádím na WAV…");
  const wavPath = await window.hrTranscribe.transcodeForWhisper(originalPath);
  setTranscribeStatus("Probíhá přepis převedené nahrávky…");
  await runTranscribeJobUi(wavPath, language, templateSection, {
    transcriptAnchorPath: originalPath,
    successMessage: "Přepis je hotový (uložen vedle nahrávky).",
  });
  return true;
}

function friendlyError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (/přepis byl zastaven/i.test(raw)) {
    return "Přepis byl zastaven. Spusťte přepis znovu od začátku.";
  }
  if (/fetch failed/i.test(raw)) {
    return "Stažení se nepodařilo — zkontrolujte připojení k síti (VPN / firemní proxy) nebo použijte import ze souboru v sekci níže.";
  }
  if (/artifacts:ensure/i.test(raw)) {
    return "Stažení souborů selhalo. Zkuste to znovu, nebo importujte soubory ručně (ZIP) v rozbalovací sekci.";
  }
  if (/TRANSCRIPTION_EMPTY:/i.test(raw)) {
    return "Přepis se nevytvořil — audio se nepodařilo zpracovat. Zkuste převod na WAV nebo export z telefonu jako M4A/WAV.";
  }
  if (/FFMPEG_MISSING:/i.test(raw)) {
    return "Chybí ffmpeg pro převod. V kroku 1 stáhněte potřebné soubory (včetně převodu audio).";
  }
  if (/LLM_(BINARY|MODEL)_MISSING:/i.test(raw)) {
    return "Lokální shrnutí není připravené — v Konfiguraci stáhněte nástroj a jazykový model.";
  }
  if (/LLM_EMPTY:/i.test(raw)) {
    return "Lokální model nevrátil žádný text. Zkuste kratší přepis.";
  }
  if (/QUEUE_BUSY:/i.test(raw)) {
    return "Právě běží fronta přepisů — počkejte na dokončení, nebo ji zastavte.";
  }
  return raw;
}

function checklistItem(label, ok) {
  const li = document.createElement("li");
  li.className = ok ? "ok" : "missing";
  const icon = document.createElement("span");
  icon.className = "icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = ok ? "✓" : "○";
  const text = document.createElement("span");
  text.textContent = label;
  li.append(icon, text);
  return li;
}

function formatDurationMs(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
}

function setTranscribeProgressVisible(visible) {
  const wrap = document.getElementById("transcribe-progress-wrap");
  if (wrap) wrap.hidden = !visible;
}

function updateTranscribeProgress(progress) {
  const bar = document.getElementById("transcribe-progress");
  const detail = document.getElementById("transcribe-progress-detail");
  if (!bar || !detail) return;

  setTranscribeProgressVisible(true);

  if (progress.percent != null && progress.percent >= 0 && progress.percent <= 100) {
    bar.value = progress.percent;
  } else {
    bar.removeAttribute("value");
  }

  const elapsed = formatDurationMs(progress.elapsedMs);
  let line = progress.message || "Probíhá přepis…";
  line += ` — uplynulo ${elapsed}`;
  if (progress.etaMs != null && progress.etaMs > 0 && progress.percent != null && progress.percent < 100) {
    line += `, zbývá cca ${formatDurationMs(progress.etaMs)}`;
  }
  detail.textContent = line;
}

function resetTranscribeProgress() {
  setTranscribeProgressVisible(false);
  const bar = document.getElementById("transcribe-progress");
  const detail = document.getElementById("transcribe-progress-detail");
  if (bar) bar.removeAttribute("value");
  if (detail) detail.textContent = "";
  setStopTranscribeVisible(false);
}

function setStopTranscribeVisible(visible) {
  const stopBtn = document.getElementById("btn-stop-transcribe");
  const transcribeBtn = document.getElementById("btn-transcribe");
  if (stopBtn) stopBtn.hidden = !visible;
  if (transcribeBtn) transcribeBtn.hidden = visible;
}

function updateSetupUi(readiness) {
  const list = document.getElementById("readiness-items");
  const intro = document.getElementById("setup-intro");
  const panel = document.getElementById("panel-setup");
  const downloadBtn = document.getElementById("btn-setup-download");
  const badge = document.getElementById("setup-badge");
  const backendEl = document.getElementById("backend-mode");
  const stepNum = document.getElementById("setup-step-num");
  const collapsedSummary = document.getElementById("setup-collapsed-summary");
  const toggle = document.getElementById("setup-toggle");

  const isMock = readiness.backendMode === "mock";
  const ready = isMock || readiness.readyForWhisper;

  if (badge) {
    badge.hidden = false;
    badge.textContent = ready ? "Připraveno" : "Příprava";
    badge.className = ready ? "badge badge-ready" : "badge badge-pending";
  }

  if (panel) {
    panel.classList.toggle("is-complete", ready && !isMock);
    panel.classList.toggle("is-mock", isMock);
  }

  if (stepNum) {
    stepNum.textContent = ready && !isMock ? "✓" : "1";
    stepNum.classList.toggle("step-done", ready && !isMock);
  }

  if (collapsedSummary) {
    collapsedSummary.textContent =
      isMock ? "Testovací režim" : "Příprava dokončena — vše připraveno";
  }

  if (toggle) {
    toggle.disabled = !ready || isMock;
  }

  if (ready && !isMock && !setupPinnedOpen) {
    setSetupCollapsed(true);
  } else if (!ready || isMock) {
    setupPinnedOpen = false;
    setSetupCollapsed(false);
  }

  if (intro) {
    if (isMock) {
      intro.textContent =
        "Testovací režim — přepis zobrazí ukázkový text bez stahování souborů.";
    } else if (ready) {
      intro.textContent = "Soubory jsou v pořádku, můžete přejít k přepisu nahrávky.";
    } else {
      intro.textContent =
        "Před prvním přepisem stáhněte tři soubory do počítače (whisper, model, ffmpeg pro převod formátů).";
    }
  }

  if (list) {
    list.innerHTML = "";
    if (isMock) {
      list.append(
        checklistItem("Testovací režim — stažení není potřeba", true)
      );
    } else {
      list.append(
        checklistItem("Přepisovací nástroj", readiness.packInstalled),
        checklistItem("Jazykový model pro češtinu / angličtinu", readiness.modelInstalled),
        checklistItem("Převod audio (ffmpeg)", readiness.ffmpegInstalled)
      );
    }
  }

  if (downloadBtn) {
    downloadBtn.hidden = isMock;
    downloadBtn.disabled = ready && !isMock;
    if (ready && !isMock) {
      downloadBtn.textContent = "Vše staženo";
    } else {
      downloadBtn.textContent = "Stáhnout potřebné soubory";
    }
  }

  if (backendEl) {
    if (isMock) {
      backendEl.hidden = false;
      backendEl.textContent =
        "Vývojářský režim (mock). Pro skutečný přepis použijte zabalenou aplikaci nebo HR_TRANSCRIBE_USE_WHISPER=1.";
    } else {
      backendEl.hidden = true;
    }
  }
}

async function refreshReadiness() {
  if (!window.hrTranscribe?.getReadiness) return;

  const readiness = await window.hrTranscribe.getReadiness();
  lastReadiness = readiness;
  updateSetupUi(readiness);
}

const QUEUE_STATUS_LABELS = {
  pending: "čeká",
  running: "probíhá",
  done: "hotovo",
  error: "chyba",
  cancelled: "zrušeno",
};

function setQueueStatus(text, kind = "") {
  const el = document.getElementById("queue-status");
  if (!el) return;
  el.textContent = text;
  el.className = "feedback" + (kind ? ` ${kind}` : "");
}

function queueItemDetail(item) {
  if (item.status === "running" && item.progress) {
    const percent = item.progress.percent;
    return percent != null
      ? `${item.progress.message} (${percent} %)`
      : item.progress.message;
  }
  if (item.status === "error") return item.error ?? "Přepis selhal.";
  if (item.status === "done") return item.transcriptPath ?? "";
  return "";
}

function renderQueueItem(item) {
  const li = document.createElement("li");
  li.className = `queue-item queue-${item.status}`;

  const main = document.createElement("div");
  main.className = "queue-item-main";

  const name = document.createElement("span");
  name.className = "queue-item-name";
  name.textContent = item.fileName;
  name.title = item.audioPath;

  const status = document.createElement("span");
  status.className = "queue-item-status";
  status.textContent = QUEUE_STATUS_LABELS[item.status] ?? item.status;

  main.append(name, status);

  const detail = document.createElement("p");
  detail.className = "queue-item-detail muted small";
  detail.textContent = queueItemDetail(item);

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn btn-ghost btn-sm queue-item-remove";
  remove.textContent = item.status === "running" ? "Zastavit" : "Odebrat";
  remove.addEventListener("click", async () => {
    remove.disabled = true;
    try {
      renderQueue(await window.hrTranscribe.removeFromQueue(item.id));
    } catch (err) {
      setQueueStatus(friendlyError(err), "error");
    }
  });

  li.append(main, detail, remove);

  if (item.status === "done" && item.transcriptPath) {
    detail.className = "queue-item-detail";
    detail.textContent = "";
    const link = document.createElement("a");
    link.href = "#";
    link.className = "transcript-file-link";
    link.textContent = basename(item.transcriptPath);
    link.title = item.transcriptPath;
    link.addEventListener("click", async (e) => {
      e.preventDefault();
      await window.hrTranscribe.openPath(item.transcriptPath);
    });
    detail.appendChild(link);
  }

  return li;
}

function renderQueue(snapshot) {
  const panel = document.getElementById("panel-queue");
  const list = document.getElementById("queue-items");
  const summary = document.getElementById("queue-summary");
  const startBtn = document.getElementById("btn-queue-start");
  const stopBtn = document.getElementById("btn-queue-stop");
  if (!panel || !list) return;

  panel.hidden = snapshot.items.length === 0;
  list.innerHTML = "";
  for (const item of snapshot.items) {
    list.appendChild(renderQueueItem(item));
  }

  if (summary) {
    summary.textContent = `${snapshot.pendingCount} čeká · ${snapshot.doneCount} hotovo${
      snapshot.errorCount > 0 ? ` · ${snapshot.errorCount} chyb` : ""
    }`;
  }
  if (startBtn) {
    startBtn.hidden = snapshot.running;
    startBtn.disabled = snapshot.pendingCount === 0;
  }
  if (stopBtn) stopBtn.hidden = !snapshot.running;
}

async function refreshQueue() {
  if (!window.hrTranscribe?.listQueue) return;
  renderQueue(await window.hrTranscribe.listQueue());
}

function currentLanguage() {
  return document.getElementById("language")?.value === "en" ? "en" : "cs";
}

function currentTemplateSection() {
  return document.getElementById("template-section")?.value?.trim() || undefined;
}

async function enqueueAudioPaths(audioPaths) {
  if (audioPaths.length === 0) return;
  const result = await window.hrTranscribe.addToQueue({
    audioPaths,
    language: currentLanguage(),
    templateSection: currentTemplateSection(),
  });
  renderQueue(result.snapshot);
  if (result.rejected.length > 0) {
    setQueueStatus(
      `${result.rejected.length} soubor(ů) přeskočeno: ${result.rejected[0].message}`,
      "warning"
    );
  } else {
    setQueueStatus(
      `Přidáno ${result.added} nahrávek. Spusťte frontu, přepisy poběží po sobě.`,
      "success"
    );
  }
}

/**
 * The tinydiarize model replaces the profile model with English-only weights, so on a Czech
 * recording it silently wrecks the transcript. Warn where the language is actually chosen.
 */
function updateDiarizationWarning() {
  const el = document.getElementById("diarization-warning");
  if (!el) return;

  const supported = appOptions?.diarizationLanguages ?? ["en"];
  const mismatched = speakerDiarizationEnabled && !supported.includes(currentLanguage());

  el.hidden = !mismatched;
  el.textContent = mismatched
    ? `Rozpoznávání mluvčích používá model ${appOptions?.diarizationModelId ?? "model-small-en-tdrz"}, který umí jen anglicky — u české nahrávky bude přepis výrazně horší. Vypněte ho v Nastavení → Rozpoznávání mluvčích, nebo zvolte English.`
    : "";
}

async function refreshDiarizationSetting() {
  if (!window.hrTranscribe?.getSettings) return;
  try {
    const settings = await window.hrTranscribe.getSettings();
    speakerDiarizationEnabled = settings.speakerDiarizationEnabled === true;
  } catch {
    speakerDiarizationEnabled = false;
  }
  updateDiarizationWarning();
}

function setLocalSummaryFeedback(text, kind = "") {
  const el = document.getElementById("local-summary-feedback");
  if (!el) return;
  el.textContent = text;
  el.className = "feedback" + (kind ? ` ${kind}` : "");
}

function updateLocalSummaryVisibility() {
  const wrap = document.getElementById("local-summary-wrap");
  if (!wrap) return;
  wrap.hidden = !localSummaryEnabled || !lastTranscript.trim();
}

async function refreshLocalSummaryAvailability() {
  if (!window.hrTranscribe?.getLocalSummaryStatus) return;
  try {
    const status = await window.hrTranscribe.getLocalSummaryStatus();
    localSummaryEnabled =
      status.enabled && status.supported && status.packInstalled && status.modelInstalled;
  } catch {
    localSummaryEnabled = false;
  }
  updateLocalSummaryVisibility();
}

function setReadinessFeedback(text, kind = "") {
  const status = document.getElementById("readiness-status");
  if (!status) return;
  status.textContent = text;
  status.className = "feedback" + (kind ? ` ${kind}` : "");
}

async function init() {
  try {
    if (!window.hrTranscribe) {
      throw new Error(
        "Spusťte aplikaci přes npm run dev v hr-transcribe (ne otevírejte HTML v prohlížeči)."
      );
    }

    window.hrTranscribe.onSettingsChanged(() => {
      void refreshReadiness();
      void refreshLocalSummaryAvailability();
      void refreshDiarizationSetting();
    });

    document.getElementById("language")?.addEventListener("change", () => {
      updateDiarizationWarning();
    });

    window.hrTranscribe.onJobProgress?.((progress) => {
      updateTranscribeProgress(progress);
    });

    window.hrTranscribe.onQueueChanged?.((snapshot) => {
      renderQueue(snapshot);
    });

    appOptions = await window.hrTranscribe.getOptions();

    await refreshReadiness();
    await refreshQueue();
    await refreshLocalSummaryAvailability();
    await refreshDiarizationSetting();

    const formats = await window.hrTranscribe.getSupportedAudioFormats();
    const hint = document.getElementById("audio-formats-hint");
    if (hint) {
      hint.textContent = `Podporované formáty: ${formats.label}. Pro neobvyklé soubory doporučujeme WAV.`;
    }
  } catch (err) {
    const badge = document.getElementById("setup-badge");
    if (badge) {
      badge.hidden = false;
      badge.textContent = "Chyba";
      badge.className = "badge badge-pending";
    }
    setReadinessFeedback(
      err instanceof Error ? err.message : String(err),
      "error"
    );
  }
}

function setupAudioDrop() {
  const zone = document.getElementById("audio-drop");
  if (!zone) return;

  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("drag-over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    const paths = Array.from(e.dataTransfer?.files ?? [])
      .map((file) => file.path)
      .filter(Boolean);
    if (paths.length === 0) return;
    // A single file keeps the direct one-shot flow; several files go to the queue.
    if (paths.length === 1) {
      void applyAudioPath(paths[0]);
      return;
    }
    void enqueueAudioPaths(paths);
  });
}

document.getElementById("setup-toggle")?.addEventListener("click", () => {
  const panel = document.getElementById("panel-setup");
  if (!panel?.classList.contains("is-complete")) return;
  const willCollapse = !panel.classList.contains("is-collapsed");
  if (willCollapse) {
    setupPinnedOpen = false;
    setSetupCollapsed(true);
  } else {
    setupPinnedOpen = true;
    setSetupCollapsed(false);
  }
});

document.getElementById("btn-pick")?.addEventListener("click", async () => {
  const path = await window.hrTranscribe.openAudio();
  if (path) await applyAudioPath(path);
});

document.getElementById("btn-setup-download")?.addEventListener("click", async () => {
  const downloadBtn = document.getElementById("btn-setup-download");
  if (downloadBtn) downloadBtn.disabled = true;

  try {
    if (!lastReadiness) await refreshReadiness();
    if (!lastReadiness) return;

    if (lastReadiness.backendMode === "mock") {
      setReadinessFeedback("V testovacím režimu není co stahovat.", "success");
      return;
    }

    if (lastReadiness.readyForWhisper) {
      setReadinessFeedback("Vše je už připraveno.", "success");
      return;
    }

    if (!lastReadiness.packInstalled) {
      setReadinessFeedback("Stahuji přepisovací nástroj… (1/3)");
      await window.hrTranscribe.ensureArtifact("pack", lastReadiness.packId);
      await refreshReadiness();
    }

    if (!lastReadiness?.modelInstalled) {
      setReadinessFeedback("Stahuji jazykový model… (2/3)");
      await window.hrTranscribe.ensureArtifact("model", lastReadiness.modelId);
      await refreshReadiness();
    }

    if (!lastReadiness?.ffmpegInstalled) {
      setReadinessFeedback("Stahuji převod audio (ffmpeg)… (3/3)");
      await window.hrTranscribe.ensureArtifact("pack", lastReadiness.ffmpegPackId);
      await refreshReadiness();
    }

    setReadinessFeedback("Hotovo — můžete přepsat nahrávku.", "success");
    setupPinnedOpen = false;
    updateSetupUi(lastReadiness);
  } catch (err) {
    setReadinessFeedback(friendlyError(err), "error");
    await refreshReadiness();
  } finally {
    if (downloadBtn && lastReadiness && !lastReadiness.readyForWhisper) {
      downloadBtn.disabled = false;
    }
  }
});

document.getElementById("btn-import-pack")?.addEventListener("click", async () => {
  if (!lastReadiness) await refreshReadiness();
  if (!lastReadiness) return;
  try {
    const res = await window.hrTranscribe.importArtifact("pack", lastReadiness.packId);
    if (res.ok) {
      await refreshReadiness();
      setReadinessFeedback("Přepisovací nástroj importován.", "success");
    }
  } catch (err) {
    setReadinessFeedback(friendlyError(err), "error");
  }
});

document.getElementById("btn-import-model")?.addEventListener("click", async () => {
  if (!lastReadiness) await refreshReadiness();
  if (!lastReadiness) return;
  try {
    const res = await window.hrTranscribe.importArtifact("model", lastReadiness.modelId);
    if (res.ok) {
      await refreshReadiness();
      setReadinessFeedback("Model importován.", "success");
    }
  } catch (err) {
    setReadinessFeedback(friendlyError(err), "error");
  }
});

document.getElementById("btn-transcribe")?.addEventListener("click", async () => {
  const status = document.getElementById("status");
  const audioEl = document.getElementById("audio-path");
  const audioPath = audioEl?.getAttribute("data-path");
  if (!audioPath) {
    setTranscribeStatus("Nejprve vyberte nebo přetáhněte audio soubor.", "error");
    return;
  }

  const validation = await window.hrTranscribe.validateAudioPath(audioPath);
  if (!validation.ok) {
    setTranscribeStatus(validation.message, "error");
    return;
  }

  if (lastReadiness?.backendMode === "whisper" && !lastReadiness.readyForWhisper) {
    if (status) {
      status.textContent =
        "Nejdřív dokončete přípravu — tlačítko „Stáhnout potřebné soubory“ v kroku 1.";
      status.className = "feedback error";
    }
    return;
  }

  const language = document.getElementById("language")?.value ?? "cs";
  const templateSection =
    document.getElementById("template-section")?.value?.trim() || undefined;

  const transcribeBtn = document.getElementById("btn-transcribe");
  if (transcribeBtn) transcribeBtn.disabled = true;
  setStopTranscribeVisible(true);

  if (status) {
    status.textContent = "Probíhá přepis — můžete použít Zastavit přepis.";
    status.className = "feedback";
  }
  updateTranscribeProgress({
    phase: "starting",
    percent: null,
    elapsedMs: 0,
    etaMs: null,
    message: "Připravuji přepis…",
  });

  try {
    await runTranscribeJobUi(
      audioPath,
      language === "en" ? "en" : "cs",
      templateSection
    );
  } catch (err) {
    if (isTranscriptionEmptyError(err)) {
      try {
        const recovered = await offerTranscodeAndRetry(
          audioPath,
          language === "en" ? "en" : "cs",
          templateSection
        );
        if (recovered) return;
      } catch (retryErr) {
        setTranscribeStatus(friendlyError(retryErr), "error");
        resetTranscribeProgress();
        return;
      }
    }
    if (status) {
      status.textContent = friendlyError(err);
      status.className = "feedback error";
    }
    resetTranscribeProgress();
  } finally {
    if (transcribeBtn) {
      transcribeBtn.disabled = false;
      transcribeBtn.hidden = false;
    }
    const stopBtn = document.getElementById("btn-stop-transcribe");
    if (stopBtn) stopBtn.hidden = true;
  }
});

document.getElementById("btn-stop-transcribe")?.addEventListener("click", async () => {
  const stopBtn = document.getElementById("btn-stop-transcribe");
  const status = document.getElementById("status");
  if (stopBtn) stopBtn.disabled = true;
  if (status) {
    status.textContent = "Zastavuji přepis…";
    status.className = "feedback";
  }
  await window.hrTranscribe.cancelJob();
  if (stopBtn) stopBtn.disabled = false;
});

document.getElementById("transcript-link")?.addEventListener("click", async (e) => {
  e.preventDefault();
  if (!lastTranscriptPath) return;
  const res = await window.hrTranscribe.openPath(lastTranscriptPath);
  const status = document.getElementById("status");
  if (!res.ok && status) {
    status.textContent = res.error || "Soubor se nepodařilo otevřít.";
    status.className = "feedback error";
  }
});

document.getElementById("transcript-folder-link")?.addEventListener("click", async (e) => {
  e.preventDefault();
  if (!lastTranscriptPath) return;
  const res = await window.hrTranscribe.showInFolder(lastTranscriptPath);
  const status = document.getElementById("status");
  if (!res.ok && status) {
    status.textContent = res.error || "Složku se nepodařilo otevřít.";
    status.className = "feedback error";
  }
});

document.getElementById("btn-pick-batch")?.addEventListener("click", async () => {
  try {
    const paths = await window.hrTranscribe.openAudioMulti();
    if (paths.length === 0) return;
    await enqueueAudioPaths(paths);
  } catch (err) {
    setQueueStatus(friendlyError(err), "error");
  }
});

document.getElementById("btn-queue-start")?.addEventListener("click", async () => {
  if (lastReadiness?.backendMode === "whisper" && !lastReadiness.readyForWhisper) {
    setQueueStatus(
      "Nejdřív dokončete přípravu — tlačítko „Stáhnout potřebné soubory“ v kroku 1.",
      "error"
    );
    return;
  }
  const res = await window.hrTranscribe.startQueue();
  if (!res.ok) {
    setQueueStatus(res.error ?? "Frontu se nepodařilo spustit.", "error");
    return;
  }
  setQueueStatus("Fronta běží — nahrávky se přepisují po jedné.");
});

document.getElementById("btn-queue-stop")?.addEventListener("click", async () => {
  await window.hrTranscribe.stopQueue();
  setQueueStatus("Fronta zastavena.");
});

document.getElementById("btn-queue-clear")?.addEventListener("click", async () => {
  renderQueue(await window.hrTranscribe.clearFinishedQueue());
  setQueueStatus("");
});

document.getElementById("btn-local-summary")?.addEventListener("click", async () => {
  const button = document.getElementById("btn-local-summary");
  const output = document.getElementById("local-summary-text");
  const copyBtn = document.getElementById("btn-copy-summary");
  if (!lastTranscript.trim()) return;

  if (button) button.disabled = true;
  setLocalSummaryFeedback("Spouštím lokální model — první běh trvá déle…");

  try {
    const result = await window.hrTranscribe.runLocalSummary({
      transcript: lastTranscript,
      language: currentLanguage(),
      templateSection: currentTemplateSection(),
    });
    if (output) {
      output.value = result.summary;
      output.hidden = false;
    }
    if (copyBtn) copyBtn.hidden = false;
    setLocalSummaryFeedback(
      result.truncated
        ? "Shrnutí hotové. Přepis byl pro model zkrácen — zkontrolujte konec pohovoru ručně."
        : `Shrnutí hotové za ${Math.round(result.elapsedMs / 1000)} s.`,
      result.truncated ? "warning" : "success"
    );
  } catch (err) {
    setLocalSummaryFeedback(friendlyError(err), "error");
  } finally {
    if (button) button.disabled = false;
    resetTranscribeProgress();
  }
});

document.getElementById("btn-copy-summary")?.addEventListener("click", async () => {
  const output = document.getElementById("local-summary-text");
  if (!output?.value) return;
  await window.hrTranscribe.copyToClipboard(output.value);
  setLocalSummaryFeedback("Shrnutí zkopírováno do schránky.", "success");
});

setupAudioDrop();
void init();
