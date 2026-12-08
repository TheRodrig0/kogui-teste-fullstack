import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { of, throwError } from 'rxjs'
import { Livro, LivroListResponse } from '../../core/models/livro.model'
import { FavoritoService } from '../../core/services/favorito.service'
import { LivroService } from '../../core/services/livro.service'
import { FavoritosComponent } from './favoritos.component'

function makeLivro(overrides: Partial<Livro> = {}): Livro {
  return {
    IDLivro: 1,
    Nome: 'O Cortiço',
    Descricao: 'Romance naturalista brasileiro.',
    Disponivel: true,
    IDUsuario: 10,
    CriadoEm: '2026-01-01T00:00:00Z',
    AtualizadoEm: '2026-01-01T00:00:00Z',
    autor: { IDUsuario: 10, Nome: 'Aluísio Azevedo', Login: 'aluisio' },
    imagens: [{ IDImagemLivro: 1, Caminho: '/uploads/cortico.jpg', Ordem: 1 }],
    ...overrides,
  }
}

describe('FavoritosComponent', () => {
  let favoritoServiceMock: {
    listar: ReturnType<typeof vi.fn>
    remover: ReturnType<typeof vi.fn>
  }
  let livroServiceMock: {
    resolveImageUrl: ReturnType<typeof vi.fn>
  }

  function setup(initialResponse?: LivroListResponse) {
    favoritoServiceMock = {
      listar: vi.fn().mockReturnValue(
        of<LivroListResponse>(
          initialResponse ?? {
            items: [makeLivro({ IDLivro: 1 }), makeLivro({ IDLivro: 2, Nome: 'Vidas Secas' })],
            total: 2,
            page: 1,
            size: 8,
          },
        ),
      ),
      remover: vi.fn().mockReturnValue(of(void 0)),
    }

    livroServiceMock = {
      resolveImageUrl: vi.fn((caminho: string) => `http://localhost:8000${caminho}`),
    }

    TestBed.configureTestingModule({
      imports: [FavoritosComponent],
      providers: [
        provideRouter([]),
        { provide: FavoritoService, useValue: favoritoServiceMock },
        { provide: LivroService, useValue: livroServiceMock },
      ],
    })

    const fixture = TestBed.createComponent(FavoritosComponent)
    fixture.detectChanges()
    return { fixture, component: fixture.componentInstance }
  }

  afterEach(() => {
    vi.restoreAllMocks()
    TestBed.resetTestingModule()
  })

  it('deve listar os livros favoritos e exibir contagem', () => {
    const { fixture, component } = setup()

    expect(favoritoServiceMock.listar).toHaveBeenCalledWith(1, 8)
    expect(component.livros()).toHaveLength(2)
    expect(component.total()).toBe(2)

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelectorAll('.book-card')).toHaveLength(2)
    expect(compiled.querySelector('.favoritos-count')?.textContent?.trim()).toBe('2 livros salvos')
  })

  it('deve remover livro favorito da lista otimisticamente', () => {
    const { fixture, component } = setup()
    const livroParaRemover = component.livros()[0]
    const event = { stopPropagation: vi.fn() } as unknown as Event

    component.removerFavorito(livroParaRemover, event)
    fixture.detectChanges()

    expect(event.stopPropagation).toHaveBeenCalled()
    expect(favoritoServiceMock.remover).toHaveBeenCalledWith(1)
    expect(component.livros()).toHaveLength(1)
    expect(component.livros()[0].IDLivro).toBe(2)
    expect(component.total()).toBe(1)
  })

  it('deve paginar corretamente quando total > pageSize', () => {
    const { fixture, component } = setup({
      items: [makeLivro({ IDLivro: 1 })],
      total: 16,
      page: 1,
      size: 8,
    })

    expect(component.totalPaginas()).toBe(2)
    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('nav.pagination')).not.toBeNull()

    favoritoServiceMock.listar.mockReturnValueOnce(
      of<LivroListResponse>({
        items: [makeLivro({ IDLivro: 9, Nome: 'Página 2' })],
        total: 16,
        page: 2,
        size: 8,
      }),
    )

    component.irParaPagina(2)
    fixture.detectChanges()

    expect(component.page()).toBe(2)
    expect(favoritoServiceMock.listar).toHaveBeenCalledWith(2, 8)
    expect(component.livros()[0].IDLivro).toBe(9)
  })

  it('deve exibir estado vazio quando total for 0', () => {
    const { fixture, component } = setup({ items: [], total: 0, page: 1, size: 8 })

    expect(component.livros()).toHaveLength(0)
    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('.favoritos-empty')).not.toBeNull()
    expect(compiled.querySelector('.favoritos-empty h2')?.textContent).toContain(
      'Sua lista de favoritos está vazia',
    )
    expect(compiled.querySelector('.favoritos-count')?.textContent?.trim()).toBe('0 livros salvos')
  })

  it('deve exibir erro ao falhar carregamento e permitir tentar novamente', () => {
    const { fixture, component } = setup()
    favoritoServiceMock.listar.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 503, error: { message: 'Serviço indisponível.' } }),
      ),
    )

    component.carregarFavoritos()
    fixture.detectChanges()

    expect(component.carregando()).toBe(false)
    expect(component.erro()).toBe('Serviço indisponível.')

    const compiled = fixture.nativeElement as HTMLElement
    const retryBtn = compiled.querySelector('.state-box--error button') as HTMLButtonElement
    expect(retryBtn).not.toBeNull()

    favoritoServiceMock.listar.mockReturnValueOnce(
      of<LivroListResponse>({ items: [makeLivro()], total: 1, page: 1, size: 8 }),
    )
    retryBtn.click()
    fixture.detectChanges()

    expect(component.erro()).toBeNull()
    expect(component.livros()).toHaveLength(1)
  })

  it('deve manter item na lista e exibir banner de erro quando remover favorito falhar', () => {
    const { fixture, component } = setup()
    const livro = component.livros()[0]
    const event = { stopPropagation: vi.fn() } as unknown as Event

    favoritoServiceMock.remover.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 500, error: { message: 'Erro ao remover favorito.' } }),
      ),
    )

    component.removerFavorito(livro, event)
    fixture.detectChanges()

    expect(component.livros()).toHaveLength(2)
    expect(component.total()).toBe(2)
    expect(component.erroAcao()).toBe('Erro ao remover favorito.')

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('.favoritos-banner')?.textContent).toContain(
      'Erro ao remover favorito.',
    )

    const closeBtn = compiled.querySelector('.favoritos-banner__close') as HTMLButtonElement
    closeBtn.click()
    fixture.detectChanges()
    expect(component.erroAcao()).toBeNull()
  })

  it('deve ignorar irParaPagina fora dos limites (< 1, > totalPaginas, mesma página)', () => {
    const { component } = setup({
      items: [makeLivro()],
      total: 16,
      page: 1,
      size: 8,
    })

    favoritoServiceMock.listar.mockClear()

    component.irParaPagina(0)
    component.irParaPagina(-1)
    component.irParaPagina(3)
    component.irParaPagina(1)

    expect(favoritoServiceMock.listar).not.toHaveBeenCalled()
    expect(component.page()).toBe(1)
  })

  it('deve voltar para a página anterior e recarregar ao remover o último item da página > 1', () => {
    const { fixture, component } = setup({
      items: [makeLivro({ IDLivro: 1 })],
      total: 9,
      page: 1,
      size: 8,
    })

    favoritoServiceMock.listar.mockReturnValueOnce(
      of<LivroListResponse>({
        items: [makeLivro({ IDLivro: 9, Nome: 'Último da página 2' })],
        total: 9,
        page: 2,
        size: 8,
      }),
    )
    component.irParaPagina(2)
    fixture.detectChanges()
    expect(component.page()).toBe(2)
    expect(component.livros()).toHaveLength(1)

    favoritoServiceMock.listar.mockReturnValueOnce(
      of<LivroListResponse>({
        items: [makeLivro({ IDLivro: 1 })],
        total: 8,
        page: 1,
        size: 8,
      }),
    )

    const ultimoLivro = component.livros()[0]
    component.removerFavorito(ultimoLivro, { stopPropagation: vi.fn() } as unknown as Event)
    fixture.detectChanges()

    expect(component.page()).toBe(1)
    expect(favoritoServiceMock.listar).toHaveBeenLastCalledWith(1, 8)
    expect(component.livros()).toHaveLength(1)
    expect(component.total()).toBe(8)
  })
})
