// Owner: P4 · Records and launch
// Runs writes at the same time without leaving any behind: waits for every promise to finish, then throws the first
// failure. Promise.all would return on the first failure while other creates were still running, and their records
// could miss the progress save that stops a retry from creating them again.

/** Resolves to every value, in order, once all have finished; rejects with the first failure after all have finished. */
export async function settleAll(promises) {
  const settled = await Promise.allSettled(promises);
  const failed = settled.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
  return settled.map((r) => r.value);
}
