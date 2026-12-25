# Tennis Yuk: plan

A 3D tennis party game for the browser. *Yuk* is Indonesian for "come on, let's". One person hosts, everyone else joins with a PIN.

## Reference
Threads post by @wttanjaya (hompa.id), tennis segment 0:00-0:05:
- 2v2 on a green court with red clay surround, set on a tropical wooden harbour; stilt houses, awnings, rope fences, lifebuoys, palm shadows across the court.
- High camera behind the near baseline. Name + coloured triangle above each player, soft disc under their feet, star flash on contact.
- White score pill, top centre: faces, names, points, games. View switch top right (1 / 2 / Split).
- Serve prompt: "Swing left, straight or right". Bots fill empty places. A "chill" mode slows the ball.

We match the structure and mood. Name, models, characters, code and art are our own.

## What the research changed
| Finding | Decision |
|---|---|
| A comment on the post: on a phone you only get the controller and can't see the court | Every player chooses *See the court here* or *Use as controller*, and can switch mid-match |
| Players of a browser tennis game asked for a clear landing ring, coloured by shot type | Landing ring + matching ball trail per shot |
| Same thread: swing timing is hard to feel | A ring closes on your player; swing when it meets the disc |
| Same thread: gamepad support requested | Gamepad supported |
| Switch Sports: characters run by themselves, timing sets direction (early = left, late = right) | Auto-run on by default, steering overrides it; motion swings aim by timing |
| Mario Tennis Fever shot set | Drive, slice, lob, drop, plus automatic smash on high balls |
| iOS motion needs a tap and HTTPS | Motion offered only on HTTPS; swipe controls always work |

## Kahoot-style flow
Host -> 6-digit PIN + QR -> names and characters drop into the lobby -> host starts -> match -> podium with personal scores -> rematch in the same room.
Up to 12 people. Two (or one) per side are on court; the rest of each team rotates in after every game. Bots fill gaps. Late joiners replace a bot. Dropped players keep their place and a bot covers.

## Architecture
- `shared/` court constants, ball path maths, match simulation. Runs in Node and in the browser (home-screen demo match).
- `server/` static files + WebSocket rooms. Authoritative 60 Hz simulation, 30 Hz snapshots. Swings are judged at the moment the player saw them (lag compensation, max 400 ms).
- `client/` Vite + Three.js, one file per feature: [CODE.md](CODE.md). The ball is sent as an analytic path, so it is smooth at any frame rate.
- `tools/blender/` headless Blender 5.3 scripts that model everything; each court's lighting is baked with Cycles so phones only draw textures.

## Movement
- Legs and body come from recorded human motion, blended by speed and direction. Racket paths are written per stroke and bent so the strings are on the ball at contact.
- Arms and legs are solved from hand and foot targets, with limits on the wrist and on how fast an elbow can swing round. A planted foot stays put on the ground. Changes between movements carry speed over instead of cutting.
- Each body is one continuous skin, and clothes share its weights, so joints cannot open.
- Every shoulder, elbow, wrist, hip, knee and ankle has an extra bone that turns half as far as the joint, so a full bend keeps at least 83% of its thickness. `node tools/lab.js shots 'pose-*'` bends every body and outfit to its limits and prints that number.
- Players are lit by the court they stand on: the scenery is photographed once from mid-court, blurred, and used as light from all sides.

## Courts and avatars
- `tools/blender/kit.py` holds shared scenery; `harbour`, `terraces`, `rooftop` and `stadium` are layouts. `client/src/court/places.js` adds sky, fog, light, water, skyline and crowd.
- An avatar is a short code (`shared/avatar.js`), checked by the server. Parts are merged into one mesh in the browser.

## Sound and effects
- Hits, bounces, net, shoes, crowds and backgrounds are recordings, played where they happen on court: [SOUNDS.md](SOUNDS.md).
- `client/src/effects/` draws dust, chalk, grass, rings, marks and racket swooshes from a few fixed pools on the graphics card, so a busy rally costs the same as a quiet one. `places.js` says how much dust each ground gives and which sounds it makes.
- Feet report when they touch down (`players/character.js`); `court/view-people.js` turns that into a puff and a step, a hard stop into a scuff, and a jump into a thump.

## Bots
Share of points won in singles at normal pace by simulated people with typical timing errors (14 matches each):

| | Easy | Medium | Hard |
|---|---|---|---|
| Beginner | 89% | 49% | 33% |
| Casual | 97% | 66% | 47% |
| Skilled | 100% | 90% | 79% |

## Verification
Unit tests (scoring, ball paths, serve rules, bot matches), socket tests (PIN, rejoin, limits), real Chrome test with a host and several players, screenshots reviewed by eye.
