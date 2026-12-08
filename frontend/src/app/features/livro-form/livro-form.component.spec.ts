import { HttpErrorResponse } from '@angular/common/http'
import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter, Router } from '@angular/router'
import { BehaviorSubject, of, throwError } from 'rxjs'
import { PerfilUsuario } from '../../core/models/auth.model'
import { Livro } from '../../core/models/livro.model'
import { AuthService } from '../../core/services/auth.service'
import { LivroService } from '../../core/services/livro.service'
import { LivroFormComponent } from './livro-form.component'

describe('LivroFormComponent', () => {
  let fixture: ComponentFixture<LivroFormComponent>
  let component: LivroFormComponent
  let paramMap$: BehaviorSubject<ParamMap>
  let livroServiceMock: {
    obterDetalhe: ReturnType<typeof vi.fn>
    uploadImagem: ReturnType<typeof vi.fn>
    criar: ReturnType<typeof vi.fn>
    atualizar: ReturnType<typeof vi.fn>
    resolveImageUrl: ReturnType<typeof vi.fn>
  }
  let authServiceMock: {
    userRole: ReturnType<typeof signal<PerfilUsuario | null>>
  }
  let router: Router
  let navigateSpy: ReturnType<typeof vi.spyOn>

  const makeLivro = (overrides: Partial<Livro> = {}): Livro => ({
    IDLivro: 42,
    Nome: 'Grande Sertão: Veredas',
    Descricao: 'Obra-prima de Guimarães Rosa.',
    Disponivel: true,
    IDUsuario: 3,
    CriadoEm: '2026-12-01T10:00:00Z',
    AtualizadoEm: '2026-12-01T10:00:00Z',
    autor: { IDUsuario: 3, Nome: 'Guimarães Rosa', Login: 'guimaraes' },
    imagens: [
      { IDImagemLivro: 1, Caminho: '/uploads/2.jpg', Ordem: 2 },
      { IDImagemLivro: 2, Caminho: '/uploads/1.jpg', Ordem: 1 },
      { IDImagemLivro: 3, Caminho: '/uploads/3.jpg', Ordem: 3 },
    ],
    ...overrides,
  })

  function createComponent(idParam: string | null = null) {
    paramMap$.next(convertToParamMap(idParam ? { id: idParam } : {}))
    fixture = TestBed.createComponent(LivroFormComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({}))

    livroServiceMock = {
      obterDetalhe: vi.fn(),
      uploadImagem: vi.fn(),
      criar: vi.fn(),
      atualizar: vi.fn(),
      resolveImageUrl: vi.fn((path: string) => `http://localhost:8000${path}`),
    }

    authServiceMock = {
      userRole: signal<PerfilUsuario | null>('ESCRITOR'),
    }

    await TestBed.configureTestingModule({
      imports: [LivroFormComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: LivroService, useValue: livroServiceMock },
        { provide: AuthService, useValue: authServiceMock },
      ],
    }).compileComponents()

    router = TestBed.inject(Router)
    navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true)
  })

  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it('deve iniciar em modo criação e submeter livro válido com >= 3 imagens', () => {
    livroServiceMock.criar.mockReturnValue(of(makeLivro({ IDLivro: 99 })))

    createComponent(null)

    expect(component.isEdit()).toBe(false)
    expect(livroServiceMock.obterDetalhe).not.toHaveBeenCalled()

    component.nome.set('  Vidas Secas  ')
    component.descricao.set('  Romance regionalista de Graciliano Ramos.  ')
    component.disponivel.set(true)
    component.imagens.set([
      { Caminho: '/uploads/a.jpg', Ordem: 1 },
      { Caminho: '/uploads/b.jpg', Ordem: 2 },
      { Caminho: '/uploads/c.jpg', Ordem: 3 },
    ])

    component.submeter()

    expect(livroServiceMock.criar).toHaveBeenCalledWith({
      Nome: 'Vidas Secas',
      Descricao: 'Romance regionalista de Graciliano Ramos.',
      Disponivel: true,
      Imagens: [
        { Caminho: '/uploads/a.jpg', Ordem: 1 },
        { Caminho: '/uploads/b.jpg', Ordem: 2 },
        { Caminho: '/uploads/c.jpg', Ordem: 3 },
      ],
    })
    expect(navigateSpy).toHaveBeenCalledWith(['/escritor/livros'])
  })

  it('deve carregar obra existente no modo edição, ordenar imagens e atualizar', () => {
    const livro = makeLivro({ IDLivro: 42, Disponivel: false })
    livroServiceMock.obterDetalhe.mockReturnValue(of(livro))
    livroServiceMock.atualizar.mockReturnValue(of(livro))
    authServiceMock.userRole.set('BACKOFFICE')

    createComponent('42')

    expect(component.isEdit()).toBe(true)
    expect(livroServiceMock.obterDetalhe).toHaveBeenCalledWith(42)
    expect(component.nome()).toBe('Grande Sertão: Veredas')
    expect(component.disponivel()).toBe(false)
    expect(component.imagens()).toEqual([
      { Caminho: '/uploads/1.jpg', Ordem: 1 },
      { Caminho: '/uploads/2.jpg', Ordem: 2 },
      { Caminho: '/uploads/3.jpg', Ordem: 3 },
    ])

    component.submeter()

    expect(livroServiceMock.atualizar).toHaveBeenCalledWith(42, {
      Nome: 'Grande Sertão: Veredas',
      Descricao: 'Obra-prima de Guimarães Rosa.',
      Disponivel: false,
      Imagens: [
        { Caminho: '/uploads/1.jpg', Ordem: 1 },
        { Caminho: '/uploads/2.jpg', Ordem: 2 },
        { Caminho: '/uploads/3.jpg', Ordem: 3 },
      ],
    })
    expect(navigateSpy).toHaveBeenCalledWith(['/backoffice'])
  })

  it('deve fazer upload de imagens, reordenar e remover mantendo ordem normalizada', () => {
    livroServiceMock.uploadImagem
      .mockReturnValueOnce(of({ Caminho: '/uploads/img1.jpg' }))
      .mockReturnValueOnce(of({ Caminho: '/uploads/img2.jpg' }))

    createComponent(null)

    const files = [
      new File(['1'], 'img1.jpg', { type: 'image/jpeg' }),
      new File(['2'], 'img2.jpg', { type: 'image/jpeg' }),
    ]
    const inputMock = { files, value: 'C:\\fakepath\\img1.jpg' } as unknown as HTMLInputElement

    component.onArquivosSelecionados({ target: inputMock } as unknown as Event)

    expect(livroServiceMock.uploadImagem).toHaveBeenCalledTimes(2)
    expect(inputMock.value).toBe('')
    expect(component.imagens()).toEqual([
      { Caminho: '/uploads/img1.jpg', Ordem: 1 },
      { Caminho: '/uploads/img2.jpg', Ordem: 2 },
    ])

    component.moverImagem(1, -1)
    expect(component.imagens()).toEqual([
      { Caminho: '/uploads/img2.jpg', Ordem: 1 },
      { Caminho: '/uploads/img1.jpg', Ordem: 2 },
    ])

    component.removerImagem(0)
    expect(component.imagens()).toEqual([{ Caminho: '/uploads/img1.jpg', Ordem: 1 }])
  })

  it('deve bloquear envio quando Nome, Descrição estiverem vazios ou houver menos de 3 imagens', () => {
    createComponent(null)

    component.nome.set('   ')
    component.descricao.set('Sinopse válida')
    component.imagens.set([
      { Caminho: '/1.jpg', Ordem: 1 },
      { Caminho: '/2.jpg', Ordem: 2 },
      { Caminho: '/3.jpg', Ordem: 3 },
    ])
    component.submeter()
    expect(component.erroSubmit()).toBe('Informe o nome do livro.')
    expect(livroServiceMock.criar).not.toHaveBeenCalled()

    component.nome.set('Livro Válido')
    component.descricao.set('   ')
    component.submeter()
    expect(component.erroSubmit()).toBe('Informe a descrição ou sinopse da obra.')
    expect(livroServiceMock.criar).not.toHaveBeenCalled()

    component.descricao.set('Sinopse válida')
    component.imagens.set([
      { Caminho: '/1.jpg', Ordem: 1 },
      { Caminho: '/2.jpg', Ordem: 2 },
    ])
    component.submeter()
    expect(component.erroSubmit()).toBe('Envie pelo menos 3 imagens para a galeria do livro.')
    expect(livroServiceMock.criar).not.toHaveBeenCalled()
  })

  it('deve ignorar lista de arquivos vazia e exibir feedback quando upload falhar', () => {
    livroServiceMock.uploadImagem.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'Formato de arquivo inválido.' },
          }),
      ),
    )

    createComponent(null)

    const emptyInput = { files: [], value: '' } as unknown as HTMLInputElement
    component.onArquivosSelecionados({ target: emptyInput } as unknown as Event)
    expect(livroServiceMock.uploadImagem).not.toHaveBeenCalled()

    const invalidFile = new File(['bad'], 'doc.pdf', { type: 'application/pdf' })
    const invalidInput = { files: [invalidFile], value: 'doc.pdf' } as unknown as HTMLInputElement
    component.onArquivosSelecionados({ target: invalidInput } as unknown as Event)

    expect(component.erroUpload()).toBe('Formato de arquivo inválido.')
    expect(component.enviandoImagens()).toBe(false)
    expect(component.imagens()).toEqual([])
  })

  it('deve exibir erro de carregamento no modo edição quando API retornar 404/403 ou id inválido', () => {
    createComponent('abc')
    expect(component.erroCarregamento()).toBe('Identificador de livro inválido.')
    expect(livroServiceMock.obterDetalhe).not.toHaveBeenCalled()

    livroServiceMock.obterDetalhe.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 404,
            error: { message: 'Livro não encontrado.' },
          }),
      ),
    )

    createComponent('999')
    expect(component.erroCarregamento()).toBe('Livro não encontrado.')
    expect(component.carregando()).toBe(false)
  })

  it('deve exibir erro do backend e resetar estado salvando quando criar/atualizar falhar (400/422/403)', () => {
    livroServiceMock.criar.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { message: 'Dados inválidos para publicação.' },
          }),
      ),
    )

    createComponent(null)
    component.nome.set('Obra Teste')
    component.descricao.set('Descrição válida')
    component.imagens.set([
      { Caminho: '/1.jpg', Ordem: 1 },
      { Caminho: '/2.jpg', Ordem: 2 },
      { Caminho: '/3.jpg', Ordem: 3 },
    ])

    component.submeter()

    expect(component.erroSubmit()).toBe('Dados inválidos para publicação.')
    expect(component.salvando()).toBe(false)
    expect(navigateSpy).not.toHaveBeenCalled()
  })
})
