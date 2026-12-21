export const markFields = [
  ['positive', 'Positive', '+ve'],
  ['negative', 'Negative', '-ve'],
  ['neutral', 'Neutral', 'Neutral']
];

export function overrideEnabled(question) {
  return Boolean(Number(question.weightage_override));
}

export function enteredMarks(values) {
  const patch = {};
  for (const [name] of markFields) {
    const raw = values?.[name];
    if (raw == null || String(raw).trim() === '') continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error('Enter a finite number for marks.');
    patch[`${name}_marks`] = value;
  }
  return patch;
}

export function markRow(segmentId, type, question) {
  const questionId = type === 'MCQ' ? question.mcq_question_id : question.programming_question_id;
  return {
    segmentId, type, questionId, question,
    key: `${segmentId}-${type}-${questionId}`,
    label: `${type} #${questionId}`
  };
}

// Compare against the last successful write, even when React hasn't rendered it yet.
export function createMarkQueue() {
  const pending = new Map();
  return (row, patch, save, { force = false } = {}) => {
    const previous = pending.get(row.key);
    const saved = previous?.saved ?? { ...row.question };
    const task = (previous?.task ?? Promise.resolve()).catch(() => {}).then(async () => {
      const changes = force ? patch : Object.fromEntries(Object.entries(patch).filter(([field, value]) =>
        value === null ? saved[field] != null : saved[field] == null || saved[field] === '' || Number(saved[field]) !== value
      ));
      if (Object.keys(changes).length) {
        await save(row, changes);
        Object.assign(saved, changes);
      }
      return changes;
    }).finally(() => {
      if (pending.get(row.key)?.task === task) pending.delete(row.key);
    });
    pending.set(row.key, { task, saved });
    return task;
  };
}

export async function applyBulkMarks(rows, patch, confirm, write) {
  const count = rows.filter(row => !overrideEnabled(row.question)).length;
  if (count && !await confirm({
    title: 'Enable score overrides?',
    message: `Applying marks to ${rows.length} questions will enable overrides on ${count}. Blank fields keep their existing values.`,
    confirmText: 'Enable and apply'
  })) return null;

  // A blur save may have completed during confirmation, leaving the row snapshot stale.
  const results = await Promise.allSettled(rows.map(row => write(row, {
    ...patch,
    ...(!overrideEnabled(row.question) ? { weightage_override: 1 } : {})
  }, { force: true })));
  return rows.map((row, index) => ({ row, ...results[index] }));
}
