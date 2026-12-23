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

`reconcile(desired, actual)` runs 20 times a second. It lists the missing pieces and returns the
next few to print, lowest layer first. It is a pure function: same input, same output, and it
changes nothing. That makes it easy to test.

**It reacts to state, not to events.** Nobody tells the loop that a smash happened. It only sees
that pieces are missing. So a second smash halfway through a repair needs no special code: on the
next tick more pieces are missing, and the loop carries on from there.

The log uses Argo CD's words, simplified to one status per body. (Argo CD itself tracks sync and
health separately.)

`OutOfSync` pieces missing, repair not started → `Progressing` printing → `Synced` all in place,
last pieces still hot → `Healthy` all in place and cold

## The data flow

```
system.ts ──► reconcile() ──► print actions ──► world.ts ──► actual state ──► renderer
 desired          ▲                                              │
                  └──────────────── compared again ──────────────┘
```

- `world.ts` is the only code that changes the actual state. Every frame it moves the planet,
  the meteor and the debris, and it runs the loop on its fixed tick.
- The tick does not depend on the frame rate, so a repair takes as long at 30 fps as at 144.
- `src/scene/` reads the actual state and draws it. It decides nothing.
- `src/loop/` does not import Three.js or React. The tests run without a browser.

## Drawing hundreds of pieces

All pieces of a body are the same wedge shape, stretched to the width of their layer. The graphics
card draws them in one go (instancing). A missing piece is drawn with size zero. The orange line
is a second shape, drawn only where a piece was placed less than 0.35 seconds ago.

## The page and the scene

For now `src/pages/index.astro` is a bare test page that loads the scene as one React component.
A click on the planet or the button calls `launchMeteor()`. The log comes back the other way, as
ordinary text. React re-renders only when the log changes, never per frame.

## Where to change things

- Add or resize a body: `src/data/system.ts`
- How the smash feels: the constants at the top of `src/loop/world.ts`
- How fast repairs go: the constants at the top of `src/loop/reconcile.ts`
