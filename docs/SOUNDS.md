# Sounds

Racket, ball, net, shoes, crowds and backgrounds are real recordings. Shoe squeaks, menu notes and jingles are made in code.

`node tools/sounds.js` cuts, layers and levels them into `client/public/assets/hits.mp3`, `places.mp3` and `client/src/sounds.json`. It needs ffmpeg and fetches the recordings from archive.org the first time, into `tools/sounds/` (not in git). `client/src/sound/audio.js` plays them, and `sfx.js` beside it decides which one.

## Recordings

All are marked public domain or CC0 on archive.org, so credit is a courtesy and not a condition. The page for each is `https://archive.org/details/` plus its id.

| Used for | Id | Recorded by, or collection | Terms |
| --- | --- | --- | --- |
| Racket hits, slices | aporee_53167_60753 | Pierrot Desperes, Cedars Tennis Resort | Public domain |
| Racket hits | aporee_18754_21765 | maciej janasik, Poznań | Public domain |
| Racket hits, bounces | aporee_20115_23423 | Heathcote tennis courts, New Jersey | Public domain |
| Crack of close hits, bounces | aporee_54069_61801 | Marius Paulikas, Vilnius | Public domain |
| Weight of hits, bounces | aporee_64071_73888 | elliot.gh, Haggerston | Public domain |
| Hits and bounces | aporee_71475_83387 | thomasmartinnutt, Fukutsu | Public domain |
| Harbour background | aporee_63004_72471 | nielsen.jesp, Helsingborg jetty | Public domain |
| Rice terraces background | aporee_50167_57241 | Martin Lauer, Bali | Public domain |
| Swinging a racket | SSE_Library_SPORTS | USC Cinema, Sunset Editorial | CC0 |
| Footsteps, slides, landings | Red_Library_Footsteps_1, Red_Library_Footsteps_3 | USC Cinema, Sunset Editorial | CC0 |
| Polite clapping | Red_Library_Sports | USC Cinema, Sunset Editorial | CC0 |
| Applause, cheers | Red_Library_Crowds_Applause | USC Cinema, Sunset Editorial | CC0 |
| Gasps | SSE_Library_CROWDS | USC Cinema, Sunset Editorial | CC0 |
| City rooftop background | GOLD_TAPE_16_17_18_Ambience | USC Cinema, Sunset Editorial | CC0 |
| Stadium background | GOLD_TAPE_28_29_30_Crowds | USC Cinema, Sunset Editorial | CC0 |

The exact file and the second each clip is cut from are in `tools/sounds.js`.

## How they play

- The path of the ball is known ahead of time, so a bounce or a net hit is scheduled before it happens, allowing for the delay of the speakers.
- MP3 decoders add different amounts of silence at the start. Each file begins with a click at 0.05 s; the game finds it and corrects for the difference.
- The same clip never plays twice in a row, and each play differs slightly in pitch and level.
- Position on court sets left, right, loudness and brightness. Each court has its own echo and background.
