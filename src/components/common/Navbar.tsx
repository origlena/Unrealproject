import React, { useState, useEffect, useRef } from 'react';
import {
  ShoppingBag,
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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { productService } from '../../services/productService';
import { projectService } from '../../services/projectService';
import { Product, Project } from '../../types';
import { Logo } from './Logo';
import { AnnouncementBar } from './AnnouncementBar';

interface NavbarProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentPath, navigate }) => {
  const { currentUser, userProfile, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();
  const { totalCount: wishlistCount } = useWishlist();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<{ products: Product[]; projects: Project[] }>({
    products: [],
    projects: [],
  });
  const [searching, setSearching] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setUserDropdownOpen(false);
        setMobileDrawerOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
    }
  }, [searchOpen]);

  const handleNav = (path: string) => {
    navigate(path);
    setUserDropdownOpen(false);
    setSearchOpen(false);
    setMobileDrawerOpen(false);
  };

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults({ products: [], projects: [] });
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const queryLower = searchQuery.toLowerCase().trim();
        const [allProds, allProjects] = await Promise.all([
          productService.getPublishedProducts(),
          projectService.getPublishedProjects(),
        ]);

        setSearchResults({
          products: allProds.filter(
            (p) =>
              p.name.toLowerCase().includes(queryLower) ||
              p.shortDescription?.toLowerCase().includes(queryLower) ||
              p.categoryName?.toLowerCase().includes(queryLower)
          ),
          projects: allProjects.filter(
            (p) =>
              p.title.toLowerCase().includes(queryLower) ||
              p.description.toLowerCase().includes(queryLower) ||
              p.category?.toLowerCase().includes(queryLower)
          ),
        });
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const quickSearchTags = ['ESP32', 'Arduino', 'Robotics', 'Radar', 'Sensors', 'IoT'];

  const navLinkClass = (active: boolean) =>
    `relative px-3 h-14 inline-flex items-center text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
      active ? 'text-[#1D4ED8]' : 'text-[#334155] hover:text-[#0F172A]'
    }`;

  const activeIndicator = (
    <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-[#1D4ED8] rounded-t-full" />
  );

  const isShopActive =
    currentPath.startsWith('/shop') ||
    currentPath.startsWith('/products') ||
    currentPath.startsWith('/product/');

  return (
    <>
      <AnnouncementBar navigate={handleNav} />

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 gap-2 sm:gap-6">
            {/* Left: Menu + Brand + Single-line Nav */}
            <div className="flex items-center gap-2 sm:gap-6 shrink-0 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden p-2 -ml-1.5 rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                aria-label="Open Navigation Menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <Logo variant="full" size="sm" onClick={() => handleNav('/')} />

              <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5 ml-2">
                <button
                  type="button"
                  onClick={() => handleNav('/')}
                  className={navLinkClass(currentPath === '/')}
                >
                  Home
                  {currentPath === '/' && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/projects')}
                  className={navLinkClass(currentPath.startsWith('/projects'))}
                >
                  Projects
                  {currentPath.startsWith('/projects') && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/learn')}
                  className={navLinkClass(currentPath.startsWith('/learn') || currentPath.startsWith('/lab/'))}
                >
                  Learn
                  {(currentPath.startsWith('/learn') || currentPath.startsWith('/lab/')) && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/shop')}
                  className={navLinkClass(isShopActive)}
                >
                  Shop
                  {isShopActive && activeIndicator}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/track-order')}
                  className={navLinkClass(currentPath.startsWith('/track'))}
                >
                  Track Order
                  {currentPath.startsWith('/track') && activeIndicator}
                </button>
              </nav>
            </div>

            {/* Right: Search Trigger + Wishlist + Cart + Account */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden md:inline-flex items-center justify-between gap-4 w-48 lg:w-56 h-9 px-3 bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#64748B] rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Search kits and components"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <span>Search kits...</span>
                </span>
                <kbd className="text-[10px] font-mono text-[#64748B] bg-white px-1.5 py-0.5 rounded border border-[#E2E8F0]">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="md:hidden p-2 rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                aria-label="Search"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => handleNav(currentUser ? '/account/wishlist' : '/login')}
                className="relative p-2 rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                aria-label="Wishlist"
                title="Saved Items"
              >
                <Heart className={`w-[18px] h-[18px] ${wishlistCount > 0 ? 'fill-[#DC2626] text-[#DC2626]' : ''}`} />
                {wishlistCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#0F172A] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                    {wishlistCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNav('/cart')}
                className="relative p-2 rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                aria-label="Shopping Cart"
                title="Cart"
              >
                <ShoppingBag className="w-[18px] h-[18px]" />
                {itemCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#EA580C] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                    {itemCount}
                  </span>
                )}
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNav('/admin')}
                  className="hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-mono font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                      className="flex items-center gap-1.5 h-9 px-1.5 rounded-full hover:bg-[#F1F5F9] border border-[#E2E8F0] transition-colors cursor-pointer"
                      aria-label="Account menu"
                    >
                      {currentUser.photoURL ? (
                        <img
                          src={currentUser.photoURL}
                          alt="Avatar"
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover border border-[#E2E8F0]"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[#0F172A] text-white font-mono font-bold text-[11px] flex items-center justify-center">
                          {userProfile?.name?.charAt(0).toUpperCase() || 'M'}
                        </div>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-[#64748B] hidden sm:block mr-0.5" />
                    </button>

                    {userDropdownOpen && (
                      <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl border border-[#E2E8F0] shadow-lg py-1.5 z-50">
                        <div className="px-3.5 py-2.5 border-b border-[#E2E8F0]">
                          <p className="text-xs font-bold text-[#0F172A] truncate">
                            {userProfile?.name || 'Maker'}
                          </p>
                          <p className="text-[11px] font-mono text-[#64748B] truncate">
                            {currentUser.email}
                          </p>
                        </div>

                        <div className="py-1">
                          <button
                            type="button"
                            onClick={() => handleNav('/account')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] text-left cursor-pointer"
                          >
                            <LayoutDashboard className="w-3.5 h-3.5 text-[#1D4ED8]" />
                            Account Hub
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/account/orders')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F8FAFC] text-left cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5" />
                            Orders &amp; Kits
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/account/wishlist')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F8FAFC] text-left cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5" />
                            Saved Wishlist
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/track-order')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F8FAFC] text-left cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            Track Order
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNav('/verify-certificate')}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F8FAFC] text-left cursor-pointer"
                          >
                            <Award className="w-3.5 h-3.5 text-[#059669]" />
                            Verify Certificate
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleNav('/admin')}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-left cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Admin Console
                            </button>
                          )}
                        </div>

                        <div className="border-t border-[#E2E8F0] pt-1">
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
                            Sign Out
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNav('/login')}
                    className="h-9 px-4 rounded-full text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Login
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 max-w-xs w-full bg-white border-r border-[#E2E8F0] shadow-2xl flex flex-col z-10">
            <div className="px-4 h-14 border-b border-[#E2E8F0] flex items-center justify-between">
              <Logo variant="full" size="sm" onClick={() => handleNav('/')} />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {[
                { label: 'Home', path: '/', active: currentPath === '/' },
                { label: 'Project Kits', path: '/projects', active: currentPath.startsWith('/projects') },
                { label: 'Digital Learn Lab', path: '/learn', active: currentPath.startsWith('/learn') || currentPath.startsWith('/lab/') },
                { label: 'Components Shop', path: '/shop', active: isShopActive },
                { label: 'Track Order', path: '/track-order', active: currentPath.startsWith('/track') },
                {
                  label: 'Verify Certificate',
                  path: '/verify-certificate',
                  active: currentPath.startsWith('/verify-certificate') || currentPath.startsWith('/certificate/verify'),
                },
                { label: 'Support & Contact', path: '/contact', active: currentPath.startsWith('/contact') },
              ].map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-semibold text-left transition-colors cursor-pointer ${
                    item.active
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'text-[#0F172A] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <span>{item.label}</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${item.active ? 'text-[#1D4ED8]' : 'text-[#64748B]'}`} />
                </button>
              ))}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNav('/admin')}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 mt-2 rounded-lg text-sm font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin Console
                </button>
              )}
            </div>

            <div className="p-3 border-t border-[#E2E8F0] bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => handleNav('/faq')}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-white border border-transparent hover:border-[#E2E8F0] cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>FAQ &amp; Policies</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Search Modal (⌘K) */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-14 sm:pt-20 px-3 sm:px-4 bg-[#0F172A]/50 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setSearchOpen(false)} aria-hidden="true" />
          <div className="relative w-full max-w-xl bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl overflow-hidden z-10">
            <div className="flex items-center px-4 h-12 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <Search className="w-4 h-4 text-[#1D4ED8] mr-2.5 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (searchResults.products.length > 0) {
                      handleNav(`/products/${searchResults.products[0].slug}`);
                      setSearchQuery('');
                    } else if (searchResults.projects.length > 0) {
                      handleNav(`/projects/${searchResults.projects[0].slug}`);
                      setSearchQuery('');
                    } else if (searchQuery.trim()) {
                      handleNav(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
                      setSearchQuery('');
                    }
                  }
                }}
                placeholder="Search Arduino, ESP32, Radar, Sensors..."
                className="w-full text-sm bg-transparent border-none focus:outline-hidden text-[#0F172A] placeholder:text-[#64748B]"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 cursor-pointer"
                aria-label="Close Search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!searchQuery.trim() && (
              <div className="p-4 border-b border-[#E2E8F0]">
                <span className="text-[11px] font-medium text-[#64748B] block mb-2.5">
                  Popular searches
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {quickSearchTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSearchQuery(tag)}
                      className="px-3 py-1 bg-[#F1F5F9] border border-[#E2E8F0] hover:border-[#1D4ED8] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] text-[#334155] text-xs font-medium rounded-lg transition-colors cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="p-3 max-h-[60vh] overflow-y-auto">
              {searching && (
                <p className="text-xs font-mono text-[#64748B] py-6 text-center">Searching catalog...</p>
              )}

              {!searching && !searchQuery.trim() && (
                <p className="text-xs text-[#64748B] py-4 text-center">
                  Type to search hardware kits, components, and lab guides.
                </p>
              )}

              {!searching &&
                searchQuery.trim() &&
                searchResults.products.length === 0 &&
                searchResults.projects.length === 0 && (
                  <div className="py-8 text-center">
                    <p className="text-sm font-bold text-[#0F172A]">No results found</p>
                    <p className="text-xs text-[#64748B] mt-1">
                      Nothing matched &ldquo;{searchQuery}&rdquo;.
                    </p>
                  </div>
                )}

              {searchResults.projects.length > 0 && (
                <div className="mb-3">
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#64748B] block px-2 mb-1.5">
                    Projects ({searchResults.projects.length})
                  </span>
                  <div className="space-y-1">
                    {searchResults.projects.slice(0, 5).map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          handleNav(`/projects/${proj.slug}`);
                          setSearchQuery('');
                        }}
                        className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-[#F8FAFC] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] truncate">{proj.title}</p>
                            <p className="text-[11px] text-[#64748B] truncate">{proj.shortDescription || proj.description}</p>
                          </div>
                        </div>
                        {proj.difficulty && (
                          <span className="text-[10px] font-mono text-[#64748B] shrink-0 ml-2">
                            {proj.difficulty}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.products.length > 0 && (
                <div>
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#64748B] block px-2 mb-1.5">
                    Shop ({searchResults.products.length})
                  </span>
                  <div className="space-y-1">
                    {searchResults.products.slice(0, 5).map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          handleNav(`/products/${prod.slug}`);
                          setSearchQuery('');
                        }}
                        className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-[#F8FAFC] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {prod.thumbnail ? (
                            <img
                              src={prod.thumbnail}
                              alt={prod.name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-lg technical-grid border border-[#E2E8F0] text-[#64748B] flex items-center justify-center font-mono text-[9px] font-bold shrink-0">
                              KIT
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] truncate">{prod.name}</p>
                            <p className="text-[11px] text-[#64748B] truncate">{prod.shortDescription}</p>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-bold text-[#0F172A] tabular-nums shrink-0 ml-2">
                          {prod.currency || '₹'}{prod.price.toLocaleString('en-IN')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
