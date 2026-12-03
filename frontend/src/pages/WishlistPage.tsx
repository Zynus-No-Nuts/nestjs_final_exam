import { Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductImage } from '../components/ProductImage';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { formatVnd } from '../utils/format';

export function WishlistPage() {
  const { items, loading, toggleWishlist } = useWishlist();
  const { addToCart } = useCart();
  const { showToast } = useToast();

  if (loading) {
    return <div className="h-64 animate-pulse rounded-3xl bg-white" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-sky-950">Sản phẩm yêu thích</h1>
          <p className="mt-1 text-sm text-slate-500">
            Bạn đang lưu <strong>{items.length}</strong> sản phẩm để mua sau.
          </p>
        </div>
        <Link
          to="/"
          className="rounded-xl border border-sky-200 bg-white px-4 py-2 text-sm font-semibold text-sky-700 hover:bg-sky-50"
        >
          Khám phá thêm
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="mx-auto max-w-lg rounded-3xl border border-dashed border-sky-200 bg-white p-12 text-center">
          <Heart className="mx-auto h-12 w-12 text-sky-200" />
          <h2 className="mt-4 text-lg font-bold text-sky-950">Chưa có sản phẩm yêu thích</h2>
          <p className="mt-1 text-sm text-slate-500">
            Nhấn biểu tượng trái tim trên bất kỳ sản phẩm nào để lưu lại nhé!
          </p>
          <Link
            to="/"
            className="mt-5 inline-block rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-600"
          >
            Xem sản phẩm ngay
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ id, product }) => (
            <article
              key={id}
              className="flex flex-col overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xs"
            >
              <Link to={`/products/${product.id}`} className="block">
                <ProductImage src={product.images[0]} alt={product.name} ratio="4/3" hoverZoom />
              </Link>
              <div className="flex flex-1 flex-col p-4">
                <Link
                  to={`/products/${product.id}`}
                  className="line-clamp-2 text-base font-bold text-slate-900 hover:text-sky-600"
                >
                  {product.name}
                </Link>
                <p className="mt-2 text-lg font-extrabold text-sky-700">
                  {formatVnd(product.price)}
                </p>
                <div className="mt-4 flex items-center gap-2 border-t border-sky-50 pt-3">
                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={async () => {
                      await addToCart(product.id, 1);
                      showToast(`Đã thêm "${product.name}" vào giỏ hàng`);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Thêm vào giỏ
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleWishlist(product.id);
                      showToast('Đã xóa khỏi danh sách yêu thích', 'info');
                    }}
                    className="rounded-xl border border-rose-200 p-2 text-rose-500 hover:bg-rose-50"
                    title="Bỏ yêu thích"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
