import type { GameId } from "../../entities/data/GameData";
import { getBaseURL } from "../../util/ObjectUtils";

/** Where the progress relay takes and streams a game's progress (see `scripts/progress-relay.ts`). */
export const progressUrl = (gameId: GameId): string => new URL(`api/${gameId}/progress`, getBaseURL()).toString();

/** Where the progress relay gives the server's addresses on the local network. */
export const addressUrl = (): string => new URL("api/address", getBaseURL()).toString();

/** The game guide's path within the site, eg. `game/unicornica/guide`. */
export const guidePath = (gameId: GameId): string => `game/${gameId}/guide`;
