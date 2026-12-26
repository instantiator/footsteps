import { useEffect } from "react";

/** Titles the browser tab, so each page can be told apart. A page's title often waits on its game's data. */
export const usePageTitle = (title: string) =>
  useEffect(() => {
    document.title = title;
  }, [title]);
