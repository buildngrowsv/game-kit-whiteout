# Whiteout ’87

How early must you change your line to clear the returning plough, and what makes a stop under the arch believable?

[Read the Genflick study](https://genflick.com/blog/research/whiteout-87-snow-driving-physics) · [Try the experiment](world/study/README.md) · [Open the 3D source](world/game-worlds/whiteout/index.ts)

## Play the 3D world

Use Node.js 24.12 or later and a browser with WebGL 2. From the repository root run

~~~sh
cd world
npm ci --ignore-scripts
npm start
~~~

Open the local URL printed in the terminal. Click the game to focus it. W accelerates. A and D steer. Hold S while moving to brake, or hold it from rest to reverse. Space applies the parking brake. C changes the camera and R recovers the car.

This edition builds [replacement textures](world/materials/whiteout.mjs) and [replacement models](world/models/index.mjs) locally. The world is silent. You can inspect cue events in the browser console. The article describes other builds, so art, mechanics and timings can differ.

## Try one edit

Repeat a matched-speed stop on the same road with studs. Check the tyre setting in the saved state before comparing stopping distances.

After playing once with the defaults, stop the server with Ctrl+C. Save the following in [`world/settings.json`](world/settings.json) and run `npm start` again from `world/`. Open the new URL.

~~~json
{"seed":1231,"locale":"en","config":{"tyres":"studs"}}
~~~

Keep the seed fixed. Set `config` back to `{}` to use the [defaults and allowed values](world/game-worlds/whiteout/world.json). Check the active settings in the browser console with `study.sample().config`.

## Follow the action in code

- [`shift.ts`](world/game-worlds/whiteout/shift.ts) Find createShift and follow the four wheel samples, braking state and oncoming blade through a stop.
- [`surface.ts`](world/game-worlds/whiteout/surface.ts) Inspect how the road probe assigns a surface under each wheel. Record grade and surface together at the braking point.
- [`contact.ts`](world/game-worlds/whiteout/contact.ts) Compare wheelWake with the body motion. Spray can persist after the car slows, so use the speed reading to identify rest.

The [player](world/player.mjs) connects the game to the renderer and the study tools. For a static copy, run `npm run build` from `world/`. The [builder](world/build.mjs) prints file hashes and writes `out/<sha256>/`. Serve that folder over HTTP with its assets and notices intact.

## Check the published calculation

From the repository root, with Node alone, run

~~~sh
node world/study/recount.mjs
~~~

The [walkthrough](world/study/README.md) explains the observations, the calculation and how to compare a run of your own.

[MIT license](LICENSE) · [Third-party notices](world/THIRD_PARTY_NOTICES.txt)
