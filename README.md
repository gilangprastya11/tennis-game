# Tennis Yuk

3D tennis in the browser. One person hosts, everyone else joins with a 6-digit PIN or QR code. Up to 12 people; bots fill empty places.

## Play

Needs Node 20 or newer.

    npm install
    npm run build
    npm start

Open http://localhost:3000 and choose **Host a match**, or **Play against bots** to practise. Bots start on Medium.

The host picks the court: Harbour, Rice terraces, City rooftop or Centre court (a full stadium). Everyone can pick a ready-made character or choose **Make your own player** to set body, face, hair, clothes and gear. Your player is remembered on your device.

| Where your friends are | What to do |
| --- | --- |
| Same wifi | They scan the QR code on the host screen. If Windows asks, allow Node through the firewall on private networks. |
| Anywhere else | Run `npm run share` instead of `npm start`. It opens a temporary public HTTPS address through Cloudflare and puts it in the QR code. Anyone with the address can open the game until you press Ctrl+C. |
| Permanent address | Deploy the `Dockerfile` to any host that supports WebSockets. Set `TRUST_PROXY=1` only when a proxy you trust is in front. Run one instance: rooms live in memory. |

Swinging the phone itself needs HTTPS, so that button only appears on a shared or deployed address. Tapping and flicking work everywhere.

## Controls

Your player runs to the ball. A ring closes on your feet: swing when it meets the disc.

| | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Steer and aim | WASD or arrows | left thumb; flick direction aims | left stick |
| Swing | Space | tap or flick on the right | A |
| Serve | hold Space for power, let go to toss, press to hit | hold on the right, let go, tap | hold A, let go, press |
| Slice, lob, drop | K, L, I | buttons; flick down for a drop | B, Y, X |
| Switch camera | V | | |

Auto-run is slower than steering, so wide shots win points unless you move. After four shots a rally heats up: faster ball, stricter timing.

## Develop

    npm run dev        # live reload on port 3000
    npm run format     # tidy the code
    npm test           # rules, physics and server
    npm run test:e2e   # real Chrome windows play matches, make avatars and change courts; run npm run build first
    npm run assets     # rebuild 3D models and baked light; needs Blender 5 and Chrome

To rebuild only some models: `npm run assets -- --only=characters,rooftop,terraces/near`.
`node tools/sounds.js` rebuilds the sounds; needs ffmpeg.
`node tools/lab.js shots` draws every movement as a strip of pictures and measures sliding feet and missed contact.
`node tools/balance.js` prints rally lengths for bots and simulated people.
[docs/CODE.md](docs/CODE.md) says which file to open to change something. The design is in [docs/PLAN.md](docs/PLAN.md).

## Credits

Body movement uses recordings from the CMU motion capture database and Quaternius' Universal Animation Library. Sources and terms are in [tools/blender/mocap/README.md](tools/blender/mocap/README.md).

Sounds are cut from public domain and CC0 recordings listed in [docs/SOUNDS.md](docs/SOUNDS.md).
