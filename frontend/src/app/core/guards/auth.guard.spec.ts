import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router'
import { PerfilUsuario } from '../models/auth.model'
import { AuthService } from '../services/auth.service'
import { authGuard, roleGuard } from './auth.guard'

describe('Auth Guards', () => {
  const dummyRoute = {} as ActivatedRouteSnapshot
  const dummyState = {} as RouterStateSnapshot

  function setup(authenticated: boolean, role: PerfilUsuario | null) {
    const authMock = {
      isAuthenticated: signal(authenticated),
      userRole: signal<PerfilUsuario | null>(role),
    }

    const routerMock = {
      createUrlTree: (commands: string[]) =>
        ({ toString: () => commands.join('/') }) as unknown as UrlTree,
    }

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authMock },
        { provide: Router, useValue: routerMock },
      ],
    })
  }

  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it('authGuard deve redirecionar visitante para /entrar', () => {
    setup(false, null)
    const result = TestBed.runInInjectionContext(() => authGuard(dummyRoute, dummyState))
    expect(String(result)).toBe('/entrar')
  })

  it('authGuard deve permitir usuário autenticado', () => {
    setup(true, 'LEITOR')
    const result = TestBed.runInInjectionContext(() => authGuard(dummyRoute, dummyState))
    expect(result).toBe(true)
  })

  it('roleGuard deve permitir apenas perfis autorizados e redirecionar perfis diferentes para /', () => {
    setup(true, 'LEITOR')
    const leitorGuard = roleGuard(['LEITOR'])
    const escritorGuard = roleGuard(['ESCRITOR', 'BACKOFFICE'])

    expect(TestBed.runInInjectionContext(() => leitorGuard(dummyRoute, dummyState))).toBe(true)
    expect(String(TestBed.runInInjectionContext(() => escritorGuard(dummyRoute, dummyState)))).toBe(
      '/',
    )
  })

  it('roleGuard deve permitir ESCRITOR e BACKOFFICE em rotas compartilhadas', () => {
    setup(true, 'BACKOFFICE')
    const editGuard = roleGuard(['ESCRITOR', 'BACKOFFICE'])
    expect(TestBed.runInInjectionContext(() => editGuard(dummyRoute, dummyState))).toBe(true)
  })
})
