import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { hudControlStyle, hudSelectStyle } from "./HudStyles";

/** One choice in a {@link HudListbox}. */
export interface HudListboxOption {
  /** Identifies it. */
  value: string;
  /** Its name for screen readers, and for the button once chosen. */
  label: string;
  /** What its row shows: cells laid out in the list's columns. */
  cells: ReactNode;
}

/** Props for {@link HudListbox}. */
export interface HudListboxProps {
  /** Names the list for screen readers. */
  label: string;
  /** Shown on the button when nothing is chosen. */
  placeholder: string;
  /** The choices, with "separator" for a break between groups. */
  items: (HudListboxOption | "separator")[];
  /** A row of column headings, in the same columns as the options. */
  header?: ReactNode;
  /** The grid columns each row lays its cells out in, eg. `auto 1fr`. */
  columns: string;
  /** The chosen value. */
  value: string | undefined;
  /** Called with the value chosen. */
  onChange: (value: string) => void;
}

/** The list, shown in the menu below the button, so it can't be cut off by the pop-out's edges. */
const listStyle: CSSProperties = {
  ...hudControlStyle,
  display: "grid",
  margin: 0,
  padding: 4,
  listStyle: "none",
  border: "1px solid #888",
  borderRadius: 4,
  background: "#fff",
  color: "#111",
};

/** A row sharing the list's columns, so the cells of every row line up. */
const rowStyle = (active: boolean): CSSProperties => ({
  gridColumn: "1 / -1",
  display: "grid",
  gridTemplateColumns: "subgrid",
  alignItems: "center",
  columnGap: 4,
  padding: "3px 4px",
  borderRadius: 3,
  cursor: "pointer",
  background: active ? "#cde" : undefined,
});

/** The column headings: smaller, bold and shaded, so they read as a heading rather than a choice. */
const headerStyle: CSSProperties = {
  ...rowStyle(false),
  cursor: "default",
  color: "#444",
  background: "#e2e2e2",
  fontSize: "0.8em",
  fontWeight: "bold",
  marginBottom: 2,
};

const separatorStyle: CSSProperties = { gridColumn: "1 / -1", border: 0, borderTop: "1px solid #aaa", margin: "4px 0" };

/** The value the arrow keys, Home or End move to from `active`, skipping separators. */
const moveFrom = (options: HudListboxOption[], active: number, key: string): number | undefined => {
  const last = options.length - 1;
  const moves: Record<string, number> = {
    ArrowDown: Math.min(active + 1, last),
    ArrowUp: Math.max(active - 1, 0),
    Home: 0,
    End: last,
  };
  return moves[key];
};

/**
 * Closes the list on a pointer down outside `root`, listening on its own document so it works in the pop-out. The
 * event's path is checked rather than its target, which in another window isn't one of this window's `Node`s.
 */
function useCloseOutside(open: boolean, root: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const doc = root.current?.ownerDocument;
    if (!open || !doc) return;
    const onPointerDown = (event: PointerEvent) => {
      if (root.current && !event.composedPath().includes(root.current)) close();
    };
    doc.addEventListener("pointerdown", onPointerDown);
    return () => doc.removeEventListener("pointerdown", onPointerDown);
  }, [open, root, close]);
}

/** Props for the open list of a {@link HudListbox}. */
interface ListProps extends Pick<HudListboxProps, "label" | "items" | "header" | "columns" | "value"> {
  /** Prefixes the options' ids. */
  id: string;
  /** The choices, without separators. */
  options: HudListboxOption[];
  /** The option the keys are on. */
  active: number;
  /** Moves the keys to an option. */
  setActive: (index: number) => void;
  /** Chooses an option, and closes the list. */
  choose: (option: HudListboxOption | undefined) => void;
  /** Closes the list without choosing. */
  close: () => void;
}

/** The open list: focused, so the keys move through it at once. */
function List({ id, label, items, header, columns, value, options, active, setActive, choose, close }: ListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => listRef.current?.focus(), []);
  const onKeyDown = (event: KeyboardEvent) => {
    const next = moveFrom(options, active, event.key);
    if (next !== undefined) setActive(next);
    else if (event.key === "Enter" || event.key === " ") choose(options[active]);
    else if (event.key === "Escape") close();
    else return;
    event.preventDefault();
  };
  // Found by the event's path, not instanceof: in the pop-out the rows belong to another window
  const onClick = (event: MouseEvent) => {
    const rows = [...(listRef.current?.querySelectorAll('[role="option"]') ?? [])];
    const row = rows.findIndex((r) => event.nativeEvent.composedPath().includes(r));
    if (row >= 0) choose(options[row]);
  };
  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={label}
      tabIndex={-1}
      aria-activedescendant={`${id}-${active}`}
      style={{ ...listStyle, gridTemplateColumns: columns }}
      onKeyDown={onKeyDown}
      onClick={onClick}
    >
      {header && (
        <div aria-hidden="true" style={headerStyle}>
          {header}
        </div>
      )}
      {items.map((item, i) => {
        if (item === "separator") return <hr key={`separator-${i}`} style={separatorStyle} />;
        const index = options.indexOf(item);
        return (
          <div
            key={item.value}
            id={`${id}-${index}`}
            role="option"
            aria-selected={item.value === value}
            aria-label={item.label}
            style={rowStyle(index === active)}
            onPointerEnter={() => setActive(index)}
          >
            {item.cells}
          </div>
        );
      })}
    </div>
  );
}

/**
 * A dropdown whose rows lay out in shared columns, unlike a native select: for symbols that must line up whatever the
 * font. It opens inline below its button. Arrow keys, Home and End move, Enter or Space choose, Escape or a click
 * outside close it.
 */
export default function HudListbox(props: HudListboxProps) {
  const { label, placeholder, items, value, onChange } = props;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useCloseOutside(open, rootRef, close);
  const options = items.filter((item): item is HudListboxOption => item !== "separator");
  const chosen = options.find((option) => option.value === value);
  const toggle = () => {
    setActive(Math.max(0, options.indexOf(chosen ?? options[0])));
    setOpen(!open);
  };
  const choose = (option: HudListboxOption | undefined) => {
    if (option) onChange(option.value);
    close();
  };
  return (
    <div ref={rootRef} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${chosen?.label ?? placeholder}`}
        style={{ ...hudSelectStyle, textAlign: "left" }}
        disabled={options.length === 0}
        onClick={toggle}
      >
        {chosen?.label ?? placeholder}
      </button>
      {open && <List {...props} {...{ id, options, active, setActive, choose, close }} />}
    </div>
  );
}
