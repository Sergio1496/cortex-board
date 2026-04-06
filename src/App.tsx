import { Titlebar } from "@/components/titlebar";
import { SessionProvider } from "@/features/sessions/session-store";
import { SessionSidebar } from "@/features/sessions/session-sidebar";
import { SessionCanvas } from "@/features/sessions/session-canvas";

// Legacy compat — old sidebar/section-switcher/browser-page still import this
export type ActiveView = "browser" | "bookmarks" | "terminal";

function AppShell() {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <Titlebar />
      <div className="flex flex-1 overflow-hidden">
        <SessionSidebar />
        <main className="flex-1 overflow-hidden relative rounded-tl-xl">
          <SessionCanvas />
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <SessionProvider>
      <AppShell />
    </SessionProvider>
  );
}

export default App;
