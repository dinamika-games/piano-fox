// Which tasks are done, and which one comes next.

import { type PartId, type Task, tasksOf } from "./plan.ts";
import type { Label } from "./label.ts";

export type TaskState = "recorded" | "skipped" | "open";

export function stateOf(task: Task, labels: readonly Label[], skipped: ReadonlySet<string>): TaskState {
  // One which nobody judged yet, or which broke off, does not count.
  if (labels.some((label) => label.task.id === task.id && label.asAsked !== null)) return "recorded";
  return skipped.has(task.id) ? "skipped" : "open";
}

/** The next open task of the part, first after `after`, then from its start. */
export function nextTask(
  part: PartId,
  labels: readonly Label[],
  skipped: ReadonlySet<string>,
  after?: Task,
): Task | undefined {
  const tasks = tasksOf(part);
  const at = after === undefined ? 0 : tasks.indexOf(after) + 1;
  return [...tasks.slice(at), ...tasks.slice(0, at)].find((task) => stateOf(task, labels, skipped) === "open");
}
