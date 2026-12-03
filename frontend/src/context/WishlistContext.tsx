import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiClient } from '../api/client';
import type { ApiEnvelope, WishlistEntry } from '../types';
import { useAuth } from './AuthContext';

interface WishlistContextValue {
  items: WishlistEntry[];
  loading: boolean;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => Promise<boolean>;
  refreshWishlist: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<WishlistEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshWishlist = useCallback(async () => {
    if (!user) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.get<ApiEnvelope<WishlistEntry[]>>('/wishlist');
      setItems(res.data.data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshWishlist();
  }, [refreshWishlist]);

  const isWishlisted = useCallback(
    (productId: string) => items.some((it) => it.productId === productId),
    [items],
  );

  const toggleWishlist = useCallback(
    async (productId: string): Promise<boolean> => {
      const res = await apiClient.post<ApiEnvelope<{ wishlisted: boolean }>>(
        `/wishlist/${productId}/toggle`,
      );
      await refreshWishlist();
      return res.data.data.wishlisted;
    },
    [refreshWishlist],
  );

  return (
    <WishlistContext.Provider
      value={{ items, loading, isWishlisted, toggleWishlist, refreshWishlist }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
