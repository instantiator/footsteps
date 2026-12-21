import type { ReactNode } from "react";
import { Links, Meta, Outlet, Scripts, useRouteError } from "react-router";
import BatteryWarning from "./components/core/BatteryWarning";
import { useHydrated } from "./util/Hydrated";
import ErrorPage from "./components/core/ErrorPage";
import "./index.css";

/** The HTML document every page renders into. */
export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
        {/* Opened from the Home Screen, the game shows without the browser's bars: iPhones have no fullscreen */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        {/* Game content may be remote: no plugins, no <base> hijacking, no form submissions */}
        <meta httpEquiv="Content-Security-Policy" content="object-src 'none'; base-uri 'self'; form-action 'none'" />
        <title>footsteps</title>
        <link rel="icon" type="image/png" href={`${import.meta.env.BASE_URL}footprints-icon.png`} />
        <Meta />
        <Links />
      </head>
      {/* Browser extensions add attributes to <body> before React loads; this ignores only those, not its content */}
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/** The root route: renders whichever page the URL matched inside {@link Layout}, with the battery warning over it. */
export default function Root() {
  return (
    <>
      <BatteryWarning />
      <Outlet />
    </>
  );
}

/**
 * What shows when a page throws while rendering (eg. game data that fails), or a route isn't found. On GitHub Pages
 * an address with nothing at it gets the SPA fallback page (`404.html`), whose body is empty, so the error page shows
 * only once that has hydrated: rendering it straight away wouldn't match the HTML.
 */
export function ErrorBoundary() {
  const error = useRouteError();
  return useHydrated() ? <ErrorPage error={error} /> : null;
}
