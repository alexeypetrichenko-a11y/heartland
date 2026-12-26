// The books contain acyclic plain records and arrays. Mark only whole
// blocks for reuse, so the index does not grow by one key per tax line.
const sealed = new WeakSet<object>();

function freeze(root: object) {
  const values = Array.isArray(root) ? root : Object.values(root);
  for (const child of values) if (child && typeof child === 'object') freeze(child);
  Object.freeze(root);
}

export function seal<T extends object>(root: T): T {
  if (!sealed.has(root)) {
    freeze(root);
    sealed.add(root);
  }
  return root;
}

export function immutable(root: object) {
  return sealed.has(root);
}
