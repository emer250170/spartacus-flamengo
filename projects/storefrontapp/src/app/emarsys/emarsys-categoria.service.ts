import { Injectable, inject } from '@angular/core';
import { WindowRef } from '@spartacus/core';
import { BehaviorSubject, Observable } from 'rxjs';

/** Produto recomendado pelo Emarsys Predict (campos do catálogo exportado) */
export interface EmarsysRecomendacao {
  id: string;
  title: string;
  link: string;
  image?: string;
  price?: number;
}

/** Recomendações de uma categoria (null = ainda não chegaram) */
export interface EmarsysRecomendacoes {
  categoria: string;
  itens: EmarsysRecomendacao[];
}

/** Id do elemento que o Predict exige para o comando recommend (a loja desenha os cards) */
export const EMARSYS_RECO_CONTAINER = 'fla-emarsys-reco-categoria';

/** Últimas recomendações por categoria, guardadas na aba (a troca de categoria recarrega a página) */
const CHAVE_GUARDADAS = 'fla-emarsys-recos';
/** Categorias guardadas no máximo */
const MAX_GUARDADAS = 12;

/**
 * Ponte entre o rastreamento (que manda o `recommend` junto com o `category`
 * da página) e o banner da categoria (que desenha os produtos recomendados).
 */
@Injectable({ providedIn: 'root' })
export class EmarsysCategoriaService {
  protected winRef = inject(WindowRef);
  protected recos = new BehaviorSubject<EmarsysRecomendacoes | null>(null);

  readonly recomendacoes$: Observable<EmarsysRecomendacoes | null> =
    this.recos.asObservable();

  limpar(): void {
    this.recos.next(null);
  }

  /**
   * Mostra na hora as recomendações da última visita a esta categoria (nesta aba);
   * a resposta nova do Predict substitui quando chegar.
   */
  mostrarGuardadas(categoria: string): void {
    const itens = this.lerGuardadas()[categoria];
    if (itens?.length) {
      this.recos.next({ categoria, itens });
    }
  }

  /** Resposta do Predict (`SC.page.products`) */
  receber(categoria: string, produtos: unknown): void {
    const lista = Array.isArray(produtos) ? produtos : [];
    const itens = lista
      .map((p: Record<string, unknown>) => ({
        id: String(p['id'] ?? ''),
        title: String(p['title'] ?? ''),
        link: String(p['link'] ?? ''),
        image: p['image'] ? String(p['image']) : undefined,
        price:
          p['price'] !== undefined && p['price'] !== ''
            ? Number(p['price'])
            : undefined,
      }))
      .filter((p) => p.id && p.title && p.link);
    this.recos.next({ categoria, itens });
    if (itens.length) {
      this.guardar(categoria, itens);
    }
  }

  protected lerGuardadas(): Record<string, EmarsysRecomendacao[]> {
    try {
      return JSON.parse(
        this.winRef.sessionStorage?.getItem(CHAVE_GUARDADAS) ?? '{}'
      );
    } catch {
      return {};
    }
  }

  protected guardar(categoria: string, itens: EmarsysRecomendacao[]): void {
    try {
      const todas = this.lerGuardadas();
      delete todas[categoria];
      todas[categoria] = itens;
      const chaves = Object.keys(todas);
      for (const k of chaves.slice(
        0,
        Math.max(0, chaves.length - MAX_GUARDADAS)
      )) {
        delete todas[k];
      }
      this.winRef.sessionStorage?.setItem(
        CHAVE_GUARDADAS,
        JSON.stringify(todas)
      );
    } catch {
      // armazenamento cheio ou bloqueado: segue sem guardar
    }
  }
}
