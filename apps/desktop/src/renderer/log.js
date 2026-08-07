async function loadLog() {
  if (!window.prepisovac?.getLogContent) return;
  const { path, content } = await window.prepisovac.getLogContent();
  const pathEl = document.getElementById("log-path");
  const contentEl = document.getElementById("log-content");
  if (pathEl) pathEl.textContent = path;
  if (contentEl) contentEl.value = content;
}

document.getElementById("btn-refresh")?.addEventListener("click", () => {
  void loadLog();
});

document.getElementById("btn-open-folder")?.addEventListener("click", async () => {
  await window.prepisovac?.openLogFolder?.();
});

document.getElementById("btn-close")?.addEventListener("click", () => {
  window.close();
});

void loadLog();
