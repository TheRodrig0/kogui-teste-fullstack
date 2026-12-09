import { CommonModule } from '@angular/common'
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { Usuario } from '../../core/models/auth.model'
import { Livro } from '../../core/models/livro.model'
import { BackofficeService } from '../../core/services/backoffice.service'
import { LivroService } from '../../core/services/livro.service'
import { extractApiError } from '../../core/utils/api-error'
import { validateStrongPassword } from '../../core/utils/password'

@Component({
  selector: 'app-backoffice',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './backoffice.component.html',
  styleUrl: './backoffice.component.scss',
})
export class BackofficeComponent implements OnInit {
  private readonly backofficeService = inject(BackofficeService)
  private readonly livroService = inject(LivroService)
  private readonly destroyRef = inject(DestroyRef)

  readonly abaAtiva = signal<'livros' | 'escritores'>('livros')

  readonly livros = signal<Livro[]>([])
  readonly totalLivros = signal(0)
  readonly pageLivros = signal(1)
  readonly pageSize = 10
  readonly carregandoLivros = signal(false)
  readonly erroLivros = signal<string | null>(null)
  readonly erroAcaoLivro = signal<string | null>(null)
  readonly alterandoLivroIds = signal<Set<number>>(new Set())

  readonly escritores = signal<Usuario[]>([])
  readonly totalEscritores = signal(0)
  readonly pageEscritores = signal(1)
  readonly carregandoEscritores = signal(false)
  readonly erroEscritores = signal<string | null>(null)
  readonly erroAcaoEscritor = signal<string | null>(null)
  readonly alterandoEscritorIds = signal<Set<number>>(new Set())

  readonly novoNome = signal('')
  readonly novoEmail = signal('')
  readonly novoLogin = signal('')
  readonly novaSenha = signal('')
  readonly criandoEscritor = signal(false)
  readonly erroFormEscritor = signal<string | null>(null)
  readonly sucessoFormEscritor = signal<string | null>(null)

  readonly totalPaginasLivros = computed(() =>
    Math.max(1, Math.ceil(this.totalLivros() / this.pageSize)),
  )
  readonly paginasLivros = computed(() =>
    Array.from({ length: this.totalPaginasLivros() }, (_, idx) => idx + 1),
  )

  readonly totalPaginasEscritores = computed(() =>
    Math.max(1, Math.ceil(this.totalEscritores() / this.pageSize)),
  )
  readonly paginasEscritores = computed(() =>
    Array.from({ length: this.totalPaginasEscritores() }, (_, idx) => idx + 1),
  )

  ngOnInit(): void {
    this.carregarLivros(1)
    this.carregarEscritores(1)
  }

  selecionarAba(aba: 'livros' | 'escritores'): void {
    this.abaAtiva.set(aba)
  }

  onTabKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const proxima = this.abaAtiva() === 'livros' ? 'escritores' : 'livros'
      this.selecionarAba(proxima)
      const alvo = document.getElementById(`tab-${proxima}`)
      alvo?.focus()
    }
  }

  carregarLivros(pagina = this.pageLivros()): void {
    this.carregandoLivros.set(true)
    this.erroLivros.set(null)

    this.backofficeService
      .listarTodosLivros(pagina, this.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.livros.set(res.items)
          this.totalLivros.set(res.total)
          this.pageLivros.set(res.page || pagina)
          this.carregandoLivros.set(false)
        },
        error: (err) => {
          this.erroLivros.set(
            extractApiError(err, 'Não foi possível carregar as publicações da plataforma.'),
          )
          this.carregandoLivros.set(false)
        },
      })
  }

  irParaPaginaLivros(destino: number): void {
    if (destino < 1 || destino > this.totalPaginasLivros() || destino === this.pageLivros()) {
      return
    }
    this.carregarLivros(destino)
  }

  capaUrl(livro: Livro): string | null {
    const imagensOrdenadas = [...(livro.imagens ?? [])].sort((a, b) => a.Ordem - b.Ordem)
    const primeira = imagensOrdenadas[0]
    return primeira ? this.livroService.resolveImageUrl(primeira.Caminho) : null
  }

  estaAlterandoLivro(idLivro: number): boolean {
    return this.alterandoLivroIds().has(idLivro)
  }

  alternarVisibilidade(livro: Livro): void {
    if (this.estaAlterandoLivro(livro.IDLivro)) {
      return
    }

    this.erroAcaoLivro.set(null)
    const pendentes = new Set(this.alterandoLivroIds())
    pendentes.add(livro.IDLivro)
    this.alterandoLivroIds.set(pendentes)

    this.livroService
      .alterarVisibilidade(livro.IDLivro, !livro.Disponivel)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (atualizado) => {
          this.livros.update((lista) =>
            lista.map((item) =>
              item.IDLivro === livro.IDLivro
                ? { ...item, ...atualizado, Disponivel: atualizado.Disponivel }
                : item,
            ),
          )
          this.removerLivroPendente(livro.IDLivro)
        },
        error: (err) => {
          this.erroAcaoLivro.set(
            extractApiError(err, 'Não foi possível alterar a visibilidade do livro.'),
          )
          this.removerLivroPendente(livro.IDLivro)
        },
      })
  }

  carregarEscritores(pagina = this.pageEscritores()): void {
    this.carregandoEscritores.set(true)
    this.erroEscritores.set(null)

    this.backofficeService
      .listarEscritores(pagina, this.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.escritores.set(res.items)
          this.totalEscritores.set(res.total)
          this.pageEscritores.set(res.page || pagina)
          this.carregandoEscritores.set(false)
        },
        error: (err) => {
          this.erroEscritores.set(
            extractApiError(err, 'Não foi possível carregar a lista de escritores.'),
          )
          this.carregandoEscritores.set(false)
        },
      })
  }

  estaAlterandoEscritor(idUsuario: number): boolean {
    return this.alterandoEscritorIds().has(idUsuario)
  }

  alternarStatusEscritor(escritor: Usuario): void {
    if (this.estaAlterandoEscritor(escritor.IDUsuario)) {
      return
    }

    this.erroAcaoEscritor.set(null)
    const pendentes = new Set(this.alterandoEscritorIds())
    pendentes.add(escritor.IDUsuario)
    this.alterandoEscritorIds.set(pendentes)

    this.backofficeService
      .alterarStatusEscritor(escritor.IDUsuario, !escritor.Ativo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (atualizado) => {
          this.escritores.update((lista) =>
            lista.map((item) =>
              item.IDUsuario === escritor.IDUsuario
                ? { ...item, ...atualizado, Ativo: atualizado.Ativo }
                : item,
            ),
          )
          this.removerEscritorPendente(escritor.IDUsuario)
        },
        error: (err) => {
          this.erroAcaoEscritor.set(
            extractApiError(err, 'Não foi possível alterar o status do escritor.'),
          )
          this.removerEscritorPendente(escritor.IDUsuario)
        },
      })
  }

  irParaPaginaEscritores(destino: number): void {
    if (
      destino < 1 ||
      destino > this.totalPaginasEscritores() ||
      destino === this.pageEscritores()
    ) {
      return
    }
    this.carregarEscritores(destino)
  }

  cadastrarEscritor(): void {
    this.erroFormEscritor.set(null)
    this.sucessoFormEscritor.set(null)

    const Nome = this.novoNome().trim()
    const Email = this.novoEmail().trim()
    const Login = this.novoLogin().trim()
    const Senha = this.novaSenha()

    if (!Nome || !Email || !Login || !Senha) {
      this.erroFormEscritor.set('Preencha todos os campos obrigatórios.')
      return
    }

    const erroSenha = validateStrongPassword(Senha)
    if (erroSenha) {
      this.erroFormEscritor.set(erroSenha)
      return
    }

    this.criandoEscritor.set(true)

    this.backofficeService
      .criarEscritor({ Nome, Email, Login, Senha })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (criado) => {
          this.criandoEscritor.set(false)
          this.sucessoFormEscritor.set(`Escritor "${criado.Nome}" cadastrado com sucesso.`)
          this.novoNome.set('')
          this.novoEmail.set('')
          this.novoLogin.set('')
          this.novaSenha.set('')
          this.carregarEscritores(1)
        },
        error: (err) => {
          this.criandoEscritor.set(false)
          this.erroFormEscritor.set(extractApiError(err, 'Não foi possível cadastrar o escritor.'))
        },
      })
  }

  private removerLivroPendente(idLivro: number): void {
    const proximo = new Set(this.alterandoLivroIds())
    proximo.delete(idLivro)
    this.alterandoLivroIds.set(proximo)
  }

  private removerEscritorPendente(idUsuario: number): void {
    const proximo = new Set(this.alterandoEscritorIds())
    proximo.delete(idUsuario)
    this.alterandoEscritorIds.set(proximo)
  }
}
