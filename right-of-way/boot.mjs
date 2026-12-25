// Right of Way opens on its main menu (menu.mjs). Any mode in the address
// (?play, ?sandbox, ?daily, ?watch, ?real=, ?saves or a #net= share link)
// goes straight into the game, so old links keep working. ?area=<id> plays a
// map a player drew (menu.mjs Draw): its area.json loads first (area.mjs).
import { wantsMenu } from "./days.mjs";
if (wantsMenu(location.search, location.hash)) {
  document.body.classList.add("at-menu");
  const { startMenu } = await import("./menu.mjs");
  startMenu();
} else {
  document.body.classList.add("playing");
  const id = new URLSearchParams(location.search).get("area");
  let ready = true;
  if (id) {
    try {
      if (!/^[a-z0-9]{6,32}$/.test(id)) throw Error("bad id");
      const res = await fetch("/api/right-of-way/area-file/" + id + "/area.json");
      if (res.ok) globalThis.__rowArea = await res.json();
      else {
        // Drawn inside a rail region: cut from its tiles here (cut.mjs), no build.
        const st = await (await fetch("/api/right-of-way/areas?id=" + id)).json();
        if (!st.cut) throw Error(res.status);
        document.getElementById("notice").textContent = "Loading " + (st.name || "your map") + "…";
        const { cutArea } = await import("./cut.mjs");
        const made = await cutArea(st, id);
        if (!made) {
          // It reaches past the region after all: build it the usual way.
          await fetch("/api/right-of-way/areas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ring: st.ring, name: st.name, anchors: st.anchors, build: true }) });
          location.replace("./?draw=" + id);
          await new Promise(() => {});
        }
        globalThis.__rowArea = made.area;
        globalThis.__rowFiles = new Map(Object.entries(made.files));
      }
      await import("./area.mjs");
      const name = globalThis.__rowArea.name;
      document.getElementById("where").textContent = name;
      document.getElementById("notice").textContent = "Loading " + name + " streets, buildings & commutes…";
      document.getElementById("center").title = "Return to " + (globalThis.__rowArea.region.towns[0]?.[0] || name);
      // A big map takes a while: a scene and light lines until the game shows.
      const { art, rotate } = await import("./loading.mjs");
      const cover = document.createElement("div");
      cover.id = "aload";
      cover.setAttribute("role", "status");
      cover.innerHTML = art() + "<b></b><p></p>";
      cover.querySelector("b").textContent = name;
      document.body.append(cover);
      const stop = rotate(cover.querySelector("p")),
        notice = document.getElementById("notice");
      const done = () => {
        stop();
        cover.classList.add("gone");
        setTimeout(() => cover.remove(), 600);
      };
      new MutationObserver((_, o) => notice.hidden && (o.disconnect(), done())).observe(notice, { attributes: true, attributeFilter: ["hidden"] });
      setTimeout(done, 240000); // never cover a map that failed to load for good
    } catch {
      ready = false;
      const n = document.getElementById("notice");
      n.innerHTML = 'This map isn\u2019t ready. <a href="./?draw=' + encodeURIComponent(id) + '">See how it\u2019s going</a>';
      n.hidden = false;
    }
  }
  if (ready) await import("./game.mjs");
}
