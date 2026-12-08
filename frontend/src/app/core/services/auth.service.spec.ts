import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { environment } from '../../../environments/environment'
import { TokenResponse } from '../models/auth.model'
import { AuthService } from './auth.service'

describe('AuthService', () => {
  let service: AuthService
  let httpMock: HttpTestingController

  beforeEach(() => {
    localStorage.clear()
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
    service = TestBed.inject(AuthService)
    httpMock = TestBed.inject(HttpTestingController)
  })

  afterEach(() => {
    httpMock.verify()
    localStorage.clear()
    TestBed.resetTestingModule()
  })

  it('deve iniciar sem sessão autenticada', () => {
    expect(service.isAuthenticated()).toBe(false)
    expect(service.currentUser()).toBeNull()
    expect(service.userRole()).toBeNull()
  })

  it('deve persistir token e usuário ao efetuar login e limpar no logout', () => {
    const mockResponse: TokenResponse = {
      access_token: 'jwt-token-teste',
      token_type: 'bearer',
      usuario: {
        IDUsuario: 7,
        Nome: 'Maria Leitora',
        Email: 'maria@estante.dev',
        Login: 'marialeitora',
        Perfil: 'LEITOR',
        Ativo: true,
        CriadoEm: '2026-12-06T12:00:00Z',
      },
    }

    service.login({ Login: 'marialeitora', Senha: 'secret' }).subscribe((res) => {
      expect(res.access_token).toBe('jwt-token-teste')
    })

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`)
    expect(req.request.method).toBe('POST')
    req.flush(mockResponse)

    expect(service.isAuthenticated()).toBe(true)
    expect(service.userRole()).toBe('LEITOR')
    expect(service.getToken()).toBe('jwt-token-teste')

    service.logout()
    expect(service.isAuthenticated()).toBe(false)
    expect(service.getToken()).toBeNull()
    expect(service.currentUser()).toBeNull()
  })
})
