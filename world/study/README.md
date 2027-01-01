# Whiteout ’87 · Development study

How early must you change your line to clear the returning plough, and what makes a stop under the arch believable?

[Read the Genflick study](https://genflick.com/blog/research/whiteout-87-snow-driving-physics) · [Run the 3D world](../../README.md#play-the-3d-world) · [Source tour](../../README.md#follow-the-action-in-code)

## Recount the published sample

**Whiteout ’87 · B6**

Compare two numerical runs on winter tyres at 60 updates per second. Inputs count from zero. Speed is sampled after one braking step. Ice entries count completed steps in order of first contact by each wheel. Braking distance follows the driven path, while station follows the road.

From the repository root run

~~~sh
node world/study/recount.mjs
~~~

The [recount](recount.mjs) applies [the calculation](measure.mjs) to `observations` in [sample.json](sample.json). It checks every result against `expected` before printing `reference`. This works offline with Node alone. It verifies the arithmetic on the recorded values without launching the game.

**Reading the result** · On the second run the brake command came 0.167 seconds later and braking distance increased by 8.68 m. The car also entered the stop 0.62 m/s faster.

Both passes cleared the plough. Fixed scenery obstacles were omitted. The later pass changes entry speed, road position and surface together. Its extra distance cannot be assigned to ice alone.

## Run your own comparison

Use the [local player](../player.mjs). It uses replacement artwork and silent cues. Gameplay rules and pacing can also vary by revision. Treat this run as a new observation.

Append `?fresh=1&seed=1231&locale=en&quality=balanced` to the local URL. Reload it for each fresh attempt. This skips reading and writing progress. For a save check, omit `fresh=1` and reload the same browser history entry after a checkpoint. Keep the viewport and [settings](../settings.json) fixed unless a step calls for a change.

W accelerates. A and D steer. Hold S while moving to brake, or hold it from rest to reverse. Space applies the parking brake. C changes the camera and R recovers the car.

### Set up the scene

1. Use a fresh dam run with winter tyres, snow line 12, seed 1231 if available and the chase camera. Keep the viewport and weather fixed. Start timing from the first throttle command.
2. Record the road edge, blade, speed and brake lights together. Keep an unobstructed approach for comparison with the spray after the pass.

### Establish a baseline

1. Accelerate with W without steering. Record what happens when the blade reaches the car. After contact, discard this run for braking-distance comparisons.
2. Release W about a second into a new drive. Hold S to brake while still moving. On another fresh start hold Space from rest to let the plough pass. Mark the part of the road the blade sweeps.

### Change the action

1. For a manual pass from a fresh start, hold W, nudge right with D around 0.9 seconds for about a fifth of a second, then correct left with A around 1.6 seconds for slightly less time. Use the visible road edge to guide the correction.
2. Once past the blade, straighten through the arch. Release W and hold S to brake to rest. Release S before using Space to park. On a separate attempt, bring the braking point forward by one roadside marker.
3. For a fixed-step comparison at 60 updates per second, number the first step zero. Hold W, apply D on steps 77–91, A on 112–126 and D on 206–214 inclusive. Leave the steering centred otherwise. Release W at 228, then hold S from 238 to rest. Repeat with release at 238 and S from 248.

### What to watch

- Record contact, a moving pass and a stationary wait separately. Check whether a warning disappears while the blade still covers the car in the picture.
- Watch for the body to settle over the wheels after the stop. Compare the time the airborne snow stays lit with the time the tyre marks remain on the road.

### What to measure

- For both moving passes log speed and position at brake onset and position at rest using the same landmarks. If you instrument the car, sum distance along the driven path from brake onset to rest. Compare only runs that start braking at similar speeds on the same surface.
- Log the surface under each tyre, speed at brake onset, stopping distance and whether the plough was cleared. The later command also changes entry speed and position. Use a matched speed on a single material before isolating the effect of ice.
- In the fixed-step comparison take speed just after the first braking step. Wait for absolute longitudinal speed to drop below 0.32 m/s and allow another update for stopping distance to register. The manual pass above uses different steering times.

### Limits of the comparison

- The timing hints are a starting point. A missed steering input or a different camera can change the encounter.
- A blade crossing the outline of the car in a camera image does not establish a collision. A parking-brake hold, a crash and a rolling service stop measure different things.

### Inspect the game

Once the game is running, type `study.snapshot()` in the browser console. At brake onset read `speed` and `wheelSurfaces` in front-left, front-right, rear-left, rear-right order. At rest check `dispatch.stopDistance` and `dispatch.passBy`.

~~~js
console.log(study.sample())
console.log(study.stats())
console.table(study.stats().audio.recent)
console.table(await study.record(5))
~~~

- `study.sample()` combines settings, current game state, renderer statistics and recent game events. Read `study.stats()` alone for the camera, frame count, quality and dropped ticks.
- The [silent cue monitor](../src/lib/game-studio/worlds/audio/index.ts) retains the last 32 cue calls. Match each `key` and `timeMs` to the action. You can map a key in `cue()` to your own licensed sound, respecting pause and stop requests.
- Start `study.record(5)` and return focus to the game. It samples distinct active frames for five seconds at a target of ten samples per second. Gaps can hide events. For exact tick measurements, log the relevant update in the linked game source and restart the server.
- Use `study.pause(true)` to hold the picture and `study.pause(false)` to release it. Pausing resets input, so keep pauses out of timed runs.

### Compare with your own data

Copy [sample.json](sample.json) to `my-data.json` in the repository root. Replace only `observations`, preserving its structure, units and order. The console probes supply context. Transcribe the required fields and measure any missing ones before running

~~~sh
node world/study/recount.mjs my-data.json
~~~

Read `comparison` beside `reference`. Keep a separate note of the build hash printed at startup, settings, browser, viewport and input times. The revision in the report identifies the published sample.
