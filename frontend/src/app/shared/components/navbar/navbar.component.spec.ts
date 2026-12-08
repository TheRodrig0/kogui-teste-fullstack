import { computed, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { PerfilUsuario, Usuario } from '../../../core/models/auth.model'
import { AuthService } from '../../../core/services/auth.service'
import { NavbarComponent } from './navbar.component'

describe('NavbarComponent', () => {
  let fixture: ComponentFixture<NavbarComponent>
  let component: NavbarComponent
  let currentUserSignal: ReturnType<typeof signal<Usuario | null>>
  let authServiceMock: {
    currentUser: ReturnType<typeof signal<Usuario | null>>
    isAuthenticated: ReturnType<typeof computed<boolean>>
    userRole: ReturnType<typeof computed<PerfilUsuario | null>>
    logout: ReturnType<typeof vi.fn>
  }
  let router: Router
  let navigateSpy: ReturnType<typeof vi.spyOn>

  const makeUser = (Perfil: PerfilUsuario, Nome = 'Usuário Teste'): Usuario => ({
    IDUsuario: 1,
    Nome,
    Email: 'user@estante.dev',
    Login: 'usuario',
    Perfil,
    Ativo: true,
    CriadoEm: '2026-12-01T10:00:00Z',
  })

  beforeEach(async () => {
    currentUserSignal = signal<Usuario | null>(null)
    authServiceMock = {
      currentUser: currentUserSignal,
      isAuthenticated: computed(() => currentUserSignal() !== null),
      userRole: computed(() => currentUserSignal()?.Perfil ?? null),
      logout: vi.fn(() => currentUserSignal.set(null)),
    }

    await TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: authServiceMock }],
    }).compileComponents()

    router = TestBed.inject(Router)
    navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true)

    fixture = TestBed.createComponent(NavbarComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it('deve ocultar Catálogo e exibir Entrar e Criar Conta para visitante', () => {
    const compiled = fixture.nativeElement as HTMLElement

    expect(compiled.querySelector('.nav')).toBeNull()
    expect(compiled.textContent).not.toContain('Catálogo')
    expect(compiled.textContent).toContain('Entrar')
    expect(compiled.textContent).toContain('Criar Conta')
    expect(compiled.textContent).not.toContain('Favoritos')
    expect(compiled.textContent).not.toContain('Minhas Obras')
    expect(compiled.textContent).not.toContain('BackOffice')
  })

  it('deve exibir Favoritos e ocultar Catálogo para perfil LEITOR', () => {
    currentUserSignal.set(makeUser('LEITOR', 'Maria Leitora'))
    fixture.detectChanges()

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.textContent).not.toContain('Catálogo')
    expect(compiled.textContent).toContain('Favoritos')
    expect(compiled.textContent).not.toContain('Minhas Obras')
    expect(compiled.textContent).not.toContain('BackOffice')
    expect(compiled.textContent).toContain('Maria Leitora · LEITOR')
  })

  it('deve exibir Minhas Obras para perfil ESCRITOR', () => {
    currentUserSignal.set(makeUser('ESCRITOR', 'Machado'))
    fixture.detectChanges()

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.textContent).not.toContain('Catálogo')
    expect(compiled.textContent).toContain('Minhas Obras')
    expect(compiled.textContent).not.toContain('Favoritos')
    expect(compiled.textContent).not.toContain('BackOffice')
  })

  it('deve exibir BackOffice à direita e badge apenas BACKOFFICE sem nome Administrador', () => {
    currentUserSignal.set(makeUser('BACKOFFICE', 'Administrador Estante'))
    fixture.detectChanges()

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.textContent).not.toContain('Catálogo')
    expect(compiled.querySelector('.actions .nav a[title="BackOffice"]')).not.toBeNull()
    expect(compiled.textContent).not.toContain('Administrador Estante')
    expect(compiled.querySelector('.actions .user-badge')?.textContent?.trim()).toBe('BACKOFFICE')
    expect(compiled.querySelector('.actions .nav a[href="/backoffice"]')).not.toBeNull()
    expect(compiled.textContent).not.toContain('Favoritos')
    expect(compiled.textContent).not.toContain('Minhas Obras')
  })

  it('deve chamar auth.logout(), fechar menu móvel e navegar para / ao sair', () => {
    currentUserSignal.set(makeUser('LEITOR', 'Maria'))
    component.alternarMenu()
    fixture.detectChanges()

    expect(component.menuAberto()).toBe(true)
    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('#mobile-nav-menu')).not.toBeNull()

    component.sair()
    fixture.detectChanges()

    expect(authServiceMock.logout).toHaveBeenCalledTimes(1)
    expect(component.menuAberto()).toBe(false)
    expect(navigateSpy).toHaveBeenCalledWith(['/'])
  })
})
