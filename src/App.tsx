import React, { useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { Language, translations } from './i18n';
import {
  User, Order, VegetableItem,
  getStoredUsers, saveUsers, getStoredOrders, saveOrders,
  products as allProducts, defaultUsers,
  generateOrderId, formatDate, getTodayStr, getItemCategory,
  fetchUsers, fetchOrders, saveOrderDB, updateOrderDB, saveUserDB, deleteUserDB, isDbOnline,
  isOrderWindowOpen, getOrderWindowMessage, formatTime12h,
  requestPasswordReset, resetPasswordWithCode,
  subscribeOrders, subscribeUsers,
  ShopSettings, getStoredShopSettingsLocal, fetchShopSettings, subscribeShopSettings,
  getStoredProductsLocal, fetchProducts, subscribeProducts, getMarathiUnit, COMMON_UNITS,
  OrderStatusAlert
} from './store';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  firebaseSignOut,
  onAuthStateChanged,
} from './firebase';
import {
  Menu, X, Home, ShoppingCart, ChevronRight, Plus, Minus, Trash2,
  LogOut, Check, XCircle, Calendar, IndianRupee, Package,
  Users, TrendingUp, Clock, CheckCircle, AlertCircle,
  Globe, ShoppingBag, Search, Download,
  FileText, ChevronDown, ArrowRight, Sparkles, BarChart3,
  Filter, CircleDollarSign, BadgeCheck, Phone, UserCog, KeyRound, Eye, EyeOff,
  ClipboardList, ShieldCheck, Mail, Lock, UserPlus, Edit3,
  Building2, MessageCircle, Share2, Smartphone,
  Store, PackageCheck, QrCode, Bell
} from 'lucide-react';
import { generatePdfReport, generateExcelReport, downloadElementAsPdf, type ExportColumn, type ExportRow } from './export-utils';
import MarathiInvoiceModal, { getWhatsAppBillText } from './components/MarathiInvoiceModal';
import { useAndroidInstall, AndroidShortcutModal, AndroidShortcutBanner } from './components/AndroidShortcutModal';
import ShopSettingsAdmin from './components/ShopSettingsAdmin';

type CartRow = { item: VegetableItem; quantity: number };

function playNotificationChime(type: 'approved' | 'rejected') {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'approved') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.2); // G5
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now); // A4
      osc.frequency.setValueAtTime(329.63, now + 0.15); // E4
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  } catch {
    /* Audio restrictions or unsupported environment */
  }
}

/* ================================================================
   ROOT APP
   ================================================================ */
export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const l = localStorage.getItem('vmp_lang');
      if (l === 'mr' || l === 'hi' || l === 'en') return l;
    } catch { /* ignore */ }
    return 'mr';
  });
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const s = localStorage.getItem('vmp_currentUser');
      return s ? JSON.parse(s) : null;
    } catch {
      return null;
    }
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [users, setUsers] = useState<User[]>(() => {
    try { return getStoredUsers(); } catch { return defaultUsers; }
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    try { return getStoredOrders(); } catch { return []; }
  });
  const [shopSettings, setShopSettings] = useState<ShopSettings>(() => {
    try { return getStoredShopSettingsLocal(); } catch { return { ...getStoredShopSettingsLocal() }; }
  });
  const [productsCatalog, setProductsCatalog] = useState<VegetableItem[]>(() => {
    try { return getStoredProductsLocal(); } catch { return allProducts; }
  });
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState<Order | null>(null);
  const { isInstallable, isInstalled, isAndroid, triggerInstall } = useAndroidInstall();
  const [showShortcutModal, setShowShortcutModal] = useState(false);

  // User order status alerts (when pending orders are approved or rejected)
  const [statusAlerts, setStatusAlerts] = useState<OrderStatusAlert[]>(() => {
    try {
      const s = localStorage.getItem('vmp_currentUser');
      const u = s ? JSON.parse(s) : null;
      if (u?.id) {
        const raw = localStorage.getItem(`vmp_pending_alerts_${u.id}`);
        return raw ? JSON.parse(raw) : [];
      }
    } catch { /* ignore */ }
    return [];
  });
  const lastKnownStatusesRef = React.useRef<Record<string, string>>({});
  const isFirstSyncRef = React.useRef(true);

  const t = useCallback((key: string) => translations[lang][key] || key, [lang]);

  const openInvoice = (o: Order) => setActiveInvoiceOrder(o);
  const openWhatsApp = (o: Order) => {
    const cust = users.find(u => u.id === o.userId) || (currentUser?.id === o.userId ? currentUser : undefined);
    const text = getWhatsAppBillText(o, cust, 'standard', shopSettings, productsCatalog, orders);
    const phone = (o.userPhone || cust?.phone || '').replace(/[^0-9]/g, '');
    const url = phone.length === 10
      ? `https://api.whatsapp.com/send?phone=91${phone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Load from Firestore and sync securely based on currentUser
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const isAdmin = currentUser?.role === 'admin';
        const isStaff = currentUser?.role === 'staff';
        const canSeeAll = isAdmin || isStaff;

        // CRITICAL: Always fetch users, shopSettings & products from Firestore so all devices stay up-to-date
        const [dbUsers, dbOrders, dbShopSettings, dbProducts] = await Promise.all([
          fetchUsers(),
          currentUser ? fetchOrders(currentUser.id, canSeeAll) : Promise.resolve([]),
          fetchShopSettings(),
          fetchProducts()
        ]);
        if (cancelled) return;

        if (dbUsers && dbUsers.length > 0) {
          setUsers(dbUsers);
          saveUsers(dbUsers);
        }
        if (dbOrders && dbOrders.length > 0) {
          setOrders(dbOrders);
          saveOrders(dbOrders);
        }
        if (dbShopSettings) {
          setShopSettings(dbShopSettings);
        }
        if (dbProducts && dbProducts.length > 0) {
          setProductsCatalog(dbProducts);
        }
      } catch { /* silent fallback */ }
    })();

    // Real-time Firestore Listeners (Secured per authenticated session)
    const unsubOrders = currentUser ? subscribeOrders((updatedOrders) => {
      if (updatedOrders.length > 0) setOrders(updatedOrders);
    }, currentUser.id, currentUser.role === 'admin' || currentUser.role === 'staff') : () => {};

    const unsubUsers = (currentUser?.role === 'admin') ? subscribeUsers((updatedUsers) => {
      if (updatedUsers.length > 0) setUsers(updatedUsers);
    }, true) : () => {};

    const unsubShop = subscribeShopSettings((updatedSettings) => {
      if (updatedSettings) setShopSettings(updatedSettings);
    });

    const unsubProds = subscribeProducts((updatedProds) => {
      if (updatedProds && updatedProds.length > 0) setProductsCatalog(updatedProds);
    });

    return () => {
      cancelled = true;
      unsubOrders();
      unsubUsers();
      unsubShop();
      unsubProds();
    };
  }, [currentUser]);

  // Firebase Auth State Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const emailLower = fbUser.email?.toLowerCase() || '';
        const isAppAdmin = emailLower === 'veer.aiinsight@gmail.com' || emailLower.startsWith('admin');
        const matched = users.find(u =>
          (u.email && u.email.toLowerCase() === emailLower) ||
          u.id === fbUser.uid
        );

        if (matched) {
          if (isAppAdmin && matched.role !== 'admin') {
            const updatedAdmin = { ...matched, role: 'admin' as const };
            await saveUserDB(updatedAdmin);
            setCurrentUser(updatedAdmin);
          } else {
            setCurrentUser(matched);
          }
        } else {
          const newUser: User = {
            id: fbUser.uid,
            username: fbUser.email?.split('@')[0] || `user_${fbUser.uid.slice(0, 6)}`,
            name: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
            email: fbUser.email || '',
            phone: fbUser.phoneNumber || '',
            role: isAppAdmin ? 'admin' : 'user',
            status: 'active',
            hotelName: isAppAdmin ? 'वैभव फ्रुट & व्हेजीटेबल सप्लायर (मुख्य कार्यालय)' : 'Hotel Customer',
            createdAt: Date.now()
          };
          await saveUserDB(newUser);
          setUsers(prev => [...prev.filter(u => u.id !== newUser.id), newUser]);
          setCurrentUser(newUser);
        }
      }
    });
    return () => unsubscribe();
  }, [users]);

  useEffect(() => { localStorage.setItem('vmp_lang', lang); }, [lang]);
  useEffect(() => {
    if (currentUser) localStorage.setItem('vmp_currentUser', JSON.stringify(currentUser));
    else localStorage.removeItem('vmp_currentUser');
  }, [currentUser]);

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success', duration = 3500) => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), duration);
  };

  const dismissStatusAlert = useCallback((orderId: string) => {
    setStatusAlerts(prev => {
      const upd = prev.filter(a => a.orderId !== orderId);
      if (currentUser) {
        try {
          localStorage.setItem(`vmp_pending_alerts_${currentUser.id}`, JSON.stringify(upd));
        } catch { /* ignore */ }
      }
      return upd;
    });
  }, [currentUser]);

  const clearAllStatusAlerts = useCallback(() => {
    setStatusAlerts([]);
    if (currentUser) {
      try {
        localStorage.removeItem(`vmp_pending_alerts_${currentUser.id}`);
      } catch { /* ignore */ }
    }
  }, [currentUser]);

  // Synchronize alerts and watch for transitions from 'pending' to 'approved' or 'rejected'
  useEffect(() => {
    if (!currentUser || currentUser.role === 'admin') return;

    const storageKey = `vmp_seen_order_statuses_${currentUser.id}`;
    let storedStatuses: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) storedStatuses = JSON.parse(raw);
    } catch { /* ignore */ }

    const myOrders = orders.filter(o => o.userId === currentUser.id);

    // Initial load: populate status map without falsely firing alerts for historic orders
    if (Object.keys(storedStatuses).length === 0 && isFirstSyncRef.current) {
      const initialMap: Record<string, string> = {};
      for (const o of myOrders) {
        initialMap[o.id] = o.status;
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(initialMap));
      } catch { /* ignore */ }
      lastKnownStatusesRef.current = initialMap;
      isFirstSyncRef.current = false;
      return;
    }

    isFirstSyncRef.current = false;
    const newAlerts: OrderStatusAlert[] = [];
    const updatedMap = { ...storedStatuses, ...lastKnownStatusesRef.current };

    for (const o of myOrders) {
      const prevStatus = updatedMap[o.id];
      // Trigger whenever an order transitions from 'pending' to 'approved' or 'rejected'
      if (prevStatus === 'pending' && (o.status === 'approved' || o.status === 'rejected')) {
        newAlerts.push({
          orderId: o.id,
          previousStatus: 'pending',
          newStatus: o.status,
          totalAmount: o.totalAmount,
          date: o.date,
          order: o,
          timestamp: Date.now(),
        });

        const isApproved = o.status === 'approved';
        const toastMsg = isApproved
          ? (lang === 'mr'
              ? `🎉 अभिनंदन! तुमची ऑर्डर #${o.id} ॲडमिनने मंजूर केली आहे! (रक्कम: ₹${o.totalAmount})`
              : lang === 'hi'
              ? `🎉 बधाई! आपका ऑर्डर #${o.id} एडमिन द्वारा स्वीकृत कर दिया गया है! (राशि: ₹${o.totalAmount})`
              : `🎉 Order #${o.id} has been approved by admin! (Amount: ₹${o.totalAmount})`)
          : (lang === 'mr'
              ? `⚠️ तुमची ऑर्डर #${o.id} ॲडमिनने नाकारली आहे.`
              : lang === 'hi'
              ? `⚠️ आपका ऑर्डर #${o.id} एडमिन द्वारा अस्वीकृत किया गया है।`
              : `⚠️ Order #${o.id} was rejected by admin.`);

        showToast(toastMsg, isApproved ? 'success' : 'error', 4500);
        playNotificationChime(o.status);
      }
      updatedMap[o.id] = o.status;
    }

    if (newAlerts.length > 0) {
      setStatusAlerts(prev => {
        const newIds = new Set(newAlerts.map(a => a.orderId));
        const filtered = prev.filter(a => !newIds.has(a.orderId));
        const merged = [...newAlerts, ...filtered];
        try {
          localStorage.setItem(`vmp_pending_alerts_${currentUser.id}`, JSON.stringify(merged));
        } catch { /* ignore */ }
        return merged;
      });
    }

    lastKnownStatusesRef.current = updatedMap;
    try {
      localStorage.setItem(storageKey, JSON.stringify(updatedMap));
    } catch { /* ignore */ }
  }, [orders, currentUser, lang]);

  const handleLogin = async (username: string, password: string) => {
    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password.trim();

    // 0. Guaranteed primary Admin login fallback (works on any device/network)
    if ((cleanUser === 'admin' || cleanUser === 'veer.aiinsight@gmail.com') && (cleanPass === 'admin123' || cleanPass === 'admin')) {
      const adminAcc = users.find(u => u.username.toLowerCase() === 'admin' || u.role === 'admin') || defaultUsers[0];
      const activeAdmin = { ...adminAcc, role: 'admin' as const, status: 'active' as const, email: '' };
      setCurrentUser(activeAdmin);
      setActiveTab('dashboard');
      setSidebarOpen(false);
      showToast(lang === 'mr' ? 'ॲडमिन म्हणून लॉगिन झाले!' : lang === 'hi' ? 'एडमिन के रूप में लॉगिन हुआ!' : 'Logged in as Admin successfully!', 'success');
      return;
    }

    // 1. If username is an email address, try Firebase Auth first
    if (cleanUser.includes('@')) {
      try {
        const res = await signInWithEmailAndPassword(auth, cleanUser, password);
        if (res.user) {
          showToast(lang === 'mr' ? 'लॉगिन यशस्वी झाले!' : lang === 'hi' ? 'लॉगिन सफल रहा!' : 'Login successful!', 'success');
          return;
        }
      } catch (err: any) {
        console.warn('Firebase email auth login failed, checking stored profiles:', err?.message);
      }
    }

    // 2. Check in currently loaded user accounts
    let user = users.find(u => {
      const matchUser = u.username.toLowerCase() === cleanUser || (u.email && u.email.toLowerCase() === cleanUser);
      if (!matchUser) return false;
      if (u.password) return u.password === cleanPass;
      if (u.role === 'admin' || cleanUser === 'admin') return cleanPass === 'admin123' || cleanPass === 'admin';
      return false;
    });

    // 3. If not found in memory state, fetch fresh users from Firestore in case created from another device
    if (!user) {
      try {
        const freshUsers = await fetchUsers();
        if (freshUsers && freshUsers.length > 0) {
          setUsers(freshUsers);
          user = freshUsers.find(u => {
            const matchUser = u.username.toLowerCase() === cleanUser || (u.email && u.email.toLowerCase() === cleanUser);
            if (!matchUser) return false;
            if (u.password) return u.password === cleanPass;
            if (u.role === 'admin' || cleanUser === 'admin') return cleanPass === 'admin123' || cleanPass === 'admin';
            return false;
          });
        }
      } catch (err) {
        console.warn('Fresh fetchUsers during login failed:', err);
      }
    }

    if (user) {
      if (user.status === 'inactive') {
        showToast(
          lang === 'mr'
            ? '⚠️ हे खाते निष्क्रिय केले आहे. कृपया ॲडमिनशी संपर्क साधा.'
            : lang === 'hi'
            ? '⚠️ यह खाता निष्क्रिय है। कृपया व्यवस्थापक से संपर्क करें।'
            : '⚠️ This account is inactive. Please contact admin.',
          'error'
        );
        return;
      }

      if (user.email && user.password) {
        signInWithEmailAndPassword(auth, user.email, user.password).catch(() => {});
      }
      setCurrentUser(user);
      setActiveTab('dashboard');
      setSidebarOpen(false);
      showToast(lang === 'mr' ? 'लॉगिन यशस्वी झाले!' : lang === 'hi' ? 'लॉगिन सफल रहा!' : 'Login successful!', 'success');
    } else {
      showToast(t('invalidCredentials'), 'error');
    }
  };

  const handleLogout = async () => {
    try {
      await firebaseSignOut(auth);
    } catch { /* ignore */ }
    setCurrentUser(null); setActiveTab('dashboard');
    setCart([]); setSidebarOpen(false); setShowLogoutConfirm(false);
    setStatusAlerts([]);
    lastKnownStatusesRef.current = {};
    isFirstSyncRef.current = true;
  };

  const addToCart = (item: VegetableItem, qty?: number) => {
    const amount = qty ?? 1;
    if (amount <= 0) return;
    setCart(prev => {
      const ex = prev.find(c => c.item.id === item.id);
      if (ex) return prev.map(c => c.item.id === item.id ? { ...c, quantity: amount } : c);
      return [...prev, { item, quantity: amount }];
    });
    showToast(`${item.emoji} ${item.name[lang]} — ${amount} ${item.unit}`, 'info');
  };

  const updateCartQty = (id: string, d: number) => {
    setCart(prev => prev.map(c => c.item.id === id ? { ...c, quantity: Math.max(0.5, c.quantity + d) } : c).filter(c => c.quantity > 0));
  };
  const removeFromCart = (id: string) => setCart(prev => prev.filter(c => c.item.id !== id));
  const setCartQty = (id: string, qty: number) => {
    if (qty <= 0) { removeFromCart(id); return; }
    setCart(prev => prev.map(c => c.item.id === id ? { ...c, quantity: qty } : c));
  };

  const placeOrder = () => {
    if (!currentUser || !cart.length) return;
    if (!isOrderWindowOpen(shopSettings)) {
      showToast(getOrderWindowMessage(lang as Language, shopSettings), 'error');
      return;
    }
    const newItems = cart.map(c => ({
      itemId: c.item.id,
      name: c.item.name,
      quantity: c.quantity,
      price: c.item.price,
      unit: c.item.unit || 'kg',
      category: c.item.category,
      total: Math.round(c.quantity * c.item.price * 100) / 100
    }));
    const now = Date.now();
    const twoHours = 2 * 60 * 60 * 1000;
    const existingOrder = orders.find(o =>
      o.userId === currentUser.id && o.date === getTodayStr() && o.status === 'pending' && (now - o.createdAt) < twoHours
    );
    if (existingOrder) {
      const mergedItems = [...existingOrder.items];
      newItems.forEach(ni => {
        const existing = mergedItems.find(mi => mi.itemId === ni.itemId);
        if (existing) {
          existing.quantity += ni.quantity;
          if (ni.unit) existing.unit = ni.unit;
          existing.total = Math.round(existing.quantity * existing.price * 100) / 100;
        } else {
          mergedItems.push(ni);
        }
      });
      const merged: Order = {
        ...existingOrder,
        hotelName: existingOrder.hotelName || currentUser.hotelName || '',
        userPhone: existingOrder.userPhone || currentUser.phone || '',
        items: mergedItems,
        totalAmount: mergedItems.reduce((s, i) => s + i.total, 0),
        createdAt: now
      };
      const upd = orders.map(o => o.id === existingOrder.id ? merged : o);
      setOrders(upd); saveOrders(upd); updateOrderDB(merged);
      showToast('✅ ऑर्डर मर्ज झाली!', 'success');
    } else {
      const o: Order = {
        id: generateOrderId(),
        userId: currentUser.id,
        userName: currentUser.name,
        hotelName: currentUser.hotelName || '',
        userPhone: currentUser.phone || '',
        items: newItems,
        totalAmount: newItems.reduce((s, i) => s + i.total, 0),
        status: 'pending',
        paymentStatus: 'unpaid',
        date: getTodayStr(),
        createdAt: now,
      };
      const upd = [...orders, o]; setOrders(upd); saveOrders(upd); saveOrderDB(o);
      showToast(t('orderSuccess'));
    }
    setCart([]); setActiveTab('myOrders');
  };

  const approveOrder = (id: string, status: 'approved' | 'rejected') => {
    const upd = orders.map(o => o.id === id ? { ...o, status } : o); setOrders(upd); saveOrders(upd);
    const updated = upd.find(o => o.id === id); if (updated) updateOrderDB(updated);
  };
  const updateOrderItem = (orderId: string, itemIdx: number, updates: { price?: number; quantity?: number; unit?: string }) => {
    const upd = orders.map(o => {
      if (o.id !== orderId) return o;
      const newItems = o.items.map((it, i) => {
        if (i !== itemIdx) return it;
        const newPrice = updates.price !== undefined ? Math.max(0, updates.price) : it.price;
        const newQty = updates.quantity !== undefined ? Math.max(0.1, updates.quantity) : it.quantity;
        const newUnit = updates.unit !== undefined ? updates.unit : (it.unit || 'kg');
        return {
          ...it,
          price: newPrice,
          quantity: newQty,
          unit: newUnit,
          total: Math.round(newQty * newPrice * 100) / 100
        };
      });
      return { ...o, items: newItems, totalAmount: newItems.reduce((s, it) => s + it.total, 0) };
    });
    setOrders(upd); saveOrders(upd);
    const updated = upd.find(o => o.id === orderId); if (updated) updateOrderDB(updated);
  };
  const updateOrderItemPrice = (orderId: string, itemIdx: number, newPrice: number) => {
    updateOrderItem(orderId, itemIdx, { price: newPrice });
  };
  const togglePayment = (id: string) => {
    const upd = orders.map(o => o.id === id ? { ...o, paymentStatus: o.paymentStatus === 'paid' ? 'unpaid' as const : 'paid' as const } : o);
    setOrders(upd); saveOrders(upd);
    const updated = upd.find(o => o.id === id); if (updated) updateOrderDB(updated);
  };
  const createNewUser = async (data: {
    username: string;
    password: string;
    name: string;
    phone: string;
    email?: string;
    hotelName?: string;
    address?: string;
  }) => {
    const cleanUsername = data.username.trim().toLowerCase();
    if (!cleanUsername) {
      showToast('कृपया युजरनेम प्रविष्ट करा', 'error');
      return false;
    }
    if (users.some(u => u.username.toLowerCase() === cleanUsername)) {
      showToast('⚠️ हा युजरनेम आधीच वापरला आहे! कृपया वेगळा युजरनेम निवडा.', 'error');
      return false;
    }
    if (data.password.trim().length < 3) {
      showToast('⚠️ पासवर्ड किमान ३ अक्षरांचा असावा', 'error');
      return false;
    }
    const cleanPhone = (data.phone || '').replace(/\D/g, '').slice(0, 10);
    if (cleanPhone && cleanPhone.length !== 10) {
      showToast('⚠️ मोबाईल नंबर बरोबर १० अंकी असावा (उदा. 9876543210)', 'error');
      return false;
    }
    const nu: User = {
      id: `user_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      ...data,
      username: cleanUsername,
      phone: cleanPhone,
      role: 'user',
      status: 'active',
      createdAt: Date.now(),
    };
    const upd = [...users, nu];
    setUsers(upd);
    saveUsers(upd);
    showToast(`✅ "${nu.hotelName || nu.name}" साठी खाते तयार झाले! (ID: ${nu.username})`, 'success');
    await saveUserDB(nu);
    return true;
  };
  const deleteUser = async (uid: string) => {
    if (uid === 'admin_primary' || uid === 'admin') {
      showToast('⚠️ मुख्य ॲडमिन खाते हटवता येत नाही!', 'error');
      return;
    }
    const upd = users.filter(u => u.id !== uid);
    setUsers(upd);
    saveUsers(upd);
    showToast('वापरकर्ता हटवला!', 'info');
    await deleteUserDB(uid);
  };
  const changePassword = (userId: string, oldPw: string, newPw: string): boolean => {
    const user = users.find(u => u.id === userId);
    if (!user || user.password !== oldPw) return false;
    const updated = { ...user, password: newPw };
    const upd = users.map(u => u.id === userId ? updated : u);
    setUsers(upd); saveUsers(upd); saveUserDB(updated);
    if (currentUser?.id === userId) setCurrentUser(updated);
    return true;
  };
  const adminChangeUserPassword = (userId: string, newPw: string) => {
    const user = users.find(u => u.id === userId);
    if (!user) return false;
    const updated = { ...user, password: newPw };
    const upd = users.map(u => u.id === userId ? updated : u);
    setUsers(upd); saveUsers(upd); saveUserDB(updated);
    if (currentUser?.id === userId) setCurrentUser(updated);
    return true;
  };
  const updateProfile = (userId: string, data: {
    name?: string;
    username?: string;
    phone?: string;
    email?: string;
    hotelName?: string;
    address?: string;
  }) => {
    const user = users.find(u => u.id === userId);
    if (!user) return;

    let cleanPhone = user.phone;
    if (data.phone !== undefined) {
      cleanPhone = data.phone.replace(/\D/g, '').slice(0, 10);
      if (cleanPhone && cleanPhone.length !== 10) {
        showToast('⚠️ मोबाईल नंबर बरोबर १० अंकी असावा (उदा. 9876543210)', 'error');
        return;
      }
    }

    const updated = {
      ...user,
      ...data,
      ...(data.phone !== undefined ? { phone: cleanPhone } : {}),
    };
    const upd = users.map(u => u.id === userId ? updated : u);
    setUsers(upd); saveUsers(upd); saveUserDB(updated);
    if (currentUser?.id === userId) setCurrentUser(updated);
    showToast('✅ प्रोफाइल अपडेट झाली!', 'success');
  };

  const adminUpdateUser = async (userId: string, data: {
    name: string;
    username: string;
    phone?: string;
    email?: string;
    hotelName?: string;
    address?: string;
    password?: string;
  }): Promise<boolean> => {
    const user = users.find(u => u.id === userId);
    if (!user) return false;

    const cleanUName = data.username.trim().toLowerCase().replace(/\s+/g, '_');
    if (!cleanUName) {
      showToast('⚠️ कृपया वैध युजरनेम टाका', 'error');
      return false;
    }

    if (users.some(u => u.id !== userId && u.username.toLowerCase() === cleanUName)) {
      showToast('⚠️ हा युजरनेम आधीच दुसऱ्या युजरने वापरला आहे!', 'error');
      return false;
    }

    if (data.password !== undefined && data.password.trim().length > 0 && data.password.trim().length < 3) {
      showToast('⚠️ पासवर्ड किमान ३ अक्षरांचा असावा', 'error');
      return false;
    }

    const cleanPhone = (data.phone || '').replace(/\D/g, '').slice(0, 10);
    if (cleanPhone && cleanPhone.length !== 10) {
      showToast('⚠️ मोबाईल नंबर बरोबर १० अंकी असावा (उदा. 9876543210)', 'error');
      return false;
    }

    const updated: User = {
      ...user,
      name: data.name.trim(),
      username: cleanUName,
      hotelName: data.hotelName?.trim() || data.name.trim(),
      phone: cleanPhone,
      email: data.email?.trim() || '',
      address: data.address?.trim() || '',
      password: (data.password && data.password.trim().length >= 3) ? data.password.trim() : user.password,
    };

    const upd = users.map(u => u.id === userId ? updated : u);
    setUsers(upd);
    saveUsers(upd);
    showToast(`✅ "${updated.hotelName || updated.name}" ची माहिती यशस्वीरीत्या बदलली!`, 'success');
    await saveUserDB(updated);
    if (currentUser?.id === userId) setCurrentUser(updated);
    return true;
  };

  // ── LOGIN SCREEN ──
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-mesh flex items-center justify-center p-4 relative overflow-hidden">
        <div className="absolute top-[-15%] left-[-10%] w-[500px] h-[500px] rounded-full bg-gradient-to-br from-emerald-300/30 to-teal-200/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-15%] right-[-10%] w-[400px] h-[400px] rounded-full bg-gradient-to-br from-blue-300/20 to-purple-200/15 blur-3xl pointer-events-none" />
        {toast && <ToastBar toast={toast} />}
        <LoginScreen
          t={t}
          lang={lang}
          setLang={setLang}
          onLogin={handleLogin}
          onLoginSuccess={(u) => { setCurrentUser(u); setActiveTab('dashboard'); }}
          users={users}
          showToast={showToast}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          onOpenShortcutModal={() => setShowShortcutModal(true)}
          onTriggerInstall={triggerInstall}
        />
      </div>
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const pendingCount = orders.filter(o => o.status === 'pending').length;
  const navigate = (tab: string) => { setActiveTab(tab); setSidebarOpen(false); };

  return (
    <div className="min-h-screen bg-mesh flex flex-col">
      {toast && <ToastBar toast={toast} />}
      {showLogoutConfirm && <ConfirmDialog message={t('confirmLogout')} onConfirm={handleLogout} onCancel={() => setShowLogoutConfirm(false)} t={t} />}

      <header className="glass-dark text-white sticky top-0 z-40 shadow-xl shadow-black/5">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-xl hover:bg-white/10 transition-all duration-200 lg:hidden active:scale-90">
              {sidebarOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl overflow-hidden shadow-lg shadow-emerald-950/30 anim-float flex items-center justify-center bg-white/15 p-0.5 border border-white/20">
                <img src="/icon.svg" alt="App Icon" className="w-full h-full object-contain rounded-lg" referrerPolicy="no-referrer" />
              </div>
              <div className="hidden sm:block">
                <h1 className="text-sm md:text-base font-bold leading-tight tracking-tight">{t('appName')}</h1>
                <p className="text-[10px] text-emerald-300/70 font-medium">{isAdmin ? t('adminPanel') : t('userPanel')}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:gap-2">
            {!isAdmin && statusAlerts.length > 0 && (
              <button
                onClick={() => { setActiveTab('dashboard'); setSidebarOpen(false); }}
                className="relative flex items-center justify-center p-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 transition-all active:scale-95 cursor-pointer"
                title={lang === 'mr' ? 'नवीन ऑर्डर अपडेट्स' : lang === 'hi' ? 'नए ऑर्डर अपडेट्स' : 'New Order Updates'}
              >
                <Bell size={18} className="animate-bounce" />
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow">
                  {statusAlerts.length}
                </span>
              </button>
            )}
            {!isAdmin && activeTab !== 'newOrder' && cart.length > 0 && (
              <button onClick={() => { setActiveTab('newOrder'); setSidebarOpen(false); }} className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 transition-all active:scale-95 text-xs font-bold">
                <ShoppingCart size={16} />
                <span className="min-w-5 h-5 px-1 bg-gradient-to-br from-rose-500 to-pink-600 text-[10px] font-black rounded-full flex items-center justify-center">{cart.length}</span>
              </button>
            )}
            <LangSelector lang={lang} setLang={setLang} />
            <div className="hidden md:flex items-center gap-2 bg-white/8 border border-white/10 px-3 py-1.5 rounded-xl">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-xs font-bold shadow">{currentUser.name[0]}</div>
              <span className="text-xs font-semibold text-white/80 max-w-[100px] truncate">{currentUser.name}</span>
              <span className={`w-2 h-2 rounded-full ${isDbOnline() ? 'bg-emerald-400' : 'bg-amber-400'}`} title={isDbOnline() ? 'Online' : 'Offline'} />
            </div>
            <button onClick={() => setShowLogoutConfirm(true)} className="p-2.5 rounded-xl hover:bg-red-500/20 transition-all text-red-300 hover:text-red-200 active:scale-90" title={t('logout')}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 relative max-w-[1600px] mx-auto w-full">
        {sidebarOpen && <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-30 lg:hidden anim-fadeIn" onClick={() => setSidebarOpen(false)} />}

        <aside className={`fixed lg:sticky top-[57px] left-0 h-[calc(100vh-57px)] w-72 lg:w-64 z-30 transform transition-transform duration-300 ease-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} overflow-y-auto overflow-x-hidden`}>
          <div className="h-full glass lg:bg-white/60 lg:backdrop-blur-xl m-0 lg:m-3 lg:rounded-2xl lg:border lg:border-white/50 lg:shadow-xl lg:shadow-black/5 p-4 flex flex-col">
            <div className="mb-5 p-3 rounded-xl bg-gradient-to-r from-emerald-500/10 to-teal-500/5 border border-emerald-200/50">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-white text-sm font-bold shadow-lg shadow-emerald-500/25">{currentUser.name[0]}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-slate-800 truncate">{currentUser.name}</p>
                  <p className="text-[11px] text-emerald-600 font-medium">@{currentUser.username}</p>
                </div>
              </div>
            </div>

            <nav className="flex-1 space-y-1">
              <NavItem
                icon={<Home size={18} />}
                label={t('dashboard')}
                active={activeTab === 'dashboard'}
                onClick={() => navigate('dashboard')}
                badge={!isAdmin && statusAlerts.length > 0 ? statusAlerts.length : undefined}
              />
              {isAdmin ? (<>
                <NavItem icon={<ClipboardList size={18} />} label={t('orderProcessing')} active={activeTab === 'approveOrders'} onClick={() => navigate('approveOrders')} badge={pendingCount} />
                <NavItem icon={<Store size={18} />} label={lang === 'mr' ? 'दुकान व QR सेटिंग' : 'Shop & QR Settings'} active={activeTab === 'shopSettings'} onClick={() => navigate('shopSettings')} />
                <NavItem icon={<BarChart3 size={18} />} label={t('reports')} active={activeTab === 'reports'} onClick={() => navigate('reports')} />
                <NavItem icon={<Users size={18} />} label={t('manageUsers')} active={activeTab === 'manageUsers'} onClick={() => navigate('manageUsers')} />
                <NavItem icon={<UserCog size={18} />} label={t('profile')} active={activeTab === 'profile'} onClick={() => navigate('profile')} />
              </>) : (<>
                <NavItem icon={<ShoppingBag size={18} />} label={t('newOrder')} active={activeTab === 'newOrder'} onClick={() => navigate('newOrder')} />
                <NavItem icon={<BarChart3 size={18} />} label={t('allReports')} active={activeTab === 'reports'} onClick={() => navigate('reports')} />
                <NavItem icon={<UserCog size={18} />} label={t('profile')} active={activeTab === 'profile'} onClick={() => navigate('profile')} />
              </>)}
            </nav>

            <div className="pt-3 mt-3 border-t border-slate-200/60 space-y-1">
              <button onClick={() => setShowLogoutConfirm(true)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-red-500 hover:bg-red-50 transition-all duration-200 group">
                <LogOut size={18} className="group-hover:rotate-[-12deg] transition-transform" />
                <span className="text-sm font-semibold">{t('logout')}</span>
              </button>
            </div>
          </div>
        </aside>

        <main className="flex-1 p-3 md:p-6 min-w-0 overflow-x-hidden">
          <div key={activeTab} className="anim-fadeUp">
            {isAdmin ? (<>
              {activeTab === 'dashboard'       && <AdminDash orders={orders} users={users} t={t} lang={lang} navigate={navigate} onOpenInvoice={openInvoice} onOpenWhatsApp={openWhatsApp} />}
              {activeTab === 'approveOrders'   && <ApproveOrders orders={orders} users={users} onApprove={approveOrder} onTogglePayment={togglePayment} onUpdatePrice={updateOrderItemPrice} onUpdateItem={updateOrderItem} t={t} lang={lang} navigate={navigate} onOpenInvoice={openInvoice} onOpenWhatsApp={openWhatsApp} showToast={showToast} />}
              {activeTab === 'shopSettings'    && <ShopSettingsAdmin lang={lang} t={t} navigate={navigate} showToast={showToast} onSettingsUpdated={setShopSettings} />}
              {activeTab === 'manageUsers'     && <ManageUsers users={users} onCreate={createNewUser} onUpdate={adminUpdateUser} onDelete={deleteUser} onChangePassword={adminChangeUserPassword} t={t} navigate={navigate} showToast={showToast} />}
              {activeTab === 'reports'         && <AdminReports orders={orders} users={users} t={t} lang={lang} onTogglePayment={togglePayment} navigate={navigate} onOpenInvoice={openInvoice} onOpenWhatsApp={openWhatsApp} showToast={showToast} />}
              {activeTab === 'profile'         && <ProfilePage user={currentUser} t={t} lang={lang} navigate={navigate} onChangePassword={changePassword} onUpdateProfile={updateProfile} showToast={showToast} />}
            </>) : (<>
              {activeTab === 'dashboard'  && (
                <UserDash
                  orders={orders}
                  currentUser={currentUser}
                  t={t}
                  lang={lang}
                  navigate={navigate}
                  onOpenInvoice={openInvoice}
                  onOpenWhatsApp={openWhatsApp}
                  statusAlerts={statusAlerts}
                  onDismissAlert={dismissStatusAlert}
                  onClearAllAlerts={clearAllStatusAlerts}
                />
              )}
              {activeTab === 'newOrder'   && <NewOrder lang={lang} t={t} onAddToCart={addToCart} cart={cart} navigate={navigate} onUpdateQty={updateCartQty} onSetQty={setCartQty} onRemove={removeFromCart} onPlaceOrder={placeOrder} productsCatalog={productsCatalog} shopSettings={shopSettings} />}
              {activeTab === 'myOrders'   && (
                <MyOrders
                  orders={orders}
                  currentUser={currentUser}
                  t={t}
                  lang={lang}
                  navigate={navigate}
                  onOpenInvoice={openInvoice}
                  onOpenWhatsApp={openWhatsApp}
                  statusAlerts={statusAlerts}
                />
              )}
              {activeTab === 'myPayments' && <MyPayments orders={orders} currentUser={currentUser} t={t} lang={lang} navigate={navigate} />}
              {activeTab === 'reports'     && <UserReports orders={orders} currentUser={currentUser} t={t} lang={lang} navigate={navigate} onOpenInvoice={openInvoice} onOpenWhatsApp={openWhatsApp} showToast={showToast} />}
              {activeTab === 'profile'    && <ProfilePage user={currentUser} t={t} lang={lang} navigate={navigate} onChangePassword={changePassword} onUpdateProfile={updateProfile} showToast={showToast} />}
            </>)}
          </div>
        </main>
      </div>

      {activeInvoiceOrder && (
        <MarathiInvoiceModal
          order={activeInvoiceOrder}
          customer={users.find(u => u.id === activeInvoiceOrder.userId) || (currentUser?.id === activeInvoiceOrder.userId ? currentUser : undefined)}
          allOrders={orders}
          customShopSettings={shopSettings}
          productsCatalog={productsCatalog}
          onClose={() => setActiveInvoiceOrder(null)}
          showToast={showToast}
        />
      )}

      <AndroidShortcutModal
        isOpen={showShortcutModal}
        onClose={() => setShowShortcutModal(false)}
        lang={lang}
        onInstallDirectly={triggerInstall}
        isInstallable={isInstallable}
      />
    </div>
  );
}

/* ================================================================
   SHARED COMPONENTS
   ================================================================ */
function ToastBar({ toast }: { toast: { msg: string; type: string } }) {
  const bg = toast.type === 'error'
    ? 'from-rose-600 via-red-600 to-rose-700 shadow-rose-500/30 ring-2 ring-rose-300/50'
    : toast.type === 'info'
    ? 'from-blue-600 via-indigo-600 to-blue-700 shadow-blue-500/30 ring-2 ring-blue-300/50'
    : 'from-emerald-600 via-green-600 to-teal-700 shadow-emerald-500/30 ring-2 ring-emerald-300/50';
  const icon = toast.type === 'error'
    ? <XCircle size={20} className="text-white flex-shrink-0 animate-pulse" />
    : toast.type === 'info'
    ? <ShoppingCart size={20} className="text-white flex-shrink-0" />
    : <CheckCircle size={20} className="text-white flex-shrink-0 animate-pulse" />;
  return (
    <div className="fixed top-3 left-0 right-0 z-[250] flex justify-center px-4 pointer-events-none">
      <div className={`bg-gradient-to-r ${bg} text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 anim-toast max-w-md w-full sm:w-auto pointer-events-auto border border-white/25 backdrop-blur-md`}>
        {icon}
        <span className="text-sm font-bold leading-snug tracking-wide flex-1 drop-shadow-sm">{toast.msg}</span>
      </div>
    </div>
  );
}

function ConfirmDialog({ message, onConfirm, onCancel, t }: { message: string; onConfirm: () => void; onCancel: () => void; t: (k: string) => string }) {
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 anim-fadeIn">
      <div className="glass-card rounded-3xl p-7 max-w-sm w-full shadow-2xl anim-scaleIn">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-red-100 to-rose-50 flex items-center justify-center">
          <LogOut size={28} className="text-red-500" />
        </div>
        <p className="text-lg font-bold text-slate-800 mb-1 text-center">{message}</p>
        <p className="text-sm text-slate-500 text-center mb-6">{t('logout')}</p>
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 py-3 rounded-xl border-2 border-slate-200 text-slate-500 font-semibold hover:bg-slate-50 transition-all text-sm">{t('no')}</button>
          <button onClick={onConfirm} className="flex-1 py-3 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 text-white font-semibold shadow-lg shadow-red-500/25 hover:shadow-xl hover:shadow-red-500/30 transition-all text-sm">{t('yes')}</button>
        </div>
      </div>
    </div>
  );
}

function LangSelector({ lang, setLang }: { lang: Language; setLang: (l: Language) => void }) {
  const [open, setOpen] = useState(false);
  const langs: { key: Language; label: string; flag: string }[] = [
    { key: 'mr', label: 'मराठी', flag: '🇮🇳' },
    { key: 'hi', label: 'हिंदी', flag: '🇮🇳' },
    { key: 'en', label: 'English', flag: '🇬🇧' },
  ];
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl hover:bg-white/10 transition-all active:scale-95">
        <Globe size={16} />
        <span className="text-xs font-semibold hidden md:inline">{langs.find(l => l.key === lang)?.label}</span>
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (<>
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
        <div className="absolute right-0 top-full mt-2 glass rounded-2xl shadow-2xl z-50 overflow-hidden min-w-[160px] border border-white/40 anim-scaleIn origin-top-right">
          {langs.map(l => (
            <button key={l.key} onClick={() => { setLang(l.key); setOpen(false); }}
              className={`w-full px-4 py-3 text-left text-sm flex items-center gap-2.5 hover:bg-emerald-50 transition-all ${lang === l.key ? 'bg-emerald-50 text-emerald-700 font-bold' : 'text-slate-700'}`}>
              <span className="text-base">{l.flag}</span>
              <span>{l.label}</span>
              {lang === l.key && <Check size={15} className="ml-auto text-emerald-500" />}
            </button>
          ))}
        </div>
      </>)}
    </div>
  );
}

function NavItem({ icon, label, active, onClick, badge }: { icon: ReactNode; label: string; active: boolean; onClick: () => void; badge?: number }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group ${
      active ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-lg shadow-emerald-500/20' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'}`}>
      <span className={`transition-transform duration-200 ${active ? '' : 'group-hover:scale-110'}`}>{icon}</span>
      <span className="text-[13px] font-semibold flex-1 text-left">{label}</span>
      {badge !== undefined && badge > 0 && (
        <span className={`text-[10px] min-w-[20px] h-5 px-1.5 flex items-center justify-center rounded-full font-black ${active ? 'bg-white/25 text-white' : 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-sm'}`}>{badge}</span>
      )}
      <ChevronRight size={14} className={`transition-all ${active ? 'text-white/50' : 'text-slate-300 group-hover:translate-x-0.5 group-hover:text-emerald-400'}`} />
    </button>
  );
}

function PageTitle({ icon, title, onBack }: { icon: ReactNode; title: string; onBack?: () => void }) {
  return (
    <div className="flex items-center gap-3 mb-6 w-full">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20 flex-shrink-0">{icon}</div>
      <h2 className="text-xl md:text-2xl font-extrabold text-slate-800 tracking-tight">{title}</h2>
      {onBack && (
        <button onClick={onBack} className="ml-auto w-10 h-10 rounded-xl bg-white/70 backdrop-blur border border-slate-200/60 flex items-center justify-center text-slate-500 hover:text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50 shadow-sm transition-all active:scale-90 flex-shrink-0">
          <ChevronRight size={20} className="rotate-180" />
        </button>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, gradient, onClick, subtext }: { icon: ReactNode; label: string; value: string | number; gradient: string; onClick?: () => void; subtext?: string }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`glass-card rounded-2xl p-4 md:p-5 anim-fadeUp text-left w-full ${onClick ? 'cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-all' : ''}`}>
      <div className="flex items-start gap-3">
        <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white shadow-lg flex-shrink-0`}>{icon}</div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-0.5">{label}</p>
          <p className="text-lg md:text-xl font-extrabold text-slate-800 truncate leading-tight">{value}</p>
          {subtext && <p className="text-[11px] text-slate-400 font-medium">{subtext}</p>}
        </div>
      </div>
    </Tag>
  );
}

function DashCard({ icon, label, value, subLabel, gradient, onClick }: { icon: ReactNode; label: string; value: string | number; subLabel: string; gradient: string; onClick: () => void }) {
  const glowColor = gradient.includes('emerald') ? 'shadow-emerald-500/20' :
                    gradient.includes('blue') ? 'shadow-blue-500/20' :
                    gradient.includes('amber') ? 'shadow-amber-500/20' :
                    gradient.includes('violet') ? 'shadow-violet-500/20' :
                    gradient.includes('rose') ? 'shadow-rose-500/20' : 'shadow-emerald-500/20';
  return (
    <button onClick={onClick} className={`relative overflow-hidden rounded-2xl p-4 md:p-5 anim-fadeUp text-left w-full group hover:scale-[1.02] transition-all duration-300 active:scale-[0.98] bg-gradient-to-br ${gradient} shadow-xl ${glowColor} hover:shadow-2xl`}>
      <div className="absolute inset-0 bg-white/20 backdrop-blur-[2px] pointer-events-none" />
      <div className="absolute -top-8 -right-8 w-24 h-24 bg-white/10 rounded-full pointer-events-none" />
      <div className="absolute -bottom-6 -left-6 w-20 h-20 bg-white/10 rounded-full pointer-events-none" />
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-3">
          <div className="w-12 h-12 rounded-xl bg-white/25 backdrop-blur-sm flex items-center justify-center text-white shadow-lg group-hover:shadow-xl transition-shadow border border-white/30">{icon}</div>
          <ArrowRight size={18} className="text-white/60 group-hover:text-white group-hover:translate-x-1 transition-all" />
        </div>
        <p className="text-sm font-bold text-white/90 mb-0.5">{label}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-white">{value}</span>
          <span className="text-xs text-white/70 font-medium">{subLabel}</span>
        </div>
      </div>
    </button>
  );
}

function StatusBadge({ status, t }: { status: string; t: (k: string) => string }) {
  const m: Record<string, { bg: string; dot: string }> = {
    pending:  { bg: 'bg-amber-50 text-amber-600 border-amber-200/60', dot: 'bg-amber-400' },
    approved: { bg: 'bg-emerald-50 text-emerald-600 border-emerald-200/60', dot: 'bg-emerald-400' },
    rejected: { bg: 'bg-red-50 text-red-600 border-red-200/60', dot: 'bg-red-400' },
  };
  const s = m[status] || m.pending;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${s.bg}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} /> {t(status)}
    </span>
  );
}

function PayBadge({ status, t }: { status: string; t: (k: string) => string }) {
  const paid = status === 'paid';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
      paid ? 'bg-emerald-50 text-emerald-600 border-emerald-200/60' : 'bg-rose-50 text-rose-600 border-rose-200/60'}`}>
      {paid ? <CheckCircle size={11} /> : <Clock size={11} />} {t(status)}
    </span>
  );
}

function PasswordInput({ value, onChange, placeholder, className, required }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; required?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} className={className || 'input-modern pr-10'} placeholder={placeholder} required={required} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-600 transition-colors p-0.5">
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function PriceRow({
  item,
  lang,
  t,
  onUpdateItem
}: {
  key?: React.Key;
  item: { itemId?: string; name: Record<Language, string>; quantity: number; price: number; total: number; unit?: string };
  lang: Language;
  t: (k: string) => string;
  onUpdateItem: (updates: { price?: number; quantity?: number; unit?: string }) => void;
}) {
  const [val, setVal] = useState(item.price > 0 ? String(item.price) : '');
  const [qty, setQty] = useState(String(item.quantity));
  useEffect(() => { setVal(item.price > 0 ? String(item.price) : ''); }, [item.price]);
  useEffect(() => { setQty(String(item.quantity)); }, [item.quantity]);
  const currentUnit = item.unit || 'kg';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm py-2.5 px-3 rounded-xl bg-slate-50/80 border border-slate-200/80 hover:border-emerald-300 hover:bg-white transition-all shadow-xs">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <div className="min-w-0">
          <p className="text-slate-800 font-bold text-xs sm:text-sm truncate">{item.name[lang]}</p>
          {lang !== 'en' && <p className="text-[10px] text-slate-400 truncate">{item.name.en}</p>}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end">
        {/* Quantity (प्रमाण) */}
        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1 shadow-2xs">
          <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">{lang === 'mr' ? 'प्रमाण:' : 'Qty:'}</span>
          <input
            type="number"
            value={qty}
            onChange={e => {
              setQty(e.target.value);
              const q = parseFloat(e.target.value);
              if (!isNaN(q) && q > 0) onUpdateItem({ quantity: q });
            }}
            className="w-14 text-center text-xs font-bold text-slate-800 outline-none focus:text-emerald-700 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            min="0.1"
            step="0.5"
            title={lang === 'mr' ? 'प्रमाण / संख्या' : 'Quantity'}
          />
        </div>

        {/* Unit / नग प्रकार Selector */}
        <div className="flex items-center">
          <select
            value={currentUnit}
            onChange={e => onUpdateItem({ unit: e.target.value })}
            className="text-[11px] font-bold py-1.5 px-2 rounded-lg border-2 border-emerald-400 bg-emerald-50 text-emerald-800 outline-none focus:border-emerald-600 cursor-pointer shadow-2xs"
            title={lang === 'mr' ? 'नग / एकक बदला (उदा. किलो, जुडी, नग)' : 'Change Unit (e.g. kg, bunch, pc)'}
          >
            {COMMON_UNITS.map(u => (
              <option key={u.value} value={u.value}>
                {u.short[lang] || u.short.mr} ({u.label[lang] || u.label.mr})
              </option>
            ))}
          </select>
        </div>

        {/* Rate / भाव */}
        <div className="flex items-center gap-1 bg-amber-50 border-2 border-amber-400 rounded-lg px-2 py-1 shadow-2xs">
          <span className="text-[11px] text-amber-700 font-bold">₹</span>
          <input
            type="number"
            value={val}
            onChange={e => {
              setVal(e.target.value);
              const v = parseFloat(e.target.value);
              if (!isNaN(v) && v >= 0) onUpdateItem({ price: v });
            }}
            placeholder={t('setPrice')}
            className="w-16 text-center text-xs font-bold text-slate-800 bg-transparent outline-none focus:text-amber-800 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none placeholder:text-amber-300 placeholder:font-normal"
            min="0"
            step="1"
            title={lang === 'mr' ? 'दर / भाव (₹)' : 'Rate (₹)'}
          />
        </div>

        {/* Total (एकूण) */}
        <span className={`font-black min-w-[65px] text-right text-xs sm:text-sm ${item.total > 0 ? 'text-emerald-700' : 'text-slate-300'}`}>
          = ₹{item.total}
        </span>
      </div>
    </div>
  );
}

function EmptyState({ icon, message }: { icon: ReactNode; message: string }) {
  return (
    <div className="glass-card rounded-2xl p-12 text-center anim-fadeUp">
      <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300">{icon}</div>
      <p className="text-slate-400 font-medium">{message}</p>
    </div>
  );
}

/* ================================================================
   LOGIN SCREEN
   ================================================================ */
function LoginScreen({
  t,
  lang,
  setLang,
  onLogin,
  onLoginSuccess,
  users,
  showToast,
  isInstallable,
  isInstalled,
  onOpenShortcutModal,
  onTriggerInstall,
}: {
  t: (k: string) => string;
  lang: Language;
  setLang: (l: Language) => void;
  onLogin: (u: string, p: string) => void;
  onLoginSuccess: (u: User) => void;
  users: User[];
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  isInstallable?: boolean;
  isInstalled?: boolean;
  onOpenShortcutModal?: () => void;
  onTriggerInstall?: () => Promise<boolean>;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showForgot, setShowForgot] = useState(false);
  const [loading, setLoading] = useState(false);

  const L = (mr: string, hi: string, en: string) => lang === 'mr' ? mr : lang === 'hi' ? hi : en;

  // Handle standard submit
  const submitLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      showToast(L('कृपया युजरनेम आणि पासवर्ड टाका', 'कृपया यूजरनेम और पासवर्ड डालें', 'Please enter username and password'), 'error');
      return;
    }
    onLogin(username.trim(), password);
  };

  // Handle Google Sign-in with Firebase — STRICT ADMIN REGISTRATION ONLY
  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      const res = await signInWithPopup(auth, googleProvider);
      const fbUser = res.user;
      const email = (fbUser.email || '').toLowerCase().trim();
      const isAppAdmin = email === 'veer.aiinsight@gmail.com' || email.startsWith('admin');

      // Look up if user has been registered by admin
      const existing = users.find(u =>
        (u.email && u.email.toLowerCase().trim() === email) ||
        u.id === fbUser.uid
      );

      if (isAppAdmin) {
        if (existing) {
          onLoginSuccess(existing);
        } else {
          const adminUser: User = {
            id: fbUser.uid,
            username: email.split('@')[0] || 'admin',
            name: fbUser.displayName || 'Super Admin',
            email: email,
            phone: fbUser.phoneNumber || '',
            role: 'admin',
            status: 'active',
            hotelName: 'वैभव फ्रुट & व्हेजीटेबल सप्लायर (मुख्य कार्यालय)',
            createdAt: Date.now(),
          };
          await saveUserDB(adminUser);
          onLoginSuccess(adminUser);
        }
        showToast(L('ॲडमिन म्हणून यशस्वीरीत्या लॉगिन झाले!', 'एडमिन के रूप में सफलतापूर्वक लॉगिन हुआ!', 'Logged in as Admin successfully!'), 'success');
        return;
      }

      if (existing) {
        if (existing.status === 'inactive') {
          await firebaseSignOut(auth);
          showToast(
            L('⚠️ हे खाते निष्क्रिय केले आहे. कृपया ॲडमिनशी संपर्क साधा.', '⚠️ यह खाता निष्क्रिय किया गया है। कृपया व्यवस्थापक से संपर्क करें।', '⚠️ Account inactive. Please contact admin.'),
            'error'
          );
          return;
        }

        // Update with uid if not matched
        if (existing.id !== fbUser.uid) {
          const updated = { ...existing, id: fbUser.uid };
          await saveUserDB(updated);
          onLoginSuccess(updated);
        } else {
          onLoginSuccess(existing);
        }
        showToast(L('गुगल सह यशस्वीरीत्या लॉगिन झाले!', 'गूगल से सफलतापूर्वक लॉगिन हुआ!', 'Logged in with Google successfully!'), 'success');
      } else {
        // Not registered by admin: sign out immediately!
        await firebaseSignOut(auth);
        showToast(
          L(
            '⚠️ प्रवेश नाकारला! हे गुगल खाते ॲडमिनने नोंदवलेले नाही. कृपया ॲडमिनशी संपर्क साधा किंवा दिलेल्या युजरनेम-पासवर्डने लॉगिन करा.',
            '⚠️ प्रवेश अस्वीकृत! यह गूगल खाता व्यवस्थापक द्वारा पंजीकृत नहीं है। कृपया एडमिन से संपर्क करें या दिए गए आईडी-पासवर्ड से लॉगिन करें।',
            '⚠️ Access Denied! This Google account is not registered by admin. Please contact admin to create your account.'
          ),
          'error'
        );
      }
    } catch (err: any) {
      const code = err?.code || '';
      const msg = err?.message || '';

      // Gracefully handle when user closes popup or cancels request
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        return;
      }

      if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        showToast(
          L(
            'ब्राउझरने गुगल लॉगिन पॉपअप ब्लॉक केला. कृपया पॉपअप्स सुरू करा.',
            'ब्राउज़र ने गूगल लॉगिन पॉपअप ब्लॉक कर दिया। कृपया पॉपअप अनुमति दें।',
            'Browser blocked Google sign-in popup. Please allow popups.'
          ),
          'info'
        );
        return;
      }

      console.warn('Google Sign In error:', err);
      showToast(
        L('गुगल लॉगिन अयशस्वी झाले. कृपया पुन्हा प्रयत्न करा.', 'गूगल लॉगिन विफल रहा। कृपया पुनः प्रयास करें।', 'Google sign in failed. Please try again.'),
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md anim-fadeUp">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl overflow-hidden shadow-2xl shadow-emerald-950/25 mb-4 anim-float bg-white/20 p-1 border border-white/40">
          <img src="/icon.svg" alt="App Logo" className="w-full h-full object-contain rounded-2xl drop-shadow-md" referrerPolicy="no-referrer" />
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-slate-800 tracking-tight mb-1">{t('loginTitle')}</h1>
        <p className="text-slate-500 text-xs md:text-sm">{t('loginSubtitle')}</p>
      </div>

      <div className="glass rounded-3xl shadow-2xl shadow-black/8 p-6 md:p-8 border border-white/50">
        {/* LOGIN FORM */}
        <form onSubmit={submitLogin} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
              {t('username')} / {L('ईमेल', 'ईमेल', 'Email')}
            </label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              className="input-modern"
              placeholder={L('युजरनेम किंवा ईमेल टाका', 'यूजरनेम या ईमेल डालें', 'Enter username or email')}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
              {t('password')}
            </label>
            <PasswordInput value={password} onChange={setPassword} placeholder={t('password')} />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-3.5 text-sm md:text-base rounded-2xl flex items-center justify-center gap-2"
          >
            <ArrowRight size={18} /> {t('login')}
          </button>

          {/* Forgot Password Link */}
          <button
            type="button"
            onClick={() => setShowForgot(true)}
            className="w-full text-center text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition-colors py-1 mt-1"
          >
            {lang === 'mr' ? '🔑 पासवर्ड विसरलात?' : lang === 'hi' ? '🔑 पासवर्ड भूल गए?' : '🔑 Forgot Password?'}
          </button>
        </form>

        <div className="flex items-center gap-3 my-4">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {L('किंवा', 'या', 'or')}
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        {/* Google Sign In Button — Below Forgot Password */}
        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] transition-all duration-200 text-slate-700 font-bold text-sm shadow-sm"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          <span>{L('नोंदणीकृत गुगल खात्याने लॉगिन करा', 'पंजीकृत गूगल खाते से लॉगिन करें', 'Sign In with Registered Google Account')}</span>
        </button>

        {showForgot && <ForgotPasswordDialog lang={lang} onClose={() => setShowForgot(false)} />}

        {/* Language Selection */}
        <div className="mt-6 pt-5 border-t border-slate-200/50">
          <p className="text-[11px] text-slate-400 text-center mb-3 font-semibold uppercase tracking-wider">{t('selectLanguage')}</p>
          <div className="flex justify-center gap-2">
            {(['mr', 'hi', 'en'] as Language[]).map(l => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-200 ${
                  lang === l
                    ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-md shadow-emerald-500/25'
                    : 'bg-white/60 text-slate-500 hover:bg-white/80 border border-slate-200/60'
                }`}
              >
                {l === 'mr' ? 'मराठी' : l === 'hi' ? 'हिंदी' : 'English'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Direct Android Mobile Shortcut / Install Option on Login Screen */}
      <div className="mt-4 p-4 rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white shadow-xl shadow-emerald-900/20 border border-emerald-400/30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center flex-shrink-0 text-xl shadow-inner">
            📲
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black tracking-tight text-white flex items-center gap-1.5">
              <Smartphone size={14} className="text-emerald-200" />
              {lang === 'mr' ? 'मोबाईलवर ॲप इन्स्टॉल करा' : lang === 'hi' ? 'मोबाइल पर ऐप इंस्टॉल करें' : 'Install App on Mobile'}
            </p>
            <p className="text-[11px] text-emerald-100/90 leading-tight mt-0.5 truncate">
              {lang === 'mr'
                ? 'स्क्रीनवर वैभव फ्रुट & व्हेजीटेबल शॉर्टकट जोडा'
                : 'Add 1-tap shortcut to home screen'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isInstallable && onTriggerInstall) {
              onTriggerInstall();
            } else if (onOpenShortcutModal) {
              onOpenShortcutModal();
            }
          }}
          className="px-3.5 py-2.5 rounded-2xl bg-white text-emerald-800 text-xs font-black shadow-lg hover:bg-emerald-50 active:scale-95 transition-all flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
        >
          <Smartphone size={14} className="text-emerald-600" />
          <span>
            {isInstalled
              ? (lang === 'mr' ? 'इन्स्टॉल आहे' : 'Installed')
              : (lang === 'mr' ? 'इन्स्टॉल करा' : 'Install')}
          </span>
        </button>
      </div>
    </div>
  );
}

interface SharedProps {
  orders: Order[];
  t: (k: string) => string;
  lang: Language;
  navigate: (tab: string) => void;
}

/* ================================================================
   FORGOT PASSWORD DIALOG — 3-step OTP reset flow
   ================================================================ */
function ForgotPasswordDialog({ lang, onClose }: { lang: Language; onClose: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [userInput, setUserInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [resetEmail, setResetEmail] = useState('');

  const L = (mr: string, hi: string, en: string) => lang === 'mr' ? mr : lang === 'hi' ? hi : en;

  const handleRequest = async () => {
    if (!userInput.trim()) { setError(L('युजरनेम किंवा ईमेल टाका', 'यूजरनेम या ईमेल डालें', 'Enter username or email')); return; }
    setLoading(true); setError('');
    const res = await requestPasswordReset(userInput.trim());
    setLoading(false);
    if (res.success) {
      setGeneratedCode(res.code || '');
      setResetEmail(res.email || '');
      setStep(2);
    } else {
      setError(res.message);
    }
  };

  const handleReset = async () => {
    if (!otpCode.trim() || otpCode.length !== 6) { setError(L('६ अंकी कोड टाका', '६ अंको का कोड डालें', 'Enter 6-digit code')); return; }
    if (newPass.length < 4) { setError(L('पासवर्ड कमीत कमी ४ अक्षरी', 'पासवर्ड कम से कम ४ अक्षर', 'Password min 4 characters')); return; }
    if (newPass !== confirmPass) { setError(L('पासवर्ड जुळत नाही', 'पासवर्ड मेल नहीं खाता', 'Passwords do not match')); return; }
    setLoading(true); setError('');
    const username = userInput.trim().split('@')[0]; // handle email input
    const res = await resetPasswordWithCode(username, otpCode.trim(), newPass);
    setLoading(false);
    if (res.success) { setStep(3); }
    else { setError(res.message); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 anim-fadeIn">
      <div className="glass-card rounded-3xl p-6 max-w-md w-full shadow-2xl anim-scaleIn max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
            <KeyRound size={20} className="text-emerald-500" />
            {L('पासवर्ड रिसेट', 'पासवर्ड रीसेट', 'Password Reset')}
          </h3>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 transition-all"><X size={18} /></button>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-6">
          {[1, 2, 3].map(s => (
            <div key={s} className={`flex-1 h-1.5 rounded-full ${step >= s ? 'bg-emerald-500' : 'bg-slate-200'}`} />
          ))}
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold">
            ⚠️ {error}
          </div>
        )}

        {/* STEP 1: Enter username/email */}
        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {L('तुमचे युजरनेम किंवा ईमेल अ‍ॅड्रेस टाका. आम्ही रिसेट कोड तयार करू.', 'अपना यूजरनेम या ईमेल पता डालें। हम रीसेट कोड बनाएंगे।', 'Enter your username or email. We will generate a reset code.')}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                {L('युजरनेम / ईमेल', 'यूजरनेम / ईमेल', 'Username / Email')}
              </label>
              <input type="text" value={userInput} onChange={e => setUserInput(e.target.value)}
                className="input-modern" placeholder={L('युजरनेम किंवा ईमेल', 'यूजरनेम या ईमेल', 'username or email')}
                onKeyDown={e => { if (e.key === 'Enter') handleRequest(); }} />
            </div>
            <button onClick={handleRequest} disabled={loading} className="btn-primary w-full">
              {loading ? '⏳...' : L('कोड पाठवा', 'कोड भेजें', 'Send Code')}
            </button>
          </div>
        )}

        {/* STEP 2: Enter OTP + new password */}
        {step === 2 && (
          <div className="space-y-4">
            {/* OTP display (since no email service, show on screen) */}
            <div className="p-4 rounded-xl bg-emerald-50 border-2 border-emerald-200 text-center">
              <p className="text-xs text-slate-500 mb-1 font-semibold uppercase tracking-wide">
                {L('तुमचा रिसेट कोड', 'आपका रीसेट कोड', 'Your Reset Code')}
              </p>
              <p className="text-3xl font-extrabold text-emerald-700 tracking-[0.3em]">{generatedCode}</p>
              {resetEmail && <p className="text-[10px] text-slate-400 mt-1">📧 {resetEmail}</p>}
              <p className="text-[10px] text-amber-600 mt-2 font-medium">
                {L('(उत्पादनात हा कोड ईमेलने जाईल)', '(प्रोडक्शन में यह कोड ईमेल से जाएगा)', '(In production, this code will be emailed)')}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                {L('६ अंकी कोड टाका', '६ अंको का कोड डालें', 'Enter 6-digit code')}
              </label>
              <input type="text" value={otpCode} onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="input-modern text-center text-xl tracking-[0.3em] font-bold" placeholder="000000"
                maxLength={6} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                {L('नवीन पासवर्ड', 'नया पासवर्ड', 'New Password')}
              </label>
              <PasswordInput value={newPass} onChange={setNewPass} placeholder={L('नवीन पासवर्ड', 'नया पासवर्ड', 'New Password')} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                {L('पासवर्ड खात्री करा', 'पासवर्ड कन्फर्म करें', 'Confirm Password')}
              </label>
              <PasswordInput value={confirmPass} onChange={setConfirmPass} placeholder={L('पुन्हा टाका', 'फिर से डालें', 'Re-enter')} />
            </div>
            <button onClick={handleReset} disabled={loading} className="btn-primary w-full">
              {loading ? '⏳...' : L('पासवर्ड रिसेट करा', 'पासवर्ड रीसेट करें', 'Reset Password')}
            </button>
            <button onClick={() => setStep(1)} className="w-full text-xs font-semibold text-slate-400 hover:text-slate-600">
              ← {L('मागे', 'वापस', 'Back')}
            </button>
          </div>
        )}

        {/* STEP 3: Success */}
        {step === 3 && (
          <div className="text-center space-y-4 py-4">
            <div className="w-20 h-20 mx-auto rounded-full bg-emerald-100 flex items-center justify-center">
              <CheckCircle size={40} className="text-emerald-600" />
            </div>
            <p className="text-lg font-extrabold text-emerald-700">
              {L('पासवर्ड रिसेट झाला!', 'पासवर्ड रीसेट हो गया!', 'Password Reset!')}
            </p>
            <p className="text-sm text-slate-500">
              {L('आता तुम्ही नवीन पासवर्डने लॉगिन करू शकता.', 'अब आप नए पासवर्ड से लॉगिन कर सकते हैं।', 'You can now login with your new password.')}
            </p>
            <button onClick={onClose} className="btn-primary w-full">
              {L('लॉगिन करा', 'लॉगिन करें', 'Go to Login')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================
   ADMIN DASHBOARD
   ================================================================ */
function AdminDash({ orders, users, t, lang, navigate, onOpenInvoice, onOpenWhatsApp }: SharedProps & {
  users: User[];
  onOpenInvoice?: (order: Order) => void;
  onOpenWhatsApp?: (order: Order) => void;
}) {
  const today = getTodayStr();
  const todayOrders = orders.filter(o => o.date === today);
  const totalRev = orders.filter(o => o.status === 'approved').reduce((s, o) => s + o.totalAmount, 0);
  const paid = orders.filter(o => o.paymentStatus === 'paid').reduce((s, o) => s + o.totalAmount, 0);
  const pending = orders.filter(o => o.paymentStatus === 'unpaid' && o.status === 'approved').reduce((s, o) => s + o.totalAmount, 0);
  const pendingOrders = orders.filter(o => o.status === 'pending').length;
  const userCount = users.filter(u => u.role === 'user').length;
  const [showPendingUsers, setShowPendingUsers] = useState(false);

  const pendingByUser = useMemo(() => {
    const map: Record<string, { name: string; total: number; orders: number }> = {};
    orders.filter(o => o.paymentStatus === 'unpaid' && o.status === 'approved').forEach(o => {
      if (!map[o.userId]) map[o.userId] = { name: o.userName, total: 0, orders: 0 };
      map[o.userId].total += o.totalAmount;
      map[o.userId].orders += 1;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [orders]);

  return (
    <div className="space-y-6">
      <PageTitle icon={<Sparkles size={20} />} title={t('dashboard')} />

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 p-6 text-white shadow-xl shadow-emerald-500/15 anim-fadeUp">
        <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/4" />
        <div className="absolute bottom-0 left-1/3 w-32 h-32 bg-white/5 rounded-full translate-y-1/2" />
        <div className="relative z-10">
          <p className="text-emerald-100 text-sm font-medium mb-1">{t('totalRevenue')}</p>
          <p className="text-4xl font-extrabold tracking-tight">₹{totalRev.toLocaleString()}</p>
          <div className="flex gap-6 mt-4 text-sm">
            <span className="flex items-center gap-1.5"><CheckCircle size={14} className="text-emerald-200" /> {t('paid')}: ₹{paid.toLocaleString()}</span>
            <span className="flex items-center gap-1.5"><Clock size={14} className="text-amber-200" /> {t('unpaid')}: ₹{pending.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-base font-bold text-slate-800 mb-3 flex items-center gap-2">{t('quickActions')}</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger">
          <DashCard icon={<ClipboardList size={22} />} label={t('orderProcessing')} value={pendingOrders} subLabel={t('pending')} gradient="from-amber-500 to-orange-600" onClick={() => navigate('approveOrders')} />
          <DashCard icon={<BarChart3 size={22} />} label={t('reports')} value={`₹${totalRev.toLocaleString()}`} subLabel={t('totalRevenue')} gradient="from-emerald-500 to-green-600" onClick={() => navigate('reports')} />
          <DashCard icon={<Users size={22} />} label={t('manageUsers')} value={userCount} subLabel={t('user')} gradient="from-violet-500 to-purple-600" onClick={() => navigate('manageUsers')} />
          <DashCard icon={<Package size={22} />} label={t('todaysOrders')} value={todayOrders.length} subLabel={t('orders')} gradient="from-blue-500 to-indigo-600" onClick={() => navigate('approveOrders')} />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger">
        <StatCard icon={<Package size={20} />} label={t('todaysOrders')} value={todayOrders.length} gradient="from-blue-500 to-indigo-600 shadow-blue-500/25" onClick={() => navigate('approveOrders')} />
        <StatCard icon={<Clock size={20} />} label={t('pending')} value={pendingOrders} gradient="from-amber-500 to-orange-600 shadow-amber-500/25" onClick={() => navigate('approveOrders')} />
        <StatCard icon={<CheckCircle size={20} />} label={t('collectedAmount')} value={`₹${paid.toLocaleString()}`} gradient="from-emerald-500 to-green-600 shadow-emerald-500/25" onClick={() => navigate('reports')} />
        <StatCard icon={<AlertCircle size={20} />} label={t('pendingAmount')} value={`₹${pending.toLocaleString()}`} gradient="from-rose-500 to-red-600 shadow-rose-500/25" onClick={() => setShowPendingUsers(true)} />
      </div>

      {showPendingUsers && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4 anim-fadeIn" onClick={() => setShowPendingUsers(false)}>
          <div className="glass-card rounded-3xl p-6 max-w-md w-full shadow-2xl anim-scaleIn max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <AlertCircle size={20} className="text-rose-500" /> {t('pendingAmount')}
              </h3>
              <button onClick={() => setShowPendingUsers(false)} className="p-2 rounded-xl hover:bg-slate-100 transition-all"><X size={18} /></button>
            </div>
            <div className="text-2xl font-extrabold text-rose-600 mb-4">₹{pending.toLocaleString()}</div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {pendingByUser.length === 0 ? (
                <p className="text-center text-slate-400 py-8">{t('noData')}</p>
              ) : pendingByUser.map((u, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-rose-50/60 border border-rose-200/40">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-400 to-red-500 flex items-center justify-center text-white text-sm font-bold shadow">{u.name[0]}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-slate-800 truncate">{u.name}</p>
                    <p className="text-[11px] text-slate-500">{u.orders} {t('orders')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-extrabold text-rose-600">₹{u.total.toLocaleString()}</p>
                    <p className="text-[10px] text-rose-400 font-medium">{t('unpaid')}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="glass-card rounded-2xl p-5 anim-fadeUp">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2"><ClipboardList size={18} className="text-emerald-500" /> {t('todaysOrders')}</h3>
          <button onClick={() => navigate('approveOrders')} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">{t('viewAll')} <ArrowRight size={14} /></button>
        </div>
        {todayOrders.length === 0 ? <p className="text-center text-slate-400 py-10">{t('noOrders')}</p> : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-sm min-w-[550px]">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="pb-3 font-semibold">{t('orderNumber')}</th><th className="pb-3 font-semibold">{t('customerName')}</th><th className="pb-3 font-semibold">{t('items')}</th><th className="pb-3 text-right font-semibold">{t('total')}</th><th className="pb-3 text-center font-semibold">{t('status')}</th><th className="pb-3 text-center font-semibold">{t('payment')}</th><th className="pb-3 text-center font-semibold">{t('action')}</th>
              </tr></thead>
              <tbody>{todayOrders.slice(0, 5).map(o => {
                const hotel = o.hotelName || users.find(u => u.id === o.userId)?.hotelName;
                return (
                <tr key={o.id} className="border-b border-slate-50 hover:bg-emerald-50/30 transition-colors">
                  <td className="py-3 font-mono text-xs font-bold text-emerald-600">{o.id}</td>
                  <td className="py-3 font-medium text-slate-700">
                    <div>{o.userName}</div>
                    {hotel && (
                      <div className="text-[10px] text-emerald-700 flex items-center gap-1 font-semibold">
                        <Building2 size={10} /> {hotel}
                      </div>
                    )}
                  </td>
                  <td className="py-3 text-xs text-slate-500 max-w-[160px] truncate">{o.items.map(i => i.name[lang]).join(', ')}</td>
                  <td className="py-3 text-right font-bold text-slate-800">₹{o.totalAmount}</td>
                  <td className="py-3 text-center"><StatusBadge status={o.status} t={t} /></td>
                  <td className="py-3 text-center"><PayBadge status={o.paymentStatus} t={t} /></td>
                  <td className="py-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {onOpenInvoice && (
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(o)}
                          className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold border border-emerald-200 transition-all flex items-center gap-0.5 active:scale-95"
                          title="मराठी बिल"
                        >
                          <FileText size={11} /> {lang === 'mr' ? 'बिल' : 'Bill'}
                        </button>
                      )}
                      {onOpenWhatsApp && (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(o)}
                          className="px-2 py-1 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold shadow-sm transition-all flex items-center gap-0.5 active:scale-95"
                          title="व्हॉट्सॲपवर पाठवा"
                        >
                          <Share2 size={11} /> WA
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );})}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================
   APPROVE ORDERS — User names → click → category-wise items → rate
   ================================================================ */
function ApproveOrders({ orders, users, onApprove, onTogglePayment, onUpdatePrice, onUpdateItem, t, lang, navigate, onOpenInvoice, onOpenWhatsApp, showToast }: SharedProps & {
  users?: User[];
  onApprove: (id: string, s: 'approved' | 'rejected') => void;
  onTogglePayment: (id: string) => void;
  onUpdatePrice: (orderId: string, itemIdx: number, newPrice: number) => void;
  onUpdateItem?: (orderId: string, itemIdx: number, updates: { price?: number; quantity?: number; unit?: string }) => void;
  onOpenInvoice?: (order: Order) => void;
  onOpenWhatsApp?: (order: Order) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const filtered = filter === 'all' ? orders : orders.filter(o => o.status === filter);
  const sorted = [...filtered].sort((a, b) => b.createdAt - a.createdAt);
  const counts = { pending: orders.filter(o => o.status === 'pending').length, approved: orders.filter(o => o.status === 'approved').length, rejected: orders.filter(o => o.status === 'rejected').length };

  const userOrders = useMemo(() => {
    const map: Record<string, { name: string; userId: string; orders: Order[] }> = {};
    sorted.forEach(o => {
      if (!map[o.userId]) map[o.userId] = { name: o.userName, userId: o.userId, orders: [] };
      map[o.userId].orders.push(o);
    });
    return Object.values(map);
  }, [sorted]);

  const [expandedUser, setExpandedUser] = useState<string | null>(null);

  // ═══ GROUP RATE SYSTEM ═══
  const [groupUsers, setGroupUsers] = useState<Set<string>>(new Set());
  const toggleGroupUser = (uid: string) => setGroupUsers(prev => {
    const n = new Set(prev);
    if (n.has(uid)) n.delete(uid); else n.add(uid);
    return n;
  });

  // All unique items across group users' orders
  const groupItems = useMemo(() => {
    if (groupUsers.size === 0) return [] as { itemId: string; name: Record<Language, string>; emoji: string; unit: string; category: string }[];
    const map = new Map<string, { itemId: string; name: Record<Language, string>; emoji: string; unit: string; category: string }>();
    sorted.forEach(o => {
      if (!groupUsers.has(o.userId)) return;
      o.items.forEach(it => {
        if (!map.has(it.itemId)) {
          const p = allProducts.find(x => x.id === it.itemId);
          map.set(it.itemId, { itemId: it.itemId, name: it.name, emoji: p?.emoji || '🥬', unit: p?.unit || 'kg', category: p?.category || 'vegetables' });
        }
      });
    });
    return Array.from(map.values());
  }, [sorted, groupUsers]);

  // Apply rate to ALL group users for a specific item
  const applyGroupRate = (itemId: string, rate: number) => {
    if (rate <= 0 || groupUsers.size === 0) return;
    let count = 0;
    sorted.forEach(o => {
      if (!groupUsers.has(o.userId)) return;
      o.items.forEach((it, idx) => {
        if (it.itemId === itemId) { onUpdatePrice(o.id, idx, rate); count++; }
      });
    });
    if (count > 0) setGroupRates(prev => ({ ...prev, [itemId]: String(rate) }));
  };
  const [groupRates, setGroupRates] = useState<Record<string, string>>({});

  const downloadExcel = async () => {
    try {
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const downloadDateStr = `${day}-${month}-${year}`;
      const downloadTimeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

      const totalAmt = sorted.reduce((s, o) => s + o.totalAmount, 0);
      const paidTotal = sorted.filter(o => o.paymentStatus === 'paid').reduce((s, o) => s + o.totalAmount, 0);
      const unpaidTotal = totalAmt - paidTotal;

      const titleRows: (string | number)[][] = [
        ['वैभव फ्रुट & व्हेजीटेबल सप्लायर, मानवत'],
        ['मो. ९८२२८५१४१० / ९४२२८७७५४३  |  हॉटेल, मेस व खानावळींसाठी ताज्या भाजीपाल्याचे विक्रेते'],
        ['ऑर्डर प्रक्रिया व दर मंजुरी अहवाल (Order Processing & Rate Approval)  |  फिल्टर स्थिती: ' + t(filter)],
        [`डाऊनलोड दिनांक: ${day}/${month}/${year}   वेळ: ${downloadTimeStr}`],
        [],
        ['--- सारांश (SUMMARY OVERVIEW) ---'],
        ['एकूण ऑर्डर्स', sorted.length, '', 'एकूण बिल रक्कम (₹)', totalAmt, '', 'जमा रक्कम (₹)', paidTotal, '', 'बाकी रक्कम (₹)', unpaidTotal],
        [],
      ];

      const headerLabels = lang === 'mr' ? [
        'अ.क्र.',
        'ऑर्डर क्र.',
        'तारीख',
        'ग्राहक नाव',
        'हॉटेल / फर्म',
        'मोबाईल नंबर',
        'वर्गवारी',
        'भाजीपाला / मालाचे नाव',
        'प्रमाण',
        'एकक',
        'दर (₹)',
        'रक्कम (₹)',
        'ऑर्डर एकूण बिल (₹)',
        'ऑर्डर स्थिती',
        'पेमेंट स्थिती'
      ] : [
        'Sr No',
        'Order #',
        'Date',
        'Customer Name',
        'Hotel / Firm',
        'Mobile No',
        'Category',
        'Item Name',
        'Quantity',
        'Unit',
        'Rate (₹)',
        'Amount (₹)',
        'Order Total (₹)',
        'Order Status',
        'Payment Status'
      ];

      const dataRows: (string | number)[][] = [];
      let globalIdx = 1;
      sorted.forEach(o => {
        const u = users?.find(user => user.id === o.userId);
        const hotelName = o.hotelName || u?.hotelName || '—';
        const userPhone = u?.phone || '—';
        const orderStatus = o.status === 'approved' ? (lang === 'mr' ? 'मंजूर' : 'Approved') : o.status === 'rejected' ? (lang === 'mr' ? 'नाकारली' : 'Rejected') : (lang === 'mr' ? 'पेंडिंग' : 'Pending');
        const payStatus = o.paymentStatus === 'paid' ? (lang === 'mr' ? 'जमा' : 'Paid') : (lang === 'mr' ? 'बाकी' : 'Unpaid');

        o.items.forEach((it, idx) => {
          const cat = getItemCategory(it.itemId);
          const catLabel = cat === 'vegetables' ? t('vegetables') : cat === 'englishVegetables' ? t('englishVegetables') : t('fruits');
          const itemName = `${it.name[lang] || it.name.en} (${it.name.en})`;
          const rawUnit = it.unit || allProducts.find(p => p.id === it.itemId)?.unit || 'kg';
          const unitStr = lang === 'mr' ? (rawUnit === 'kg' ? 'कि.' : rawUnit === 'bunch' ? 'जुडी' : rawUnit === 'piece' ? 'नग' : rawUnit) : rawUnit;

          dataRows.push([
            idx === 0 ? globalIdx : '',
            idx === 0 ? o.id : '',
            idx === 0 ? formatDate(o.date) : '',
            idx === 0 ? o.userName : '',
            idx === 0 ? hotelName : '',
            idx === 0 ? userPhone : '',
            catLabel,
            itemName,
            it.quantity,
            unitStr,
            it.price > 0 ? it.price : 0,
            it.total > 0 ? it.total : 0,
            idx === 0 ? o.totalAmount : '',
            idx === 0 ? orderStatus : '',
            idx === 0 ? payStatus : '',
          ]);
        });
        globalIdx++;
      });

      await generateExcelReport({
        sheetName: lang === 'mr' ? 'ऑर्डर प्रक्रिया अहवाल' : 'Order Processing',
        titleRows,
        headerLabels,
        dataRows,
        summaryFooter: [
          [lang === 'mr' ? 'एकूण (TOTAL):' : 'TOTAL:', totalAmt],
          [lang === 'mr' ? 'जमा (PAID):' : 'PAID:', paidTotal],
          [lang === 'mr' ? 'बाकी (PENDING):' : 'PENDING:', unpaidTotal]
        ],
        columnWidths: [8, 16, 14, 20, 22, 14, 16, 28, 10, 8, 12, 14, 18, 14, 14],
        fileName: `vaibhav-order-processing-${downloadDateStr}.xlsx`,
      });
    } catch (e) {
      console.error('Excel Error:', e);
      if (showToast) showToast(`Excel download failed: ${e instanceof Error ? e.message : 'Unknown error'}`, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <PageTitle icon={<ClipboardList size={20} />} title={t('approveOrders')} onBack={() => navigate('dashboard')} />
        <div className="flex gap-2">
          <button onClick={downloadExcel} className="btn-primary text-sm py-2 !bg-gradient-to-r !from-green-600 !to-emerald-700 shadow-sm"><FileText size={15} /> {lang === 'mr' ? 'Excel डाऊनलोड' : 'Excel'}</button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['all', 'pending', 'approved', 'rejected'] as const).map(f => {
          const cnt = f === 'all' ? orders.length : counts[f];
          return (
            <button key={f} onClick={() => setFilter(f)} className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${
              filter === f ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-lg shadow-emerald-500/20' : 'glass-card text-slate-600 hover:text-emerald-600'}`}>
              {t(f)} <span className={`text-[10px] min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full font-black ${filter === f ? 'bg-white/25' : 'bg-slate-200/60'}`}>{cnt}</span>
            </button>
          );
        })}
      </div>

      <div className="glass-card rounded-2xl p-4 border-l-4 border-amber-400 anim-fadeUp">
        <p className="text-xs text-slate-600">
          <span className="font-bold text-amber-600">💡</span> {lang === 'mr'
            ? 'युजर चेक करा → ग्रुप रेट पॅनेलमध्ये एकच रेट टाका → सर्व चेक केलेल्यांना लागू होईल. बाकींना विस्तार करून मॅन्युअली रेट द्या.'
            : 'Check users → Set one rate in Group Panel → applies to all checked. Others set manually by expanding.'}
        </p>
      </div>

      {/* ═══ GROUP RATE PANEL ═══ */}
      {groupUsers.size > 0 && (
        <div className="glass-card rounded-2xl p-5 border-2 border-emerald-300 bg-emerald-50/30 anim-scaleIn">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h3 className="text-base font-extrabold text-emerald-700 flex items-center gap-2">
              <Users size={18} /> {lang === 'mr' ? 'ग्रुप रेट' : 'Group Rate'}
              <span className="px-2 py-0.5 rounded-lg bg-emerald-500 text-white text-xs font-bold">{groupUsers.size} {lang === 'mr' ? 'युजर' : 'users'}</span>
            </h3>
            <div className="flex gap-2">
              <button onClick={() => setGroupUsers(new Set(userOrders.map(uo => uo.userId)))}
                className="text-[10px] font-bold text-emerald-600 bg-emerald-100 px-2.5 py-1.5 rounded-lg hover:bg-emerald-200">
                {lang === 'mr' ? 'सर्व निवडा' : 'Select All'}
              </button>
              <button onClick={() => { setGroupUsers(new Set()); setGroupRates({}); }}
                className="text-[10px] font-bold text-rose-500 bg-rose-100 px-2.5 py-1.5 rounded-lg hover:bg-rose-200">
                × {lang === 'mr' ? 'ग्रुप काढा' : 'Clear'}
              </button>
            </div>
          </div>

          {groupItems.length === 0 ? (
            <p className="text-xs text-slate-400">{lang === 'mr' ? 'या युजर्सच्या ऑर्डर्समध्ये भाज्या नाहीत' : 'No items in these users\' orders'}</p>
          ) : (
            <>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                {lang === 'mr' ? 'एक रेट टाका → सर्व ग्रुप युजर्सना लागू' : 'Enter rate → applies to all group users'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {groupItems.map(item => (
                  <div key={item.itemId} className="flex items-center gap-2 bg-white rounded-xl p-2.5 border border-emerald-200/50">
                    <span className="text-xl">{item.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-xs text-slate-800 truncate">{item.name[lang]}</p>
                      <p className="text-[9px] text-slate-400">{item.name.en}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span className="text-[10px] text-slate-400 font-bold">₹</span>
                      <input
                        type="number"
                        value={groupRates[item.itemId] || ''}
                        onChange={e => {
                          const val = e.target.value;
                          setGroupRates(prev => ({ ...prev, [item.itemId]: val }));
                          const v = parseFloat(val);
                          if (!isNaN(v) && v > 0) applyGroupRate(item.itemId, v);
                        }}
                        placeholder="0"
                        className="w-20 text-center text-sm font-bold py-1.5 rounded-lg border-2 border-emerald-400 bg-white outline-none focus:border-emerald-600 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        min="0" step="1"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="space-y-3 stagger">
        {userOrders.length === 0 ? <EmptyState icon={<ClipboardList size={36} />} message={t('noOrders')} /> :
          userOrders.map(uo => {
            const isExpanded = expandedUser === uo.userId;
            const userTotal = uo.orders.reduce((s, o) => s + o.totalAmount, 0);
            const orderCount = uo.orders.length;
            return (
              <div key={uo.userId} className={`glass-card rounded-2xl overflow-hidden anim-fadeUp ${groupUsers.has(uo.userId) ? 'ring-2 ring-emerald-400' : ''}`}>
                <div className={`flex items-center gap-3 p-4 cursor-pointer transition-colors ${isExpanded ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}`}
                  onClick={() => setExpandedUser(isExpanded ? null : uo.userId)}>
                  {/* Group checkbox */}
                  <button onClick={e => { e.stopPropagation(); toggleGroupUser(uo.userId); }}
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                      groupUsers.has(uo.userId) ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 hover:border-emerald-400'}`}>
                    {groupUsers.has(uo.userId) && <Check size={14} />}
                  </button>
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-white font-bold shadow flex-shrink-0">{uo.name[0]}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                      <span>{uo.name}</span>
                      {(uo.orders[0]?.hotelName || users?.find(u => u.id === uo.userId)?.hotelName) && (
                        <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100/70 border border-emerald-300/60 px-2 py-0.5 rounded-md flex items-center gap-1">
                          <Building2 size={11} className="text-emerald-600" />
                          {uo.orders[0]?.hotelName || users?.find(u => u.id === uo.userId)?.hotelName}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400">{orderCount} {t('orders')} · ₹{userTotal.toLocaleString()}</p>
                  </div>
                  <ChevronRight size={18} className={`text-slate-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                </div>

                {isExpanded && (
                  <div className="px-4 pb-4 space-y-4 border-t border-slate-100">
                    {uo.orders.map(order => {
                      const catItems: Record<string, { item: typeof order.items[0]; realIdx: number }[]> = { vegetables: [], englishVegetables: [], fruits: [] };
                      order.items.forEach((item, idx) => { catItems[getItemCategory(item.itemId)].push({ item, realIdx: idx }); });
                      const orderHotel = order.hotelName || users?.find(u => u.id === order.userId)?.hotelName;
                      return (
                        <div key={order.id} className="pt-3">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">{order.id}</span>
                            {orderHotel && (
                              <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded flex items-center gap-1 font-semibold">
                                <Building2 size={10} /> {orderHotel}
                              </span>
                            )}
                            <span className="text-xs text-slate-400">{formatDate(order.date)}</span>
                            <StatusBadge status={order.status} t={t} />
                            <PayBadge status={order.paymentStatus} t={t} />
                          </div>

                          {Object.entries(catItems).map(([cat, entries]) => entries.length > 0 && (
                            <div key={cat} className="mb-2">
                              <div className={`text-[10px] font-bold px-2 py-0.5 rounded-md inline-block mb-1 ${
                                cat === 'vegetables' ? 'bg-green-100 text-green-700' :
                                cat === 'englishVegetables' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
                                {t(cat)}
                              </div>
                              <div className="space-y-1.5">
                                {entries.map(({ item, realIdx }, idx) => (
                                  <PriceRow
                                    key={idx}
                                    item={item}
                                    lang={lang}
                                    t={t}
                                    onUpdateItem={updates => {
                                      if (onUpdateItem) onUpdateItem(order.id, realIdx, updates);
                                      else if (updates.price !== undefined) onUpdatePrice(order.id, realIdx, updates.price);
                                    }}
                                  />
                                ))}
                              </div>
                            </div>
                          ))}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100/60">
                            <span className="text-sm font-extrabold text-slate-800">₹{order.totalAmount}</span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {onOpenInvoice && (
                                <button
                                  type="button"
                                  onClick={() => onOpenInvoice(order)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold border border-emerald-200 transition-all flex items-center gap-1 active:scale-95"
                                  title="मराठी बिल पहा"
                                >
                                  <FileText size={11} /> {lang === 'mr' ? 'मराठी बिल' : 'View Bill'}
                                </button>
                              )}
                              {onOpenWhatsApp && (
                                <button
                                  type="button"
                                  onClick={() => onOpenWhatsApp(order)}
                                  className="px-2.5 py-1 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold shadow-sm transition-all flex items-center gap-1 active:scale-95"
                                  title="व्हॉट्सॲपवर पाठवा"
                                >
                                  <Share2 size={11} /> {lang === 'mr' ? 'व्हॉट्सॲप' : 'WhatsApp'}
                                </button>
                              )}
                              <button onClick={() => onTogglePayment(order.id)} className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all active:scale-95 flex items-center gap-1 ${
                                order.paymentStatus === 'paid' ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'}`}>
                                <IndianRupee size={10} /> {order.paymentStatus === 'paid' ? t('paid') : t('markAsPaid')}
                              </button>
                              {order.status === 'pending' && (<>
                                <button onClick={() => onApprove(order.id, 'approved')} className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-500 to-green-600 text-white text-[10px] font-bold shadow-sm active:scale-95 flex items-center gap-1"><Check size={11} /> {t('approve')}</button>
                                <button onClick={() => onApprove(order.id, 'rejected')} className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-red-500 to-rose-600 text-white text-[10px] font-bold shadow-sm active:scale-95 flex items-center gap-1"><XCircle size={11} /> {t('reject')}</button>
                              </>)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        }
      </div>
    </div>
  );
}

/* ================================================================
   MANAGE USERS
   ================================================================ */
function ManageUsers({ users, onCreate, onUpdate, onDelete, onChangePassword, t, navigate, showToast }: {
  users: User[];
  onCreate: (d: { username: string; password: string; name: string; phone: string; email?: string; hotelName?: string; address?: string }) => void;
  onUpdate: (userId: string, data: { name: string; username: string; phone?: string; email?: string; hotelName?: string; address?: string; password?: string }) => Promise<boolean>;
  onDelete: (id: string) => void;
  onChangePassword: (userId: string, newPw: string) => boolean;
  t: (k: string) => string;
  navigate: (tab: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [show, setShow] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ username: '', password: '', name: '', phone: '', email: '', hotelName: '', address: '' });
  const [passwordUserId, setPasswordUserId] = useState<string | null>(null);
  const [newUserPassword, setNewUserPassword] = useState('');

  // Edit / Modify user state
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({ name: '', username: '', hotelName: '', phone: '', email: '', address: '', password: '' });
  const [editLoading, setEditLoading] = useState(false);

  const startEdit = (user: User) => {
    setEditingUser(user);
    setEditForm({
      name: user.name || '',
      username: user.username || '',
      hotelName: user.hotelName || '',
      phone: user.phone || '',
      email: user.email || '',
      address: user.address || '',
      password: '',
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editForm.name.trim() || !editForm.username.trim()) {
      showToast('कृपया नाव आणि युजरनेम भरा', 'error');
      return;
    }
    const cleanPhone = editForm.phone.replace(/\D/g, '').slice(0, 10);
    if (cleanPhone && cleanPhone.length !== 10) {
      showToast('⚠️ मोबाईल नंबर बरोबर १० अंकी असावा (उदा. 9876543210)', 'error');
      return;
    }
    setEditLoading(true);
    const ok = await onUpdate(editingUser.id, {
      name: editForm.name.trim(),
      username: editForm.username.trim().toLowerCase().replace(/\s+/g, '_'),
      hotelName: editForm.hotelName.trim() || editForm.name.trim(),
      phone: cleanPhone,
      email: editForm.email.trim(),
      address: editForm.address.trim(),
      password: editForm.password.trim(),
    });
    setEditLoading(false);
    if (ok) {
      setEditingUser(null);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUName = form.username.trim().toLowerCase().replace(/\s+/g, '_');
    const cleanName = form.name.trim();
    const cleanHotel = form.hotelName.trim() || cleanName;
    const cleanPass = form.password.trim();
    const cleanPhone = form.phone.replace(/\D/g, '').slice(0, 10);

    if (!cleanName || !cleanUName || !cleanPass) {
      showToast('कृपया सर्व आवश्यक (*) माहिती भरा', 'error');
      return;
    }
    if (cleanPass.length < 3) {
      showToast('⚠️ पासवर्ड किमान ३ अक्षरांचा असावा', 'error');
      return;
    }
    if (cleanPhone && cleanPhone.length !== 10) {
      showToast('⚠️ मोबाईल नंबर बरोबर १० अंकी असावा (उदा. 9876543210)', 'error');
      return;
    }
    if (users.some(u => u.username.toLowerCase() === cleanUName)) {
      showToast('⚠️ हा युजरनेम आधीच वापरला आहे! कृपया दुसरा युजरनेम निवडा.', 'error');
      return;
    }

    onCreate({
      username: cleanUName,
      password: cleanPass,
      name: cleanName,
      phone: cleanPhone,
      email: form.email.trim(),
      hotelName: cleanHotel,
      address: form.address.trim(),
    });
    setForm({ username: '', password: '', name: '', phone: '', email: '', hotelName: '', address: '' });
    setShow(false);
  };

  const handleAdminPasswordChange = () => {
    if (!passwordUserId) return;
    if (newUserPassword.trim().length < 3) { showToast('किमान ३ अक्षरे आवश्यक', 'error'); return; }
    const ok = onChangePassword(passwordUserId, newUserPassword.trim());
    if (ok) { showToast(t('passwordChanged'), 'success'); setPasswordUserId(null); setNewUserPassword(''); }
  };

  const regularUsers = users.filter(u => u.role === 'user');
  const filteredUsers = regularUsers.filter(u => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      (u.hotelName && u.hotelName.toLowerCase().includes(q)) ||
      u.username.toLowerCase().includes(q) ||
      (u.phone && u.phone.includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <PageTitle icon={<Users size={20} />} title={t('manageUsers')} onBack={() => navigate('dashboard')} />
          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300 shadow-sm">
            एकूण हॉटेल्स: {regularUsers.length}
          </span>
        </div>
        <button onClick={() => setShow(!show)} className="btn-primary"><UserPlus size={16} /> {t('createUser')}</button>
      </div>

      {/* SEARCH BAR */}
      <div className="relative max-w-md">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="🔍 हॉटेलचे नाव, संपर्क व्यक्ती, फोन किंवा युजरनेम शोधा..."
          className="input-modern pr-8"
        />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
            <X size={16} />
          </button>
        )}
      </div>

      {show && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90] flex items-center justify-center p-4 anim-fadeIn" onClick={() => setShow(false)}>
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full shadow-2xl anim-scaleUp border border-slate-100 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Sparkles size={16} className="text-emerald-500" /> नवीन वापरकर्ता (User / Hotel) तयार करा
              </h3>
              <button type="button" onClick={() => setShow(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('name')} *</label>
                <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="input-modern" placeholder="उदा. अमोल पाटील" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1.5 uppercase tracking-wider flex items-center gap-1">
                  <Building2 size={13} /> हॉटेल / मेस / फर्मचे नाव *
                </label>
                <input value={form.hotelName} onChange={e => setForm({ ...form, hotelName: e.target.value })} className="input-modern border-emerald-300 focus:border-emerald-500" placeholder="उदा. हॉटेल जगदंब / मेस" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('username')} *</label>
                <input value={form.username} onChange={e => setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, '_') })} className="input-modern" placeholder="उदा. hotel_jagdamb" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('password')} *</label>
                <PasswordInput value={form.password} onChange={v => setForm({ ...form, password: v })} placeholder={t('password')} required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                  {t('phone')} (१० अंकी मोबाईल नंबर)
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.phone}
                    onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    className="input-modern tracking-wider pr-14"
                    placeholder="9876543210"
                  />
                  <span className="absolute right-3 top-2.5 text-[11px] font-bold text-slate-400">
                    {form.phone.length}/10
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">फक्त १० अंकी मोबाईल नंबर टाका.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                  गुगल लॉगिनसाठी Gmail (Google Login Email)
                </label>
                <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="input-modern" placeholder="hotel@gmail.com" />
                <p className="text-[10px] text-slate-400 mt-1">💡 हे Gmail नोंदवल्यास युजर एका क्लिकवर गुगलने लॉगिन करू शकेल.</p>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">डिलिव्हरी पत्ता / परिसर</label>
                <input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="input-modern" placeholder="उदा. भाजी मार्केटजवळ, स्टेशन रोड" />
              </div>
              <div className="md:col-span-2 flex gap-3 justify-end pt-2">
                <button type="button" onClick={() => setShow(false)} className="px-5 py-2.5 rounded-xl border-2 border-slate-200 text-slate-500 font-semibold hover:bg-slate-50 transition-all text-sm">{t('cancel')}</button>
                <button type="submit" className="btn-primary"><UserPlus size={16} /> खाते तयार करा</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90] flex items-center justify-center p-4 anim-fadeIn" onClick={() => setEditingUser(null)}>
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full shadow-2xl anim-scaleUp border border-slate-100 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Edit3 size={18} className="text-blue-600" /> वापरकर्ता माहिती बदला / सुधारणा करा
              </h3>
              <button type="button" onClick={() => setEditingUser(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('name')} *</label>
                <input value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} className="input-modern" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1.5 uppercase tracking-wider flex items-center gap-1">
                  <Building2 size={13} /> हॉटेल / मेस / फर्मचे नाव *
                </label>
                <input value={editForm.hotelName} onChange={e => setEditForm({ ...editForm, hotelName: e.target.value })} className="input-modern border-emerald-300 focus:border-emerald-500" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('username')} (लॉगिन आयडी) *</label>
                <input value={editForm.username} onChange={e => setEditForm({ ...editForm, username: e.target.value.toLowerCase().replace(/\s+/g, '_') })} className="input-modern" required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                  {t('phone')} (१० अंकी मोबाईल नंबर)
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={editForm.phone}
                    onChange={e => setEditForm({ ...editForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    className="input-modern tracking-wider pr-14"
                    placeholder="9876543210"
                  />
                  <span className="absolute right-3 top-2.5 text-[11px] font-bold text-slate-400">
                    {editForm.phone.length}/10
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">फक्त १० अंकी मोबाईल नंबर टाका.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                  गुगल लॉगिनसाठी Gmail (Google Login Email)
                </label>
                <input type="email" value={editForm.email} onChange={e => setEditForm({ ...editForm, email: e.target.value })} className="input-modern" placeholder="hotel@gmail.com" />
                <p className="text-[10px] text-slate-400 mt-1">💡 हे Gmail नोंदवल्यास युजर एका क्लिकवर गुगलने लॉगिन करू शकेल.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">
                  नवीन पासवर्ड (बदलायचा असल्यास टाका)
                </label>
                <PasswordInput value={editForm.password} onChange={v => setEditForm({ ...editForm, password: v })} placeholder="पासवर्ड न बदलल्यास रिकामे ठेवा" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">डिलिव्हरी पत्ता / परिसर</label>
                <input value={editForm.address} onChange={e => setEditForm({ ...editForm, address: e.target.value })} className="input-modern" placeholder="उदा. भाजी मार्केटजवळ, स्टेशन रोड" />
              </div>
              <div className="md:col-span-2 flex gap-3 justify-end pt-2">
                <button type="button" onClick={() => setEditingUser(null)} className="px-5 py-2.5 rounded-xl border-2 border-slate-200 text-slate-500 font-semibold hover:bg-slate-50 transition-all text-sm">{t('cancel')}</button>
                <button type="submit" disabled={editLoading} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-md flex items-center gap-1.5 active:scale-95">
                  <CheckCircle size={16} /> {editLoading ? 'जतन करत आहे...' : 'माहिती जतन करा'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passwordUserId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90] flex items-center justify-center p-4 anim-fadeIn" onClick={() => { setPasswordUserId(null); setNewUserPassword(''); }}>
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl anim-scaleUp border border-slate-100" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <KeyRound size={16} className="text-emerald-500" /> {t('changePassword')}
              </h3>
              <button type="button" onClick={() => { setPasswordUserId(null); setNewUserPassword(''); }} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('newPassword')}</label>
                <PasswordInput value={newUserPassword} onChange={setNewUserPassword} placeholder={t('newPassword')} required />
              </div>
              <div className="flex gap-2 justify-end pt-2">
                <button type="button" onClick={() => { setPasswordUserId(null); setNewUserPassword(''); }} className="px-4 py-2.5 rounded-xl border-2 border-slate-200 text-slate-500 font-semibold hover:bg-slate-50 transition-all text-sm">{t('cancel')}</button>
                <button type="button" onClick={handleAdminPasswordChange} className="btn-primary"><KeyRound size={14} /> {t('changePassword')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {filteredUsers.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center text-slate-500 border border-slate-200 bg-white/70">
          <Users size={40} className="mx-auto mb-3 text-emerald-400" />
          <p className="font-bold text-slate-700 text-base">कोणताही वापरकर्ता आढळला नाही</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {search ? 'तुमच्या शोधाशी जुळणारा कोणताही वापरकर्ता नाही.' : 'अद्याप कोणतेही हॉटेल किंवा ग्राहक नोंदणीकृत नाही. वरील "वापरकर्ता तयार करा" बटणावर क्लिक करा.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 stagger">
          {filteredUsers.map(user => (
            <div key={user.id} className="glass-card rounded-2xl p-5 anim-fadeUp border border-slate-100/80 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start gap-3 mb-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-white text-lg font-bold shadow-lg shadow-emerald-500/20 flex-shrink-0">
                  {user.name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-800 truncate">{user.name}</p>
                  {user.hotelName && (
                    <p className="text-xs font-bold text-emerald-700 truncate flex items-center gap-1 mt-0.5">
                      <Building2 size={13} className="text-emerald-600 flex-shrink-0" /> {user.hotelName}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">@{user.username}</p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 mb-3.5">
                <div className="flex items-center gap-2">
                  <Phone size={12} className="text-emerald-500 flex-shrink-0" />
                  <span className="truncate">{user.phone || 'फोन नंबर नाही'}</span>
                </div>
                {user.email ? (
                  <div className="flex items-center gap-2 text-slate-900 font-semibold">
                    <Mail size={12} className="text-slate-900 flex-shrink-0" />
                    <span className="truncate">{user.email}</span>
                    <span className="text-[9px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-bold ml-auto flex-shrink-0">गुगल लॉगिन</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-slate-400 text-[11px]">
                    <Mail size={12} className="flex-shrink-0" />
                    <span>ईमेल ब्लँक (नोंदवलेले नाही)</span>
                  </div>
                )}
                {user.address && (
                  <div className="text-[11px] text-slate-500 truncate pt-0.5">
                    📍 {user.address}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button onClick={() => startEdit(user)} className="py-2 px-1 rounded-xl border border-blue-200 text-blue-700 bg-blue-50/70 hover:bg-blue-100 hover:border-blue-300 text-xs font-bold transition-all flex items-center justify-center gap-1 active:scale-95" title="माहिती बदला">
                  <Edit3 size={13} /> बदला
                </button>
                <button onClick={() => { setPasswordUserId(user.id); setNewUserPassword(''); }} className="py-2 px-1 rounded-xl border border-emerald-200 text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100 hover:border-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-1 active:scale-95" title="पासवर्ड बदला">
                  <KeyRound size={13} /> पासवर्ड
                </button>
                <button onClick={() => onDelete(user.id)} className="py-2 px-1 rounded-xl border border-red-200 text-red-600 bg-red-50/70 hover:bg-red-100 hover:border-red-300 text-xs font-bold transition-all flex items-center justify-center gap-1 active:scale-95" title="वापरकर्ता हटवा">
                  <Trash2 size={13} /> हटवा
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================================================================
   ADMIN REPORTS — Orders / Accounting sections
   ================================================================ */
function AdminReports({ orders, users = [], t, lang, onTogglePayment, navigate, onOpenInvoice, onOpenWhatsApp, showToast }: SharedProps & {
  users?: User[];
  onTogglePayment: (id: string) => void;
  onOpenInvoice?: (order: Order) => void;
  onOpenWhatsApp?: (order: Order) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const today = getTodayStr();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [fromTime, setFromTime] = useState('18:00');
  const [toTime, setToTime] = useState('23:59');
  const [reportType, setReportType] = useState<'today' | 'range' | 'all'>('today');
  const [selectedUser, setSelectedUser] = useState<string>('all');
  const [payFilter, setPayFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [checkedCats, setCheckedCats] = useState<Set<string>>(new Set());
  const [reportSection, setReportSection] = useState<'orders' | 'accounting'>('orders');

  const toggleCat = (cat: string) => setCheckedCats(prev => { const n = new Set(prev); if (n.has(cat)) n.delete(cat); else n.add(cat); return n; });

  const dateFiltered = useMemo(() => {
    let list = orders;
    if (reportType === 'today') list = list.filter(o => o.date === today);
    else if (reportType === 'range') list = list.filter(o => o.date >= fromDate && o.date <= toDate);
    if (reportType !== 'all') {
      const [fh, fm] = fromTime.split(':').map(Number);
      const [th, tm] = toTime.split(':').map(Number);
      list = list.filter(o => { const d = new Date(o.createdAt); const mins = d.getHours() * 60 + d.getMinutes(); return mins >= fh * 60 + fm && mins <= th * 60 + tm; });
    }
    return list;
  }, [orders, reportType, today, fromDate, toDate, fromTime, toTime]);

  const filtered = useMemo(() => {
    let list = dateFiltered;
    if (selectedUser !== 'all') list = list.filter(o => o.userId === selectedUser);
    if (payFilter !== 'all') list = list.filter(o => o.paymentStatus === payFilter);
    if (checkedCats.size > 0) list = list.filter(o => o.items.some(it => checkedCats.has(getItemCategory(it.itemId))));
    return list;
  }, [dateFiltered, selectedUser, payFilter, checkedCats]);

  const total = filtered.reduce((s, o) => s + o.totalAmount, 0);
  const paidAmt = filtered.filter(o => o.paymentStatus === 'paid').reduce((s, o) => s + o.totalAmount, 0);
  const unpaidAmt = filtered.filter(o => o.paymentStatus === 'unpaid').reduce((s, o) => s + o.totalAmount, 0);

  const catTotals = useMemo(() => {
    const t2 = { vegetables: 0, englishVegetables: 0, fruits: 0 };
    filtered.forEach(o => { o.items.forEach(item => { t2[getItemCategory(item.itemId)] += item.total; }); });
    return t2;
  }, [filtered]);

  const userSummary = useMemo(() => {
    const map: Record<string, { name: string; userId: string; orders: number; total: number; paid: number; unpaid: number; veg: number; eng: number; fruit: number }> = {};
    dateFiltered.forEach(o => {
      if (!map[o.userId]) map[o.userId] = { name: o.userName, userId: o.userId, orders: 0, total: 0, paid: 0, unpaid: 0, veg: 0, eng: 0, fruit: 0 };
      const u = map[o.userId]; u.orders++; u.total += o.totalAmount;
      if (o.paymentStatus === 'paid') u.paid += o.totalAmount; else u.unpaid += o.totalAmount;
      o.items.forEach(it => { const c = getItemCategory(it.itemId); if (c === 'vegetables') u.veg += it.total; else if (c === 'englishVegetables') u.eng += it.total; else u.fruit += it.total; });
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [dateFiltered]);

  const uniqueUsers = useMemo(() => { const m: Record<string, string> = {}; orders.forEach(o => { m[o.userId] = o.userName; }); return Object.entries(m); }, [orders]);

  const sortedFiltered = useMemo(() => [...filtered].sort((a, b) => b.createdAt - a.createdAt), [filtered]);

  const downloadPdf = async () => {
    try {
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const downloadDateStr = `${day}-${month}-${year}`;

      await downloadElementAsPdf('admin-report-pdf-preview', `vaibhav-sales-report-${downloadDateStr}.pdf`);
      showToast(lang === 'mr' ? 'पीडीएफ यशस्वीरित्या डाउनलोड झाली!' : 'PDF downloaded successfully!', 'success');
    } catch (e) {
      console.error('PDF error:', e);
      showToast(`PDF download failed: ${e instanceof Error ? e.message : 'Unknown error'}`, 'error');
    }
  };

  const downloadExcel = async () => {
    try {
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const downloadDateStr = `${day}-${month}-${year}`;
      const downloadTimeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

      const titleRows: (string | number)[][] = [
        ['वैभव फ्रुट & व्हेजीटेबल सप्लायर, मानवत'],
        ['मो. ९८२२८५१४१० / ९४२२८७७५४३  |  हॉटेल, मेस व खानावळींसाठी ताज्या भाजीपाल्याचे विक्रेते'],
        ['अहवाल / रिपोर्ट: ' + (reportType === 'today' ? 'आजचा रिपोर्ट (' + formatDate(getTodayStr()) + ')' : reportType === 'all' ? 'सर्व ऑर्डर्स अहवाल' : 'दिनांक: ' + formatDate(fromDate) + ' ते ' + formatDate(toDate)) + (selectedUser !== 'all' ? '  |  ग्राहक: ' + (uniqueUsers.find(u => u[0] === selectedUser)?.[1] || '') : '')],
        [`डाऊनलोड दिनांक: ${day}/${month}/${year}   वेळ: ${downloadTimeStr}   पेमेंट फिल्टर: ${payFilter === 'paid' ? 'फक्त जमा' : payFilter === 'unpaid' ? 'फक्त बाकी' : 'सर्व'}`],
        [],
        ['--- सारांश (SUMMARY OVERVIEW) ---'],
        ['एकूण ऑर्डर्स', filtered.length, '', 'एकूण बिल रक्कम (₹)', total, '', 'जमा रक्कम (₹)', paidAmt, '', 'बाकी रक्कम (₹)', unpaidAmt],
        ['भाजीपाला विक्री', catTotals.vegetables, '', 'इंग्रजी भाज्या विक्री', catTotals.englishVegetables, '', 'फळे विक्री', catTotals.fruits],
        [],
      ];

      const headerLabels = [
        'अ.क्र.',
        'ऑर्डर क्र.',
        'तारीख',
        'वेळ',
        'हॉटेल / ग्राहक नाव',
        'मोबाईल नं.',
        'भाज्या व मालाचा तपशील',
        'एकूण प्रमाण (नग/कि.)',
        'बिल रक्कम (₹)',
        'पेमेंट स्थिती',
        'ऑर्डर स्थिती'
      ];

      const data: (string | number)[][] = sortedFiltered.map((o, idx) => {
        const custObj = users.find(u => u.id === o.userId);
        const displayName = o.hotelName ? `${o.hotelName} (${o.userName})` : o.userName;
        const phone = custObj?.phone || o.userPhone || '—';
        const itemsSummary = o.items.map(it => {
          const name = it.name[lang] || it.name.en;
          const unit = allProducts.find(p => p.id === it.itemId)?.unit || 'kg';
          const unitStr = lang === 'mr' ? (unit === 'kg' ? 'कि.' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit) : unit;
          return `${name}: ${it.quantity} ${unitStr}${it.price > 0 ? ` (₹${it.price})` : ''}`;
        }).join('; ');
        const totalQty = o.items.reduce((s, it) => s + it.quantity, 0);

        return [
          idx + 1,
          o.id,
          formatDate(o.date),
          new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          displayName,
          phone,
          itemsSummary,
          totalQty,
          o.totalAmount,
          o.paymentStatus === 'paid' ? '✅ जमा' : '❌ बाकी',
          o.status === 'approved' ? 'मंजूर' : o.status === 'rejected' ? 'नाकारली' : 'पेंडिंग',
        ];
      });

      await generateExcelReport({
        sheetName: 'विक्री अहवाल',
        titleRows,
        headerLabels,
        dataRows: data,
        summaryFooter: [
          ['एकूण बिल रक्कम (GRAND TOTAL):', total],
          ['जमा रक्कम (COLLECTED):', paidAmt],
          ['बाकी रक्कम (PENDING):', unpaidAmt],
        ],
        columnWidths: [8, 16, 14, 12, 28, 16, 45, 16, 16, 16, 16],
        fileName: `vaibhav-sales-report-${downloadDateStr}.xlsx`,
      });
    } catch (e) {
      console.error('Excel error:', e);
      showToast(`Excel download failed: ${e instanceof Error ? e.message : 'Unknown error'}`, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <PageTitle icon={<BarChart3 size={20} />} title={t('reports')} onBack={() => navigate('dashboard')} />
        <div className="flex gap-2">
          <button onClick={downloadExcel} className="btn-primary text-sm py-2 !bg-gradient-to-r !from-green-600 !to-emerald-700"><FileText size={14} /> Excel</button>
          <button onClick={downloadPdf} className="btn-primary text-sm py-2"><Download size={14} /> {t('downloadPdf')}</button>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-4 space-y-3 anim-fadeUp">
        <div className="flex gap-2 flex-wrap">
          {(['today', 'range', 'all'] as const).map(tp => (
            <button key={tp} onClick={() => setReportType(tp)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              reportType === tp ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-md' : 'bg-white/60 text-slate-600 border border-slate-200/60 hover:border-emerald-300'}`}>
              {tp === 'today' ? <Calendar size={13} /> : tp === 'range' ? <Filter size={13} /> : <Package size={13} />}
              {tp === 'today' ? t('todayReport') : tp === 'range' ? t('dateRangeReport') : t('all')}
            </button>
          ))}
        </div>
        {reportType === 'range' && (
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">{t('from')}</label><input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="input-modern text-xs py-1.5" /></div>
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">{t('to')}</label><input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="input-modern text-xs py-1.5" /></div>
          </div>
        )}
        {reportType !== 'all' && (
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">⏰ From</label><input type="time" value={fromTime} onChange={e => setFromTime(e.target.value)} className="input-modern text-xs py-1.5" /></div>
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">⏰ To</label><input type="time" value={toTime} onChange={e => setToTime(e.target.value)} className="input-modern text-xs py-1.5" /></div>
          </div>
        )}
      </div>

      <div className="glass-card rounded-2xl p-4 space-y-4 anim-fadeUp">
        <div className="flex items-center gap-3 flex-wrap">
          <select value={selectedUser} onChange={e => setSelectedUser(e.target.value)} className="input-modern py-2 px-3 w-auto min-w-[140px] text-xs font-bold">
            <option value="all">👤 {t('all')} ({dateFiltered.length})</option>
            {uniqueUsers.map(([uid, uname]) => <option key={uid} value={uid}>{uname}</option>)}
          </select>
          <select value={payFilter} onChange={e => setPayFilter(e.target.value as 'all' | 'paid' | 'unpaid')} className="input-modern py-2 px-3 w-auto min-w-[120px] text-xs font-bold">
            <option value="all">💰 {t('all')}</option>
            <option value="paid">✅ {t('paid')}</option>
            <option value="unpaid">❌ {t('unpaid')}</option>
          </select>
          {(selectedUser !== 'all' || payFilter !== 'all' || checkedCats.size > 0) && (
            <button onClick={() => { setSelectedUser('all'); setPayFilter('all'); setCheckedCats(new Set()); }} className="text-xs font-bold text-rose-500 bg-rose-50 px-3 py-2 rounded-xl hover:bg-rose-100">× Clear</button>
          )}
        </div>

        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">{t('categoryWise')}</p>
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'vegetables', emoji: '🥬', label: t('vegetables'), color: 'bg-green-500' },
              { key: 'englishVegetables', emoji: '🥦', label: t('englishVegetables'), color: 'bg-blue-500' },
              { key: 'fruits', emoji: '🍎', label: t('fruits'), color: 'bg-orange-500' },
            ].map(cat => {
              const checked = checkedCats.has(cat.key);
              return (
                <button key={cat.key} onClick={() => toggleCat(cat.key)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all active:scale-95 ${
                    checked ? `${cat.color} text-white shadow-md` : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                  <span className={`w-4 h-4 rounded border-2 flex items-center justify-center ${checked ? 'border-white/50 bg-white/20' : 'border-slate-300'}`}>
                    {checked && <Check size={10} />}
                  </span>
                  <span className="text-lg">{cat.emoji}</span> {cat.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section tabs: ऑर्डर / अकाऊंटिंग */}
      <div className="flex bg-slate-100/80 rounded-2xl p-1.5 gap-1">
        <button onClick={() => setReportSection('orders')} className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 ${reportSection === 'orders' ? 'bg-white shadow-md text-emerald-700' : 'text-slate-400 hover:text-slate-600'}`}>
          <ClipboardList size={16} /> {lang === 'mr' ? 'ऑर्डर' : lang === 'hi' ? 'ऑर्डर' : 'Orders'}
        </button>
        <button onClick={() => setReportSection('accounting')} className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 ${reportSection === 'accounting' ? 'bg-white shadow-md text-emerald-700' : 'text-slate-400 hover:text-slate-600'}`}>
          <IndianRupee size={16} /> {lang === 'mr' ? 'अकाऊंटिंग' : lang === 'hi' ? 'अकाउंटिंग' : 'Accounting'}
        </button>
      </div>

      {/* ═══ ORDERS Section ═══ */}
      {reportSection === 'orders' && <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger">
          <StatCard icon={<Package size={18} />} label={t('totalOrders')} value={filtered.length} gradient="from-blue-500 to-indigo-600 shadow-blue-500/25" />
          <StatCard icon={<TrendingUp size={18} />} label={t('totalAmount')} value={`₹${total.toLocaleString()}`} gradient="from-emerald-500 to-green-600 shadow-emerald-500/25" />
          <StatCard icon={<CheckCircle size={18} />} label={t('collectedAmount')} value={`₹${paidAmt.toLocaleString()}`} gradient="from-teal-500 to-cyan-600 shadow-teal-500/25" />
          <StatCard icon={<AlertCircle size={18} />} label={t('pendingAmount')} value={`₹${unpaidAmt.toLocaleString()}`} gradient="from-rose-500 to-red-600 shadow-rose-500/25" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[{ k: 'vegetables', e: '🥬', v: catTotals.vegetables, c: 'from-green-50 to-emerald-50 border-green-200/50 text-green-800' }, { k: 'englishVegetables', e: '🥦', v: catTotals.englishVegetables, c: 'from-blue-50 to-indigo-50 border-blue-200/50 text-blue-800' }, { k: 'fruits', e: '🍎', v: catTotals.fruits, c: 'from-orange-50 to-amber-50 border-orange-200/50 text-orange-800' }].map(c => (
            <div key={c.k} className={`p-4 rounded-xl bg-gradient-to-r ${c.c} border flex items-center gap-3`}>
              <span className="text-2xl">{c.e}</span>
              <div><p className="text-xs font-bold">{t(c.k)}</p><p className="text-xl font-extrabold">₹{c.v.toLocaleString()}</p></div>
            </div>
          ))}
        </div>

        {selectedUser === 'all' && userSummary.length > 0 && (
          <div className="glass-card rounded-2xl p-5 overflow-x-auto anim-fadeUp">
            <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2"><Users size={16} className="text-emerald-500" /> User Summary</h3>
            <table className="w-full text-xs min-w-[550px]">
              <thead><tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="pb-2">{t('customerName')}</th><th className="pb-2 text-center">#</th><th className="pb-2 text-center">🥬</th><th className="pb-2 text-center">🥦</th><th className="pb-2 text-center">🍎</th><th className="pb-2 text-right">{t('total')}</th><th className="pb-2 text-right text-emerald-600">{t('paid')}</th><th className="pb-2 text-right text-rose-600">{t('unpaid')}</th>
              </tr></thead>
              <tbody>{userSummary.map(u => (
                <tr key={u.userId} className="border-b border-slate-50 hover:bg-emerald-50/30 cursor-pointer" onClick={() => setSelectedUser(u.userId)}>
                  <td className="py-2 font-semibold text-slate-700 flex items-center gap-1.5"><div className="w-6 h-6 rounded bg-gradient-to-br from-emerald-400 to-green-500 flex items-center justify-center text-white text-[9px] font-bold">{u.name[0]}</div>{u.name}</td>
                  <td className="py-2 text-center font-bold text-slate-600">{u.orders}</td>
                  <td className="py-2 text-center text-green-700">₹{u.veg.toLocaleString()}</td>
                  <td className="py-2 text-center text-blue-700">₹{u.eng.toLocaleString()}</td>
                  <td className="py-2 text-center text-orange-700">₹{u.fruit.toLocaleString()}</td>
                  <td className="py-2 text-right font-bold">₹{u.total.toLocaleString()}</td>
                  <td className="py-2 text-right font-bold text-emerald-600">₹{u.paid.toLocaleString()}</td>
                  <td className="py-2 text-right font-bold text-rose-600">{u.unpaid > 0 ? `₹${u.unpaid.toLocaleString()}` : '—'}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}

        <div className="glass-card rounded-2xl p-5 overflow-x-auto anim-fadeUp">
          <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
            <ClipboardList size={16} className="text-emerald-500" /> {t('orders')} ({filtered.length})
            {selectedUser !== 'all' && <button onClick={() => setSelectedUser('all')} className="ml-2 text-[10px] text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg hover:bg-emerald-100">× {t('all')}</button>}
          </h3>
          <table className="w-full text-xs min-w-[650px]">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
              <th className="pb-2">{t('orderNumber')}</th><th className="pb-2">{t('date')}</th><th className="pb-2">{t('customerName')}</th><th className="pb-2">{t('items')}</th><th className="pb-2 text-right">{t('total')}</th><th className="pb-2 text-center">{t('payment')}</th><th className="pb-2 text-center">{t('action')}</th>
            </tr></thead>
            <tbody>{filtered.length === 0 ? <tr><td colSpan={7} className="text-center py-10 text-slate-400">{t('noData')}</td></tr> :
              sortedFiltered.map(o => {
                const hotel = o.hotelName || users?.find(u => u.id === o.userId)?.hotelName;
                return (
                <tr key={o.id} className="border-b border-slate-50 hover:bg-emerald-50/30">
                  <td className="py-2 font-mono text-[10px] font-bold text-emerald-600">{o.id}</td>
                  <td className="py-2 text-slate-500 text-[10px]">{formatDate(o.date)} {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="py-2 font-medium text-slate-700">
                    <div>{o.userName}</div>
                    {hotel && (
                      <div className="text-[10px] text-emerald-700 flex items-center gap-1 font-semibold">
                        <Building2 size={9} /> {hotel}
                      </div>
                    )}
                  </td>
                  <td className="py-2 text-slate-500 max-w-[140px] truncate">{o.items.map(i => `${i.name[lang]}(${i.quantity})`).join(', ')}</td>
                  <td className="py-2 text-right font-bold">₹{o.totalAmount}</td>
                  <td className="py-2 text-center"><PayBadge status={o.paymentStatus} t={t} /></td>
                  <td className="py-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {onOpenInvoice && (
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(o)}
                          className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[9px] font-bold border border-emerald-200 transition-all flex items-center gap-0.5 active:scale-95"
                          title="मराठी बिल पहा"
                        >
                          <FileText size={10} /> {lang === 'mr' ? 'बिल' : 'Bill'}
                        </button>
                      )}
                      {onOpenWhatsApp && (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(o)}
                          className="px-2 py-1 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[9px] font-bold shadow-sm transition-all flex items-center gap-0.5 active:scale-95"
                          title="व्हॉट्सॲपवर पाठवा"
                        >
                          <Share2 size={10} /> WA
                        </button>
                      )}
                      <button onClick={() => onTogglePayment(o.id)} className={`px-2 py-1 rounded-lg text-[9px] font-bold transition-all active:scale-95 flex items-center gap-0.5 ${
                        o.paymentStatus === 'paid' ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'}`}>
                        <IndianRupee size={10} /> {o.paymentStatus === 'paid' ? t('paid') : t('markAsPaid')}
                      </button>
                    </div>
                  </td>
                </tr>
              );})}</tbody>
            {filtered.length > 0 && <tfoot><tr className="font-bold text-emerald-700"><td colSpan={4} className="pt-2 text-right text-xs">{t('total')}:</td><td className="pt-2 text-right text-xs">₹{total.toLocaleString()}</td><td colSpan={2} /></tr></tfoot>}
          </table>
        </div>
      </>}

      {/* ═══ ACCOUNTING Section ═══ */}
      {reportSection === 'accounting' && <>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 stagger">
          <div className="glass-card rounded-2xl p-6 anim-fadeUp border-l-4 border-emerald-400">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center text-white shadow-lg"><CheckCircle size={22} /></div>
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">{t('collectedAmount')}</p>
                <p className="text-3xl font-extrabold text-emerald-700">₹{paidAmt.toLocaleString()}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500">{filtered.filter(o => o.paymentStatus === 'paid').length} {t('orders')} {t('paid')}</p>
          </div>
          <div className="glass-card rounded-2xl p-6 anim-fadeUp border-l-4 border-rose-400">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center text-white shadow-lg"><AlertCircle size={22} /></div>
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">{t('pendingAmount')}</p>
                <p className="text-3xl font-extrabold text-rose-700">₹{unpaidAmt.toLocaleString()}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500">{filtered.filter(o => o.paymentStatus === 'unpaid').length} {t('orders')} {t('unpaid')}</p>
          </div>
        </div>
        {userSummary.length > 0 && (
          <div className="glass-card rounded-2xl p-5 overflow-x-auto anim-fadeUp">
            <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2"><IndianRupee size={16} className="text-emerald-500" /> {lang === 'mr' ? 'युजर वाईज हिशेब' : 'User-wise Accounting'}</h3>
            <table className="w-full text-xs min-w-[400px]">
              <thead><tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <th className="pb-2">{t('customerName')}</th><th className="pb-2 text-center">{t('orders')}</th><th className="pb-2 text-right">{t('total')}</th><th className="pb-2 text-right text-emerald-600">{t('paid')}</th><th className="pb-2 text-right text-rose-600">{t('unpaid')}</th>
              </tr></thead>
              <tbody>{userSummary.map(u => (
                <tr key={u.userId} className="border-b border-slate-50 hover:bg-emerald-50/30 cursor-pointer" onClick={() => setSelectedUser(u.userId)}>
                  <td className="py-2.5 font-semibold text-slate-700 flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400 to-green-500 flex items-center justify-center text-white text-[9px] font-bold">{u.name[0]}</div>{u.name}</td>
                  <td className="py-2.5 text-center font-bold text-slate-600">{u.orders}</td>
                  <td className="py-2.5 text-right font-bold">₹{u.total.toLocaleString()}</td>
                  <td className="py-2.5 text-right font-bold text-emerald-600">₹{u.paid.toLocaleString()}</td>
                  <td className="py-2.5 text-right font-bold text-rose-600">{u.unpaid > 0 ? `₹${u.unpaid.toLocaleString()}` : '—'}</td>
                </tr>))}</tbody>
              <tfoot><tr className="font-bold border-t-2 border-slate-200">
                <td className="pt-2">{t('total')}</td><td className="pt-2 text-center">{userSummary.reduce((s, u) => s + u.orders, 0)}</td>
                <td className="pt-2 text-right">₹{total.toLocaleString()}</td><td className="pt-2 text-right text-emerald-600">₹{paidAmt.toLocaleString()}</td><td className="pt-2 text-right text-rose-600">₹{unpaidAmt.toLocaleString()}</td>
              </tr></tfoot>
            </table>
          </div>
        )}
      </>}

      {/* Hidden print-ready container for 100% professional PDF export with perfect Marathi support */}
      <div style={{ position: 'absolute', left: '-9999px', top: 0, width: '900px' }}>
        <div id="admin-report-pdf-preview" style={{ background: '#ffffff', color: '#0f172a', padding: '32px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
          {/* Header Banner */}
          <div style={{ background: '#065f46', color: '#ffffff', padding: '20px 24px', borderRadius: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1 style={{ fontSize: '20px', fontWeight: 'bold', margin: '0 0 4px 0' }}>{lang === 'mr' ? 'वैभव फ्रुट & व्हेजीटेबल सप्लायर, मानवत' : 'Vaibhav Fruit & Vegetable Supplier, Manwat'}</h1>
              <p style={{ fontSize: '12px', color: '#d1fae5', margin: 0 }}>{lang === 'mr' ? 'मोबा. ९८२२८५१४१० / ९४२२८७७५४३  |  हॉटेल, मेस व केटरर्स अधिकृत भाजीपाला पुरवठादार' : 'Mob: 9822851410 / 9422877543  |  Hotel, Mess & Caterers Vegetable Supplies'}</p>
            </div>
            <div style={{ textAlign: 'right', fontSize: '11px', color: '#ffffff', opacity: 0.9 }}>
              <div>{lang === 'mr' ? 'डाऊनलोड दिनांक' : 'Downloaded'}: {new Date().toLocaleDateString('en-IN')}</div>
              <div>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</div>
            </div>
          </div>

          {/* Report Title & Subtitle */}
          <div style={{ marginBottom: '16px', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#0f172a', margin: '0 0 4px 0' }}>
              {reportType === 'today' ? (lang === 'mr' ? 'आजचा विक्री अहवाल' : 'Today\'s Sales Report') : reportType === 'all' ? (lang === 'mr' ? 'सर्व ऑर्डर्स अहवाल' : 'All Orders Report') : (lang === 'mr' ? `दिनांक: ${formatDate(fromDate)} ते ${formatDate(toDate)}` : `Date Range: ${formatDate(fromDate)} to ${formatDate(toDate)}`)}
            </h2>
            {selectedUser !== 'all' && (
              <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
                {lang === 'mr' ? 'ग्राहक' : 'Customer'}: {uniqueUsers.find(u => u[0] === selectedUser)?.[1] || ''}
              </div>
            )}
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              {lang === 'mr' ? 'वेळ' : 'Time'}: {fromTime} - {toTime}  |  {lang === 'mr' ? 'पेमेंट फिल्टर' : 'Payment'}: {t(payFilter)}  |  {lang === 'mr' ? 'एकूण ऑर्डर्स' : 'Total Orders'}: {filtered.length}
            </div>
          </div>

          {/* Summary KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
            <div style={{ background: '#f0fdf4', border: '1px solid #10b981', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#047857', fontWeight: 'bold' }}>{lang === 'mr' ? 'एकूण ऑर्डर्स' : 'Total Orders'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#065f46', marginTop: '4px' }}>{filtered.length}</div>
            </div>
            <div style={{ background: '#f0fdf4', border: '1px solid #10b981', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#047857', fontWeight: 'bold' }}>{lang === 'mr' ? 'एकूण बिल रक्कम' : 'Grand Total'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#065f46', marginTop: '4px' }}>₹{total.toLocaleString('en-IN')}</div>
            </div>
            <div style={{ background: '#f0fdf4', border: '1px solid #10b981', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#047857', fontWeight: 'bold' }}>{lang === 'mr' ? 'जमा रक्कम' : 'Collected'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#065f46', marginTop: '4px' }}>₹{paidAmt.toLocaleString('en-IN')}</div>
            </div>
            <div style={{ background: '#fef2f2', border: '1px solid #ef4444', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#b91c1c', fontWeight: 'bold' }}>{lang === 'mr' ? 'बाकी रक्कम' : 'Pending'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#991b1b', marginTop: '4px' }}>₹{unpaidAmt.toLocaleString('en-IN')}</div>
            </div>
          </div>

          {/* Table */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '20px' }}>
            <thead>
              <tr style={{ background: '#065f46', color: '#ffffff' }}>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'अ.क्र.' : 'Sr'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'ऑर्डर क्र.' : 'Order #'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'तारीख व वेळ' : 'Date & Time'}</th>
                <th style={{ padding: '8px', textAlign: 'left', border: '1px solid #047857' }}>{lang === 'mr' ? 'ग्राहक नाव' : 'Customer'}</th>
                <th style={{ padding: '8px', textAlign: 'left', border: '1px solid #047857' }}>{lang === 'mr' ? 'भाज्या व तपशील' : 'Items & Details'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'नग' : 'Qty'}</th>
                <th style={{ padding: '8px', textAlign: 'right', border: '1px solid #047857' }}>{lang === 'mr' ? 'रक्कम (₹)' : 'Amount'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'पेमेंट' : 'Payment'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'स्थिती' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {sortedFiltered.map((o, idx) => {
                const displayName = o.hotelName ? `${o.hotelName} (${o.userName})` : o.userName;
                const itemsSummary = o.items.map(it => {
                  const name = it.name[lang] || it.name.en;
                  const unit = allProducts.find(p => p.id === it.itemId)?.unit || 'kg';
                  const unitStr = lang === 'mr' ? (unit === 'kg' ? 'कि.' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit) : unit;
                  return `${name}: ${it.quantity} ${unitStr}${it.price > 0 ? ` (@₹${it.price})` : ''}`;
                }).join(', ');
                const totalQty = o.items.reduce((s, it) => s + it.quantity, 0);

                return (
                  <tr key={o.id} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{idx + 1}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 'bold' }}>{o.id}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', whiteSpace: 'nowrap' }}>{formatDate(o.date)}<br/><span style={{ fontSize: '9px', color: '#64748b' }}>{new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span></td>
                    <td style={{ padding: '6px 8px', textAlign: 'left', border: '1px solid #cbd5e1', fontWeight: '500' }}>{displayName}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'left', border: '1px solid #cbd5e1' }}>{itemsSummary}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{totalQty}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', border: '1px solid #cbd5e1', fontWeight: 'bold' }}>₹{o.totalAmount.toLocaleString('en-IN')}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', color: o.paymentStatus === 'paid' ? '#047857' : '#b91c1c', fontWeight: 'bold' }}>
                      {o.paymentStatus === 'paid' ? (lang === 'mr' ? 'जमा' : 'Paid') : (lang === 'mr' ? 'बाकी' : 'Unpaid')}
                    </td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                      {o.status === 'approved' ? (lang === 'mr' ? 'मंजूर' : 'Approved') : o.status === 'rejected' ? (lang === 'mr' ? 'नाकारली' : 'Rejected') : (lang === 'mr' ? 'पेंडिंग' : 'Pending')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: '#ecfdf5', fontWeight: 'bold', color: '#065f46' }}>
                <td colSpan={6} style={{ padding: '8px', textAlign: 'right', border: '1px solid #10b981' }}>{lang === 'mr' ? 'एकूण (Grand Total):' : 'GRAND TOTAL:'}</td>
                <td style={{ padding: '8px', textAlign: 'right', border: '1px solid #10b981', fontSize: '12px' }}>₹{total.toLocaleString('en-IN')}</td>
                <td colSpan={2} style={{ padding: '8px', textAlign: 'center', border: '1px solid #10b981', fontSize: '10px' }}>
                  {lang === 'mr' ? `जमा: ₹${paidAmt.toLocaleString('en-IN')} | बाकी: ₹${unpaidAmt.toLocaleString('en-IN')}` : `Paid: ₹${paidAmt.toLocaleString('en-IN')} | Pending: ₹${unpaidAmt.toLocaleString('en-IN')}`}
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Footer Branding */}
          <div style={{ textAlign: 'center', fontSize: '10px', color: '#94a3b8', borderTop: '1px solid #e2e8f0', paddingTop: '12px', marginTop: '30px' }}>
            {lang === 'mr' ? 'वैभव फ्रुट & व्हेजीटेबल सप्लायर — मानवत | संगणकीकृत अधिकृत अहवाल' : 'Vaibhav Fruit & Vegetable Supplier — Manwat | Computerized Official Report'}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   PROFILE PAGE — Edit Profile + Change Password
   ================================================================ */
function ProfilePage({ user, t, lang = 'mr', navigate, onChangePassword, onUpdateProfile, showToast }: {
  user: User; t: (k: string) => string; lang?: Language; navigate: (tab: string) => void;
  onChangePassword: (userId: string, oldPw: string, newPw: string) => boolean;
  onUpdateProfile: (userId: string, data: { name?: string; username?: string; phone?: string; email?: string; hotelName?: string; address?: string }) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [editName, setEditName] = useState(user.name);
  const [editUsername, setEditUsername] = useState(user.username);
  const [editPhone, setEditPhone] = useState(user.phone);
  const [editEmail, setEditEmail] = useState(user.email || '');
  const [editHotelName, setEditHotelName] = useState(user.hotelName || '');
  const [editAddress, setEditAddress] = useState(user.address || '');
  const [editing, setEditing] = useState(false);

  const handlePwSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw !== confirmPw) { showToast(t('passwordMismatch'), 'error'); return; }
    if (newPw.length < 4) { showToast('Min 4 characters', 'error'); return; }
    const ok = onChangePassword(user.id, currentPw, newPw);
    if (ok) { showToast(t('passwordChanged'), 'success'); setCurrentPw(''); setNewPw(''); setConfirmPw(''); }
    else { showToast(t('wrongPassword'), 'error'); }
  };

  const handleProfileSave = () => {
    if (!editName.trim()) { showToast('Name required', 'error'); return; }
    if (!editUsername.trim()) { showToast('Username required', 'error'); return; }
    const cleanPhone = editPhone.replace(/\D/g, '').slice(0, 10);
    if (cleanPhone && cleanPhone.length !== 10) {
      showToast('⚠️ मोबाईल नंबर बरोबर १० अंकी असावा (उदा. 9876543210)', 'error');
      return;
    }
    onUpdateProfile(user.id, {
      name: editName.trim(),
      username: editUsername.trim(),
      phone: cleanPhone,
      email: editEmail.trim(),
      hotelName: editHotelName.trim(),
      address: editAddress.trim(),
    });
    setEditing(false);
  };

  return (
    <div className="space-y-6">
      <PageTitle icon={<UserCog size={20} />} title={t('profile')} onBack={() => navigate('dashboard')} />

      <div className="glass-card rounded-2xl p-6 anim-fadeUp">
        <div className="flex items-start gap-4 mb-5">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-400 to-green-600 flex items-center justify-center text-white text-3xl font-bold shadow-lg shadow-emerald-500/25 flex-shrink-0">
            {user.name[0]}
          </div>
          <div className="flex-1 min-w-0">
            {!editing ? (
              <>
                <p className="text-xl font-extrabold text-slate-800">{user.name}</p>
                {user.hotelName && (
                  <p className="text-sm font-bold text-emerald-700 flex items-center gap-1.5 mt-0.5">
                    <Building2 size={15} className="text-emerald-600" /> {user.hotelName}
                  </p>
                )}
                <p className="text-xs text-slate-400">@{user.username}</p>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <span className="text-xs text-emerald-600 font-medium flex items-center gap-1 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    <BadgeCheck size={13} /> {user.role === 'admin' ? t('admin') : t('user')}
                  </span>
                  {user.phone && (
                    <span className="text-xs text-slate-600 flex items-center gap-1 bg-slate-50 px-2.5 py-0.5 rounded-full border border-slate-200">
                      <Phone size={12} className="text-slate-400" /> {user.phone}
                    </span>
                  )}
                  {user.email ? (
                    <span className="text-xs text-slate-900 font-bold flex items-center gap-1 bg-slate-50 px-2.5 py-0.5 rounded-full border border-slate-200">
                      <Mail size={12} className="text-slate-900" /> {user.email}
                    </span>
                  ) : user.role === 'admin' ? (
                    <span className="text-xs text-slate-500 font-medium flex items-center gap-1 bg-slate-50 px-2.5 py-0.5 rounded-full border border-slate-200">
                      <Mail size={12} className="text-slate-400" /> ईमेल: ब्लँक (रिकामा)
                    </span>
                  ) : null}
                </div>
                {user.address && (
                  <p className="text-xs text-slate-500 mt-2 bg-slate-50/70 p-2 rounded-xl border border-slate-100">
                    📍 {user.address}
                  </p>
                )}
                <button onClick={() => setEditing(true)} className="mt-3 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-all flex items-center gap-1 active:scale-95">
                  <UserCog size={13} /> {t('edit')}
                </button>
              </>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">{t('name')} *</label>
                  <input value={editName} onChange={e => setEditName(e.target.value)} className="input-modern text-sm py-2" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-700 mb-1 uppercase flex items-center gap-1">
                    <Building2 size={12} /> हॉटेल / मेस / फर्मचे नाव (Hotel Name)
                  </label>
                  <input
                    value={editHotelName}
                    onChange={e => setEditHotelName(e.target.value)}
                    className="input-modern text-sm py-2 border-emerald-300 focus:border-emerald-500"
                    placeholder="उदा. हॉटेल मराठा पॅलेस, पुणे"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">{t('username')} *</label>
                  <input value={editUsername} onChange={e => setEditUsername(e.target.value)} className="input-modern text-sm py-2" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">
                    {t('phone')} (१० अंकी मोबाईल नंबर)
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={editPhone}
                      onChange={e => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="input-modern text-sm py-2 tracking-wider pr-14"
                      placeholder="9876543210"
                    />
                    <span className="absolute right-3 top-2.5 text-[11px] font-bold text-slate-400">
                      {editPhone.length}/10
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">फक्त १० अंकी मोबाईल नंबर टाका.</p>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">{t('email')} (Google Login)</label>
                  <input type="email" value={editEmail} onChange={e => setEditEmail(e.target.value)} className="input-modern text-sm py-2" placeholder="user@gmail.com" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">पत्ता / डिलिव्हरी ठिकाण (Address)</label>
                  <input value={editAddress} onChange={e => setEditAddress(e.target.value)} className="input-modern text-sm py-2" placeholder="उदा. शॉप नं. ४, लक्ष्मी रोड" />
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={handleProfileSave} className="btn-primary text-xs py-2"><Check size={14} /> {t('save')}</button>
                  <button
                    onClick={() => {
                      setEditing(false);
                      setEditName(user.name);
                      setEditUsername(user.username);
                      setEditPhone(user.phone);
                      setEditEmail(user.email || '');
                      setEditHotelName(user.hotelName || '');
                      setEditAddress(user.address || '');
                    }}
                    className="px-4 py-2 rounded-xl border-2 border-slate-200 text-slate-500 text-xs font-semibold hover:bg-slate-50"
                  >
                    {t('cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-6 anim-fadeUp">
        <h3 className="text-base font-bold text-slate-800 mb-5 flex items-center gap-2">
          <KeyRound size={18} className="text-emerald-500" /> {t('changePassword')}
        </h3>
        <form onSubmit={handlePwSubmit} className="space-y-4 max-w-md">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('currentPassword')}</label>
            <PasswordInput value={currentPw} onChange={setCurrentPw} placeholder={t('currentPassword')} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('newPassword')}</label>
            <PasswordInput value={newPw} onChange={setNewPw} placeholder={t('newPassword')} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5 uppercase tracking-wider">{t('confirmPassword')}</label>
            <PasswordInput value={confirmPw} onChange={setConfirmPw} placeholder={t('confirmPassword')} required />
          </div>
          <button type="submit" className="btn-primary">
            <KeyRound size={16} /> {t('changePassword')}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ================================================================
   ORDER STATUS ALERT BANNER (FOR REAL-TIME APPROVAL / REJECTION)
   ================================================================ */
function OrderStatusAlertBanner({
  alert,
  lang,
  onOpenInvoice,
  onOpenWhatsApp,
  onDismiss,
  navigate,
}: {
  alert: OrderStatusAlert;
  lang: Language;
  onOpenInvoice?: (order: Order) => void;
  onOpenWhatsApp?: (order: Order) => void;
  onDismiss: (orderId: string) => void;
  navigate: (tab: string) => void;
  key?: React.Key;
}) {
  const isApproved = alert.newStatus === 'approved';

  return (
    <div
      className={`relative overflow-hidden rounded-2xl p-4 md:p-5 border-2 shadow-xl transition-all anim-scaleIn ${
        isApproved
          ? 'bg-gradient-to-br from-emerald-50 via-teal-50/70 to-emerald-100/60 border-emerald-400 text-emerald-950 shadow-emerald-600/10'
          : 'bg-gradient-to-br from-rose-50 via-red-50/70 to-rose-100/60 border-rose-400 text-rose-950 shadow-rose-600/10'
      }`}
    >
      <div
        className={`absolute -top-6 -right-6 w-36 h-36 rounded-full blur-2xl opacity-40 pointer-events-none ${
          isApproved ? 'bg-emerald-400' : 'bg-rose-400'
        }`}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-lg ${
              isApproved
                ? 'bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-emerald-500/30 ring-4 ring-emerald-200/60'
                : 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-500/30 ring-4 ring-rose-200/60'
            }`}
          >
            {isApproved ? (
              <CheckCircle size={26} className="animate-pulse" />
            ) : (
              <XCircle size={26} className="animate-pulse" />
            )}
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wide shadow-xs ${
                  isApproved
                    ? 'bg-emerald-200/90 text-emerald-900 border border-emerald-300'
                    : 'bg-rose-200/90 text-rose-900 border border-rose-300'
                }`}
              >
                {isApproved
                  ? '🎉 ' + (lang === 'mr' ? 'ऑर्डर मंजूर!' : lang === 'hi' ? 'ऑर्डर स्वीकृत!' : 'Order Approved!')
                  : '⚠️ ' + (lang === 'mr' ? 'ऑर्डर नाकारली!' : lang === 'hi' ? 'ऑर्डर अस्वीकृत!' : 'Order Rejected!')}
              </span>
              <span className="font-mono text-xs font-bold text-slate-700 bg-white/90 px-2 py-0.5 rounded-md border border-slate-200/80 shadow-xs">
                #{alert.orderId}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                • {formatDate(alert.date)}
              </span>
            </div>

            <p className="text-base md:text-lg font-black tracking-tight text-slate-900">
              {isApproved
                ? (lang === 'mr'
                    ? `तुमची ऑर्डर #${alert.orderId} ॲडमिनने मंजूर केली आहे!`
                    : lang === 'hi'
                    ? `आपका ऑर्डर #${alert.orderId} एडमिन द्वारा स्वीकृत कर दिया गया है!`
                    : `Your order #${alert.orderId} has been approved by admin!`)
                : (lang === 'mr'
                    ? `तुमची ऑर्डर #${alert.orderId} ॲडमिनने नाकारली आहे.`
                    : lang === 'hi'
                    ? `आपका ऑर्डर #${alert.orderId} एडमिन द्वारा अस्वीकृत कर दिया गया है।`
                    : `Your order #${alert.orderId} was rejected by admin.`)}
            </p>

            <div className="text-xs md:text-sm text-slate-700 mt-1 font-medium leading-relaxed">
              {isApproved ? (
                <span>
                  {lang === 'mr' ? 'एकूण रक्कम:' : lang === 'hi' ? 'कुल राशि:' : 'Total Amount:'}{' '}
                  <span className="text-emerald-700 font-black text-sm">₹{alert.totalAmount.toLocaleString()}</span>
                  <span className="text-emerald-800 ml-1.5 font-semibold">
                    {lang === 'mr' ? '— माल वेळेवर पाठवला जाईल.' : lang === 'hi' ? '— माल समय पर भेजा जाएगा।' : '— Goods will be delivered.'}
                  </span>
                </span>
              ) : (
                <span>
                  {lang === 'mr'
                    ? 'काही अडचण असल्यास ॲडमिनशी संपर्क साधा किंवा नवीन ऑर्डर द्या.'
                    : lang === 'hi'
                    ? 'समस्या होने पर एडमिन से संपर्क करें या नया ऑर्डर दें।'
                    : 'Please contact admin or place a new order.'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-center flex-wrap pt-1 md:pt-0">
          {isApproved && onOpenInvoice && (
            <button
              type="button"
              onClick={() => onOpenInvoice(alert.order)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/25 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <FileText size={15} />
              <span>{lang === 'mr' ? 'मराठी बिल पहा' : lang === 'hi' ? 'बिल देखें' : 'View Bill'}</span>
            </button>
          )}

          {isApproved && onOpenWhatsApp && (
            <button
              type="button"
              onClick={() => onOpenWhatsApp(alert.order)}
              className="px-3.5 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white font-bold text-xs shadow-md shadow-green-500/25 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 size={15} />
              <span>WhatsApp</span>
            </button>
          )}

          {!isApproved && (
            <button
              type="button"
              onClick={() => navigate('newOrder')}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-600/25 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ShoppingBag size={15} />
              <span>{lang === 'mr' ? 'नवीन ऑर्डर द्या' : lang === 'hi' ? 'नया ऑर्डर दें' : 'Place Order'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onDismiss(alert.orderId)}
            className="px-3.5 py-2 rounded-xl bg-white/95 border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs active:scale-95 transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
            title={lang === 'mr' ? 'समजले' : 'Dismiss'}
          >
            <Check size={15} className="text-slate-500" />
            <span>{lang === 'mr' ? 'समजले' : lang === 'hi' ? 'ठीक है' : 'Dismiss'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   USER DASHBOARD
   ================================================================ */
function UserDash({
  orders,
  currentUser,
  t,
  lang,
  navigate,
  onOpenInvoice,
  onOpenWhatsApp,
  statusAlerts = [],
  onDismissAlert,
  onClearAllAlerts,
}: SharedProps & {
  currentUser: User;
  onOpenInvoice?: (order: Order) => void;
  onOpenWhatsApp?: (order: Order) => void;
  statusAlerts?: OrderStatusAlert[];
  onDismissAlert?: (orderId: string) => void;
  onClearAllAlerts?: () => void;
}) {
  const my = orders.filter(o => o.userId === currentUser.id);
  const totalSpent = my.filter(o => o.status === 'approved').reduce((s, o) => s + o.totalAmount, 0);
  const paid = my.filter(o => o.paymentStatus === 'paid').reduce((s, o) => s + o.totalAmount, 0);
  const pendPay = my.filter(o => o.paymentStatus === 'unpaid' && o.status === 'approved').reduce((s, o) => s + o.totalAmount, 0);
  const pendOrd = my.filter(o => o.status === 'pending').length;

  return (
    <div className="space-y-6">
      <PageTitle icon={<Sparkles size={20} />} title={t('dashboard')} />

      {/* Prominent Visual Indicators for Recent Status Changes (Approved / Rejected) */}
      {statusAlerts && statusAlerts.length > 0 && (
        <div className="space-y-3 anim-fadeUp">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
              <Bell size={16} className="text-emerald-600 animate-bounce" />
              <span>{lang === 'mr' ? 'नवीन ऑर्डर स्थिती सूचना' : lang === 'hi' ? 'नए ऑर्डर स्थिति अपडेट्स' : 'New Order Status Updates'}</span>
              <span className="bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                {statusAlerts.length}
              </span>
            </h3>
            {statusAlerts.length > 1 && onClearAllAlerts && (
              <button
                type="button"
                onClick={onClearAllAlerts}
                className="text-xs text-slate-500 hover:text-slate-800 font-semibold underline decoration-dotted cursor-pointer"
              >
                {lang === 'mr' ? 'सर्व क्लिअर करा' : lang === 'hi' ? 'सभी हटाएं' : 'Clear All'}
              </button>
            )}
          </div>
          {statusAlerts.map(alert => (
            <OrderStatusAlertBanner
              key={alert.orderId}
              alert={alert}
              lang={lang}
              onOpenInvoice={onOpenInvoice}
              onOpenWhatsApp={onOpenWhatsApp}
              onDismiss={onDismissAlert || (() => {})}
              navigate={navigate}
            />
          ))}
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 p-6 md:p-8 text-white shadow-xl shadow-emerald-500/15 anim-fadeUp">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/3" />
        <div className="absolute bottom-0 left-0 w-40 h-40 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/4" />
        <div className="relative z-10">
          <p className="text-emerald-100 text-sm mb-1">{t('welcome')},</p>
          <p className="text-3xl font-extrabold tracking-tight">{currentUser.name} 👋</p>
          {currentUser.hotelName && (
            <p className="text-emerald-100 text-sm font-semibold flex items-center gap-1.5 mt-1">
              <Building2 size={15} /> {currentUser.hotelName}
            </p>
          )}
        </div>
      </div>

      <div>
        <h3 className="text-base font-bold text-slate-800 mb-3 flex items-center gap-2">{t('quickActions')}</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger">
          <DashCard icon={<ShoppingBag size={22} />} label={t('newOrder')} value="🛒" subLabel={t('placeOrder')} gradient="from-emerald-500 to-green-600" onClick={() => navigate('newOrder')} />
          <DashCard icon={<Package size={22} />} label={t('myOrders')} value={my.length} subLabel={t('orders')} gradient="from-blue-500 to-indigo-600" onClick={() => navigate('myOrders')} />
          <DashCard icon={<CircleDollarSign size={22} />} label={t('myPayments')} value={`₹${pendPay.toLocaleString()}`} subLabel={t('pendingPayment')} gradient="from-amber-500 to-orange-600" onClick={() => navigate('myPayments')} />
          <DashCard icon={<BarChart3 size={22} />} label={t('allReports')} value={`₹${totalSpent.toLocaleString()}`} subLabel={t('totalAmount')} gradient="from-violet-500 to-purple-600" onClick={() => navigate('reports')} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 stagger">
        <StatCard icon={<Package size={18} />} label={t('totalOrders')} value={my.length} gradient="from-blue-500 to-indigo-600 shadow-blue-500/25" onClick={() => navigate('myOrders')} />
        <StatCard icon={<Clock size={18} />} label={t('pending')} value={pendOrd} gradient="from-amber-500 to-orange-600 shadow-amber-500/25" onClick={() => navigate('myOrders')} />
        <StatCard icon={<CheckCircle size={18} />} label={t('completedPayment')} value={`₹${paid.toLocaleString()}`} gradient="from-emerald-500 to-green-600 shadow-emerald-500/25" onClick={() => navigate('myPayments')} />
        <StatCard icon={<AlertCircle size={18} />} label={t('pendingPayment')} value={`₹${pendPay.toLocaleString()}`} gradient="from-rose-500 to-red-600 shadow-rose-500/25" onClick={() => navigate('myPayments')} />
      </div>

      <div className="glass-card rounded-2xl p-5 anim-fadeUp">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2"><Clock size={16} className="text-emerald-500" /> {t('orderHistory')}</h3>
          <button onClick={() => navigate('myOrders')} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">{t('viewAll')} <ArrowRight size={14} /></button>
        </div>
        {my.length === 0 ? <p className="text-center text-slate-400 py-10">{t('noOrders')}</p> :
          <div className="space-y-2.5">{[...my].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5).map(o => {
            const activeAlert = statusAlerts.find(a => a.orderId === o.id);
            const isApprovedAlert = activeAlert?.newStatus === 'approved';
            const isRejectedAlert = activeAlert?.newStatus === 'rejected';

            return (
              <div
                key={o.id}
                className={`p-3 rounded-xl border transition-all ${
                  isApprovedAlert
                    ? 'border-emerald-400 bg-emerald-50/50 shadow-sm ring-1 ring-emerald-300'
                    : isRejectedAlert
                    ? 'border-rose-400 bg-rose-50/50 shadow-sm ring-1 ring-rose-300'
                    : 'border-slate-100/60 hover:bg-emerald-50/30'
                }`}
              >
                <div className="flex justify-between items-center mb-1.5 flex-wrap gap-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-600">{o.id}</span>
                    {(o.hotelName || currentUser.hotelName) && (
                      <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded flex items-center gap-1 font-semibold">
                        <Building2 size={10} /> {o.hotelName || currentUser.hotelName}
                      </span>
                    )}
                    {isApprovedAlert && (
                      <span className="text-[10px] font-black bg-emerald-500 text-white px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs animate-pulse">
                        <Sparkles size={10} /> {lang === 'mr' ? '✨ नुकतीच मंजूर' : lang === 'hi' ? '✨ अभी स्वीकृत' : '✨ Just Approved'}
                      </span>
                    )}
                    {isRejectedAlert && (
                      <span className="text-[10px] font-black bg-rose-500 text-white px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs animate-pulse">
                        <AlertCircle size={10} /> {lang === 'mr' ? 'नाकारली' : lang === 'hi' ? 'अस्वीकृत' : 'Rejected'}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">{formatDate(o.date)}</span>
                </div>
                <p className="text-xs text-slate-500 mb-2">{o.items.map(i => i.name[lang]).join(', ')}</p>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-slate-800">₹{o.totalAmount}</span>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={o.status} t={t} />
                    <PayBadge status={o.paymentStatus} t={t} />
                    {onOpenInvoice && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onOpenInvoice(o); }}
                        className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold border border-emerald-200 transition-all flex items-center gap-0.5 active:scale-95"
                        title="मराठी बिल"
                      >
                        <FileText size={11} /> {lang === 'mr' ? 'बिल' : 'Bill'}
                      </button>
                    )}
                    {onOpenWhatsApp && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onOpenWhatsApp(o); }}
                        className="px-2 py-1 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold shadow-sm transition-all flex items-center gap-0.5 active:scale-95"
                        title="व्हॉट्सॲपवर पाठवा"
                      >
                        <Share2 size={11} /> WA
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}</div>
        }
      </div>
    </div>
  );
}

/* ================================================================
   NEW ORDER (CATALOG) + INLINE CART
   ================================================================ */
interface NewOrderProps {
  lang: Language;
  t: (k: string) => string;
  onAddToCart: (item: VegetableItem, qty?: number) => void;
  cart: CartRow[];
  navigate: (tab: string) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onSetQty: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
  onPlaceOrder: () => void;
  productsCatalog?: VegetableItem[];
  shopSettings?: ShopSettings;
}

function NewOrder({ lang, t, onAddToCart, cart, navigate, onUpdateQty, onSetQty, onRemove, onPlaceOrder, productsCatalog, shopSettings }: NewOrderProps) {
  const [cat, setCat] = useState<'vegetables' | 'englishVegetables' | 'fruits'>('vegetables');
  const [search, setSearch] = useState('');
  const [qtyInputs, setQtyInputs] = useState<Record<string, string>>({});

  const activeCatalog = productsCatalog && productsCatalog.length > 0 ? productsCatalog : allProducts;

  const cats = [
    { key: 'vegetables' as const, emoji: '🥬', grad: 'from-green-500 to-emerald-600' },
    { key: 'englishVegetables' as const, emoji: '🥦', grad: 'from-blue-500 to-indigo-600' },
    { key: 'fruits' as const, emoji: '🍎', grad: 'from-orange-500 to-red-500' },
  ];

  const catCounts = useMemo(() => {
    const counts: Record<string, number> = { vegetables: 0, englishVegetables: 0, fruits: 0 };
    cart.forEach((c: CartRow) => { counts[c.item.category] = (counts[c.item.category] || 0) + 1; });
    return counts;
  }, [cart]);

  const items = activeCatalog.filter(p => p.category === cat && (search === '' || p.name[lang].toLowerCase().includes(search.toLowerCase()) || p.name.en.toLowerCase().includes(search.toLowerCase())));

  const handleAdd = (item: VegetableItem) => {
    const raw = qtyInputs[item.id];
    const qty = raw ? parseFloat(raw) : 0;
    if (qty <= 0) return;
    onAddToCart(item, qty);
    setQtyInputs(prev => {const consty = { ...prev, [item.id]: '' }; return consty; });
  };

  const getCartQty = (itemId: string) => {
    const c = cart.find((x: CartRow) => x.item.id === itemId);
    return c ? c.quantity : 0;
  };

  const orderOpen = isOrderWindowOpen(shopSettings);

  return (
    <div className="space-y-6">
      <PageTitle icon={<ShoppingBag size={20} />} title={t('newOrder')} onBack={() => navigate('dashboard')} />

      {/* Order Window Status Banner */}
      {!orderOpen && (
        <div className="glass-card rounded-2xl p-4 border-l-4 border-rose-500 anim-fadeUp bg-rose-50/70 border border-rose-200 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-2xl">⏰</span>
            <div className="flex-1">
              <p className="text-sm font-bold text-rose-800">
                {lang === 'mr' ? 'ऑर्डर स्वीकारणे सध्या बंद आहे' : lang === 'hi' ? 'ऑर्डर स्वीकारना अभी बंद है' : 'Ordering Currently Closed'}
              </p>
              <p className="text-xs text-slate-700 font-medium mt-0.5">
                {getOrderWindowMessage(lang as Language, shopSettings)}
              </p>
            </div>
          </div>
        </div>
      )}
      {orderOpen && (
        <div className="glass-card rounded-2xl p-3 border-l-4 border-emerald-500 anim-fadeUp bg-emerald-50/60 border border-emerald-200 shadow-2xs">
          <p className="text-xs font-bold text-emerald-800 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {lang === 'mr'
              ? `ऑर्डर चालू आहे — ${formatTime12h(shopSettings?.orderTimeLock?.endTime || '23:59', lang)} पर्यंत स्वीकारली जाईल`
              : lang === 'hi'
              ? `ऑर्डर खुला है — ${formatTime12h(shopSettings?.orderTimeLock?.endTime || '23:59', lang)} तक स्वीकार किया जाएगा`
              : `Orders Open — accepting until ${formatTime12h(shopSettings?.orderTimeLock?.endTime || '23:59', lang)}`}
          </p>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6 order-2 lg:order-1">
          {/* categories with cart count badges — sticky */}
          <div className="flex gap-2.5 overflow-x-auto pb-1 sticky top-[57px] z-20 bg-gradient-to-b from-green-50/95 via-green-50/90 to-transparent pt-2 -mx-3 px-3 md:-mx-6 md:px-6">
            {cats.map(c => {
              const cnt = catCounts[c.key] || 0;
              return (
                <button key={c.key} onClick={() => setCat(c.key)} className={`relative flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-bold whitespace-nowrap transition-all ${
                  cat === c.key ? `bg-gradient-to-r ${c.grad} text-white shadow-xl shadow-black/10` : 'glass-card text-slate-600 hover:text-slate-800'}`}>
                  <span className="text-xl">{c.emoji}</span> {t(c.key)}
                  {cnt > 0 && (
                    <span className={`min-w-[20px] h-5 px-1.5 flex items-center justify-center rounded-full text-[10px] font-black ${
                      cat === c.key ? 'bg-white/30 text-white' : 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-sm'}`}>
                      {cnt}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* search */}
          <div className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder={`${t('search')}...`} className="input-modern pl-10" />
          </div>

          {/* item matrix grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 stagger">
            {items.map((item, idx) => {
              const inCart = getCartQty(item.id);
              const inputVal = qtyInputs[item.id] || '';
              const unitDisplay = getMarathiUnit(item.unit, lang);
              return (
                <div key={item.id}
                  className={`glass-card rounded-2xl p-3 flex flex-col items-center gap-1.5 anim-fadeUp text-center relative transition-all ${inCart > 0 ? 'ring-2 ring-emerald-400 bg-emerald-50/40' : ''}`}
                  style={{ animationDelay: `${Math.min(idx * 0.015, 0.3)}s` }}>
                  {inCart > 0 && (
                    <div className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 bg-gradient-to-r from-emerald-500 to-green-600 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/30 z-10">
                      {inCart} {unitDisplay}
                    </div>
                  )}
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl border transition-colors ${
                    inCart > 0 ? 'bg-gradient-to-br from-emerald-100 to-green-100 border-emerald-300/60' : 'bg-gradient-to-br from-emerald-50 to-green-50 border-emerald-200/30'}`}>
                    {item.emoji}
                  </div>
                  <p className="font-bold text-sm text-slate-800 leading-tight line-clamp-2 min-h-[36px] w-full">{item.name[lang]}</p>
                  <div className="flex items-center gap-1">
                    {lang !== 'en' && <span className="text-[10px] text-slate-400 leading-tight truncate">{item.name.en}</span>}
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-100/60">
                      {unitDisplay}
                    </span>
                  </div>
                  <div className="w-full mt-auto pt-1 flex flex-col gap-1">
                    <input
                      type="number"
                      value={inputVal}
                      onChange={e => setQtyInputs(prev => ({ ...prev, [item.id]: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') handleAdd(item); }}
                      placeholder={`${unitDisplay}`}
                      min="0"
                      step={item.unit === 'piece' || item.unit === 'bunch' ? "1" : "0.5"}
                      className="w-full text-center text-[11px] font-bold py-1.5 rounded-lg border border-slate-200/80 bg-white/70 outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-200 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none placeholder:text-slate-400 placeholder:font-normal"
                      onClick={e => e.stopPropagation()}
                    />
                    <button onClick={() => handleAdd(item)}
                      disabled={!inputVal || parseFloat(inputVal) <= 0}
                      className="w-full py-2 rounded-lg bg-gradient-to-r from-emerald-500 to-green-600 text-white text-xs font-bold shadow-sm hover:shadow-md transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-sm flex items-center justify-center gap-1">
                      <Plus size={12} /> {t('addToCart')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <InlineCart
          cart={cart}
          lang={lang}
          t={t}
          onUpdateQty={onUpdateQty}
          onSetQty={onSetQty}
          onRemove={onRemove}
          onPlaceOrder={onPlaceOrder}
          orderDisabled={!orderOpen}
        />
      </div>
    </div>
  );
}

function InlineCart({ cart, lang, t, onUpdateQty, onSetQty, onRemove, onPlaceOrder, orderDisabled }: {
  cart: CartRow[];
  lang: Language;
  t: (k: string) => string;
  onUpdateQty: (id: string, delta: number) => void;
  onSetQty: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
  onPlaceOrder: () => void;
  orderDisabled?: boolean;
}) {
  return (
    <aside className="glass-card rounded-2xl overflow-hidden order-1 lg:order-2 lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-92px)] flex flex-col">
      <div className="flex items-center justify-between bg-gradient-to-r from-emerald-600 to-green-700 px-4 py-3 text-white">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <ShoppingCart size={18} /> {t('cart')}
        </h3>
        <span className="min-w-6 h-6 px-2 rounded-lg bg-white/20 flex items-center justify-center text-xs font-black">{cart.length}</span>
      </div>

      <div className="max-h-56 lg:max-h-none lg:flex-1 overflow-y-auto p-3 space-y-2">
        {cart.length === 0 ? (
          <div className="py-7 text-center">
            <ShoppingCart size={30} className="mx-auto mb-2 text-slate-300" />
            <p className="text-xs font-medium text-slate-400">{t('emptyCart')}</p>
          </div>
        ) : cart.map((c: CartRow) => (
          <div key={c.item.id} className="flex items-center gap-2 rounded-xl bg-white/70 p-2.5 border border-slate-100">
            <span className="text-xl flex-shrink-0">{c.item.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-800">{c.item.name[lang]}</p>
              <p className="text-[10px] text-emerald-700 font-semibold">{getMarathiUnit(c.item.unit, lang)}</p>
            </div>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
              <button onClick={() => onUpdateQty(c.item.id, -1)} className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-slate-100"><Minus size={11} /></button>
              <input
                type="number"
                value={c.quantity}
                min="0"
                step="0.5"
                onChange={e => { const qty = Number(e.target.value); if (Number.isFinite(qty) && qty >= 0) onSetQty(c.item.id, qty); }}
                className="w-10 bg-transparent text-center text-[11px] font-bold outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button onClick={() => onUpdateQty(c.item.id, 1)} className="w-6 h-6 rounded-md flex items-center justify-center text-emerald-600 hover:bg-emerald-50"><Plus size={11} /></button>
            </div>
            <button onClick={() => onRemove(c.item.id)} className="p-1.5 text-slate-300 hover:text-red-500"><Trash2 size={13} /></button>
          </div>
        ))}
      </div>

      {cart.length > 0 && (
        <div className="border-t border-slate-100 bg-white/80 p-3">
          <button onClick={onPlaceOrder} disabled={orderDisabled}
            className={`w-full rounded-xl py-3 text-sm font-bold transition-all flex items-center justify-center gap-2 ${
              orderDisabled
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                : 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-lg shadow-emerald-500/20 hover:shadow-xl active:scale-[0.98]'
            }`}>
            <ShoppingBag size={16} /> {orderDisabled ? '⏰ ' : ''}{t('placeOrder')}
          </button>
        </div>
      )}
    </aside>
  );
}

/* ================================================================
   MY ORDERS
   ================================================================ */
function MyOrders({ orders, currentUser, t, lang, navigate, onOpenInvoice, onOpenWhatsApp, statusAlerts = [] }: SharedProps & {
  currentUser: User;
  onOpenInvoice?: (order: Order) => void;
  onOpenWhatsApp?: (order: Order) => void;
  statusAlerts?: OrderStatusAlert[];
}) {
  const my = [...orders.filter(o => o.userId === currentUser.id)].sort((a, b) => b.createdAt - a.createdAt);
  return (
    <div className="space-y-6">
      <PageTitle icon={<Package size={20} />} title={t('myOrders')} onBack={() => navigate('dashboard')} />
      {my.length === 0 ? <EmptyState icon={<Package size={36} />} message={t('noOrders')} /> : (
        <div className="space-y-3 stagger">
          {my.map(o => {
            const activeAlert = statusAlerts.find(a => a.orderId === o.id);
            const isApprovedAlert = activeAlert?.newStatus === 'approved';
            const isRejectedAlert = activeAlert?.newStatus === 'rejected';

            return (
              <div
                key={o.id}
                className={`glass-card rounded-2xl p-4 md:p-5 anim-fadeUp transition-all ${
                  isApprovedAlert
                    ? 'border-2 border-emerald-400/90 bg-emerald-50/40 shadow-lg shadow-emerald-500/10 ring-2 ring-emerald-300/60'
                    : isRejectedAlert
                    ? 'border-2 border-rose-400/90 bg-rose-50/40 shadow-lg shadow-rose-500/10 ring-2 ring-rose-300/60'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg">{o.id}</span>
                    {(o.hotelName || currentUser.hotelName) && (
                      <span className="text-xs font-bold text-emerald-800 bg-emerald-100/70 border border-emerald-300/60 px-2.5 py-1 rounded-lg flex items-center gap-1">
                        <Building2 size={13} className="text-emerald-600" /> {o.hotelName || currentUser.hotelName}
                      </span>
                    )}
                    <StatusBadge status={o.status} t={t} />
                    <PayBadge status={o.paymentStatus} t={t} />
                    {isApprovedAlert && (
                      <span className="text-[11px] font-black bg-gradient-to-r from-emerald-500 to-green-600 text-white px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm animate-pulse">
                        <Sparkles size={11} /> {lang === 'mr' ? '✨ नुकतीच मंजूर झाली!' : lang === 'hi' ? '✨ अभी स्वीकृत हुआ!' : '✨ Just Approved!'}
                      </span>
                    )}
                    {isRejectedAlert && (
                      <span className="text-[11px] font-black bg-gradient-to-r from-rose-500 to-red-600 text-white px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm animate-pulse">
                        <AlertCircle size={11} /> {lang === 'mr' ? '⚠️ नाकारली' : lang === 'hi' ? '⚠️ अस्वीकृत' : '⚠️ Rejected'}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1"><Calendar size={11} /> {formatDate(o.date)}</span>
                </div>
                <div className="space-y-1.5 mb-3">
                  {o.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-sm py-1.5 border-b border-slate-100/50 last:border-0">
                      <span className="text-slate-600">{item.name[lang]}</span>
                      <span className="text-xs text-slate-400">{item.quantity} {t('kg')} × ₹{item.price}</span>
                      <span className="font-semibold text-slate-700">₹{item.total}</span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between items-center pt-3 border-t border-slate-100/50 flex-wrap gap-2">
                  <div>
                    <span className="text-xs text-slate-400 font-semibold uppercase mr-2">{t('total')}:</span>
                    <span className="text-xl font-extrabold text-emerald-600">₹{o.totalAmount}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {onOpenInvoice && (
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(o)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95"
                      >
                        <FileText size={14} /> {lang === 'mr' ? 'मराठी बिल पहा' : 'View Bill'}
                      </button>
                    )}
                    {onOpenWhatsApp && (
                      <button
                        type="button"
                        onClick={() => onOpenWhatsApp(o)}
                        className="px-3 py-1.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 active:scale-95"
                      >
                        <Share2 size={14} /> {lang === 'mr' ? 'व्हॉट्सॲप' : 'WhatsApp'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================================================================
   MY PAYMENTS
   ================================================================ */
function MyPayments({ orders, currentUser, t, lang, navigate }: SharedProps & { currentUser: User }) {
  const my = orders.filter(o => o.userId === currentUser.id && o.status === 'approved');
  const total = my.reduce((s, o) => s + o.totalAmount, 0);
  const paid = my.filter(o => o.paymentStatus === 'paid').reduce((s, o) => s + o.totalAmount, 0);
  const pend = my.filter(o => o.paymentStatus === 'unpaid').reduce((s, o) => s + o.totalAmount, 0);
  const pct = total > 0 ? Math.round((paid / total) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageTitle icon={<CircleDollarSign size={20} />} title={t('myPayments')} onBack={() => navigate('dashboard')} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 stagger">
        <StatCard icon={<TrendingUp size={18} />} label={t('totalAmount')} value={`₹${total.toLocaleString()}`} gradient="from-blue-500 to-indigo-600 shadow-blue-500/25" />
        <StatCard icon={<CheckCircle size={18} />} label={t('completedPayment')} value={`₹${paid.toLocaleString()}`} gradient="from-emerald-500 to-green-600 shadow-emerald-500/25" />
        <StatCard icon={<AlertCircle size={18} />} label={t('pendingPayment')} value={`₹${pend.toLocaleString()}`} gradient="from-rose-500 to-red-600 shadow-rose-500/25" />
      </div>

      <div className="glass-card rounded-2xl p-5 anim-fadeUp">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-slate-800 text-sm">{t('paymentStatus')}</h3>
          <span className="text-emerald-600 text-sm font-extrabold">{pct}%</span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-400 via-green-500 to-teal-500 h-full rounded-full transition-all duration-1000 ease-out" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex justify-between mt-2.5 text-xs">
          <span className="text-emerald-600 font-semibold flex items-center gap-1"><CheckCircle size={12} /> {t('paid')}: ₹{paid.toLocaleString()}</span>
          <span className="text-rose-500 font-semibold flex items-center gap-1"><Clock size={12} /> {t('unpaid')}: ₹{pend.toLocaleString()}</span>
        </div>
      </div>

      <div className="space-y-2.5 stagger">
        {my.map(o => (
          <div key={o.id} className={`glass-card rounded-2xl p-4 border-l-4 anim-fadeUp ${o.paymentStatus === 'paid' ? 'border-emerald-400' : 'border-rose-400'}`}>
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1"><span className="font-mono text-xs font-bold text-emerald-600">{o.id}</span><PayBadge status={o.paymentStatus} t={t} /></div>
                <p className="text-[11px] text-slate-400">{formatDate(o.date)} · {o.items.map(i => i.name[lang]).join(', ')}</p>
              </div>
              <span className="font-extrabold text-lg text-slate-800">₹{o.totalAmount}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================================================================
   USER REPORTS — Orders / Accounting sections
   ================================================================ */
function UserReports({ orders, currentUser, t, lang, navigate, onOpenInvoice, onOpenWhatsApp, showToast }: SharedProps & {
  currentUser: User;
  onOpenInvoice?: (order: Order) => void;
  onOpenWhatsApp?: (order: Order) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const allMyOrders = orders.filter(o => o.userId === currentUser.id);
  const today = getTodayStr();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [fromTime, setFromTime] = useState('00:00');
  const [toTime, setToTime] = useState('23:59');
  const [reportType, setReportType] = useState<'today' | 'range' | 'all'>('all');
  const [payFilter, setPayFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [checkedCatsU, setCheckedCatsU] = useState<Set<string>>(new Set());
  const [reportSectionU, setReportSectionU] = useState<'orders' | 'accounting'>('orders');
  const toggleCatU = (cat: string) => setCheckedCatsU(prev => { const n = new Set(prev); if (n.has(cat)) n.delete(cat); else n.add(cat); return n; });

  const dateFiltered = useMemo(() => {
    let list = allMyOrders;
    if (reportType === 'today') list = list.filter(o => o.date === today);
    else if (reportType === 'range') list = list.filter(o => o.date >= fromDate && o.date <= toDate);
    if (reportType !== 'all') {
      const [fh, fm] = fromTime.split(':').map(Number);
      const [th, tm] = toTime.split(':').map(Number);
      list = list.filter(o => { const d = new Date(o.createdAt); const mins = d.getHours() * 60 + d.getMinutes(); return mins >= fh * 60 + fm && mins <= th * 60 + tm; });
    }
    return list;
  }, [allMyOrders, reportType, today, fromDate, toDate, fromTime, toTime]);

  const filtered = useMemo(() => {
    let list = dateFiltered;
    if (payFilter !== 'all') list = list.filter(o => o.paymentStatus === payFilter);
    if (checkedCatsU.size > 0) list = list.filter(o => o.items.some(it => checkedCatsU.has(getItemCategory(it.itemId))));
    return list;
  }, [dateFiltered, payFilter, checkedCatsU]);

  const total = filtered.reduce((s, o) => s + o.totalAmount, 0);
  const paidAmt = filtered.filter(o => o.paymentStatus === 'paid').reduce((s, o) => s + o.totalAmount, 0);
  const unpaidAmt = filtered.filter(o => o.paymentStatus === 'unpaid').reduce((s, o) => s + o.totalAmount, 0);
  const catTotals = useMemo(() => { const t2 = { vegetables: 0, englishVegetables: 0, fruits: 0 }; filtered.forEach(o => { o.items.forEach(item => { t2[getItemCategory(item.itemId)] += item.total; }); }); return t2; }, [filtered]);

  const downloadPdf = async () => {
    try {
      await downloadElementAsPdf('user-report-pdf-preview', 'my-purchase-report.pdf');
      alert(lang === 'mr' ? 'पीडीएफ यशस्वीरित्या डाउनलोड झाली!' : 'PDF downloaded successfully!');
    } catch (e) {
      console.error('PDF Error:', e);
      alert(`PDF download failed: ${e instanceof Error ? e.message : 'Unknown error'}`);
    }
  };

  const downloadExcel = async () => {
    try {
      const userDisplayName = currentUser.hotelName ? `${currentUser.hotelName} (${currentUser.name})` : currentUser.name;
      const titleRows: (string | number)[][] = [
        ['वैभव फ्रुट & व्हेजीटेबल सप्लायर, मानवत'],
        ['मो. ९८२२८५१४१० / ९४२२८७७५४३  |  हॉटेल, मेस व खानावळींसाठी ताज्या भाजीपाल्याचे विक्रेते'],
        [`ग्राहक / हॉटेल नाव: ${userDisplayName}  (मो. ${currentUser.phone || '—'})`],
        ['अहवाल: ' + (reportType === 'today' ? 'आजचा अहवाल (' + formatDate(getTodayStr()) + ')' : reportType === 'all' ? 'सर्व ऑर्डर्स' : 'दिनांक: ' + formatDate(fromDate) + ' ते ' + formatDate(toDate))],
        ['तयार केल्याची तारीख: ' + formatDate(getTodayStr()) + '   वेळ: ' + fromTime + ' ते ' + toTime + '   पेमेंट: ' + (payFilter === 'paid' ? 'फक्त जमा' : payFilter === 'unpaid' ? 'फक्त बाकी' : 'सर्व')],
        [],
        ['--- सारांश (SUMMARY OVERVIEW) ---'],
        ['एकूण ऑर्डर्स', filtered.length, '', 'एकूण बिल रक्कम (₹)', total, '', 'जमा रक्कम (₹)', paidAmt, '', 'बाकी रक्कम (₹)', unpaidAmt],
        ['भाजीपाला खरेदी', catTotals.vegetables, '', 'इंग्रजी भाज्या खरेदी', catTotals.englishVegetables, '', 'फळे खरेदी', catTotals.fruits],
        [],
      ];

      const headerLabels = [
        'अ.क्र.',
        'ऑर्डर क्र.',
        'तारीख',
        'वेळ',
        'भाज्या व मालाचा तपशील',
        'एकूण प्रमाण (नग/कि.)',
        'बिल रक्कम (₹)',
        'पेमेंट स्थिती',
        'ऑर्डर स्थिती'
      ];

      const data: (string | number)[][] = [...filtered].sort((a, b) => b.createdAt - a.createdAt).map((o, idx) => {
        const itemsSummary = o.items.map(it => {
          const name = it.name[lang] || it.name.en;
          const unit = allProducts.find(p => p.id === it.itemId)?.unit || 'kg';
          const unitStr = lang === 'mr' ? (unit === 'kg' ? 'कि.' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit) : unit;
          return `${name}: ${it.quantity} ${unitStr}${it.price > 0 ? ` (₹${it.price})` : ''}`;
        }).join('; ');
        const totalQty = o.items.reduce((s, it) => s + it.quantity, 0);

        return [
          idx + 1,
          o.id,
          formatDate(o.date),
          new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          itemsSummary,
          totalQty,
          o.totalAmount,
          o.paymentStatus === 'paid' ? '✅ जमा' : '❌ बाकी',
          o.status === 'approved' ? 'मंजूर' : o.status === 'rejected' ? 'नाकारली' : 'पेंडिंग',
        ];
      });

      await generateExcelReport({
        sheetName: 'खरेदी अहवाल',
        titleRows,
        headerLabels,
        dataRows: data,
        summaryFooter: [
          ['एकूण बिल रक्कम (GRAND TOTAL):', total],
          ['जमा रक्कम (PAID):', paidAmt],
          ['बाकी रक्कम (PENDING DUE):', unpaidAmt],
        ],
        columnWidths: [8, 16, 14, 12, 45, 16, 16, 16, 16],
        fileName: 'my-purchase-report.xlsx',
      });
    } catch (e) {
      console.error('Excel error:', e);
      alert(`Excel download failed: ${e instanceof Error ? e.message : 'Unknown error'}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <PageTitle icon={<BarChart3 size={20} />} title={t('reports')} onBack={() => navigate('dashboard')} />
        <div className="flex gap-2">
          <button onClick={downloadExcel} className="btn-primary text-sm py-2 !bg-gradient-to-r !from-green-600 !to-emerald-700"><FileText size={14} /> Excel</button>
          <button onClick={downloadPdf} className="btn-primary text-sm py-2"><Download size={14} /> {t('downloadPdf')}</button>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-4 space-y-3 anim-fadeUp">
        <div className="flex gap-2 flex-wrap">
          {(['today', 'range', 'all'] as const).map(tp => (
            <button key={tp} onClick={() => setReportType(tp)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              reportType === tp ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-md' : 'bg-white/60 text-slate-600 border border-slate-200/60 hover:border-emerald-300'}`}>
              {tp === 'today' ? <Calendar size={13} /> : tp === 'range' ? <Filter size={13} /> : <Package size={13} />}
              {tp === 'today' ? t('todayReport') : tp === 'range' ? t('dateRangeReport') : t('all')}
            </button>
          ))}
        </div>
        {reportType === 'range' && (
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">{t('from')}</label><input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="input-modern text-xs py-1.5" /></div>
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">{t('to')}</label><input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="input-modern text-xs py-1.5" /></div>
          </div>
        )}
        {reportType !== 'all' && (
          <div className="flex flex-wrap gap-3 items-end">
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">⏰ From</label><input type="time" value={fromTime} onChange={e => setFromTime(e.target.value)} className="input-modern text-xs py-1.5" /></div>
            <div><label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">⏰ To</label><input type="time" value={toTime} onChange={e => setToTime(e.target.value)} className="input-modern text-xs py-1.5" /></div>
          </div>
        )}
      </div>

      <div className="glass-card rounded-2xl p-4 flex items-center gap-3 flex-wrap anim-fadeUp">
        <select value={payFilter} onChange={e => setPayFilter(e.target.value as 'all' | 'paid' | 'unpaid')} className="input-modern py-2 px-3 w-auto min-w-[120px] text-xs font-bold">
          <option value="all">💰 {t('all')}</option>
          <option value="paid">✅ {t('paid')}</option>
          <option value="unpaid">❌ {t('unpaid')}</option>
        </select>
        {[
          { key: 'vegetables', emoji: '🥬', label: t('vegetables'), color: 'bg-green-500' },
          { key: 'englishVegetables', emoji: '🥦', label: t('englishVegetables'), color: 'bg-blue-500' },
          { key: 'fruits', emoji: '🍎', label: t('fruits'), color: 'bg-orange-500' },
        ].map(cat => {
          const checked = checkedCatsU.has(cat.key);
          return (
            <button key={cat.key} onClick={() => toggleCatU(cat.key)} className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
              checked ? `${cat.color} text-white shadow-md` : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              <span className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center ${checked ? 'border-white/50 bg-white/20' : 'border-slate-300'}`}>
                {checked && <Check size={8} />}
              </span>
              {cat.emoji} {cat.label}
            </button>
          );
        })}
        {(payFilter !== 'all' || checkedCatsU.size > 0) && (
          <button onClick={() => { setPayFilter('all'); setCheckedCatsU(new Set()); }} className="text-xs font-bold text-rose-500 bg-rose-50 px-2 py-1.5 rounded-xl">× Clear</button>
        )}
      </div>

      {/* Section tabs */}
      <div className="flex bg-slate-100/80 rounded-2xl p-1.5 gap-1">
        <button onClick={() => setReportSectionU('orders')} className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 ${reportSectionU === 'orders' ? 'bg-white shadow-md text-emerald-700' : 'text-slate-400 hover:text-slate-600'}`}>
          <ClipboardList size={16} /> {lang === 'mr' ? 'ऑर्डर' : lang === 'hi' ? 'ऑर्डर' : 'Orders'}
        </button>
        <button onClick={() => setReportSectionU('accounting')} className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 ${reportSectionU === 'accounting' ? 'bg-white shadow-md text-emerald-700' : 'text-slate-400 hover:text-slate-600'}`}>
          <IndianRupee size={16} /> {lang === 'mr' ? 'अकाऊंटिंग' : lang === 'hi' ? 'अकाउंटिंग' : 'Accounting'}
        </button>
      </div>

      {/* ═══ ORDERS Section ═══ */}
      {reportSectionU === 'orders' && <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger">
          <StatCard icon={<Package size={18} />} label={t('totalOrders')} value={filtered.length} gradient="from-blue-500 to-indigo-600 shadow-blue-500/25" onClick={() => navigate('myOrders')} />
          <StatCard icon={<TrendingUp size={18} />} label={t('totalAmount')} value={`₹${total.toLocaleString()}`} gradient="from-emerald-500 to-green-600 shadow-emerald-500/25" onClick={() => navigate('myOrders')} />
          <StatCard icon={<CheckCircle size={18} />} label={t('collectedAmount')} value={`₹${paidAmt.toLocaleString()}`} gradient="from-teal-500 to-cyan-600 shadow-teal-500/25" onClick={() => navigate('myPayments')} />
          <StatCard icon={<AlertCircle size={18} />} label={t('pendingAmount')} value={`₹${unpaidAmt.toLocaleString()}`} gradient="from-rose-500 to-red-600 shadow-rose-500/25" onClick={() => navigate('myPayments')} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[{ k: 'vegetables', e: '🥬', v: catTotals.vegetables, c: 'from-green-50 to-emerald-50 border-green-200/50 text-green-800' }, { k: 'englishVegetables', e: '🥦', v: catTotals.englishVegetables, c: 'from-blue-50 to-indigo-50 border-blue-200/50 text-blue-800' }, { k: 'fruits', e: '🍎', v: catTotals.fruits, c: 'from-orange-50 to-amber-50 border-orange-200/50 text-orange-800' }].map(c => (
            <div key={c.k} className={`p-4 rounded-xl bg-gradient-to-r ${c.c} border flex items-center gap-3`}>
              <span className="text-2xl">{c.e}</span>
              <div><p className="text-xs font-bold">{t(c.k)}</p><p className="text-xl font-extrabold">₹{c.v.toLocaleString()}</p></div>
            </div>
          ))}
        </div>

        <div className="glass-card rounded-2xl p-5 overflow-x-auto anim-fadeUp">
          <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
            <ClipboardList size={16} className="text-emerald-500" /> {t('orders')} ({filtered.length})
          </h3>
          <table className="w-full text-xs min-w-[550px]">
            <thead><tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-100">
              <th className="pb-2">{t('orderNumber')}</th><th className="pb-2">{t('date')}</th><th className="pb-2">{t('items')}</th><th className="pb-2 text-right">{t('total')}</th><th className="pb-2 text-center">{t('status')}</th><th className="pb-2 text-center">{t('payment')}</th><th className="pb-2 text-center">{t('action')}</th>
            </tr></thead>
            <tbody>{filtered.length === 0 ? <tr><td colSpan={7} className="text-center py-10 text-slate-400">{t('noData')}</td></tr> :
              [...filtered].sort((a, b) => b.createdAt - a.createdAt).map(o => (
                <tr key={o.id} className="border-b border-slate-50 hover:bg-emerald-50/30">
                  <td className="py-2 font-mono text-[10px] font-bold text-emerald-600">{o.id}</td>
                  <td className="py-2 text-slate-500 text-[10px]">{formatDate(o.date)}</td>
                  <td className="py-2 text-slate-500 max-w-[140px] truncate">{o.items.map(i => `${i.name[lang]}(${i.quantity})`).join(', ')}</td>
                  <td className="py-2 text-right font-bold">₹{o.totalAmount}</td>
                  <td className="py-2 text-center"><StatusBadge status={o.status} t={t} /></td>
                  <td className="py-2 text-center"><PayBadge status={o.paymentStatus} t={t} /></td>
                  <td className="py-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {onOpenInvoice && (
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(o)}
                          className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold border border-emerald-200 transition-all flex items-center gap-0.5 active:scale-95"
                          title="मराठी बिल पहा"
                        >
                          <FileText size={11} /> {lang === 'mr' ? 'बिल' : 'Bill'}
                        </button>
                      )}
                      {onOpenWhatsApp && (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(o)}
                          className="px-2 py-1 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold shadow-sm transition-all flex items-center gap-0.5 active:scale-95"
                          title="व्हॉट्सॲपवर पाठवा"
                        >
                          <Share2 size={11} /> WA
                        </button>
                      )}
                    </div>
                  </td>
                </tr>))}</tbody>
            {filtered.length > 0 && <tfoot><tr className="font-bold text-emerald-700"><td colSpan={3} className="pt-2 text-right text-xs">{t('total')}:</td><td className="pt-2 text-right text-xs">₹{total.toLocaleString()}</td><td colSpan={3} /></tr></tfoot>}
          </table>
        </div>
      </>}

      {/* ═══ ACCOUNTING Section ═══ */}
      {reportSectionU === 'accounting' && <>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 stagger">
          <div className="glass-card rounded-2xl p-6 anim-fadeUp border-l-4 border-emerald-400">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center text-white shadow-lg"><CheckCircle size={22} /></div>
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">{t('collectedAmount')}</p>
                <p className="text-3xl font-extrabold text-emerald-700">₹{paidAmt.toLocaleString()}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500">{filtered.filter(o => o.paymentStatus === 'paid').length} {t('orders')} {t('paid')}</p>
          </div>
          <div className="glass-card rounded-2xl p-6 anim-fadeUp border-l-4 border-rose-400">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center text-white shadow-lg"><AlertCircle size={22} /></div>
              <div>
                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">{t('pendingAmount')}</p>
                <p className="text-3xl font-extrabold text-rose-700">₹{unpaidAmt.toLocaleString()}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500">{filtered.filter(o => o.paymentStatus === 'unpaid').length} {t('orders')} {t('unpaid')}</p>
          </div>
        </div>
      </>}

      {/* Hidden print-ready container for 100% professional PDF export with perfect Marathi support */}
      <div style={{ position: 'absolute', left: '-9999px', top: 0, width: '900px' }}>
        <div id="user-report-pdf-preview" style={{ background: '#ffffff', color: '#0f172a', padding: '32px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
          {/* Header Banner */}
          <div style={{ background: '#065f46', color: '#ffffff', padding: '20px 24px', borderRadius: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1 style={{ fontSize: '20px', fontWeight: 'bold', margin: '0 0 4px 0' }}>{currentUser.hotelName ? `${currentUser.hotelName} (${currentUser.name})` : currentUser.name} — {lang === 'mr' ? 'ग्राहक खाते अहवाल' : 'Customer Account Report'}</h1>
              <p style={{ fontSize: '12px', color: '#d1fae5', margin: 0 }}>{lang === 'mr' ? 'वैभव फ्रुट & व्हेजीटेबल सप्लायर, मानवत | मोबा. ९८२२८५१४१०' : 'Vaibhav Fruit & Vegetable Supplier, Manwat | Mob: 9822851410'}</p>
            </div>
            <div style={{ textAlign: 'right', fontSize: '11px', color: '#ffffff', opacity: 0.9 }}>
              <div>{lang === 'mr' ? 'डाऊनलोड दिनांक' : 'Downloaded'}: {new Date().toLocaleDateString('en-IN')}</div>
              <div>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</div>
            </div>
          </div>

          {/* Report Subtitle */}
          <div style={{ marginBottom: '16px', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#0f172a', margin: '0 0 4px 0' }}>
              {reportType === 'today' ? (lang === 'mr' ? 'आजचा खरेदी अहवाल' : 'Today\'s Orders') : reportType === 'all' ? (lang === 'mr' ? 'सर्व खरेदी अहवाल' : 'All Orders') : (lang === 'mr' ? `दिनांक: ${formatDate(fromDate)} ते ${formatDate(toDate)}` : `Date Range: ${formatDate(fromDate)} to ${formatDate(toDate)}`)}
            </h2>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              {lang === 'mr' ? 'वेळ' : 'Time'}: {fromTime} - {toTime}  |  {lang === 'mr' ? 'पेमेंट' : 'Payment'}: {t(payFilter)}  |  {lang === 'mr' ? 'एकूण ऑर्डर्स' : 'Total Orders'}: {filtered.length}
            </div>
          </div>

          {/* Summary KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
            <div style={{ background: '#f0fdf4', border: '1px solid #10b981', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#047857', fontWeight: 'bold' }}>{lang === 'mr' ? 'एकूण ऑर्डर्स' : 'Total Orders'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#065f46', marginTop: '4px' }}>{filtered.length}</div>
            </div>
            <div style={{ background: '#f0fdf4', border: '1px solid #10b981', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#047857', fontWeight: 'bold' }}>{lang === 'mr' ? 'एकूण बिल रक्कम' : 'Grand Total'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#065f46', marginTop: '4px' }}>₹{total.toLocaleString('en-IN')}</div>
            </div>
            <div style={{ background: '#f0fdf4', border: '1px solid #10b981', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#047857', fontWeight: 'bold' }}>{lang === 'mr' ? 'जमा रक्कम' : 'Total Paid'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#065f46', marginTop: '4px' }}>₹{paidAmt.toLocaleString('en-IN')}</div>
            </div>
            <div style={{ background: '#fef2f2', border: '1px solid #ef4444', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#b91c1c', fontWeight: 'bold' }}>{lang === 'mr' ? 'बाकी रक्कम' : 'Pending Due'}</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#991b1b', marginTop: '4px' }}>₹{unpaidAmt.toLocaleString('en-IN')}</div>
            </div>
          </div>

          {/* Table */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '20px' }}>
            <thead>
              <tr style={{ background: '#065f46', color: '#ffffff' }}>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'अ.क्र.' : 'Sr'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'ऑर्डर क्र.' : 'Order #'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'तारीख व वेळ' : 'Date & Time'}</th>
                <th style={{ padding: '8px', textAlign: 'left', border: '1px solid #047857' }}>{lang === 'mr' ? 'भाज्या व तपशील' : 'Items & Details'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'नग' : 'Qty'}</th>
                <th style={{ padding: '8px', textAlign: 'right', border: '1px solid #047857' }}>{lang === 'mr' ? 'रक्कम (₹)' : 'Amount'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'पेमेंट' : 'Payment'}</th>
                <th style={{ padding: '8px', textAlign: 'center', border: '1px solid #047857' }}>{lang === 'mr' ? 'स्थिती' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {[...filtered].sort((a, b) => b.createdAt - a.createdAt).map((o, idx) => {
                const itemsSummary = o.items.map(it => {
                  const name = it.name[lang] || it.name.en;
                  const unit = allProducts.find(p => p.id === it.itemId)?.unit || 'kg';
                  const unitStr = lang === 'mr' ? (unit === 'kg' ? 'कि.' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit) : unit;
                  return `${name}: ${it.quantity} ${unitStr}${it.price > 0 ? ` (@₹${it.price})` : ''}`;
                }).join(', ');
                const totalQty = o.items.reduce((s, it) => s + it.quantity, 0);

                return (
                  <tr key={o.id} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{idx + 1}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 'bold' }}>{o.id}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', whiteSpace: 'nowrap' }}>{formatDate(o.date)}<br/><span style={{ fontSize: '9px', color: '#64748b' }}>{new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span></td>
                    <td style={{ padding: '6px 8px', textAlign: 'left', border: '1px solid #cbd5e1' }}>{itemsSummary}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{totalQty}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', border: '1px solid #cbd5e1', fontWeight: 'bold' }}>₹{o.totalAmount.toLocaleString('en-IN')}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', color: o.paymentStatus === 'paid' ? '#047857' : '#b91c1c', fontWeight: 'bold' }}>
                      {o.paymentStatus === 'paid' ? (lang === 'mr' ? 'जमा' : 'Paid') : (lang === 'mr' ? 'बाकी' : 'Unpaid')}
                    </td>
                    <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                      {o.status === 'approved' ? (lang === 'mr' ? 'मंजूर' : 'Approved') : o.status === 'rejected' ? (lang === 'mr' ? 'नाकारली' : 'Rejected') : (lang === 'mr' ? 'पेंडिंग' : 'Pending')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: '#ecfdf5', fontWeight: 'bold', color: '#065f46' }}>
                <td colSpan={5} style={{ padding: '8px', textAlign: 'right', border: '1px solid #10b981' }}>{lang === 'mr' ? 'एकूण (Grand Total):' : 'GRAND TOTAL:'}</td>
                <td style={{ padding: '8px', textAlign: 'right', border: '1px solid #10b981', fontSize: '12px' }}>₹{total.toLocaleString('en-IN')}</td>
                <td colSpan={2} style={{ padding: '8px', textAlign: 'center', border: '1px solid #10b981', fontSize: '10px' }}>
                  {lang === 'mr' ? `जमा: ₹${paidAmt.toLocaleString('en-IN')} | बाकी: ₹${unpaidAmt.toLocaleString('en-IN')}` : `Paid: ₹${paidAmt.toLocaleString('en-IN')} | Pending: ₹${unpaidAmt.toLocaleString('en-IN')}`}
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Footer Branding */}
          <div style={{ textAlign: 'center', fontSize: '10px', color: '#94a3b8', borderTop: '1px solid #e2e8f0', paddingTop: '12px', marginTop: '30px' }}>
            {lang === 'mr' ? 'वैभव फ्रुट & व्हेजीटेबल सप्लायर — मानवत | संगणकीकृत अधिकृत अहवाल' : 'Vaibhav Fruit & Vegetable Supplier — Manwat | Computerized Official Report'}
          </div>
        </div>
      </div>
    </div>
  );
}
