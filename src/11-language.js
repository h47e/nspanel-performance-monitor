const NSP_LANGUAGE_KEY = "nspanel-ui-language-v1";

function nspReadLanguage() {
  try {
    const value = localStorage.getItem(NSP_LANGUAGE_KEY);

    return ["auto", "ru", "en"].includes(value)
      ? value : null;
  } catch {
    return null;
  }
}

function nspSaveLanguage(value) {
  if (!["auto", "ru", "en"].includes(value)) {
    return false;
  }

  try {
    localStorage.setItem(NSP_LANGUAGE_KEY, value);
    return true;
  } catch {
    return false;
  }
}

function nspLanguageBusy(host) {
  const panel = host.child;

  return Boolean(
    host.scanning ||
    panel?.busy ||
    panel?.testRunning ||
    panel?.rttBusy ||
    panel?.initBusy ||
    panel?.initSeriesToken ||
    panel?.scriptsActive?.()
  );
}

function nspBuildLanguageSelector(host) {
  const root = host.shadowRoot;
  const title = root.querySelector("h2");

  if (!title || host.$("nsp_language")) return;

  const style = document.createElement("style");

  style.textContent = `
    .nsp-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 14px;
    }

    .nsp-header h2 {
      margin: 0;
    }

    #nsp_language {
      display: inline-flex;
      gap: 3px;
      padding: 3px;
      border: 1px solid var(--divider-color);
      border-radius: 10px;
      background: var(--secondary-background-color);
    }

    #nsp_language button {
      padding: 7px 12px;
      border: 1px solid transparent;
      border-radius: 7px;
      background: transparent;
      font-size: 12px;
    }

    #nsp_language button[aria-pressed="true"] {
      background: var(--primary-color, #039be5);
      color: var(--text-primary-color, #fff);
      font-weight: 600;
    }
  `;

  root.append(style);

  const header = document.createElement("div");
  header.className = "nsp-header";

  title.before(header);
  header.append(title);

  const selector = document.createElement("div");

  selector.id = "nsp_language";
  selector.setAttribute("role", "group");
  selector.setAttribute("aria-label", "Interface language");

  const selected = nspReadLanguage() ||
    host.config?.language || "auto";

  for (const [value, label] of [
    ["auto", "Auto"],
    ["ru", "RU"],
    ["en", "EN"]
  ]) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = label;
    button.dataset.language = value;

    button.setAttribute(
      "aria-pressed",
      String(value === selected)
    );

    button.title = {
      auto: "Home Assistant language",
      ru: "Русский",
      en: "English"
    }[value];

    button.onclick = () => {
      if (value === selected) return;

      if (nspLanguageBusy(host)) {
        globalThis.alert(
          nspLanguage(host) === "ru"
            ? "Сначала дождитесь завершения теста."
            : "Please wait until the current test finishes."
        );
        return;
      }

      if (!nspSaveLanguage(value)) {
        globalThis.alert(
          nspLanguage(host) === "ru"
            ? "Не удалось сохранить язык."
            : "Unable to save language."
        );
        return;
      }

      globalThis.location.reload();
    };

    selector.append(button);
  }

  header.append(selector);
}
