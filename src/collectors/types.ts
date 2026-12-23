import type { Http } from '../http/client.ts';

export interface CollectedItem {
  sourceItemKey: string;
  sourceUrl: string;
  title: string;
  agency?: string;
  editalNumber?: string;
  year?: number;
  publishedAt?: string;
  deadlineRaw?: string;
  documentUrls: string[];
  rawText?: string;
  metadata: Record<string, unknown>;
}

export interface CollectResult { items: CollectedItem[]; warnings: string[] }

/** Não escreve no banco nem notifica. Falha total lança erro; falha em um item vira aviso. */
export interface Collector {
  id: string;
  name: string;
  strategy: 'api' | 'rss' | 'html' | 'browser';
  baseUrl: string;
  collect(context: { http: Http }): Promise<CollectResult>;
}
