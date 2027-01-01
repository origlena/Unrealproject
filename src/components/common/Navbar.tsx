import React, { useState, useEffect, useRef } from 'react';
import {
  ShoppingCart,
  Search,
  X,
  ShieldCheck,
  LogOut,
  Package,
  BookOpen,
  ChevronDown,
  ArrowRight,
  Truck,
  LayoutDashboard,
  Award,
  HelpCircle,
  Menu,
  Heart,
  Layers,
  Cpu,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Bell,
  CheckCheck,
  Home,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useCatalog } from '../../context/CatalogContext';
import { navigateToActionUrl, useNotifications } from '../../context/NotificationContext';
import { Product, Project } from '../../types';
import { buildAuthUrl, shouldShowMiniCart, shouldShowNavbarSearch } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { isProductKit, normalizeDisplayCurrency, safeNumber, safeString } from '../../utils/catalog';
import { fuzzyFieldScore } from '../../utils/search';
import { getWhatsAppHref } from '../../config/brand';
import { Logo } from './Logo';
import { AnnouncementBar } from './AnnouncementBar';

interface NavbarProps {
  currentPath: string;
  currentSearch?: string;
  navigate: (path: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentPath, currentSearch, navigate }) => {
  const { currentUser, userProfile, isAdmin, loading: authLoading, logout } = useAuth();
  const showAdminUi = !authLoading && Boolean(currentUser) && isAdmin;
  const { itemCount, lastAddedAt, cartToast, dismissCartToast } = useCart();
  const { totalCount: wishlistCount } = useWishlist();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const { products: catalogProducts, projects: catalogProjects } = useCatalog();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    kits: Product[];
    parts: Product[];
    projects: Project[];
  }>({
    kits: [],
    parts: [],
    projects: [],
  });
  const [searching, setSearching] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const mobileSearchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  const showSearchTrigger = shouldShowNavbarSearch(currentPath);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 1024) {
          setMobileSearchOpen(true);
          setTimeout(() => mobileSearchInputRef.current?.focus(), 30);
        } else {
          searchInputRef.current?.focus();
        }
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setMobileSearchOpen(false);
        setUserDropdownOpen(false);
        setNotifDropdownOpen(false);
        setMobileDrawerOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target) &&
        (!mobileSearchContainerRef.current || !mobileSearchContainerRef.current.contains(target))
      ) {
        setSearchFocused(false);
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotifDropdownOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setUserDropdownOpen(false);
    setNotifDropdownOpen(false);
    setSearchFocused(false);
    setMobileSearchOpen(false);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }, [currentPath, currentSearch]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = mobileDrawerOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileDrawerOpen]);

  const handleNav = (path: string) => {
    setUserDropdownOpen(false);
    setSearchFocused(false);
    setMobileSearchOpen(false);
    setMobileDrawerOpen(false);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
    navigate(path);
  };

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults({ kits: [], parts: [], projects: [] });
      return;
    }

    const timer = setTimeout(() => {
      const scoredKits: Array<{ item: Product; score: number }> = [];
      const scoredParts: Array<{ item: Product; score: number }> = [];

      for (const p of Array.isArray(catalogProducts) ? catalogProducts : []) {
        if (!p) continue;
        const score = fuzzyFieldScore(
          [p.name, p.shortDescription, p.categoryName, p.sku, ...(p.tags || [])],
          trimmed
        );
        if (score <= 0) continue;
        if (isProductKit(p)) {
          scoredKits.push({ item: p, score });
        } else {
          scoredParts.push({ item: p, score });
        }
      }

      scoredKits.sort((a, b) => b.score - a.score);
      scoredParts.sort((a, b) => b.score - a.score);

      const scoredProjects = (Array.isArray(catalogProjects) ? catalogProjects : [])
        .map((proj) => ({
          item: proj,
          score: proj
            ? fuzzyFieldScore(
                [proj.title, proj.shortDescription, proj.description, proj.category],
                trimmed
              )
            : 0,
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.item);

      setSearchResults({
        kits: scoredKits.map((e) => e.item),
        parts: scoredParts.map((e) => e.item),
        projects: scoredProjects,
      });
      setSearching(false);
    }, 100);

    return () => clearTimeout(timer);
  }, [searchQuery, catalogProducts, catalogProjects]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const topProduct = searchResults.kits[0] || searchResults.parts[0];
    if (topProduct && safeString(topProduct.name).toLowerCase() === trimmed.toLowerCase()) {
      handleNav(`/product/${safeString(topProduct.slug)}`);
      setSearchQuery('');
      return;
    }
    if (searchResults.parts.length > 0 && searchResults.kits.length === 0) {
      handleNav(`/parts?q=${encodeURIComponent(trimmed)}`);
    } else if (searchResults.kits.length > 0 && searchResults.parts.length === 0) {
      handleNav(`/kits?q=${encodeURIComponent(trimmed)}`);
    } else {
      handleNav(`/shop?q=${encodeURIComponent(trimmed)}`);
    }
    setSearchFocused(false);
    setMobileSearchOpen(false);
  };

  const navLinkClass = (active: boolean) =>
    `relative px-2.5 h-16 inline-flex items-center text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
      active ? 'text-[#2563EB]' : 'text-[#334155] hover:text-[#0F172A]'
    }`;

  const activeIndicator = (
    <span className="absolute bottom-0 left-2.5 right-2.5 h-[3px] bg-[#2563EB] rounded-t-full" />
  );
  const whatsappHref = getWhatsAppHref('Hi CraftoLearn! I need help with an order or kit.');

  const activeSearch =
    currentSearch !== undefined
      ? currentSearch
      : typeof window !== 'undefined'
      ? window.location.search
      : '';

  const isKitsActive =
    currentPath.startsWith('/kits') ||
    currentPath.startsWith('/projects') ||
    (currentPath === '/shop' && !activeSearch.includes('tab=parts'));

  const isPartsActive =
    currentPath.startsWith('/parts') ||
    currentPath.startsWith('/products') ||
    currentPath.startsWith('/product/') ||
    (currentPath === '/shop' && activeSearch.includes('tab=parts'));

  const quickTags = ['Arduino', 'ESP32', 'Uno', 'Mega', 'Plant Kit'];

  const renderSearchDropdown = () => (
    <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-[#E5E7EB] shadow-studio-hover overflow-hidden z-50">
      {!searchQuery.trim() ? (
        <div className="p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-2">
            Popular searches
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSearchQuery(tag)}
                className="px-3 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#EFF6FF] hover:text-[#2563EB] text-[#0F172A] text-xs font-semibold border border-[#E5E7EB] transition-colors cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-2.5 max-h-[60vh] overflow-y-auto">
          {searching && (
            <p className="text-xs text-[#475569] py-4 text-center">Searching catalog...</p>
          )}
          {!searching &&
            searchResults.kits.length === 0 &&
            searchResults.parts.length === 0 &&
            searchResults.projects.length === 0 && (
              <div className="py-6 px-4 text-center space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
                  <Search className="w-4.5 h-4.5" strokeWidth={2} />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#0F172A]">
                    No matches for &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Try Arduino, ESP32, or browse all tested kits.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3 py-1.5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-[11px] font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      handleNav('/kits');
                    }}
                    className="btn-tactile-cobalt px-3.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                  >
                    Browse All Kits
                  </button>
                </div>
              </div>
            )}

          {searchResults.kits.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2563EB] px-2.5 py-1">
                Project Kits ({searchResults.kits.length})
              </p>
              {searchResults.kits.slice(0, 4).map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    handleNav(`/product/${prod.slug}`);
                    setSearchQuery('');
                  }}
                  {...getPrefetchHandlers(`/product/${prod.slug}`, prod.thumbnail)}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F7F8FA] text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {prod.thumbnail ? (
                      <img
                        src={prod.thumbnail}
                        alt={prod.name}
                        width={36}
                        height={36}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center text-[10px] font-mono font-bold shrink-0">
                        KIT
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0F172A] truncate">{prod.name}</p>
                      <p className="text-[11px] text-[#475569] truncate">{prod.shortDescription}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#0F172A] tabular-nums shrink-0 ml-2">
                    {normalizeDisplayCurrency(prod.currency)}
                    {safeNumber(prod.price, 0).toLocaleString('en-IN')}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searchResults.parts.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] px-2.5 py-1">
                Spare Parts ({searchResults.parts.length})
              </p>
              {searchResults.parts.slice(0, 4).map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    handleNav(`/product/${prod.slug}`);
                    setSearchQuery('');
                  }}
                  {...getPrefetchHandlers(`/product/${prod.slug}`, prod.thumbnail)}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F7F8FA] text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {prod.thumbnail ? (
                      <img
                        src={prod.thumbnail}
                        alt={prod.name}
                        width={36}
                        height={36}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-[#F1F5F9] text-[#475569] flex items-center justify-center text-[10px] font-mono font-bold shrink-0">
                        PART
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0F172A] truncate">{prod.name}</p>
                      <p className="text-[11px] text-[#475569] truncate">{prod.shortDescription}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#0F172A] tabular-nums shrink-0 ml-2">
                    {normalizeDisplayCurrency(prod.currency)}
                    {safeNumber(prod.price, 0).toLocaleString('en-IN')}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searchResults.projects.length > 0 && (
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] px-2.5 py-1">
                Project Guides ({searchResults.projects.length})
              </p>
              {searchResults.projects.slice(0, 4).map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    handleNav(`/projects/${proj.slug}`);
                    setSearchQuery('');
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F7F8FA] text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0F172A] truncate">{proj.title}</p>
                      <p className="text-[11px] text-[#475569] truncate">
                        {proj.shortDescription || proj.description}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <AnnouncementBar navigate={handleNav} />

      <header className="sticky top-0 z-40 w-full max-w-full bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]">
        <div className="max-w-7xl mx-auto w-full px-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 lg:h-16 gap-1.5 sm:gap-4 min-w-0">
            {/* Left: Menu (mobile) + Logo + Single-line Desktop Nav */}
            <div className="flex items-center gap-1 sm:gap-2 lg:gap-5 min-w-0 lg:shrink-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer shrink-0"
                aria-label="Open Navigation Menu"
                aria-expanded={mobileDrawerOpen}
                aria-controls="mobile-navigation-drawer"
              >
                <Menu className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
              </button>

              <Logo variant="horizontal" size="md" subtitle="by Origlena" onClick={() => handleNav('/')} />

              <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => handleNav('/')}
                  {...getPrefetchHandlers('/')}
                  className={navLinkClass(currentPath === '/')}
                >
                  Home
                  {currentPath === '/' && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/kits')}
                  {...getPrefetchHandlers('/kits')}
                  className={navLinkClass(isKitsActive)}
                >
                  Kits
                  {isKitsActive && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/parts')}
                  {...getPrefetchHandlers('/parts')}
                  className={navLinkClass(isPartsActive)}
                >
                  Parts
                  {isPartsActive && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/learn')}
                  {...getPrefetchHandlers('/learn')}
                  className={navLinkClass(currentPath.startsWith('/learn') || currentPath.startsWith('/lab/'))}
                >
                  Learn
                  {(currentPath.startsWith('/learn') || currentPath.startsWith('/lab/')) && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/track-order')}
                  {...getPrefetchHandlers('/track-order')}
                  className={navLinkClass(currentPath.startsWith('/track'))}
                >
                  Track
                  {currentPath.startsWith('/track') && activeIndicator}
                </button>
              </nav>
            </div>

            {/* Center: Inline Desktop Search (single row, zero extra header height) */}
            {showSearchTrigger && (
              <div ref={searchContainerRef} className="hidden lg:block relative flex-1 max-w-md mx-2">
                <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                  <Search className="w-4 h-4 text-[#475569] absolute left-3.5 pointer-events-none" strokeWidth={2} />
                  <input
                    ref={searchInputRef}
                    type="search"
                    role="combobox"
                    aria-expanded={searchFocused}
                    aria-autocomplete="list"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (!searchFocused) setSearchFocused(true);
                    }}
                    placeholder="Search kits, Arduino, ESP32..."
                    aria-label="Search for kits, components, projects"
                    className="w-full h-10 pl-10 pr-16 rounded-xl bg-[#F1F5F9] border border-[#E5E7EB] focus:border-[#2563EB] focus:bg-white text-[13px] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] transition-colors [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="absolute right-2.5 p-1 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#E5E7EB] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  ) : (
                    <kbd className="absolute right-2.5 hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-white border border-[#E5E7EB] text-[10px] font-mono font-semibold text-[#475569] pointer-events-none">
                      ⌘K
                    </kbd>
                  )}
                </form>

                {searchFocused && renderSearchDropdown()}
              </div>
            )}

            {/* Right: Mobile Search Toggle + Notifications + Wishlist (sm+) + Cart (Volt Lime Badge) + Avatar/Login */}
            <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0 pr-0.5 sm:pr-0">
              {showSearchTrigger && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileSearchOpen((o) => !o);
                    setTimeout(() => mobileSearchInputRef.current?.focus(), 40);
                  }}
                  className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                  aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
                  aria-expanded={mobileSearchOpen}
                >
                  {mobileSearchOpen ? (
                    <X className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Search className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
              )}

              {currentUser && (
                <div className="relative" ref={notifContainerRef}>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.innerWidth < 640) {
                        handleNav('/account?tab=notifications');
                        return;
                      }
                      setNotifDropdownOpen((o) => !o);
                      setUserDropdownOpen(false);
                    }}
                    className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                    aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                    aria-expanded={notifDropdownOpen}
                    aria-haspopup="menu"
                    title="Notifications"
                  >
                    <Bell className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" strokeWidth={2} />
                    {unreadCount > 0 && (
                      <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#2563EB] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifDropdownOpen && (
                    <div className="hidden sm:block absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-[#E5E7EB] shadow-studio-hover overflow-hidden z-50">
                      <div className="px-3.5 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">
                          Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void markAllRead()}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            <CheckCheck className="w-3 h-3" strokeWidth={2} />
                            <span>Mark all read</span>
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
                        {notifications.length === 0 ? (
                          <div className="p-6 text-center text-xs text-[#475569]">
                            No notifications yet.
                          </div>
                        ) : (
                          notifications.slice(0, 6).map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                if (!n.isRead) void markRead(n.id);
                                setNotifDropdownOpen(false);
                                if (n.actionUrl) navigateToActionUrl(n.actionUrl);
                              }}
                              className={`w-full text-left px-3.5 py-2.5 hover:bg-[#F7F8FA] transition-colors cursor-pointer ${
                                n.isRead ? 'bg-white' : 'bg-[#EFF6FF]/70'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-[#0F172A] line-clamp-1">
                                  {n.title}
                                </p>
                                {!n.isRead && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] shrink-0 mt-1.5" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#475569] line-clamp-2 mt-0.5">
                                {n.body}
                              </p>
                            </button>
                          ))
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifDropdownOpen(false);
                          handleNav('/account?tab=notifications');
                        }}
                        className="w-full py-2.5 text-center text-xs font-bold text-[#2563EB] bg-[#F7F8FA] hover:bg-[#EFF6FF] border-t border-[#E5E7EB] cursor-pointer"
                      >
                        View all notifications
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => handleNav(currentUser ? '/account/wishlist' : '/login')}
                className="hidden sm:inline-flex relative p-2 rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                aria-label="Wishlist"
                title="Saved Items"
              >
                <Heart
                  className={`w-[19px] h-[19px] ${
                    wishlistCount > 0 ? 'fill-[#DC2626] text-[#DC2626]' : ''
                  }`}
                  strokeWidth={2}
                />
                {wishlistCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#0F172A] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                    {wishlistCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNav('/cart')}
                className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] active:scale-[0.96] transition-[background-color,transform] duration-150 cursor-pointer"
                aria-label="Shopping Cart"
                title="Cart"
              >
                <ShoppingCart className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" strokeWidth={2} />
                {itemCount > 0 && (
                  <span
                    key={lastAddedAt}
                    className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C4F82A] text-[#0F172A] border border-[#9BCC14] text-[10px] font-mono font-extrabold flex items-center justify-center ring-2 ring-white tabular-nums ${
                      lastAddedAt > 0 ? 'animate-badge-pop' : ''
                    }`}
                  >
                    {itemCount}
                  </span>
                )}
              </button>

              {showAdminUi && (
                <button
                  type="button"
                  onClick={() => handleNav('/admin')}
                  className="hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-xs font-bold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2} />
                  Admin
                </button>
              )}

              <div className="relative pl-0.5 sm:pl-1 shrink-0">
                {authLoading ? (
                  <div
                    aria-hidden="true"
                    className="h-8 w-8 sm:h-9 sm:w-16 rounded-full sm:rounded-xl bg-[#F1F5F9] border border-[#E5E7EB] skeleton-shimmer"
                  />
                ) : currentUser ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => setUserDropdownOpen((o) => !o)}
                      className="flex items-center justify-center gap-1.5 h-8 w-8 sm:h-9 sm:w-auto sm:px-1.5 rounded-full sm:rounded-xl hover:bg-[#F1F5F9] border border-[#E5E7EB] transition-colors cursor-pointer"
                      aria-label="Account menu"
                      aria-expanded={userDropdownOpen}
                      aria-haspopup="menu"
                    >
                      {currentUser.photoURL ? (
                        <img
                          src={currentUser.photoURL}
                          alt="Avatar"
                          width={24}
                          height={24}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover border border-[#E5E7EB]"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[#2563EB] text-white font-bold text-[11px] flex items-center justify-center">
                          {userProfile?.name?.charAt(0).toUpperCase() || 'M'}
                        </div>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-[#475569] hidden sm:block mr-0.5" strokeWidth={2} />
                    </button>

                    {userDropdownOpen && (
                      <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-[#E5E7EB] shadow-studio-hover py-1.5 z-50">
                        <div className="px-3.5 py-2.5 border-b border-[#E5E7EB]">
                          <p className="text-xs font-bold text-[#0F172A] truncate">
                            {userProfile?.name || 'Maker'}
                          </p>
                          <p className="text-[11px] font-mono text-[#475569] truncate">
                            {currentUser.email}
                          </p>
                        </div>

                        <div className="py-1">
                          <button
                            type="button"
                            onClick={() => handleNav('/account')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F7F8FA] text-left cursor-pointer"
                          >
                            <LayoutDashboard className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2} />
                            My Account
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/account?tab=orders')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA] text-left cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2} />
                            My Orders
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/account/wishlist')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA] text-left cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2} />
                            Wishlist
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/track-order')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA] text-left cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2} />
                            Track Order
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/verify-certificate')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F7F8FA] text-left cursor-pointer"
                          >
                            <Award className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2} />
                            Verify Certificate
                          </button>

                          {showAdminUi && (
                            <button
                              type="button"
                              onClick={() => handleNav('/admin')}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-left cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2} />
                              Admin Console
                            </button>
                          )}
                        </div>

                        <div className="border-t border-[#E5E7EB] pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await logout();
                              setUserDropdownOpen(false);
                              navigate('/');
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] text-left cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" strokeWidth={2} />
                            Logout
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNav('/login')}
                    className="btn-tactile-midnight min-h-[44px] sm:min-h-[36px] px-3 sm:px-3.5 rounded-xl text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Login
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Expandable Mobile Search Drawer (only shown on tap — keeps mobile header single-row) */}
        {showSearchTrigger && mobileSearchOpen && (
          <div className="lg:hidden border-t border-[#E5E7EB] bg-white animate-fade-slide-in">
            <div className="max-w-7xl mx-auto px-3 py-2">
              <div ref={mobileSearchContainerRef} className="relative">
                <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                  <Search className="w-4 h-4 text-[#475569] absolute left-3.5 pointer-events-none" strokeWidth={2} />
                  <input
                    ref={mobileSearchInputRef}
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (!searchFocused) setSearchFocused(true);
                    }}
                    placeholder="Search kits, Arduino, ESP32..."
                    aria-label="Search for kits, components, projects"
                    className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#F1F5F9] border border-[#E5E7EB] focus:border-[#2563EB] focus:bg-white text-[13px] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] transition-colors [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        mobileSearchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="absolute right-2.5 p-1 rounded-lg text-[#475569] hover:text-[#0F172A] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  )}
                </form>
                {searchFocused && renderSearchDropdown()}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Slide-Out Drawer */}
      {mobileDrawerOpen && (
        <div
          id="mobile-navigation-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 lg:hidden"
        >
          <div
            className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 max-w-xs w-full bg-white border-r border-[#E5E7EB] shadow-xl flex flex-col z-10">
            <div className="px-4 h-14 border-b border-[#E5E7EB] flex items-center justify-between">
              <Logo variant="horizontal" size="md" subtitle="by Origlena" onClick={() => handleNav('/')} />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {[
                { label: 'Home', path: '/', icon: Home, active: currentPath === '/' },
                { label: 'Project Kits', path: '/kits', icon: Layers, active: isKitsActive },
                { label: 'Spare Parts', path: '/parts', icon: Cpu, active: isPartsActive },
                { label: 'All Store', path: '/shop', icon: ShoppingCart, active: currentPath === '/shop' },
                {
                  label: '5-Step Learn',
                  path: '/learn',
                  icon: BookOpen,
                  active: currentPath.startsWith('/learn') || currentPath.startsWith('/lab/'),
                },
                {
                  label: 'My Orders',
                  path: currentUser ? '/account?tab=orders' : buildAuthUrl('/login', '/account?tab=orders'),
                  icon: Package,
                  active: false,
                },
                { label: 'Track Order', path: '/track-order', icon: Truck, active: currentPath.startsWith('/track') },
                {
                  label: 'Verify Certificate',
                  path: '/verify-certificate',
                  icon: Award,
                  active:
                    currentPath.startsWith('/verify-certificate') ||
                    currentPath.startsWith('/certificate/verify'),
                },
                { label: 'Help & Support', path: '/contact', icon: HelpCircle, active: currentPath.startsWith('/contact') },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  {...getPrefetchHandlers(item.path)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold text-left transition-colors cursor-pointer ${
                    item.active
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'text-[#0F172A] hover:bg-[#F7F8FA]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <item.icon
                      className={`w-4 h-4 ${item.active ? 'text-[#2563EB]' : 'text-[#475569]'}`}
                      strokeWidth={2}
                    />
                    {item.label}
                  </span>
                  <ArrowRight
                    className={`w-3.5 h-3.5 ${item.active ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`}
                    strokeWidth={2}
                  />
                </button>
              ))}

              {showAdminUi && (
                <button
                  type="button"
                  onClick={() => handleNav('/admin')}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 mt-2 rounded-xl text-sm font-bold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" strokeWidth={2} />
                  Admin Console
                </button>
              )}
            </div>

            <div className="p-3 border-t border-[#E5E7EB] bg-[#F7F8FA] space-y-1.5">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#C4F82A] hover:bg-[#B5E81E] border border-[#9BCC14] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageCircle className="w-4 h-4" strokeWidth={2} />
                    <span>WhatsApp Support</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} />
                </a>
              )}
              <button
                type="button"
                onClick={() => handleNav('/faq')}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-white border border-transparent hover:border-[#E5E7EB] cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" strokeWidth={2} />
                <span>FAQ &amp; Policies</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Cart & Coupon Toast */}
      {cartToast && (
        <div
          key={cartToast.id}
          role="status"
          aria-live="polite"
          className={`${
            cartToast.tone !== 'warning' && shouldShowMiniCart(currentPath) ? 'hidden md:block' : 'block'
          } fixed left-4 right-4 sm:left-auto sm:right-6 bottom-[142px] md:bottom-6 z-50 sm:w-auto sm:min-w-[290px] sm:max-w-sm animate-toast-in pointer-events-auto`}
        >
          <div
            className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-2xl text-white shadow-xl border ${
              cartToast.tone === 'warning'
                ? 'bg-[#0F172A] border-[#D97706]/80'
                : 'bg-[#0F172A] border-[#2563EB]/60'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {cartToast.tone === 'warning' ? (
                <AlertCircle className="w-4.5 h-4.5 text-[#FCD34D] shrink-0" strokeWidth={2} />
              ) : (
                <CheckCircle2 className="w-4.5 h-4.5 text-[#C4F82A] shrink-0" strokeWidth={2} />
              )}
              <span className="text-xs font-semibold leading-snug">{cartToast.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {(cartToast.showCartAction ?? cartToast.tone !== 'warning') && (
                <button
                  type="button"
                  onClick={() => {
                    dismissCartToast();
                    navigate('/cart');
                  }}
                  className="min-h-[38px] px-3 py-1 rounded-lg bg-[#C4F82A] hover:bg-[#B5E81E] text-[#0F172A] text-[11px] font-extrabold active:scale-[0.97] transition-transform duration-150 cursor-pointer whitespace-nowrap"
                >
                  View Cart
                </button>
              )}
              <button
                type="button"
                onClick={dismissCartToast}
                aria-label="Dismiss notification"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-md text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
