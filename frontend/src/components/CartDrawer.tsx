import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatVnd } from '../utils/format';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function CartDrawer({ open, onClose }: CartDrawerProps) {
  const { cart, updateQuantity, removeItem } = useCart();
  const { showToast } = useToast();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleQty = async (productId: string, nextQty: number) => {
    try {
      if (nextQty <= 0) {
        await removeItem(productId);
      } else {
        await updateQuantity(productId, nextQty);
      }
    } catch {
      showToast('Không thể cập nhật số lượng (vượt quá tồn kho)', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-sky-950/25 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-sky-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-sky-100 bg-sky-50/60 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-sky-600" />
            <h2 className="text-base font-bold text-sky-950">
              Giỏ hàng nhanh ({cart?.totalItems ?? 0})
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng giỏ hàng nhanh"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-500 transition hover:bg-sky-100 hover:text-sky-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {!cart || cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="h-12 w-12 text-sky-200" />
              <p className="mt-3 text-sm font-semibold text-slate-700">Giỏ hàng đang trống</p>
              <p className="mt-1 text-xs text-slate-500">
                Chọn sản phẩm yêu thích để bắt đầu mua sắm nhé.
              </p>
            </div>
          ) : (
            cart.items.map((item) => (
              <div
                key={item.id}
                className="flex gap-3 rounded-2xl border border-sky-100 bg-sky-50/30 p-3"
              >
                <Link
                  to={`/products/${item.product.id}`}
                  onClick={onClose}
                  className="w-16 shrink-0 overflow-hidden rounded-xl"
                >
                  <ProductImage src={item.product.images[0]} alt={item.product.name} ratio="1/1" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/products/${item.product.id}`}
                    onClick={onClose}
                    className="line-clamp-1 text-sm font-semibold text-slate-900 hover:text-sky-600"
                  >
                    {item.product.name}
                  </Link>
                  <p className="mt-0.5 text-sm font-bold text-sky-700">
                    {formatVnd(item.unitPrice)}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-sky-200 bg-white">
                      <button
                        type="button"
                        aria-label={`Giảm số lượng ${item.product.name}`}
                        onClick={() => void handleQty(item.productId, item.quantity - 1)}
                        className="p-1 text-sky-700 hover:bg-sky-50"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-semibold text-slate-800">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Tăng số lượng ${item.product.name}`}
                        disabled={item.quantity >= item.product.stock}
                        onClick={() => void handleQty(item.productId, item.quantity + 1)}
                        className="p-1 text-sky-700 hover:bg-sky-50 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Xóa ${item.product.name} khỏi giỏ`}
                      onClick={() => void removeItem(item.productId)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Xóa"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart && cart.items.length > 0 && (
          <div className="border-t border-sky-100 bg-sky-50/40 p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Tạm tính</span>
              <span className="text-lg font-extrabold text-sky-900">
                {formatVnd(cart.totalAmount)}
              </span>
            </div>
            <Link
              to="/cart"
              onClick={onClose}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-600"
            >
              Xem giỏ hàng &amp; Thanh toán
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
