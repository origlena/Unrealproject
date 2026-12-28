import { apiRequest, ApiError } from './api';

export interface StoreListOptions {
  authRequired?: boolean;
  includeAll?: boolean;
}

export async function storeList<T = Record<string, any>>(
  collection: string,
  options: StoreListOptions = {}
): Promise<T[]> {
  const qs = options.includeAll ? '?all=true' : '';
  const res = await apiRequest<{ items: T[] }>(
    `/api/store/${encodeURIComponent(collection)}${qs}`,
    { authRequired: Boolean(options.authRequired) }
  );
  return Array.isArray(res?.items) ? res.items : [];
}

export async function storeGet<T = Record<string, any>>(
  collection: string,
  id: string,
  options: { authRequired?: boolean } = {}
): Promise<T | null> {
  try {
    const res = await apiRequest<{ item: T | null }>(
      `/api/store/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`,
      { authRequired: Boolean(options.authRequired) }
    );
    return res?.item ?? null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function storeCreate<T = Record<string, any>>(
  collection: string,
  data: Record<string, any>
): Promise<T> {
  const res = await apiRequest<{ item: T }>(
    `/api/store/${encodeURIComponent(collection)}`,
    {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ data }),
    }
  );
  return res.item;
}

export async function storeSet<T = Record<string, any>>(
  collection: string,
  id: string,
  data: Record<string, any>,
  merge = true
): Promise<T> {
  const res = await apiRequest<{ item: T }>(
    `/api/store/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      authRequired: true,
      body: JSON.stringify({ data, merge }),
    }
  );
  return res.item;
}

export async function storeUpdate<T = Record<string, any>>(
  collection: string,
  id: string,
  data: Record<string, any>
): Promise<T> {
  const res = await apiRequest<{ item: T }>(
    `/api/store/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      authRequired: true,
      body: JSON.stringify({ data }),
    }
  );
  return res.item;
}

export interface StoreDeleteResponse {
  ok?: boolean;
  deleted?: boolean;
  id?: string;
  deletedProductIds?: string[];
  deletedProjectIds?: string[];
  removedMediaPaths?: string[];
}

export async function storeDelete(
  collection: string,
  id: string
): Promise<StoreDeleteResponse> {
  return apiRequest<StoreDeleteResponse>(
    `/api/store/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      authRequired: true,
    }
  );
}

export function generateId(prefix?: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}-${rand}` : rand;
}
