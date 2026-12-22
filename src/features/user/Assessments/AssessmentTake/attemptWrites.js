// A newer answer supersedes failures for the same question. Different questions
// can save concurrently, but no write may overtake its predecessor.
export function createAttemptWrites() {
  const pending = new Map();
  const failed = new Map();
  const drafts = new Map();

  function cancelDraft(id) {
    clearTimeout(drafts.get(id)?.timer);
    drafts.delete(id);
    failed.delete(id);
  }

  function enqueue(id, send, retry = true) {
    cancelDraft(id);
    const previous = pending.get(id);
    const request = (previous || Promise.resolve()).catch(() => {}).then(send).then(response => {
      if (!response.ok) throw new Error('Unable to save assessment. Please retry.');
      return response;
    });
    pending.set(id, request);
    request.then(() => {
      if (pending.get(id) === request) pending.delete(id);
    }, () => {
      if (pending.get(id) !== request) return;
      pending.delete(id);
      if (retry) failed.set(id, send);
    });
    return request;
  }

  function schedule(id, code, send, onError) {
    cancelDraft(id);
    const timer = setTimeout(() => enqueue(id, send).catch(onError), 3000);
    drafts.set(id, {timer, send});
  }

  async function flush() {
    for (const [id, send] of failed) enqueue(id, send);
    for (const [id, {send}] of drafts) enqueue(id, send);
    await Promise.all(pending.values());
  }

  function dispose() {
    for (const id of drafts.keys()) cancelDraft(id);
  }

  return { enqueue, schedule, flush, dispose };
}
