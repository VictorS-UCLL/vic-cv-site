# How it works

The page is an ordinary CV in static HTML. Next to it runs a small star system. A planet is a stack
of printed layers: smash it or drag it away, and a reconcile loop notices and repairs it. It is the
same idea as Argo CD: compare what should exist with what does exist, then fix the difference.

## The loop

| Argo CD | Here |
|---|---|
| Git: what should exist | `src/data/system.ts`, the desired state |
| The cluster: what does exist | `ActualState` in `src/loop/state.ts` |
| The controller that compares them | `reconcile()` in `src/loop/reconcile.ts` |
| Sync waves: what comes first | `wave` in `system.ts` |
| The kubelet, which does the actual work | `src/loop/printer.ts` and `src/loop/drift.ts` |

`reconcile(desired, actual)` runs 20 times a second and returns a list of actions. There are two
kinds: `move` a planet that is off its orbit, and `print` missing pieces, lowest layer first. It is a
pure function: same input, same output, and it changes nothing. That makes it easy to test.

**It reacts to state, not to events.** Nobody tells the loop that a smash happened. It only sees
that pieces are missing. So a second smash halfway through a repair needs no special code.

**The loop decides, the printer does the work.** The loop hands the printer a fresh list on every
tick. The nozzle comes down, travels to the first piece, lays it, and goes on to the next. If the
list changes, it goes to whatever is first on the new one.

Under each planet you see its status, in Argo CD's words: `OutOfSync` (something is wrong and
not being fixed yet) → `Progressing` (being fixed) → `Synced` (all in place, last pieces still hot) →
`Healthy`.

## When a meteor hits a planet

`impact.ts` does this in two steps, and nothing is left standing:

1. **The tunnel.** The meteor flies in a straight line and goes in exactly where you clicked. Every
   piece within reach of that line breaks off. Through the middle that is a long tunnel, near the
   edge only a short cut through the side.
2. **The burst.** Once the meteor is out on the other side, all remaining pieces come loose.

There is no physics engine, only four rules: chunks are pushed away from the tunnel and hardest near
the impact, small chunks fly faster than big ones, the cloud drifts along the path of the meteor,
and a hit off the centre makes the cloud spin.

## When the star goes down

Hit the star and it explodes, leaves a black hole, and every planet is swallowed. All of that is
damage, and it lives in `blackHole.ts`. The rebuild is the same loop as always. It has two rules
about when a body may be printed, and it checks them on every tick instead of using a timer:

1. The space is clear: none of its debris is still flying, and there is no black hole.
2. Every body in a lower wave is healthy. The star is wave 0, the planets are wave 1.

**One simplification to know about.** The real Argo CD runs inside the cluster, so if the laptop
dies, the loop dies with it. I would reinstall Talos and run the bootstrap script, and only then
would Argo CD rebuild the rest from Git. Here the loop survives and rebuilds the star itself.

## The data flow

```
system.ts ──► reconcile() ──► actions ──► printer, drift ──► actual state ──► renderer
 desired          ▲                                               │
                  └──────────────── compared again ───────────────┘
```

- `world.ts` advances the actual state every frame and runs the loop on its fixed tick, so a
  repair takes as long at 30 fps as at 144. `impact.ts`, `debris.ts`, `blackHole.ts`,
  `printer.ts` and `drift.ts` are its helpers.
- `src/scene/` reads the actual state and draws it. It decides nothing.
- `src/loop/` does not import Three.js or React. The tests run without a browser.

## What you see

Each layer is cut into wedges and rings. Pieces of the same ring share one shape, so the graphics
card draws hundreds of them in one go (instancing). A missing piece is drawn with size zero. When
something breaks, `fracture()` picks random pieces as seeds and every other broken piece sticks to
the nearest seed. Each group flies off as one lump, with small lumps near the tunnel.

There are no models or pictures. The realistic look is geometry and light: every layer has a rounded
edge and a dark groove (`wedge.ts`), a cut shows the infill of a print (`filament.ts`), and metal and
plastic reflect a small room with light panels that is built in code (`Lights.tsx`).

## How the page and the scene talk to each other

`src/pages/index.astro` turns `src/data/cv.ts` into HTML when the site is built. The page is complete
without the scene. `SceneLoader.tsx` fetches the 3D code afterwards. There
are three points of contact:

| On the page | What it does |
|---|---|
| `data-body="dotquest"` on a project | `pageHooks.ts` sees which project is in the middle of the window, and `CameraRig.tsx` turns to that body |
| class `has-scene` on `<html>` | Set before the first paint if the browser can do 3D. It makes room for the scene. If loading fails, it is removed and the CV stands alone |
| class `exploring` on `<html>` | Explore mode. CSS stretches the scene over the window. The page under it never moves, so you come back to the same spot |

The other way round, the scene only gives the page text: the names, which are real buttons, and the
status under them. React re-renders when that text changes, never per frame. If someone's system asks
for less motion, there is no demo, no camera flight, and the planets stand still. Smashing still works.

## Where to change things

- The text of the CV: `src/data/cv.ts`. Colours and layout: `src/styles/page.css`
- Add or resize a body: `src/data/system.ts`
- How a smash feels: the constants at the top of `impact.ts` and `debris.ts`
- The supernova and black hole: the constants at the top of `blackHole.ts`
- How fast repairs go: the constants at the top of `printer.ts` and `drift.ts`
- Where the camera stands: `src/scene/view.ts`
