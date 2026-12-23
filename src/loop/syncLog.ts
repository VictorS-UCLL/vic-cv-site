// Turns the loop's reports into a short log. Every number comes from the actual state.

import type { BodyReport, Status } from './reconcile';

const MAX_LINES = 8;

export interface LogLine {
  id: number;
  time: number;
  bodyId: string;
  status: Status;
  text: string;
}

function describe(report: BodyReport): string {
  const { status, inPlace, total, layer, layers } = report;
  if (status === 'OutOfSync') return `${total - inPlace} of ${total} pieces missing`;
  if (status === 'Progressing') return `printing layer ${layer} of ${layers}, ${inPlace} of ${total} pieces in place`;
  return `${inPlace} of ${total} pieces in place`;
}

/**
 * Adds a line when a body changes status. While the status stays the same, the body's last
 * line is updated instead, so one repair takes four lines and not one per tick.
 * Returns the same array when nothing changed, so React can skip the re-render.
 */
export function updateLog(log: LogLine[], reports: BodyReport[], time: number): LogLine[] {
  let next = log;
  for (const report of reports) {
    const text = describe(report);
    const last = next.findLast((line) => line.bodyId === report.bodyId);

    if (last?.status !== report.status) {
      const id = (next.at(-1)?.id ?? 0) + 1;
      next = [...next, { id, time, bodyId: report.bodyId, status: report.status, text }];
    } else if (last.text !== text) {
      next = next.map((line) => (line === last ? { ...line, text } : line));
    }
  }
  return next.length > MAX_LINES ? next.slice(-MAX_LINES) : next;
}
