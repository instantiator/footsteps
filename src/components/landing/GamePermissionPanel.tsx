import { useState } from "react";
import {
  gamePermissionLabel,
  type GamePermissionId,
  type GamePermissionState,
} from "../core/logic/GamePermissionUtils";

/** Props for {@link GamePermissionPanel}. */
interface GamePermissionPanelProps {
  /** The permissions the game can use. */
  permissions: GamePermissionId[];
  /** Each permission's last known browser state, once checked. */
  states: Partial<Record<GamePermissionId, GamePermissionState>>;
  /** The permission currently being requested, if any. */
  granting: GamePermissionId | null;
  /** Requests a permission from the browser. */
  onGrant: (id: GamePermissionId) => void;
}

/**
 * Whether the panel is open: it opens when a permission is found ungranted, and folds up once all are granted. The
 * player can open or fold it themselves in between.
 */
const usePanelOpen = (permissions: GamePermissionId[], states: GamePermissionPanelProps["states"]) => {
  const unmet = permissions.some((id) => states[id] !== undefined && states[id] !== "granted");
  const allGranted = permissions.every((id) => states[id] === "granted");
  const [open, setOpen] = useState(unmet);
  const [seen, setSeen] = useState({ unmet, allGranted });
  if (seen.unmet !== unmet || seen.allGranted !== allGranted) {
    setSeen({ unmet, allGranted });
    if (unmet) setOpen(true);
    if (allGranted) setOpen(false);
  }
  return [open, setOpen] as const;
};

/**
 * The landing page's permissions panel, if the game uses any: each permission, its state, and a way to grant it. It
 * folds up when there is nothing to grant.
 */
export default function GamePermissionPanel({ permissions, states, granting, onGrant }: GamePermissionPanelProps) {
  const [open, setOpen] = usePanelOpen(permissions, states);
  if (permissions.length === 0) return null;

  return (
    <details
      className="game-panel game-landing-panel game-landing-fold"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <h2>Permissions</h2>
      </summary>
      <ul className="game-permission-list">
        {permissions.map((id) => {
          const state = states[id];
          const label = gamePermissionLabel(id);
          return (
            <li key={id}>
              <span>{label}</span>
              {state === "granted" ? (
                <span className="game-permission-granted">
                  <span aria-hidden="true">✓</span>
                  <span className="game-permission-granted-text">Granted</span>
                </span>
              ) : state === undefined ? (
                <span className="game-permission-status">Checking…</span>
              ) : (
                <>
                  <span className="game-permission-status">Not granted</span>
                  <button
                    type="button"
                    aria-label={`Grant ${label.toLowerCase()}`}
                    onClick={() => onGrant(id)}
                    disabled={granting === id}
                  >
                    {granting === id ? "Requesting…" : "Grant"}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
