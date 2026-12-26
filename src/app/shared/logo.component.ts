import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Symbole du logo Mam Buudu (« L'étreinte ») : deux parents dont les bras
 * forment la cour, l'enfant au centre.
 * - `couleur` : vert et terre, pour les fonds clairs ;
 * - `clair` : blanc et terre claire, pour les fonds sombres ;
 * - `theme` : suit la couleur du texte (menus latéraux, clairs ou sombres selon le thème).
 *
 * Le nom « Mam Buudu » est toujours écrit à côté : le symbole est décoratif.
 */
@Component({
  selector: 'app-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size"
      [attr.height]="size"
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M35 84C21 78 15 67 15 52a16.5 16.5 0 0 1 33 0M48 52a16.5 16.5 0 0 1 33 0C81 67 75 78 61 84"
        stroke="currentColor"
        stroke-width="12.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx="31.5" cy="17" r="9" fill="currentColor" />
      <circle cx="64.5" cy="17" r="9" fill="currentColor" />
      <circle class="enfant" cx="48" cy="71" r="8.25" />
    </svg>
  `,
  styles: `
    :host { display: inline-flex; flex-shrink: 0; }
    svg { display: block; }
    .enfant { fill: #B45A1E; }
    :host(.couleur) { color: #15803D; }
    :host(.clair) { color: #FFFFFF; }
    :host(.clair) .enfant { fill: #F3B27A; }
    :host(.theme) .enfant { fill: #D98545; }
  `,
  host: {
    '[class.couleur]': "variante === 'couleur'",
    '[class.clair]': "variante === 'clair'",
    '[class.theme]': "variante === 'theme'",
  },
})
export class LogoComponent {
  @Input() size = 28;
  @Input() variante: 'couleur' | 'clair' | 'theme' = 'couleur';
}
