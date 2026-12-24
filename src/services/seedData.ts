import { storeDelete, storeList, storeSet } from '../lib/supabaseStore';

const INITIAL_CATEGORIES: any[] = [];
const INITIAL_PRODUCTS: any[] = [];

/**
 * Legacy seed hook retained as a safe no-op for manual catalog entry launches.
 * Removes legacy sample project IDs only when explicitly called by an admin.
 */
export const seedInitialDatabase = async () => {
  try {
    await storeDelete('projects', 'proj_rover_guide').catch(() => {});
    await storeDelete('projects', 'proj_weather_guide').catch(() => {});

    const products = await storeList<any>('products', { authRequired: false });
    if (products.length === 0 && (INITIAL_CATEGORIES.length > 0 || INITIAL_PRODUCTS.length > 0)) {
      for (const cat of INITIAL_CATEGORIES) {
        await storeSet('categories', cat.id, cat, true);
      }
      for (const prod of INITIAL_PRODUCTS) {
        await storeSet('products', prod.id, prod, true);
      }
    }
  } catch (err) {
    console.warn('Notice seeding database:', err);
  }
};
