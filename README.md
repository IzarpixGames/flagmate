<p align="center"><img src="web/img/icon-512.png" alt="Flagmate" width="160"></p>

<h1 align="center">Flagmate</h1>

<p align="center"><b>Chess for 2 to 10 players on one big board. Steal the flag, bring it home.</b></p>

<p align="center"><a href="https://flagmate.nicoferretti-2.workers.dev"><b>Play it in the browser</b></a></p>

<p align="center"><img src="docs/menu.jpg" alt="The main menu: two chess armies facing each other, with a golden flag on the horizon" width="860"></p>

The pieces move and capture the way you already know. The goal is different: there is a flag in the middle of the board, and everybody wants it.

The game itself is in Italian.

## How to win

Walk any piece onto the flag, then carry it back to your own base. The first to bring home three flags wins (you can also play to one, two or five).

![A ten-player game, seen from a computer](docs/board.jpg)

- **Carrying the flag slows you down**: three squares per move at most. Capture the carrier and the flag is yours.
- **There is no checkmate.** Kings get captured. Each one starts with a shield that saves it once. Taking a king is worth a flag, and its army turns grey and stops moving.
- **Queens, rooks and bishops** reach seven squares, as on a normal chessboard. Rocks block the way.
- **Pawns** step in any of the four directions and capture diagonally. They become queens on the far edge.

## Power squares

| Square | What it does |
|---|---|
| **Promotion** | The piece goes up one rank: pawn, knight, bishop, rook, queen |
| **Shield** | Cancels the next capture. The attacker stays put and loses the turn |
| **Leap** | The piece also learns the knight's jump |
| **Turbo** | Move again, right now |

Used squares come back somewhere else after a while.

## On your phone

<p align="center"><img src="docs/phone.jpg" alt="Menu, room and board on a phone" width="860"></p>

- **With friends**: create a room, send the link, and everyone plays from their own phone. Bots fill the empty seats, and cover for anyone who drops out or runs out of time.
- **On one device**: against the bots, or passing the phone around.
- **On the Home Screen**: open the link in Safari, then Share, then *Add to Home Screen*. The game updates itself, so the icon never has to be removed and added again.

## How it works

No framework and no build step for the page. One Cloudflare Worker serves the files, and each room is a Durable Object that owns the game: phones send intentions, the server checks them against the same rules engine the browser uses.

| File | |
|---|---|
| `web/engine.js` | Rules, move generation and bots. Runs in the browser, in the Worker and in Node |
| `web/board.js`, `web/art.js`, `web/scene.js` | Board, pieces and menu scene, all drawn on canvas |
| `web/sound.js` | Sound effects, synthesised on the spot |
| `web/net.js`, `src/worker.js` | Online rooms |
| `web/update.js` | Self-updating: the page compares its version with the server's and reloads at a quiet moment |

```sh
npm install
npm run dev          # http://localhost:8787
npm test             # hundreds of simulated games, from 2 to 10 players
npm run test:online  # a full online game, with npm run dev running
npm run deploy
```

## Licence

MIT. An [Izarpix Games](https://github.com/IzarpixGames) game.
