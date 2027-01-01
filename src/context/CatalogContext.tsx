import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Category, Product, Project } from '../types';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { categoryService } from '../services/categoryService';
import { classifyCatalog, KitCatalogEntry } from '../utils/catalog';

const LOCAL_CACHE_KEY = 'cl_v6_catalog_swr_v1';
const LEGACY_SESSION_CACHE_KEY = 'cl_v4_catalog_swr_v1';
const SWR_TTL_MS = 3 * 60 * 1000;

interface StoredCatalogSnapshot {
  savedAt: number;
  products: Product[];
  projects: Project[];
  categories: Category[];
}

function getStorageBackend(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    if (window.localStorage) return window.localStorage;
  } catch {
    // Ignore storage access restriction
  }
  try {
    if (window.sessionStorage) return window.sessionStorage;
  } catch {
    // Ignore
  }
  return null;
}

function readCatalogSnapshot(): {
  products: Product[];
  projects: Project[];
  categories: Category[];
  isFresh: boolean;
} | null {
  if (typeof window === 'undefined') return null;
  const backends = [window.localStorage, window.sessionStorage].filter(Boolean);
  for (const store of backends) {
    for (const key of [LOCAL_CACHE_KEY, LEGACY_SESSION_CACHE_KEY]) {
      try {
        const raw = store.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as StoredCatalogSnapshot;
        if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.projects)) {
          continue;
        }
        const age = Date.now() - Number(parsed.savedAt || 0);
        return {
          products: parsed.products,
          projects: parsed.projects,
          categories: Array.isArray(parsed.categories) ? parsed.categories : [],
          isFresh: age >= 0 && age < SWR_TTL_MS,
        };
      } catch {
        // Continue checking fallback storage
      }
    }
  }
  return null;
}

function writeCatalogSnapshot(products: Product[], projects: Project[], categories: Category[]) {
  const store = getStorageBackend();
  if (!store) return;
  try {
    const payload: StoredCatalogSnapshot = {
      savedAt: Date.now(),
      products,
      projects,
      categories,
    };
    store.setItem(LOCAL_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function clearCatalogLocalCache(): void {
  if (typeof window === 'undefined') return;
  const backends = [window.localStorage, window.sessionStorage].filter(Boolean);
  for (const store of backends) {
    try {
      store.removeItem(LOCAL_CACHE_KEY);
      store.removeItem(LEGACY_SESSION_CACHE_KEY);
    } catch {
      // Ignore storage access restriction
    }
  }
}

interface CatalogContextValue {
  products: Product[];
  projects: Project[];
  categories: Category[];
  kits: KitCatalogEntry[];
  parts: Product[];
  partCategories: Array<{ id: string; name: string; count: number }>;
  kitCategories: Array<{ id: string; name: string; count: number }>;
  loading: boolean;
  refreshing: boolean;
  refresh: (force?: boolean) => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue | undefined>(undefined);

export const CatalogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSnapshotRef = useRef<{
    persisted: ReturnType<typeof readCatalogSnapshot>;
    products: Product[] | null;
    projects: Project[] | null;
    categories: Category[] | null;
  } | null>(null);

  if (!initialSnapshotRef.current) {
    initialSnapshotRef.current = {
      persisted: readCatalogSnapshot(),
      products: productService.getCachedPublishedProducts(),
      projects: projectService.getCachedPublishedProjects(),
      categories: categoryService.getCachedCategories(),
    };
  }

  const initialPersisted = initialSnapshotRef.current.persisted;
  const initialMemoryProducts = initialSnapshotRef.current.products;
  const initialMemoryProjects = initialSnapshotRef.current.projects;
  const initialMemoryCategories = initialSnapshotRef.current.categories;

  const [products, setProducts] = useState<Product[]>(
    () => initialMemoryProducts || initialPersisted?.products || []
  );
  const [projects, setProjects] = useState<Project[]>(
    () => initialMemoryProjects || initialPersisted?.projects || []
  );
  const [categories, setCategories] = useState<Category[]>(
    () => initialMemoryCategories || initialPersisted?.categories || []
  );

  const hasInitialData =
    Boolean(initialMemoryProducts || initialMemoryProjects || initialPersisted);

  const [loading, setLoading] = useState<boolean>(() => !hasInitialData);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const didInitRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async (force = false) => {
    if (inFlightRef.current && !force) {
      return inFlightRef.current;
    }

    const task = (async () => {
      try {
        if (isMountedRef.current) {
          setRefreshing(true);
        }
        const [prodList, projList, catList] = await Promise.all([
          productService.getPublishedProducts({ forceRefresh: force }),
          projectService.getPublishedProjects({ forceRefresh: force }),
          categoryService.getCategories({ forceRefresh: force }),
        ]);

        const safeProds = Array.isArray(prodList) ? prodList : [];
        const safeProjs = Array.isArray(projList) ? projList : [];
        const safeCats = Array.isArray(catList) ? catList : [];

        if (isMountedRef.current) {
          setProducts(safeProds);
          setProjects(safeProjs);
          setCategories(safeCats);
        }

        if (safeProds.length === 0 && safeProjs.length === 0) {
          const store = getStorageBackend();
          if (store) {
            try {
              store.removeItem(LOCAL_CACHE_KEY);
              store.removeItem(LEGACY_SESSION_CACHE_KEY);
            } catch {}
          }
        } else {
          writeCatalogSnapshot(safeProds, safeProjs, safeCats);
        }
      } catch (error) {
        console.error('Catalog refresh failed:', error);
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    const snap = initialSnapshotRef.current;
    if (snap?.persisted) {
      setLoading(false);
    }
    if (snap?.persisted?.isFresh) {
      return;
    }
    void refresh(false);
  }, [refresh]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      void refresh(true);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [refresh]);

  const classified = useMemo(
    () => classifyCatalog(products, projects, categories),
    [products, projects, categories]
  );

  const value = useMemo<CatalogContextValue>(
    () => ({
      products,
      projects,
      categories,
      kits: classified.kits,
      parts: classified.parts,
      partCategories: classified.partCategories,
      kitCategories: classified.kitCategories,
      loading,
      refreshing,
      refresh,
    }),
    [products, projects, categories, classified, loading, refreshing, refresh]
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
};

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error('useCatalog must be used inside a CatalogProvider');
  }
  return ctx;
}
