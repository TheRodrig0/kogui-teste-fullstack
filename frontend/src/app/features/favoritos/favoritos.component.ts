import { CommonModule } from '@angular/common'
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { Livro } from '../../core/models/livro.model'
import { FavoritoService } from '../../core/services/favorito.service'
import { LivroService } from '../../core/services/livro.service'
import { extractApiError } from '../../core/utils/api-error'

@Component({
  selector: 'app-favoritos',
  imports: [CommonModule, RouterLink],
  templateUrl: './favoritos.component.html',
  styleUrl: './favoritos.component.scss',
})
export class FavoritosComponent implements OnInit {
  private readonly favoritoService = inject(FavoritoService)
  private readonly livroService = inject(LivroService)
  private readonly destroyRef = inject(DestroyRef)

  readonly livros = signal<Livro[]>([])
  readonly total = signal(0)
  readonly page = signal(1)
  readonly pageSize = 8
  readonly carregando = signal(false)
  readonly erro = signal<string | null>(null)
  readonly erroAcao = signal<string | null>(null)

  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)))
  readonly paginas = computed(() =>
    Array.from({ length: this.totalPaginas() }, (_, idx) => idx + 1),
  )

  ngOnInit(): void {
    this.carregarFavoritos()
  }

  carregarFavoritos(): void {
    this.carregando.set(true)
    this.erro.set(null)

    this.favoritoService
      .listar(this.page(), this.pageSize)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.livros.set(res.items)
          this.total.set(res.total)
          this.carregando.set(false)
        },
        error: (err) => {
          this.erro.set(
            extractApiError(err, 'Não foi possível carregar sua lista de livros favoritos.'),
          )
          this.carregando.set(false)
        },
      })
  }

  irParaPagina(destino: number): void {
    if (destino < 1 || destino > this.totalPaginas() || destino === this.page()) {
      return
    }
    this.page.set(destino)
    this.carregarFavoritos()
  }

  capaLivroUrl(livro: Livro): string | null {
    const imagensOrdenadas = [...(livro.imagens ?? [])].sort((a, b) => a.Ordem - b.Ordem)
    const primeira = imagensOrdenadas[0]
    return primeira ? this.livroService.resolveImageUrl(primeira.Caminho) : null
  }

  removerFavorito(livro: Livro, event: Event): void {
    event.stopPropagation()

    const livrosAnteriores = this.livros()
    const totalAnterior = this.total()

    this.erroAcao.set(null)
    this.livros.set(livrosAnteriores.filter((item) => item.IDLivro !== livro.IDLivro))
    this.total.set(Math.max(0, totalAnterior - 1))

    this.favoritoService
      .remover(livro.IDLivro)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.livros().length === 0 && this.page() > 1) {
            this.page.update((atual) => atual - 1)
            this.carregarFavoritos()
          }
        },
        error: (err) => {
          this.livros.set(livrosAnteriores)
          this.total.set(totalAnterior)
          this.erroAcao.set(extractApiError(err, 'Não foi possível remover o livro dos favoritos.'))
        },
      })
  }
}
