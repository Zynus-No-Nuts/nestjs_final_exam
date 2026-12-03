import {
  CheckCircle2,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  RefreshCcw,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ProductImage } from '../components/ProductImage';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import type { ApiEnvelope, Product, ReviewsPayload } from '../types';
import { formatDate, formatVnd } from '../utils/format';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isAdmin } = useAuth();
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [reviewsData, setReviewsData] = useState<ReviewsPayload | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'reviews' | 'desc'>('reviews');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Review Form
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const loadReviews = useCallback(async (productId: string) => {
    try {
      const res = await apiClient.get<ApiEnvelope<ReviewsPayload>>(
        `/products/${productId}/reviews`,
      );
      setReviewsData(res.data.data);
    } catch {
      setReviewsData(null);
    }
  }, []);

  useEffect(() => {
    if (!id) return;
    setProduct(null);
    setActiveImage(0);
    setQuantity(1);
    setError('');
    setLoading(true);
    apiClient
      .get<ApiEnvelope<Product>>(`/products/${id}`)
      .then((res) => {
        const p = res.data.data;
        setProduct(p);
        void loadReviews(p.id);
        if (p.categoryId) {
          apiClient
            .get<ApiEnvelope<Product[]>>('/products', {
              params: { categoryId: p.categoryId, limit: 4 },
            })
            .then((relRes) => setRelated(relRes.data.data.filter((item) => item.id !== p.id).slice(0, 3)))
            .catch(() => {});
        }
      })
      .catch((err) => setError(getApiErrorMessage(err, 'Không tìm thấy sản phẩm')))
      .finally(() => setLoading(false));
  }, [id, loadReviews]);

  const handleAdd = async (buyNow = false) => {
    if (!product) return;
    if (!user) {
      navigate('/login');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await addToCart(product.id, quantity);
      if (buyNow) {
        navigate('/cart');
        return;
      }
      showToast(`Đã thêm ${quantity} sản phẩm vào giỏ hàng!`);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể thêm vào giỏ hàng'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!user) {
      navigate('/login');
      return;
    }
    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      showToast('Vui lòng nhập nội dung đánh giá trước khi gửi', 'error');
      return;
    }
    setSavingReview(true);
    try {
      await apiClient.post(`/products/${product.id}/reviews`, {
        rating,
        comment: trimmedComment,
      });
      setComment('');
      showToast('Cảm ơn bạn đã gửi đánh giá!');
      await loadReviews(product.id);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể gửi đánh giá'), 'error');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!product) return;
    try {
      await apiClient.delete(`/reviews/${reviewId}`);
      showToast('Đã xóa đánh giá', 'info');
      await loadReviews(product.id);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể xóa đánh giá'), 'error');
    }
  };

  if (loading) {
    return <div className="h-96 animate-pulse rounded-3xl bg-white p-8" />;
  }

  if (!product) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
        {error || 'Sản phẩm không tồn tại'}
      </div>
    );
  }

  const images = product.images.length > 0 ? product.images : [''];
  const outOfStock = product.stock <= 0;
  const liked = isWishlisted(product.id);
  const summary = reviewsData?.summary;

  return (
    <div className="space-y-7">
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
        <Link to="/" className="hover:text-sky-600">
          Trang chủ
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        {product.category && (
          <>
            <Link to={`/?categoryId=${product.category.id}`} className="hover:text-sky-600">
              {product.category.name}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
          </>
        )}
        <span className="font-semibold text-sky-900">{product.name}</span>
      </nav>

      {/* Main Product Card */}
      <div className="grid grid-cols-1 gap-8 rounded-3xl border border-sky-100 bg-white p-6 shadow-2xs md:grid-cols-2 md:p-8">
        {/* Image Gallery + Lightbox Trigger */}
        <div className="space-y-3">
          <div className="relative">
            <ProductImage
              src={images[activeImage]}
              alt={product.name}
              ratio="4/3"
              className="rounded-2xl"
            />
            {images[activeImage] && (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white/90 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-xs backdrop-blur-xs hover:bg-white"
              >
                <ZoomIn className="h-3.5 w-3.5" /> Phóng to
              </button>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pt-1">
              {images.map((img, idx) => (
                <button
                  key={img + idx}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`w-20 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    activeImage === idx
                      ? 'border-sky-500 ring-2 ring-sky-400/25'
                      : 'border-sky-100 opacity-75 hover:opacity-100'
                  }`}
                >
                  <ProductImage src={img} alt={product.name} ratio="4/3" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="flex flex-col space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-sky-100/80 px-3 py-1 text-xs font-bold text-sky-800">
                {product.category?.name ?? 'Sản phẩm chính hãng'}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  outOfStock
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {outOfStock ? 'Tạm hết hàng' : `Còn hàng (${product.stock})`}
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (!user) {
                  navigate('/login');
                  return;
                }
                const added = await toggleWishlist(product.id);
                showToast(added ? 'Đã lưu vào Yêu thích' : 'Đã bỏ lưu Yêu thích', 'info');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                liked
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : 'border-sky-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-500'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
              {liked ? 'Đã lưu' : 'Lưu'}
            </button>
          </div>

          <div>
            <h1 className="text-2xl font-extrabold text-sky-950 sm:text-3xl">{product.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-bold text-amber-500">
                <Star className="h-4 w-4 fill-current" />
                {summary ? summary.averageRating.toFixed(1) : '0.0'}
              </span>
              <span>({summary?.totalReviews ?? 0} đánh giá)</span>
              <span>•</span>
              <span className="font-mono">SKU: {product.sku}</span>
            </div>
            <p className="mt-3 text-3xl font-extrabold text-sky-600">
              {formatVnd(product.price)}
            </p>
          </div>

          <p className="text-sm leading-relaxed text-slate-600">
            {product.description || 'Sản phẩm chính hãng chất lượng cao được phân phối bởi ShopNest.'}
          </p>

          {/* Quantity & Actions */}
          <div className="space-y-4 border-t border-sky-100 pt-4">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-slate-700">Số lượng:</span>
              <div className="inline-flex items-center rounded-xl border border-sky-200">
                <button
                  type="button"
                  disabled={outOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-sky-700 hover:bg-sky-50 disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-12 text-center text-sm font-semibold text-slate-900">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || quantity >= product.stock}
                  onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                  className="p-2.5 text-sky-700 hover:bg-sky-50 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                disabled={outOfStock || submitting}
                onClick={() => void handleAdd(false)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-sky-400 bg-sky-50/70 px-5 py-3 text-sm font-semibold text-sky-700 transition hover:bg-sky-100/70 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <ShoppingCart className="h-4 w-4" />
                Thêm vào giỏ
              </button>
              <button
                type="button"
                disabled={outOfStock || submitting}
                onClick={() => void handleAdd(true)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                Mua ngay
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-2xl bg-sky-50/70 p-4 text-xs font-medium text-sky-900 sm:grid-cols-3">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 shrink-0 text-sky-600" />
              <span>Giao nhanh toàn quốc</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-600" />
              <span>Chính hãng 100%</span>
            </div>
            <div className="flex items-center gap-2">
              <RefreshCcw className="h-4 w-4 shrink-0 text-sky-600" />
              <span>Đổi trả trong 7 ngày</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs: Reviews & Detailed Info */}
      <section className="rounded-3xl border border-sky-100 bg-white p-6 shadow-2xs">
        <div className="flex gap-6 border-b border-sky-100 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className={`pb-1 text-sm font-bold transition ${
              activeTab === 'reviews'
                ? 'border-b-2 border-sky-500 text-sky-700'
                : 'text-slate-500 hover:text-sky-700'
            }`}
          >
            Đánh giá khách hàng ({summary?.totalReviews ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('desc')}
            className={`pb-1 text-sm font-bold transition ${
              activeTab === 'desc'
                ? 'border-b-2 border-sky-500 text-sky-700'
                : 'text-slate-500 hover:text-sky-700'
            }`}
          >
            Mô tả &amp; Chính sách
          </button>
        </div>

        {activeTab === 'desc' ? (
          <div className="mt-5 space-y-3 text-sm leading-relaxed text-slate-600">
            <p>{product.description || 'Sản phẩm chính hãng được kiểm định chất lượng bởi ShopNest.'}</p>
            <p>Mã sản phẩm (SKU): <strong className="font-mono text-slate-900">{product.sku}</strong></p>
            <p>Bảo hành tiêu chuẩn 12 tháng chính hãng và hỗ trợ đổi trả trong vòng 7 ngày nếu có lỗi nhà sản xuất.</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-3">
            {/* Rating Breakdown + Write Review */}
            <div className="space-y-5">
              <div className="rounded-2xl bg-sky-50/70 p-5">
                <div className="flex items-end gap-3">
                  <span className="text-4xl font-extrabold text-sky-950">
                    {summary ? summary.averageRating.toFixed(1) : '0.0'}
                  </span>
                  <div className="pb-1">
                    <div className="flex text-amber-400">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${i < Math.round(summary?.averageRating ?? 0) ? 'fill-current' : ''}`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-slate-500">{summary?.totalReviews ?? 0} đánh giá</p>
                  </div>
                </div>

                <div className="mt-4 space-y-1.5">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = summary?.distribution?.[star] ?? 0;
                    const pct = summary && summary.totalReviews > 0 ? Math.round((count / summary.totalReviews) * 100) : 0;
                    return (
                      <div key={star} className="flex items-center gap-2 text-xs">
                        <span className="w-7 text-slate-600">{star} ★</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-sky-100">
                          <div className="h-full rounded-full bg-sky-400" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-8 text-right text-slate-500">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleReviewSubmit} className="space-y-3 rounded-2xl border border-sky-100 p-4">
                <h3 className="text-sm font-bold text-sky-950">Viết đánh giá của bạn</h3>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      className="p-0.5 text-amber-400 transition hover:scale-110"
                    >
                      <Star className={`h-6 w-6 ${s <= rating ? 'fill-current' : ''}`} />
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Chia sẻ cảm nhận của bạn về sản phẩm..."
                  className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingReview}
                  className="w-full rounded-xl bg-sky-500 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
                >
                  {savingReview ? 'Đang gửi...' : user ? 'Gửi đánh giá' : 'Đăng nhập để đánh giá'}
                </button>
              </form>
            </div>

            {/* Reviews List */}
            <div className="space-y-3 lg:col-span-2">
              {!reviewsData || reviewsData.items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sky-200 p-10 text-center text-sm text-slate-500">
                  Chưa có đánh giá nào cho sản phẩm này. Hãy là người đầu tiên đánh giá nhé!
                </div>
              ) : (
                reviewsData.items.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-sky-100 bg-sky-50/30 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <UserAvatar
                          src={rev.user.avatarUrl}
                          name={rev.user.fullName}
                          size="md"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-sky-950">{rev.user.fullName}</span>
                            {rev.isVerified && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> Đã mua hàng
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="flex text-amber-400">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`h-3.5 w-3.5 ${i < rev.rating ? 'fill-current' : ''}`}
                                />
                              ))}
                            </div>
                            <span className="text-xs text-slate-400">{formatDate(rev.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                      {(isAdmin || user?.id === rev.userId) && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteReview(rev.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Xóa đánh giá"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {rev.comment && (
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{rev.comment}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-extrabold text-sky-950">Sản phẩm cùng danh mục</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            {related.map((item) => (
              <Link
                key={item.id}
                to={`/products/${item.id}`}
                className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <ProductImage src={item.images[0]} alt={item.name} ratio="4/3" hoverZoom />
                <div className="p-4">
                  <h3 className="line-clamp-1 text-sm font-bold text-slate-900">{item.name}</h3>
                  <p className="mt-1 text-base font-extrabold text-sky-600">
                    {formatVnd(item.price)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-5 right-5 rounded-full bg-white/90 p-2 text-slate-800 hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={images[activeImage]}
            alt={product.name}
            className="max-h-[85vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
