import { Injectable } from '@angular/core';
import { BehaviorSubject, distinctUntilChanged } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class LoadingService {
  private _count = 0;
  private _subject = new BehaviorSubject<boolean>(false);
  readonly isLoading$ = this._subject.asObservable().pipe(distinctUntilChanged());

  start(): void {
    this._count++;
    this.emettre();
  }

  stop(): void {
    this._count = Math.max(0, this._count - 1);
    this.emettre();
  }

  // Émission différée au microtask suivant : une requête HTTP lancée pendant
  // le premier rendu d'une vue (juste après une navigation) changerait sinon
  // `isLoading$ | async` au milieu du même cycle de détection, ce qui
  // déclenche ExpressionChangedAfterItHasBeenCheckedError. On émet l'état
  // courant (et non `true`) pour qu'un stop() rapide ne laisse pas
  // l'indicateur affiché.
  private emettre(): void {
    queueMicrotask(() => this._subject.next(this._count > 0));
  }
}
