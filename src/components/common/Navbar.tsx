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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useCatalog } from '../../context/CatalogContext';
import { navigateToActionUrl, useNotifications } from '../../context/NotificationContext';
import { Product, Project } from '../../types';
import { buildAuthUrl, shouldShowMiniCart, shouldShowNavbarSearch } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { isProductKit, safeNumber, safeString } from '../../utils/catalog';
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
  const { currentUser, userProfile, isAdmin, logout } = useAuth();
  const { itemCount, lastAddedAt, cartToast, dismissCartToast } = useCart();
  const { totalCount: wishlistCount } = useWishlist();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const { products: catalogProducts, projects: catalogProjects } = useCatalog();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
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
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  const showPillSearchBar = shouldShowNavbarSearch(currentPath);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setUserDropdownOpen(false);
        setNotifDropdownOpen(false);
        setMobileDrawerOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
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
  };

  const navLinkClass = (active: boolean) =>
    `relative px-3 h-14 inline-flex items-center text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
      active ? 'text-[#0D5C23]' : 'text-[#5B6B60] hover:text-[#111C15]'
    }`;

  const activeIndicator = (
    <span className="absolute bottom-0 left-3 right-3 h-[2.5px] bg-[#0D5C23] rounded-t-full" />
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

  const quickTags = ['Arduino', 'ESP32', 'Sensors', 'Robotics', 'Modules'];

  return (
    <>
      <AnnouncementBar navigate={handleNav} />

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E1EAE1] shadow-[0_2px_12px_-4px_rgba(13,92,35,0.06)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 gap-2 sm:gap-6">
            {/* Left: Menu + Brand + Single-line Desktop Nav */}
            <div className="flex items-center gap-2 sm:gap-6 shrink-0 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden p-2 -ml-1.5 rounded-xl text-[#111C15] hover:bg-[#EEF6EC] transition-colors cursor-pointer"
                aria-label="Open Navigation Menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <Logo variant="horizontal" size="md" subtitle="by Origlena" onClick={() => handleNav('/')} />

              <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5 ml-2">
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
                  Track Order
                  {currentPath.startsWith('/track') && activeIndicator}
                </button>
              </nav>
            </div>

            {/* Right: Notifications (logged in) + Wishlist + Cart (with #0D5C23 count badge) + Login/Avatar */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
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
                    className="relative p-2 rounded-xl text-[#111C15] hover:bg-[#EEF6EC] transition-colors cursor-pointer"
                    aria-label="Notifications"
                    title="Notifications"
                  >
                    <Bell className="w-[19px] h-[19px]" />
                    {unreadCount > 0 && (
                      <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#4E9E18] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifDropdownOpen && (
                    <div className="hidden sm:block absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-[#E1EAE1] shadow-botanical-hover overflow-hidden z-50">
                      <div className="px-3.5 py-2.5 border-b border-[#E1EAE1] flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#111C15]">
                          Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void markAllRead()}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D5C23] hover:underline cursor-pointer"
                          >
                            <CheckCheck className="w-3 h-3" />
                            <span>Mark all read</span>
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-[#EEF4EE]">
                        {notifications.length === 0 ? (
                          <div className="p-6 text-center text-xs text-[#5B6B60]">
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
                              className={`w-full text-left px-3.5 py-2.5 hover:bg-[#F7FAF6] transition-colors cursor-pointer ${
                                n.isRead ? 'bg-white' : 'bg-[#EEF6EC]/70'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-[#111C15] line-clamp-1">{n.title}</p>
                                {!n.isRead && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#4E9E18] shrink-0 mt-1.5" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#5B6B60] line-clamp-2 mt-0.5">{n.body}</p>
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
                        className="w-full py-2.5 text-center text-xs font-bold text-[#0D5C23] bg-[#F7FAF6] hover:bg-[#EEF6EC] border-t border-[#E1EAE1] cursor-pointer"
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
                className="relative p-2 rounded-xl text-[#111C15] hover:bg-[#EEF6EC] transition-colors cursor-pointer"
                aria-label="Wishlist"
                title="Saved Items"
              >
                <Heart className={`w-[19px] h-[19px] ${wishlistCount > 0 ? 'fill-[#C81E1E] text-[#C81E1E]' : ''}`} />
                {wishlistCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#0D5C23] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                    {wishlistCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNav('/cart')}
                className="relative p-2 rounded-xl text-[#111C15] hover:bg-[#EEF6EC] active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
                aria-label="Shopping Cart"
                title="Cart"
              >
                <ShoppingCart className="w-[19px] h-[19px]" />
                {itemCount > 0 && (
                  <span
                    key={lastAddedAt}
                    className={`absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#0D5C23] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums ${
                      lastAddedAt > 0 ? 'animate-badge-pop' : ''
                    }`}
                  >
                    {itemCount}
                  </span>
                )}
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNav('/admin')}
                  className="hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-xs font-semibold text-[#0D5C23] bg-[#EEF6EC] border border-[#CFE3CC] hover:bg-[#E3F4E0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin
                </button>
              )}

              <div className="relative pl-0.5 sm:pl-1">
                {currentUser ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => setUserDropdownOpen((o) => !o)}
                      className="flex items-center gap-1.5 h-9 px-1.5 rounded-xl hover:bg-[#EEF6EC] border border-[#E1EAE1] transition-colors cursor-pointer"
                      aria-label="Account menu"
                    >
                      {currentUser.photoURL ? (
                        <img
                          src={currentUser.photoURL}
                          alt="Avatar"
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover border border-[#E1EAE1]"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[#0D5C23] text-white font-bold text-[11px] flex items-center justify-center">
                          {userProfile?.name?.charAt(0).toUpperCase() || 'M'}
                        </div>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-[#5B6B60] hidden sm:block mr-0.5" />
                    </button>

                    {userDropdownOpen && (
                      <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-[#E1EAE1] shadow-botanical-hover py-1.5 z-50">
                        <div className="px-3.5 py-2.5 border-b border-[#E1EAE1]">
                          <p className="text-xs font-bold text-[#111C15] truncate">
                            {userProfile?.name || 'Maker'}
                          </p>
                          <p className="text-[11px] font-mono text-[#5B6B60] truncate">
                            {currentUser.email}
                          </p>
                        </div>

                        <div className="py-1">
                          <button
                            type="button"
                            onClick={() => handleNav('/account')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#111C15] hover:bg-[#F7FAF6] text-left cursor-pointer"
                          >
                            <LayoutDashboard className="w-3.5 h-3.5 text-[#0D5C23]" />
                            My Account
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/account?tab=orders')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#5B6B60] hover:text-[#111C15] hover:bg-[#F7FAF6] text-left cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5 text-[#0D5C23]" />
                            My Orders
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/account/wishlist')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#5B6B60] hover:text-[#111C15] hover:bg-[#F7FAF6] text-left cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5 text-[#0D5C23]" />
                            Wishlist
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/track-order')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#5B6B60] hover:text-[#111C15] hover:bg-[#F7FAF6] text-left cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5 text-[#0D5C23]" />
                            Track Order
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/verify-certificate')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#5B6B60] hover:text-[#111C15] hover:bg-[#F7FAF6] text-left cursor-pointer"
                          >
                            <Award className="w-3.5 h-3.5 text-[#0D5C23]" />
                            Verify Certificate
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleNav('/admin')}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#0D5C23] bg-[#EEF6EC] hover:bg-[#E3F4E0] text-left cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Admin Console
                            </button>
                          )}
                        </div>

                        <div className="border-t border-[#E1EAE1] pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await logout();
                              setUserDropdownOpen(false);
                              navigate('/');
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] text-left cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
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
                    className="h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Login
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sleek Pill Search Bar — Discovery Pages Only */}
        {showPillSearchBar && (
          <div className="border-t border-[#E1EAE1] bg-white">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2">
              <div ref={searchContainerRef} className="relative max-w-3xl mx-auto">
                <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                  <Search className="w-4 h-4 text-[#5B6B60] absolute left-4 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (!searchFocused) setSearchFocused(true);
                    }}
                    placeholder="Search kits, ESP32, sensors, modules..."
                    aria-label="Search for kits, components, projects"
                    className="w-full h-10 pl-11 pr-10 rounded-full bg-[#F7FAF6] border border-[#E1EAE1] focus:border-[#0D5C23] focus:bg-white text-[13px] sm:text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-none transition-colors [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="absolute right-3 p-1 rounded-full text-[#5B6B60] hover:text-[#111C15] hover:bg-[#E1EAE1] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </form>

                {/* Live Search Dropdown Results */}
                {searchFocused && (
                  <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-[#E1EAE1] shadow-botanical-hover overflow-hidden z-50">
                    {!searchQuery.trim() ? (
                      <div className="p-3.5">
                        <p className="text-[11px] font-semibold text-[#5B6B60] mb-2">
                          Popular searches
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {quickTags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setSearchQuery(tag)}
                              className="px-3 py-1 rounded-full bg-[#EEF6EC] hover:bg-[#E3F4E0] hover:text-[#0D5C23] text-[#111C15] text-xs font-medium transition-colors cursor-pointer"
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 max-h-[60vh] overflow-y-auto">
                        {searching && (
                          <p className="text-xs text-[#5B6B60] py-4 text-center">Searching catalog...</p>
                        )}
                        {!searching &&
                          searchResults.kits.length === 0 &&
                          searchResults.parts.length === 0 &&
                          searchResults.projects.length === 0 && (
                            <div className="py-6 px-4 text-center space-y-2.5">
                              <div className="w-10 h-10 rounded-full bg-[#EEF6EC] text-[#0D5C23] flex items-center justify-center mx-auto">
                                <Search className="w-4.5 h-4.5" />
                              </div>
                              <div>
                                <p className="text-xs font-bold text-[#111C15]">No matches for &ldquo;{searchQuery.trim()}&rdquo;</p>
                                <p className="text-[11px] text-[#5B6B60] mt-0.5">
                                  Try Arduino, ESP32, or browse all tested kits.
                                </p>
                              </div>
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSearchQuery('')}
                                  className="px-3 py-1.5 rounded-xl bg-[#EEF6EC] hover:bg-[#E3F4E0] text-[#111C15] text-[11px] font-bold active:scale-[0.97] transition-transform duration-150 cursor-pointer"
                                >
                                  Clear
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery('');
                                    handleNav('/kits');
                                  }}
                                  className="px-3.5 py-1.5 rounded-xl bg-[#0D5C23] hover:bg-[#084218] text-white text-[11px] font-bold active:scale-[0.97] transition-transform duration-150 cursor-pointer"
                                >
                                  Browse All Kits
                                </button>
                              </div>
                            </div>
                          )}

                        {searchResults.kits.length > 0 && (
                          <div className="mb-2">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#0D5C23] px-2.5 py-1">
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
                                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F7FAF6] text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {prod.thumbnail ? (
                                    <img
                                      src={prod.thumbnail}
                                      alt={prod.name}
                                      referrerPolicy="no-referrer"
                                      className="w-9 h-9 rounded-lg object-cover border border-[#E1EAE1] shrink-0"
                                    />
                                  ) : (
                                    <div className="w-9 h-9 rounded-lg bg-[#EEF6EC] text-[#0D5C23] flex items-center justify-center text-[10px] font-bold shrink-0">
                                      KIT
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#111C15] truncate">{prod.name}</p>
                                    <p className="text-[11px] text-[#5B6B60] truncate">{prod.shortDescription}</p>
                                  </div>
                                </div>
                                <span className="text-xs font-mono font-bold text-[#0E6624] tabular-nums shrink-0 ml-2">
                                  {prod.currency || '₹'}{safeNumber(prod.price, 0).toLocaleString('en-IN')}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {searchResults.parts.length > 0 && (
                          <div className="mb-2">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#5B6B60] px-2.5 py-1">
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
                                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F7FAF6] text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {prod.thumbnail ? (
                                    <img
                                      src={prod.thumbnail}
                                      alt={prod.name}
                                      referrerPolicy="no-referrer"
                                      className="w-9 h-9 rounded-lg object-cover border border-[#E1EAE1] shrink-0"
                                    />
                                  ) : (
                                    <div className="w-9 h-9 rounded-lg bg-[#EEF6EC] text-[#5B6B60] flex items-center justify-center text-[10px] font-bold shrink-0">
                                      PART
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#111C15] truncate">{prod.name}</p>
                                    <p className="text-[11px] text-[#5B6B60] truncate">{prod.shortDescription}</p>
                                  </div>
                                </div>
                                <span className="text-xs font-mono font-bold text-[#0E6624] tabular-nums shrink-0 ml-2">
                                  {prod.currency || '₹'}{safeNumber(prod.price, 0).toLocaleString('en-IN')}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {searchResults.projects.length > 0 && (
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A998E] px-2.5 py-1">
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
                                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[#F7FAF6] text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-9 h-9 rounded-lg bg-[#EEF6EC] text-[#0D5C23] flex items-center justify-center shrink-0">
                                    <BookOpen className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#111C15] truncate">{proj.title}</p>
                                    <p className="text-[11px] text-[#5B6B60] truncate">{proj.shortDescription || proj.description}</p>
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Slide-Out Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#062811]/55 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 max-w-xs w-full bg-white border-r border-[#E1EAE1] shadow-xl flex flex-col z-10">
            <div className="px-4 h-14 border-b border-[#E1EAE1] flex items-center justify-between">
              <Logo variant="horizontal" size="md" subtitle="by Origlena" onClick={() => handleNav('/')} />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-xl text-[#5B6B60] hover:bg-[#EEF6EC] cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {[
                { label: 'Home', path: '/', icon: Layers, active: currentPath === '/' },
                { label: 'Project Kits', path: '/kits', icon: Layers, active: isKitsActive },
                { label: 'Spare Parts', path: '/parts', icon: Cpu, active: isPartsActive },
                { label: 'All Store', path: '/shop', icon: ShoppingCart, active: currentPath === '/shop' },
                { label: 'Digital Learn Lab', path: '/learn', icon: BookOpen, active: currentPath.startsWith('/learn') || currentPath.startsWith('/lab/') },
                { label: 'My Orders', path: currentUser ? '/account?tab=orders' : buildAuthUrl('/login', '/account?tab=orders'), icon: Package, active: false },
                { label: 'Track Order', path: '/track-order', icon: Truck, active: currentPath.startsWith('/track') },
                {
                  label: 'Verify Certificate',
                  path: '/verify-certificate',
                  icon: Award,
                  active: currentPath.startsWith('/verify-certificate') || currentPath.startsWith('/certificate/verify'),
                },
                { label: 'Help & Support', path: '/contact', icon: HelpCircle, active: currentPath.startsWith('/contact') },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  {...getPrefetchHandlers(item.path)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-left transition-colors cursor-pointer ${
                    item.active
                      ? 'bg-[#E3F4E0] text-[#0D5C23]'
                      : 'text-[#111C15] hover:bg-[#F7FAF6]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <item.icon className={`w-4 h-4 ${item.active ? 'text-[#0D5C23]' : 'text-[#5B6B60]'}`} />
                    {item.label}
                  </span>
                  <ArrowRight className={`w-3.5 h-3.5 ${item.active ? 'text-[#0D5C23]' : 'text-[#8A998E]'}`} />
                </button>
              ))}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNav('/admin')}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 mt-2 rounded-xl text-sm font-semibold text-[#0D5C23] bg-[#EEF6EC] border border-[#CFE3CC] cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin Console
                </button>
              )}
            </div>

            <div className="p-3 border-t border-[#E1EAE1] bg-[#F7FAF6] space-y-1.5">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-[#0D5C23] bg-[#EEF6EC] hover:bg-[#E3F4E0] border border-[#CFE3CC] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp Support</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => handleNav('/faq')}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#5B6B60] hover:text-[#111C15] hover:bg-white border border-transparent hover:border-[#E1EAE1] cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>FAQ &amp; Policies</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Cart & Coupon Toast (hidden on mobile when MobileMiniCartBar already displays live count & View Cart) */}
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
                ? 'bg-[#1F2421] border-[#B45309]/70'
                : 'bg-[#062811] border-[#155E29]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {cartToast.tone === 'warning' ? (
                <AlertCircle className="w-4.5 h-4.5 text-[#FCD34D] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4.5 h-4.5 text-[#A8F04B] shrink-0" />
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
                  className="px-2.5 py-1 rounded-lg bg-[#A8F04B] hover:bg-[#98E43C] text-[#0D3B18] text-[11px] font-extrabold active:scale-[0.97] transition-transform duration-150 cursor-pointer whitespace-nowrap"
                >
                  View Cart
                </button>
              )}
              <button
                type="button"
                onClick={dismissCartToast}
                aria-label="Dismiss notification"
                className="p-1 rounded-md text-[#C9DFCB] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
