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

const SESSION_CACHE_KEY = 'cl_v4_catalog_swr_v1';
const SESSION_TTL_MS = 2 * 60 * 1000;

interface StoredCatalogSnapshot {
  savedAt: number;
  products: Product[];
  projects: Project[];
  categories: Category[];
}

function readSessionSnapshot(): {
  products: Product[];
  projects: Project[];
  categories: Category[];
  isFresh: boolean;
} | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCatalogSnapshot;
    if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.projects)) {
      return null;
    }
    const age = Date.now() - Number(parsed.savedAt || 0);
    return {
      products: parsed.products,
      projects: parsed.projects,
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      isFresh: age >= 0 && age < SESSION_TTL_MS,
    };
  } catch {
    return null;
  }
}

function writeSessionSnapshot(products: Product[], projects: Project[], categories: Category[]) {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const payload: StoredCatalogSnapshot = {
      savedAt: Date.now(),
      products,
      projects,
      categories,
    };
    window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore sessionStorage quota issues gracefully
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
    session: ReturnType<typeof readSessionSnapshot>;
    products: Product[] | null;
    projects: Project[] | null;
    categories: Category[] | null;
  } | null>(null);

  if (!initialSnapshotRef.current) {
    initialSnapshotRef.current = {
      session: readSessionSnapshot(),
      products: productService.getCachedPublishedProducts(),
      projects: projectService.getCachedPublishedProjects(),
      categories: categoryService.getCachedCategories(),
    };
  }

  const initialSession = initialSnapshotRef.current.session;
  const initialMemoryProducts = initialSnapshotRef.current.products;
  const initialMemoryProjects = initialSnapshotRef.current.projects;
  const initialMemoryCategories = initialSnapshotRef.current.categories;

  const [products, setProducts] = useState<Product[]>(
    () => initialMemoryProducts || initialSession?.products || []
  );
  const [projects, setProjects] = useState<Project[]>(
    () => initialMemoryProjects || initialSession?.projects || []
  );
  const [categories, setCategories] = useState<Category[]>(
    () => initialMemoryCategories || initialSession?.categories || []
  );

  const hasInitialData =
    Boolean(initialMemoryProducts || initialMemoryProjects || initialSession);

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

        if (isMountedRef.current) {
          setProducts(Array.isArray(prodList) ? prodList : []);
          setProjects(Array.isArray(projList) ? projList : []);
          setCategories(Array.isArray(catList) ? catList : []);
        }
        writeSessionSnapshot(
          Array.isArray(prodList) ? prodList : [],
          Array.isArray(projList) ? projList : [],
          Array.isArray(catList) ? catList : []
        );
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
    if (!snap?.session?.isFresh || !snap.products || !snap.projects) {
      void refresh(false);
    } else {
      setLoading(false);
    }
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
