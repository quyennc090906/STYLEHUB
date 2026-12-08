import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';

import {
  CameraView,
  useCameraPermissions,
} from 'expo-camera';

import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { useCartStore } from './src/cartStore';

import {
  getDatabase,
  loadAppData,
  saveCart,
  saveFavorites,
  saveOrders,
  saveProfile,
  addProduct,
  updateProduct,
  deleteProduct,
  loginUser,
  registerUser,
  registerSeller
} from './src/database';

// ==================================================
// DỮ LIỆU CHUNG
// ==================================================

const money = (value) =>
  Number(value || 0).toLocaleString('vi-VN') + ' ₫';

const categories = [
  'Tất cả',
  'Nam',
  'Nữ',
  'Áo',
  'Quần',
  'Đầm',
  'Váy',
  'Áo khoác',
  'Phụ kiện',
  'Túi',
  'Giày',
];

const defaultProfile = {
  name: 'Khách hàng',
  email: '',
  phone: '',
  address: '',
};

const IMAGE_FALLBACK =
  'https://placehold.co/600x800/F5F1EB/333333?text=StyleHub';

const normalizeId = (id) => String(id);

// ==================================================
// NÚT BẤM
// ==================================================

function Btn({
  title,
  onPress,
  kind = 'dark',
  style,
  disabled = false,
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.btn,
        kind === 'light' && styles.btnLight,
        kind === 'outline' && styles.btnOutline,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text
        style={[
          styles.btnText,
          kind !== 'dark' && styles.btnTextDark,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

// ==================================================
// ẢNH SẢN PHẨM
// ==================================================

function ProductImage({ uri, style }) {
  const [imageState, setImageState] = useState(0);

  const primaryUri =
    typeof uri === 'string' && uri.trim()
      ? uri.trim()
      : null;

  useEffect(() => {
    setImageState(0);
  }, [primaryUri]);

  const currentUri =
    imageState === 0
      ? primaryUri || IMAGE_FALLBACK
      : imageState === 1
        ? IMAGE_FALLBACK
        : null;

  if (!currentUri) {
    return (
      <View style={[style, styles.imageFallback]}>
        <Text style={styles.imageFallbackText}>
          Chưa có ảnh
        </Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri: currentUri }}
      style={style}
      resizeMode="cover"
      onError={() => {
        setImageState((old) =>
          old === 0 && primaryUri ? 1 : 2
        );
      }}
    />
  );
}

// ==================================================
// THẺ SẢN PHẨM
// ==================================================

function ProductCard({ item, onPress, onFav, fav }) {
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      style={styles.productCard}
    >
      <View style={styles.productImageWrap}>
        <ProductImage
          uri={item.image}
          style={styles.productImage}
        />

        <TouchableOpacity
          activeOpacity={0.7}
          style={styles.heart}
          onPress={onFav}
        >
          <Text
            style={[
              styles.heartText,
              fav && styles.heartActive,
            ]}
          >
            {fav ? '♥' : '♡'}
          </Text>
        </TouchableOpacity>

        {item.oldPrice &&
        Number(item.oldPrice) > Number(item.price) ? (
          <Text style={styles.saleTag}>SALE</Text>
        ) : null}
      </View>

      <Text numberOfLines={2} style={styles.productName}>
        {item.name}
      </Text>

      <Text style={styles.price}>{money(item.price)}</Text>

      <Text style={styles.meta}>
        ★ {item.rating || 0} · Đã bán {item.sold || 0}
      </Text>
    </TouchableOpacity>
  );
}

// ==================================================
// THANH TIÊU ĐỀ
// ==================================================

function Header({ title, back, onBack, right }) {
  return (
    <View style={styles.header}>
      {back ? (
        <TouchableOpacity onPress={onBack} style={styles.back}>
          <Text style={styles.headerIcon}>‹</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.brandMark}>S.</Text>
      )}

      <Text style={styles.headerTitle}>{title}</Text>

      <TouchableOpacity
        style={styles.headerRight}
        onPress={right?.onPress}
      >
        <Text style={styles.headerAction}>
          {right?.label || ''}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ==================================================
// ỨNG DỤNG CHÍNH
// ==================================================

export default function App() {
  // ------------------------------
  // STATE ĐĂNG NHẬP
  // ------------------------------

  const [tab, setTab] = useState('home');
  const [currentUser, setCurrentUser] = useState(null);
  const [authScreen, setAuthScreen] = useState('login');
  const [registerType, setRegisterType] = useState('customer');

  const [authForm, setAuthForm] = useState({
  username: '',
  password: '',
  fullName: '',

  storeName: '',
  storePhone: '',
  storeAddress: '',
  storeDescription: '',
});


  const [authLoading, setAuthLoading] = useState(false);

  // ------------------------------
  // STATE SQLITE
  // ------------------------------

  const [db, setDb] = useState(null);
  const [dbReady, setDbReady] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [dbError, setDbError] = useState('');
  const [retrying, setRetrying] = useState(false);

  const [products, setProducts] = useState([]);
const [favs, setFavs] = useState([]);

// Zustand - quản lý giỏ hàng
const cart = useCartStore((state) => state.cart);
const setCart = useCartStore((state) => state.setCart);
const addCartItem = useCartStore((state) => state.addItem);
const updateCartQty = useCartStore((state) => state.updateQty);
const removeCartItem = useCartStore((state) => state.removeItem);
const clearCart = useCartStore((state) => state.clearCart);
  const [orders, setOrders] = useState([]);
  const [profile, setProfile] = useState(defaultProfile);

  // ------------------------------
  // STATE CỬA HÀNG
  // ------------------------------

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Tất cả');
  const [gender, setGender] = useState('Tất cả');
  const [sort, setSort] = useState('Mới nhất');
// Debounce tìm kiếm
const [debouncedQuery, setDebouncedQuery] = useState('');
useEffect(() => {
  const timer = setTimeout(() => {
    setDebouncedQuery(query);
  }, 400);

  return () => clearTimeout(timer);
}, [query]);

// Camera quét mã vạch
const [cameraPermission, requestCameraPermission] =
  useCameraPermissions();

const [showScanner, setShowScanner] = useState(false);
const [scannedCode, setScannedCode] = useState('');
  const [selected, setSelected] = useState(null);

  // ------------------------------
  // STATE QUẢN LÝ SẢN PHẨM
  // ------------------------------

  const [productForm, setProductForm] = useState({
    name: '',
    category: 'Áo',
    gender: 'Nam',
    price: '',
    oldPrice: '',
    rating: '5',
    sold: '0',
    image: '',
    description: '',
    sizes: 'S, M, L, XL',
    colors: 'Đen, Trắng',
  });

  const [editingProduct, setEditingProduct] = useState(null);
  const [productSaving, setProductSaving] = useState(false);
  const [showProductForm, setShowProductForm] = useState(false);

  // ------------------------------
  // STATE CHI TIẾT SẢN PHẨM
  // ------------------------------

  const [size, setSize] = useState('M');
  const [color, setColor] = useState('Đen');
  const [qty, setQty] = useState(1);

  // ------------------------------
  // STATE THANH TOÁN
  // ------------------------------

  const [checkout, setCheckout] = useState(false);
  const [receiver, setReceiver] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [payment, setPayment] = useState('COD');
  const [loading, setLoading] = useState(false);

  const initializationRef = useRef(false);
  const mountedRef = useRef(true);

  // ==================================================
  // KHỞI TẠO SQLITE
  // ==================================================

  const initializeApp = async () => {
    if (initializationRef.current) return;

    initializationRef.current = true;

    setDbError('');
    setDbReady(false);

    try {
      const database = await getDatabase();
      const data = await loadAppData(database);

      if (!mountedRef.current) return;

      setDb(database);

      setProducts(
        Array.isArray(data.products) ? data.products : []
      );

      setCart(
        Array.isArray(data.cart) ? data.cart : []
      );

      setFavs(
        Array.isArray(data.favs)
          ? data.favs.map(normalizeId)
          : []
      );

      setOrders(
        Array.isArray(data.orders) ? data.orders : []
      );

      setProfile({
        ...defaultProfile,
        ...(data.profile || {}),
      });

      setDataLoaded(true);
setDbReady(true);
    } catch (error) {
      console.error('SQLite initialization:', error);

      if (mountedRef.current) {
        setDbError(
          error?.message || 'Không thể mở cơ sở dữ liệu SQLite.'
        );
      }
    } finally {
      initializationRef.current = false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    initializeApp();

    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ==================================================
  // TẢI LẠI SẢN PHẨM
  // ==================================================

  const reloadProducts = async () => {
    try {
      if (!db) return;

      const data = await loadAppData(db);

      if (mountedRef.current) {
        setProducts(
          Array.isArray(data.products) ? data.products : []
        );
      }
    } catch (error) {
      console.error('Reload products:', error);

      Alert.alert(
        'Lỗi',
        'Không thể tải lại danh sách sản phẩm.'
      );
    }
  };

  // ==================================================
  // CHỌN ẢNH SẢN PHẨM
  // ==================================================

  const chooseProductImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Thông báo',
          'Bạn cần cấp quyền truy cập thư viện ảnh.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const sourceUri = result.assets[0].uri;
      const directory =
        FileSystem.documentDirectory + 'product-images/';

      const directoryInfo =
        await FileSystem.getInfoAsync(directory);

      if (!directoryInfo.exists) {
        await FileSystem.makeDirectoryAsync(directory, {
          intermediates: true,
        });
      }

      const extension =
        sourceUri.split('.').pop()?.split('?')[0] || 'jpg';

      const fileName = `product_${Date.now()}.${extension}`;
      const destinationUri = directory + fileName;

      await FileSystem.copyAsync({
        from: sourceUri,
        to: destinationUri,
      });

      setProductForm((prev) => ({
        ...prev,
        image: destinationUri,
      }));
    } catch (error) {
      console.error('Choose product image:', error);
      Alert.alert('Lỗi', 'Không thể chọn hoặc lưu ảnh.');
    }
  };

  // ==================================================
  // THÊM SẢN PHẨM
  // ==================================================

  const openAddProduct = () => {
  if (!['admin', 'seller'].includes(currentUser?.role)) {
    Alert.alert(
      'Không có quyền',
      'Bạn không có quyền thêm sản phẩm.'
    );
    return;
  }

    setEditingProduct(null);

    setProductForm({
      name: '',
      category: 'Áo',
      gender: 'Nam',
      price: '',
      oldPrice: '',
      rating: '5',
      sold: '0',
      image: '',
      description: '',
      sizes: 'S, M, L, XL',
      colors: 'Đen, Trắng',
    });

    setShowProductForm(true);
  };

  // ==================================================
  // SỬA SẢN PHẨM
  // ==================================================

  const openEditProduct = (product) => {
  if (!['admin', 'seller'].includes(currentUser?.role)) {
    Alert.alert(
      'Không có quyền',
      'Bạn không có quyền sửa sản phẩm.'
    );
    return;
  }

  if (
    currentUser?.role === 'seller' &&
    String(product.sellerId) !== String(currentUser.id)
  ) {
    Alert.alert(
      'Không có quyền',
      'Bạn chỉ được sửa sản phẩm do mình đăng bán.'
    );
    return;
  }

    setEditingProduct(product);

    setProductForm({
      name: product.name || '',
      category: product.category || 'Áo',
      gender: product.gender || 'Nam',
      price: String(product.price ?? ''),
      oldPrice: String(product.oldPrice ?? ''),
      rating: String(product.rating ?? '5'),
      sold: String(product.sold ?? '0'),
      image: product.image || '',
      description: product.description || '',
      sizes: Array.isArray(product.sizes)
        ? product.sizes.join(', ')
        : 'S, M, L, XL',
      colors: Array.isArray(product.colors)
        ? product.colors.join(', ')
        : 'Đen, Trắng',
    });

    setShowProductForm(true);
  };

  // ==================================================
  // LƯU SẢN PHẨM
  // ==================================================

  const saveProductForm = async () => {
  if (!['admin', 'seller'].includes(currentUser?.role)) {
    Alert.alert(
      'Không có quyền',
      'Bạn không có quyền lưu sản phẩm.'
    );
    return;
  }

  if (
    editingProduct &&
    currentUser?.role === 'seller' &&
    String(editingProduct.sellerId) !== String(currentUser.id)
  ) {
    Alert.alert(
      'Không có quyền',
      'Bạn chỉ được sửa sản phẩm do mình đăng bán.'
    );
    return;
  }

    if (!db || !dbReady) {
      Alert.alert('Lỗi', 'SQLite chưa sẵn sàng.');
      return;
    }

    if (!productForm.name.trim()) {
      Alert.alert('Thông báo', 'Vui lòng nhập tên sản phẩm.');
      return;
    }

    if (!productForm.price || Number(productForm.price) <= 0) {
      Alert.alert(
        'Thông báo',
        'Vui lòng nhập giá sản phẩm hợp lệ.'
      );
      return;
    }

    try {
  setProductSaving(true);

  const productData = {
    name: productForm.name.trim(),
    category: productForm.category,
    gender: productForm.gender,
    price: Number(productForm.price),
    oldPrice: Number(productForm.oldPrice) || 0,
    rating: Number(productForm.rating) || 5,
    sold: Number(productForm.sold) || 0,
    image: productForm.image,
    description: productForm.description.trim(),
    sizes: productForm.sizes
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    colors: productForm.colors
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  };

  if (editingProduct) {
    await updateProduct(
      db,
      {
        ...productData,
        id: editingProduct.id,
      },
      currentUser
    );
  } else {
    await addProduct(db, productData, currentUser);
  }

  await reloadProducts();

  const wasEditing = Boolean(editingProduct);

  setShowProductForm(false);
  setEditingProduct(null);

  Alert.alert(
    'Thành công',
    wasEditing
      ? 'Đã cập nhật sản phẩm.'
      : 'Đã thêm sản phẩm.'
  );
} catch (error) {
  console.error('Lỗi lưu sản phẩm:', error);

  Alert.alert(
    'Lỗi',
    error.message || 'Không thể lưu sản phẩm.'
  );
} finally {
  setProductSaving(false);
}
};
  // ==================================================
  // XÓA SẢN PHẨM
  // ==================================================

  const confirmDeleteProduct = (product) => {
if (!['admin', 'seller'].includes(currentUser?.role)) {
  Alert.alert(
    'Không có quyền',
    'Bạn không có quyền xóa sản phẩm.'
  );
  return;
}
  if (
  currentUser?.role === 'seller' &&
  String(product.sellerId) !== String(currentUser.id)
) {
  Alert.alert(
    'Không có quyền',
    'Bạn chỉ được xóa sản phẩm do mình đăng bán.'
  );
  return;
}

  Alert.alert(
    'Xác nhận xóa',
    `Bạn có chắc chắn muốn xóa "${product.name}" không?`,
    [
      {
        text: 'Hủy',
        style: 'cancel',
      },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            if (!db) {
              Alert.alert('Lỗi', 'SQLite chưa sẵn sàng.');
              return;
            }

            await deleteProduct(db, product.id, currentUser);

            setCart(
              cart.filter(
                (item) =>
                  normalizeId(item.id) !==
                  normalizeId(product.id)
              )
            );

            setFavs((old) =>
              old.filter(
                (id) =>
                  normalizeId(id) !==
                  normalizeId(product.id)
              )
            );

            if (
              selected &&
              normalizeId(selected.id) ===
                normalizeId(product.id)
            ) {
              setSelected(null);
            }

            await reloadProducts();

            Alert.alert('Thành công', 'Đã xóa sản phẩm.');
          } catch (error) {
            console.error('Delete product:', error);

            Alert.alert(
              'Lỗi',
              error.message || 'Không thể xóa sản phẩm.'
            );
          }
        },
      },
    ]
  );
};

  // ==================================================
  // ĐĂNG NHẬP
  // ==================================================

  const handleLogin = async () => {
    if (!db || authLoading) return;

    try {
      setAuthLoading(true);

      const user = await loginUser(
        db,
        authForm.username,
        authForm.password
      );

      setCurrentUser(user);

      setAuthForm({
        username: '',
        password: '',
        fullName: '',
      });

      setTab('home');

      Alert.alert(
        'Đăng nhập thành công',
        `Xin chào ${user.fullName}!`
      );
    } catch (error) {
      Alert.alert(
        'Đăng nhập thất bại',
        error.message
      );
    } finally {
      setAuthLoading(false);
    }
  };

  // ==================================================
  // ĐĂNG KÝ
  // ==================================================

  
const handleRegister = async () => {
  if (!db || authLoading) return;

  try {
    setAuthLoading(true);

    const user =
      registerType === 'seller'
        ? await registerSeller(
            db,
            authForm.username,
            authForm.password,
            authForm.fullName,
            authForm.storeName,
            authForm.storePhone,
            authForm.storeAddress,
            authForm.storeDescription
          )
        : await registerUser(
            db,
            authForm.username,
            authForm.password,
            authForm.fullName
          );

    setCurrentUser(user);

    setAuthForm({
      username: '',
      password: '',
      fullName: '',
      storeName: '',
      storePhone: '',
      storeAddress: '',
      storeDescription: '',
    });

    setRegisterType('customer');
    setTab('home');

    Alert.alert(
      'Đăng ký thành công',
      user.role === 'seller'
        ? 'Tài khoản người bán đã được tạo. Bạn có thể bắt đầu đăng bán sản phẩm!'
        : 'Tài khoản khách hàng đã được tạo.'
    );
  } catch (error) {
  console.error('LỖI ĐĂNG KÝ:', error);

  Alert.alert(
    'Đăng ký thất bại',
    String(error?.message || error)
  );
} finally {
    setAuthLoading(false);
  }
};

  // ==================================================
  // ĐĂNG XUẤT
  // ==================================================

  const handleLogout = () => {
    Alert.alert(
      'Đăng xuất',
      'Bạn có chắc chắn muốn đăng xuất?',
      [
        {
          text: 'Hủy',
          style: 'cancel',
        },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: () => {
            setCurrentUser(null);
            setTab('home');
            setAuthScreen('login');

            setAuthForm({
              username: '',
              password: '',
              fullName: '',
            });

            setSelected(null);
            setCheckout(false);
            setShowProductForm(false);
            setEditingProduct(null);
          },
        },
      ]
    );
  };

  // ==================================================
  // LƯU DỮ LIỆU SQLITE
  // ==================================================

  useEffect(() => {
  if (!dbReady || !dataLoaded || !db) return;

  saveCart(db, cart).catch((error) => {
    console.warn('SQLite cart:', error);
  });
}, [dbReady, dataLoaded, db, cart]);

 // LƯU SẢN PHẨM YÊU THÍCH
useEffect(() => {
  if (!dbReady || !dataLoaded || !db) return;

  saveFavorites(db, favs).catch((error) => {
    console.warn('SQLite favorites:', error);
  });
}, [dbReady, dataLoaded, db, favs]);

// LƯU LỊCH SỬ ĐƠN HÀNG
useEffect(() => {
  if (!dbReady || !dataLoaded || !db) return;

  saveOrders(db, orders).catch((error) => {
    console.warn('SQLite orders:', error);
  });
}, [dbReady, dataLoaded, db, orders]);

// LƯU HỒ SƠ KHÁCH HÀNG
useEffect(() => {
  if (!dbReady || !dataLoaded || !db) return;

  saveProfile(db, profile).catch((error) => {
    console.warn('SQLite profile:', error);
  });
}, [dbReady, dataLoaded, db, profile]);

  // ==================================================
  // TÍNH TOÁN GIỎ HÀNG
  // ==================================================

  const cartCount = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + Number(item.qty || 0),
        0
      ),
    [cart]
  );

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum +
          Number(item.price || 0) *
            Number(item.qty || 0),
        0
      ),
    [cart]
  );

  const shipping =
    subtotal >= 500000
      ? 0
      : cart.length > 0
        ? 30000
        : 0;

  // ==================================================
  // TÌM KIẾM, LỌC VÀ SẮP XẾP
  // ==================================================

  const filtered = useMemo(() => {
    const keyword = debouncedQuery.trim().toLowerCase();

    const result = products.filter((product) => {
      const matchCategory =
        category === 'Tất cả' ||
        product.gender === category ||
        product.category === category;

      const matchGender =
        gender === 'Tất cả' ||
        product.gender === gender;

      const searchableText =
        `${product.name || ''} ${product.category || ''} ${product.gender || ''}`
          .toLowerCase();

      const matchQuery =
        !keyword || searchableText.includes(keyword);

      return matchCategory && matchGender && matchQuery;
    });

    return [...result].sort((a, b) => {
      if (sort === 'Giá thấp đến cao') {
        return Number(a.price) - Number(b.price);
      }

      if (sort === 'Giá cao đến thấp') {
        return Number(b.price) - Number(a.price);
      }

      return Number(b.id) - Number(a.id);
    });
  }, [products, category, gender, debouncedQuery, sort]);

  // ==================================================
  // SẢN PHẨM YÊU THÍCH
  // ==================================================

  const isFavorite = (id) =>
    favs.includes(normalizeId(id));

  const toggleFav = (id) => {
    const safeId = normalizeId(id);

    setFavs((old) =>
      old.includes(safeId)
        ? old.filter((itemId) => itemId !== safeId)
        : [...old, safeId]
    );
  };

  // ==================================================
  // THÊM VÀO GIỎ HÀNG
  // ==================================================

  const addCart = (
  product,
  selectedSize = size,
  selectedColor = color,
  quantity = qty
) => {
  if (!product) return;

  const safeQuantity = Math.max(
    1,
    Number(quantity) || 1
  );

  const safeSize = selectedSize || 'M';
  const safeColor = selectedColor || 'Đen';

  // Thêm sản phẩm bằng Zustand
  addCartItem(
    product,
    safeSize,
    safeColor,
    safeQuantity
  );

  // Rung nhẹ khi thêm vào giỏ
  Haptics.notificationAsync(
    Haptics.NotificationFeedbackType.Success
  ).catch(() => {});

  Alert.alert(
    'Thành công',
    'Sản phẩm đã được thêm vào giỏ hàng.'
  );
};
  
  // ==================================================
  // CẬP NHẬT SỐ LƯỢNG
  // ==================================================

  const updateQty = (key, delta) => {
    const index = cart.findIndex(
      (item) =>
        `${item.id}-${item.size}-${item.color}` === key
    );

    if (index === -1) return;

    const currentQty = Number(cart[index].qty || 1);
    const newQty = Math.max(1, currentQty + delta);

    updateCartQty(index, newQty);
  };

  // ==================================================
  // XÓA SẢN PHẨM KHỎI GIỎ
  // ==================================================

  const removeCart = (key) => {
    const index = cart.findIndex(
      (item) =>
        `${item.id}-${item.size}-${item.color}` === key
    );

    if (index === -1) return;

    removeCartItem(index);

    Haptics.impactAsync(
      Haptics.ImpactFeedbackStyle.Light
    ).catch(() => {});
  };

  // ==================================================
  // MỞ CHI TIẾT SẢN PHẨM
  // ==================================================

  const openProduct = (product) => {
    if (!product) return;

    setSelected(product);
    setSize(product.sizes?.[0] || 'M');
    setColor(product.colors?.[0] || 'Đen');
    setQty(1);
  };

  // ==================================================
  // QUÉT MÃ VẠCH
  // ==================================================

  const openScanner = async () => {
    try {
      if (!cameraPermission?.granted) {
        const permission = await requestCameraPermission();

        if (!permission.granted) {
          Alert.alert(
            'Chưa có quyền Camera',
            'Ứng dụng cần quyền Camera để quét mã vạch.'
          );
          return;
        }
      }

      setScannedCode('');
      setShowScanner(true);
    } catch (error) {
      console.error('Camera permission:', error);

      Alert.alert(
        'Lỗi Camera',
        'Không thể mở quyền Camera.'
      );
    }
  };

  const handleBarcodeScanned = ({ data }) => {
    if (!data || scannedCode) return;

    const code = String(data).trim();

    setScannedCode(code);
    setShowScanner(false);

    Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success
    ).catch(() => {});

    const product = products.find(
      (item) => String(item.id) === code
    );

    if (product) {
      openProduct(product);

      Alert.alert(
        'Quét thành công',
        `Đã tìm thấy sản phẩm: ${product.name}`
      );
    } else {
      Alert.alert(
        'Không tìm thấy sản phẩm',
        `Không có sản phẩm mang mã: ${code}`
      );
    }
  };

  // ==================================================
  // ĐẶT HÀNG
  // ==================================================

  const placeOrder = async () => {
    if (loading) return;

    if (
      !receiver.trim() ||
      !phone.trim() ||
      !address.trim()
    ) {
      Alert.alert(
        'Thiếu thông tin',
        'Vui lòng nhập tên, số điện thoại và địa chỉ nhận hàng.'
      );
      return;
    }

    if (!/^[0-9+ ]{9,15}$/.test(phone.trim())) {
      Alert.alert(
        'Số điện thoại chưa hợp lệ',
        'Vui lòng kiểm tra lại số điện thoại.'
      );
      return;
    }

    if (cart.length === 0) {
      Alert.alert(
        'Giỏ hàng trống',
        'Vui lòng thêm sản phẩm trước khi đặt hàng.'
      );
      return;
    }

    if (!db || !dbReady) {
      Alert.alert(
        'Lỗi cơ sở dữ liệu',
        'SQLite chưa sẵn sàng.'
      );
      return;
    }

    try {
      setLoading(true);

      const orderItems = cart.map((item) => ({
        ...item,
        qty: Math.max(1, Number(item.qty) || 1),
      }));

      const orderSubtotal = orderItems.reduce(
        (sum, item) =>
          sum +
          Number(item.price || 0) *
            Number(item.qty || 1),
        0
      );

      const orderShipping =
        orderSubtotal >= 500000 ? 0 : 30000;

      const order = {
        id: 'SH' + Date.now(),
        items: orderItems,
        subtotal: orderSubtotal,
        shipping: orderShipping,
        total: orderSubtotal + orderShipping,
        status:
  payment === 'Chuyển khoản'
    ? 'Chờ thanh toán'
    : 'Chờ giao hàng',
payment,
        receiver: receiver.trim(),
        phone: phone.trim(),
        address: address.trim(),
        note: note.trim(),
        createdAt: new Date().toISOString(),
      };

      const updatedOrders = [order, ...orders];

      const updatedProfile = {
        ...profile,
        name: receiver.trim(),
        phone: phone.trim(),
        address: address.trim(),
      };

      // Lưu đơn hàng vào SQLite
await saveOrders(db, updatedOrders);

// Lưu giỏ hàng đã xóa
await saveCart(db, []);

// Lưu thông tin khách hàng
await saveProfile(db, updatedProfile);

      setOrders(updatedOrders);
      clearCart();
      setProfile(updatedProfile);

      setCheckout(false);
      setTab('orders');

      Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success
      ).catch(() => {});

      Alert.alert(
        'Đặt hàng thành công',
        `Mã đơn hàng: ${order.id}\nTổng thanh toán: ${money(order.total)}`
      );
    } catch (error) {
      console.error('Order error:', error);

      Alert.alert(
        'Không thể hoàn tất',
        'Đã xảy ra lỗi khi lưu dữ liệu. Vui lòng kiểm tra danh sách đơn hàng trước khi thử đặt lại.'
      );
    } finally {
      setLoading(false);
    }
  };

  // ==================================================
  // THỬ KHỞI TẠO LẠI SQLITE
  // ==================================================

  const retryDatabase = async () => {
    if (retrying) return;

    setRetrying(true);

    try {
      await initializeApp();
    } catch (error) {
      console.error('Retry database:', error);

      Alert.alert(
        'Lỗi',
        'Không thể khởi tạo lại cơ sở dữ liệu.'
      );
    } finally {
      setRetrying(false);
    }
  };

  // ==================================================
  // DANH SÁCH SẢN PHẨM
  // ==================================================

  const renderGrid = (data) => (
    <FlatList
      data={data}
      keyExtractor={(item) => String(item.id)}
      numColumns={2}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={styles.gridContent}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => (
        <ProductCard
          item={item}
          fav={isFavorite(item.id)}
          onFav={() => toggleFav(item.id)}
          onPress={() => openProduct(item)}
        />
      )}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🛍</Text>

          <Text style={styles.emptyTitle}>
            Không tìm thấy sản phẩm
          </Text>

          <Text style={styles.muted}>
            Hãy thử thay đổi từ khóa hoặc danh mục.
          </Text>
        </View>
      }
    />
  );

  // ==================================================
  // SẢN PHẨM TRANG CHỦ
  // ==================================================

  const renderHomeGrid = (data) => {
    const rows = [];

    for (let index = 0; index < data.length; index += 2) {
      rows.push(data.slice(index, index + 2));
    }

    return (
      <View style={styles.homeGrid}>
        {rows.map((row, index) => (
          <View
            key={`home-row-${index}`}
            style={styles.homeProductRow}
          >
            {row.map((item) => (
              <ProductCard
                key={String(item.id)}
                item={item}
                fav={isFavorite(item.id)}
                onFav={() => toggleFav(item.id)}
                onPress={() => openProduct(item)}
              />
            ))}
          </View>
        ))}
      </View>
    );
  };

  // ==================================================
  // TRANG CHỦ
  // ==================================================

  const home = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.homeContent}
    >
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>
          BỘ SƯU TẬP MỚI 2026
        </Text>

        <Text style={styles.heroTitle}>
          MẶC ĐẸP{' \n'}THEO CÁCH CỦA BẠN.
        </Text>

        <Text style={styles.heroSub}>
          Tối giản · Hiện đại · Dễ phối đồ
        </Text>

        <Btn
          title="KHÁM PHÁ NGAY  →"
          onPress={() => setTab('shop')}
          style={styles.heroButton}
        />
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Danh mục</Text>

        <Text
          style={styles.seeAll}
          onPress={() => setTab('shop')}
        >
          Xem tất cả
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryScroll}
      >
        {categories.slice(1).map((item) => (
          <TouchableOpacity
            key={item}
            onPress={() => {
              setCategory(item);
              setGender('Tất cả');
              setTab('shop');
            }}
            style={styles.categoryChip}
          >
            <Text style={styles.categoryText}>{item}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>
          Sản phẩm nổi bật
        </Text>

        <Text
          style={styles.seeAll}
          onPress={() => {
            setCategory('Tất cả');
            setGender('Tất cả');
            setTab('shop');
          }}
        >
          40 sản phẩm →
        </Text>
      </View>

      {renderHomeGrid(products.slice(0, 6))}

      <View style={styles.promo}>
        <Text style={styles.promoTitle}>
          FREESHIP ĐƠN TỪ 500K
        </Text>

        <Text style={styles.promoText}>
          Thêm sản phẩm yêu thích vào giỏ ngay hôm nay.
        </Text>
      </View>
    </ScrollView>
  );

  // ==================================================
  // CỬA HÀNG
  // ==================================================

  const shop = () => (
    <View style={styles.flex}>
      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>⌕</Text>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Tìm áo, quần, váy..."
          placeholderTextColor="#999"
          style={styles.searchInput}
          returnKeyType="search"
        />

        <TouchableOpacity onPress={() => setQuery('')}>
          <Text style={styles.clear}>×</Text>
        </TouchableOpacity>
      </View>

      <Btn
        title="QUÉT MÃ VẠCH"
        onPress={openScanner}
        style={{ marginHorizontal: 16, marginBottom: 10 }}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {categories.map((item) => (
          <TouchableOpacity
            key={item}
            activeOpacity={0.7}
            onPress={() => setCategory(item)}
            style={[
              styles.filterChip,
              category === item && styles.filterActive,
            ]}
          >
            <Text
              allowFontScaling={false}
              style={[
                styles.filterText,
                category === item && styles.filterTextActive,
              ]}
            >
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.genderRow}>
        {['Tất cả', 'Nam', 'Nữ'].map((item) => (
          <TouchableOpacity
            key={item}
            onPress={() => setGender(item)}
            style={[
              styles.genderChip,
              gender === item && styles.genderActive,
            ]}
          >
            <Text
              style={[
                styles.genderText,
                gender === item && styles.genderTextActive,
              ]}
            >
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.sortRow}>
        <Text style={styles.resultText}>
          {filtered.length} sản phẩm
        </Text>

        <TouchableOpacity
          onPress={() =>
            setSort((current) =>
              current === 'Mới nhất'
                ? 'Giá thấp đến cao'
                : current === 'Giá thấp đến cao'
                  ? 'Giá cao đến thấp'
                  : 'Mới nhất'
            )
          }
        >
          <Text style={styles.sortText}>
            Sắp xếp: {sort} ▾
          </Text>
        </TouchableOpacity>
      </View>

      {renderGrid(filtered)}
    </View>
  );

  // ==================================================
  // GIỎ HÀNG
  // ==================================================

  const cartScreen = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.cartContent}
    >
      {cart.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🛍</Text>

          <Text style={styles.emptyTitle}>
            Giỏ hàng đang trống
          </Text>

          <Text style={styles.muted}>
            Chọn vài món đồ bạn thích nhé.
          </Text>

          <Btn
            title="TIẾP TỤC MUA SẮM"
            onPress={() => setTab('shop')}
            style={styles.emptyButton}
          />
        </View>
      ) : (
        <>
          {cart.map((item) => {
            const key =
              `${item.id}-${item.size}-${item.color}`;

            return (
              <View key={key} style={styles.cartItem}>
                <ProductImage
                  uri={item.image}
                  style={styles.cartImage}
                />

                <View style={styles.cartInfo}>
                  <Text style={styles.productName}>
                    {item.name}
                  </Text>

                  <Text style={styles.meta}>
                    Size {item.size} · {item.color}
                  </Text>

                  <Text style={styles.price}>
                    {money(item.price)}
                  </Text>

                  <View style={styles.qtyRow}>
                    <TouchableOpacity
                      onPress={() => updateQty(key, -1)}
                      style={styles.qtyBtn}
                    >
                      <Text>−</Text>
                    </TouchableOpacity>

                    <Text style={styles.qtyText}>
                      {item.qty}
                    </Text>

                    <TouchableOpacity
                      onPress={() => updateQty(key, 1)}
                      style={styles.qtyBtn}
                    >
                      <Text>+</Text>
                    </TouchableOpacity>

                    <Text
                      onPress={() => removeCart(key)}
                      style={styles.remove}
                    >
                      Xóa
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}

          <View style={styles.summary}>
            <Text style={styles.sectionTitle}>
              Tóm tắt đơn hàng
            </Text>

            <View style={styles.sumRow}>
              <Text>Tạm tính</Text>
              <Text>{money(subtotal)}</Text>
            </View>

            <View style={styles.sumRow}>
              <Text>Phí vận chuyển</Text>
              <Text>
                {shipping ? money(shipping) : 'Miễn phí'}
              </Text>
            </View>

            <View style={styles.sumRow}>
              <Text style={styles.totalLabel}>
                Tổng cộng
              </Text>

              <Text style={styles.total}>
                {money(subtotal + shipping)}
              </Text>
            </View>

            <Btn
              title="TIẾN HÀNH THANH TOÁN"
              onPress={() => {
                setReceiver(
                  profile.name === 'Khách hàng'
                    ? ''
                    : profile.name || ''
                );

                setPhone(profile.phone || '');
                setAddress(profile.address || '');
                setNote('');
                setCheckout(true);
              }}
              style={styles.checkoutButton}
            />
          </View>
        </>
      )}
    </ScrollView>
  );

  // ==================================================
  // ADMIN XÁC NHẬN THANH TOÁN
  // ==================================================

  const updateOrderStatus = async (order, newStatus) => {
    if (currentUser?.role !== 'admin') {
      Alert.alert('Không có quyền', 'Chỉ Admin mới được xác nhận đơn hàng.');
      return;
    }

    if (!db) {
      Alert.alert('Lỗi', 'SQLite chưa sẵn sàng.');
      return;
    }

    try {
      const updatedOrders = orders.map((item) =>
        String(item.id) === String(order.id)
          ? { ...item, status: newStatus }
          : item
      );

      await saveOrders(db, updatedOrders);
      setOrders(updatedOrders);

      Alert.alert('Thành công', `Đã cập nhật: ${newStatus}`);
    } catch (error) {
      console.error('Update order status:', error);
      Alert.alert(
        'Lỗi',
        error?.message || 'Không thể cập nhật trạng thái đơn hàng.'
      );
    }
  };

  const confirmPayment = (order) => {
    if (order.status !== 'Chờ Admin xác nhận') return;

    Alert.alert(
      'Xác nhận thanh toán',
      `Bạn đã kiểm tra giao dịch của đơn ${order.id} và xác nhận khách đã chuyển khoản?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xác nhận',
          onPress: () =>
            updateOrderStatus(order, 'Đã thanh toán'),
        },
      ]
    );
  };

  // ==================================================
  // TỪ CHỐI XÁC NHẬN THANH TOÁN
  // ==================================================

  const rejectPayment = (order) => {
    if (order.status !== 'Chờ Admin xác nhận') return;

    Alert.alert(
      'Từ chối xác nhận',
      `Bạn chưa xác nhận được giao dịch của đơn ${order.id}?`,
      [
        {
          text: 'Hủy',
          style: 'cancel',
        },
        {
          text: 'Từ chối',
          style: 'destructive',
          onPress: () =>
            updateOrderStatus(
              order,
              'Thanh toán chưa được xác nhận'
            ),
        },
      ]
    );
  };

  // ==================================================
  // KHÁCH XÁC NHẬN ĐÃ CHUYỂN KHOẢN
  // ==================================================

  const customerSubmittedTransfer = (order) => {
    if (currentUser?.role !== 'customer') {
      Alert.alert(
        'Không có quyền',
        'Chỉ khách hàng mới được xác nhận đã chuyển khoản.'
      );
      return;
    }

    if (order.payment !== 'Chuyển khoản') return;

    if (
      order.status !== 'Chờ thanh toán' &&
      order.status !== 'Thanh toán chưa được xác nhận'
    ) {
      return;
    }

    Alert.alert(
      'Xác nhận chuyển khoản',
      `Bạn xác nhận đã chuyển khoản cho đơn ${order.id}?`,
      [
        {
          text: 'Hủy',
          style: 'cancel',
        },
        {
          text: 'Tôi đã chuyển khoản',
          onPress: async () => {
            try {
              if (!db || !dbReady) {
                Alert.alert(
                  'Lỗi',
                  'SQLite chưa sẵn sàng.'
                );
                return;
              }

              const updatedOrders = orders.map((item) =>
                String(item.id) === String(order.id)
                  ? {
                      ...item,
                      status: 'Chờ Admin xác nhận',
                    }
                  : item
              );

              await saveOrders(db, updatedOrders);
              setOrders(updatedOrders);

              Alert.alert(
                'Đã gửi xác nhận',
                'Đơn hàng đang chờ Admin kiểm tra giao dịch.'
              );
            } catch (error) {
              console.error(
                'Customer transfer:',
                error
              );

              Alert.alert(
                'Lỗi',
                error?.message ||
                  'Không thể gửi xác nhận chuyển khoản.'
              );
            }
          },
        },
      ]
    );
  };

  // ==================================================
  // MÀN HÌNH ĐƠN HÀNG
  // ==================================================

  const ordersScreen = () => (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.ordersContent}
    >
      {orders.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📦</Text>

          <Text style={styles.emptyTitle}>
            Chưa có đơn hàng
          </Text>

          <Btn
            title="MUA SẮM NGAY"
            onPress={() => setTab('shop')}
            style={styles.emptyButton}
          />
        </View>
      ) : (
        orders.map((order) => (
          <View
            key={order.id}
            style={styles.orderCard}
          >
            <View style={styles.sumRow}>
              <Text style={styles.orderId}>
                {order.id}
              </Text>

              <Text style={styles.orderStatus}>
                {order.status}
              </Text>
            </View>

            <Text style={styles.meta}>
              {order.createdAt
                ? new Date(
                    order.createdAt
                  ).toLocaleString('vi-VN')
                : ''}
            </Text>

            <Text style={styles.meta}>
              Khách hàng: {order.receiver || 'Chưa có thông tin'}
            </Text>

            <Text style={styles.meta}>
              Số điện thoại: {order.phone || 'Chưa có thông tin'}
            </Text>

            {(order.items || []).map((item, index) => (
              <Text
                key={`${order.id}-${index}`}
                style={styles.orderLine}
              >
                {item.name} · {item.size} · x{item.qty}
              </Text>
            ))}

            <View style={styles.orderDivider} />

            <View style={styles.sumRow}>
              <Text>Phương thức thanh toán</Text>
              <Text>{order.payment}</Text>
            </View>

            <View style={styles.sumRow}>
              <Text>Tổng thanh toán</Text>

              <Text style={styles.price}>
                {money(order.total)}
              </Text>
            </View>

            {/* NÚT DÀNH CHO ADMIN */}
            {currentUser?.role === 'admin' &&
              order.status === 'Chờ Admin xác nhận' && (
                <View
                  style={{
                    marginTop: 14,
                    gap: 10,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => confirmPayment(order)}
                    style={{
                      backgroundColor: '#27834A',
                      padding: 13,
                      borderRadius: 8,
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={{
                        color: '#FFFFFF',
                        fontWeight: '700',
                      }}
                    >
                      XÁC NHẬN ĐÃ NHẬN TIỀN
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => rejectPayment(order)}
                    style={{
                      backgroundColor: '#A94442',
                      padding: 13,
                      borderRadius: 8,
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={{
                        color: '#FFFFFF',
                        fontWeight: '700',
                      }}
                    >
                      TỪ CHỐI XÁC NHẬN
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

            {/* NÚT DÀNH CHO KHÁCH HÀNG */}
            {currentUser?.role === 'customer' &&
              order.payment === 'Chuyển khoản' &&
              (
                order.status === 'Chờ thanh toán' ||
                order.status === 'Thanh toán chưa được xác nhận'
              ) && (
                <TouchableOpacity
                  onPress={() =>
                    customerSubmittedTransfer(order)
                  }
                  style={{
                    backgroundColor: '#27834A',
                    padding: 13,
                    borderRadius: 8,
                    alignItems: 'center',
                    marginTop: 14,
                  }}
                >
                  <Text
                    style={{
                      color: '#FFFFFF',
                      fontWeight: '700',
                    }}
                  >
                    TÔI ĐÃ CHUYỂN KHOẢN
                  </Text>
                </TouchableOpacity>
              )}

            <Text style={styles.orderStorage}>
              Đã lưu trên thiết bị bằng SQLite
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );

  // ==================================================
  // QUẢN LÝ SẢN PHẨM
  // ==================================================
const managedProducts =
  currentUser?.role === 'admin'
    ? products
    : products.filter(
        (product) =>
          String(product.sellerId) === String(currentUser?.id)
      );
  const manageProductsScreen = () => (
    <View style={styles.flex}>
      <Btn
        title="THÊM SẢN PHẨM MỚI"
        onPress={openAddProduct}
        style={styles.manageAddButton}
      />

      <FlatList
  data={managedProducts}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.manageList}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            Chưa có sản phẩm nào.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.manageProductCard}>
            <ProductImage
              uri={item.image}
              style={styles.manageProductImage}
            />

            <View style={styles.manageProductInfo}>
              <Text style={styles.manageProductName}>
                {item.name}
              </Text>

              <Text style={styles.manageProductPrice}>
                {money(item.price)}
              </Text>

              <Text style={styles.manageProductMeta}>
                {item.category} · {item.gender}
              </Text>

              <View style={styles.manageActions}>
                <Btn
                  title="SỬA"
                  kind="outline"
                  onPress={() => openEditProduct(item)}
                  style={styles.manageActionButton}
                />

                <Btn
                  title="XÓA"
                  kind="light"
                  onPress={() => confirmDeleteProduct(item)}
                  style={styles.manageActionButton}
                />
              </View>
            </View>
          </View>
        )}
      />
    </View>
  );

  
  // ==================================================
  // GIAO DIỆN ĐĂNG NHẬP / ĐĂNG KÝ
  // ==================================================

  const renderAuthScreen = () => (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="dark" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.authContainer}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.authLogo}>STYLEHUB</Text>

          <Text style={styles.authTitle}>
            {authScreen === 'login'
              ? 'Đăng nhập'
              : registerType === 'seller'
                ? 'Đăng ký bán hàng'
                : 'Đăng ký khách hàng'}
          </Text>

          <Text style={styles.authSubtitle}>
            {authScreen === 'login'
              ? 'Chào mừng bạn quay trở lại!'
              : 'Tạo tài khoản để sử dụng StyleHub'}
          </Text>

          {/* CHỌN LOẠI TÀI KHOẢN */}
          {authScreen === 'register' && (
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 15 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  padding: 12,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor:
                    registerType === 'customer' ? '#27834A' : '#EEEEEE',
                }}
                onPress={() => setRegisterType('customer')}
              >
                <Text
                  style={{
                    color: registerType === 'customer' ? '#FFFFFF' : '#333333',
                    fontWeight: 'bold',
                  }}
                >
                  Mua hàng
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flex: 1,
                  padding: 12,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor:
                    registerType === 'seller' ? '#27834A' : '#EEEEEE',
                }}
                onPress={() => setRegisterType('seller')}
              >
                <Text
                  style={{
                    color: registerType === 'seller' ? '#FFFFFF' : '#333333',
                    fontWeight: 'bold',
                  }}
                >
                  Bán hàng
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* THÔNG TIN CÁ NHÂN */}
          {authScreen === 'register' && (
            <TextInput
              style={styles.authInput}
              placeholder="Họ và tên"
              value={authForm.fullName}
              onChangeText={(value) =>
                setAuthForm((prev) => ({
                  ...prev,
                  fullName: value,
                }))
              }
            />
          )}

          <TextInput
            style={styles.authInput}
            placeholder="Tên đăng nhập"
            autoCapitalize="none"
            value={authForm.username}
            onChangeText={(value) =>
              setAuthForm((prev) => ({
                ...prev,
                username: value,
              }))
            }
          />

          <TextInput
            style={styles.authInput}
            placeholder="Mật khẩu"
            secureTextEntry
            value={authForm.password}
            onChangeText={(value) =>
              setAuthForm((prev) => ({
                ...prev,
                password: value,
              }))
            }
          />

          {/* THÔNG TIN CỬA HÀNG */}
          {authScreen === 'register' && registerType === 'seller' && (
            <>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: 'bold',
                  marginTop: 10,
                  marginBottom: 10,
                  color: '#222222',
                }}
              >
                Thông tin cửa hàng
              </Text>

              <TextInput
                style={styles.authInput}
                placeholder="Tên cửa hàng"
                value={authForm.storeName}
                onChangeText={(value) =>
                  setAuthForm((prev) => ({
                    ...prev,
                    storeName: value,
                  }))
                }
              />

              <TextInput
                style={styles.authInput}
                placeholder="Số điện thoại cửa hàng"
                keyboardType="phone-pad"
                value={authForm.storePhone}
                onChangeText={(value) =>
                  setAuthForm((prev) => ({
                    ...prev,
                    storePhone: value,
                  }))
                }
              />

              <TextInput
                style={styles.authInput}
                placeholder="Địa chỉ cửa hàng"
                value={authForm.storeAddress}
                onChangeText={(value) =>
                  setAuthForm((prev) => ({
                    ...prev,
                    storeAddress: value,
                  }))
                }
              />

              <TextInput
                style={[
                  styles.authInput,
                  { height: 90, textAlignVertical: 'top' },
                ]}
                placeholder="Mô tả cửa hàng (không bắt buộc)"
                multiline
                value={authForm.storeDescription}
                onChangeText={(value) =>
                  setAuthForm((prev) => ({
                    ...prev,
                    storeDescription: value,
                  }))
                }
              />
            </>
          )}

          {/* NÚT ĐĂNG NHẬP / ĐĂNG KÝ */}
          <TouchableOpacity
            style={styles.authButton}
            disabled={authLoading}
            onPress={
              authScreen === 'login'
                ? handleLogin
                : handleRegister
            }
          >
            <Text style={styles.authButtonText}>
              {authLoading
                ? 'ĐANG XỬ LÝ...'
                : authScreen === 'login'
                  ? 'ĐĂNG NHẬP'
                  : registerType === 'seller'
                    ? 'ĐĂNG KÝ BÁN HÀNG'
                    : 'ĐĂNG KÝ'}
            </Text>
          </TouchableOpacity>

          {/* CHUYỂN ĐỔI ĐĂNG NHẬP / ĐĂNG KÝ */}
          <TouchableOpacity
            style={styles.authSwitch}
            onPress={() => {
              setAuthScreen(
                authScreen === 'login' ? 'register' : 'login'
              );
              setRegisterType('customer');
            }}
          >
            <Text style={styles.authSwitchText}>
              {authScreen === 'login'
                ? 'Chưa có tài khoản? Đăng ký'
                : 'Đã có tài khoản? Đăng nhập'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );

// ==================================================
// MÀN HÌNH TÀI KHOẢN
// ==================================================


const profileScreen = () => (
  <ScrollView
    showsVerticalScrollIndicator={false}
    contentContainerStyle={{
      padding: 20,
    }}
  >
    <View
      style={{
        backgroundColor: '#FFFFFF',
        padding: 20,
        borderRadius: 12,
        marginBottom: 16,
      }}
    >
      <Text
        style={{
          fontSize: 22,
          fontWeight: '700',
          color: '#222222',
          marginBottom: 20,
        }}
      >
        Thông tin tài khoản
      </Text>

      <Text style={styles.label}>Họ và tên</Text>
      <Text style={styles.productName}>
        {profile.name || currentUser?.fullName || 'Khách hàng'}
      </Text>

      <Text style={styles.label}>Tên đăng nhập</Text>
      <Text style={styles.productName}>
        {currentUser?.username || 'Chưa có thông tin'}
      </Text>

      <Text style={styles.label}>Email</Text>
      <Text style={styles.productName}>
        {profile.email || 'Chưa cập nhật'}
      </Text>

      <Text style={styles.label}>Số điện thoại</Text>
      <Text style={styles.productName}>
        {profile.phone || currentUser?.store?.phone || 'Chưa cập nhật'}
      </Text>

      <Text style={styles.label}>Địa chỉ</Text>
      <Text style={styles.productName}>
        {profile.address || currentUser?.store?.address || 'Chưa cập nhật'}
      </Text>

      <Text style={styles.label}>Vai trò</Text>
      <Text style={styles.productName}>
        {currentUser?.role === 'admin'
          ? 'Quản trị viên'
          : currentUser?.role === 'seller'
            ? 'Người bán'
            : 'Khách hàng'}
      </Text>

      {currentUser?.role === 'seller' && (
        <>
          <Text style={styles.label}>Tên cửa hàng</Text>
          <Text style={styles.productName}>
            {currentUser?.store?.name || 'Chưa cập nhật'}
          </Text>
        </>
      )}
    </View>

    {currentUser?.role === 'seller' && (
  <Btn
    title="ĐĂNG BÁN SẢN PHẨM"
    onPress={openAddProduct}
    style={{ marginBottom: 12 }}
  />
)}

{['admin', 'seller'].includes(currentUser?.role) && (
  <Btn
    title="QUẢN LÝ SẢN PHẨM"
    onPress={() => setTab('manage')}
    style={{ marginBottom: 12 }}
  />
)}

    <Btn
      title="ĐĂNG XUẤT"
      kind="outline"
      onPress={handleLogout}
    />
  </ScrollView>
);

  // ==================================================
  // CHỌN NỘI DUNG HIỂN THỊ
  // ==================================================

  const titleMap = {
    home: 'STYLEHUB',
    shop: 'Cửa hàng',
    cart: 'Giỏ hàng',
    orders: 'Đơn hàng',
    favs: 'Yêu thích',
    profile: 'Tài khoản',
    manage: 'Quản lý sản phẩm',
  };

  
  const content =
  tab === 'home'
    ? home()
    : tab === 'shop'
      ? shop()
      : tab === 'cart'
        ? cartScreen()
        : tab === 'orders'
          ? ordersScreen()
          : tab === 'favs'
            ? renderGrid(
                products.filter((product) =>
                  isFavorite(product.id)
                )
              )
            : tab === 'manage' &&
                ['admin', 'seller'].includes(currentUser?.role)
              ? manageProductsScreen()
              : profileScreen();
  // ==================================================
  // MÀN HÌNH KHỞI TẠO
  // ==================================================

  if (!dbReady) {
    return (
      <SafeAreaView style={styles.safe}>
        <ExpoStatusBar style="dark" />

        <View style={styles.loadingContainer}>
          {dbError ? (
            <>
              <Text style={styles.emptyIcon}>⚠️</Text>

              <Text style={styles.emptyTitle}>
                Không thể mở cơ sở dữ liệu
              </Text>

              <Text style={styles.errorText}>
                {dbError}
              </Text>

              <Btn
                title={retrying ? 'ĐANG THỬ...' : 'THỬ TẢI LẠI'}
                disabled={retrying}
                onPress={retryDatabase}
                style={styles.retryButton}
              />
            </>
          ) : (
            <>
              <ActivityIndicator
                size="large"
                color="#A66D49"
              />

              <Text style={styles.muted}>
                Đang khởi tạo cơ sở dữ liệu SQLite...
              </Text>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // ==================================================
  // BẮT BUỘC ĐĂNG NHẬP
  // ==================================================

  if (!currentUser) {
    return renderAuthScreen();
  }

  // ==================================================
  // GIAO DIỆN CHÍNH
  // ==================================================

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="dark" />

      <Header
        title={titleMap[tab]}
        right={
          tab === 'home'
            ? {
                label: '♡',
                onPress: () => setTab('favs'),
              }
            : null
        }
      />

      <View style={styles.flex}>{content}</View>

      {/* THANH ĐIỀU HƯỚNG */}

      <View style={styles.tabBar}>
        {[
          ['home', '⌂', 'Trang chủ'],
          ['shop', '⌕', 'Cửa hàng'],
          ['cart', '▢', 'Giỏ hàng'],
          ['orders', '▤', 'Đơn hàng'],
          ['profile', '☺', 'Tài khoản'],
        ].map(([id, icon, label]) => (
          <TouchableOpacity
            key={id}
            activeOpacity={0.7}
            onPress={() => setTab(id)}
            style={styles.tab}
          >
            <Text
              style={[
                styles.tabIcon,
                tab === id && styles.tabSelected,
              ]}
            >
              {icon}
              {id === 'cart' && cartCount > 0
                ? ` ${cartCount}`
                : ''}
            </Text>

            <Text
              style={[
                styles.tabLabel,
                tab === id && styles.tabSelected,
              ]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* MODAL CHI TIẾT SẢN PHẨM */}

      <Modal
        visible={!!selected}
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <SafeAreaView style={styles.safe}>
          <Header
            title="Chi tiết sản phẩm"
            back
            onBack={() => setSelected(null)}
          />

          {selected && (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.detailContent}
            >
              <ProductImage
                uri={selected.image}
                style={styles.detailImage}
              />

              <View style={styles.detailInfo}>
                <Text style={styles.detailName}>
                  {selected.name}
                </Text>

                <Text style={styles.priceLarge}>
                  {money(selected.price)}
                </Text>

                <Text style={styles.meta}>
                  ★ {selected.rating || 0} · Đã bán {selected.sold || 0}
                </Text>

                <Text style={styles.description}>
                  {selected.description || 'Chưa có mô tả sản phẩm.'}
                </Text>

                <Text style={styles.label}>Kích thước</Text>

                <View style={styles.optionRow}>
                  {(selected.sizes?.length
                    ? selected.sizes
                    : ['S', 'M', 'L', 'XL']
                  ).map((value) => (
                    <TouchableOpacity
                      key={value}
                      onPress={() => setSize(value)}
                      style={[
                        styles.option,
                        size === value && styles.optionActive,
                      ]}
                    >
                      <Text
                        style={
                          size === value
                            ? styles.optionTextActive
                            : styles.optionText
                        }
                      >
                        {value}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Màu sắc</Text>

                <View style={styles.optionRow}>
                  {(selected.colors?.length
                    ? selected.colors
                    : ['Đen', 'Trắng']
                  ).map((value) => (
                    <TouchableOpacity
                      key={value}
                      onPress={() => setColor(value)}
                      style={[
                        styles.option,
                        color === value && styles.optionActive,
                      ]}
                    >
                      <Text
                        style={
                          color === value
                            ? styles.optionTextActive
                            : styles.optionText
                        }
                      >
                        {value}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Số lượng</Text>

                <View style={styles.qtyRow}>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() =>
                      setQty((old) => Math.max(1, old - 1))
                    }
                  >
                    <Text>−</Text>
                  </TouchableOpacity>

                  <Text style={styles.qtyText}>{qty}</Text>

                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() =>
                      setQty((old) => old + 1)
                    }
                  >
                    <Text>+</Text>
                  </TouchableOpacity>
                </View>

                <Btn
                  title="THÊM VÀO GIỎ HÀNG"
                  onPress={() =>
                    addCart(selected, size, color, qty)
                  }
                  style={styles.addCartButton}
                />
              </View>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* MODAL THANH TOÁN */}

      <Modal
        visible={checkout}
        animationType="slide"
        onRequestClose={() => {
          if (!loading) setCheckout(false);
        }}
      >
        <SafeAreaView style={styles.safe}>
          <Header
            title="Thanh toán"
            back
            onBack={() => {
              if (!loading) setCheckout(false);
            }}
          />

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.flex}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.checkoutContent}
            >
              <Text style={styles.sectionTitle}>
                Thông tin nhận hàng
              </Text>

              {[
                ['Họ và tên', receiver, setReceiver],
                ['Số điện thoại', phone, setPhone],
                ['Địa chỉ giao hàng', address, setAddress],
                ['Ghi chú', note, setNote],
              ].map(([label, value, setter]) => (
                <View key={label}>
                  <Text style={styles.label}>{label}</Text>

                  <TextInput
                    value={value}
                    onChangeText={setter}
                    style={styles.field}
                    placeholder={label}
                    editable={!loading}
                    keyboardType={
                      label === 'Số điện thoại'
                        ? 'phone-pad'
                        : 'default'
                    }
                  />
                </View>
              ))}

              <Text style={styles.label}>
                Phương thức thanh toán
              </Text>

              <View style={styles.optionRow}>
                {['COD', 'Chuyển khoản'].map((value) => (
                  <TouchableOpacity
                    key={value}
                    disabled={loading}
                    onPress={() => setPayment(value)}
                    style={[
                      styles.option,
                      payment === value && styles.optionActive,
                    ]}
                  >
                    <Text
                      style={
                        payment === value
                          ? styles.optionTextActive
                          : styles.optionText
                      }
                    >
                      {value}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.summary}>
                <View style={styles.sumRow}>
                  <Text>Tạm tính</Text>
                  <Text>{money(subtotal)}</Text>
                </View>

                <View style={styles.sumRow}>
                  <Text>Phí vận chuyển</Text>
                  <Text>
                    {shipping ? money(shipping) : 'Miễn phí'}
                  </Text>
                </View>

                <View style={styles.sumRow}>
                  <Text style={styles.totalLabel}>
                    Tổng thanh toán
                  </Text>

                  <Text style={styles.total}>
                    {money(subtotal + shipping)}
                  </Text>
                </View>

                <Btn
                  title={
                    loading
                      ? 'ĐANG XỬ LÝ...'
                      : 'XÁC NHẬN ĐẶT HÀNG'
                  }
                  disabled={loading}
                  onPress={placeOrder}
                  style={styles.checkoutButton}
                />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* MODAL QUẢN LÝ SẢN PHẨM */}

      <Modal
        visible={showProductForm}
        animationType="slide"
        onRequestClose={() => {
          if (!productSaving) {
            setShowProductForm(false);
            setEditingProduct(null);
          }
        }}
      >
        <SafeAreaView style={styles.safe}>
          <Header
            title={editingProduct ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}
            back
            onBack={() => {
              if (!productSaving) {
                setShowProductForm(false);
                setEditingProduct(null);
              }
            }}
          />

          <ScrollView
            contentContainerStyle={styles.checkoutContent}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.label}>Tên sản phẩm</Text>

            <TextInput
              style={styles.field}
              value={productForm.name}
              onChangeText={(value) =>
                setProductForm((old) => ({ ...old, name: value }))
              }
              placeholder="Nhập tên sản phẩm"
            />

            <Text style={styles.label}>Danh mục</Text>

            <TextInput
              style={styles.field}
              value={productForm.category}
              onChangeText={(value) =>
                setProductForm((old) => ({ ...old, category: value }))
              }
              placeholder="Ví dụ: Áo, Quần, Váy"
            />

            <Text style={styles.label}>Giới tính</Text>

            <View style={styles.optionRow}>
              {['Nam', 'Nữ'].map((value) => (
                <TouchableOpacity
                  key={value}
                  onPress={() =>
                    setProductForm((old) => ({
                      ...old,
                      gender: value,
                    }))
                  }
                  style={[
                    styles.option,
                    productForm.gender === value &&
                      styles.optionActive,
                  ]}
                >
                  <Text
                    style={
                      productForm.gender === value
                        ? styles.optionTextActive
                        : styles.optionText
                    }
                  >
                    {value}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Giá bán</Text>

            <TextInput
              style={styles.field}
              value={productForm.price}
              onChangeText={(value) =>
                setProductForm((old) => ({ ...old, price: value }))
              }
              keyboardType="numeric"
              placeholder="Nhập giá bán"
            />

            <Text style={styles.label}>Giá cũ</Text>

            <TextInput
              style={styles.field}
              value={productForm.oldPrice}
              onChangeText={(value) =>
                setProductForm((old) => ({
                  ...old,
                  oldPrice: value,
                }))
              }
              keyboardType="numeric"
              placeholder="Nhập giá cũ nếu có"
            />

            <Text style={styles.label}>Đánh giá</Text>

            <TextInput
              style={styles.field}
              value={productForm.rating}
              onChangeText={(value) =>
                setProductForm((old) => ({ ...old, rating: value }))
              }
              keyboardType="numeric"
              placeholder="5"
            />

            <Text style={styles.label}>Số lượng đã bán</Text>

            <TextInput
              style={styles.field}
              value={productForm.sold}
              onChangeText={(value) =>
                setProductForm((old) => ({ ...old, sold: value }))
              }
              keyboardType="numeric"
              placeholder="0"
            />

            <Text style={styles.label}>Kích thước</Text>

            <TextInput
              style={styles.field}
              value={productForm.sizes}
              onChangeText={(value) =>
                setProductForm((old) => ({ ...old, sizes: value }))
              }
              placeholder="S, M, L, XL"
            />

            <Text style={styles.label}>Màu sắc</Text>

            <TextInput
              style={styles.field}
              value={productForm.colors}
              onChangeText={(value) =>
                setProductForm((old) => ({ ...old, colors: value }))
              }
              placeholder="Đen, Trắng"
            />

            <Text style={styles.label}>Mô tả</Text>

            <TextInput
              style={[styles.field, { minHeight: 90 }]}
              value={productForm.description}
              onChangeText={(value) =>
                setProductForm((old) => ({
                  ...old,
                  description: value,
                }))
              }
              multiline
              placeholder="Mô tả sản phẩm"
            />

            <Text style={styles.label}>Ảnh sản phẩm</Text>

            <Btn
              title="CHỌN ẢNH TỪ THƯ VIỆN"
              kind="outline"
              onPress={chooseProductImage}
            />

            {productForm.image ? (
              <ProductImage
                uri={productForm.image}
                style={styles.detailImage}
              />
            ) : null}

            <Btn
              title={
                productSaving
                  ? 'ĐANG LƯU...'
                  : editingProduct
                    ? 'CẬP NHẬT SẢN PHẨM'
                    : 'THÊM SẢN PHẨM'
              }
              disabled={productSaving}
              onPress={saveProductForm}
              style={styles.checkoutButton}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* MODAL QUÉT MÃ VẠCH */}

      <Modal
        visible={showScanner}
        animationType="slide"
        onRequestClose={() => setShowScanner(false)}
      >
        <SafeAreaView style={styles.safe}>
          <Header
            title="Quét mã vạch"
            back
            onBack={() => setShowScanner(false)}
          />

          {cameraPermission?.granted ? (
            <View style={{ flex: 1 }}>
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{
                  barcodeTypes: [
                    'qr',
                    'ean13',
                    'ean8',
                    'upc_a',
                    'upc_e',
                    'code128',
                    'code39',
                  ],
                }}
                onBarcodeScanned={
                  scannedCode
                    ? undefined
                    : handleBarcodeScanned
                }
              />

              <View style={{ padding: 20 }}>
                <Text style={styles.sectionTitle}>
                  Đưa mã vạch vào khung Camera để quét.
                </Text>

                <Text style={styles.muted}>
                  Mã quét sẽ được dùng để tìm sản phẩm trong cửa hàng.
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.loadingContainer}>
              <Text style={styles.emptyTitle}>
                Chưa được cấp quyền Camera
              </Text>

              <Btn
                title="CẤP QUYỀN CAMERA"
                onPress={async () => {
                  const permission =
                    await requestCameraPermission();

                  if (permission.granted) {
                    setScannedCode('');
                  }
                }}
              />
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}


// ==================================================
// STYLE
// ==================================================

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FAF9F6',
  },
  flex: {
    flex: 1,
  },
  disabled: {
    opacity: 0.45,
  },
  header: {
    height: 54,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#EEEAE4',
    backgroundColor: '#FAF9F6',
  },
  brandMark: {
    fontSize: 27,
    fontWeight: '900',
    color: '#B47B55',
    width: 35,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#25231F',
    flex: 1,
    textAlign: 'center',
  },
  headerRight: {
    width: 35,
    alignItems: 'flex-end',
  },
  headerAction: {
    fontSize: 25,
    color: '#B47B55',
  },
  back: {
    width: 35,
  },
  headerIcon: {
    fontSize: 34,
    color: '#25231F',
  },
  btn: {
    backgroundColor: '#25231F',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLight: {
    backgroundColor: '#E9E1D7',
  },
  btnOutline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#25231F',
  },
  btnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 1,
  },
  btnTextDark: {
    color: '#25231F',
  },
  hero: {
    margin: 16,
    backgroundColor: '#E9E1D7',
    padding: 24,
    minHeight: 245,
    justifyContent: 'center',
  },
  heroEyebrow: {
    fontSize: 10,
    letterSpacing: 2,
    color: '#946D4F',
    fontWeight: '800',
  },
  heroTitle: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '900',
    color: '#28231F',
    marginTop: 12,
    letterSpacing: 1,
  },
  heroSub: {
    fontSize: 12,
    color: '#675D54',
    marginTop: 8,
  },
  heroButton: {
    alignSelf: 'flex-start',
    marginTop: 18,
  },
  homeContent: {
    paddingBottom: 100,
  },
  sectionHead: {
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#25231F',
  },
  seeAll: {
    color: '#A77A56',
    fontSize: 12,
    fontWeight: '700',
  },
  categoryScroll: {
    paddingHorizontal: 16,
    gap: 10,
  },
  categoryChip: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    backgroundColor: '#EEE8E0',
    borderRadius: 30,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#51473D',
  },
  homeGrid: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  homeProductRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  productCard: {
    width: '48%',
    marginBottom: 20,
  },
  productImageWrap: {
    height: 205,
    backgroundColor: '#EEEAE4',
    position: 'relative',
  },
  productImage: {
  width: '100%',
  height: '100%',
},

imageFallback: {
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#E9E1D7',
},

imageFallbackText: {
  fontSize: 12,
  fontWeight: '700',
  color: '#786B5E',
},
  heart: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFFE8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartText: {
    fontSize: 20,
    color: '#222',
  },
  heartActive: {
    color: '#D45D55',
  },
  saleTag: {
    position: 'absolute',
    left: 8,
    top: 8,
    backgroundColor: '#B66E55',
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
    padding: 5,
  },
  productName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#292722',
    marginTop: 8,
    minHeight: 32,
  },
  price: {
    fontSize: 13,
    fontWeight: '900',
    color: '#9B6547',
    marginTop: 4,
  },
  meta: {
    fontSize: 10,
    color: '#8A857E',
    marginTop: 5,
  },
  searchWrap: {
    margin: 16,
    marginBottom: 8,
    backgroundColor: '#F0EDE8',
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  searchIcon: {
    fontSize: 25,
    color: '#7C7167',
  },
  searchInput: {
    flex: 1,
    paddingHorizontal: 8,
    color: '#28231F',
  },
  clear: {
    fontSize: 20,
    color: '#8A857E',
  },
  filterRow: {
  paddingHorizontal: 16,
  paddingVertical: 10,
  alignItems: 'center',
  gap: 10,
},

filterChip: {
  minHeight: 40,
  paddingHorizontal: 16,
  paddingVertical: 9,
  borderWidth: 1,
  borderColor: '#D8CFC4',
  borderRadius: 22,
  backgroundColor: '#FFFFFF',
  alignItems: 'center',
  justifyContent: 'center',
},

filterActive: {
  backgroundColor: '#28231F',
  borderColor: '#28231F',
},

filterText: {
  fontSize: 13,
  fontWeight: '700',
  color: '#39332D',
  includeFontPadding: false,
},

filterTextActive: {
  color: '#FFFFFF',
  fontWeight: '800',
},
  genderRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    paddingVertical: 5,
  },
  genderChip: {
    borderWidth: 1,
    borderColor: '#E2DDD5',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
  },
  genderActive: {
    backgroundColor: '#E9E1D7',
    borderColor: '#B47B55',
  },
  genderText: {
    color: '#62574B',
    fontSize: 11,
  },
  genderTextActive: {
    color: '#8D5D3E',
    fontWeight: '800',
  },
  sortRow: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  resultText: {
    fontSize: 11,
    color: '#827A70',
  },
  sortText: {
    fontSize: 11,
    color: '#62574B',
  },
  gridRow: {
    justifyContent: 'space-between',
  },
  gridContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  promo: {
    margin: 16,
    backgroundColor: '#28231F',
    padding: 20,
  },
  promoTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 1,
  },
  promoText: {
    fontSize: 11,
    color: '#D8CFC4',
    marginTop: 6,
  },
  tabBar: {
    height: 62,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderColor: '#EEEAE4',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tab: {
    alignItems: 'center',
    flex: 1,
  },
  tabIcon: {
    fontSize: 19,
    color: '#91887D',
  },
  tabLabel: {
    fontSize: 9,
    color: '#91887D',
    marginTop: 2,
  },
  tabSelected: {
    color: '#A66D49',
    fontWeight: '900',
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 45,
  },
  emptyIcon: {
    fontSize: 44,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 12,
    color: '#28231F',
    textAlign: 'center',
  },
  muted: {
    color: '#898177',
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 16,
  },
  cartContent: {
    padding: 16,
    paddingBottom: 110,
  },
  cartItem: {
    flexDirection: 'row',
    gap: 13,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#EAE5DE',
  },
  cartImage: {
    width: 94,
    height: 115,
    backgroundColor: '#EEEAE4',
  },
  cartInfo: {
    flex: 1,
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderWidth: 1,
    borderColor: '#DDD5CB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    color: '#28231F',
    fontSize: 13,
  },
  remove: {
    color: '#B66E55',
    fontSize: 11,
    marginLeft: 12,
  },
  summary: {
    backgroundColor: '#F0EDE8',
    padding: 17,
    marginTop: 20,
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  totalLabel: {
    fontWeight: '800',
    color: '#28231F',
  },
  total: {
    fontSize: 17,
    fontWeight: '900',
    color: '#9B6547',
  },
  checkoutButton: {
    marginTop: 14,
  },
  orderCard: {
    padding: 16,
    backgroundColor: '#FFF',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEEAE4',
  },
  orderId: {
    fontSize: 12,
    fontWeight: '900',
    color: '#28231F',
  },
  orderStatus: {
    fontSize: 11,
    color: '#A66D49',
    fontWeight: '800',
  },
  orderLine: {
    fontSize: 11,
    color: '#625B53',
    marginTop: 8,
  },
  orderDivider: {
    height: 1,
    backgroundColor: '#EEEAE4',
    marginTop: 12,
  },
  orderStorage: {
    fontSize: 10,
    color: '#8A857E',
    marginTop: 12,
  },
  ordersContent: {
    padding: 16,
    paddingBottom: 100,
  },
  profileContent: {
    padding: 18,
    paddingBottom: 100,
  },
  profileHero: {
    alignItems: 'center',
    padding: 25,
    backgroundColor: '#EEE8E0',
    marginBottom: 18,
  },
  profileAvatar: {
    fontSize: 34,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
    color: '#28231F',
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: '#62594F',
    marginTop: 15,
    marginBottom: 7,
  },
  field: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5DED5',
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 13,
    color: '#28231F',
  },
  profileSave: {
    marginTop: 18,
  },
  apiBox: {
    marginTop: 20,
    padding: 14,
    backgroundColor: '#F0EDE8',
  },
  apiTitle: {
    fontSize: 11,
    fontWeight: '900',
    color: '#62594F',
    marginBottom: 8,
  },
  apiHint: {
    fontSize: 10,
    color: '#81796F',
    marginTop: 5,
    lineHeight: 16,
  },
  detailContent: {
    paddingBottom: 30,
  },
  detailImage: {
    width: '100%',
    height: 410,
    backgroundColor: '#EEEAE4',
  },
  detailInfo: {
    padding: 20,
  },
  detailName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#28231F',
  },
  priceLarge: {
    fontSize: 20,
    fontWeight: '900',
    color: '#9B6547',
    marginTop: 10,
  },
  description: {
    fontSize: 12,
    color: '#6F685F',
    lineHeight: 20,
    marginTop: 14,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 9,
    flexWrap: 'wrap',
    marginTop: 8,
  },
  option: {
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#DDD5CB',
    minWidth: 48,
    alignItems: 'center',
  },
  optionActive: {
    backgroundColor: '#28231F',
    borderColor: '#28231F',
  },
  optionText: {
    color: '#28231F',
  },
  optionTextActive: {
    color: '#FFF',
    fontWeight: '800',
  },
  addCartButton: {
    marginTop: 24,
  },
  checkoutContent: {
    padding: 18,
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  errorText: {
    color: '#A94442',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 18,
  },
    retryButton: {
    marginTop: 18,
  },

  // QUẢN LÝ SẢN PHẨM
  manageAddButton: {
    margin: 16,
    marginBottom: 8,
  },

  manageList: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },

  emptyText: {
    textAlign: 'center',
    color: '#898177',
    padding: 25,
    fontSize: 13,
  },

  manageProductCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEEAE4',
    gap: 12,
  },

  manageProductImage: {
    width: 95,
    height: 120,
    backgroundColor: '#EEEAE4',
  },

  manageProductInfo: {
    flex: 1,
    justifyContent: 'center',
  },

  manageProductName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#28231F',
  },

  manageProductPrice: {
    fontSize: 13,
    fontWeight: '900',
    color: '#9B6547',
    marginTop: 7,
  },

  manageProductMeta: {
    fontSize: 10,
    color: '#898177',
    marginTop: 5,
  },

  manageActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },

  manageActionButton: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
    // ĐĂNG NHẬP VÀ ĐĂNG KÝ
  authContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
    backgroundColor: '#FFFFFF',
  },

  authLogo: {
    fontSize: 32,
    fontWeight: '900',
    color: '#222222',
    textAlign: 'center',
    letterSpacing: 4,
    marginBottom: 35,
  },

  authTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#222222',
    textAlign: 'center',
  },

  authSubtitle: {
    fontSize: 14,
    color: '#888888',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 30,
  },

  authInput: {
    height: 52,
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 10,
    paddingHorizontal: 15,
    marginBottom: 15,
    fontSize: 15,
    color: '#222222',
    backgroundColor: '#FFFFFF',
  },

  authButton: {
    height: 52,
    backgroundColor: '#222222',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },

  authButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  authSwitch: {
    alignItems: 'center',
    marginTop: 25,
  },

  authSwitchText: {
    color: '#333333',
    fontSize: 14,
    fontWeight: '600',
  },
});