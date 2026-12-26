/** Tracés du logo (« L'étreinte ») dans un carré de 96, comme `app-logo`. */
const BRAS =
  'M35 84C21 78 15 67 15 52a16.5 16.5 0 0 1 33 0M48 52a16.5 16.5 0 0 1 33 0C81 67 75 78 61 84';

/** Logo en SVG autonome, pour les pages imprimées hors d'Angular. */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="44" height="44" fill="none" aria-hidden="true"><path d="${BRAS}" stroke="#15803D" stroke-width="12.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="31.5" cy="17" r="9" fill="#15803D"/><circle cx="64.5" cy="17" r="9" fill="#15803D"/><circle cx="48" cy="71" r="8.25" fill="#B45A1E"/></svg>`;

/**
 * Ajoute un bandeau « logo + Mam Buudu » au-dessus d'un arbre exporté (PNG ou
 * PDF). L'arbre lui-même n'est pas recouvert.
 */
export function ajouterBandeauLogo(arbre: HTMLCanvasElement, fond: string, echelle: number): HTMLCanvasElement {
  const hauteur = Math.round(64 * echelle);
  const sortie = document.createElement('canvas');
  sortie.width = arbre.width;
  sortie.height = arbre.height + hauteur;
  const ctx = sortie.getContext('2d');
  if (!ctx) return arbre;

  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, sortie.width, sortie.height);
  ctx.drawImage(arbre, 0, hauteur);

  ctx.save();
  ctx.translate(16 * echelle, 12 * echelle);
  ctx.scale((40 * echelle) / 96, (40 * echelle) / 96);
  ctx.strokeStyle = '#15803D';
  ctx.lineWidth = 12.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(BRAS));
  const point = (x: number, y: number, r: number, couleur: string) => {
    ctx.fillStyle = couleur;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  point(31.5, 17, 9, '#15803D');
  point(64.5, 17, 9, '#15803D');
  point(48, 71, 8.25, '#B45A1E');
  ctx.restore();

  ctx.fillStyle = '#0E3B24';
  ctx.font = `600 ${20 * echelle}px Poppins, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText('Mam Buudu', 66 * echelle, 33 * echelle);
  return sortie;
}
