// The saves panel: three slots (save, load, delete) and the rolling automatic
// backups (load). Also the crash check: when the last visit left its boot
// mark behind (a tab crash), the panel opens before the save is read, so a
// broken game can be rolled back before it loads.
// Everything stays in this browser (see saves.mjs).
import {
  ago,
  backup,
  crashed,
  download,
  makeRoom,
  writeLive,
  fit,
  fold,
  guard as keepBefore,
  list,
  read,
  remove,
  saveSlot,
  slotCount,
} from "./saves.mjs";

const svg = (d) =>
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
// Floppy disk (save), arrow back round (load), waste bin (delete).
export const disk = "M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7";
const back = "M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5";
const bin = "M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3";
const why = { edit: "before an edit", load: "before a load", takeover: "before the computer took over", new: "before a new city", auto: "", open: "" };
// Backups while playing: one a minute in, then every 3 minutes if changed.
const first = 60 * 1000,
  every = 3 * 60 * 1000;

export function createSaves({ store, mode, key, notify, when, money, confirm = globalThis.confirm }) {
  let dialog, getJson, onLoad, recovering = null, lastAuto = 0, lastGuard = 0;
  const $ = (id) => document.getElementById(id);

  function row(e, n) {
    const id = n ? "s" + n : e.id;
    const meta = e
      ? '<span class="meta"><b>' +
        when(e.month) +
        "</b> · " +
        e.lines +
        (e.lines === 1 ? " line" : " lines") +
        (money ? " · " + money(e.cash) : "") +
        "<small>" +
        [ago(e.at), why[e.why]].filter(Boolean).join(" · ") +
        "</small></span>"
      : '<span class="meta none">Empty</span>';
    const b = (act, d, title, off) =>
      '<button data-act="' +
      act +
      '" data-id="' +
      id +
      '" title="' +
      title +
      '" aria-label="' +
      title +
      '"' +
      (off ? " disabled" : "") +
      ">" +
      svg(d) +
      "</button>";
    return (
      '<li class="save-row">' +
      (n ? '<i class="slot-n">' + n + "</i>" : '<i class="slot-n auto">' + svg(back) + "</i>") +
      meta +
      (n && !recovering ? b("save", disk, "Save here") : "") +
      (e ? b("load", back, "Load") : "") +
      (e && !recovering ? b("delete", bin, "Delete") : "") +
      "</li>"
    );
  }
  function render() {
    const l = list(store, mode);
    dialog.innerHTML =
      '<button class="saves-x" data-act="close" aria-label="Close">×</button>' +
      (recovering
        ? '<p class="saves-lead">Right of Way closed unexpectedly last time. Load a backup, or keep going.</p>'
        : "") +
      '<ul class="saves-list">' +
      // After a crash only the filled slots are worth showing.
      l.slots
        .map((e, i) => (e || !recovering ? row(e, i + 1) : ""))
        .join("") +
      "</ul>" +
      (l.backups.length
        ? '<h4 class="saves-sub">Auto backups</h4><ul class="saves-list">' +
          l.backups.map((e) => row(e)).join("") +
          "</ul>"
        : "") +
      (recovering
        ? '<button class="primary saves-go" data-act="close">Keep going</button>'
        : '<div class="saves-files"><button data-act="file-save">Save to a file</button><button data-act="file-open">Open a file</button></div>');
  }
  async function act(name, id) {
    if (name === "close") return dialog.close();
    if (name === "file-save") return download(getJson(), "right-of-way-" + mode + ".json");
    if (name === "file-open") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.onchange = async () => {
        try {
          const json = await input.files[0].text(),
            v = JSON.parse(json);
          if (!v || !Array.isArray(v.lines)) throw new Error("not a city");
          if (!confirm("Load this city? Your game now is kept as a backup.")) return;
          try {
            await backup(store, mode, getJson(), "load");
          } catch {}
          if ((await writeLive(store, key, json)) === "none") return notify("This device has no room to open it.");
          onLoad();
        } catch {
          notify("That file isn't a Right of Way city.");
        }
      };
      input.click();
      return;
    }
    const n = id[0] === "s" ? +id.slice(1) : 0,
      filled = n && list(store, mode).slots[n - 1];
    if (name === "save") {
      if (filled && !confirm("Replace slot " + n + "?")) return;
      const json = getJson();
      try {
        await saveSlot(store, mode, n, json);
        notify("Saved to slot " + n);
      } catch {
        // Saving never fails: make room (old backups, other games deflated)
        // and try again; with no room at all, the game comes as a file.
        try {
          await makeRoom(store, key);
          await saveSlot(store, mode, n, json);
          notify("Saved to slot " + n);
        } catch {
          download(json, "right-of-way-slot-" + n + ".json");
          notify("This device is out of room, so slot " + n + " was saved as a file. Open it here with Open a file.");
        }
      }
    } else if (name === "delete") {
      if (!confirm(n ? "Delete slot " + n + "?" : "Delete this backup?")) return;
      remove(store, mode, id);
    } else if (name === "load") {
      let json;
      try {
        json = await read(store, mode, id);
      } catch {
        notify("That save could not be read.");
        remove(store, mode, id);
        return render();
      }
      if (!recovering) {
        if (!confirm("Load this save? Your game now is kept as a backup.")) return;
        try {
          await backup(store, mode, getJson(), "load");
        } catch {}
      }
      try {
        fit(store, key, json);
      } catch {
        if ((await writeLive(store, key, json)) === "none") return notify("This device has no room to open it.");
      }
      if (recovering) {
        recovering = "loaded";
        return dialog.close();
      }
      onLoad();
      return;
    }
    render();
  }
  function build() {
    if (dialog) return;
    dialog = document.createElement("dialog");
    dialog.id = "saves";
    dialog.setAttribute("aria-label", "Saves");
    document.body.append(dialog);
    dialog.addEventListener("click", (e) => {
      const t = e.target.closest("[data-act]");
      if (t && !t.disabled) act(t.dataset.act, t.dataset.id);
    });
  }

  // Before the save is read: fold in a copy left by a crash mid-edit, and if
  // the last visit crashed, offer the backups. Resolves once a choice is made.
  async function boot() {
    try {
      await fold(store, mode);
    } catch {}
    const l = list(store, mode);
    if (!crashed(store, key) || !(l.backups.length || l.slots.some(Boolean))) return null;
    build();
    recovering = true;
    render();
    dialog.showModal();
    await new Promise((r) => dialog.addEventListener("close", r, { once: true }));
    const done = recovering === "loaded" ? "loaded" : "kept";
    recovering = null;
    return done;
  }
  // Once the game runs: timed backups. The panel is built when first opened.
  function start(opts) {
    ({ getJson, onLoad } = opts);
    lastAuto = Date.now() - every + first;
    setInterval(() => {
      if (document.hidden || Date.now() - lastAuto < every) return;
      lastAuto = Date.now();
      backup(store, mode, getJson(), "auto").catch(() => {});
    }, 15 * 1000);
  }
  function open() {
    build();
    render();
    dialog.showModal();
  }
  // Just before a risky edit (removing a stop, retiring a line, deleting a
  // station, editing a line): keep the game as it is, at most once a minute.
  function guard() {
    if (!getJson || Date.now() - lastGuard < 60 * 1000) return;
    lastGuard = Date.now();
    if (keepBefore(store, mode, getJson())) fold(store, mode).catch(() => {});
  }
  return { boot, start, open, guard, slots: slotCount };
}
