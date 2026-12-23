import type { MatchMode } from './match';

/** Drawings that only the menus use. */

const letters = (word: string): string => [...word].map((letter, index) => `<i style="--n:${index}">${letter}</i>`).join('');

/** Lettering that bobs like the logo does. Words stay whole. */
export const wobbly = (text: string): string => `<span class="wobbly" aria-label="${text}">${text.split(' ').map((word) => `<span>${letters(word)}</span>`).join(' ')}</span>`;

export const LOGO = `<h1 class="logo" aria-label="Hookblast Party">
  <span class="hook">${letters('Hook')}</span><span class="blast">${letters('blast')}</span><em>Party</em></h1>`;

export const WAVES = '<div class="waves"><i></i><i></i></div>';

/** The comic flash of a good hit. */
export const IMPACT = `<svg class="impact" viewBox="-100 -100 200 200" aria-hidden="true"><path fill="#ff9a1f" d="${star(17, 98, 46)}"/><path fill="white" d="${star(13, 78, 34)}"/></svg>`;

/** Uneven spikes, so it looks drawn rather than stamped. */
function star(points: number, outer: number, inner: number): string {
  const corners = Array.from({ length: points * 2 }, (_, index) => {
    const reach = index % 2 ? inner : outer * (0.74 + 0.26 * ((index * 0.618) % 1));
    const angle = (index * Math.PI) / points;
    return `${(Math.cos(angle) * reach).toFixed(1)} ${(Math.sin(angle) * reach).toFixed(1)}`;
  });
  return `M${corners.join('L')}Z`;
}

const icon = (inner: string): string => `<svg viewBox="0 0 120 90" aria-hidden="true">${inner}</svg>`;

/** `ink` outlines, and the fills are the park's colours. */
export const ICONS: Readonly<Record<MatchMode, string>> = {
  quick: icon('<path class="ink yellow" d="M70 4 26 50h26l-9 36 48-50H64z"/><path class="spray" d="M18 20h14M10 36h12M96 62h14M88 76h12"/>'),
  dry: icon('<circle class="ink white" cx="60" cy="42" r="27"/><path class="ink red" d="M41 23a27 27 0 0 1 38 0L68 34a11 11 0 0 0-16 0zM41 61a27 27 0 0 0 38 0L68 50a11 11 0 0 1-16 0z"/><circle class="ink blue" cx="60" cy="42" r="11"/><path class="ink blue" d="M6 66q9-10 18 0t18 0 18 0 18 0 18 0 18 0v22H6z"/><path class="spray" d="M24 34 14 22M96 34l10-12"/>'),
  volley: icon('<path class="ink white" d="M22 40h9v46h-9z"/><path class="net" d="M31 46h34M31 56h30M31 66h26M42 42v32M53 42v30"/><circle class="ink white" cx="80" cy="38" r="27"/><path class="ink red" d="M76 32 61 19a27 27 0 0 1 26-7z"/><path class="ink blue" d="M84 32l22-2a27 27 0 0 1-8 28z"/><path class="ink yellow" d="M78 42l1 23a27 27 0 0 1-25-20z"/><circle class="ink white" cx="80" cy="36" r="6"/>'),
  fuse: icon('<circle class="ink dark" cx="54" cy="54" r="27"/><path class="spray" d="M38 45a18 18 0 0 1 12-12"/><path class="ink white" d="M61 27l9-8 9 9-9 8z"/><path class="ink" d="M76 23q10-10 18-4"/><path class="ink yellow" d="M96 4l4 10 11-2-7 8 9 7-11 1 2 10-8-7-8 7 2-10-11-1 9-7-7-8 11 2z"/><circle class="ink red" cx="96" cy="20" r="5"/>'),
  football: icon('<path class="ink white" d="M22 40h9v46h-9z"/><path class="net" d="M31 46h34M31 56h30M31 66h26M42 42v32M53 42v30"/><circle class="ink white" cx="80" cy="38" r="27"/><path class="ink red" d="M76 32 61 19a27 27 0 0 1 26-7z"/><path class="ink blue" d="M84 32l22-2a27 27 0 0 1-8 28z"/><path class="ink yellow" d="M78 42l1 23a27 27 0 0 1-25-20z"/><circle class="ink white" cx="80" cy="36" r="6"/>'),
  catch: icon('<circle class="ink white" cx="60" cy="42" r="27"/><path class="ink red" d="M41 23a27 27 0 0 1 38 0L68 34a11 11 0 0 0-16 0zM41 61a27 27 0 0 0 38 0L68 50a11 11 0 0 1-16 0z"/><circle class="ink blue" cx="60" cy="42" r="11"/><path class="ink blue" d="M6 66q9-10 18 0t18 0 18 0 18 0 18 0 18 0v22H6z"/><path class="spray" d="M24 34 14 22M96 34l10-12"/>'),
  paint: icon('<circle class="ink white" cx="60" cy="42" r="27"/><path class="ink red" d="M41 23a27 27 0 0 1 38 0L68 34a11 11 0 0 0-16 0zM41 61a27 27 0 0 0 38 0L68 50a11 11 0 0 1-16 0z"/><circle class="ink blue" cx="60" cy="42" r="11"/><path class="ink blue" d="M6 66q9-10 18 0t18 0 18 0 18 0 18 0 18 0v22H6z"/><path class="spray" d="M24 34 14 22M96 34l10-12"/>'),
  playground: icon('<path class="ink green" d="M8 72q52-20 104 0v14H8z"/><path class="ink red" d="M44 68V34a16 18 0 0 1 32 0v34z"/><path class="ink white" d="M44 44h32v10H44z"/><circle class="ink yellow" cx="60" cy="12" r="7"/><path class="spray" d="M30 44 18 36M90 44l12-8M32 24l-8-10M88 24l8-10"/>'),
};
