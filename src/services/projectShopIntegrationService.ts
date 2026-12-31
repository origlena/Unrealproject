import { Project, Product, MappedComponentPart } from '../types';

/**
 * Normalizes text for reliable matching between BOM component names and Shop product titles.
 */
function normalizeName(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Keywords for key hardware categories to detect compatibility without hallucination.
 */
const HARDWARE_MATCH_PATTERNS: Array<{ pattern: RegExp; tags: string[] }> = [
  { pattern: /arduino\s*(uno|r3|nano|mega)/i, tags: ['arduino', 'microcontroller', 'uno'] },
  { pattern: /esp32|esp8266|nodemcu/i, tags: ['esp32', 'wifi', 'iot', 'microcontroller'] },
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
    product.linkedProjectSlug.trim().toLowerCase() === project.slug.trim().toLowerCase()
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

    // Strategy 1: Direct ID or SKU match within spare parts only
    let matched = candidateParts.find((p) => {
      if (item.componentId && p.id === item.componentId) return true;
      if (p.sku && item.name.toLowerCase().includes(p.sku.toLowerCase())) return true;
      return false;
    });

    // Strategy 2: High confidence pattern & token overlap within spare parts only
    if (!matched && normItem.length > 1) {
      matched = candidateParts.find((p) => {
        const normProd = normalizeName(p.name);
        if (!normProd) return false;
        if (normProd === normItem) return true;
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
    const publishedProjects = allProjects.filter((p) => p.status === 'published');
    const normProd = normalizeName(product.name);

    return publishedProjects.filter((proj) => {
      // 1. Direct explicit link
      if (product.projectId && product.projectId === proj.id) return true;
      if (proj.productId && proj.productId === product.id) return true;

      // 2. Search in requiredComponents
      if (proj.requiredComponents && proj.requiredComponents.length > 0) {
        const hasComp = proj.requiredComponents.some((c) => {
          const normC = normalizeName(c.name);
          if (normC.includes(normProd) || normProd.includes(normC)) return true;
          for (const patternObj of HARDWARE_MATCH_PATTERNS) {
            if (patternObj.pattern.test(c.name) && patternObj.pattern.test(product.name)) {
              return true;
            }
          }
          return false;
        });
        if (hasComp) return true;
      }

      // 3. Search in kitContents
      if (proj.kitContents && proj.kitContents.length > 0) {
        const hasKitItem = proj.kitContents.some((k) => {
          if (k.componentId && k.componentId === product.id) return true;
          const normK = normalizeName(k.name);
          if (normK.includes(normProd) || normProd.includes(normK)) return true;
          for (const patternObj of HARDWARE_MATCH_PATTERNS) {
            if (patternObj.pattern.test(k.name) && patternObj.pattern.test(product.name)) {
              return true;
            }
          }
          return false;
        });
        if (hasKitItem) return true;
      }

      // 4. Search in legacy components array
      if (proj.components && proj.components.length > 0) {
        return proj.components.some((c) => {
          const normC = normalizeName(c);
          return normC.includes(normProd) || normProd.includes(normC);
        });
      }

      return false;
    });
  },
};
