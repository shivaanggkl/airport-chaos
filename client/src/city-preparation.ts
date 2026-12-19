/** Share one time budget across the terrain, scenery and street builders.
 * A task boundary also lets cancellation run when animation frames are suspended.
 */
export function cityPreparationBudget(signal?: AbortSignal): () => Promise<void> {
  signal?.throwIfAborted();
  let started = performance.now();
  return async () => {
    signal?.throwIfAborted();
    if (performance.now() - started < 6) return;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', cancel);
        resolve();
      }, 0);
      function cancel() {
        clearTimeout(timer);
        reject(signal?.reason);
      }
      signal?.addEventListener('abort', cancel, { once: true });
    });
    signal?.throwIfAborted();
    started = performance.now();
  };
}

// Match the winding of a Three.js plane rotated onto XZ. Allocate directly
// in GPU-ready form, including the larger index range of the Dallas grid.
export function terrainGridIndices(columns: number, rows: number, secondTriangleStart: 'topRight' | 'bottomLeft'): Uint16Array | Uint32Array {
  const IndexArray = columns * rows > 65535 ? Uint32Array : Uint16Array;
  // Keep each grid's original first vertex for exact normal accumulation.
  const topRight = secondTriangleStart === 'topRight';
  const indices = new IndexArray((columns - 1) * (rows - 1) * 6);
  let offset = 0;
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const a = row * columns + column;
      const b = a + columns;
      indices[offset++] = a;
      indices[offset++] = b;
      indices[offset++] = a + 1;
      indices[offset++] = topRight ? a + 1 : b;
      indices[offset++] = topRight ? b : b + 1;
      indices[offset++] = topRight ? b + 1 : a + 1;
    }
  }
  return indices;
}
