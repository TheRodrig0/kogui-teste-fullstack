import { CommonModule } from '@angular/common'
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { Observable, catchError, of, switchMap } from 'rxjs'
import { Livro } from '../../core/models/livro.model'
import { AuthService } from '../../core/services/auth.service'
import { FavoritoService } from '../../core/services/favorito.service'
import { LivroService } from '../../core/services/livro.service'
import { extractApiError } from '../../core/utils/api-error'

@Component({
  selector: 'app-livro-detalhe',
  imports: [CommonModule, RouterLink],
  templateUrl: './livro-detalhe.component.html',
  styleUrl: './livro-detalhe.component.scss',
})
export class LivroDetalheComponent implements OnInit {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  readonly livroService = inject(LivroService)
  private readonly favoritoService = inject(FavoritoService)
  readonly auth = inject(AuthService)

  readonly livro = signal<Livro | null>(null)
  readonly outrasObras = signal<Livro[]>([])
  readonly carregando = signal(true)
  readonly erro = signal<string | null>(null)
  readonly imagemAtivaIndex = signal(0)
  readonly favoritosIds = signal<Set<number>>(new Set())
  readonly processandoFavorito = signal(false)
  readonly erroFavorito = signal<string | null>(null)

  readonly imagensOrdenadas = computed(() =>
    [...(this.livro()?.imagens ?? [])].sort((a, b) => a.Ordem - b.Ordem),
  )

  readonly imagemSelecionadaUrl = computed(() => {
    const imgs = this.imagensOrdenadas()
    if (imgs.length === 0) return null
    const index = Math.min(this.imagemAtivaIndex(), imgs.length - 1)
    return this.livroService.resolveImageUrl(imgs[index].Caminho)
  })

  readonly isFavoritado = computed(() => {
    const id = this.livro()?.IDLivro
    return id ? this.favoritosIds().has(id) : false
  })

  readonly podeFavoritar = computed(
    () => !this.auth.isAuthenticated() || this.auth.userRole() === 'LEITOR',
  )

  readonly podeEditar = computed(() => {
    const atual = this.livro()
    if (!atual) return false
    const role = this.auth.userRole()
    if (role === 'BACKOFFICE') return true
    return role === 'ESCRITOR' && this.auth.currentUser()?.IDUsuario === atual.IDUsuario
  })

  ngOnInit(): void {
    this.carregarFavoritosSeLeitor()

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = Number(params.get('id'))
          this.imagemAtivaIndex.set(0)
          this.outrasObras.set([])
          this.erroFavorito.set(null)

          if (!Number.isInteger(id) || id <= 0) {
            this.livro.set(null)
            this.erro.set('Livro não encontrado.')
            this.carregando.set(false)
            return of(null)
          }

          this.carregando.set(true)
          this.erro.set(null)
          return this.livroService.obterDetalhe(id).pipe(
            catchError((err: unknown) => {
              this.livro.set(null)
              this.erro.set(extractApiError(err, 'Não foi possível carregar os detalhes do livro.'))
              this.carregando.set(false)
              return of(null)
            }),
          )
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((livro) => {
        if (!livro) return
        this.livro.set(livro)
        this.carregando.set(false)
        this.carregarOutrasObras(livro)
      })
  }

  selecionarImagem(index: number): void {
    this.imagemAtivaIndex.set(index)
  }

  capaLivroUrl(livro: Livro): string | null {
    const imgs = [...(livro.imagens ?? [])].sort((a, b) => a.Ordem - b.Ordem)
    return imgs[0] ? this.livroService.resolveImageUrl(imgs[0].Caminho) : null
  }

  alternarFavoritoPrincipal(): void {
    const atual = this.livro()
    if (!atual) return

    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/entrar'], {
        queryParams: { redirect: `/livros/${atual.IDLivro}` },
      })
      return
    }

    if (this.auth.userRole() !== 'LEITOR' || this.processandoFavorito()) return

    this.erroFavorito.set(null)
    this.processandoFavorito.set(true)
    const jaFavorito = this.favoritosIds().has(atual.IDLivro)

    this.executarToggleFavorito(atual.IDLivro, jaFavorito, () => {
      this.processandoFavorito.set(false)
    })
  }

  alternarFavoritoCard(livro: Livro, event: Event): void {
    event.stopPropagation()
    event.preventDefault()

    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/entrar'], {
        queryParams: { redirect: `/livros/${this.livro()?.IDLivro ?? livro.IDLivro}` },
      })
      return
    }

    if (this.auth.userRole() !== 'LEITOR') return

    const jaFavorito = this.favoritosIds().has(livro.IDLivro)
    this.executarToggleFavorito(livro.IDLivro, jaFavorito)
  }

  private executarToggleFavorito(idLivro: number, jaFavorito: boolean, onDone?: () => void): void {
    const proximo = new Set(this.favoritosIds())
    if (jaFavorito) {
      proximo.delete(idLivro)
    } else {
      proximo.add(idLivro)
    }
    this.favoritosIds.set(proximo)

    const req$: Observable<unknown> = jaFavorito
      ? this.favoritoService.remover(idLivro)
      : this.favoritoService.adicionar(idLivro)

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        onDone?.()
      },
      error: (err: unknown) => {
        const rollback = new Set(this.favoritosIds())
        if (jaFavorito) {
          rollback.add(idLivro)
        } else {
          rollback.delete(idLivro)
        }
        this.favoritosIds.set(rollback)
        this.erroFavorito.set(extractApiError(err, 'Não foi possível atualizar os favoritos.'))
        onDone?.()
      },
    })
  }

  private carregarFavoritosSeLeitor(): void {
    if (this.auth.userRole() !== 'LEITOR') return
    this.favoritoService
      .listar(1, 50)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.favoritosIds.set(new Set(res.items.map((item) => item.IDLivro)))
        },
      })
  }

  private carregarOutrasObras(atual: Livro): void {
    this.livroService
      .listarPublicos({ autor: atual.autor.Nome, size: 4 })
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (!res) return
        this.outrasObras.set(res.items.filter((item) => item.IDLivro !== atual.IDLivro))
      })
  }
}
