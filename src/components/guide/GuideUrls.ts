import type { GameId } from "../../entities/data/GameData";
import { getBaseURL } from "../../util/ObjectUtils";

/** Where the progress relay takes and streams a game's progress (see `scripts/progress-relay.ts`). */
export const progressUrl = (gameId: GameId): string => new URL(`api/${gameId}/progress`, getBaseURL()).toString();
