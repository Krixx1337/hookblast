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
  cake: icon('<path class="ink blue" d="M4 78h112v8H4z"/><path class="ink dark" d="M12 58h96v20H12z"/><path class="ink yellow" d="M20 40h26v18H20zM74 40h26v18H74z"/><path class="ink red" d="M26 20h20v20H26zM74 20h20v20H74z"/><path class="ink white" d="M26 18h20v8q-5 7-10 0-5 6-10 0zM74 18h20v8q-5 6-10 0-5 7-10 0z"/><path class="ink" d="M36 17V8M84 17V8"/><path class="ink green" d="M50 46V36a10 10 0 0 1 20 0v10z"/><path class="ink" d="M57 38v1M63 38v1"/><path class="spray" d="M55 16V5M65 16V5"/>'),
  bonk: icon('<path class="ink blue" d="M34 30h50v50H34z"/><path class="spray" d="M42 46 54 36M42 60 66 40"/><path class="ink" d="M52 58v2M66 58v2M54 70q5-5 10 0"/><path class="ink yellow" d="m66 30 26-26 6 6-26 26z"/><path class="ink red" d="m78 2 12-6 26 26-8 12z"/><path class="spray" d="M24 36 12 28M22 52H8M28 22 20 10"/>'),
  boomerang: icon('<path class="ink yellow" d="M50 12q7-9 15 0l33 43q6 9-3 15l-6 4q-8 5-14-3L58 45 39 71q-6 8-14 3l-6-4q-9-6-3-15z"/><path class="ink white" d="M27 41 16 55q-6 9 3 15l6 4q8 5 14-3l9-12zM87 41l11 14q6 9-3 15l-6 4q-8 5-14-3l-9-12z"/><path class="spray" d="M6 40Q10 14 32 6M114 50q-2-26-24-40M46 86q12 4 26 0"/>'),
  splash: icon('<path class="ink blue" d="M6 66q9-10 18 0t18 0 18 0 18 0 18 0 18 0v22H6z"/><path class="ink white" d="M60 4q18 22 18 36a18 18 0 0 1-36 0Q42 26 60 4z"/><path class="ink" d="M60 28v20M50 38h20"/><path class="ink blue" d="M24 26q9 11 9 18a9 9 0 0 1-18 0q0-7 9-18zM96 26q9 11 9 18a9 9 0 0 1-18 0q0-7 9-18z"/><path class="spray" d="M34 18 28 8M86 18l6-10"/>'),
  joust: icon('<path class="ink yellow" d="m18 76 66-52 6 8-66 52zM102 76 36 24l-6 8 66 52z"/><path class="ink white" d="m80 20 26-10-14 24zM40 20 14 10l14 24z"/><path class="ink red" d="m60 36 6 10 12 2-9 8 2 12-11-6-11 6 2-12-9-8 12-2z"/><path class="spray" d="M60 10v10M24 46h-10M106 46H96"/>'),
  ricochet: icon('<path class="ink dark" d="M10 10h100v12H10zM98 22h12v58H98z"/><path class="ink yellow" d="M12 76 58 24l38 30-56 26"/><circle class="ink red" cx="38" cy="78" r="9"/><path class="spray" d="M58 14 48 6M58 14l10-8M108 54l8-8M108 54l8 8"/>'),
  moon: icon('<path class="ink yellow" d="M72 10a34 34 0 1 0 0 68 25 25 0 1 1 0-68z"/><circle class="ink white" cx="88" cy="24" r="6"/><circle class="ink white" cx="98" cy="48" r="4"/><circle class="ink blue" cx="80" cy="64" r="9"/><path class="spray" d="M20 22h10M25 17v10M92 78q10-6 14-16"/>'),
  duos: icon('<path class="ink blue" d="M6 68q9-9 18 0t18 0 18 0 18 0 18 0 18 0v20H6z"/><circle class="ink blue" cx="42" cy="46" r="22"/><circle class="ink white" cx="42" cy="46" r="8"/><circle class="ink red" cx="78" cy="46" r="22"/><circle class="ink white" cx="78" cy="46" r="8"/><path class="ink yellow" d="m60 6 5 11 12 1-9 8 3 11-11-6-11 6 3-11-9-8 12-1z"/>'),
  mayhem: icon('<path class="ink yellow" d="M30 34h60v48H30z"/><path class="ink red" d="M30 34h60v12H30zM54 34h12v48H54z"/><path class="ink white" d="m60 4 7 14 15-3-10 12 12 9-16 2-8 12-8-12-16-2 12-9-10-12 15 3z"/><path class="spray" d="M14 28 24 38M106 28 96 38M14 58h10M96 58h10"/>'),
  meteor: icon('<path class="ink red" d="M108 8 44 42l22 24z"/><path class="ink yellow" d="M104 12 52 44l14 14z"/><circle class="ink dark" cx="42" cy="56" r="22"/><circle class="ink red" cx="35" cy="52" r="5"/><circle class="ink red" cx="50" cy="64" r="4"/><path class="spray" d="M84 6 66 20M112 30 92 44M14 78h16"/>'),
  kicker: icon('<path class="ink dark" d="M44 30h44v26H44z"/><path class="ink red" d="M44 30h16v26H44z"/><path class="ink yellow" d="m88 26 26 17-26 17 8-17z"/><path class="spray" d="M36 22Q22 43 36 64M22 14Q4 43 22 72M12 43H4"/>'),
  vortex: icon('<circle class="ink blue" cx="60" cy="45" r="34"/><circle class="ink white" cx="60" cy="45" r="21"/><circle class="ink dark" cx="60" cy="45" r="10"/><path class="spray" d="M60 11a34 34 0 0 1 30 18M94 45a34 34 0 0 1-18 30M60 79a34 34 0 0 1-30-18M26 45a34 34 0 0 1 18-30"/>'),
  blocker: icon('<path class="ink dark" d="M6 54h26v32H6zM88 54h26v32H88z"/><path class="ink blue" d="M32 62h56v24H32z"/><path class="ink white" d="M36 62l8-12 8 12 8-14 8 14 8-12 8 12z"/><path class="ink blue" d="M44 26h32v30H44z"/><path class="spray" d="M51 36 60 29M52 47 68 35"/><path class="ink yellow" d="M10 18q22-10 38 6"/><path class="ink white" d="m42 18 14 6-12 10 3-8z"/><path class="spray" d="M96 22l10-8M100 38h10"/>'),
  volley: icon('<path class="ink white" d="M22 40h9v46h-9z"/><path class="net" d="M31 46h34M31 56h30M31 66h26M42 42v32M53 42v30"/><circle class="ink white" cx="80" cy="38" r="27"/><path class="ink red" d="M76 32 61 19a27 27 0 0 1 26-7z"/><path class="ink blue" d="M84 32l22-2a27 27 0 0 1-8 28z"/><path class="ink yellow" d="M78 42l1 23a27 27 0 0 1-25-20z"/><circle class="ink white" cx="80" cy="36" r="6"/>'),
  fuse: icon('<circle class="ink dark" cx="54" cy="54" r="27"/><path class="spray" d="M38 45a18 18 0 0 1 12-12"/><path class="ink white" d="M61 27l9-8 9 9-9 8z"/><path class="ink" d="M76 23q10-10 18-4"/><path class="ink yellow" d="M96 4l4 10 11-2-7 8 9 7-11 1 2 10-8-7-8 7 2-10-11-1 9-7-7-8 11 2z"/><circle class="ink red" cx="96" cy="20" r="5"/>'),
  football: icon('<path class="ink white" d="M8 86V18h30M8 18l14 14v54"/><path class="net" d="M12 34h10M12 48h10M12 62h10M12 76h10"/><circle class="ink white" cx="78" cy="54" r="27"/><path class="ink dark" d="M78 42l12 9-5 14H71l-5-14z"/><path class="ink" d="M78 42V28M90 51l13-5M85 65l8 12M71 65l-8 12M66 51l-13-5"/><path class="spray" d="M40 40h-8M42 54H30"/>'),
  catch: icon('<circle class="ink yellow" cx="60" cy="45" r="24"/><circle class="ink white" cx="60" cy="45" r="9"/><path class="ink" d="M60 8v20M60 62v20M22 45h20M78 45h20"/><path class="spray" d="M4 82 34 62M86 28 114 8"/>'),
  paint: icon('<path class="ink yellow" d="M60 8q26 26 26 44a26 26 0 0 1-52 0Q34 34 60 8z"/><path class="ink red" d="M4 70q10-8 20 0t20 0 20 0 20 0 20 0 14 0v18H4z"/><path class="spray" d="M48 46q0 12 9 17"/>'),
  playground: icon('<path class="ink green" d="M8 72q52-20 104 0v14H8z"/><path class="ink red" d="M44 68V34a16 18 0 0 1 32 0v34z"/><path class="ink white" d="M44 44h32v10H44z"/><circle class="ink yellow" cx="60" cy="12" r="7"/><path class="spray" d="M30 44 18 36M90 44l12-8M32 24l-8-10M88 24l8-10"/>'),
};
