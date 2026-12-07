import { sleep } from "@/lib/helpers";

/**
 * Every service call goes through here so the demo feels like a real network:
 * a short artificial delay plus occasional, explicit failures that pages must
 * be able to handle (loading / empty / error states).
 */
const BASE_DELAY_MS = 320;

export async function withDelay<T>(value: T, delay = BASE_DELAY_MS): Promise<T> {
  await sleep(delay + Math.random() * 120);
  return value;
}

export async function withMutation<T>(value: T, delay = 420): Promise<T> {
  await sleep(delay + Math.random() * 160);
  return value;
}

/** Throws a demo error; pages should show their error state. */
export function fail(message: string): never {
  throw new Error(message);
}
