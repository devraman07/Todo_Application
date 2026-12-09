/**
 * Task categories - six fixed categories as per backend contract
 */
export const CATEGORIES = ['work', 'personal', 'shopping', 'health', 'errands', 'other'];

// Category labels for display
export const CATEGORY_LABELS = {
  work: 'Work',
  personal: 'Personal',
  shopping: 'Shopping',
  health: 'Health',
  errands: 'Errands',
  other: 'Other', 
};

// Category icons (lucide-react icon names)
export const CATEGORY_ICONS = {
  work: 'briefcase',
  personal: 'user',
  shopping: 'shopping-cart',
  health: 'heart',
  errands: 'calendar',
  other: 'folder',
}

/**
 * Check if a value is a valid category
 */
export function isValidCategory(category) {
  return CATEGORIES.includes(category);
}