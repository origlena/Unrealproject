import React, { useState, useEffect } from 'react';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { ThemeProvider } from './context/ThemeContext';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { MobileBottomNav } from './components/common/MobileBottomNav';

// Pages
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { DirectKitOrderPage } from './pages/DirectKitOrderPage';
import { LearnPage } from './pages/LearnPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrderDetailsPage } from './pages/OrderDetailsPage';
import { PaymentVerificationPage } from './pages/PaymentVerificationPage';
import { PaymentConfirmationPage } from './pages/PaymentConfirmationPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { AboutPage } from './pages/AboutPage';
import { FaqPage } from './pages/FaqPage';
import { ContactPage } from './pages/ContactPage';
import { ShippingPage } from './pages/ShippingPage';
import { ReturnsPage } from './pages/ReturnsPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { CertificateVerificationPage } from './pages/CertificateVerificationPage';
import { CertificateViewPage } from './pages/CertificateViewPage';
import { CommunityShowcasePage } from './pages/CommunityShowcasePage';
import { ShowcaseDetailPage } from './pages/ShowcaseDetailPage';
import { MakerProfilePage } from './pages/MakerProfilePage';
import { EducatorPage } from './pages/EducatorPage';
import { DigitalLabPage } from './pages/DigitalLabPage';
import { FEATURES } from './config/features';

export function AppContent() {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    return window.location.pathname || '/';
  });

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname || '/');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (path: string) => {
    if (path === currentPath) return;
    window.history.pushState({}, '', path);
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Route matching logic
  const renderRoute = () => {
    const cleanPath = (p: string) => {
      const withoutQuery = p.split('?')[0].split('#')[0];
      const trimmed = withoutQuery.replace(/\/+$/, '');
      return trimmed === '' ? '/' : trimmed;
    };

    const path = cleanPath(currentPath);

    // 1. Home
    if (path === '/') {
      return <HomePage navigate={navigate} />;
    }

    // 2. Shop / Catalog
    if (path === '/shop') {
      return <ShopPage navigate={navigate} />;
    }

    // 3. Product Detail: /products/:slug
    if (path.startsWith('/products/')) {
      const slug = path.replace('/products/', '');
      return <ProductDetailPage slug={slug} navigate={navigate} />;
    }

    // 4. Projects Hub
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

    // 7. Digital STEM Lab & Learning Guide: /learn/:slug/lab, /lab/:slug, /learn, and /learn/:slug
    if (path.startsWith('/learn/') && path.endsWith('/lab')) {
      const slug = path.slice('/learn/'.length, -'/lab'.length);
      return <DigitalLabPage slug={slug} navigate={navigate} />;
    }
    if (path.startsWith('/lab/')) {
      const slug = path.replace('/lab/', '');
      return <DigitalLabPage slug={slug} navigate={navigate} />;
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

    // 10b. Razorpay Payment Status & Retry Routes
    if (path.startsWith('/payment/confirmed/')) {
      const orderId = path.replace('/payment/confirmed/', '');
      return <PaymentConfirmationPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/payment-confirmation/')) {
      const orderId = path.replace('/payment-confirmation/', '');
      return <PaymentConfirmationPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/payment/')) {
      const orderId = path.replace('/payment/', '');
      return <PaymentVerificationPage orderId={orderId} navigate={navigate} />;
    }
    if (path.startsWith('/payment-verification/')) {
      const orderId = path.replace('/payment-verification/', '');
      return <PaymentVerificationPage orderId={orderId} navigate={navigate} />;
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

    // 21. Account & Student Hub
    if (path === '/account/dashboard' || path === '/account/projects') {
      return <AccountPage navigate={navigate} subview="dashboard" />;
    }

    if (path === '/account/classrooms' || path === '/account/classroom' || path === '/account/lms') {
      if (!FEATURES.ENABLE_EDUCATOR_PORTAL) {
        return <AccountPage navigate={navigate} subview="dashboard" />;
      }
      return <AccountPage navigate={navigate} subview="classrooms" />;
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

    if (path === '/account/showcase' || path === '/account/showcases' || path === '/account/maker') {
      if (!FEATURES.ENABLE_MAKER_PROFILES) {
        return <AccountPage navigate={navigate} subview="dashboard" />;
      }
      return <AccountPage navigate={navigate} subview="showcase" />;
    }

    if (path === '/account/cart') {
      return <AccountPage navigate={navigate} subview="cart" />;
    }

    if (path === '/account/edit-profile' || path === '/account/profile') {
      return <AccountPage navigate={navigate} subview="edit-profile" />;
    }

    if (path === '/account' || path.startsWith('/account/')) {
      return <AccountPage navigate={navigate} subview="dashboard" />;
    }

    // 21b. Community Project Showcases & Maker Profiles (guarded by feature flags)
    if (path === '/community' || path === '/showcase' || path === '/community/showcase') {
      if (!FEATURES.ENABLE_COMMUNITY) return <HomePage navigate={navigate} />;
      return <CommunityShowcasePage navigate={navigate} />;
    }

    if (path.startsWith('/community/project/')) {
      if (!FEATURES.ENABLE_COMMUNITY) return <HomePage navigate={navigate} />;
      const showcaseId = path.replace('/community/project/', '').split('/')[0];
      return <ShowcaseDetailPage showcaseId={showcaseId} navigate={navigate} />;
    }

    if (path.startsWith('/showcase/')) {
      if (!FEATURES.ENABLE_COMMUNITY) return <HomePage navigate={navigate} />;
      const showcaseId = path.replace('/showcase/', '').split('/')[0];
      return <ShowcaseDetailPage showcaseId={showcaseId} navigate={navigate} />;
    }

    if (path.startsWith('/maker/')) {
      if (!FEATURES.ENABLE_MAKER_PROFILES) return <HomePage navigate={navigate} />;
      const username = path.replace('/maker/', '').split('/')[0];
      return <MakerProfilePage username={username} navigate={navigate} />;
    }

    // 21c. Educator Portal & Classrooms (guarded by feature flag)
    if (path === '/educator' || path === '/classrooms') {
      if (!FEATURES.ENABLE_EDUCATOR_PORTAL) return <HomePage navigate={navigate} />;
      return <EducatorPage navigate={navigate} />;
    }

    if (path.startsWith('/educator/classroom/')) {
      if (!FEATURES.ENABLE_EDUCATOR_PORTAL) return <HomePage navigate={navigate} />;
      const classroomId = path.replace('/educator/classroom/', '').split('/')[0];
      return <EducatorPage navigate={navigate} initialClassroomId={classroomId} />;
    }

    if (path.startsWith('/educator/')) {
      if (!FEATURES.ENABLE_EDUCATOR_PORTAL) return <HomePage navigate={navigate} />;
      const classroomId = path.replace('/educator/', '').split('/')[0];
      return <EducatorPage navigate={navigate} initialClassroomId={classroomId} />;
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
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#FF4D00]">
          Error 404
        </span>
        <h1 className="text-3xl font-extrabold text-[#111111] tracking-tight">Page Not Found</h1>
        <p className="text-[#5C5C56] text-sm max-w-md mx-auto">
          The requested page or project guide does not exist.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-lg text-xs font-bold bg-[#111111] text-white hover:bg-[#262626] transition-colors cursor-pointer"
        >
          Return Home
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#111111] font-sans antialiased selection:bg-[#FF4D00]/15 selection:text-[#111111]">
      <Header currentPath={currentPath} navigate={navigate} />
      <main className="flex-1 md:pb-0 pb-[76px]">{renderRoute()}</main>
      <Footer navigate={navigate} />
      <MobileBottomNav currentPath={currentPath} navigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          <ThemeProvider>
            <AppContent />
          </ThemeProvider>
        </WishlistProvider>
      </CartProvider>
    </AuthProvider>
  );
}
