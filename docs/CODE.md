# Where to change what

| To change | Open |
| --- | --- |
| How a hit, bounce, step or skid **looks** | `client/src/effects/moments.js` |
| How a hit, bounce, step or crowd **sounds** | `client/src/sound/sfx.js` |
| A court's background sound and echo | `client/src/sound/places.js` |
| A court's sky, light, dust colour and ground type | `client/src/court/places.js` |
| Camera angles in 3D | `client/src/court/view-cameras.js` |
| The camera button and its pictures | `client/src/match/camera-panel.js`, `camera-pictures.js` |
| The score bar | `client/src/match/scoreboard.js` |
| Words like "Perfect" and "Your serve" | `client/src/match/calls.js` |
| The power bar when you serve | `client/src/match/serve-power.js`; its strength and risk are `SERVE` in `shared/rules.js` |
| A phone used as a racket | `client/src/match/racket.js` |
| Home, join, lobby or results screens | `client/src/screens/` |
| Your own player reacting at once on a slow connection | `client/src/court/view-own.js`, `predict.js` |
| Your own hits showing at once on a slow connection | `client/src/court/guess.js`, `view-guess.js` |
| Matches against bots, which run without the server | `client/src/app/practice.js`, `client/src/screens/solo.js` |
| How a watching host joins as a player | `client/src/screens/join-in.js` |
| Keys, touch, gamepad and phone swings | `client/src/app/controls.js` |
| Running and foot movement | `client/src/players/character-legs.js` |
| Arm movement and reaching the ball | `client/src/players/character-arms.js` |
| The racket path of each stroke | `client/src/players/strokes.js` |
| Game speed, timing windows, bot skill | `shared/rules.js` |
| How bots decide | `shared/match-bots.js` |
| Serving, swinging and where the ball goes | `shared/match-shots.js` |
| Points, games and turns | `shared/match.js` |
| Colours and text styles | `client/src/styles/base.css` |
| Buttons, switches and text fields | `client/src/styles/buttons.css`, made by `btn`, `ibtn` and `seg` in `client/src/app/widgets.js` |
| Panels, windows and the menu | `client/src/styles/windows.css`, `client/src/screens/menu.js` |
| Choosing a character or a court | `client/src/screens/pickers.js`, `client/src/styles/pickers.css` |
| The name of the game | `GAME` in `client/src/app/state.js`; the signs on the courts are in `tools/blender/rooftop.py` and `stadium.py` |

## Folders

- `client/src/main.js` starts the app and does nothing else.
- `client/src/app/` is used by every screen: what the device knows (`state.js`), messages from the server (`session.js`), buttons and windows (`widgets.js`), loading the 3D court (`stage.js`).
- `client/src/court/` shows a match in 3D. `view.js` holds the `View` class; each `view-*.js` file adds one part to it.
- `client/src/players/` is the characters. `character.js` holds the `Character` class; `character-*.js` files add legs and arms.
- `client/src/dev/` is only for the picture tools in `tools/`.
- `shared/` runs on the server and in the browser. `match.js` holds the `Match` class; `match-*.js` files add shots, bots and movement.
- `client/src/styles/` has one file per screen, after four shared ones (`base`, `buttons`, `windows`, `pickers`). `small-screens.css` comes last because it adjusts the others.

## Habits

- A new feature gets its own file in the folder it belongs to, with one line at the top saying what it is for.
- Run `npm run format` before saving a version, then `npm test`, `npm run build` and `npm run test:e2e`.
