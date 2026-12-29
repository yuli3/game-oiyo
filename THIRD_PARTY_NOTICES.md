# Third-Party Notices — game.oiyo.net

This project is proprietary (see `LICENSE`), but it uses third-party fonts and
open-source software that remain under their own licenses. Full license texts
ship inside each package (`node_modules/<name>/LICENSE*`) and at the linked sources.

Generated 2026-10-17 from `package.json` and installed `node_modules` metadata
(versions = installed versions in the main checkout). Transitive dependencies
are covered by their own license files and `package-lock.json`.

## Fonts

| Font | Author | License | Source |
|---|---|---|---|
| Gowun Batang (`public/fonts/GowunBatang-ks-400.woff2`, 한글 서브셋) | Yanghee Ryu | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Gowun+Batang |
| Galmuri11 Bold (`public/fonts/Galmuri11-Bold.woff2`, 게임 제목) | Minseo Lee (quiple) | SIL Open Font License 1.1 | https://github.com/quiple/galmuri |
| Inter (`@fontsource-variable/inter`, `@fontsource/inter`) | Rasmus Andersson | SIL Open Font License 1.1 | https://github.com/rsms/inter |
| KaTeX fonts (`katex/dist/katex.min.css`) | KaTeX contributors | MIT (font files: SIL OFL 1.1) | https://github.com/KaTeX/KaTeX |

## Loaded from CDN

| Library | License | Source |
|---|---|---|
| Mermaid 11 (runtime from cdn.jsdelivr.net, loaded only on pages with mermaid blocks) | MIT | https://github.com/mermaid-js/mermaid |

## npm packages (direct dependencies)

| Package | Version | License | Use |
|---|---|---|---|
| `@astrojs/markdown-remark` | 6.3.11 | MIT | runtime |
| `@astrojs/mdx` | 4.3.14 | MIT | runtime |
| `@astrojs/react` | 4.4.2 | MIT | runtime |
| `@astrojs/rss` | 4.0.18 | MIT | runtime |
| `@astrojs/sitemap` | 3.7.2 | MIT | runtime |
| `@fontsource-variable/inter` | 5.2.8 | OFL-1.1 | runtime |
| `@fontsource/inter` | 5.2.8 | OFL-1.1 | runtime |
| `@number-flow/react` | 0.6.2 | MIT | runtime |
| `@react-three/drei` | 10.7.7 | MIT | runtime |
| `@react-three/fiber` | 9.6.1 | MIT | runtime |
| `@tailwindcss/vite` | 4.3.0 | MIT | runtime |
| `@types/dompurify` | 3.0.5 | MIT | runtime |
| `@types/matter-js` | 0.20.2 | MIT | runtime |
| `@types/react` | 19.2.14 | MIT | runtime |
| `@types/react-dom` | 19.2.3 | MIT | runtime |
| `astro` | 5.18.1 | MIT | runtime |
| `astro-robots-txt` | 1.0.0 | MIT | runtime |
| `class-variance-authority` | 0.7.1 | Apache-2.0 | runtime |
| `clsx` | 2.1.1 | MIT | runtime |
| `date-fns` | 4.1.0 | MIT | runtime |
| `dompurify` | 3.4.7 | (MPL-2.0 OR Apache-2.0) | runtime |
| `fuse.js` | 7.3.0 | Apache-2.0 | runtime |
| `gsap` | 3.15.0 | Standard 'no charge' license: https://gsap.com/standard-license. | runtime |
| `lucide-react` | 0.563.0 | ISC | runtime |
| `matter-js` | 0.20.0 | MIT | runtime |
| `motion` | 12.42.2 | MIT | runtime |
| `radix-ui` | 1.4.3 | MIT | runtime |
| `react` | 19.2.6 | MIT | runtime |
| `react-dom` | 19.2.6 | MIT | runtime |
| `recharts` | 3.8.1 | MIT | runtime |
| `rehype-autolink-headings` | 7.1.0 | MIT | runtime |
| `rehype-katex` | 7.0.1 | MIT | runtime |
| `rehype-slug` | 6.0.0 | MIT | runtime |
| `remark-math` | 6.0.0 | MIT | runtime |
| `remark-wiki-link` | 2.0.1 | MIT | runtime |
| `shadcn` | 4.7.0 | MIT | runtime |
| `tailwind-merge` | 3.6.0 | MIT | runtime |
| `tailwindcss` | 4.3.0 | MIT | runtime |
| `three` | 0.185.1 | MIT | runtime |
| `@astrojs/check` | 0.9.9 | MIT | dev |
| `@shadcn/lint` | 0.2.0 | MIT | dev |
| `@tailwindcss/typography` | 0.5.19 | MIT | dev |
| `@typescript-eslint/parser` | 8.71.1 | MIT | dev |
| `astro-eslint-parser` | 3.2.0 | MIT | dev |
| `eslint` | 10.12.0 | MIT | dev |
| `google-translate-api-x` | 10.7.2 | MIT | dev |
| `gray-matter` | 4.0.3 | MIT | dev |
| `tsx` | 4.22.0 | MIT | dev |
| `tw-animate-css` | 1.4.0 | MIT | dev |
| `typescript` | 5.9.3 | Apache-2.0 | dev |
| `vite` | 7.3.3 | MIT | dev |
| `vitest` | 4.1.10 | MIT | dev |

## Third-party content

### True Orbit (`public/games/true-orbit/`)

Planet and moon maps, height data and the Milky Way are public-domain works of NASA, USGS Astrogeology, JPL and
their partners; file-by-file sources and credits are in `wasm/true-orbit/SOURCES.md`. Star positions in `stars.bin` are
derived from d3-celestial:

> Copyright (c) 2015, Olaf Frohn. All rights reserved.
>
> Redistribution and use in source and binary forms, with or without modification, are permitted provided that the
> following conditions are met: 1. Redistributions of source code must retain the above copyright notice, this list of
> conditions and the following disclaimer. 2. Redistributions in binary form must reproduce the above copyright notice,
> this list of conditions and the following disclaimer in the documentation and/or other materials provided with the
> distribution. 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or
> promote products derived from this software without specific prior written permission.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
> INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
> DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
> SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
> SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
> WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
> OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

### The Last Bell-Warden (`public/games/bell-warden/sfx/`)

Metal, thud, rubble and footstep recordings from Kenney (kenney.nl) Impact Sounds, RPG Audio and Sci-fi Sounds, released
under CC0 1.0. The two pieces of music (`calm.mp3`, `war.mp3`) and every other sound are written and synthesized by OIYO.

### Threshing Day (`public/prototypes/threshing-day/sfx/`)

Sound effects from Kenney (kenney.nl) Impact Sounds, Music Jingles, Interface Sounds and RPG Audio, released under
CC0 1.0. The camera shutter (`shutter.mp3`) is "Nikon camera shutter" from Mixkit (mixkit.co), used under the Mixkit
Sound Effects Free License. Credits ship with the game in `sfx/CREDITS.txt`.

### Steel Dock Ops (`public/prototypes/steel-dock/sfx/`)

Sound effects from Kenney (kenney.nl) Impact Sounds, Music Jingles, Interface Sounds, RPG Audio and Sci-fi Sounds,
released under CC0 1.0. Credits ship with the game in `sfx/CREDITS.txt`.
### Sneaky Nap at Seodang (`public/prototypes/seodang-nap/sfx/`)

Sound effects from Kenney (kenney.nl) Impact Sounds, RPG Audio, Music Jingles and Interface Sounds, released under
CC0 1.0. The giggle, sneeze, disappointed trombone and notification sounds are from Mixkit (mixkit.co), used under the
Mixkit Sound Effects Free License. The background music (`bgm.mp3`) is an OIYO instrumental made with Google Flow Music
(Lyria) under a Google AI Pro subscription that includes commercial use. Credits ship with the game in `sfx/CREDITS.txt`.
### After the Rain on Inwang (`public/prototypes/inwang-after-rain/sfx/`)

Sound effects from Kenney (kenney.nl) Impact Sounds, Music Jingles, Interface Sounds and Sci-fi Sounds, released under
CC0 1.0. The wind, chime, camera shutter, whoosh, sparkle and pop sounds are from Mixkit (mixkit.co), used under the
Mixkit Sound Effects Free License. The background music (`bgm.mp3`) is an OIYO instrumental made with Google Flow Music
(Lyria) under a Google AI Pro subscription that includes commercial use. Credits ship with the game in `sfx/CREDITS.txt`.

Third-party text, data, news, and assessment instruments are not covered by this file or the OIYO license; see `LICENSE-CONTENT.md` §4.
