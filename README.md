# Yomp

A new hill every day. Cross it with a map, a compass and your own two feet.

You get an Ordnance Survey style map, a compass and pacing beads. Nothing marks where you are. Visit the stops in order, get home to the bothy, and there's a fiddle tune by the fire.

## Put it on your phone

1. Open the app's link on the phone.
2. **iPhone (Safari):** tap Share, then Add to Home Screen. **Android (Chrome):** tap the menu, then Install app.
3. It works without internet after the first visit.

On a laptop, use the same link. The map sits open beside the view.

## Playing

- **Walk** starts and stops. Drag to turn. On a laptop, W walks, A and D turn, C faces your bearing, S takes a sight.
- **Measure** gives the bearing and distance between two points, and sets the compass.
- **Sight** takes a bearing on something you can see. Tap it on the map and you are somewhere on that line. Two lines fix your position.
- The clock only runs while you walk. It uses Naismith's rule: 12 minutes a kilometre plus a minute for every 10 metres climbed.
- **Hill codes** always make the same hill, so a code from the laptop works on the phone. The hill of the day matches on both without a code.
- Walks in progress and past walks are saved on the device you walked them on.

## How it is built

Plain HTML, CSS and JavaScript, with no build step or dependencies.

| File | What it does |
| --- | --- |
| `js/world.js` | Makes the land from a code: hills, river erosion, lakes, woods, tracks, names and routes |
| `js/map.js` | Draws the map sheet and everything pencilled on it |
| `js/scene.js` | The 3D view (WebGL 2) |
| `js/sound.js` | Wind, boots and fiddle |
| `js/app.js` | The game |
| `js/pen.js`, `js/hands.js` | Blackletter pen engine from Downstroke, for the ancient sites |
| `js/music.js`, `js/tunes.js` | Tune reader and tunes from First Fiddle |
| `sw.js` | Makes it work offline |
| `tests/world.test.js` | `node tests/world.test.js [how many] [first]` |
| `tests/icon.js` | Redraws the icons |

The fiddle tunes are traditional, transcribed at [The Session](https://thesession.org) and used under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
