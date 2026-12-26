import React, { useEffect, useState } from 'react';
import { Product, Project } from '../types';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { useCart } from '../context/CartContext';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { WishlistButton } from '../components/common/WishlistButton';
import { UsedInProjects } from '../components/shop/UsedInProjects';
import {
  ShoppingBag,
  CheckCircle2,
  Clock,
  Award,
  Layers,
  ArrowLeft,
  BookOpen,
  QrCode,
  ShieldCheck,
  Truck,
  Check,
  Plus,
  Minus,
  MapPin,
  Loader2,
  Compass,
  Flame,
  Zap,
  AlertCircle
} from 'lucide-react';

interface ProductDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ slug, navigate }) => {
  const { addToCart } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProject, setRelatedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addedMessage, setAddedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Real PIN code & Location fetch state
  const [pincode, setPincode] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState<{
    success: boolean;
    locationName?: string;
    message: string;
  } | null>(null);

  const checkPincodeDetails = async (pin: string) => {
    const trimmed = pin.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setPincodeResult({
        success: false,
        message: 'Please enter a valid 6-digit PIN code.',
      });
      return;
    }

    setPincodeLoading(true);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${trimmed}`);
      const data = await res.json();
      if (data && data[0] && data[0].Status === 'Success' && data[0].PostOffice?.length > 0) {
        const po = data[0].PostOffice[0];
        setPincodeResult({
          success: true,
          locationName: `${po.Name}, ${po.District}, ${po.State}`,
          message: `Delivery available to ${po.Name}, ${po.District}, ${po.State} (PIN: ${trimmed}). Estimated delivery in 3–5 business days.`,
        });
      } else {
        setPincodeResult({
          success: false,
          message: `PIN code ${trimmed} is invalid or non-serviceable.`,
        });
      }
    } catch (err) {
      setPincodeResult({
        success: true,
        message: `Delivery available for PIN code ${trimmed}. Estimated delivery in 3–5 business days.`,
      });
    } finally {
      setPincodeLoading(false);
    }
  };

  const handleCheckPincode = (e: React.FormEvent) => {
    e.preventDefault();
    checkPincodeDetails(pincode);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setPincodeResult({
        success: false,
        message: 'Geolocation is not supported by your browser.',
      });
      return;
    }
    setPincodeLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
          );
          const data = await res.json();
          const code = data.postcode || '';
          const city = data.city || data.locality || data.principalSubdivision || '';
          if (code && /^\d{6}$/.test(code)) {
            setPincode(code);
            await checkPincodeDetails(code);
          } else if (city) {
            setPincodeResult({
              success: true,
              locationName: city,
              message: `Detected location near ${city}. Express delivery available within 3–5 days.`,
            });
          } else {
            setPincodeResult({
              success: false,
              message: 'Location detected. Please confirm your 6-digit PIN code.',
            });
          }
        } catch (err) {
          setPincodeResult({
            success: false,
            message: 'Could not fetch location automatically. Please enter your PIN code.',
          });
        } finally {
          setPincodeLoading(false);
        }
      },
      () => {
        setPincodeLoading(false);
        setPincodeResult({
          success: false,
          message: 'Location access denied. Please enter your 6-digit PIN code manually.',
        });
      }
    );
  };

  useEffect(() => {
    const loadProduct = async () => {
      try {
        setLoading(true);
        const prod = await productService.getProductBySlug(slug);
        setProduct(prod);

        if (prod?.projectId) {
          try {
            const proj = await projectService.getProjectById(prod.projectId);
            setRelatedProject(proj);
          } catch (e) {
            console.warn('Could not load related project:', e);
          }
        }
      } catch (err) {
        console.error('Error loading product:', err);
      } finally {
        setLoading(false);
      }
    };

    loadProduct();
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 animate-pulse">
        <div className="h-6 w-32 bg-ori-bg rounded-none" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 aspect-square bg-ori-bg border border-ori-border" />
          <div className="lg:col-span-5 space-y-6">
            <div className="h-10 w-3/4 bg-ori-bg border border-ori-border" />
            <div className="h-6 w-1/4 bg-ori-bg rounded-none" />
            <div className="h-32 bg-ori-bg border border-ori-border" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24">
        <EmptyState
          title="Product not found"
          description="The requested STEM kit does not exist or has not been published to the store yet."
          actionText="Back to STEM Store"
          onAction={() => navigate('/shop')}
        />
      </div>
    );
  }

  const allImages = product.images && product.images.length > 0
    ? product.images
    : product.thumbnail
    ? [product.thumbnail]
    : [];

  const currentImage = allImages[selectedImageIndex] || '';
  const hasDiscount = product.compareAtPrice && product.compareAtPrice > product.price;
  const isOutOfStock = product.stock <= 0;
  const isCriticalStock = product.stock > 0 && product.stock <= 2;
  const isLowStock = product.stock > 0 && product.stock <= 5;

  const handleAddToCart = () => {
    setErrorMessage(null);
    const res = addToCart(product, quantity);
    if (res.success) {
      setAddedMessage(`Added to cart`);
      setTimeout(() => setAddedMessage(null), 3000);
    } else {
      setErrorMessage(res.message || 'Could not add to cart.');
    }
  };

  const handleBuyNow = () => {
    const res = addToCart(product, quantity);
    if (res.success) {
      navigate('/checkout');
    } else {
      setErrorMessage(res.message || 'Could not proceed to checkout.');
    }
  };

  const discountPercent =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : 0;

  return (
    <div className="bg-[#F8FAFC] min-h-screen">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-28 md:pb-16">
      {/* Top Header & Breadcrumb */}
      <div className="flex items-center justify-between mb-6">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] hover:text-[#1D4ED8] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Store
        </button>

        <WishlistButton
          type="product"
          id={product.id}
          itemTitle={product.name}
          variant="button"
          size="sm"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-x-14 lg:gap-y-12 items-start">
        
        {/* Left Column Top: Media Gallery */}
        <div className="lg:col-span-7 lg:col-start-1 lg:row-start-1">
          
          {/* Media Gallery */}
          <div className="space-y-4">
            <div className="relative aspect-[4/3] w-full rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] overflow-hidden">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={product.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-8 text-center text-[#64748B]">
                  <span className="text-3xl font-extrabold text-[#0F172A]/20">CraftoLearn</span>
                  <span className="text-xs font-mono font-semibold text-[#64748B] mt-2 uppercase tracking-wider">
                    STEM Hardware Kit
                  </span>
                </div>
              )}

              {/* Compact Top-Left Badge */}
              <div className="absolute top-4 left-4 flex flex-wrap gap-2 items-start">
                {discountPercent > 0 && (
                  <span className="px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider bg-[#059669] text-white rounded-md">
                    SAVE {discountPercent}%
                  </span>
                )}
                {product.difficulty && (
                  <span className="px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider bg-[#0F172A]/90 text-white rounded-md">
                    {product.difficulty}
                  </span>
                )}
              </div>
            </div>

            {/* Thumbnail Strip */}
            {allImages.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar">
                {allImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    className={`relative w-20 h-20 rounded-xl overflow-hidden shrink-0 transition-all cursor-pointer bg-[#F1F5F9] ${
                      selectedImageIndex === idx
                        ? 'border-2 border-[#1D4ED8] shadow-xs'
                        : 'border border-[#E2E8F0] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} - view ${idx + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Left Column Bottom (placed below Buy Box on mobile): About & Specs */}
        <div className="lg:col-span-7 lg:col-start-1 lg:row-start-2 order-3 lg:order-none space-y-10">
          {/* About Section */}
          <div className="space-y-8">
            <div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mb-3">About this Kit</h3>
              <div className="text-sm sm:text-base text-[#334155] leading-relaxed whitespace-pre-line max-w-none">
                {product.description || product.shortDescription}
              </div>
            </div>

            {/* Learning Outcomes */}
            {product.learningOutcomes && product.learningOutcomes.length > 0 && (
              <div className="pt-8 border-t border-[#E2E8F0]">
                <h4 className="text-lg font-extrabold text-[#0F172A] flex items-center gap-2 mb-5">
                  <BookOpen className="w-5 h-5 text-[#1D4ED8]" />
                  What You Will Learn
                </h4>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {product.learningOutcomes.map((outcome, idx) => (
                    <li key={idx} className="flex items-start gap-3 bg-white p-4 border border-[#E2E8F0] rounded-xl">
                      <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                      <span className="text-sm text-[#334155] font-semibold">{outcome}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* What's Included */}
            <div className="pt-8 border-t border-[#E2E8F0]">
              <h4 className="text-lg font-extrabold text-[#0F172A] flex items-center gap-2 mb-5">
                <Layers className="w-5 h-5 text-[#1D4ED8]" />
                Included in the Box
              </h4>
              
              {product.includedItems && product.includedItems.length > 0 ? (
                <ul className="bg-white border border-[#E2E8F0] rounded-2xl px-4 divide-y divide-[#F1F5F9]">
                  {product.includedItems.map((item, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-sm text-[#334155] font-medium py-3">
                      <div className="w-2 h-2 rounded-full bg-[#059669] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="bg-white p-5 border border-[#E2E8F0] rounded-2xl text-sm text-[#334155] leading-relaxed">
                  Package contains a tested microcontroller board, assorted sensors, a breadboard, connecting wires, and physical assembly mounts ready for your lab project.
                </div>
              )}
            </div>

            {/* Compatible STEM Projects where this component is used */}
            <div className="pt-8 border-t border-[#E2E8F0]">
              <UsedInProjects product={product} navigate={navigate} />
            </div>
          </div>
        </div>

        {/* Right Column: Sticky Purchase Panel */}
        <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 order-2 lg:order-none">
          <div className="lg:sticky lg:top-24 space-y-6">
            
            {/* Title & Spec Pills */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-mono font-semibold uppercase tracking-wider text-[#64748B]">
                <span className="text-[#1D4ED8]">{product.categoryName || 'STEM Hardware'}</span>
                {product.sku && <span>SKU: {product.sku}</span>}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
                {product.name}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5">
                {product.difficulty && (
                  <span className="px-2.5 py-1 rounded-md bg-[#F1F5F9] text-[#334155] text-[11px] font-mono font-semibold">
                    {product.difficulty}
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-mono font-semibold">
                  Code + Wiring Guide
                </span>
                {!isOutOfStock && (
                  <span className="px-2.5 py-1 rounded-md bg-[#ECFDF5] text-[#059669] text-[11px] font-mono font-semibold">
                    In Stock
                  </span>
                )}
              </div>
              <p className="text-sm text-[#334155] leading-relaxed">
                {product.shortDescription}
              </p>
            </div>

            <div className="p-4 sm:p-5 bg-white border border-[#E2E8F0] rounded-2xl space-y-1.5">
              <div className="flex items-baseline flex-wrap gap-3">
                <span className="text-3xl sm:text-4xl font-mono font-extrabold text-[#0F172A] tabular-nums">
                  {product.currency || '₹'}{product.price.toLocaleString('en-IN')}
                </span>
                {hasDiscount && (
                  <span className="text-base font-mono font-semibold text-[#64748B] line-through tabular-nums">
                    {product.currency || '₹'}{product.compareAtPrice!.toLocaleString('en-IN')}
                  </span>
                )}
                {hasDiscount && (
                  <span className="px-2 py-0.5 bg-[#ECFDF5] text-[#059669] text-[11px] font-mono font-bold rounded-md tabular-nums">
                    {discountPercent}% OFF
                  </span>
                )}
              </div>
              <div className="text-xs text-[#64748B]">
                Inclusive of all components. <span className="text-[#059669] font-semibold">Extra Instant UPI Discount</span> applied at checkout.
              </div>
            </div>

            {/* Urgency & Scarcity Warning Hook for Human Conversion */}
            {isOutOfStock ? (
              <div className="p-4 bg-stone-100 border border-stone-200 rounded-xl space-y-1 text-xs text-stone-700">
                <div className="font-bold flex items-center gap-1.5 text-stone-900">
                  <AlertCircle className="w-4 h-4 text-stone-500" />
                  Currently Out of Stock
                </div>
                <p className="text-stone-500">
                  Our team is currently assembling and restocking the next batch. Check back soon!
                </p>
              </div>
            ) : isLowStock ? (
              <div className="p-4 bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 border border-orange-200 rounded-xl space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
                    </span>
                    <span className="text-xs font-black uppercase tracking-wider text-rose-700 font-mono flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 fill-rose-600" />
                      {isCriticalStock ? 'CRITICAL STOCK ALERT' : 'HIGH DEMAND WARNING'}
                    </span>
                  </div>
                  <span className="text-xs font-extrabold font-mono text-orange-800 bg-orange-100/90 px-2 py-0.5 rounded-md">
                    {product.stock === 1 ? '1 item left' : `Only ${product.stock} left in stock`}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="w-full bg-stone-200/80 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        isCriticalStock
                          ? 'w-[94%] bg-gradient-to-r from-orange-500 via-rose-500 to-red-600 animate-pulse'
                          : 'w-[82%] bg-gradient-to-r from-amber-500 to-orange-600'
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-stone-600 font-medium">
                    ⚡ {isCriticalStock ? 'Almost sold out in current warehouse batch.' : 'Orders are being processed rapidly.'} Claim yours before it sells out!
                  </p>
                </div>
              </div>
            ) : null}

            {/* Add to Cart Flow */}
            <div className="space-y-3">
              {isOutOfStock ? (
                <div className="w-full py-3.5 px-6 rounded-xl border border-stone-200 font-bold text-center bg-stone-100 text-stone-400">
                  Currently Out of Stock
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    {/* Quantity Selector */}
                    <div className="flex items-center border border-stone-200 bg-white rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        disabled={quantity <= 1}
                        className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center font-bold text-base text-stone-900">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                        disabled={quantity >= product.stock}
                        className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddToCart}
                      className="flex-1 py-3.5 px-6 rounded-xl font-bold text-sm bg-[#0F172A] text-white hover:bg-[#1E293B] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      Add to Cart
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleBuyNow}
                    className="w-full py-3.5 px-6 rounded-xl font-bold text-sm bg-[#EA580C] hover:bg-[#C2410C] text-white transition-colors text-center cursor-pointer shadow-[0_8px_20px_rgba(234,88,12,0.24)]"
                  >
                    Buy Now →
                  </button>
                </>
              )}

              {/* Status Messages */}
              {addedMessage && (
                <div className="p-3.5 rounded-xl bg-emerald-50 text-xs font-bold text-emerald-900 flex items-center justify-between border border-emerald-200">
                  <span className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    {addedMessage}
                  </span>
                  <button onClick={() => navigate('/cart')} className="underline">
                    View Cart
                  </button>
                </div>
              )}
              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-50 text-xs font-bold text-rose-900 border border-rose-200">
                  {errorMessage}
                </div>
              )}
            </div>

            {/* Real Working PIN Code & Location Checker */}
            <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                <span className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-emerald-600" />
                  Delivery & Availability Check
                </span>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={pincodeLoading}
                  className="text-[11px] text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1 cursor-pointer underline disabled:opacity-50"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Auto-Detect Location
                </button>
              </div>

              <form onSubmit={handleCheckPincode} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter 6-digit PIN code (e.g. 733125)"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  maxLength={6}
                  className="flex-1 px-3.5 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-mono font-medium text-[#0F172A] focus:outline-none focus:border-[#1D4ED8] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={pincodeLoading}
                  className="px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {pincodeLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Checking...
                    </>
                  ) : (
                    'Check'
                  )}
                </button>
              </form>

              {pincodeResult && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium flex items-start gap-2.5 animate-in fade-in ${
                    pincodeResult.success
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border border-rose-200 text-rose-900'
                  }`}
                >
                  {pincodeResult.success ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    {pincodeResult.locationName && (
                      <div className="font-extrabold text-[11px] text-emerald-800 uppercase tracking-wider">
                        📍 {pincodeResult.locationName}
                      </div>
                    )}
                    <p className="leading-relaxed">{pincodeResult.message}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Related Project Lab Box */}
            {relatedProject && (
              <div className="mt-6 p-5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10 text-[#1D4ED8]">
                  <QrCode className="w-20 h-20" />
                </div>
                <div className="relative z-10 space-y-2">
                  <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#1D4ED8]">
                    Interactive Lab Included
                  </h4>
                  <p className="text-base font-extrabold text-[#0F172A] pr-8">
                    {relatedProject.title}
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${relatedProject.slug}`)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F172A] text-white hover:bg-[#1E293B] transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      Preview Lab Guide
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 pt-5 border-t border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#059669]" />
                Ships in 24 hours
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
                Tested components
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>

    {/* Sticky Mobile Buy Bar (positioned cleanly above 60px mobile bottom nav) */}
    <div className="md:hidden fixed bottom-[60px] left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] px-4 h-[60px] flex items-center justify-between gap-4 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-mono font-extrabold text-[#0F172A] tabular-nums leading-none">
            {product.currency || '₹'}{product.price.toLocaleString('en-IN')}
          </span>
          {hasDiscount && (
            <span className="text-[11px] font-mono text-[#64748B] line-through tabular-nums">
              {product.currency || '₹'}{product.compareAtPrice!.toLocaleString('en-IN')}
            </span>
          )}
        </div>
        <span className="text-[10px] font-medium text-[#059669] block leading-tight mt-0.5">
          {isOutOfStock ? 'Out of stock' : 'Instant UPI Discount at checkout'}
        </span>
      </div>

      <button
        type="button"
        onClick={handleBuyNow}
        disabled={isOutOfStock}
        className="h-10 px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-[#CBD5E1] text-white text-xs font-bold inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isOutOfStock ? 'Sold Out' : 'Buy Now →'}
      </button>
    </div>
    </div>
  );
};
