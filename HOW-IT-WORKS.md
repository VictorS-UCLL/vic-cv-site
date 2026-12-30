# How it works

The page is an ordinary CV in static HTML. Behind it runs a small star system. A planet is a stack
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

You shoot one with Ctrl+click, or by holding a finger on a planet (`trigger.ts`). `impact.ts` does the
rest in two steps, and nothing is left standing:

1. **The tunnel.** The meteor flies in a straight line and goes in exactly where you clicked. Every
   piece within reach of that line breaks off. Through the middle that is a long tunnel, near the
   edge only a short cut through the side.
2. **The burst.** Once the meteor is out on the other side, all remaining pieces come loose.

There is no physics engine, only four rules: chunks are pushed away from the tunnel and hardest near
the impact, small chunks fly faster than big ones, the cloud drifts along the path of the meteor,
and a hit off the centre makes the cloud spin.

## When you throw a planet

Let go of a planet while your hand moves and it flies on (`drift.ts`). Thrown softly, it slows down
and the loop moves it back. Thrown hard, it leaves the screen and loses all its pieces. Nobody tells
the loop: it sees a planet without pieces and prints a new one, just like Kubernetes replaces a pod
that is gone. A planet that hits another one on the way breaks both. The star is too heavy to break.

How hard counts as hard is decided by the page (`throwing.ts`), because it depends on your screen:
fast enough to cross it within a second.

## Planets that are still being printed

A project that isn't finished has `printed` in `system.ts`, from 0 to 1. Its planet has only that many
layers, and the loop never calls it done: once everything is there, it asks for the top layer again and
again, the oldest piece first. So the nozzle goes round and the status stays `Progressing`. Delete that
one line when the project is done, and the loop prints the rest.

## The moons are skills

Every skill is a small body that circles the projects where I used it. `src/data/skills.ts` is the
only list: the page prints it, and `moons.ts` makes the moons from it. A moon has pieces, a printer
and a status like any other body, so almost nothing else had to change. Only two things are special:

- It goes where its planet goes, also when you drag that planet away (`homeOf` in `state.ts`).
- When its planet has no pieces left, it breaks up too (`loseMoons` in `impact.ts`). That looks at
  what is there, not at what happened, so one rule covers a meteor, a throw and the black hole.

Pieces of a moon bounce off planets and other moons (`bounce.ts`). A big and fast one also knocks a
small crater in the ground of a planet. No code repairs craters: the loop sees a planet with five pieces missing, and
the printer puts them back. The nozzle comes from the side for that, because the rest of the planet
is in the way.

A moon is one wave later than its planet, so it is rebuilt after it, without a nozzle. Its name only
shows up close, on the outside of its orbit (`Labels.tsx`).

Every planet has its real moons, with their real photos, in the real order (`REAL` in `moons.ts`). Jupiter
has Io, Europa, Ganymede and Callisto, and Pluto has all five. The Moon and Charon have their real size
next to their planet. The others would be too small to see there, so they are only to scale with each
other, and the tiny ones are bigger than that. Mercury has no moons, and Earth and Mars not enough, so the
skills that are left get random ones. The star never has any: whatever circles a star is a planet. They are only random in `moons.ts`: every visitor
sees the same.

Moons go around in pairs on opposite sides of the planet, so two never meet, and the outer ones are
slower, as Kepler found. Only Triton goes the wrong way round, like the real one.

## When the star goes down

Hit the star, or run the command in Explore mode, and it falls in on itself and explodes. A shockwave runs outwards and
rips off moons and crust, and then a black hole swallows the rest. All of that is damage, and it lives in
`blackHole.ts`. You see it from the front row (`frontRow` in `view.ts`), wherever you were. The rebuild is the same loop as always. It has two rules
about when a body may be printed, and it checks them on every tick instead of using a timer:

1. The space is clear: none of its debris is still flying, and there is no black hole.
2. Every body in a lower wave is healthy. The star is wave 0, the planets are wave 1, and their
   moons are wave 2.

While the world ends there are no names on the screen. After that, a body gets its name back when its own
rebuild starts, not while it still waits for others (`isLost`).

**The loop goes down with the star.** The real Argo CD runs inside the cluster, so if the laptop dies, the
loop dies with it. Here it is the same (`isLoopUp` in `state.ts`): after the black hole nothing comes back,
however long you wait. For vicLab I would reinstall Talos and run `bootstrap/install.sh`. Here that is a
button, which calls `startLoop` in `world.ts`. Nothing real runs. From there the loop does the rest.

**Chaos mode** (`chaos.ts`) throws random meteors at moons, never at the star. In between come five with a story:
something that really happened (`src/data/incidents.ts`), at the planet of that project. The camera goes there
first. Nothing tells the loop about it: it just finds more broken things than usual. The button is only there in
Explore mode, and leaving Explore stops the meteors.

## When you ship a bad version

The button is only there while you read about Cloud Ops, above the other buttons. It plays what Argo Rollouts did
in my own test (`release.ts`):

1. **Canary.** One in five gets the new version. So the top fifth of the planet is taken away, and printed again in grey.
2. **Check failed.** Its requests go wrong, and crumbs fall off. The real check asks Prometheus every 30 seconds.
3. **Rolled back.** The new version breaks off, and the old one is printed again.

`release.ts` only takes pieces away. The loop does all the printing, as always. A piece doesn't know its version:
`isNewVersion` in `state.ts` works it out from where it is and when it was printed. On a small screen the button
is in Explore mode, because there are no planets next to the CV there.

**The caption** says what the loop is doing, with the word that Argo CD has for it, in the picture itself
(`explain.ts` and `Caption.tsx`). Like the loop, it only looks at what is there now. The names of the planets
make room for it. The window behind "How it works" puts this and Argo CD next to each other.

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

A planet is cut into layers, wedges and rings. All pieces of a ring share one straight shape, and the
graphics card bends each one to its own place in the ball (`bend` in `surface.ts`). So hundreds of
pieces are drawn in one go (instancing) and still make a perfectly round planet. When something
breaks, `fracture()` picks random pieces as seeds and every other broken piece sticks to the nearest
seed. Each group flies off as one lump, and `bend` makes its cuts ragged, like broken rock.

**Real pictures.** The planets and the sky are photographs, and craters come from measured heights.
Every point remembers where on the planet it belongs, so a piece that flies off keeps its part of the
map. Only the star is worked out by a formula, because there is no map of vicLab.
`scripts/textures.mjs` made the files, and `src/textures/CREDITS.md` says where they come from.

**The nozzle** is built from parts like a real one: turned on a lathe or cut out of a plate
(`hotend.ts`), and put together in `Nozzle.tsx`. Its tip is always exactly where the printer is laying.

**The black hole bends light.** For every pixel around it, `BlackHole.tsx` works out from which part
of the sky its light really came, and shows that part.

## How the page and the scene talk to each other

`src/pages/index.astro` turns `src/data/cv.ts` into HTML when the site is built. The page is complete
without the scene. `SceneLoader.tsx` fetches the 3D code afterwards. Then the graphics card has to
prepare. It does that in the background (`Studio` in `Lights.tsx`), and the scene stays hidden until it is
done.

**On a small screen** (narrower than 60rem: phones, and tablets held upright) the page is only the CV. The scene isn't even
downloaded. "Explore the planets" opens it over the whole window, with the loading screen in between the first time.

**Explore mode has its own address**, `#explore` (`exploring.ts`). So the way in is a normal link, and the back button of a
phone brings you back to the CV. On a laptop it works the same.

**Light and shadows.** Every planet gets its light from the side of the star, and its moons get the same
(`lightFor` in `sun.ts`). There are two kinds of shadows:

- Of a whole planet or moon. That is a ball, so the graphics card works out for every pixel whether a ball
  stands between it and the light (`pastOthers` in `surface.ts`). That is sharp from any distance, and costs
  almost nothing.
- Of everything else: broken pieces, meteors and the nozzle. Those have to be drawn from the side of the light
  first (`MainLight` in `Lights.tsx`). It only happens while there is something like that around the planet you
  are looking at. When you see everything, a nozzle counts as a simple rod.

`quality.ts` keeps an eye on how long the frames take. When a computer can't keep up, it draws fewer
pixels, step by step, and in the end no shadows. If a step doesn't help, it takes it back.

On a first visit with a laptop you see a loading screen in the meantime (`Loader.astro`): vicLab is printed, and flies to
its place. It shows the real progress, never takes longer than 6 seconds, and you can skip it. In Explore mode there is nothing behind
it yet, so there it stays until the scene is ready, or you go back. Without
JavaScript or 3D it is never there. There are five points of contact:

| On the page | What it does |
|---|---|
| the order of the projects | From the star outwards, like the planets, so scrolling is one journey (`order.test.ts`) |
| `data-body="dotquest"` on a project | Works both ways. `pageHooks.ts` sees which project is in the middle of the window, and `CameraRig.tsx` turns to that body. Click a body, and `goToProject` scrolls the page to its project |
| class `has-scene` on `<html>` | Set before the first paint if the browser can do 3D. It makes room for the scene. If loading fails, it is removed and the CV stands alone |
| events `scene-progress` and `scene-opened` | For the loading screen: how far the scene is, and where the star is in the first picture |
| class `exploring` on `<html>` | Explore mode. The CV fades out, the planets move to the middle and you see everything you can do. The page never scrolls, so you come back to the same spot |

The other way round, the scene only gives the page text: the names, which are real buttons, and the
status under them. React re-renders when that text changes, never per frame. If someone's system asks
for less motion, the planets stand still, and the camera cuts to a planet instead of flying there. Smashing still works.

**The camera** never flies in a straight line, because the star could be in the way. It keeps a distance
from the star and a direction, and changes those, so every trip is a piece of a spiral (`fly` in
`view.ts`). While you look at one planet, others that get between its moons fade away (`Focus.tsx`,
and `outside` in `surface.ts` for why you don't see the rock inside them).

## How it gets online

The `Dockerfile` tests and builds the site, and puts only the result in an image with a small web server
(`nginx.conf`). GitHub does that for every pull request, and tries the image as strictly as the cluster would.
After a merge to `main` it publishes the image, with a number that counts up and the commit as its tag
(`.github/workflows/image.yml`). My homelab, vicLab, decides which one runs: Renovate opens a pull request there.

After publishing, a second job signs the image with a GitHub attestation: proof that this exact image was built by
this workflow, from this commit. There is no key to keep safe, because GitHub vouches for the run. It proves where
the image comes from, not that the code is good. The cluster doesn't check it yet, so for now it's there for visitors.

"How this page got to you" (`src/components/Trail.astro`) shows that whole way. The workflow passes the commit and the
number of the run to the build. Without those the part is left out, so you don't see it with `npm run dev`. To see it:

```bash
PUBLIC_COMMIT=$(git rev-parse HEAD) PUBLIC_COMMIT_DATE=2026-12-26 PUBLIC_RUN_ID=1 PUBLIC_RUN_NUMBER=21 npm run dev
```

## When vicLab is really down

The site runs on one laptop. When that is off, Cloudflare has nobody to ask, and visitors would get its error page. So there
is a small program at Cloudflare in between, a Worker (`worker/index.ts`). It sends every visit to vicLab first. Only
when that gives an error, or no answer within 5 seconds, it hands out its own copy of the site.

- **The same page.** GitHub takes the files out of the container image after every merge (`backup` in `image.yml`), so there
  is no second website to maintain. The copy can be a bit newer than vicLab, which waits for the pull request of Renovate.
- **It says so.** The Worker puts the class `from-backup` on `<html>`. With that, the page shows a line under my links, and
  hides "How this page got to you", because the copy didn't come from my laptop. The scene leaves the star out of the
  desired state, so the loop doesn't print it, and repairs everything else as always.
- **Back by itself.** The browser may not keep the copy, so the next visit after the outage gets the real page.
- **The photos and scripts** (`_astro/`) come from Cloudflare's copy when it has them. Their names contain a piece of their
  contents, so it is the same file. vicLab can be a version behind, and then its page needs files that the copy doesn't
  have. Those come from vicLab. Every file counts for the free limit of 100,000 requests a day, not only the page.

Set up once, by hand:

1. `bash .github/repo-settings/apply.sh` makes the environment `cloudflare`, which only `main` can use.
2. In Cloudflare, make an API token with one permission: Account, Workers Scripts, Edit. Only for this account. Put it in that
   environment as the secret `CLOUDFLARE_API_TOKEN`.
3. Make the repository variable `CLOUDFLARE_ACCOUNT_ID`. From then on, every merge updates the copy.
4. After the first time: in Cloudflare, add the route `vic-lab.dev/*` to the Worker `vic-cv-site-backup`, and choose
   **Fail open**. Then the site works without the Worker when the free limit is reached. This is the step that puts it live,
   and removing the route is the way back.

To try it on your computer: `npm run build`, copy `dist` to `worker/site`, and run `npm ci` and `npm run dev` in `worker/`. Nothing
answers on port 8080, so you see the backup copy.

## The settings of the repo

The settings of the GitHub repo are code too: `.github/repo-settings/`, with one script that applies them.

## Where to change things

- The text of the CV: `src/data/cv.ts`. Colours and layout: `src/styles/page.css`
- The logo, for the menu and the browser tab: `src/logo.svg`
- The skills, and which projects they belong to: `src/data/skills.ts`. Their moons: `src/data/moons.ts`
- Add or resize a body: `src/data/system.ts`. What it looks like: `LOOKS` in `src/scene/surface.ts`.
  A project in `cv.ts` points to its body with `bodyId`
- How a smash feels: the constants at the top of `impact.ts` and `debris.ts`
- The supernova and black hole: the constants at the top of `blackHole.ts`
- Chaos mode: its stories in `src/data/incidents.ts`, its timing at the top of `chaos.ts`
- The bad version: the constants at the top of `release.ts`. Its texts, and all others: `explain.ts`
- How fast repairs go: the constants at the top of `printer.ts` and `drift.ts`
- What visitors see when vicLab is down: `worker/index.ts`, and `DOWN_FOR_REAL` in `src/loop/explain.ts`
- Where the camera stands: `src/scene/view.ts`. How hard you have to throw: `src/scene/throwing.ts`
- The parts of the nozzle: `src/scene/hotend.ts`
