'use client';

/**
 * Client store: cart, wishlist, compare list and auth session.
 * Cart/wishlist/compare persist in localStorage. The auth session does
 * NOT (review fix): it lives in an httpOnly cookie set by the API, so no
 * script on the page can read or steal the token. On load the session is
 * restored from the API's session endpoint; only the user profile is
 * kept in memory here.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { API_URL, type Product } from './api';

/** Pack chosen on the product page; a cart line is variant + pack. */
export type PackType = 'REGULAR' | 'GIFT';

export interface CartItem {
  variantId: string;
  slug: string;
  nameFa: string;
  brand: string;
  volumeMl: number;
  priceToman: number;
  imageUrl: string | null;
  quantity: number;
  packType: PackType;
}

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: string;
}

interface Session {
  user: AuthUser;
}

interface Store {
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (
    product: Product,
    variantId: string,
    quantity?: number,
    packType?: PackType,
  ) => boolean;
  setQuantity: (variantId: string, packType: PackType, quantity: number) => void;
  removeFromCart: (variantId: string, packType: PackType) => void;
  clearCart: () => void;
  wishlist: Product[];
  toggleWishlist: (product: Product) => void;
  inWishlist: (slug: string) => boolean;
  compare: Product[];
  toggleCompare: (product: Product) => void;
  inCompare: (slug: string) => boolean;
  session: Session | null;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<string | null>;
  resetPassword: (
    email: string,
    code: string,
    newPassword: string,
  ) => Promise<string | null>;
  register: (email: string, password: string, name?: string, rememberMe?: boolean) => Promise<string | null>;
  logout: () => void;
  ready: boolean;
}

const StoreContext = createContext<Store | null>(null);

const KEYS = {
  cart: 'mezonatr-cart',
  wishlist: 'mezonatr-wishlist',
  compare: 'mezonatr-compare',
} as const;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full/blocked: state still works for this visit
  }
}

async function authCall(
  path: 'login' | 'register' | 'reset-password',
  body: Record<string, string | boolean>,
): Promise<{ session?: Session; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/auth/${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as
      | { user?: AuthUser; message?: string | string[] }
      | null;
    if (!res.ok || !data?.user) {
      const message = Array.isArray(data?.message)
        ? data.message.join('، ')
        : data?.message;
      return { error: message ?? 'ورود انجام نشد؛ دوباره تلاش کنید.' };
    }
    return { session: { user: data.user } };
  } catch {
    return { error: 'ارتباط با سرور برقرار نشد؛ اینترنت را بررسی و دوباره تلاش کنید.' };
  }
}

/** Restore the session from the httpOnly cookie, if one is still valid. */
async function restoreSession(): Promise<Session | null> {
  try {
    const res = await fetch(`${API_URL}/auth/me`, { credentials: 'include' });
    if (!res.ok) return null;
    const user = (await res.json().catch(() => null)) as AuthUser | null;
    return user?.id ? { user } : null;
  } catch {
    return null;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [compare, setCompare] = useState<Product[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Carts saved before per-item packs have no packType: they were all
    // packed regular, so normalize them to REGULAR lines on load.
    setCart(
      read<CartItem[]>(KEYS.cart, []).map((item) => ({
        ...item,
        packType: item.packType ?? 'REGULAR',
      })),
    );
    setWishlist(read<Product[]>(KEYS.wishlist, []));
    setCompare(read<Product[]>(KEYS.compare, []));
    let cancelled = false;
    void restoreSession().then((restored) => {
      if (!cancelled) {
        setSession(restored);
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => { if (ready) write(KEYS.cart, cart); }, [cart, ready]);
  useEffect(() => { if (ready) write(KEYS.wishlist, wishlist); }, [wishlist, ready]);
  useEffect(() => { if (ready) write(KEYS.compare, compare); }, [compare, ready]);

  const addToCart = useCallback(
    (
      product: Product,
      variantId: string,
      quantity = 1,
      packType: PackType = 'REGULAR',
    ): boolean => {
      const variant = product.variants.find((v) => v.id === variantId);
      // Unpriced («قیمت به‌زودی») or out-of-stock variants never enter the cart.
      // Quantity caps at the per-line order limit (20); exact stock is
      // internal and re-checked by the server at checkout.
      if (!variant || variant.priceToman === null || !variant.inStock) return false;
      const priceToman = variant.priceToman;
      // A line is variant + pack: the same variant in the other pack is
      // a separate line, never merged into this one.
      const sameLine = (item: CartItem) =>
        item.variantId === variantId && item.packType === packType;
      setCart((prev) => {
        const existing = prev.find(sameLine);
        if (existing) {
          return prev.map((item) =>
            sameLine(item)
              ? { ...item, quantity: Math.min(item.quantity + quantity, 20) }
              : item,
          );
        }
        return [
          ...prev,
          {
            variantId,
            slug: product.slug,
            nameFa: product.nameFa,
            brand: product.brand,
            volumeMl: variant.volumeMl,
            priceToman,
            // One photo per product: cart always shows the main shot.
            imageUrl: product.imageUrl,
            quantity: Math.min(quantity, 20),
            packType,
          },
        ];
      });
      return true;
    },
    [],
  );

  const setQuantity = useCallback(
    (variantId: string, packType: PackType, quantity: number) => {
      const sameLine = (item: CartItem) =>
        item.variantId === variantId && item.packType === packType;
      setCart((prev) =>
        quantity <= 0
          ? prev.filter((item) => !sameLine(item))
          : prev.map((item) =>
              sameLine(item)
                ? { ...item, quantity: Math.min(quantity, 20) }
                : item,
            ),
      );
    },
    [],
  );

  const removeFromCart = useCallback((variantId: string, packType: PackType) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.variantId === variantId && item.packType === packType),
      ),
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback((product: Product) => {
    setWishlist((prev) =>
      prev.some((p) => p.slug === product.slug)
        ? prev.filter((p) => p.slug !== product.slug)
        : [...prev, product],
    );
  }, []);

  const toggleCompare = useCallback((product: Product) => {
    setCompare((prev) => {
      if (prev.some((p) => p.slug === product.slug)) {
        return prev.filter((p) => p.slug !== product.slug);
      }
      // Keep at most three columns so the table stays readable on phones.
      return [...prev.slice(-2), product];
    });
  }, []);

  const login = useCallback(async (email: string, password: string, rememberMe?: boolean) => {
    const { session: next, error } = await authCall('login', {
      email,
      password,
      rememberMe: rememberMe ?? false,
    });
    if (next) setSession(next);
    return error ?? null;
  }, []);

  const register = useCallback(
    async (email: string, password: string, name?: string, rememberMe?: boolean) => {
      const body: Record<string, string | boolean> = {
        email,
        password,
        rememberMe: rememberMe ?? false,
      };
      if (name?.trim()) body.name = name.trim();
      const { session: next, error } = await authCall('register', body);
      if (next) setSession(next);
      return error ?? null;
    },
    [],
  );

  const resetPassword = useCallback(
    async (email: string, code: string, newPassword: string) => {
      const { session: next, error } = await authCall('reset-password', {
        email,
        code,
        newPassword,
      });
      if (next) setSession(next);
      return error ?? null;
    },
    [],
  );

  const logout = useCallback(() => {
    setSession(null);
    // Clear the httpOnly cookie server-side; fire-and-forget.
    void fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    }).catch(() => undefined);
  }, []);

  const value = useMemo<Store>(
    () => ({
      cart,
      cartCount: cart.reduce((sum, item) => sum + item.quantity, 0),
      cartSubtotal: cart.reduce(
        (sum, item) => sum + item.priceToman * item.quantity,
        0,
      ),
      addToCart,
      setQuantity,
      removeFromCart,
      clearCart,
      wishlist,
      toggleWishlist,
      inWishlist: (slug) => wishlist.some((p) => p.slug === slug),
      compare,
      toggleCompare,
      inCompare: (slug) => compare.some((p) => p.slug === slug),
      session,
      login,
      register,
      resetPassword,
      logout,
      ready,
    }),
    [
      cart, addToCart, setQuantity, removeFromCart, clearCart,
      wishlist, toggleWishlist, compare, toggleCompare,
      session, login, register, resetPassword, logout, ready,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
