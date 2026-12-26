# ADR 0015: Live progress relay for game guides

- Status: Accepted
- Date: 2026-12-26

## Context

The game guide (`/game/:id/guide`) runs on the host's and operator's phones, and should open the stage and challenge
the game is on. The game runs in a browser on another machine, and the site is otherwise static: a build served by
`vite preview` (`start-static.sh`) on the home network, or GitHub Pages.

## Options considered

| Option                                         | Reaches other devices | Needs a server               | Verdict                     |
| ---------------------------------------------- | --------------------- | ---------------------------- | --------------------------- |
| `BroadcastChannel` or `localStorage` events    | no, one browser only  | no                           | doesn't reach the phones    |
| A hosted service (eg. a realtime database)     | yes, anywhere         | someone else's, with account | an account and a dependency |
| WebRTC between the browsers                    | yes                   | a signalling server anyway   | more code, same server      |
| A Vite middleware relay (POST in, SSE out)     | yes, on the LAN       | the one already serving      | **chosen**                  |
| Non-static hosting with its own server process | yes                   | a new one to deploy and run  | more than one game needs    |

## Decision

`scripts/progress-relay.ts` is a connect middleware, registered in both `configureServer` and `configurePreviewServer`.
The game posts its whole `GameProgressData` on each change to `api/<game>/progress`. Guides listen on the same path
with `EventSource`; the relay keeps the latest value in memory, so a late joiner catches up at once. `api/address`
gives the server's LAN address, for the Guide dialog's QR code. `start-static.sh` serves on the LAN (`--host`) unless
given `--private`.

## Consequences

- Live progress only works with the Vite server running: not on GitHub Pages. The guide still works there, unfollowed,
  and says it is disconnected.
- Anyone on the LAN can read the site and post progress. That's acceptable for a family game; the relay accepts only
  a game id of word characters, a JSON object, and at most 16 KB.
- Progress is lost when the server restarts, until the game's next change.
- This is the current best solution, not the preferred one: see "The game guide's progress relay" in
  `docs/outstanding-issues.md`.
