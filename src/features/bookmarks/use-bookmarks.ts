import { useState, useCallback, useEffect } from "react";

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  category: string;
  createdAt: string;
}

const STORAGE_KEY = "cortex-bookmarks";

function loadBookmarks(): Bookmark[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveBookmarks(bookmarks: Bookmark[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
}

export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(loadBookmarks);

  useEffect(() => {
    saveBookmarks(bookmarks);
  }, [bookmarks]);

  const addBookmark = useCallback(
    (data: Omit<Bookmark, "id" | "createdAt">) => {
      const bookmark: Bookmark = {
        ...data,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      setBookmarks((prev) => [bookmark, ...prev]);
      return bookmark;
    },
    []
  );

  const removeBookmark = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const updateBookmark = useCallback(
    (id: string, data: Partial<Omit<Bookmark, "id" | "createdAt">>) => {
      setBookmarks((prev) =>
        prev.map((b) => (b.id === id ? { ...b, ...data } : b))
      );
    },
    []
  );

  const categories = Array.from(
    new Set(bookmarks.map((b) => b.category).filter(Boolean))
  ).sort();

  return { bookmarks, categories, addBookmark, removeBookmark, updateBookmark };
}
