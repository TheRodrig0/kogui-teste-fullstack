import { CommonModule } from '@angular/common'
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { Livro } from '../../core/models/livro.model'
import { LivroService } from '../../core/services/livro.service'
import { extractApiError } from '../../core/utils/api-error'

@Component({
  selector: 'app-escritor-livros',
  imports: [CommonModule, RouterLink],
  templateUrl: './escritor-livros.component.html',
  styleUrl: './escritor-livros.component.scss',
})
export class EscritorLivrosComponent implements OnInit {
  private readonly livroService = inject(LivroService)
  private readonly destroyRef = inject(DestroyRef)

  readonly livros = signal<Livro[]>([])
  readonly total = signal(0)
  readonly page = signal(1)
  readonly pageSize = 10
  readonly carregando = signal(false)
  readonly erro = signal<string | null>(null)
  readonly erroAcao = signal<string | null>(null)
  readonly alterandoIds = signal<Set<number>>(new Set())

  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)))
  readonly paginas = computed(() =>
    Array.from({ length: this.totalPaginas() }, (_, idx) => idx + 1),
  )

  ngOnInit(): void {
    this.carregarLivros(1)
  }

  carregarLivros(pagina = this.page()): void {
    this.carregando.set(true)
    this.erro.set(null)

    this.livroService
      .listarMeusLivros(pagina, this.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.livros.set(res.items)
          this.total.set(res.total)
          this.page.set(res.page || pagina)
          this.carregando.set(false)
        },
        error: (err) => {
          this.erro.set(extractApiError(err, 'Não foi possível carregar suas obras publicadas.'))
          this.carregando.set(false)
        },
      })
  }

  irParaPagina(destino: number): void {
    if (destino < 1 || destino > this.totalPaginas() || destino === this.page()) {
      return
    }
    this.carregarLivros(destino)
  }

  capaUrl(livro: Livro): string | null {
    const imagensOrdenadas = [...(livro.imagens ?? [])].sort((a, b) => a.Ordem - b.Ordem)
    const primeira = imagensOrdenadas[0]
    return primeira ? this.livroService.resolveImageUrl(primeira.Caminho) : null
  }

  estaAlterando(idLivro: number): boolean {
    return this.alterandoIds().has(idLivro)
  }

  alternarVisibilidade(livro: Livro): void {
    if (this.estaAlterando(livro.IDLivro)) {
      return
    }

    this.erroAcao.set(null)
    const pendentes = new Set(this.alterandoIds())
    pendentes.add(livro.IDLivro)
    this.alterandoIds.set(pendentes)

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
          this.removerPendente(livro.IDLivro)
        },
        error: (err) => {
          this.erroAcao.set(
            extractApiError(err, 'Não foi possível alterar a visibilidade do livro.'),
          )
          this.removerPendente(livro.IDLivro)
        },
      })
  }

  private removerPendente(idLivro: number): void {
    const proximo = new Set(this.alterandoIds())
    proximo.delete(idLivro)
    this.alterandoIds.set(proximo)
  }
}
