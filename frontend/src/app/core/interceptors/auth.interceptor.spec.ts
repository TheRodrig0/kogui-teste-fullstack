import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import { environment } from '../../../environments/environment'
import { AuthService } from '../services/auth.service'
import { authInterceptor } from './auth.interceptor'

describe('authInterceptor', () => {
  let http: HttpClient
  let httpMock: HttpTestingController
  let authServiceMock: {
    getToken: ReturnType<typeof vi.fn>
    logout: ReturnType<typeof vi.fn>
  }
  let router: Router

  beforeEach(() => {
    authServiceMock = {
      getToken: vi.fn().mockReturnValue('token-jwt'),
      logout: vi.fn(),
    }

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authServiceMock },
      ],
    })

    http = TestBed.inject(HttpClient)
    httpMock = TestBed.inject(HttpTestingController)
    router = TestBed.inject(Router)
    vi.spyOn(router, 'navigate').mockResolvedValue(true)
  })

  afterEach(() => {
    httpMock.verify()
    vi.restoreAllMocks()
    TestBed.resetTestingModule()
  })

  it('NÃO deve fazer logout nem navegar para /entrar quando 401 vier de /auth/login', () => {
    let erroCapturado: unknown
    http.post(`${environment.apiUrl}/auth/login`, { login: 'x', senha: 'y' }).subscribe({
      error: (err) => {
        erroCapturado = err
      },
    })

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`)
    req.flush({ detail: 'Credenciais inválidas' }, { status: 401, statusText: 'Unauthorized' })

    expect(erroCapturado).toBeTruthy()
    expect(authServiceMock.logout).not.toHaveBeenCalled()
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('deve fazer logout e navegar para /entrar quando 401 vier de outras rotas da API', () => {
    let erroCapturado: unknown
    http.get(`${environment.apiUrl}/favoritos`).subscribe({
      error: (err) => {
        erroCapturado = err
      },
    })

    const req = httpMock.expectOne(`${environment.apiUrl}/favoritos`)
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-jwt')
    req.flush({ detail: 'Sessão expirada' }, { status: 401, statusText: 'Unauthorized' })

    expect(erroCapturado).toBeTruthy()
    expect(authServiceMock.logout).toHaveBeenCalledTimes(1)
    expect(router.navigate).toHaveBeenCalledWith(['/entrar'])
  })
})
