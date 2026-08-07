function setStatus(text, kind = "") {
  const el = document.getElementById("speakers-status");
  if (!el) return;
  el.textContent = text;
  el.className = "feedback" + (kind ? ` ${kind}` : "");
}

async function init() {
  if (!window.prepisovac) {
    setStatus("Chybí připojení k aplikaci.", "error");
    return;
  }

  const settings = await window.prepisovac.getSettings();
  const diarizeCheckbox = document.getElementById("speaker-diarization-enabled");
  if (diarizeCheckbox) {
    diarizeCheckbox.checked = settings.speakerDiarizationEnabled === true;
  }

  const options = await window.prepisovac.getOptions();
  const modelEl = document.getElementById("diarization-model-id");
  if (modelEl) modelEl.textContent = options.diarizationModelId;
}

document.getElementById("btn-save")?.addEventListener("click", async () => {
  try {
    await window.prepisovac.setSettings({
      speakerDiarizationEnabled:
        document.getElementById("speaker-diarization-enabled")?.checked === true,
    });
    setStatus("Uloženo.", "success");
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), "error");
  }
});

document.getElementById("btn-close")?.addEventListener("click", () => {
  window.close();
});

void init();
