import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { useHydrated } from "../../util/Hydrated";
import "./Tabs.css";

/** One tab: its id, the label on it, and what it shows. */
export interface Tab {
  /** Its URL hash, without the `#`, when the tabs keep the choice there. */
  id: string;
  /** What the tab says. */
  label: string;
  /** What the panel shows while it's chosen. */
  content: ReactNode;
}

/** The tabs, and how they behave. */
interface TabsProps {
  /** The tabs, in order. */
  tabs: Tab[];
  /** A class for the whole tab set. */
  className?: string;
  /** Whether the chosen tab is kept in the URL hash (the default). */
  useHash?: boolean;
  /** Whether every panel stays rendered, hidden while not chosen, so its state survives a switch. */
  keepMounted?: boolean;
}

/** How each key moves the choice, from the current tab's index among `count`. */
const KEY_MOVES: Record<string, (index: number, count: number) => number> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
};

/**
 * An accessible tab set: a row of tabs over one panel. By default the chosen tab is kept in the URL hash, replaced
 * rather than pushed, so a reload or a shared link opens it without filling the history; no hash, or an unknown one,
 * chooses the first tab. Without `useHash` the choice is only remembered while the tabs are shown. With `keepMounted`
 * every panel stays rendered, the others hidden, so what's typed in one survives a switch. The arrow keys, Home and End
 * move between the tabs, and only the chosen one is in the Tab order.
 */
export default function Tabs({ tabs, className, useHash = true, keepMounted = false }: TabsProps) {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState(0);
  const id = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  // A prerendered page has no hash, so the hash's tab is chosen only once the page has hydrated
  const hydrated = useHydrated();
  const hashIndex = hydrated ? tabs.findIndex((tab) => `#${tab.id}` === hash) : -1;
  const index = useHash ? Math.max(0, hashIndex) : chosen;
  const choose = (next: number) =>
    useHash ? navigate({ hash: tabs[next].id }, { replace: true, preventScrollReset: true }) : setChosen(next);
  const onKeyDown = (event: KeyboardEvent) => {
    const move = KEY_MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    const next = move(index, tabs.length);
    choose(next);
    buttons.current[next]?.focus();
  };

  return (
    <div className={className}>
      <div role="tablist" className="tabs-list">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(button) => {
              buttons.current[i] = button;
            }}
            type="button"
            role="tab"
            id={`${id}-${tab.id}`}
            aria-selected={i === index}
            aria-controls={`${id}-panel-${tab.id}`}
            tabIndex={i === index ? 0 : -1}
            className="tabs-tab"
            onClick={() => choose(i)}
            onKeyDown={onKeyDown}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map(
        (tab, i) =>
          (keepMounted || i === index) && (
            <div
              key={tab.id}
              role="tabpanel"
              id={`${id}-panel-${tab.id}`}
              aria-labelledby={`${id}-${tab.id}`}
              hidden={i !== index}
              className="tabs-panel"
            >
              {tab.content}
            </div>
          ),
      )}
    </div>
  );
}
