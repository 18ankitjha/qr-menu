import type { ICategoryWithDishes, IDish } from '../types';

// ============================================================
// Menu tree — categories arrive as a flat list with `parentId` (null = top level, max 3 levels).
// The menu shows it as nested headings (Main course → Breads, Vegetables); a category's own dishes
// come first, then its sub-categories.
// ============================================================

/** Server rule (MAX_CATEGORY_DEPTH); also a guard against bad data loops. */
const MAX_DEPTH = 3;

export interface IMenuNode {
  cat: ICategoryWithDishes;
  /** This category's own dishes (after filters) */
  dishes: IDish[];
  children: IMenuNode[];
}


/** Active categories as a tree (a hidden category hides its branch). Branches with no matching dishes are dropped. */
export const buildMenuTree = (cats: ICategoryWithDishes[], keepDish: (dish: IDish) => boolean): IMenuNode[] => {
  const ids = new Set(cats.map((c) => c._id));
  const childrenOf = new Map<string, ICategoryWithDishes[]>();
  for (const cat of cats) {
    // A category whose parent isn't in the list counts as top level
    const key = cat.parentId && ids.has(cat.parentId) ? cat.parentId : '';
    childrenOf.set(key, [...(childrenOf.get(key) ?? []), cat]);
  }

  const build = (parentId: string, depth: number): IMenuNode[] =>
    (childrenOf.get(parentId) ?? [])
      .filter((cat) => cat.isActive)
      .map((cat) => ({
        cat,
        dishes: cat.dishes.filter(keepDish),
        children: depth < MAX_DEPTH ? build(cat._id, depth + 1) : [],
      }))
      .filter((node) => node.dishes.length > 0 || node.children.length > 0);

  return build('', 1);
};

/** Dishes in a category and everything under it. */
export const countDishes = (node: IMenuNode): number =>
  node.dishes.length + node.children.reduce((sum, child) => sum + countDishes(child), 0);

/** The node with this category id, anywhere in the tree. */
export const findNode = (nodes: IMenuNode[], id: string): IMenuNode | undefined => {
  for (const node of nodes) {
    if (node.cat._id === id) return node;
    const hit = findNode(node.children, id);
    if (hit) return hit;
  }
  return undefined;
};