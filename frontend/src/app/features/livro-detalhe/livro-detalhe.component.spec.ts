import { HttpErrorResponse } from '@angular/common/http'
import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router'
import { BehaviorSubject, Subject, of, throwError } from 'rxjs'
import { PerfilUsuario, Usuario } from '../../core/models/auth.model'
import { Livro, LivroListResponse } from '../../core/models/livro.model'
import { AuthService } from '../../core/services/auth.service'
import { FavoritoService } from '../../core/services/favorito.service'
import { LivroService } from '../../core/services/livro.service'
import { LivroDetalheComponent } from './livro-detalhe.component'

function makeLivro(overrides: Partial<Livro> = {}): Livro {
  return {
    IDLivro: 1,
    Nome: 'Memórias Póstumas de Brás Cubas',
    Descricao: 'Obra-prima realista de Machado de Assis.',
    Disponivel: true,
    IDUsuario: 10,
    CriadoEm: '2026-01-01T00:00:00Z',
    AtualizadoEm: '2026-01-01T00:00:00Z',
    autor: { IDUsuario: 10, Nome: 'Machado de Assis', Login: 'machado' },
    imagens: [
      { IDImagemLivro: 1, Caminho: '/uploads/capa1.jpg', Ordem: 1 },
      { IDImagemLivro: 2, Caminho: '/uploads/capa2.jpg', Ordem: 2 },
      { IDImagemLivro: 3, Caminho: '/uploads/capa3.jpg', Ordem: 3 },
    ],
    ...overrides,
  }
}

describe('LivroDetalheComponent', () => {
  let paramMap$: BehaviorSubject<ParamMap>
  let livroServiceMock: {
    obterDetalhe: ReturnType<typeof vi.fn>
    listarPublicos: ReturnType<typeof vi.fn>
    resolveImageUrl: ReturnType<typeof vi.fn>
  }
  let favoritoServiceMock: {
    listar: ReturnType<typeof vi.fn>
    adicionar: ReturnType<typeof vi.fn>
    remover: ReturnType<typeof vi.fn>
  }
  let userRoleSignal: ReturnType<typeof signal<PerfilUsuario | null>>
  let isAuthenticatedSignal: ReturnType<typeof signal<boolean>>
  let currentUserSignal: ReturnType<typeof signal<Usuario | null>>
  let router: Router

  function setup(initialId: string | null = '1') {
    paramMap$ = new BehaviorSubject<ParamMap>(
      initialId === null ? convertToParamMap({}) : convertToParamMap({ id: initialId }),
    )
    userRoleSignal = signal<PerfilUsuario | null>(null)
    isAuthenticatedSignal = signal(false)
    currentUserSignal = signal<Usuario | null>(null)

    livroServiceMock = {
      obterDetalhe: vi.fn().mockReturnValue(of(makeLivro())),
      listarPublicos: vi.fn().mockReturnValue(
        of<LivroListResponse>({
          items: [
            makeLivro({ IDLivro: 1 }),
            makeLivro({ IDLivro: 2, Nome: 'Quincas Borba' }),
          ],
          total: 2,
          page: 1,
          size: 4,
        }),
      ),
      resolveImageUrl: vi.fn((caminho: string) => `http://localhost:8000${caminho}`),
    }

    favoritoServiceMock = {
      listar: vi.fn().mockReturnValue(of<LivroListResponse>({ items: [], total: 0, page: 1, size: 50 })),
      adicionar: vi.fn().mockReturnValue(of({ IDUsuario: 1, IDLivro: 1, CriadoEm: '' })),
      remover: vi.fn().mockReturnValue(of(void 0)),
    }

    TestBed.configureTestingModule({
      imports: [LivroDetalheComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$.asObservable() },
        },
        { provide: LivroService, useValue: livroServiceMock },
        { provide: FavoritoService, useValue: favoritoServiceMock },
        {
          provide: AuthService,
          useValue: {
            userRole: userRoleSignal,
            isAuthenticated: isAuthenticatedSignal,
            currentUser: currentUserSignal,
          },
        },
      ],
    })

    router = TestBed.inject(Router)
    vi.spyOn(router, 'navigate').mockResolvedValue(true)

    const fixture = TestBed.createComponent(LivroDetalheComponent)
    fixture.detectChanges()
    return { fixture, component: fixture.componentInstance }
  }

  afterEach(() => {
    vi.restoreAllMocks()
    TestBed.resetTestingModule()
  })

  it('deve carregar detalhes do livro e outras obras do mesmo autor', () => {
    const { fixture, component } = setup('1')

    expect(livroServiceMock.obterDetalhe).toHaveBeenCalledWith(1)
    expect(component.carregando()).toBe(false)
    expect(component.livro()?.Nome).toBe('Memórias Póstumas de Brás Cubas')
    expect(component.outrasObras()).toHaveLength(1)
    expect(component.outrasObras()[0].IDLivro).toBe(2)

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('h1')?.textContent).toContain('Memórias Póstumas de Brás Cubas')
    expect(compiled.querySelector('.info__synopsis p')?.textContent).toContain(
      'Obra-prima realista de Machado de Assis.',
    )
  })

  it('deve alternar a imagem ativa da galeria ao selecionar miniatura', () => {
    const { fixture, component } = setup('1')

    expect(component.imagemAtivaIndex()).toBe(0)
    expect(component.imagemSelecionadaUrl()).toBe('http://localhost:8000/uploads/capa1.jpg')

    const compiled = fixture.nativeElement as HTMLElement
    const thumbs = compiled.querySelectorAll('.gallery__thumb')
    expect(thumbs).toHaveLength(3)

    ;(thumbs[1] as HTMLButtonElement).click()
    fixture.detectChanges()

    expect(component.imagemAtivaIndex()).toBe(1)
    expect(component.imagemSelecionadaUrl()).toBe('http://localhost:8000/uploads/capa2.jpg')
    expect(thumbs[1].classList.contains('is-active')).toBe(true)
    expect((compiled.querySelector('.gallery__main img') as HTMLImageElement).src).toContain(
      '/uploads/capa2.jpg',
    )
  })

  it('deve alternar favorito principal para usuário LEITOR', () => {
    const { fixture, component } = setup('1')
    isAuthenticatedSignal.set(true)
    userRoleSignal.set('LEITOR')
    fixture.detectChanges()

    component.alternarFavoritoPrincipal()
    fixture.detectChanges()

    expect(favoritoServiceMock.adicionar).toHaveBeenCalledWith(1)
    expect(component.isFavoritado()).toBe(true)

    component.alternarFavoritoPrincipal()
    fixture.detectChanges()

    expect(favoritoServiceMock.remover).toHaveBeenCalledWith(1)
    expect(component.isFavoritado()).toBe(false)
  })

  it('deve exibir estado de erro para ID inválido ou ausente sem chamar obterDetalhe', () => {
    const { fixture, component } = setup('abc')

    expect(livroServiceMock.obterDetalhe).not.toHaveBeenCalled()
    expect(component.erro()).toBe('Livro não encontrado.')
    expect(component.carregando()).toBe(false)
    expect(component.livro()).toBeNull()

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('.state-box--error')?.textContent).toContain('Livro não encontrado.')

    paramMap$.next(convertToParamMap({}))
    fixture.detectChanges()
    expect(component.erro()).toBe('Livro não encontrado.')
  })

  it('deve exibir estado de erro quando obterDetalhe retornar 404 ou falha de API', () => {
    const { fixture, component } = setup('1')
    livroServiceMock.obterDetalhe.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 404, error: { message: 'Livro não encontrado na base.' } }),
      ),
    )

    paramMap$.next(convertToParamMap({ id: '999' }))
    fixture.detectChanges()

    expect(component.carregando()).toBe(false)
    expect(component.livro()).toBeNull()
    expect(component.erro()).toBe('Livro não encontrado na base.')

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('.state-box--error')).not.toBeNull()
  })

  it('deve exibir fallback com segurança quando o livro tiver 0 ou menos de 3 imagens', () => {
    const { fixture, component } = setup('1')

    // 0 imagens -> fallback na capa principal, sem miniaturas
    livroServiceMock.obterDetalhe.mockReturnValueOnce(
      of(makeLivro({ IDLivro: 20, Nome: 'Sem Capa', imagens: [] })),
    )
    paramMap$.next(convertToParamMap({ id: '20' }))
    fixture.detectChanges()

    expect(component.imagemSelecionadaUrl()).toBeNull()
    let compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('.gallery__main .cover-fallback')).not.toBeNull()
    expect(compiled.querySelector('.gallery__thumbs')).toBeNull()

    // 2 imagens (< 3) -> renderiza 2 miniaturas com segurança
    livroServiceMock.obterDetalhe.mockReturnValueOnce(
      of(
        makeLivro({
          IDLivro: 21,
          imagens: [
            { IDImagemLivro: 1, Caminho: '/uploads/a.jpg', Ordem: 1 },
            { IDImagemLivro: 2, Caminho: '/uploads/b.jpg', Ordem: 2 },
          ],
        }),
      ),
    )
    paramMap$.next(convertToParamMap({ id: '21' }))
    fixture.detectChanges()

    compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelectorAll('.gallery__thumb')).toHaveLength(2)
    expect(component.imagemSelecionadaUrl()).toBe('http://localhost:8000/uploads/a.jpg')
  })

  it('deve fazer rollback do favorito e exibir erroFavorito quando API falhar', () => {
    const { fixture, component } = setup('1')
    isAuthenticatedSignal.set(true)
    userRoleSignal.set('LEITOR')

    favoritoServiceMock.adicionar.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 500, error: { message: 'Falha ao salvar favorito.' } }),
      ),
    )

    component.alternarFavoritoPrincipal()
    fixture.detectChanges()

    expect(component.isFavoritado()).toBe(false)
    expect(component.processandoFavorito()).toBe(false)
    expect(component.erroFavorito()).toBe('Falha ao salvar favorito.')

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('.info__error')?.textContent).toContain('Falha ao salvar favorito.')
  })

  it('deve ignorar clique duplicado enquanto requisição de favorito estiver pendente', () => {
    const { component } = setup('1')
    isAuthenticatedSignal.set(true)
    userRoleSignal.set('LEITOR')

    const pendente$ = new Subject<{ IDUsuario: number; IDLivro: number; CriadoEm: string }>()
    favoritoServiceMock.adicionar.mockReturnValueOnce(pendente$.asObservable())

    component.alternarFavoritoPrincipal()
    expect(component.processandoFavorito()).toBe(true)

    component.alternarFavoritoPrincipal()
    expect(favoritoServiceMock.adicionar).toHaveBeenCalledTimes(1)

    pendente$.next({ IDUsuario: 1, IDLivro: 1, CriadoEm: '' })
    pendente$.complete()
    expect(component.processandoFavorito()).toBe(false)
  })

  it('deve redirecionar visitante para /entrar e bloquear ação de favorito para não-LEITOR autenticado', () => {
    const { fixture, component } = setup('1')

    // Visitante não autenticado redireciona para /entrar com redirect
    component.alternarFavoritoPrincipal()
    expect(router.navigate).toHaveBeenCalledWith(['/entrar'], {
      queryParams: { redirect: '/livros/1' },
    })
    expect(favoritoServiceMock.adicionar).not.toHaveBeenCalled()

    // Usuário autenticado com perfil ESCRITOR não pode favoritar
    vi.mocked(router.navigate).mockClear()
    isAuthenticatedSignal.set(true)
    userRoleSignal.set('ESCRITOR')
    fixture.detectChanges()

    expect(component.podeFavoritar()).toBe(false)
    component.alternarFavoritoPrincipal()
    expect(router.navigate).not.toHaveBeenCalled()
    expect(favoritoServiceMock.adicionar).not.toHaveBeenCalled()
  })
})
