import { create } from "zustand";
import { type Line, type User, type Row } from "./api";
export type Panel = { name: string; data?: Row };
interface UI {
  user?: User;
  panel?: Panel;
  open: (name?: string, data?: Row) => void;
  basket: Line[];
  line: (value: Line) => void;
  likes: string[];
  like: (id: string) => void;
}
export const useUI = create<UI>((set) => ({
  open: (name, data) => set({ panel: name ? { name, data } : undefined }),
  basket: [],
  line: (l) =>
    set((s) => ({
      basket: [
        ...s.basket.filter((x) => x.product._id !== l.product._id),
        ...(l.qty > 0 ? [l] : []),
      ],
    })),
  likes: [],
  like: (id) =>
    set((s) => ({
      likes: s.likes.includes(id)
        ? s.likes.filter((x) => x !== id)
        : [...s.likes, id],
    })),
}));
