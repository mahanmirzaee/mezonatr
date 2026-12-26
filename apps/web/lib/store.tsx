'use client';

/**
 * Client store: cart, wishlist, compare list and auth session.
 * Everything persists in localStorage; nothing is sent anywhere except the
 * order/auth calls the customer explicitly submits.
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

export interface CartItem {
  variantId: string;
  slug: string;
  nameFa: string;
  brand: string;
  volumeMl: number;
  priceToman: number;
  imageUrl: string | null;
  stock: number;
  quantity: number;
}

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: string;
}

interface Session {
  accessToken: string;
  user: AuthUser;
}

interface Store {
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (product: Product, variantId: string, quantity?: number) => boolean;
  setQuantity: (variantId: string, quantity: number) => void;
  removeFromCart: (variantId: string) => void;
  clearCart: () => void;
  wishlist: Product[];
  toggleWishlist: (product: Product) => void;
  inWishlist: (slug: string) => boolean;
  compare: Product[];
  toggleCompare: (product: Product) => void;
  inCompare: (slug: string) => boolean;
  session: Session | null;
  login: (email: string, password: string) => Promise<string | null>;
  register: (email: string, password: string, name?: string) => Promise<string | null>;
  logout: () => void;
  ready: boolean;
}

const StoreContext = createContext<Store | null>(null);

const KEYS = {
  cart: 'mezonatr-cart',
  wishlist: 'mezonatr-wishlist',
  compare: 'mezonatr-compare',
  session: 'mezonatr-session',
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
  path: 'login' | 'register',
  body: Record<string, string>,
): Promise<{ session?: Session; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as
      | (Session & { message?: string | string[] })
      | null;
    if (!res.ok || !data?.accessToken) {
      const message = Array.isArray(data?.message)
        ? data.message.join('، ')
        : data?.message;
      return { error: message ?? 'ورود انجام نشد؛ دوباره تلاش کنید.' };
    }
    return { session: { accessToken: data.accessToken, user: data.user } };
  } catch {
    return { error: 'ارتباط با سرور برقرار نشد؛ اینترنت را بررسی و دوباره تلاش کنید.' };
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [compare, setCompare] = useState<Product[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setCart(read<CartItem[]>(KEYS.cart, []));
    setWishlist(read<Product[]>(KEYS.wishlist, []));
    setCompare(read<Product[]>(KEYS.compare, []));
    setSession(read<Session | null>(KEYS.session, null));
    setReady(true);
  }, []);

  useEffect(() => { if (ready) write(KEYS.cart, cart); }, [cart, ready]);
  useEffect(() => { if (ready) write(KEYS.wishlist, wishlist); }, [wishlist, ready]);
  useEffect(() => { if (ready) write(KEYS.compare, compare); }, [compare, ready]);
  useEffect(() => { if (ready) write(KEYS.session, session); }, [session, ready]);

  const addToCart = useCallback(
    (product: Product, variantId: string, quantity = 1): boolean => {
      const variant = product.variants.find((v) => v.id === variantId);
      // Unpriced («قیمت به‌زودی») or out-of-stock variants never enter the cart.
      if (!variant || variant.priceToman === null || variant.stock <= 0) return false;
      const priceToman = variant.priceToman;
      setCart((prev) => {
        const existing = prev.find((item) => item.variantId === variantId);
        if (existing) {
          return prev.map((item) =>
            item.variantId === variantId
              ? { ...item, quantity: Math.min(item.quantity + quantity, variant.stock) }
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
            imageUrl:
              variant.volumeMl === 50
                ? product.image50Url ?? product.imageUrl
                : variant.volumeMl === 100
                  ? product.image100Url ?? product.imageUrl
                  : product.imageUrl,
            stock: variant.stock,
            quantity: Math.min(quantity, variant.stock),
          },
        ];
      });
      return true;
    },
    [],
  );

  const setQuantity = useCallback((variantId: string, quantity: number) => {
    setCart((prev) =>
      quantity <= 0
        ? prev.filter((item) => item.variantId !== variantId)
        : prev.map((item) =>
            item.variantId === variantId
              ? { ...item, quantity: Math.min(quantity, Math.max(item.stock, 1)) }
              : item,
          ),
    );
  }, []);

  const removeFromCart = useCallback((variantId: string) => {
    setCart((prev) => prev.filter((item) => item.variantId !== variantId));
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

  const login = useCallback(async (email: string, password: string) => {
    const { session: next, error } = await authCall('login', { email, password });
    if (next) setSession(next);
    return error ?? null;
  }, []);

  const register = useCallback(
    async (email: string, password: string, name?: string) => {
      const body: Record<string, string> = { email, password };
      if (name?.trim()) body.name = name.trim();
      const { session: next, error } = await authCall('register', body);
      if (next) setSession(next);
      return error ?? null;
    },
    [],
  );

  const logout = useCallback(() => setSession(null), []);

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
      logout,
      ready,
    }),
    [
      cart, addToCart, setQuantity, removeFromCart, clearCart,
      wishlist, toggleWishlist, compare, toggleCompare,
      session, login, register, logout, ready,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
