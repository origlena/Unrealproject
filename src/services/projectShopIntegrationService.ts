import { Project, Product, MappedComponentPart } from '../types';
import { resolveCanonicalSlug } from '../config/slugAliases';

/**
 * Normalizes text for reliable matching between BOM component names and Shop product titles.
 */
function normalizeName(str: unknown): string {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BOARD_VARIANT_PATTERNS: ReadonlyArray<{ id: string; pattern: RegExp }> = [
  { id: 'mega', pattern: /\b(?:arduino\s*)?mega(?:\s*2560)?\b/i },
  { id: 'uno', pattern: /\b(?:arduino\s*)?uno(?:\s*r[34])?\b/i },
  { id: 'nano', pattern: /\b(?:arduino\s*)?nano\b/i },
  { id: 'leonardo', pattern: /\b(?:arduino\s*)?leonardo\b/i },
  { id: 'esp32', pattern: /\besp\s*-?\s*32\b/i },
  { id: 'esp8266', pattern: /\b(?:esp\s*-?\s*8266|nodemcu)\b/i },
];

function detectBoardVariants(text: string): Set<string> {
  const found = new Set<string>();
  for (const v of BOARD_VARIANT_PATTERNS) {
    if (v.pattern.test(text)) found.add(v.id);
  }
  return found;
}

function hasConflictingBoardVariant(itemName: string, productName: string): boolean {
  const itemVariants = detectBoardVariants(itemName);
  if (itemVariants.size === 0) return false;
  const prodVariants = detectBoardVariants(productName);
  if (prodVariants.size === 0) return false;
  // Require at least one shared board variant when both name specific microcontroller boards
  for (const v of itemVariants) {
    if (prodVariants.has(v)) return false;
  }
  return true;
}

/**
 * Keywords for key hardware categories to detect compatibility without hallucination.
 */
const HARDWARE_MATCH_PATTERNS: Array<{ pattern: RegExp; tags: string[] }> = [
  { pattern: /\b(?:arduino\s*)?uno(?:\s*r[34])?\b/i, tags: ['arduino', 'uno'] },
  { pattern: /\b(?:arduino\s*)?nano\b/i, tags: ['arduino', 'nano'] },
  { pattern: /\b(?:arduino\s*)?mega(?:\s*2560)?\b/i, tags: ['arduino', 'mega'] },
  { pattern: /\besp\s*-?\s*32\b/i, tags: ['esp32', 'wifi', 'iot', 'microcontroller'] },
  { pattern: /\b(?:esp\s*-?\s*8266|nodemcu)\b/i, tags: ['esp8266', 'nodemcu', 'wifi', 'iot'] },
  { pattern: /hc\s*-?\s*sr04|ultrasonic/i, tags: ['ultrasonic', 'sensor', 'distance'] },
  { pattern: /sg90|micro\s*servo|mg995|mg996/i, tags: ['servo', 'motor', 'sg90'] },
  { pattern: /l298n|l293d|motor\s*driver/i, tags: ['motor driver', 'l298n', 'driver'] },
  { pattern: /oled|i2c\s*display|128x64/i, tags: ['oled', 'display', 'screen'] },
  { pattern: /dht11|dht22|temp.*humid/i, tags: ['dht11', 'temperature', 'humidity', 'sensor'] },
  { pattern: /pir|motion\s*sensor/i, tags: ['pir', 'motion', 'sensor'] },
  { pattern: /breadboard/i, tags: ['breadboard', 'prototyping'] },
  { pattern: /jumper\s*wires?|dupont/i, tags: ['jumper', 'wires', 'cable'] },
  { pattern: /dc\s*motor|gear\s*motor|bo\s*motor/i, tags: ['dc motor', 'motor', 'bo motor'] },
  { pattern: /buzzer|piezo/i, tags: ['buzzer', 'audio', 'piezo'] },
  { pattern: /battery\s*(holder|clip|9v|18650)/i, tags: ['battery', 'power'] },
  { pattern: /relay\s*module/i, tags: ['relay', 'switch'] },
];

function isSparePartProduct(p: Product): boolean {
  const rawType = String(p.productType || p.product_type || '').trim().toLowerCase();
  if (rawType === 'kit') return false;
  if (rawType === 'part') return true;
  // Legacy products without explicit productType: treat items linked to a project as kits
  return !Boolean(p.linkedProjectSlug && p.linkedProjectSlug.trim());
}

export function isParentKitForProject(product: Product, project: Project): boolean {
  if (project.productId && product.id === project.productId) return true;
  if (product.projectId && product.projectId === project.id) return true;
  if (
    product.linkedProjectSlug &&
    project.slug &&
    resolveCanonicalSlug('project', product.linkedProjectSlug).toLowerCase() ===
      resolveCanonicalSlug('project', project.slug).toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function resolveProjectMappedComponents(
  project: Project,
  allProducts: Product[]
): MappedComponentPart[] {
  // STRICT: BOM components must only resolve to published spare parts and NEVER to the parent kit itself.
  const candidateParts = allProducts.filter(
    (p) => p.status === 'published' && isSparePartProduct(p) && !isParentKitForProject(p, project)
  );
  const mapped: MappedComponentPart[] = [];

  // Source 1: project.requiredComponents
  const rawComponents = project.requiredComponents || [];
  // Source 2: project.kitContents (if requiredComponents is empty)
  const kitItems = project.kitContents || [];

  const unifiedList: Array<{ name: string; quantity: string | number; isRequired: boolean; description?: string; componentId?: string }> = [];

  if (rawComponents.length > 0) {
    rawComponents.forEach((c) => {
      unifiedList.push({
        name: c.name,
        quantity: c.quantity || 1,
        isRequired: c.isRequired !== false,
        description: c.description,
      });
    });
  } else if (kitItems.length > 0) {
    kitItems.forEach((k) => {
      unifiedList.push({
        name: k.name,
        quantity: k.quantity || 1,
        isRequired: k.isIncluded !== false,
        description: k.description,
        componentId: k.componentId,
      });
    });
  } else if (project.components && project.components.length > 0) {
    project.components.forEach((compName) => {
      unifiedList.push({
        name: compName,
        quantity: 1,
        isRequired: true,
      });
    });
  }

  unifiedList.forEach((item) => {
    const normItem = normalizeName(item.name);

    // Strategy 1: Direct ID or SKU match within spare parts only (still guard against board-variant mismatch)
    let matched = candidateParts.find((p) => {
      if (hasConflictingBoardVariant(item.name, p.name)) return false;
      if (item.componentId && p.id === item.componentId) return true;
      if (p.sku && item.name.toLowerCase().includes(p.sku.toLowerCase())) return true;
      return false;
    });

    // Strategy 2: Exact normalized match first, then substring, then strict board-variant pattern match
    if (!matched && normItem.length > 1) {
      matched = candidateParts.find((p) => {
        if (hasConflictingBoardVariant(item.name, p.name)) return false;
        const normProd = normalizeName(p.name);
        return Boolean(normProd) && normProd === normItem;
      });
    }

    if (!matched && normItem.length > 1) {
      matched = candidateParts.find((p) => {
        if (hasConflictingBoardVariant(item.name, p.name)) return false;
        const normProd = normalizeName(p.name);
        if (!normProd) return false;
        if (normProd.includes(normItem) || normItem.includes(normProd)) return true;

        for (const patternObj of HARDWARE_MATCH_PATTERNS) {
          if (patternObj.pattern.test(item.name) && patternObj.pattern.test(p.name)) {
            return true;
          }
        }
        return false;
      });
    }

    // Compatible spare-part alternatives only
    let compatibleAlternatives: Product[] = [];
    if (matched) {
      compatibleAlternatives = candidateParts
        .filter((p) => {
          if (p.id === matched?.id) return false;
          if (matched?.categoryId && p.categoryId === matched.categoryId) return true;
          for (const patternObj of HARDWARE_MATCH_PATTERNS) {
            if (patternObj.pattern.test(matched!.name) && patternObj.pattern.test(p.name)) {
              return true;
            }
          }
          return false;
        })
        .slice(0, 2);
    }

    mapped.push({
      componentName: item.name,
      quantity: item.quantity,
      isRequired: item.isRequired,
      description: item.description,
      matchedProduct: matched,
      isAvailable: Boolean(matched && matched.stock > 0),
      compatibleAlternatives,
    });
  });

  return mapped;
}

export const projectShopIntegrationService = {
  /**
   * Maps a project's BOM and required components to published Shop spare parts only.
   */
  getProjectMappedComponents(project: Project, allProducts: Product[]): MappedComponentPart[] {
    return resolveProjectMappedComponents(project, allProducts);
  },

  /**
   * Finds all projects that use a given Shop product in their BOM or curriculum.
   */
  getProjectsUsingProduct(product: Product, allProjects: Project[]): Project[] {
    if (!product || typeof product !== 'object') return [];
    const prodName = typeof product.name === 'string' ? product.name : '';
    const publishedProjects = (Array.isArray(allProjects) ? allProjects : []).filter(
      (p) => p && typeof p === 'object' && p.status === 'published'
    );
    const normProd = normalizeName(prodName);

    return publishedProjects.filter((proj) => {
      // 1. Direct explicit link
      if (product.projectId && product.projectId === proj.id) return true;
      if (proj.productId && proj.productId === product.id) return true;
      if (!normProd) return false;

      // 2. Search in requiredComponents
      if (Array.isArray(proj.requiredComponents) && proj.requiredComponents.length > 0) {
        const hasComp = proj.requiredComponents.some((c) => {
          const cName = c && typeof c === 'object' && typeof c.name === 'string' ? c.name : '';
          const normC = normalizeName(cName);
          if (!normC) return false;
          if (normC.includes(normProd) || normProd.includes(normC)) return true;
          for (const patternObj of HARDWARE_MATCH_PATTERNS) {
            if (patternObj.pattern.test(cName) && patternObj.pattern.test(prodName)) {
              return true;
            }
          }
          return false;
        });
        if (hasComp) return true;
      }

      // 3. Search in kitContents
      if (Array.isArray(proj.kitContents) && proj.kitContents.length > 0) {
        const hasKitItem = proj.kitContents.some((k) => {
          if (k && typeof k === 'object' && k.componentId && k.componentId === product.id) return true;
          const kName = k && typeof k === 'object' && typeof k.name === 'string' ? k.name : '';
          const normK = normalizeName(kName);
          if (!normK) return false;
          if (normK.includes(normProd) || normProd.includes(normK)) return true;
          for (const patternObj of HARDWARE_MATCH_PATTERNS) {
            if (patternObj.pattern.test(kName) && patternObj.pattern.test(prodName)) {
              return true;
            }
          }
          return false;
        });
        if (hasKitItem) return true;
      }

      // 4. Search in legacy components array
      if (Array.isArray(proj.components) && proj.components.length > 0) {
        return proj.components.some((c) => {
          const normC = normalizeName(c);
          return Boolean(normC) && (normC.includes(normProd) || normProd.includes(normC));
        });
      }

      return false;
    });
  },
};
