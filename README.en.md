# Small Xiangqi AI

[简体中文](README.md) | [English](README.en.md)

This is a small Xiangqi program that runs in the browser. The rules, the trained neural network, and alpha-beta search all run locally on the page. The page handles play and shows the thinking process. Match records are stored by a Cloudflare Worker.

Live sites:

- Cloudflare Worker (current main site): https://xiangqi-records.wordsvideo2025.workers.dev/
- GitHub Pages (still available): https://kayingai.github.io/xiangqi-ai/

Both addresses serve the same page and read and write the same match records.

## How to play

- Click one of your pieces. Blue dots mark legal destinations. Then click the destination.
- Files a–i run from left to right from Red's side. Ranks 0–9 run upward from Red's back rank.
- Difficulty is search depth 2, 3, or 4. The default is 3.
- The page supports Simplified Chinese, Traditional Chinese, and English.
- Drag the divider to resize the left and right panes. The right pane shows the thinking and action process step by step by default, and can switch to the traditional step list.

## Three modes

- **Human vs model**: you play the neural network.
- **Human vs function**: you play the hand-written evaluation function. That function scores a position by material and piece placement, then search chooses the move.
- **Model vs function**: the neural network and the hand-written evaluation play automatically, and they alternate who plays Red. You can start a game manually. While the page stays open, a game starts automatically if nobody starts one manually within 30 minutes. The timer does not continue after the page is closed.

A model-vs-function game can be replayed one move at a time, and one game can be exported.

## Match records

When a model-vs-function game ends, the record is saved to Cloudflare KV. Opening the page in another browser still shows the saved records. If Cloudflare cannot be reached, the record stays in the current browser and is uploaded after the connection returns.

Each saved record stores the model version and the formula version from that game. Each version is the first 12 hexadecimal characters of a SHA-256 hash of the actual contents:

- Model version: `nn-7d672d627993`, computed from the loaded weights.
- Formula version: `fn-6598a215c264`, computed from the hand-written piece values, position tables, and evaluation code.

Each record and the replay panel have an export button. The downloaded JSON includes the moves, result, times, sides, how the game was started, and both versions.

The records API is on the same Worker as the site:

- `GET /records` lists records, up to 200 games.
- `GET /records/:id` reads one game.
- `POST /records` saves one game. Each record can be at most 64 KB, and the cloud keeps at most 1000 records.

On the Worker address, the page reads and writes records on the same origin. The GitHub Pages site calls this Worker from another origin.

There is no login. Everyone who opens the page sees the same records. Anyone who knows the API address can submit a correctly shaped record, but cannot change or delete existing records.

## Model and formula

The neural network has one hidden layer of 64 units. It imitates the hand-written material and piece-square score. It does not output a move by itself. Alpha-beta search chooses the move. Its playing strength is limited.

"Formula" means this hand-written evaluation. It does not mean the neural network has been compressed into a short formula.

## Deployment

The site and the match records are both served by the Worker `xiangqi-records`.

- Worker code: `cloudflare-records/worker.js`
- Static files: `cloudflare-records/public/`
- KV binding: `RECORDS`, namespace `xiangqi-match-records`
- `wrangler.jsonc` at the repository root is used when deploying from the repository root
- `cloudflare-records/wrangler.jsonc` is used when deploying manually from that directory

This Worker is connected to the GitHub repository `kayingai/xiangqi-ai`. On a push to `main`, Cloudflare runs `pnpm run build` at the repository root, then `npx wrangler deploy`.

`pnpm run build` copies the site files from the repository root into `cloudflare-records/public/`, so site changes only need to be made in the root files.

You can also deploy manually from the repository root:

```bash
pnpm run build
npx wrangler deploy
```

A manual deploy needs a Cloudflare API token with permission to deploy. Do not put that token in the frontend code.

## Open locally

You can also open `index.html` directly to play. The weights are embedded in `model-data.js`, so the model loads from `file://`. When opened locally, the page still tries to save match records to Cloudflare, and keeps them in the current browser if Cloudflare cannot be reached.

Or start a static server:

```bash
python3 -m http.server 8000
```

Then open http://127.0.0.1:8000/ .

## Files

- `index.html`, `style.css`, `app.js`: page, styles, and game flow
- `xiangqi.js`: rules
- `engine.js`: neural evaluation, hand-written evaluation, and search
- `i18n.js`: Simplified Chinese, Traditional Chinese, and English
- `model-data.js`, `model.json`: the same weights
- `cloudflare-records/`: Worker, deploy configuration, and the static file copy

## Limits

- Competition rules for perpetual check or perpetual chase are not implemented. A position that appears for the third time is treated as a draw, and so is a game longer than 300 moves.
- Search runs on the page's main thread. At higher depth, some positions can briefly make the page unresponsive.
- The 30-minute automatic start only counts while the page is open.
- Cloudflare KV lists are eventually consistent, so another browser may briefly see a slightly older record list.
