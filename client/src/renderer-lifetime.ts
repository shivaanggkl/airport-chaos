import type { WebGLRenderer } from 'three';

// A cached page can resume the same flight. Only retire a renderer when its
// owning document is discarded or its view is permanently replaced.
export function ownRenderer(renderer: WebGLRenderer): () => void {
  let released = false;
  const onHide = (event: PageTransitionEvent): void => {
    if (!event.persisted) release();
  };
  function release(): void {
    if (released) return;
    released = true;
    window.removeEventListener('pagehide', onHide);
    renderer.dispose();
    // Renderer.dispose frees three.js caches but leaves the GL context alive.
    // Losing this context doesn't dispose resources shared by other renderers.
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  }
  window.addEventListener('pagehide', onHide);
  return release;
}
