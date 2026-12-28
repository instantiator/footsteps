import { useCallback, useEffect, useState } from "react";

/** The size the pop-out opens at: tall and narrow, like the menu. */
const POPOUT_FEATURES = "popup,width=440,height=960";

/** How often to check whether the pop-out has been closed, as no event reliably says so. */
const CLOSED_POLL_MS = 1000;

/** The pop-out window while it's open, so questions asked from its menu show there rather than over the game. */
let openPopout: Window | undefined;

/** The window to ask a question in: the pop-out while it has the focus, else this one. */
export const askingWindow = (): Window =>
  openPopout && !openPopout.closed && openPopout.document.hasFocus() ? openPopout : window;

/** An open pop-out: its window, and the element the menu renders into. */
interface Popout {
  /** The pop-out window. */
  win: Window;
  /** Where the menu goes, in the pop-out's page. */
  root: HTMLElement;
}

/** Prepares a fresh pop-out page: its title, the app's font, and an empty root for the menu. */
const preparePage = (win: Window, title: string): HTMLElement => {
  const { document: page } = win;
  page.title = title;
  page.body.replaceChildren();
  page.body.style.margin = "0";
  page.body.style.background = "#ddd";
  const root = page.createElement("div");
  const font = getComputedStyle(document.documentElement).getPropertyValue("--app-font");
  root.style.setProperty("--app-font", font);
  root.style.fontFamily = "var(--app-font)";
  page.body.append(root);
  return root;
};

/** The HUD's pop-out: where the menu goes while it's popped out, and how to pop it out. */
interface PopoutControl {
  /** The element to render the menu into, while the pop-out is open. */
  root: HTMLElement | undefined;
  /** Opens the pop-out, or says the browser blocked it. */
  open: () => void;
}

/**
 * Opens the HUD's menu in a window of its own, for a games master on a second screen. The root is only given once the
 * window has opened; it's taken away when the window closes, and the window closes with the game.
 * @returns where to render the menu while it's popped out, and how to pop it out
 */
export function usePopout(title: string): PopoutControl {
  const [popout, setPopout] = useState<Popout>();
  const open = useCallback(() => {
    const win = window.open("", "operator-menu", POPOUT_FEATURES);
    if (!win) {
      window.alert("The browser blocked the menu's window. Allow pop-ups for this site to pop the menu out.");
      return;
    }
    setPopout({ win, root: preparePage(win, title) });
  }, [title]);

  useEffect(() => {
    if (!popout) return;
    const { win } = popout;
    openPopout = win;
    const closed = () => setPopout(undefined);
    const closeWithGame = () => win.close();
    win.addEventListener("pagehide", closed);
    window.addEventListener("pagehide", closeWithGame);
    const poll = setInterval(() => win.closed && closed(), CLOSED_POLL_MS);
    return () => {
      clearInterval(poll);
      win.removeEventListener("pagehide", closed);
      window.removeEventListener("pagehide", closeWithGame);
      openPopout = undefined;
      win.close();
    };
  }, [popout]);

  return { root: popout?.root, open };
}
