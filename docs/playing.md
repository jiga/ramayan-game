# Play Ramayan

[Start the journey](https://ramayan-game.pages.dev/#rpg) · [Choose a story](https://ramayan-game.pages.dev/#epic) · [Open the adventures](https://ramayan-game.pages.dev/#adventures)

## Journey

At the first gate, walk up to Vishvamitra on the right. Speak to him, then follow the gold marker to the first watch fire.
Rest at a shrine to refill health and amrita. Spend merit to improve health, stamina or weapon damage.
Shrines let you travel back to places you have reached.
The journal marks three offerings in each region. Each gives 44 merit. Two amrita petals add one flask, up to six.
The gold diamond guides you through gates. Open the journal to see the final destination.

| Action | Mouse and keyboard | Touch |
| --- | --- | --- |
| Move and run | WASD. Hold Shift to run. | Use the left stick. Push it to the edge to run. |
| Look and zoom | Drag the view or use the arrow keys. Scroll to zoom. V toggles mouse look. | Swipe outside the buttons. |
| Lock on | Q selects a target. Y cycles targets. Q releases the lock. | Tap the target button. |
| Attack | Click or press J. K makes a heavy strike. | Tap the sword or heavy strike. |
| Draw and shoot | Hold right click or B. Release to fire. | Hold the bow, drag to aim and release. |
| Guard or parry | Hold L. Press just before contact to parry. | Hold the shield. Time it to parry. |
| Dodge or jump | Space rolls. C jumps. | Use the roll and up arrow. |
| Talk, rest, collect or use | E | Tap the prompt. |
| Drink amrita | R | Tap the flask. |
| Journal | Tab | Tap the map icon. |
| Camera | Z | Open Pause and choose Camera. |
| Pause | Escape or P | Tap Pause. |

The camera freezes the action. Drag to orbit and pinch or scroll to zoom.
Choose **Save frame** for a picture without the controls.

Your browser keeps separate saves for the journey and Story mode.
Use the same browser and address to return to a checkpoint.
If the browser blocks storage, your progress lasts until the page closes or reloads.

## Story mode

Choose a book and a level, then select **Play level**.
A keyboard also works. Press **1–7** for a book, **Up** or **Down** for a level and **Enter** to play.

| Book | Levels | Try a scene |
| --- | --- | --- |
| Bala Kanda | 01–09 | [Break Shiva’s bow](https://ramayan-game.pages.dev/#epic/shiva) or [weave the wedding garlands](https://ramayan-game.pages.dev/#epic/wedding). |
| Ayodhya Kanda | 10–16 | [Drive Sumantra’s chariot](https://ramayan-game.pages.dev/#epic/exile) or [guide Guha’s ferry](https://ramayan-game.pages.dev/#epic/guha). |
| Aranya Kanda | 17–27 | [Track the golden deer](https://ramayan-game.pages.dev/#epic/deer) or [strike Ravana’s chariot as Jatayu](https://ramayan-game.pages.dev/#epic/jatayu). |
| Kishkindha Kanda | 28–36 | [Line up seven sal trees](https://ramayan-game.pages.dev/#epic/sala) or [climb to Sampati](https://ramayan-game.pages.dev/#epic/sampati). |
| Sundara Kanda | 37–46 | [Make Hanuman’s leap](https://ramayan-game.pages.dev/#epic/leap) or [find Sita in the Ashoka grove](https://ramayan-game.pages.dev/#epic/ashoka). |
| Yuddha Kanda | 47–62 | [Build Ram Setu](https://ramayan-game.pages.dev/#epic/setu), [carry the mountain](https://ramayan-game.pages.dev/#epic/mountain) or [face Ravana](https://ramayan-game.pages.dev/#epic/ravana). |
| Uttara Kanda | 63–70 | [Escort the royal horse](https://ramayan-game.pages.dev/#epic/horse) or [lead the lamps along the Sarayu](https://ramayan-game.pages.dev/#epic/sarayu). |

## Three adventures

| Chapter | Goal | Controls |
| --- | --- | --- |
| Hanuman’s Leap | Reach Lanka through at least 10 of the 16 sun gates. | Tap a gate, drag or use the arrow keys. Hold Space to dive. |
| Ram Setu | Connect three bridges for the vanaras. | Tap to turn a stone. Drag left for the reverse turn. Arrow keys select a stone and Space turns it. |
| Rama’s Bow | Stop 18 fireballs before you lose three shields. | Click or tap for the first shot. Hold to draw, drag to aim and release. The keyboard uses arrows and Space. |

### Ram Setu

The name **राम** appears in gold when a stone settles at a correct angle. Turn the stone away and the name disappears.
The gold channel shows the path from shore. A stone can show the name before the channel reaches it.
On the last board, choose the first bend to follow either complete route.

## Phone controls

Use **Add to Home Screen** in your browser to launch the game from its icon.
The hosted game needs an internet connection. For the offline edition, run `npm run build` and open `dist/index.html`.

The phone starts at its native resolution. In **Pause**, select **Resolution** to try **Auto** or **Performance**.
These options change the number of pixels the browser draws. The simulation keeps the same time step.

## Tests

Install Google Chrome for the browser checks. Run `npm run build` before the offline checks.
On macOS or Linux, set `CHROME=chrome` for `npm test` to use your installed Chrome.
Otherwise, install the Playwright browser with `npx playwright install chromium` for that command.

| Command | What it checks |
| --- | --- |
| `npm test` | Build the offline game and play the three adventures with mouse and touch controls. |
| `npm run test:rpg` | Skills, camera, combat, defeat, saves and travel through all seven regions. |
| `npm run test:epic` | Campaign progress, navigation and all 70 events. |
| `npm run test:setu` | Stone marks and both valid routes across the last bridge. |
| `npm run test:credits` | Entry points, keyboard focus, music, video and reduced motion. |
| `node tests/rpg-display.mjs` | The controls and menus at 18 screen sizes. |

For the next group, start `npm run dev` on port 5363 in a separate terminal.

- `npm run test:bow` checks the shot, the cameras and the controls.
- `npm run test:world` checks the shore, the fort and the bridge.
- `npm run test:performance` checks touch input, graphics recovery and frame times.
- `npm run test:rama` checks posture, the bow grip and cloth motion. The geometry checks also use uv and Python 3.12.
- `node tools/rama/wardrobe/check.mjs --contact` checks cloth contact in Blender.

Browser checks that emulate touch input cannot measure a physical phone’s frame rate.
