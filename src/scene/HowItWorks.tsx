import { useRef } from 'react';

/** What you see here, and what that is called in a real cluster. */
const ROWS: [here: string, there: string][] = [
  ['A list in my code says which planets and moons exist.', 'Git, the desired state'],
  ['Twenty times per second, a loop looks for what is missing or out of place.', 'The reconcile loop'],
  ['You smash a planet, and a nozzle prints it again.', 'Self-heal'],
  ['You drag a planet away, and it comes back.', 'Drift that is corrected'],
  ['First the star is rebuilt, then the planets, then the moons.', 'Sync waves'],
  ['When the star goes down, the loop goes with it, because it ran there. One script starts it again.', 'Bootstrap'],
  ['You ship a bad version of Cloud Ops. One part gets it first, it fails, and the old one comes back.', 'Canary release'],
  ['In Explore, chaos mode throws meteors at everything, on purpose.', 'Chaos engineering'],
  ['Cloud Ops and Ticketing are still being printed, because I still work on them.', 'Progressing'],
];

/** A button, and the window that it opens. */
export function HowItWorks() {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  function open() {
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0); // on a phone it would start at the bottom, at the button
  }
  return (
    <>
      <button className="how" type="button" onClick={open}>
        How it works
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="how-title"
        onClick={(event) => event.target === dialog.current && close()} // next to the window
        onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()} // only closes this, not Explore mode
      >
        <div>
          <h2 id="how-title">Argo CD, with planets</h2>
          <p>
            In my homelab I use Argo CD. What should run there is written down in Git, and Argo CD keeps comparing that
            with what really runs. When something is different, it repairs it. This star system imitates that, so you
            can watch it happen.
          </p>
          <table>
            <thead>
              <tr>
                <th>Here</th>
                <th>In a real cluster</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([here, there]) => (
                <tr key={there}>
                  <td>{here}</td>
                  <td>{there}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            The commands here are only buttons. But that script is a real one: when my laptop dies, I reinstall Talos and
            run it, and Argo CD rebuilds the rest.
          </p>
          <button className="close" type="button" onClick={close}>
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}
