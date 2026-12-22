import { Mesh, type Container } from 'pixi.js';

/**
 * Frees a tree and its GPU memory. Pixi's own `destroy({ children: true })` keeps every drawing's data,
 * in case it is shared; destroying pieces one by one frees what they own and leaves shared art alone.
 */
export function teardown(view: Container): void {
  for (const child of [...view.children]) teardown(child);
  const geometry = view instanceof Mesh ? view.geometry : undefined;
  view.destroy();
  geometry?.destroy(true);
}
