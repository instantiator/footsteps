import DOMPurify from "dompurify";
import { preloadVideos } from "../video/VideoElements";

/**
 * DOMPurify's own allowed URLs, plus `blob:`: the game's cached resources reach templates as blob URLs, which only this
 * page's own code can make.
 */
const ALLOWED_URI_REGEXP =
  /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;

/** Game content may come from a remote repository: strip script, event handlers and forms from the HTML. */
const SANITIZE_OPTIONS = { FORBID_TAGS: ["form"], ALLOWED_URI_REGEXP };
// Without a window (as the build prerenders pages) DOMPurify can't sanitise, and has no hooks to add
if (DOMPurify.isSupported) DOMPurify.addHook("afterSanitizeAttributes", preloadVideos);

/** A template's HTML, made safe to insert. */
export const sanitise = (html: string): string => DOMPurify.sanitize(html, SANITIZE_OPTIONS);
