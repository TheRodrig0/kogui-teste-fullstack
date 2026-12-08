import { CommonModule } from '@angular/common'
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  of,
  switchMap,
} from 'rxjs'
import { AutocompleteItem, Livro } from '../../core/models/livro.model'
import { AuthService } from '../../core/services/auth.service'
import { FavoritoService } from '../../core/services/favorito.service'
import { LivroService } from '../../core/services/livro.service'

@Component({
  selector: 'app-catalogo',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './catalogo.component.html',
  styleUrl: './catalogo.component.scss',
})
export class CatalogoComponent implements OnInit {
  private readonly livroService = inject(LivroService)
  private readonly favoritoService = inject(FavoritoService)
  readonly auth = inject(AuthService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)

  private readonly buscaLivroInput$ = new Subject<string>()
  private readonly buscaAutorInput$ = new Subject<string>()
  private readonly filtroLive$ = new Subject<void>()

  readonly livros = signal<Livro[]>([])
  readonly destaquesHero = signal<Livro[]>([])
  readonly total = signal(0)
  readonly page = signal(1)
  readonly pageSize = 8
  readonly carregando = signal(false)
  readonly erro = signal<string | null>(null)

  readonly filtroNome = signal('')
  readonly filtroAutor = signal('')

  readonly sugestoesLivros = signal<AutocompleteItem[]>([])
  readonly sugestoesAutores = signal<AutocompleteItem[]>([])
  readonly dropdownLivroAberto = signal(false)
  readonly dropdownAutorAberto = signal(false)
  readonly favoritosIds = signal<Set<number>>(new Set())
  private readonly favoritosEmProcessamento = new Set<number>()

  constructor() {
    effect(() => {
      if (!this.auth.isAuthenticated()) {
        this.favoritosIds.set(new Set())
      }
    })
  }

  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)))
  readonly paginas = computed(() =>
    Array.from({ length: this.totalPaginas() }, (_, idx) => idx + 1),
  )

  readonly temFiltrosAtivos = computed(() =>
    Boolean(this.filtroNome().trim() || this.filtroAutor().trim()),
  )

  readonly textoTotalLivros = computed(() => {
    const qtd = this.total()
    return qtd === 1 ? '1 livro disponível' : `${qtd} livros disponíveis`
  })

  readonly capaDestaquePrincipal = computed(() => this.destaquesHero()[0] ?? null)
  readonly capaDestaqueSecundaria = computed(() => this.destaquesHero()[1] ?? null)

  ngOnInit(): void {
    this.configurarAutocomplete()
    this.configurarFiltroAoVivo()
    this.carregarFavoritosSeLeitor()

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const nome = params.get('nome') ?? ''
      const autor = params.get('autor') ?? ''
      const pagina = Math.max(1, Number(params.get('page') ?? 1) || 1)

      this.filtroNome.set(nome)
      this.filtroAutor.set(autor)
      this.page.set(pagina)
      this.carregarLivros()

      if ((nome.trim() || autor.trim() || pagina > 1) && this.destaquesHero().length === 0) {
        this.carregarDestaquesHero()
      }
    })
  }

  onNomeDigitado(valor: string): void {
    this.filtroNome.set(valor)
    if (!valor.trim()) {
      this.sugestoesLivros.set([])
      this.dropdownLivroAberto.set(false)
    } else {
      this.buscaLivroInput$.next(valor)
    }
    this.filtroLive$.next()
  }

  onAutorDigitado(valor: string): void {
    this.filtroAutor.set(valor)
    if (!valor.trim()) {
      this.sugestoesAutores.set([])
      this.dropdownAutorAberto.set(false)
    } else {
      this.buscaAutorInput$.next(valor)
    }
    this.filtroLive$.next()
  }

  limparNome(): void {
    this.filtroNome.set('')
    this.sugestoesLivros.set([])
    this.dropdownLivroAberto.set(false)
    this.aplicarFiltros('', this.filtroAutor(), 1, true)
  }

  limparAutor(): void {
    this.filtroAutor.set('')
    this.sugestoesAutores.set([])
    this.dropdownAutorAberto.set(false)
    this.aplicarFiltros(this.filtroNome(), '', 1, true)
  }

  selecionarSugestaoLivro(item: AutocompleteItem): void {
    this.dropdownLivroAberto.set(false)
    void this.router.navigate(['/livros', item.id])
  }

  selecionarSugestaoAutor(item: AutocompleteItem): void {
    this.dropdownAutorAberto.set(false)
    this.aplicarFiltros(this.filtroNome(), item.valor, 1, true)
  }

  aplicarFiltros(
    nome = this.filtroNome(),
    autor = this.filtroAutor(),
    page = 1,
    replaceUrl = false,
  ): void {
    const queryParams: Record<string, string | number | null> = {
      nome: nome.trim() || null,
      autor: autor.trim() || null,
      page: page > 1 ? page : null,
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl,
    })
  }

  limparFiltros(): void {
    this.sugestoesLivros.set([])
    this.sugestoesAutores.set([])
    this.dropdownLivroAberto.set(false)
    this.dropdownAutorAberto.set(false)
    this.aplicarFiltros('', '', 1, true)
  }

  irParaPagina(destino: number): void {
    if (destino < 1 || destino > this.totalPaginas() || destino === this.page()) {
      return
    }
    this.aplicarFiltros(this.filtroNome(), this.filtroAutor(), destino)
    this.rolarParaCatalogo()
  }

  rolarParaCatalogo(): void {
    const el = document.getElementById('catalogo')
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  capaLivroUrl(livro: Livro): string | null {
    const imagensOrdenadas = [...(livro.imagens ?? [])].sort((a, b) => a.Ordem - b.Ordem)
    const primeira = imagensOrdenadas[0]
    return primeira ? this.livroService.resolveImageUrl(primeira.Caminho) : null
  }

  isFavoritado(idLivro: number): boolean {
    return this.favoritosIds().has(idLivro)
  }

  alternarFavorito(livro: Livro, event: Event): void {
    event.stopPropagation()
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/entrar'])
      return
    }
    if (this.auth.userRole() !== 'LEITOR') {
      return
    }
    if (this.favoritosEmProcessamento.has(livro.IDLivro)) {
      return
    }

    this.favoritosEmProcessamento.add(livro.IDLivro)
    const atual = new Set(this.favoritosIds())
    const jaFavorito = atual.has(livro.IDLivro)

    if (jaFavorito) {
      atual.delete(livro.IDLivro)
      this.favoritosIds.set(atual)
      this.favoritoService
        .remover(livro.IDLivro)
        .pipe(finalize(() => this.favoritosEmProcessamento.delete(livro.IDLivro)))
        .subscribe({
          error: () => {
            if (!this.auth.isAuthenticated()) return
            const rollback = new Set(this.favoritosIds())
            rollback.add(livro.IDLivro)
            this.favoritosIds.set(rollback)
          },
        })
    } else {
      atual.add(livro.IDLivro)
      this.favoritosIds.set(atual)
      this.favoritoService
        .adicionar(livro.IDLivro)
        .pipe(finalize(() => this.favoritosEmProcessamento.delete(livro.IDLivro)))
        .subscribe({
          error: () => {
            if (!this.auth.isAuthenticated()) return
            const rollback = new Set(this.favoritosIds())
            rollback.delete(livro.IDLivro)
            this.favoritosIds.set(rollback)
          },
        })
    }
  }

  private configurarAutocomplete(): void {
    this.buscaLivroInput$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((termo) =>
          termo.trim()
            ? this.livroService
                .autocomplete(termo, 8, 'livro')
                .pipe(catchError(() => of({ sugestoes: [] })))
            : of({ sugestoes: [] }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.sugestoesLivros.set(res.sugestoes)
        this.dropdownLivroAberto.set(res.sugestoes.length > 0)
      })

    this.buscaAutorInput$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((termo) =>
          termo.trim()
            ? this.livroService
                .autocomplete(termo, 8, 'autor')
                .pipe(catchError(() => of({ sugestoes: [] })))
            : of({ sugestoes: [] }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.sugestoesAutores.set(res.sugestoes)
        this.dropdownAutorAberto.set(res.sugestoes.length > 0)
      })
  }

  private configurarFiltroAoVivo(): void {
    this.filtroLive$.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.aplicarFiltros(this.filtroNome(), this.filtroAutor(), 1, true)
    })
  }

  private carregarLivros(): void {
    this.carregando.set(true)
    this.erro.set(null)

    this.livroService
      .listarPublicos({
        nome: this.filtroNome(),
        autor: this.filtroAutor(),
        page: this.page(),
        size: this.pageSize,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.livros.set(res.items)
          this.total.set(res.total)
          if (
            !this.filtroNome().trim() &&
            !this.filtroAutor().trim() &&
            this.page() === 1 &&
            this.destaquesHero().length === 0
          ) {
            this.destaquesHero.set(res.items.slice(0, 2))
          }
          this.carregando.set(false)
        },
        error: () => {
          this.erro.set('Não foi possível carregar o catálogo no momento.')
          this.carregando.set(false)
        },
      })
  }

  private carregarDestaquesHero(): void {
    this.livroService
      .listarPublicos({ page: 1, size: 2 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.destaquesHero.set(res.items.slice(0, 2))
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
          this.favoritosIds.set(new Set(res.items.map((l) => l.IDLivro)))
        },
      })
  }
}
