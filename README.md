# Busted 99 — game engine (Stage 2)

Pure TypeScript rules engine for the 99 + BUS card game. No Firebase, React or DOM dependency
(only `crypto` for the production RNG), so it can run in a server, a worker or a browser.

    npm install && npm test && npm run typecheck

## Rule decisions where the spec was silent
- Queen never takes the counter below 0.
- King always counts as "reaching" 70 (7 penalties), even if the counter was already 70. Jack never penalises.
- BUS check happens at the start of a player's turn, after any penalty distribution is confirmed.
- No legal move includes an empty hand; if the deck can't support a BUS (<2 cards) the round restarts.
- BUS: one card is shown at the start; each guess draws the next card, which becomes the shown card.
  A failed guess restarts at phase 1 using the next cards. Deck empty mid-BUS → new round.
- Penalty totals persist across rounds.

## Not built yet
Firebase layer, UI, PWA, i18n, QR/lobby, Playwright e2e, reconnection, deployment docs.
