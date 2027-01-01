import React, { useEffect, useRef, useState } from 'react';
import { Project, Product } from '../types';
import { normalizeProjectRecord, projectService } from '../services/projectService';
import { productService } from '../services/productService';
import { orderService } from '../services/orderService';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { SmartBomCustomizer } from '../components/smart/SmartBomCustomizer';
import { SmartCompatibilityWidget } from '../components/smart/SmartCompatibilityWidget';
import { WishlistButton } from '../components/common/WishlistButton';
import { ProjectShopParts } from '../components/projects/ProjectShopParts';
import { applyProductStructuredData, applySeoSettings } from '../utils/seoManager';
import { trackViewItem } from '../utils/analytics';
import { BRAND } from '../config/brand';
import { doesRowMatchSlug, isKnownCanonicalOrAliasSlug, resolveCanonicalSlug } from '../config/slugAliases';
import { readSsrEntity, safeDecodeSlug } from '../utils/ssrEntity';
import {
  ArrowLeft,
  Clock,
  Award,
  Cpu,
  ShoppingBag,
  CheckCircle2,
  Share2,
  BookOpen,
  Wrench,
  AlertCircle,
  Lock,
  Plus,
  Minus,
  GraduationCap,
  Flame,
  Zap
} from 'lucide-react';

interface ProjectDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

const readNormalizedSsrProject = (slug: string): Project | null => {
  const raw = readSsrEntity<Record<string, any>>('project', slug);
  return raw ? normalizeProjectRecord(raw) : null;
};

export const ProjectDetailPage: React.FC<ProjectDetailPageProps> = ({ slug, navigate }) => {
  const { currentUser, loading: authLoading } = useAuth();
  const { addToCart } = useCart();

  const decodedSlug = safeDecodeSlug(slug);
  const initialEntity =
    readNormalizedSsrProject(decodedSlug) ||
    projectService.getCachedProjectBySlug(decodedSlug);
  const [project, setProject] = useState<Project | null>(() => initialEntity);
  const [connectedProduct, setConnectedProduct] = useState<Product | null>(() =>
    initialEntity?.productId ? productService.getCachedPublishedProducts()?.find((p) => p.id === initialEntity.productId) || null : null
  );
  const [loading, setLoading] = useState(() => !initialEntity);
  const [copiedLink, setCopiedLink] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [cartFeedback, setCartFeedback] = useState<string | null>(null);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [projectOrderStatus, setProjectOrderStatus] = useState<{
    isVerified: boolean;
    isVerificationPending: boolean;
    isRejected: boolean;
    isPendingPayment: boolean;
    orderId?: string;
    rejectionReason?: string;
  } | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const lastViewedProjectIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadProject = async () => {
      const immediate =
        readNormalizedSsrProject(decodedSlug) ||
        projectService.getCachedProjectBySlug(decodedSlug);
      try {
        if (immediate) {
          setProject(immediate);
          setSelectedImage(immediate.coverImage || immediate.thumbnail || null);
          setLoading(false);
        } else {
          setProject((prev) =>
            prev && doesRowMatchSlug('project', prev as any, decodedSlug) ? prev : null
          );
          setLoading(true);
        }

        const proj = await projectService.getProjectBySlug(decodedSlug);
        if (!active) return;

        const effectiveProject = proj || immediate || null;
        if (proj) {
          setProject(proj);
        } else if (!immediate) {
          setProject((prev) =>
            prev && doesRowMatchSlug('project', prev as any, decodedSlug) ? prev : null
          );
        }

        if (effectiveProject) {
          setSelectedImage(effectiveProject.coverImage || effectiveProject.thumbnail || null);
          let prod: Product | null = null;
          if (effectiveProject.productId) {
            try {
              prod = await productService.getProductById(effectiveProject.productId);
            } catch (e) {
              console.warn('Could not load connected product by id:', e);
            }
          }
          if (!prod) {
            try {
              const allProds = await productService.getPublishedProducts();
              const matched = allProds.find(
                (p) =>
                  p.projectId === effectiveProject.id ||
                  (effectiveProject.productId && p.id === effectiveProject.productId) ||
                  doesRowMatchSlug('product', p as any, decodedSlug)
              );
              if (matched) prod = matched;
            } catch (e) {
              console.warn('Could not query published products:', e);
            }
          }
          if (active) setConnectedProduct(prod);
        }
      } catch (err) {
        console.error('Error loading project details:', err);
        // Preserve valid SSR-hydrated or alias-matched entity on network/API failure
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadProject();
    return () => {
      active = false;
    };
  }, [decodedSlug]);

  useEffect(() => {
    if (loading) return;
    if (!project) {
      if (!isKnownCanonicalOrAliasSlug('project', decodedSlug)) {
        applySeoSettings(
          undefined,
          'Project Not Found | CraftoLearn',
          'The requested STEM project guide was not found.',
          undefined,
          {
            canonicalPath: `/projects/${encodeURIComponent(decodedSlug)}`,
            noindex: true,
            robotsDirective: 'noindex, nofollow',
          }
        );
      }
      return;
    }
    const effectivePrice = connectedProduct?.price ?? project.price;
    const effectiveStock =
      connectedProduct !== null
        ? (connectedProduct.stock ?? 0) > 0
        : typeof project.stock === 'number'
          ? project.stock > 0
          : undefined;
    const canonicalProjectSlug = resolveCanonicalSlug('project', project.slug || slug);
    applyProductStructuredData({
      name: project.metaTitle || project.title,
      description: project.metaDescription || project.shortDescription || project.description || project.title,
      slug: canonicalProjectSlug,
      pathPrefix: '/projects',
      categoryLabel: 'Projects',
      categoryPath: '/projects',
      sku: connectedProduct?.sku || project.sku || project.id,
      mpn: connectedProduct?.sku || project.sku || project.id,
      image: project.coverImage || project.thumbnail || connectedProduct?.thumbnail,
      images: project.gallery || connectedProduct?.images,
      price: effectivePrice,
      inStock: effectiveStock,
      isLearningKit: true,
    });
  }, [loading, project, connectedProduct, slug]);

  useEffect(() => {
    if (loading || !project?.id) return;
    if (lastViewedProjectIdRef.current === project.id) return;
    lastViewedProjectIdRef.current = project.id;
    trackViewItem({
      item_id: connectedProduct?.id || project.id,
      item_name: project.title,
      item_category: 'kit',
      price: connectedProduct?.price ?? project.price ?? 0,
    });
  }, [loading, project, connectedProduct]);

  // Check purchase and verification status whenever user or project/connectedProduct changes
  useEffect(() => {
    const checkPurchase = async () => {
      if (authLoading) return;
      if (!currentUser || !project) {
        setHasPurchased(false);
        setProjectOrderStatus(null);
        return;
      }
      try {
        const orders = await orderService.getUserOrders(currentUser.uid);
        const relatedOrders = orders.filter(
          (ord) =>
            ord.orderStatus !== 'cancelled' &&
            ord.items.some(
              (item) =>
                item.productId === project.productId ||
                item.productId === connectedProduct?.id ||
                item.productId === project.id ||
                item.productSlug === project.slug ||
                (connectedProduct && item.productSlug === connectedProduct.slug)
            )
        );

        if (relatedOrders.length === 0) {
          setHasPurchased(false);
          setProjectOrderStatus(null);
          return;
        }

        // 1. Verified or Paid order exists
        const verifiedOrder = relatedOrders.find(
          (ord) => ord.paymentStatus === 'verified' || ord.paymentStatus === 'paid'
        );

        if (verifiedOrder) {
          setHasPurchased(true);
          setProjectOrderStatus({
            isVerified: true,
            isVerificationPending: false,
            isRejected: false,
            isPendingPayment: false,
            orderId: verifiedOrder.id,
          });
          return;
        }

        // 2. Verification pending order exists
        const pendingVerificationOrder = relatedOrders.find(
          (ord) => ord.paymentStatus === 'verification_pending'
        );

        if (pendingVerificationOrder) {
          setHasPurchased(false);
          setProjectOrderStatus({
            isVerified: false,
            isVerificationPending: true,
            isRejected: false,
            isPendingPayment: false,
            orderId: pendingVerificationOrder.id,
          });
          return;
        }

        // 3. Rejected payment proof order exists
        const rejectedOrder = relatedOrders.find(
          (ord) => ord.paymentStatus === 'rejected'
        );

        if (rejectedOrder) {
          setHasPurchased(false);
          setProjectOrderStatus({
            isVerified: false,
            isVerificationPending: false,
            isRejected: true,
            isPendingPayment: false,
            orderId: rejectedOrder.id,
            rejectionReason: rejectedOrder.paymentRejectionReason,
          });
          return;
        }

        // 4. Pending payment order exists
        const pendingOrder = relatedOrders[0];
        setHasPurchased(false);
        setProjectOrderStatus({
          isVerified: false,
          isVerificationPending: false,
          isRejected: false,
          isPendingPayment: true,
          orderId: pendingOrder?.id,
        });
      } catch (e) {
        console.warn('Error verifying user project ownership:', e);
        setHasPurchased(false);
        setProjectOrderStatus(null);
      }
    };
    checkPurchase();
  }, [authLoading, currentUser, project, connectedProduct]);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleAddToCart = () => {
    if (!connectedProduct) return;
    const res = addToCart(connectedProduct, quantity);
    if (res.success) {
      setCartFeedback('Added to cart!');
      setTimeout(() => setCartFeedback(null), 3000);
    } else {
      setCartFeedback(res.message || 'Could not add to cart');
    }
  };

  const handleBuyNow = () => {
    if (!project) return;
    navigate(`/order-kit/${project.slug}`);
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6 skeleton-shimmer">
        <div className="h-6 w-32 bg-stone-200 rounded-lg" />
        <div className="h-10 w-2/3 bg-stone-200 rounded-lg" />
        <div className="h-64 bg-stone-200 rounded-xl" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          title="Project Kit not found"
          description="The requested project kit does not exist or is not currently published."
          actionText="Explore All Project Kits"
          onAction={() => navigate('/projects')}
        />
      </div>
    );
  }

  const difficultyVariant = {
    Beginner: 'emerald',
    Intermediate: 'blue',
    Advanced: 'amber',
  }[project.difficulty || 'Beginner'] as 'emerald' | 'blue' | 'amber';

  const allImages = Array.from(
    new Set(
      [project.coverImage, project.thumbnail, ...(project.gallery || []), ...(connectedProduct?.images || [])].filter(
        Boolean
      ) as string[]
    )
  );

  const price = connectedProduct?.price;
  const rawStock = connectedProduct?.stock !== undefined ? connectedProduct.stock : (project as any).stock;
  const hasStockInfo = rawStock !== undefined;
  const stockCount = hasStockInfo ? Number(rawStock) : null;
  const isOutOfStock = stockCount !== null && stockCount <= 0;
  const isCriticalStock = stockCount !== null && stockCount > 0 && stockCount <= 2;
  const isLowStock = stockCount !== null && stockCount > 0 && stockCount <= 5;
  const inStock = !isOutOfStock;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Top Header & Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/projects')}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-500 hover:text-emerald-700 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Projects
        </button>
        <div className="flex items-center gap-2">
          <WishlistButton
            type="project"
            id={project.id}
            itemTitle={project.title}
            variant="button"
            size="sm"
          />
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            {copiedLink ? 'Link Copied!' : 'Share Project'}
          </button>
        </div>
      </div>

      {/* OWNERSHIP & PAYMENT VERIFICATION STATUS BANNERS */}
      {projectOrderStatus?.isVerified && (
        <div className="bg-emerald-900 text-white rounded-xl p-6 shadow-md border border-emerald-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB]/80 flex items-center justify-center text-white shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                  Kit Unlocked
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span className="text-xs text-emerald-200 font-medium">Full Lab Access Granted</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
                You own this Complete Project Kit!
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/learn/${project.slug}`)}
            className="px-6 py-2.5 bg-emerald-400 text-stone-900 rounded-xl text-xs font-bold hover:bg-emerald-300 transition-colors shrink-0 cursor-pointer shadow-xs"
          >
            LEARN THIS PROJECT →
          </button>
        </div>
      )}

      {projectOrderStatus?.isVerificationPending && (
        <div className="bg-white text-[#0F172A] rounded-xl p-5 border border-[#E5E7EB] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F1F5F9] border border-[#E5E7EB] text-[#0F172A] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-[#334155]">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Payment Processing
              </span>
              <h3 className="text-sm sm:text-base font-bold text-[#0F172A] mt-0.5">
                Confirming payment for {project.title}
              </h3>
              <p className="text-xs text-[#334155] mt-0.5">
                5-Step Learn access unlocks automatically as soon as your payment is confirmed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(projectOrderStatus.orderId ? `/payment/confirmed/${projectOrderStatus.orderId}` : '/account/orders')}
            className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer"
          >
            Check Status
          </button>
        </div>
      )}

      {projectOrderStatus?.isRejected && (
        <div className="bg-white text-[#0F172A] rounded-xl p-5 border border-rose-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-rose-700">
                Payment Incomplete
              </span>
              <h3 className="text-sm sm:text-base font-bold text-[#0F172A] mt-0.5">
                Online Payment Needs Retry
              </h3>
              <p className="text-xs text-[#334155] mt-0.5">
                {projectOrderStatus.rejectionReason
                  ? `Reason: ${projectOrderStatus.rejectionReason}`
                  : 'Your previous payment attempt could not be confirmed. Retry via Instant UPI checkout.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(projectOrderStatus.orderId ? `/payment/${projectOrderStatus.orderId}` : '/account/orders')}
            className="px-6 py-2.5 bg-rose-800 text-white rounded-xl text-xs font-bold hover:bg-rose-900 transition-colors shrink-0 cursor-pointer shadow-sm"
          >
            RE-UPLOAD PAYMENT PROOF →
          </button>
        </div>
      )}

      {projectOrderStatus?.isPendingPayment && (
        <div className="bg-stone-100 text-stone-900 rounded-xl p-6 shadow-sm border border-stone-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-stone-200 text-stone-700 flex items-center justify-center shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-widest text-stone-600">
                  Payment Pending
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-stone-900 mt-0.5">
                Kit Ordered • Complete UPI Payment to Unlock Lab
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Please submit your UPI payment receipt to activate your complete step-by-step assembly guide.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(projectOrderStatus.orderId ? `/payment/${projectOrderStatus.orderId}` : '/account/orders')}
            className="px-6 py-2.5 bg-[#2563EB] text-white rounded-xl text-xs font-bold hover:bg-[#1D4ED8] transition-colors shrink-0 cursor-pointer shadow-sm"
          >
            PAY & UPLOAD PROOF →
          </button>
        </div>
      )}

      {/* MAIN PROJECT OVERVIEW & PURCHASE GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-start">
        {/* Left Column: Visual Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="w-full aspect-16/10 bg-stone-100 rounded-xl overflow-hidden border border-stone-200 relative shadow-xs">
            {selectedImage ? (
              <img
                src={selectedImage}
                alt={project.title}
                width={800}
                height={600}
                fetchPriority="high"
                decoding="sync"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-stone-900 text-stone-400 p-6 text-center">
                <span className="text-sm font-bold uppercase tracking-wider text-emerald-400">
                  CraftoLearn Project Kit
                </span>
              </div>
            )}
          </div>

          {allImages.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-2 custom-scrollbar">
              {allImages.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImage(img)}
                  className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    selectedImage === img
                      ? 'border-emerald-600 ring-2 ring-emerald-600/20'
                      : 'border-stone-200 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${project.title} — gallery image ${idx + 1}`}
                    width={80}
                    height={80}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Title, Metadata, Price & Purchase */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={difficultyVariant} size="sm">
                {project.difficulty}
              </Badge>
              {(project.estimatedBuildTime || project.estimatedTime) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-600 bg-stone-100 px-2.5 py-1 rounded-full">
                  <Clock className="w-3 h-3 text-stone-400" />
                  {project.estimatedBuildTime || project.estimatedTime}
                </span>
              )}
              {(project.targetAge || project.recommendedAge) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-600 bg-stone-100 px-2.5 py-1 rounded-full">
                  <Award className="w-3 h-3 text-stone-400" />
                  {project.targetAge || project.recommendedAge}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-display font-extrabold text-stone-900 tracking-tight leading-tight">
              {project.title}
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed font-normal">
              {project.shortDescription || project.description}
            </p>
          </div>

          {/* Pricing & Purchase Box */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-stone-400 block">
                  Complete Hardware Kit
                </span>
                {price !== undefined ? (
                  <span className="text-2xl sm:text-3xl font-extrabold text-stone-900">
                    ₹{price.toLocaleString('en-IN')}
                  </span>
                ) : (
                  <span className="text-lg font-bold text-emerald-700">Project Kit</span>
                )}
              </div>

              <div>
                {isOutOfStock ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold rounded-full">
                    <AlertCircle className="w-3.5 h-3.5" /> Out of Stock
                  </span>
                ) : isCriticalStock ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-red-600 to-rose-600 text-white text-xs font-extrabold rounded-full shadow-sm">
                    <Flame className="w-3.5 h-3.5 fill-yellow-300 text-yellow-300" />
                    Only {stockCount} Kits Left!
                  </span>
                ) : isLowStock ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-amber-500 to-orange-600 text-white text-xs font-extrabold rounded-full shadow-sm">
                    <Flame className="w-3.5 h-3.5 fill-white" />
                    {stockCount} Kits Left
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> In Stock & Ready to Ship
                  </span>
                )}
              </div>
            </div>

            {/* Urgency Progress Bar for Low Stock Project Kits */}
            {isOutOfStock ? (
              <div className="p-4 bg-stone-100 border border-stone-200 rounded-xl space-y-1 text-xs text-stone-700">
                <div className="font-bold flex items-center gap-1.5 text-stone-900">
                  <AlertCircle className="w-4 h-4 text-stone-500" />
                  Currently Out of Stock
                </div>
                <p className="text-stone-500">
                  This STEM project kit is sold out. New component batches are currently being prepped.
                </p>
              </div>
            ) : isLowStock ? (
              <div className="p-4 bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 border border-orange-200 rounded-xl space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex rounded-full h-2.5 w-2.5 bg-red-600 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-black uppercase tracking-wider text-rose-700 font-mono flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 fill-rose-600" />
                      {isCriticalStock ? 'CRITICAL KIT SCARCITY' : 'HIGH DEMAND PROJECT'}
                    </span>
                  </div>
                  <span className="text-xs font-extrabold font-mono text-orange-800 bg-orange-100/90 px-2 py-0.5 rounded-md">
                    {stockCount === 1 ? '1 kit left' : `Only ${stockCount} kits remaining`}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="w-full bg-stone-200/80 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        isCriticalStock
                          ? 'w-[94%] bg-gradient-to-r from-orange-500 via-rose-500 to-red-600'
                          : 'w-[80%] bg-gradient-to-r from-amber-500 to-orange-600'
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-stone-600 font-medium">
                    {isCriticalStock ? 'Almost sold out in this batch.' : 'High student & maker demand today.'} Order now to secure yours!
                  </p>
                </div>
              </div>
            ) : null}

            {/* Quantity Selector */}
            {connectedProduct && inStock && (
              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                <span className="text-xs font-bold text-stone-700">Quantity</span>
                <div className="flex items-center border border-stone-200 rounded-xl bg-stone-50">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    className="p-2 text-stone-600 hover:text-stone-900 disabled:opacity-30 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-4 text-xs font-bold text-stone-900">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(connectedProduct.stock, q + 1))}
                    disabled={quantity >= connectedProduct.stock}
                    className="p-2 text-stone-600 hover:text-stone-900 disabled:opacity-30 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Feedback message */}
            {cartFeedback && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center">
                {cartFeedback}
              </div>
            )}

            {/* Actions */}
            {connectedProduct ? (
              <div className="space-y-2.5 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={!inStock}
                    className="w-full py-3 border border-stone-300 text-stone-800 bg-white hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  >
                    <ShoppingBag className="w-4 h-4 text-stone-500" />
                    Add to Cart
                  </button>
                  <button
                    type="button"
                    onClick={handleBuyNow}
                    disabled={!inStock}
                    className="w-full py-3 bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                  >
                    Buy Now
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate(`/order-kit/${project.slug}`)}
                  className="w-full py-3.5 bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Order Project Hardware Kit
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-stone-100 space-y-2 text-[11px] text-stone-600 leading-relaxed">
              <p>
                ₹{BRAND.flatShippingFee} flat Pan-India shipping · Free on orders of ₹{BRAND.freeShippingThreshold} and above · Dispatch in {BRAND.dispatchTimeLabel} · Delivery in {BRAND.deliveryTimeLabel} · {BRAND.paymentMethodsLabel} (no COD) · {BRAND.returnWindowDays}-day DOA replacement.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-stone-500">
                {[
                  { label: 'Shipping Policy', path: '/shipping' },
                  { label: 'Returns', path: '/returns' },
                  { label: 'Privacy', path: '/privacy' },
                  { label: 'Terms', path: '/terms' },
                  { label: 'FAQ', path: '/faq' },
                ].map((link) => (
                  <a
                    key={link.path}
                    href={link.path}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(link.path);
                    }}
                    className="hover:text-[#2563EB] transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* HOW IT WORKS / DESCRIPTION */}
      {project.description && project.description !== project.shortDescription && (
        <section className="bg-white rounded-xl p-8 sm:p-10 border border-stone-200 shadow-xs space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-stone-900 tracking-tight flex items-center gap-2">
            <Wrench className="w-5 h-5 text-emerald-700" />
            How It Works
          </h2>
          <div className="prose prose-sm sm:prose-base max-w-none text-stone-700 leading-relaxed font-normal">
            <p className="whitespace-pre-wrap">{project.description}</p>
          </div>
        </section>
      )}

      {/* WHAT YOU'LL LEARN */}
      {project.learningObjectives && project.learningObjectives.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-stone-900 tracking-tight flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-700" />
            What You'll Learn
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {project.learningObjectives.map((obj, idx) => (
              <div key={idx} className="flex items-start gap-3 p-4 bg-white border border-stone-200 rounded-xl shadow-xs">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span className="text-sm text-stone-700 font-medium">{obj}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* REQUIRED HARDWARE / WHAT'S INCLUDED */}
      {project.requiredComponents && project.requiredComponents.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-stone-900 tracking-tight flex items-center gap-2">
            <Cpu className="w-5 h-5 text-emerald-700" />
            What's in the Box (Hardware Included)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {project.requiredComponents.map((comp, idx) => (
              <div key={idx} className="p-4 bg-white border border-stone-200 rounded-xl shadow-xs flex flex-col gap-1">
                <span className="text-sm font-bold text-stone-900">{comp.name}</span>
                <span className="text-xs text-stone-500 font-medium">Quantity: {comp.quantity || 1}</span>
                {comp.description && (
                  <span className="text-xs text-stone-600 mt-1">{comp.description}</span>
                )}
              </div>
            ))}
          </div>
          {project.safetyNotes && (
             <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
               <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
               <div>
                 <h4 className="text-sm font-bold text-amber-900">Safety Notes</h4>
                 <p className="text-xs text-amber-800 mt-1 whitespace-pre-wrap">{project.safetyNotes}</p>
               </div>
             </div>
          )}
        </section>
      )}

      {/* PROJECT SHOP HARDWARE INTEGRATION (Buy individual parts from Shop) */}
      <section>
        <ProjectShopParts project={project} navigate={navigate} />
      </section>

      {/* SMART BOM CUSTOMIZER (Exclude items you already own) */}
      {project.requiredComponents && project.requiredComponents.length > 0 && price !== undefined && (
        <section>
          <SmartBomCustomizer
            components={project.requiredComponents}
            basePrice={price}
            projectTitle={project.title}
          />
        </section>
      )}

      {/* SMART HARDWARE & COMPATIBILITY CHECKER */}
      <section>
        <SmartCompatibilityWidget
          projectTitle={project.title}
          projectDifficulty={project.difficulty}
        />
      </section>

      {/* CURRICULUM SYLLABUS & DIGITAL LAB OVERVIEW */}
      <section className="pt-6 border-t border-stone-200">
        <div className="bg-white border-2 border-stone-200 rounded-xl p-6 sm:p-10 shadow-xs relative overflow-hidden space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold mb-2">
                <GraduationCap className="w-3.5 h-3.5" />
                Digital Learning Lab
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight">
                Curriculum & Assembly Syllabus
              </h2>
              <p className="text-xs sm:text-sm text-stone-600 mt-1">
                The interactive digital lab unlocks upon hardware kit purchase, providing step-by-step guidance, code, and project certification.
              </p>
            </div>

            {hasPurchased ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" /> Lab Unlocked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-100 text-stone-600 rounded-full text-xs font-bold shrink-0">
                <Lock className="w-4 h-4 text-stone-500" /> Kit Purchase Required
              </span>
            )}
          </div>

          {/* 5-Step Learn Syllabus Outline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 01</span>
              <h4 className="text-sm font-bold text-stone-900">Kit Intro &amp; Safety</h4>
              <p className="text-xs text-stone-500">Build goals, overview, and handling safety checks.</p>
            </div>
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 02</span>
              <h4 className="text-sm font-bold text-stone-900">BOM &amp; Pin Checklist</h4>
              <p className="text-xs text-stone-500">Verify included hardware parts and pin layout.</p>
            </div>
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 03</span>
              <h4 className="text-sm font-bold text-stone-900">Tested Firmware Code</h4>
              <p className="text-xs text-stone-500">Code walkthrough, libraries, and upload steps.</p>
            </div>
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 04</span>
              <h4 className="text-sm font-bold text-stone-900">Wiring &amp; Live Testing</h4>
              <p className="text-xs text-stone-500">Connections, power rails, and troubleshooting.</p>
            </div>
            <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Step 05</span>
              <h4 className="text-sm font-bold text-stone-900">Verify &amp; Certificate</h4>
              <p className="text-xs text-stone-500">Submit your build to earn your verified certificate.</p>
            </div>
          </div>

          {/* Action based on purchase status */}
          {hasPurchased ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-center sm:text-left">
                <h4 className="text-sm font-bold text-emerald-900">Ready to build your kit?</h4>
                <p className="text-xs text-emerald-700">Access full wiring diagrams, code downloads, viva checkpoints, and submission.</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/learn/${project.slug}`)}
                className="px-6 py-3 bg-[#2563EB] text-white rounded-xl text-xs font-bold hover:bg-[#1D4ED8] transition-colors shrink-0 cursor-pointer shadow-xs"
              >
                OPEN 5-STEP LEARN →
              </button>
            </div>
          ) : (
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-6 text-center max-w-xl mx-auto space-y-3">
              <div className="w-10 h-10 rounded-xl bg-stone-200 text-stone-600 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-stone-900">Order Complete Kit to Access 5-Step Learn</h4>
              <p className="text-xs text-stone-600">
                The comprehensive learning guide with step-by-step video lessons, live code snippets, and physical build certification unlocks automatically with your order.
              </p>
              <div className="pt-2 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(`/order-kit/${project.slug}`)}
                  className="px-6 py-2.5 bg-[#2563EB] text-white rounded-xl text-xs font-bold hover:bg-[#1D4ED8] transition-colors cursor-pointer shadow-xs"
                >
                  Order Project Hardware Kit
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

