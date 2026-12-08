import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { of, Subject, throwError } from 'rxjs'
import { Livro } from '../../core/models/livro.model'
import { LivroService } from '../../core/services/livro.service'
import { EscritorLivrosComponent } from './escritor-livros.component'

describe('EscritorLivrosComponent', () => {
  let fixture: ComponentFixture<EscritorLivrosComponent>
  let component: EscritorLivrosComponent
  let livroServiceMock: {
    listarMeusLivros: ReturnType<typeof vi.fn>
    alterarVisibilidade: ReturnType<typeof vi.fn>
    resolveImageUrl: ReturnType<typeof vi.fn>
  }

  const makeLivro = (overrides: Partial<Livro> = {}): Livro => ({
    IDLivro: 1,
    Nome: 'A Hora da Estrela',
    Descricao: 'Romance de Clarice Lispector.',
    Disponivel: true,
    IDUsuario: 4,
    CriadoEm: '2026-12-01T10:00:00Z',
    AtualizadoEm: '2026-12-01T10:00:00Z',
    autor: { IDUsuario: 4, Nome: 'Clarice Lispector', Login: 'clarice' },
    imagens: [{ IDImagemLivro: 1, Caminho: '/uploads/estrela.jpg', Ordem: 1 }],
    ...overrides,
  })

  function createComponent() {
    fixture = TestBed.createComponent(EscritorLivrosComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(async () => {
    livroServiceMock = {
      listarMeusLivros: vi.fn().mockReturnValue(
        of({ items: [], total: 0, page: 1, size: 10 }),
      ),
      alterarVisibilidade: vi.fn(),
      resolveImageUrl: vi.fn((path: string) => `http://localhost:8000${path}`),
    }

    await TestBed.configureTestingModule({
      imports: [EscritorLivrosComponent],
      providers: [provideRouter([]), { provide: LivroService, useValue: livroServiceMock }],
    }).compileComponents()
  })

  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it('deve listar livros do escritor (incluindo indisponíveis)', () => {
    const livros = [
      makeLivro({ IDLivro: 1, Nome: 'Livro Disponível', Disponivel: true }),
      makeLivro({ IDLivro: 2, Nome: 'Livro Oculto', Disponivel: false }),
    ]
    livroServiceMock.listarMeusLivros.mockReturnValue(
      of({ items: livros, total: 2, page: 1, size: 10 }),
    )

    createComponent()

    expect(livroServiceMock.listarMeusLivros).toHaveBeenCalledWith(1, 10)
    expect(component.livros().length).toBe(2)

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.textContent).toContain('Livro Disponível')
    expect(compiled.textContent).toContain('Livro Oculto')
    expect(compiled.textContent).toContain('Disponível')
    expect(compiled.textContent).toContain('Oculto')
  })

  it('deve alternar visibilidade do livro no happy path', () => {
    const livro = makeLivro({ IDLivro: 10, Disponivel: false })
    livroServiceMock.listarMeusLivros.mockReturnValue(
      of({ items: [livro], total: 1, page: 1, size: 10 }),
    )
    livroServiceMock.alterarVisibilidade.mockReturnValue(of({ ...livro, Disponivel: true }))

    createComponent()
    component.alternarVisibilidade(livro)
    fixture.detectChanges()

    expect(livroServiceMock.alterarVisibilidade).toHaveBeenCalledWith(10, true)
    expect(component.livros()[0].Disponivel).toBe(true)
    expect(component.estaAlterando(10)).toBe(false)
    expect(component.erroAcao()).toBeNull()
  })

  it('deve navegar entre páginas válidas', () => {
    livroServiceMock.listarMeusLivros
      .mockReturnValueOnce(of({ items: [makeLivro({ IDLivro: 1 })], total: 25, page: 1, size: 10 }))
      .mockReturnValueOnce(of({ items: [makeLivro({ IDLivro: 2 })], total: 25, page: 2, size: 10 }))

    createComponent()
    expect(component.totalPaginas()).toBe(3)

    component.irParaPagina(2)
    expect(livroServiceMock.listarMeusLivros).toHaveBeenCalledWith(2, 10)
    expect(component.page()).toBe(2)
  })

  it('deve exibir estado vazio quando escritor não possuir livros', () => {
    createComponent()

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.textContent).toContain('Você ainda não publicou nenhum livro na plataforma.')
  })

  it('deve exibir erro de API quando listarMeusLivros falhar', () => {
    livroServiceMock.listarMeusLivros.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { message: 'Serviço temporariamente indisponível.' },
          }),
      ),
    )

    createComponent()

    expect(component.erro()).toBe('Serviço temporariamente indisponível.')
    expect(component.carregando()).toBe(false)
    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.textContent).toContain('Serviço temporariamente indisponível.')
  })

  it('deve manter estado original e exibir banner de erro se alterarVisibilidade falhar', () => {
    const livro = makeLivro({ IDLivro: 12, Disponivel: true })
    livroServiceMock.listarMeusLivros.mockReturnValue(
      of({ items: [livro], total: 1, page: 1, size: 10 }),
    )
    livroServiceMock.alterarVisibilidade.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 403,
            error: { message: 'Sem permissão para alterar este livro.' },
          }),
      ),
    )

    createComponent()
    component.alternarVisibilidade(livro)
    fixture.detectChanges()

    expect(component.livros()[0].Disponivel).toBe(true)
    expect(component.estaAlterando(12)).toBe(false)
    expect(component.erroAcao()).toBe('Sem permissão para alterar este livro.')
    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain(
      'Sem permissão para alterar este livro.',
    )
  })

  it('deve ignorar cliques duplicados enquanto alteração estiver pendente', () => {
    const livro = makeLivro({ IDLivro: 14, Disponivel: true })
    const subject = new Subject<Livro>()

    livroServiceMock.listarMeusLivros.mockReturnValue(
      of({ items: [livro], total: 1, page: 1, size: 10 }),
    )
    livroServiceMock.alterarVisibilidade.mockReturnValue(subject.asObservable())

    createComponent()
    component.alternarVisibilidade(livro)
    component.alternarVisibilidade(livro)

    expect(livroServiceMock.alterarVisibilidade).toHaveBeenCalledTimes(1)
    expect(component.estaAlterando(14)).toBe(true)

    subject.next({ ...livro, Disponivel: false })
    subject.complete()
    expect(component.estaAlterando(14)).toBe(false)
  })

  it('deve ignorar paginação fora dos limites ou para a página atual', () => {
    livroServiceMock.listarMeusLivros.mockReturnValue(
      of({ items: [makeLivro()], total: 20, page: 1, size: 10 }),
    )

    createComponent()

    component.irParaPagina(0)
    component.irParaPagina(1)
    component.irParaPagina(3)

    expect(livroServiceMock.listarMeusLivros).toHaveBeenCalledTimes(1)
  })
})
