import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router'
import { BehaviorSubject, Subject, of, throwError } from 'rxjs'
import { PerfilUsuario } from '../../core/models/auth.model'
import { AutocompleteItem, Livro, LivroListResponse } from '../../core/models/livro.model'
import { AuthService } from '../../core/services/auth.service'
import { FavoritoService } from '../../core/services/favorito.service'
import { LivroService } from '../../core/services/livro.service'
import { CatalogoComponent } from './catalogo.component'

function makeLivro(overrides: Partial<Livro> = {}): Livro {
  return {
    IDLivro: 1,
    Nome: 'Dom Casmurro',
    Descricao: 'Clássico da literatura brasileira.',
    Disponivel: true,
    IDUsuario: 10,
    CriadoEm: '2026-01-01T00:00:00Z',
    AtualizadoEm: '2026-01-01T00:00:00Z',
    autor: { IDUsuario: 10, Nome: 'Machado de Assis', Login: 'machado' },
    imagens: [{ IDImagemLivro: 1, Caminho: '/uploads/capa1.jpg', Ordem: 1 }],
    ...overrides,
  }
}

describe('CatalogoComponent', () => {
  let queryParamMap$: BehaviorSubject<ParamMap>
  let livroServiceMock: {
    listarPublicos: ReturnType<typeof vi.fn>
    autocomplete: ReturnType<typeof vi.fn>
    resolveImageUrl: ReturnType<typeof vi.fn>
  }
  let favoritoServiceMock: {
    listar: ReturnType<typeof vi.fn>
    adicionar: ReturnType<typeof vi.fn>
    remover: ReturnType<typeof vi.fn>
  }
  let userRoleSignal: ReturnType<typeof signal<PerfilUsuario | null>>
  let isAuthenticatedSignal: ReturnType<typeof signal<boolean>>
  let router: Router

  function setup(initialParams: Record<string, string> = {}) {
    queryParamMap$ = new BehaviorSubject<ParamMap>(convertToParamMap(initialParams))
    userRoleSignal = signal<PerfilUsuario | null>(null)
    isAuthenticatedSignal = signal(false)

    livroServiceMock = {
      listarPublicos: vi.fn().mockReturnValue(
        of<LivroListResponse>({
          items: [makeLivro()],
          total: 1,
          page: 1,
          size: 8,
        }),
      ),
      autocomplete: vi.fn().mockReturnValue(of({ sugestoes: [] })),
      resolveImageUrl: vi.fn((caminho: string) => `http://localhost:8000${caminho}`),
    }

    favoritoServiceMock = {
      listar: vi.fn().mockReturnValue(of<LivroListResponse>({ items: [], total: 0, page: 1, size: 50 })),
      adicionar: vi.fn().mockReturnValue(of({ IDUsuario: 1, IDLivro: 1, CriadoEm: '' })),
      remover: vi.fn().mockReturnValue(of(void 0)),
    }

    TestBed.configureTestingModule({
      imports: [CatalogoComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamMap$.asObservable() },
        },
        { provide: LivroService, useValue: livroServiceMock },
        { provide: FavoritoService, useValue: favoritoServiceMock },
        {
          provide: AuthService,
          useValue: {
            userRole: userRoleSignal,
            isAuthenticated: isAuthenticatedSignal,
          },
        },
      ],
    })

    router = TestBed.inject(Router)
    vi.spyOn(router, 'navigate').mockResolvedValue(true)
    Element.prototype.scrollIntoView = vi.fn()

    const fixture = TestBed.createComponent(CatalogoComponent)
    fixture.detectChanges()
    return { fixture, component: fixture.componentInstance }
  }

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    TestBed.resetTestingModule()
  })

  it('deve carregar livros públicos e exibir paginação mesmo quando total <= pageSize (1 página)', () => {
    const livros = [
      makeLivro({ IDLivro: 1, Nome: 'Dom Casmurro' }),
      makeLivro({ IDLivro: 2, Nome: 'Memórias Póstumas' }),
    ]
    const { fixture, component } = setup()
    livroServiceMock.listarPublicos.mockReturnValueOnce(
      of<LivroListResponse>({ items: livros, total: 2, page: 1, size: 8 }),
    )

    queryParamMap$.next(convertToParamMap({}))
    fixture.detectChanges()

    expect(livroServiceMock.listarPublicos).toHaveBeenCalledWith({
      nome: '',
      autor: '',
      page: 1,
      size: 8,
    })
    expect(component.livros()).toHaveLength(2)
    expect(component.totalPaginas()).toBe(1)

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelectorAll('.book-card')).toHaveLength(2)
    expect(compiled.querySelector('nav.pagination')).not.toBeNull()
    expect(compiled.querySelector('.count-pill')?.textContent?.trim()).toBe('2 livros disponíveis')
  })

  it('deve enviar tipo="livro" na busca por título e tipo="autor" na busca por autor', () => {
    vi.useFakeTimers()
    const { fixture, component } = setup()

    const sugestaoLivro: AutocompleteItem = { tipo: 'livro', id: 1, valor: 'Dom Casmurro' }
    const sugestaoAutor: AutocompleteItem = { tipo: 'autor', id: 10, valor: 'Machado de Assis' }

    livroServiceMock.autocomplete
      .mockReturnValueOnce(of({ sugestoes: [sugestaoLivro] }))
      .mockReturnValueOnce(of({ sugestoes: [sugestaoAutor] }))

    component.onNomeDigitado('Dom')
    vi.advanceTimersByTime(250)
    fixture.detectChanges()

    expect(livroServiceMock.autocomplete).toHaveBeenCalledWith('Dom', 8, 'livro')
    expect(component.sugestoesLivros()).toEqual([sugestaoLivro])
    expect(component.dropdownLivroAberto()).toBe(true)

    component.onAutorDigitado('Machado')
    vi.advanceTimersByTime(250)
    fixture.detectChanges()

    expect(livroServiceMock.autocomplete).toHaveBeenCalledWith('Machado', 8, 'autor')
    expect(component.sugestoesAutores()).toEqual([sugestaoAutor])
    expect(component.dropdownAutorAberto()).toBe(true)
  })

  it('deve aplicar filtro de autor ao selecionar uma sugestão de autor', () => {
    const { component } = setup()
    component.filtroNome.set('Dom')
    component.dropdownAutorAberto.set(true)

    component.selecionarSugestaoAutor({ tipo: 'autor', id: 10, valor: 'Machado de Assis' })

    expect(component.dropdownAutorAberto()).toBe(false)
    expect(router.navigate).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: {
        nome: 'Dom',
        autor: 'Machado de Assis',
        page: null,
      },
      replaceUrl: true,
    })
  })

  it('deve alternar favorito para usuário com perfil LEITOR', () => {
    const { fixture, component } = setup()
    userRoleSignal.set('LEITOR')
    isAuthenticatedSignal.set(true)

    const livro = makeLivro({ IDLivro: 5 })
    const event = { stopPropagation: vi.fn() } as unknown as Event

    component.alternarFavorito(livro, event)
    fixture.detectChanges()

    expect(event.stopPropagation).toHaveBeenCalled()
    expect(favoritoServiceMock.adicionar).toHaveBeenCalledWith(5)
    expect(component.isFavoritado(5)).toBe(true)

    component.alternarFavorito(livro, event)
    fixture.detectChanges()

    expect(favoritoServiceMock.remover).toHaveBeenCalledWith(5)
    expect(component.isFavoritado(5)).toBe(false)
  })

  it('deve exibir banner de erro quando listarPublicos falhar e recuperar ao clicar em Tentar novamente', () => {
    const { fixture, component } = setup()
    livroServiceMock.listarPublicos.mockReturnValueOnce(throwError(() => new Error('500')))

    queryParamMap$.next(convertToParamMap({}))
    fixture.detectChanges()

    expect(component.erro()).toBe('Não foi possível carregar o catálogo no momento.')
    const compiled = fixture.nativeElement as HTMLElement
    const retryBtn = compiled.querySelector('.state-box--error button') as HTMLButtonElement
    expect(retryBtn).not.toBeNull()
    expect(retryBtn.textContent?.trim()).toBe('Tentar novamente')

    livroServiceMock.listarPublicos.mockReturnValueOnce(
      of<LivroListResponse>({ items: [makeLivro()], total: 1, page: 1, size: 8 }),
    )
    retryBtn.click()
    expect(router.navigate).toHaveBeenCalled()

    queryParamMap$.next(convertToParamMap({}))
    fixture.detectChanges()

    expect(component.erro()).toBeNull()
    expect(component.livros()).toHaveLength(1)
  })

  it('deve fazer fallback silencioso sem quebrar quando autocomplete falhar', () => {
    vi.useFakeTimers()
    const { fixture, component } = setup()

    component.sugestoesLivros.set([{ tipo: 'livro', id: 1, valor: 'Anterior' }])
    livroServiceMock.autocomplete.mockReturnValueOnce(throwError(() => new Error('Network error')))

    component.onNomeDigitado('Erro')
    vi.advanceTimersByTime(250)
    fixture.detectChanges()

    expect(component.sugestoesLivros()).toEqual([])
    expect(component.dropdownLivroAberto()).toBe(false)
    expect(component.erro()).toBeNull()
  })

  it('deve limpar sugestões sem chamar autocomplete quando a busca tiver apenas espaços', () => {
    vi.useFakeTimers()
    const { component } = setup()

    component.sugestoesLivros.set([{ tipo: 'livro', id: 1, valor: 'Dom Casmurro' }])
    component.dropdownLivroAberto.set(true)
    component.sugestoesAutores.set([{ tipo: 'autor', id: 2, valor: 'Machado' }])
    component.dropdownAutorAberto.set(true)

    component.onNomeDigitado('   ')
    component.onAutorDigitado('   ')
    vi.advanceTimersByTime(250)

    expect(livroServiceMock.autocomplete).not.toHaveBeenCalled()
    expect(component.sugestoesLivros()).toEqual([])
    expect(component.dropdownLivroAberto()).toBe(false)
    expect(component.sugestoesAutores()).toEqual([])
    expect(component.dropdownAutorAberto()).toBe(false)
  })

  it('deve ignorar irParaPagina fora dos limites (< 1, > totalPaginas, mesma página)', () => {
    const { component } = setup()
    component.total.set(16) // 2 páginas com pageSize = 8
    component.page.set(1)
    vi.mocked(router.navigate).mockClear()

    component.irParaPagina(0)
    component.irParaPagina(-2)
    component.irParaPagina(3)
    component.irParaPagina(1)

    expect(router.navigate).not.toHaveBeenCalled()

    component.irParaPagina(2)
    expect(router.navigate).toHaveBeenCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { nome: null, autor: null, page: 2 },
      replaceUrl: false,
    })
  })

  it('deve fazer rollback de favoritosIds quando adicionar ou remover favorito falhar', () => {
    const { component } = setup()
    userRoleSignal.set('LEITOR')
    isAuthenticatedSignal.set(true)

    const livro = makeLivro({ IDLivro: 9 })
    const event = { stopPropagation: vi.fn() } as unknown as Event

    // Erro ao adicionar -> rollback remove o ID
    favoritoServiceMock.adicionar.mockReturnValueOnce(throwError(() => new Error('HTTP 500')))
    component.alternarFavorito(livro, event)
    expect(component.isFavoritado(9)).toBe(false)

    // Erro ao remover -> rollback restaura o ID
    component.favoritosIds.set(new Set([9]))
    favoritoServiceMock.remover.mockReturnValueOnce(throwError(() => new Error('HTTP 500')))
    component.alternarFavorito(livro, event)
    expect(component.isFavoritado(9)).toBe(true)
  })

  it('deve redirecionar visitante para /entrar e bloquear ESCRITOR autenticado sem redirecionar', () => {
    const { fixture, component } = setup()
    isAuthenticatedSignal.set(false)
    userRoleSignal.set(null)
    const event = { stopPropagation: vi.fn() } as unknown as Event

    component.alternarFavorito(makeLivro({ IDLivro: 3 }), event)
    expect(router.navigate).toHaveBeenCalledWith(['/entrar'])
    expect(favoritoServiceMock.adicionar).not.toHaveBeenCalled()

    vi.mocked(router.navigate).mockClear()
    isAuthenticatedSignal.set(true)
    userRoleSignal.set('ESCRITOR')
    fixture.detectChanges()

    expect((fixture.nativeElement as HTMLElement).querySelector('.fav-btn')).toBeNull()
    component.alternarFavorito(makeLivro({ IDLivro: 3 }), event)
    expect(router.navigate).not.toHaveBeenCalled()
    expect(favoritoServiceMock.adicionar).not.toHaveBeenCalled()
  })

  it('deve evitar chamada duplicada de favorito enquanto requisição anterior ainda estiver pendente e alternar corretamente após conclusão', () => {
    const { component } = setup()
    isAuthenticatedSignal.set(true)
    userRoleSignal.set('LEITOR')
    const pendente$ = new Subject<{ IDUsuario: number; IDLivro: number; CriadoEm: string }>()
    favoritoServiceMock.adicionar.mockReturnValueOnce(pendente$.asObservable())

    const livro = makeLivro({ IDLivro: 12 })
    const event = { stopPropagation: vi.fn() } as unknown as Event

    component.alternarFavorito(livro, event)
    expect(component.isFavoritado(12)).toBe(true)

    // Segundo clique enquanto a requisição ainda está em andamento deve ser ignorado
    component.alternarFavorito(livro, event)
    expect(favoritoServiceMock.adicionar).toHaveBeenCalledTimes(1)
    expect(favoritoServiceMock.remover).not.toHaveBeenCalled()
    expect(component.isFavoritado(12)).toBe(true)

    pendente$.next({ IDUsuario: 1, IDLivro: 12, CriadoEm: '' })
    pendente$.complete()
    expect(component.isFavoritado(12)).toBe(true)

    // Após concluir, a trava é liberada e o próximo clique alterna normalmente
    component.alternarFavorito(livro, event)
    expect(favoritoServiceMock.remover).toHaveBeenCalledWith(12)
    expect(component.isFavoritado(12)).toBe(false)
  })

  it('deve limpar favoritosIds reativamente quando o usuário fizer logout', () => {
    const { fixture, component } = setup()
    isAuthenticatedSignal.set(true)
    userRoleSignal.set('LEITOR')
    component.favoritosIds.set(new Set([1, 2]))
    fixture.detectChanges()
    expect(component.isFavoritado(1)).toBe(true)

    isAuthenticatedSignal.set(false)
    userRoleSignal.set(null)
    fixture.detectChanges()

    expect(component.favoritosIds().size).toBe(0)
    expect(component.isFavoritado(1)).toBe(false)
  })
})
