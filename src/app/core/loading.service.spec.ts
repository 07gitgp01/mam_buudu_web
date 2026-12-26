import { LoadingService } from './loading.service';

describe('LoadingService', () => {
  const flush = () => new Promise<void>(r => queueMicrotask(r));

  it("n'émet pas pendant l'appel à start(), mais juste après", async () => {
    const s = new LoadingService();
    const vus: boolean[] = [];
    s.isLoading$.subscribe(v => vus.push(v));
    s.start();
    expect(vus).toEqual([false]);
    await flush();
    expect(vus).toEqual([false, true]);
  });

  it('reste masqué si la requête finit avant le microtask', async () => {
    const s = new LoadingService();
    const vus: boolean[] = [];
    s.isLoading$.subscribe(v => vus.push(v));
    s.start();
    s.stop();
    await flush();
    await flush();
    expect(vus[vus.length - 1]).toBeFalse();
  });

  it('reste affiché tant qu\'une requête est en cours', async () => {
    const s = new LoadingService();
    const vus: boolean[] = [];
    s.isLoading$.subscribe(v => vus.push(v));
    s.start();
    s.start();
    s.stop();
    await flush();
    await flush();
    expect(vus).toEqual([false, true]);
    s.stop();
    await flush();
    expect(vus).toEqual([false, true, false]);
  });
});
