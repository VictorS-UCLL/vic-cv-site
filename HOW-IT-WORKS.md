# How it works

A planet is a stack of printed layers. Smash it and a reconcile loop notices what is missing
and prints it again. It is the same idea as Argo CD: compare what should exist with what does
exist, then fix the difference.

## The loop

| Argo CD | Here |
|---|---|
| Git: what should exist | `src/data/system.ts`, the desired state |
| The cluster: what does exist | `ActualState` in `src/loop/state.ts` |
| The controller that compares them | `reconcile()` in `src/loop/reconcile.ts` |
| Sync waves: what comes first | `wave` in `system.ts` |
| The kubelet, which does the actual work | `src/loop/printer.ts` |

`reconcile(desired, actual)` runs 20 times a second. It lists the missing pieces and returns the
next few to print, lowest layer first. It is a pure function: same input, same output, and it
changes nothing. That makes it easy to test.

**It reacts to state, not to events.** Nobody tells the loop that a smash happened. It only sees
that pieces are missing. So a second smash halfway through a repair needs no special code.

**The loop decides, the printer does the work.** The loop hands the printer a fresh list on every
tick. The nozzle comes down, travels to the first piece, lays it, and goes on to the next. If the
list changes, it goes to whatever is first on the new one.

The log uses Argo CD's words, simplified to one status per body: `OutOfSync` (pieces missing,
not printing) → `Progressing` (printing) → `Synced` (all in place, last ones hot) → `Healthy`.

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
system.ts ──► reconcile() ──► print actions ──► printer ──► actual state ──► renderer
 desired          ▲                                             │
                  └─────────────── compared again ──────────────┘
```

- `world.ts` advances the actual state every frame and runs the loop on its fixed tick, so a
  repair takes as long at 30 fps as at 144. `debris.ts`, `blackHole.ts` and `printer.ts` are its
  helpers.
- `src/scene/` reads the actual state and draws it. It decides nothing.
- `src/loop/` does not import Three.js or React. The tests run without a browser.

## Pieces and chunks

Each layer is cut into wedges and rings. Pieces of the same ring share one shape, so the graphics
card draws hundreds of them in one go (instancing). A missing piece is drawn with size zero.

When something breaks, `fracture()` picks random pieces as seeds and every other broken piece
sticks to the nearest seed. Each group flies off as one lump. Near the impact there are more
seeds, so you get crumbs there and big lumps further away.

## The page and the scene

For now `src/pages/index.astro` is a bare test page that loads the scene as one React component.
A click on a body or a button calls `launchMeteor()`. The log comes back as ordinary text. React
re-renders only when the log changes, never per frame.

## Where to change things

- Add or resize a body: `src/data/system.ts`
- How a smash feels: the constants at the top of `world.ts` and `debris.ts`
- The supernova and black hole: the constants at the top of `blackHole.ts`
- How fast repairs go: the constants at the top of `printer.ts`
