
import { create } from 'zustand';

export const useCartStore = create((set) => ({
  cart: [],

  // Gán toàn bộ giỏ hàng hoặc cập nhật bằng callback
  setCart: (cart) =>
    set((state) => ({
      cart:
        typeof cart === 'function'
          ? cart(state.cart)
          : Array.isArray(cart)
            ? cart
            : [],
    })),

  // Thêm sản phẩm vào giỏ
  addItem: (product, size, color, qty = 1) =>
    set((state) => {
      const index = state.cart.findIndex(
        (item) =>
          String(item.id) === String(product.id) &&
          item.size === size &&
          item.color === color
      );

      if (index >= 0) {
        const newCart = [...state.cart];

        newCart[index] = {
          ...newCart[index],
          qty: Number(newCart[index].qty || 0) + qty,
        };

        return { cart: newCart };
      }

      return {
        cart: [
          ...state.cart,
          { ...product, size, color, qty },
        ],
      };
    }),

  // Cập nhật số lượng
  updateQty: (index, qty) =>
    set((state) => ({
      cart: state.cart.map((item, i) =>
        i === index
          ? { ...item, qty: Math.max(1, Number(qty) || 1) }
          : item
      ),
    })),

  // Xóa sản phẩm
  removeItem: (index) =>
    set((state) => ({
      cart: state.cart.filter((_, i) => i !== index),
    })),

  // Xóa toàn bộ giỏ hàng
  clearCart: () => set({ cart: [] }),
}));
