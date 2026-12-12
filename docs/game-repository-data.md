# Game repository data

A game repository is a JSON file listing one or more games. Its type is `GameRepository` (`src/entities/GameRepository.ts`) and its schema is `public/schemas/game-repository-schema.json`. Check a repository with `./validate-repository.sh path/to/repository.json`. It validates the schema, then follows each game: that its file exists and matches the game schema, that its resource files, templates and resource names can load, that its stage links name real stages, and that its rules compile.

Each entry in `games` is either a **reference** to the game's own JSON file, or the game written out **inline**:

```json
{
  "$schema": "./schemas/game-repository-schema.json",
  "games": {
    "magic-trifle": { "type": "relative", "target": "games/magic-trifle.json" },
    "shared-game": { "type": "url", "target": "https://example.org/games/shared-game.json" },
    "inline-game": { "title": "Inline game", "description": "…", "scenes": [], "stages": [], "gameContainerStyle": {} }
  }
}
```

| Field   | Meaning                                                                                                                                                                                             |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `games` | `GameId` → a reference or a `GameData`. The key is the game's id in its URLs: `/game/<id>` for the landing page and `/game/<id>/play` to play. Each game is described in [Game data](game-data.md). |

A reference (`GameReference`) has a `type` and a `target`, the same shape as a [resource](game-data.md#resources):

| `type`     | `target`                                                                |
| ---------- | ----------------------------------------------------------------------- |
| `relative` | A path to the game's file, from the directory the repository file is in |
| `url`      | The game file's absolute URL                                            |

A game file holds one `GameData`. It may start with `"$schema": "../schemas/game-data-schema.json"`, so an editor checks it as you type. Check one game on its own with `./validate-game.sh path/to/game.json`.

`public/game-repository.json` is the site's own repository. It references one file per game, `public/games/<id>.json`. To add a game, add its file and a reference to it. Every game in the repository is prerendered at `/game/<id>`, `/game/<id>/play`, and `/game/<id>/json`. The routes come from the repository's keys, so a game's file is only read when the page loads.

## Loading

`GameRepositoryProvider` fetches the repository, then every referenced game, all at once. It provides a `LoadedGameRepository`, holding each game that loaded, the directory its `relative` paths resolve against (`gameBases`), and why any referenced game failed (`gameErrors`). A game whose file is missing, isn't JSON, or answers with an error is left out, and the other games still load. The home page lists it as "Couldn't load `<id>`", and its own pages say why. A repository being loaded is `LOADING_REPOSITORY`. If the repository file itself fails, nothing loads: the result is `FAILED_REPOSITORY` plus `error`.

## Sources

`GameRepositoryProvider` (`src/providers/GameRepositoryProvider.tsx`) loads a repository from a `GameSource` (`src/entities/GameSource.ts`):

| `type`             | Field        | Loaded from                                                    |
| ------------------ | ------------ | -------------------------------------------------------------- |
| `LocalRepository`  | `path`       | `path` under this site's base URL, e.g. `game-repository.json` |
| `RemoteRepository` | `src: URL`   | That URL                                                       |
| `RawRepository`    | `repository` | Nothing: the `GameRepository` object is used as given          |

The app's pages all use the local repository. Remote and raw sources exist for loading games from elsewhere and for tests.

## Relative paths

Games refer to templates and resources by path ([Resources](game-data.md#resources), [Templating](game-data.md#templating)). A `relative` path resolves against the directory of the JSON file the game is in, by `resolveRelativeURL` in `src/util/ObjectUtils.ts`. A `local` path always resolves against this site.

| The game is                            | `relative` resolves against                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| In its own file (a reference)          | That file's directory: `rules-demo/reset.html` beside `games/rules-demo.json` |
| Inline in a local or remote repository | The repository file's directory                                               |
| Inline in a raw repository             | Nothing: loading the game fails                                               |

| Source             | `local` paths                 |
| ------------------ | ----------------------------- |
| `LocalRepository`  | Allowed                       |
| `RemoteRepository` | Resources only, not templates |
| `RawRepository`    | Resources only, not templates |

So a game can ship its templates and media beside its own file and use `relative` paths for them, wherever its file is hosted. A raw repository can hold `url` references, but not `relative` ones, as it has no location of its own.
