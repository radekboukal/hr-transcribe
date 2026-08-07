async function init() {
  if (!window.prepisovac?.getAboutInfo) return;
  const info = await window.prepisovac.getAboutInfo();
  const title = document.getElementById("about-title");
  const version = document.getElementById("about-version");
  const description = document.getElementById("about-description");
  const dl = document.getElementById("about-details");
  const copyright = document.getElementById("about-copyright");
  const support = document.getElementById("about-support");
  const projectLink = document.getElementById("about-project-link");

  if (title) title.textContent = info.productName;
  if (version) version.textContent = `Verze ${info.version}`;
  if (description) description.textContent = info.description;

  if (projectLink) {
    projectLink.textContent = info.projectUrl;
    projectLink.addEventListener("click", (event) => {
      event.preventDefault();
      void window.prepisovac.openExternal(info.projectUrl);
    });
  }

  if (dl) {
    const rows = [
      ["Tvůrce", info.author],
      ["Režim přepisu", info.backendMode],
      ["Electron", info.electronVersion],
      ["Platforma", `${info.platform} / ${info.arch}`],
      ["App ID", info.appId],
    ];
    dl.innerHTML = "";
    for (const [k, v] of rows) {
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = String(v);
      dl.append(dt, dd);
    }
  }

  if (copyright) copyright.textContent = info.copyright;
  if (support) support.textContent = info.supportHint;
}

document.getElementById("btn-close")?.addEventListener("click", () => {
  window.close();
});

void init();
