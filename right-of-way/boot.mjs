// Right of Way opens on its main menu (menu.mjs). Any mode in the address
// (?play, ?sandbox, ?daily, ?watch, ?real=, ?saves or a #net= share link)
// goes straight into the game, so old links keep working.
import { wantsMenu } from "./days.mjs";
if (wantsMenu(location.search, location.hash)) {
  document.body.classList.add("at-menu");
  const { startMenu } = await import("./menu.mjs");
  startMenu();
} else {
  document.body.classList.add("playing");
  await import("./game.mjs");
}
