// Turns the loop's reports into a short log. Every number comes from the actual state.

import type { BodyReport, Status } from './reconcile';

const MAX_LINES = 10;

export interface LogLine {
  id: number;
  time: number;
  bodyId: string;
  status: Status;
  text: string;
}

function describe(report: BodyReport): string {
  const { status, inPlace, total, layer, layers, drift, waitingFor } = report;
  if (drift > 0) return `${drift.toFixed(2)} off its orbit${status === 'Progressing' ? ', moving back' : ''}`;
  if (status === 'OutOfSync') {
    return `${total - inPlace}/${total} pieces missing${waitingFor ? `, waiting for ${waitingFor}` : ''}`;
  }
  if (status === 'Progressing') return `layer ${layer}/${layers}, ${inPlace}/${total} pieces`;
  return `${inPlace}/${total} pieces in place`;
}

/**
 * Adds a line when a body changes status. While the status stays the same, the body's last
 * line is updated instead, so one repair takes four lines and not one per tick.
 * Returns the same array when nothing changed, so React can skip the re-render.
 */
export function updateLog(log: LogLine[], reports: BodyReport[], time: number): LogLine[] {
  let next = log;
  const lastLine = (bodyId: string) => next.findLast((line) => line.bodyId === bodyId);

  for (const report of reports) {
    const text = describe(report);
    const last = lastLine(report.bodyId);

    if (last?.status !== report.status) {
      const id = (next.at(-1)?.id ?? 0) + 1;
      next = [...next, { id, time, bodyId: report.bodyId, status: report.status, text }];
    } else if (last.text !== text) {
      next = next.map((line) => (line === last ? { ...line, text } : line));
    }
  }

  if (next === log) return log;
  // Old lines scroll away, but never the last line of a body. It says how that body is now,
  // and without it the next tick would think the status had changed.
  const oldest = next.length - MAX_LINES;
  return next.filter((line, i) => i >= oldest || line === lastLine(line.bodyId));
}
