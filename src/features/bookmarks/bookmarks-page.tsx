import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Search, Plus, Globe, Folder, Trash2, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { useBookmarks } from "./use-bookmarks";

const defaultCategories = ["Dev", "Docs", "Design", "Tools", "Other"];

export function BookmarksPage() {
  const { bookmarks, categories, addBookmark, removeBookmark } = useBookmarks();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newCategory, setNewCategory] = useState("Other");

  const allCategories = ["All", ...new Set([...defaultCategories, ...categories])];

  const filtered = bookmarks.filter((b) => {
    const matchesSearch =
      !search ||
      b.title.toLowerCase().includes(search.toLowerCase()) ||
      b.url.toLowerCase().includes(search.toLowerCase());
    const matchesCategory =
      activeCategory === "All" || b.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) return;
    addBookmark({
      title: newTitle.trim(),
      url: newUrl.trim().startsWith("http") ? newUrl.trim() : `https://${newUrl.trim()}`,
      category: newCategory,
    });
    setNewTitle("");
    setNewUrl("");
    setShowAdd(false);
  }

  return (
    <div className="flex h-full">
      {/* Categories sidebar */}
      <div className="flex w-44 flex-col border-r border-border p-3">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Categories
        </h2>
        <nav className="flex flex-col gap-0.5">
          {allCategories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={cn(
                "flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors text-left",
                activeCategory === cat
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent/50"
              )}
            >
              <Folder className="h-3.5 w-3.5" />
              {cat}
              <span className="ml-auto text-[10px] text-muted-foreground/60">
                {cat === "All"
                  ? bookmarks.length
                  : bookmarks.filter((b) => b.category === cat).length}
              </span>
            </button>
          ))}
        </nav>
      </div>

      {/* Main content */}
      <div className="flex flex-1 flex-col">
        {/* Header */}
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bookmarks..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Button
            size="sm"
            className="h-8 text-xs gap-1"
            onClick={() => setShowAdd(!showAdd)}
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>

        {/* Add form */}
        {showAdd && (
          <form onSubmit={handleAdd} className="flex items-center gap-2 border-b border-border px-4 py-2">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Title"
              className="h-7 text-xs flex-1"
            />
            <Input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="URL"
              className="h-7 text-xs flex-1"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="h-7 rounded-md border border-input bg-background px-2 text-xs"
            >
              {defaultCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <Button type="submit" size="sm" className="h-7 text-xs">
              Save
            </Button>
          </form>
        )}

        {/* Bookmarks list */}
        <ScrollArea className="flex-1">
          <div className="p-4 space-y-1">
            {filtered.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-8">
                {bookmarks.length === 0
                  ? "No bookmarks yet. Add one to get started!"
                  : "No bookmarks match your search"}
              </p>
            ) : (
              filtered.map((bookmark, i) => (
                <div key={bookmark.id}>
                  <div className="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-accent/50 group">
                    <Globe className="h-4 w-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {bookmark.title}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {bookmark.url}
                      </p>
                    </div>
                    <span className="text-[10px] text-muted-foreground/60 shrink-0">
                      {bookmark.category}
                    </span>
                    <div className="flex gap-0.5 opacity-0 group-hover:opacity-100">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => openUrl(bookmark.url).catch(console.error)}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive"
                        onClick={() => removeBookmark(bookmark.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  {i < filtered.length - 1 && <Separator className="my-0.5" />}
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
