import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { of, Subject, throwError } from 'rxjs'
import { Usuario } from '../../core/models/auth.model'
import { Livro } from '../../core/models/livro.model'
import { BackofficeService } from '../../core/services/backoffice.service'
import { LivroService } from '../../core/services/livro.service'
import { BackofficeComponent } from './backoffice.component'

describe('BackofficeComponent', () => {
  let fixture: ComponentFixture<BackofficeComponent>
  let component: BackofficeComponent
  let backofficeServiceMock: {
    listarTodosLivros: ReturnType<typeof vi.fn>
    listarEscritores: ReturnType<typeof vi.fn>
    criarEscritor: ReturnType<typeof vi.fn>
    alterarStatusEscritor: ReturnType<typeof vi.fn>
  }
  let livroServiceMock: {
    alterarVisibilidade: ReturnType<typeof vi.fn>
    resolveImageUrl: ReturnType<typeof vi.fn>
  }

  const makeLivro = (overrides: Partial<Livro> = {}): Livro => ({
    IDLivro: 1,
    Nome: 'Dom Casmurro',
    Descricao: 'Clássico da literatura brasileira.',
    Disponivel: true,
    IDUsuario: 10,
    CriadoEm: '2026-12-01T10:00:00Z',
    AtualizadoEm: '2026-12-01T10:00:00Z',
    autor: { IDUsuario: 10, Nome: 'Machado de Assis', Login: 'machado' },
    imagens: [{ IDImagemLivro: 1, Caminho: '/uploads/capa.jpg', Ordem: 1 }],
    ...overrides,
  })

  const makeEscritor = (overrides: Partial<Usuario> = {}): Usuario => ({
    IDUsuario: 10,
    Nome: 'Machado de Assis',
    Email: 'machado@estante.dev',
    Login: 'machado',
    Perfil: 'ESCRITOR',
    Ativo: true,
    CriadoEm: '2026-12-01T10:00:00Z',
    ...overrides,
  })

  function createComponent() {
    fixture = TestBed.createComponent(BackofficeComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(async () => {
    backofficeServiceMock = {
      listarTodosLivros: vi.fn().mockReturnValue(
        of({ items: [makeLivro()], total: 1, page: 1, size: 10 }),
      ),
      listarEscritores: vi.fn().mockReturnValue(
        of({ items: [makeEscritor()], total: 1, page: 1, size: 10 }),
      ),
      criarEscritor: vi.fn(),
      alterarStatusEscritor: vi.fn(),
    }

    livroServiceMock = {
      alterarVisibilidade: vi.fn(),
      resolveImageUrl: vi.fn((path: string) => `http://localhost:8000${path}`),
    }

    await TestBed.configureTestingModule({
      imports: [BackofficeComponent],
      providers: [
        provideRouter([]),
        { provide: BackofficeService, useValue: backofficeServiceMock },
        { provide: LivroService, useValue: livroServiceMock },
      ],
    }).compileComponents()
  })

  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it('deve carregar livros e escritores ao iniciar e alternar entre as abas', () => {
    createComponent()

    expect(backofficeServiceMock.listarTodosLivros).toHaveBeenCalledWith(1, 10)
    expect(backofficeServiceMock.listarEscritores).toHaveBeenCalledWith(1, 10)
    expect(component.abaAtiva()).toBe('livros')
    expect(component.livros().length).toBe(1)
    expect(component.escritores().length).toBe(1)

    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.textContent).toContain('Dom Casmurro')

    const tabEscritores = compiled.querySelector('#tab-escritores') as HTMLButtonElement
    tabEscritores.click()
    fixture.detectChanges()

    expect(component.abaAtiva()).toBe('escritores')
    expect(compiled.textContent).toContain('Machado de Assis')
  })

  it('deve cadastrar escritor válido, limpar formulário e recarregar lista', () => {
    const novo = makeEscritor({ IDUsuario: 22, Nome: 'Clarice Lispector', Login: 'clarice' })
    backofficeServiceMock.criarEscritor.mockReturnValue(of(novo))

    createComponent()
    component.selecionarAba('escritores')
    component.novoNome.set(' Clarice Lispector ')
    component.novoEmail.set(' clarice@estante.dev ')
    component.novoLogin.set(' clarice ')
    component.novaSenha.set('Segredo@123')

    component.cadastrarEscritor()
    fixture.detectChanges()

    expect(backofficeServiceMock.criarEscritor).toHaveBeenCalledWith({
      Nome: 'Clarice Lispector',
      Email: 'clarice@estante.dev',
      Login: 'clarice',
      Senha: 'Segredo@123',
    })
    expect(component.sucessoFormEscritor()).toContain('Clarice Lispector')
    expect(component.erroFormEscritor()).toBeNull()
    expect(component.novoNome()).toBe('')
    expect(component.novoEmail()).toBe('')
    expect(component.novoLogin()).toBe('')
    expect(component.novaSenha()).toBe('')
    expect(backofficeServiceMock.listarEscritores).toHaveBeenCalledTimes(2)
  })

  it('deve alternar visibilidade do livro no happy path', () => {
    const livroInicial = makeLivro({ IDLivro: 5, Disponivel: true })
    backofficeServiceMock.listarTodosLivros.mockReturnValue(
      of({ items: [livroInicial], total: 1, page: 1, size: 10 }),
    )
    livroServiceMock.alterarVisibilidade.mockReturnValue(
      of({ ...livroInicial, Disponivel: false }),
    )

    createComponent()
    component.alternarVisibilidade(livroInicial)
    fixture.detectChanges()

    expect(livroServiceMock.alterarVisibilidade).toHaveBeenCalledWith(5, false)
    expect(component.livros()[0].Disponivel).toBe(false)
    expect(component.estaAlterandoLivro(5)).toBe(false)
    expect(component.erroAcaoLivro()).toBeNull()
  })

  it('deve alternar status do escritor (Desativar/Ativar -> PATCH status)', () => {
    const escritorAtivo = makeEscritor({ IDUsuario: 15, Ativo: true })
    backofficeServiceMock.listarEscritores.mockReturnValue(
      of({ items: [escritorAtivo], total: 1, page: 1, size: 10 }),
    )
    backofficeServiceMock.alterarStatusEscritor.mockReturnValue(
      of({ ...escritorAtivo, Ativo: false }),
    )

    createComponent()
    component.alternarStatusEscritor(escritorAtivo)
    fixture.detectChanges()

    expect(backofficeServiceMock.alterarStatusEscritor).toHaveBeenCalledWith(15, false)
    expect(component.escritores()[0].Ativo).toBe(false)
    expect(component.estaAlterandoEscritor(15)).toBe(false)
    expect(component.erroAcaoEscritor()).toBeNull()
  })

  it('deve exibir erros de API ao falhar listarTodosLivros e listarEscritores', () => {
    backofficeServiceMock.listarTodosLivros.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { message: 'Falha ao buscar livros.' },
          }),
      ),
    )
    backofficeServiceMock.listarEscritores.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { message: 'Falha ao buscar escritores.' },
          }),
      ),
    )

    createComponent()

    expect(component.erroLivros()).toBe('Falha ao buscar livros.')
    expect(component.carregandoLivros()).toBe(false)
    expect(component.erroEscritores()).toBe('Falha ao buscar escritores.')
    expect(component.carregandoEscritores()).toBe(false)
  })

  it('deve validar campos obrigatórios e senha fraca sem chamar API', () => {
    createComponent()

    component.novoNome.set('   ')
    component.novoEmail.set('autor@estante.dev')
    component.novoLogin.set('autor')
    component.novaSenha.set('Senha@123')
    component.cadastrarEscritor()

    expect(component.erroFormEscritor()).toBe('Preencha todos os campos obrigatórios.')
    expect(backofficeServiceMock.criarEscritor).not.toHaveBeenCalled()

    component.novoNome.set('Autor Teste')
    component.novaSenha.set('senha123')
    component.cadastrarEscritor()

    expect(component.erroFormEscritor()).toBe(
      'A senha deve ter no mínimo 8 caracteres, incluindo letra maiúscula, minúscula, número e caractere especial.',
    )
    expect(backofficeServiceMock.criarEscritor).not.toHaveBeenCalled()
  })

  it('deve exibir erro do backend quando criarEscritor falhar (409/422)', () => {
    backofficeServiceMock.criarEscritor.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Login ou e-mail já cadastrado.' },
          }),
      ),
    )

    createComponent()
    component.novoNome.set('Autor Duplicado')
    component.novoEmail.set('dup@estante.dev')
    component.novoLogin.set('duplicado')
    component.novaSenha.set('Senha@123')

    component.cadastrarEscritor()
    fixture.detectChanges()

    expect(component.criandoEscritor()).toBe(false)
    expect(component.erroFormEscritor()).toBe('Login ou e-mail já cadastrado.')
    expect(component.sucessoFormEscritor()).toBeNull()
  })

  it('deve manter estado original, limpar ID pendente e exibir erro quando alterarVisibilidade ou alterarStatusEscritor falharem', () => {
    const livro = makeLivro({ IDLivro: 3, Disponivel: true })
    const escritor = makeEscritor({ IDUsuario: 9, Ativo: true })
    backofficeServiceMock.listarTodosLivros.mockReturnValue(
      of({ items: [livro], total: 1, page: 1, size: 10 }),
    )
    backofficeServiceMock.listarEscritores.mockReturnValue(
      of({ items: [escritor], total: 1, page: 1, size: 10 }),
    )
    livroServiceMock.alterarVisibilidade.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { message: 'Erro ao atualizar visibilidade.' },
          }),
      ),
    )
    backofficeServiceMock.alterarStatusEscritor.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { message: 'Não foi possível desativar escritor.' },
          }),
      ),
    )

    createComponent()

    component.alternarVisibilidade(livro)
    expect(component.livros()[0].Disponivel).toBe(true)
    expect(component.estaAlterandoLivro(3)).toBe(false)
    expect(component.erroAcaoLivro()).toBe('Erro ao atualizar visibilidade.')

    component.alternarStatusEscritor(escritor)
    expect(component.escritores()[0].Ativo).toBe(true)
    expect(component.estaAlterandoEscritor(9)).toBe(false)
    expect(component.erroAcaoEscritor()).toBe('Não foi possível desativar escritor.')
  })

  it('deve ignorar cliques duplicados enquanto alteração de livro ou escritor estiver pendente', () => {
    const livro = makeLivro({ IDLivro: 7, Disponivel: true })
    const escritor = makeEscritor({ IDUsuario: 8, Ativo: true })
    const livroSubject = new Subject<Livro>()
    const escritorSubject = new Subject<Usuario>()

    backofficeServiceMock.listarTodosLivros.mockReturnValue(
      of({ items: [livro], total: 1, page: 1, size: 10 }),
    )
    backofficeServiceMock.listarEscritores.mockReturnValue(
      of({ items: [escritor], total: 1, page: 1, size: 10 }),
    )
    livroServiceMock.alterarVisibilidade.mockReturnValue(livroSubject.asObservable())
    backofficeServiceMock.alterarStatusEscritor.mockReturnValue(escritorSubject.asObservable())

    createComponent()

    component.alternarVisibilidade(livro)
    component.alternarVisibilidade(livro)
    expect(livroServiceMock.alterarVisibilidade).toHaveBeenCalledTimes(1)
    expect(component.estaAlterandoLivro(7)).toBe(true)

    livroSubject.next({ ...livro, Disponivel: false })
    livroSubject.complete()
    expect(component.estaAlterandoLivro(7)).toBe(false)

    component.alternarStatusEscritor(escritor)
    component.alternarStatusEscritor(escritor)
    expect(backofficeServiceMock.alterarStatusEscritor).toHaveBeenCalledTimes(1)
    expect(component.estaAlterandoEscritor(8)).toBe(true)

    escritorSubject.next({ ...escritor, Ativo: false })
    escritorSubject.complete()
    expect(component.estaAlterandoEscritor(8)).toBe(false)
  })

  it('deve ignorar paginação fora dos limites ou para a página atual', () => {
    backofficeServiceMock.listarTodosLivros.mockReturnValue(
      of({ items: [makeLivro()], total: 25, page: 1, size: 10 }),
    )
    backofficeServiceMock.listarEscritores.mockReturnValue(
      of({ items: [makeEscritor()], total: 15, page: 1, size: 10 }),
    )

    createComponent()

    component.irParaPaginaLivros(0)
    component.irParaPaginaLivros(1)
    component.irParaPaginaLivros(4)
    expect(backofficeServiceMock.listarTodosLivros).toHaveBeenCalledTimes(1)

    component.irParaPaginaLivros(2)
    expect(backofficeServiceMock.listarTodosLivros).toHaveBeenCalledWith(2, 10)

    component.irParaPaginaEscritores(0)
    component.irParaPaginaEscritores(1)
    component.irParaPaginaEscritores(3)
    expect(backofficeServiceMock.listarEscritores).toHaveBeenCalledTimes(1)

    component.irParaPaginaEscritores(2)
    expect(backofficeServiceMock.listarEscritores).toHaveBeenCalledWith(2, 10)
  })
})
