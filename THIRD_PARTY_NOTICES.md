# Third-party notices

Offline Chess is built on the following third-party work. The notices below cover components and assets that are
bundled into the app or shipped with its source. Version numbers are those used by this repository at the time of
writing.

## Stockfish.js / Stockfish (engine)

Files bundled in this repository:

- `public/engine/stockfish-19-lite-single.js` (28,360 bytes)
- `public/engine/stockfish-19-lite-single.wasm` (1,845,971 bytes)
- `public/engine/Copying.txt` (the GNU General Public License, version 3)

These are the unmodified `stockfish-19-lite-single` assets from **Stockfish.js 19.0.2** (release tag `v19.0.2`,
published 10 December 2026).

- Stockfish.js: <https://github.com/nmrugg/stockfish.js> — release assets:
  <https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2>
- Upstream engine: Stockfish, <https://github.com/official-stockfish/Stockfish>
- Neural networks by Chris Bao (sscg13): <https://tests.stockfishchess.org/nns>

Copyright notices from the engine file header:

> Stockfish.js 19 (c) 2026, Chess.com, LLC
> Based on Stockfish (c) T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors.

**License: GNU General Public License, version 3 (GPL-3.0).** The full license text is included at
`public/engine/Copying.txt` (and is copied to `dist/engine/Copying.txt` by the build). Stockfish.js is free software:
you can redistribute it and/or modify it under the terms of the GPL as published by the Free Software Foundation,
either version 3 of the License, or (at your option) any later version. It is distributed in the hope that it will be
useful, but **without any warranty**, without even the implied warranty of merchantability or fitness for a particular
purpose. If you redistribute this app or its build output, keep the license text with the engine files and comply with
the GPL's source-availability requirements; the corresponding source is the Stockfish.js and Stockfish projects linked
above.

## chess.js

- Package: `chess.js` 1.4.0, <https://github.com/jhlywa/chess.js>
- Used for move generation/validation, castling and en passant flags, FEN/SAN generation, and detection of check,
  checkmate, stalemate, threefold repetition, the fifty-move rule and insufficient material.

```
Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.
```

## Chess piece artwork (Cburnett)

The twelve SVG files in `src/assets/pieces/` (`wK`, `wQ`, `wR`, `wB`, `wN`, `wP`, `bK`, `bQ`, `bR`, `bB`, `bN`, `bP`)
are the standard "Cburnett" chess piece set created by **Cburnett** for Wikimedia Commons (originally uploaded in
December 2006), from the 45 × 45 px "45" files such as
<https://commons.wikimedia.org/wiki/File:Chess_klt45.svg>. The copies here are the compact/optimized downloads of those
files, renamed for this app.

On Wikimedia Commons these files are multi-licensed under the GNU Free Documentation License 1.2 or later, the GNU
General Public License 2.0 or later, the Creative Commons Attribution-ShareAlike 3.0 Unported license, and the
3-clause BSD license. This project uses them under the **3-clause BSD license**, reproduced below as published on the
Commons file description pages.

```
Copyright (c) The author (Cburnett)

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.
3. Neither the name of The author nor the names of its contributors may be
   used to endorse or promote products derived from this software without
   specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE AUTHOR AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE AUTHOR AND CONTRIBUTORS BE LIABLE FOR ANY
DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

Other license options from the original multi-license are available from the Wikimedia Commons pages if preferred.

## Bundled JavaScript libraries

- **React** 19.3.1 and **React DOM** 19.3.1 — MIT License, Copyright (c) Meta Platforms, Inc. and affiliates.
  <https://github.com/facebook/react>
- **workbox-window** 7.4.1 (part of Workbox, bundled by `vite-plugin-pwa` into the client build) — MIT License,
  Copyright 2018 Google LLC. <https://github.com/GoogleChrome/workbox>

Both use the MIT License text:

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Build and test tooling (development only)

These packages are used to build, lint, test or generate assets and are not part of the app's user interface:
Vite, `@vitejs/plugin-react`, Tailwind CSS, `vite-plugin-pwa`, the Workbox build tools, Babel, ESLint and Vitest
(MIT); TypeScript, Playwright (`playwright-core`) and `sharp` (Apache-2.0). They retain their respective copyrights and
licenses as listed in their package distributions under `node_modules/`.

## Fonts and audio

- **No font files or audio files are bundled.** Display typography falls back to locally installed serif/sans-serif
  fonts, and every sound is synthesized at runtime with the Web Audio API in `src/settings/sound.ts`.
- The PWA icons and favicon are generated for this project by `scripts/generate-icons.mjs` from the bundled knight
  artwork on a generated emerald gradient background.
