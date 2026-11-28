import { useEffect, useMemo, useRef, useState } from 'react';
import { MESSAGES } from '../constants';
import type { ICartLine, IDish, ITableMenu } from '../types';
import DishCard from './DishCard';
import { buildMenuTree, countDishes, findNode, type IMenuNode } from '../utils/menu-tree.util';

interface Props {
  menu: ITableMenu;
  /** The live table cart (everyone's picks, with this phone's taps on top). */
  lines: ICartLine[];
  /** This diner's member key — their lines are `<me>.<dishId>`. */
  me?: string;
  canAdd: boolean;
  onSetMine: (dishId: string, quantity: number) => void;
}

type DietFilter = 'all' | 'veg' | 'nonveg';

const sectionId = (categoryId: string) => `cat-${categoryId}`;

const matches = (dish: IDish, diet: DietFilter, query: string) => {
  if (diet === 'veg' && !dish.isVeg) return false;
  if (diet === 'nonveg' && dish.isVeg) return false;
  if (!query) return true;
  return [dish.name, dish.description ?? '', ...(dish.tags ?? [])].some((text) => text.toLowerCase().includes(query));
};

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const Chevron = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/**
 * The menu: a sticky bar (search, Veg / Non-veg, then category chips) over the categories as nested headings.
 * "All" (default) shows the whole menu; a chip shows only that category. Searching looks through everything.
 * −/+ edit this diner's line in the live table cart: instant here, on everyone's phone a moment later.
 */
const MenuTab = ({ menu, lines, me, canAdd, onSetMine }: Props) => {
  // Chips come from the unfiltered tree, so filtering never makes them jump around
  const fullTree = useMemo(() => buildMenuTree(menu.categories, (d) => d.isAvailable), [menu]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [diet, setDiet] = useState<DietFilter>('all');
  const [search, setSearch] = useState('');
  /** Picked chip (a category id); '' = All */
  const [pick, setPick] = useState('');
  const mainRef = useRef<HTMLElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLElement>(null);
  const query = search.trim().toLowerCase();

  // dishId → { mine, others, who } from the live cart
  const quantities = useMemo(() => {
    const byDish = new Map<string, { mine: number; others: number; names: string[] }>();
    for (const line of lines) {
      const entry = byDish.get(line.dishId) ?? { mine: 0, others: 0, names: [] };
      if (me && line.key === `${me}.${line.dishId}`) {
        entry.mine += line.quantity;
      } else {
        entry.others += line.quantity;
        if (!entry.names.includes(line.by)) entry.names.push(line.by);
      }
      byDish.set(line.dishId, entry);
    }
    return byDish;
  }, [lines, me]);

  const roots = useMemo(
    () => buildMenuTree(menu.categories, (d) => d.isAvailable && matches(d, diet, query)),
    [menu, diet, query]
  );

  // Only one top category with sub-categories (e.g. just "Food"): its sub-categories become the chips
  const skipped = fullTree.length === 1 && fullTree[0].children.length > 0 ? fullTree[0] : null;
  const chips = skipped
    ? [...(skipped.dishes.length ? [skipped.cat] : []), ...skipped.children.map((n) => n.cat)]
    : fullTree.map((n) => n.cat);
  const activeChip = query ? '' : pick;

  const shown = useMemo((): IMenuNode[] => {
    if (!activeChip) return roots;
    const node = findNode(roots, activeChip);
    if (!node) return [];
    // The skipped top category's own chip shows just its own dishes
    return [node.cat._id === skipped?.cat._id ? { ...node, children: [] } : node];
  }, [roots, activeChip, skipped]);

  // Keep the picked chip in view
  useEffect(() => {
    const bar = chipsRef.current;
    const chip = bar?.querySelector<HTMLElement>(`[data-category="${activeChip}"]`);
    if (!bar || !chip) return;
    bar.scrollTo({ left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
  }, [activeChip]);

  if (fullTree.length === 0) return <p className="empty-note">{MESSAGES.MENU_EMPTY}</p>;

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleDiet = (value: DietFilter) => setDiet((d) => (d === value ? 'all' : value));

  const choose = (id: string) => {
    setPick(id);
    setSearch('');
    // Start the picked part of the menu from its top
    const menuTop = (mainRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - (toolbarRef.current?.offsetHeight ?? 0);
    if (window.scrollY > menuTop) window.scrollTo({ top: menuTop });
  };

  // A category heading, its own dishes, then its sub-categories one level smaller
  const renderGroup = (node: IMenuNode, level: number) => {
    const id = node.cat._id;
    // While searching, every match shows even in a closed section
    const expanded = !!query || !collapsed.has(id);
    return (
      <section
        key={id}
        id={sectionId(id)}
        className={`menu-section menu-section--l${level} ${level > 1 ? 'menu-section--sub' : ''} ${expanded ? 'menu-section--open' : ''}`}
      >
        <button className="menu-section-head" onClick={() => toggle(id)} aria-expanded={expanded}>
          <span className="menu-section-title">{node.cat.name}</span>
          <span className="menu-section-count">{countDishes(node)}</span>
          <span className="menu-section-chevron">
            <Chevron />
          </span>
        </button>
        {expanded && (
          <>
            {(node.dishes.length > 0 || node.cat.description) && (
              <div className="dish-list">
                {node.cat.description && <p className="menu-section-desc">{node.cat.description}</p>}
                {node.dishes.map((dish) => {
                  const { mine = 0, others = 0, names = [] } = quantities.get(dish._id) ?? {};
                  return (
                    <DishCard
                      key={dish._id}
                      dish={dish}
                      othersQuantity={others}
                      othersNames={names}
                      myQuantity={mine}
                      canAdd={canAdd}
                      onAdd={() => onSetMine(dish._id, mine + 1)}
                      onRemoveOne={() => onSetMine(dish._id, mine - 1)}
                    />
                  );
                })}
              </div>
            )}
            {node.children.map((child) => renderGroup(child, level + 1))}
          </>
        )}
      </section>
    );
  };

  return (
    <>
      <div className="menu-toolbar" ref={toolbarRef}>
        <div className="filter-row">
          <label className="search-box">
            <SearchIcon />
            <input
              className="search-input"
              type="text"
              inputMode="search"
              enterKeyHint="search"
              placeholder={MESSAGES.SEARCH_PLACEHOLDER}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button className="search-clear" onClick={() => setSearch('')} aria-label={MESSAGES.CLOSE_SEARCH}>
                ✕
              </button>
            )}
          </label>
          <button
            className={`filter-chip ${diet === 'veg' ? 'filter-chip--active-veg' : ''}`}
            onClick={() => toggleDiet('veg')}
            aria-pressed={diet === 'veg'}
          >
            <span className="veg-dot veg-dot--veg" /> {MESSAGES.VEG}
          </button>
          <button
            className={`filter-chip ${diet === 'nonveg' ? 'filter-chip--active-nonveg' : ''}`}
            onClick={() => toggleDiet('nonveg')}
            aria-pressed={diet === 'nonveg'}
          >
            <span className="veg-dot veg-dot--nonveg" /> {MESSAGES.NON_VEG}
          </button>
        </div>

        {chips.length > 1 && (
          <nav className="cat-tabs" ref={chipsRef} aria-label={MESSAGES.CATEGORIES}>
            {[{ _id: '', name: MESSAGES.ALL_CATEGORIES }, ...chips].map((cat) => (
              <button
                key={cat._id || 'all'}
                data-category={cat._id}
                className={`cat-tab ${activeChip === cat._id ? 'cat-tab--active' : ''}`}
                aria-pressed={activeChip === cat._id}
                onClick={() => choose(cat._id)}
              >
                {cat.name}
              </button>
            ))}
          </nav>
        )}
      </div>

      <main className="menu-sections" ref={mainRef}>
        {shown.length === 0 ? <p className="empty-note">{MESSAGES.NO_MATCH}</p> : shown.map((node) => renderGroup(node, 1))}
      </main>
    </>
  );
};

export default MenuTab;