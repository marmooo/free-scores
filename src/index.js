import { MIDIPlayer } from "https://cdn.jsdelivr.net/npm/@marmooo/midi-player@0.1.0/+esm";
import { Modal } from "https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/+esm";
import { MidiLibrary } from "/free-scores/midi-library.js";
import {
  simd as detectSimd,
  threads as detectThreads,
} from "https://cdn.jsdelivr.net/npm/wasm-feature-detect@1.10.1/dist/esm/index.js";

// ---------------------------------------------------------------------------
// Cross-origin isolation is established early via the inline <script> in
// <head> (SW registration + one-time reload). Here we only log the status
// and fall back gracefully if isolation is still missing.
// ---------------------------------------------------------------------------
if (!globalThis.crossOriginIsolated) {
  console.warn(
    "[free-scores] crossOriginIsolated=false — SharedArrayBuffer / wasm-threads may be unavailable. " +
      "If this is the first visit, a reload should have been triggered by the early SW script.",
  );
}

// ---------------------------------------------------------------------------
// Select midy WASM build via wasm-feature-detect
// Priority: threaded-simd > threads > simd > plain wasm
// ---------------------------------------------------------------------------
const MIDY_BASE = "https://cdn.jsdelivr.net/gh/marmooo/midy@0.7.7/dist";
const MIDY_BUILDS = {
  "threaded-simd": `${MIDY_BASE}/midy.wasm-threaded-simd.js`,
  "threads": `${MIDY_BASE}/midy.wasm-threads.js`,
  "simd": `${MIDY_BASE}/midy.wasm-simd.js`,
  "wasm": `${MIDY_BASE}/midy.wasm.js`,
};

async function selectMidyBuild() {
  // threads() also checks SharedArrayBuffer (fails without cross-origin isolation)
  const [hasSimd, hasThreads] = await Promise.all([
    detectSimd(),
    detectThreads(),
  ]);
  let key;
  if (hasThreads && hasSimd) key = "threaded-simd";
  else if (hasThreads) key = "threads";
  else if (hasSimd) key = "simd";
  else key = "wasm";
  console.info(
    `[free-scores] midy build: ${key} (simd=${hasSimd}, threads=${hasThreads}, crossOriginIsolated=${!!globalThis
      .crossOriginIsolated})`,
  );
  return { key, url: MIDY_BUILDS[key] };
}

const { url: midyUrl } = await selectMidyBuild();
const { Midy } = await import(midyUrl);

function toggleDarkMode() {
  const html = document.documentElement;
  const newTheme = html.getAttribute("data-bs-theme") === "dark"
    ? "light"
    : "dark";
  html.setAttribute("data-bs-theme", newTheme);
  localStorage.setItem("darkMode", newTheme);
}

function changeLang() {
  const langObj = document.getElementById("lang");
  const lang = langObj.options[langObj.selectedIndex].value;
  location.href = `/free-scores/${lang}/`;
}

function getGlobalCSS() {
  const sheet = new CSSStyleSheet();
  let css = "";
  for (const s of document.styleSheets) {
    try {
      for (const r of s.cssRules) css += r.cssText;
    } catch { /* skip cross-origin sheets */ }
  }
  sheet.replaceSync(css);
  return sheet;
}

function getExternalAppLabel() {
  return document.documentElement.lang === "ja"
    ? "外部アプリで開く"
    : "Open in external app";
}

/**
 * Collect the external apps from the footer. The footer is the single source
 * of the app list, so adding an app is just adding a row to a footer table.
 *
 * A table opts in with data-open-param (any value is fine; presence opts in):
 *   data-open-format="mxl"  score players (alphatab/verovio/osmd).
 *                           Additionally passes &mxl=<MusicXML absolute URL>.
 *                           Param name defaults to "mxl" (or data-open-param).
 *   (no format)             free-midi 互換。?c=&i=&title= のみ（ファイル URL なし）
 *   data-open-featured      optional. The group is shown first, highlighted
 * A row opts out with data-no-open (e.g. the listing sites themselves).
 * Tables without data-open-param (e.g. MPE controllers) are ignored.
 */
function collectExternalAppGroups() {
  const featured = [];
  const others = [];
  const tables = document.querySelectorAll("footer table[data-open-param]");
  for (let i = 0; i < tables.length; i++) {
    const table = tables[i];
    const apps = [];
    const rows = table.querySelectorAll("tbody tr");
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      if (row.hasAttribute("data-no-open")) continue;
      const cells = row.querySelectorAll("td");
      if (cells.length < 2) continue;
      const anchor = cells[0].querySelector("a");
      if (!anchor) continue;
      const img = cells[0].querySelector("img");
      apps.push({
        name: anchor.textContent.trim(),
        url: anchor.href,
        faviconSrc: img ? img.src : "",
        faviconClass: img ? img.className : "",
        description: cells[1].textContent.trim(),
      });
    }
    if (apps.length === 0) continue;
    const heading = table.closest(".table-responsive")?.querySelector("h6");
    const group = {
      heading: heading ? heading.textContent.trim() : "",
      param: table.dataset.openParam,
      format: table.dataset.openFormat ?? "mid",
      featured: table.hasAttribute("data-open-featured"),
      apps,
    };
    if (group.featured) {
      featured.push(group);
    } else {
      others.push(group);
    }
  }
  return featured.concat(others);
}

// The MusicXML of a MIDI lives in the same DB with "/mid/" replaced by "/mxl/"
// and the extension replaced by ".mxl".
function toMXLURL(midiURL) {
  const url = new URL(midiURL);
  if (!url.pathname.includes("/mid/")) return midiURL;
  url.pathname = url.pathname
    .replace("/mid/", "/mxl/")
    .replace(/\.midi?$/i, ".mxl");
  return url.href;
}

function createAppLink(app, featured) {
  const link = document.createElement("a");
  link.href = app.url;
  link.target = "_blank";
  link.rel = "noopener";

  if (app.faviconSrc) {
    const img = document.createElement("img");
    img.className = app.faviconClass;
    img.alt = "";
    img.src = app.faviconSrc;
    img.width = 16;
    img.height = 16;
    link.appendChild(img);
  }

  if (featured) {
    // Highlighted: full width, name and description.
    link.className =
      "list-group-item list-group-item-action d-flex align-items-center gap-2";
    const text = document.createElement("div");
    const name = document.createElement("div");
    name.className = "fw-semibold";
    name.textContent = app.name;
    const description = document.createElement("small");
    description.textContent = app.description;
    text.appendChild(name);
    text.appendChild(description);
    link.appendChild(text);
  } else {
    // Compact: icon and name only. The description is the tooltip.
    link.className =
      "btn btn-outline-secondary btn-sm w-100 d-flex align-items-center gap-1 text-start";
    link.title = app.description;
    const name = document.createElement("span");
    name.className = "text-truncate";
    name.textContent = app.name;
    link.appendChild(name);
  }
  return link;
}

class ExternalAppModal {
  constructor(element, groups, library) {
    this.modal = new Modal(element);
    this.library = library;
    this.titleElement = document.getElementById("externalAppTitle");
    // Each entry: { link, url, param, format }
    this.entries = [];

    const root = document.getElementById("externalAppList");
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      const section = document.createElement("section");
      section.className = "mb-3";

      if (group.heading) {
        const heading = document.createElement("h6");
        heading.className = "small text-body-secondary mb-1";
        heading.textContent = group.heading;
        section.appendChild(heading);
      }

      const container = document.createElement("div");
      container.className = group.featured
        ? "list-group"
        : "row row-cols-2 row-cols-sm-3 g-1";
      for (let j = 0; j < group.apps.length; j++) {
        const app = group.apps[j];
        const link = createAppLink(app, group.featured);
        link.addEventListener("click", () => this.modal.hide());
        if (group.featured) {
          container.appendChild(link);
        } else {
          const col = document.createElement("div");
          col.className = "col";
          col.appendChild(link);
          container.appendChild(col);
        }
        this.entries.push({
          link,
          url: app.url,
          param: group.param,
          format: group.format,
        });
      }
      section.appendChild(container);
      root.appendChild(section);
    }
  }

  // free-midi 互換: 常に ?c=&i=&title=（必要なら db=）を付ける。
  // alphatab / verovio / osmd だけは midi-library 非依存のため、
  // 加えて MusicXML の絶対 URL を &mxl= で渡す（サイトライセンスは c から取得可能）。
  // それ以外のアプリ（midi2audio・音ゲー等）はファイル URL を付けない。
  buildHref(entry, row) {
    const href = new URL(
      this.library.toExternalAppURL(entry.url, row, entry.param),
    );
    if (entry.format === "mxl") {
      let fileURL = new URL(
        `${this.library.midiDB}/${row.file}`,
        location.href,
      ).href;
      fileURL = toMXLURL(fileURL);
      // 受け側が期待する名前。未指定や旧 "url" は "mxl" に揃える。
      const param = (!entry.param || entry.param === "url")
        ? "mxl"
        : entry.param;
      href.searchParams.set(param, fileURL);
    }
    return href.href;
  }

  open(row) {
    let title = row.title ?? "";
    if (row.composer) title = `${row.composer} - ${title}`;
    this.titleElement.textContent = title;
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      entry.link.href = this.buildHref(entry, row);
    }
    this.modal.show();
  }
}

function setConfigurationEvents() {
  document.getElementById("configuration").addEventListener(
    "change",
    (event) => {
      const target = event.target;
      switch (target.name) {
        case "reverbType":
        case "chorusType":
          configuration[target.name] = Number(target.value);
          break;
        case "reverbAlgorithm":
          configuration[target.name] = target.value;
          break;
      }
    },
  );
}

function setSoundFontLibraryEvents() {
  document.getElementById("sampleSoundFont").addEventListener(
    "change",
    (event) => {
      midiPlayer.soundFontURL = "https://soundfonts.pages.dev/" +
        event.target.value;
    },
  );
}

class FreeMidiLibrary extends MidiLibrary {
  buildColumns() {
    const columns = super.buildColumns();
    const licenseIndex = columns.findIndex((column) => column.id === "license");
    columns.splice(licenseIndex + 1, 0, {
      id: "download",
      name: "Download",
      visible: true,
      searchPlaceholder: "Search download...",
      render: (row, td) => {
        const lang = document.documentElement.lang;
        const midiURL = `${this.midiDB}/${row.file}`;
        const id = row.file.split("/")[0];
        const redistribution = this.collections.get(id)?.redistribution;
        td.innerHTML = toDownload(midiURL, lang, redistribution);
      },
    });
    return columns;
  }
}

function toLink(url, text) {
  if (!url) return text;
  return `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
}

function toDownload(url, lang, redistribution) {
  if (redistribution != undefined) {
    switch (lang) {
      case "ja":
        return "HP からダウンロードしてください。";
      case "en":
      default:
        return "Download from the HP.";
    }
  } else {
    return toLink(url, "MIDI");
  }
}

class PlaybackController {
  constructor(midy, midiPlayer, midiDB, library) {
    this.midy = midy;
    this.midiPlayer = midiPlayer;
    this.midiDB = midiDB;
    this.library = library;
    this.currentRow = null;
    this.generation = 0;

    midy.addEventListener(
      "started",
      () => this.library.setPlayState("playing"),
    );
    midy.addEventListener(
      "resumed",
      () => this.library.setPlayState("playing"),
    );
    midy.addEventListener("paused", () => this.library.setPlayState("paused"));
    midy.addEventListener("stopped", () => this.handleStopped(this.generation));
    midy.addEventListener("ended", () => this.handleEnded(this.generation));
  }

  handleStopped(generation) {
    if (generation !== this.generation) return;
    this.library.setPlayState(null);
    this.currentRow = null;
    this.library.setActiveRow(null);
  }

  async handleEnded(generation) {
    if (generation !== this.generation) return;
    this.library.setPlayState(null);
    const nextRow = this.getNextRow();
    if (!nextRow) {
      this.currentRow = null;
      this.library.setActiveRow(null);
      return;
    }
    await this.play(nextRow);
  }

  getNextRow() {
    if (!this.currentRow) return null;
    const data = this.library.getDisplayData();
    const index = data.indexOf(this.currentRow);
    if (index === -1 || index + 1 >= data.length) return null;
    return data[index + 1];
  }

  async forceStop() {
    if (this.midy.isPaused) {
      const resuming = this.midiPlayer.handleResume();
      await this.midiPlayer.handleStop();
      await resuming;
    } else if (this.midy.isPlaying) {
      await this.midiPlayer.handleStop();
    }
  }

  async play(row) {
    const generation = ++this.generation;

    await this.forceStop();
    if (generation !== this.generation) return;

    this.currentRow = row;
    this.library.setActiveRow(row);

    const url = `${this.midiDB}/${row.file}`;
    let uint8Array;
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      uint8Array = new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      console.error(`Failed to load ${url}:`, error);
      if (generation === this.generation) {
        this.currentRow = null;
        this.library.setActiveRow(null);
      }
      return;
    }

    if (generation !== this.generation) return;
    await this.midiPlayer.loadMIDI(uint8Array);
    if (generation !== this.generation) return;

    this.library.setPlayState("playing");
    await this.midiPlayer.handlePlay();
  }
}

// iOS/Safari suspends (or "interrupts") the AudioContext when the tab goes
// to the background, and calling resume() from a non-user-gesture callback
// (like visibilitychange) is unreliable there. This sets up: (1) an
// automatic resume attempt on return-to-foreground, (2) a UI state sync so
// the player doesn't look "stuck" on playing while actually silent, and (3)
// a one-time tap-to-resume fallback for when the automatic resume is
// rejected by iOS.
function setBackgroundRecoveryEvents(audioContext, midy, midiPlayer, library) {
  let resumeOnGestureAttached = false;

  function attachResumeOnGesture() {
    if (resumeOnGestureAttached) return;
    resumeOnGestureAttached = true;
    const resumeOnce = async () => {
      document.removeEventListener("touchend", resumeOnce);
      document.removeEventListener("mousedown", resumeOnce);
      resumeOnGestureAttached = false;
      try {
        if (audioContext.state !== "running") await audioContext.resume();
      } catch (error) {
        console.error("Failed to resume AudioContext on gesture:", error);
      }
    };
    document.addEventListener("touchend", resumeOnce);
    document.addEventListener("mousedown", resumeOnce);
  }

  audioContext.addEventListener("statechange", () => {
    // "interrupted" is a Safari-only state (e.g. phone call, Siri, another
    // app taking the audio session) that behaves like "suspended" but is
    // not part of the standard AudioContextState type elsewhere.
    if (
      audioContext.state === "suspended" || audioContext.state === "interrupted"
    ) {
      if (midy.isPlaying && !midy.isPaused) {
        library.setPlayState("paused");
      }
    }
  });

  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    if (audioContext.state === "closed") {
      // Some iOS versions can hard-close the context after a long
      // background period; it can no longer be resumed.
      console.error(
        "AudioContext was closed while backgrounded; reload required.",
      );
      return;
    }
    if (audioContext.state === "running") return;
    try {
      await audioContext.resume();
    } catch (error) {
      console.error("Automatic AudioContext resume failed:", error);
    }
    if (audioContext.state !== "running") {
      // iOS rejected the gesture-less resume; wait for the next tap/click.
      attachResumeOnGesture();
    } else if (midy.isPlaying) {
      library.setPlayState("playing");
    }
  });
}

async function getSampleSoundFontList() {
  const root = document.getElementById("sampleSoundFont");
  const response = await fetch("https://soundfonts.pages.dev/list.json");
  const list = await response.json();
  let html = "";
  for (let i = 0; i < list.length; i++) {
    const soundFont = list[i];
    const checked = (soundFont.name === "GeneralUser_GS_v2.0.3")
      ? "checked"
      : "";
    const license = (soundFont.license.startsWith("http"))
      ? `<a href="${soundFont.license}">custom</a>`
      : soundFont.license;
    html += `
<div class="form-check">
  <label class="form-check-label">
    <input class="form-check-input" type="radio" name="sampleSoundFont" value="${soundFont.name}" ${checked}>
    ${soundFont.name} (${license})
  </label>
</div>
    `;
  }
  root.innerHTML = html;
}

function setFilterCenturyEvents(library) {
  const root = document.getElementById("centuries");
  if (!root) return;
  const radios = root.querySelectorAll("input[type='radio']");
  let checkedRadio = null;
  radios.forEach((radio) => {
    radio.addEventListener("click", () => {
      if (radio === checkedRadio) {
        radio.checked = false;
        checkedRadio = null;
        library.filterByCentury(null);
      } else {
        checkedRadio = radio;
        library.filterByCentury(Number(radio.value));
      }
      library.table?.resetColumnWidths();
    });
  });
}

function setFilterComposerEvents(library) {
  const root = document.getElementById("composers");
  if (!root) return;
  const radios = root.querySelectorAll("input[type='radio']");
  let checkedRadio = null;
  radios.forEach((radio) => {
    radio.addEventListener("click", () => {
      if (radio === checkedRadio) {
        radio.checked = false;
        checkedRadio = null;
        library.filterByComposer(null);
      } else {
        checkedRadio = radio;
        library.filterByComposer(radio.value);
      }
      library.table?.resetColumnWidths();
    });
  });
}

function setFilterInstrumentsEvents(library) {
  const radios = document.getElementById("filterInstruments")
    .querySelectorAll("input[type='radio']");
  let checkedRadio = null;
  radios.forEach((radio, i) => {
    radio.addEventListener("click", () => {
      if (radio === checkedRadio) {
        radio.checked = false;
        checkedRadio = null;
        library.filterByInstrumentNumbers([]);
      } else {
        checkedRadio = radio;
        library.filterByInstrumentNumbers(library.instrumentGroups[i].numbers);
      }
    });
  });
}

const configuration = {
  reverbAlgorithm: "Schroeder",
  reverbType: 4,
  chorusType: 1,
};
// const midiDB = "https://midi-db.pages.dev";
const midiDB = "/sheetmusic-db/mid";

const library = new FreeMidiLibrary({
  table: "table",
  pagination: "pagination",
  columns: "columns",
  collections: "collections",
  midiDB,
  showExternalApps: true,
  excludeNonRedistributable: true,
  externalAppLabel: getExternalAppLabel(),
});

await getSampleSoundFontList();

const audioContext = new AudioContext();
if (audioContext.state === "running") await audioContext.suspend();
const midy = new Midy(audioContext);
midy.cacheMode = "chunk";
const midiPlayer = new MIDIPlayer(midy);
midiPlayer.defaultLayout();
midiPlayer.applyTheme(getGlobalCSS(), {
  "midi-player-btn": "btn bg-light-subtle p-1",
  "midi-player-text": "p-1",
  "midi-player-range": "form-range",
});
document.getElementById("midi-player").appendChild(midiPlayer.root);

const playbackController = new PlaybackController(
  midy,
  midiPlayer,
  midiDB,
  library,
);
library.onSelect = (row) => playbackController.play(row);

const externalAppModal = new ExternalAppModal(
  document.getElementById("externalAppModal"),
  collectExternalAppGroups(),
  library,
);
library.onExternalApp = (row) => externalAppModal.open(row);

await library.load();

setFilterCenturyEvents(library);
setFilterComposerEvents(library);
setFilterInstrumentsEvents(library);
setConfigurationEvents();
setSoundFontLibraryEvents();
setBackgroundRecoveryEvents(audioContext, midy, midiPlayer, library);

new Modal(document.getElementById("soundfontModal"));

document.getElementById("toggleDarkMode").onclick = toggleDarkMode;
document.getElementById("lang").onchange = changeLang;
