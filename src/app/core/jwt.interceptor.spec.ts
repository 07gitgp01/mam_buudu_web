import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { jwtInterceptor } from './jwt.interceptor';

describe('jwtInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([jwtInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { ctrl.verify(); localStorage.clear(); });

  it('ajoute le token famille', () => {
    localStorage.setItem('mb_token', 'famille-jwt');
    http.get('/api/personnes').subscribe();
    const req = ctrl.expectOne('/api/personnes');
    expect(req.request.headers.get('Authorization')).toBe('Bearer famille-jwt');
    req.flush([]);
  });

  it("n'ajoute rien sans session", () => {
    http.get('/api/familles/search').subscribe();
    const req = ctrl.expectOne('/api/familles/search');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush([]);
  });

  it("n'écrase pas le token superadmin", () => {
    localStorage.setItem('mb_token', 'famille-jwt');
    http.get('/api/superadmin/stats', { headers: new HttpHeaders({ Authorization: 'Bearer sa-jwt' }) }).subscribe();
    const req = ctrl.expectOne('/api/superadmin/stats');
    expect(req.request.headers.get('Authorization')).toBe('Bearer sa-jwt');
    req.flush({});
  });
});
