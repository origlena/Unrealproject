import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { CartProvider, useCart } from './context/CartContext';
import { CatalogProvider } from './context/CatalogContext';
import { WishlistProvider } from './context/WishlistContext';
import { ThemeProvider } from './context/ThemeContext';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { MobileBottomNav } from './components/common/MobileBottomNav';
import { MobileMiniCartBar } from './components/common/MobileMiniCartBar';
import { NetworkStatusPill } from './components/common/NetworkStatusPill';
import { PageSkeleton } from './components/common/PageSkeleton';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { shouldHideMobileBottomNav, shouldShowFooter, shouldShowMiniCart } from './utils/storefront';
import { applyRouteSeo } from './utils/seoManager';
import { trackPageView } from './utils/analytics';

// Core first-paint route (eagerly loaded for instant /)
import { HomePage } from './pages/HomePage';

// Lazy-loaded storefront, secondary & transactional routes
const KitsPage = lazy(() =>
  import('./pages/KitsPage').then((m) => ({ default: m.KitsPage }))
);
const PartsPage = lazy(() =>
  import('./pages/PartsPage').then((m) => ({ default: m.PartsPage }))
);
const ShopPage = lazy(() =>
  import('./pages/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const ProjectsPage = lazy(() =>
  import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
);
const GuidesPage = lazy(() =>
  import('./pages/GuidesPage').then((m) => ({ default: m.GuidesPage }))
);
const GuideDetailPage = lazy(() =>
  import('./pages/GuideDetailPage').then((m) => ({ default: m.GuideDetailPage }))
);
const CartPage = lazy(() =>
  import('./pages/CartPage').then((m) => ({ default: m.CartPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage').then((m) => ({ default: m.SignupPage }))
);
const ProjectDetailPage = lazy(() =>
  import('./pages/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage }))
);
const DirectKitOrderPage = lazy(() =>
  import('./pages/DirectKitOrderPage').then((m) => ({ default: m.DirectKitOrderPage }))
);
const LearnPage = lazy(() =>
  import('./pages/LearnPage').then((m) => ({ default: m.LearnPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const PaymentSessionPage = lazy(() =>
  import('./pages/PaymentSessionPage').then((m) => ({ default: m.PaymentSessionPage }))
);
const OrderConfirmationPage = lazy(() =>
  import('./pages/OrderConfirmationPage').then((m) => ({ default: m.OrderConfirmationPage }))
);
const OrderDetailsPage = lazy(() =>
  import('./pages/OrderDetailsPage').then((m) => ({ default: m.OrderDetailsPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage }))
);
const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const CertificateVerificationPage = lazy(() =>
  import('./pages/CertificateVerificationPage').then((m) => ({
    default: m.CertificateVerificationPage,
  }))
);
const CertificateViewPage = lazy(() =>
  import('./pages/CertificateViewPage').then((m) => ({ default: m.CertificateViewPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const FaqPage = lazy(() =>
  import('./pages/FaqPage').then((m) => ({ default: m.FaqPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const ShippingPage = lazy(() =>
  import('./pages/ShippingPage').then((m) => ({ default: m.ShippingPage }))
);
const ReturnsPage = lazy(() =>
  import('./pages/ReturnsPage').then((m) => ({ default: m.ReturnsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const CompleteProfilePage = lazy(() =>
  import('./pages/CompleteProfilePage').then((m) => ({ default: m.CompleteProfilePage }))
);
const FeedbackPage = lazy(() =>
  import('./pages/FeedbackPage').then((m) => ({ default: m.FeedbackPage }))
);

function normalizePathname(raw: string): string {
  const withoutQuery = (raw || '/').split('?')[0].split('#')[0];
  return withoutQuery.replace(/\/+$/, '') || '/';
}

export interface NavigateOptions {
  replace?: boolean;
}

export function AppContent() {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    return normalizePathname(window.location.pathname);
  });
  const [currentSearch, setCurrentSearch] = useState<string>(() => window.location.search || '');

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePathname(window.location.pathname));
      setCurrentSearch(window.location.search || '');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }
  }, [currentPath, currentSearch]);

  useEffect(() => {
    const LEGACY_CLIENT_REDIRECTS: Record<string, string> = {
      '/product': '/shop',
      '/products': '/shop',
      '/kit': '/kits',
      '/part': '/parts',
      '/components': '/parts',
      '/guide': '/guides',
    };
    const redirectTarget = LEGACY_CLIENT_REDIRECTS[currentPath];
    if (redirectTarget) {
      window.history.replaceState({}, '', `${redirectTarget}${currentSearch || ''}`);
      setCurrentPath(redirectTarget);
      return;
    }
    if (currentPath.startsWith('/learn/') && currentPath.endsWith('/lab')) {
      const slug = currentPath.slice('/learn/'.length, -'/lab'.length);
      if (slug) {
        const target = `/learn/${slug}`;
        window.history.replaceState({}, '', `${target}${currentSearch || ''}`);
        setCurrentPath(target);
        return;
      }
    }
    if (currentPath.startsWith('/lab/')) {
      const slug = currentPath.slice('/lab/'.length);
      if (slug) {
        const target = `/learn/${slug}`;
        window.history.replaceState({}, '', `${target}${currentSearch || ''}`);
        setCurrentPath(target);
        return;
      }
    }
    if (currentPath.startsWith('/products/')) {
      const slug = currentPath.slice('/products/'.length);
      if (slug) {
        const target = `/product/${slug}`;
        window.history.replaceState({}, '', `${target}${currentSearch || ''}`);
        setCurrentPath(target);
        return;
      }
    }
    applyRouteSeo(currentPath);
    trackPageView(currentPath, typeof document !== 'undefined' ? document.title : '');
  }, [currentPath, currentSearch]);

  const navigate = useCallback((path: string, options?: NavigateOptions) => {
    const nextPathname = normalizePathname(path);
    const qIdx = path.indexOf('?');
    const nextSearch = qIdx >= 0 ? path.slice(qIdx).split('#')[0] : '';
    const sameRoute =
      nextPathname === normalizePathname(window.location.pathname) &&
      nextSearch === (window.location.search || '');
    if (sameRoute && !options?.replace) return;
    if (options?.replace) {
      window.history.replaceState({}, '', path);
    } else {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(nextPathname);
    setCurrentSearch(nextSearch);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const {
    currentUser,
    loading: authLoading,
    needsProfileCompletion,
  } = useAuth();

  // Redirect authenticated incomplete WhatsApp accounts away from protected routes only
  useEffect(() => {
    if (authLoading || !currentUser || !needsProfileCompletion) return;
    const isProtected =
      currentPath === '/account' ||
      currentPath.startsWith('/account/') ||
      currentPath === '/checkout' ||
      currentPath === '/orders' ||
      currentPath.startsWith('/orders/') ||
      currentPath === '/learn' ||
      currentPath.startsWith('/learn/');
    if (!isProtected) return;
    const nextRaw = `${currentPath}${currentSearch || ''}`;
    navigate(`/complete-profile?next=${encodeURIComponent(nextRaw)}`, { replace: true });
  }, [authLoading, currentUser, needsProfileCompletion, currentPath, currentSearch, navigate]);

  const getFallbackVariant = (): 'default' | 'grid' | 'detail' | 'checkout' | 'account' | 'admin' => {
    if (currentPath.startsWith('/admin')) return 'admin';
    if (currentPath.startsWith('/account')) return 'account';
    if (currentPath === '/checkout' || currentPath.startsWith('/pay/') || currentPath.startsWith('/order-kit/')) {
      return 'checkout';
    }
    if (currentPath.startsWith('/projects/') || currentPath.startsWith('/learn/') || currentPath.startsWith('/lab/')) {
      return 'detail';
    }
    return 'default';
  };

  // Route matching logic
  const renderRoute = () => {
    const path = normalizePathname(currentPath);

    // 1. Home
    if (path === '/') {
      return <HomePage navigate={navigate} />;
    }

    // 2. Dual Storefronts & SEO Sub-Categories: /kits, /kits/:category, /parts, /parts/:category, /guides, /guides/:slug, /shop
    if (path === '/kits') {
      return <KitsPage navigate={navigate} currentSearch={currentSearch} />;
    }
    if (path.startsWith('/kits/')) {
      const categorySlug = path.slice('/kits/'.length).split('/')[0];
      return <KitsPage navigate={navigate} currentSearch={currentSearch} categorySlug={categorySlug} />;
    }

    if (path === '/parts') {
      return <PartsPage navigate={navigate} currentSearch={currentSearch} />;
    }
    if (path.startsWith('/parts/')) {
      const categorySlug = path.slice('/parts/'.length).split('/')[0];
      return <PartsPage navigate={navigate} currentSearch={currentSearch} categorySlug={categorySlug} />;
    }

    if (path === '/guides') {
      return <GuidesPage navigate={navigate} />;
    }
    if (path.startsWith('/guides/')) {
      const slug = path.slice('/guides/'.length).split('/')[0];
      return <GuideDetailPage slug={slug} navigate={navigate} />;
    }

    if (path === '/shop') {
      return <ShopPage navigate={navigate} currentSearch={currentSearch} />;
    }

    // 3. Product Detail: /products/:slug or /product/:slug
    if (path.startsWith('/products/')) {
      const slug = path.replace('/products/', '');
      return <ProductDetailPage slug={slug} navigate={navigate} />;
    }
    if (path.startsWith('/product/')) {
      const slug = path.replace('/product/', '');
      return <ProductDetailPage slug={slug} navigate={navigate} />;
    }

    // 4. Projects Hub (preserved alias)
    if (path === '/projects') {
      return <ProjectsPage navigate={navigate} />;
    }

    // 5. Interactive Lab Guide: /projects/:slug
    if (path.startsWith('/projects/')) {
      const slug = path.replace('/projects/', '');
      return <ProjectDetailPage slug={slug} navigate={navigate} />;
    }

    // 6. Direct Kit Express Order: /order-kit/:slug or /direct-order/:slug
    if (path.startsWith('/order-kit/')) {
      const slug = path.replace('/order-kit/', '');
      return <DirectKitOrderPage slug={slug} navigate={navigate} />;
    }
    if (path.startsWith('/direct-order/')) {
      const slug = path.replace('/direct-order/', '');
      return <DirectKitOrderPage slug={slug} navigate={navigate} />;
    }

    // 7. 5-Step Project Guides: /learn and /learn/:slug (legacy /lab/:slug redirects above)
    if (path.startsWith('/learn/') && path.endsWith('/lab')) {
      const slug = path.slice('/learn/'.length, -'/lab'.length);
      return <LearnPage slug={slug} navigate={navigate} />;
    }
    if (path.startsWith('/lab/')) {
      const slug = path.replace('/lab/', '');
      return <LearnPage slug={slug} navigate={navigate} />;
    }

    if (path === '/learn') {
      return <LearnPage navigate={navigate} />;
    }

    if (path.startsWith('/learn/')) {
      const slug = path.replace('/learn/', '');
      return <LearnPage slug={slug} navigate={navigate} />;
    }

    // 8. Order Tracking: /track-order or /track-order/:orderId or /track/:orderId
    if (path === '/track-order' || path === '/track') {
      return <TrackOrderPage navigate={navigate} />;
    }
    if (path.startsWith('/track-order/')) {
      const orderId = path.replace('/track-order/', '');
      return <TrackOrderPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/track/')) {
      const orderId = path.replace('/track/', '');
      return <TrackOrderPage orderId={orderId} navigate={navigate} />;
    }

    // 9. Order Confirmation: /order-confirmation/:orderId
    if (path.startsWith('/order-confirmation/')) {
      const orderId = path.replace('/order-confirmation/', '');
      return <OrderConfirmationPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/order-confirmed/')) {
      const orderId = path.replace('/order-confirmed/', '');
      return <OrderConfirmationPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/checkout/success/')) {
      const orderId = path.replace('/checkout/success/', '');
      return <OrderConfirmationPage orderId={orderId} navigate={navigate} />;
    }

    // 10. Order Details & Official Invoice: /orders/:orderId or /order/:orderId
    if (path.startsWith('/orders/')) {
      const orderId = path.replace('/orders/', '');
      return <OrderDetailsPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/order/')) {
      const orderId = path.replace('/order/', '');
      return <OrderDetailsPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/order-details/')) {
      const orderId = path.replace('/order-details/', '');
      return <OrderDetailsPage orderId={orderId} navigate={navigate} />;
    }

    // 10b. Pluggable Payment Session Route
    if (path.startsWith('/pay/')) {
      const sessionId = path.replace('/pay/', '').split('/')[0];
      return <PaymentSessionPage sessionId={sessionId} navigate={navigate} />;
    }

    // 11. About
    if (path === '/about') {
      return <AboutPage navigate={navigate} />;
    }

    // 12. FAQ
    if (path === '/faq') {
      return <FaqPage navigate={navigate} />;
    }

    // 13. Contact
    if (path === '/contact') {
      return <ContactPage navigate={navigate} />;
    }

    // 14. Shipping Policy
    if (path === '/shipping') {
      return <ShippingPage navigate={navigate} />;
    }

    // 15. Returns & Refund Policy
    if (path === '/returns') {
      return <ReturnsPage navigate={navigate} />;
    }

    // 16. Privacy Policy
    if (path === '/privacy') {
      return <PrivacyPage navigate={navigate} />;
    }

    // 17. Terms of Service
    if (path === '/terms') {
      return <TermsPage navigate={navigate} />;
    }

    // 18. Cart
    if (path === '/cart') {
      return <CartPage navigate={navigate} />;
    }

    // 19. Checkout
    if (path === '/checkout') {
      return <CheckoutPage navigate={navigate} />;
    }

    // 20. Auth Pages
    if (path === '/login') {
      return <LoginPage navigate={navigate} />;
    }

    if (path === '/signup') {
      return <SignupPage navigate={navigate} />;
    }

    if (path === '/forgot-password') {
      return <ForgotPasswordPage navigate={navigate} />;
    }

    if (path === '/reset-password') {
      return <ResetPasswordPage navigate={navigate} />;
    }

    if (path === '/complete-profile') {
      return <CompleteProfilePage navigate={navigate} />;
    }

    if (path === '/feedback' || path === '/reviews') {
      return <FeedbackPage navigate={navigate} />;
    }

    // 21. Account & Student Hub
    if (path === '/account/dashboard' || path === '/account/projects') {
      return <AccountPage navigate={navigate} subview="dashboard" />;
    }

    if (path === '/account/labs') {
      return <AccountPage navigate={navigate} subview="labs" />;
    }

    if (path === '/account/addresses') {
      return <AccountPage navigate={navigate} subview="addresses" />;
    }

    if (path === '/account/wishlist' || path === '/account/saved') {
      return <AccountPage navigate={navigate} subview="wishlist" />;
    }

    if (path === '/account/orders' || path === '/account/kits') {
      return <AccountPage navigate={navigate} subview="orders" />;
    }

    if (path === '/account/certificates') {
      return <AccountPage navigate={navigate} subview="certificates" />;
    }

    if (path === '/account/cart') {
      return <AccountPage navigate={navigate} subview="cart" />;
    }

    if (path === '/account/notifications') {
      return <AccountPage navigate={navigate} subview="notifications" />;
    }

    if (path === '/account/edit-profile' || path === '/account/profile') {
      return <AccountPage navigate={navigate} subview="edit-profile" />;
    }

    if (path === '/account' || path.startsWith('/account/')) {
      const tabParam = new URLSearchParams(currentSearch).get('tab');
      const subview =
        tabParam === 'orders' ||
        tabParam === 'labs' ||
        tabParam === 'addresses' ||
        tabParam === 'certificates' ||
        tabParam === 'wishlist' ||
        tabParam === 'notifications' ||
        tabParam === 'cart' ||
        tabParam === 'edit-profile'
          ? tabParam
          : 'dashboard';
      return <AccountPage navigate={navigate} subview={subview} />;
    }

    // 22. Admin Management Portal: /admin or /admin/:tab
    if (path === '/admin') {
      return <AdminPage navigate={navigate} />;
    }

    if (path.startsWith('/admin/')) {
      const tab = path.replace('/admin/', '').split('/')[0];
      return <AdminPage navigate={navigate} initialTab={tab} />;
    }

    // 23. Official Certificate Registry & Verification
    if (path === '/verify-certificate' || path === '/verify') {
      return <CertificateVerificationPage navigate={navigate} />;
    }

    if (path.startsWith('/verify-certificate/')) {
      const certId = path.replace('/verify-certificate/', '');
      return <CertificateVerificationPage certificateId={certId} navigate={navigate} />;
    }

    if (path.startsWith('/verify/')) {
      const certId = path.replace('/verify/', '');
      return <CertificateVerificationPage certificateId={certId} navigate={navigate} />;
    }

    // 24. Direct Authenticated Certificate View: /certificate/:certificateId
    if (path === '/certificate/verify') {
      return <CertificateVerificationPage navigate={navigate} />;
    }
    if (path.startsWith('/certificate/')) {
      const certId = path.replace('/certificate/', '');
      return <CertificateViewPage certificateId={certId} navigate={navigate} />;
    }

    // Fallback: 404
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 text-center space-y-4">
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#2563EB]">
          Error 404
        </span>
        <h1 className="text-3xl font-extrabold text-[#0F172A] tracking-tight">Page Not Found</h1>
        <p className="text-[#334155] text-sm max-w-md mx-auto">
          The requested page or project guide does not exist.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-full text-xs font-bold bg-[#2563EB] text-white hover:bg-[#1D4ED8] active:scale-[0.97] transition-all duration-150 cursor-pointer"
        >
          Return Home
        </button>
      </div>
    );
  };

  const { itemCount } = useCart();
  const hideBottomNav = shouldHideMobileBottomNav(currentPath);
  const miniCartVisible = itemCount > 0 && shouldShowMiniCart(currentPath);
  const hasStickyProductBar =
    currentPath.startsWith('/product/') || currentPath.startsWith('/products/');

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-white text-[#0F172A] font-sans antialiased selection:bg-[#2563EB]/12 selection:text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#2563EB] focus:text-white focus:text-xs focus:font-bold focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Header currentPath={currentPath} currentSearch={currentSearch} navigate={navigate} />
      <NetworkStatusPill />
      <main
        id="main-content"
        tabIndex={-1}
        className={`flex-1 w-full min-w-0 focus:outline-none md:pb-0 ${
          hideBottomNav ? 'pb-0' : miniCartVisible || hasStickyProductBar ? 'pb-[136px]' : 'pb-[68px]'
        }`}
      >
        <ErrorBoundary resetKey={`${currentPath}${currentSearch}`} onGoHome={() => navigate('/')}>
          <Suspense fallback={<PageSkeleton variant={getFallbackVariant()} />}>
            {renderRoute()}
          </Suspense>
        </ErrorBoundary>
      </main>
      {shouldShowFooter(currentPath) && <Footer navigate={navigate} />}
      <MobileMiniCartBar currentPath={currentPath} navigate={navigate} />
      <MobileBottomNav currentPath={currentPath} currentSearch={currentSearch} navigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <CartProvider>
          <CatalogProvider>
            <WishlistProvider>
              <ThemeProvider>
                <AppContent />
              </ThemeProvider>
            </WishlistProvider>
          </CatalogProvider>
        </CartProvider>
      </NotificationProvider>
    </AuthProvider>
  );
}
