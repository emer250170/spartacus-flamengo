import { Injectable } from '@angular/core';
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

/**
 * Ponte entre o rastreamento (que manda o `recommend` junto com o `category`
 * da página) e o banner da categoria (que desenha os produtos recomendados).
 */
@Injectable({ providedIn: 'root' })
export class EmarsysCategoriaService {
  protected recos = new BehaviorSubject<EmarsysRecomendacoes | null>(null);

  readonly recomendacoes$: Observable<EmarsysRecomendacoes | null> =
    this.recos.asObservable();

  limpar(): void {
    this.recos.next(null);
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
  }
}
