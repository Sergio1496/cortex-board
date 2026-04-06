type MockType = "terminal" | "editor" | "notes";

export function MockTile({ type, title }: { type: MockType; title: string }) {
  switch (type) {
    case "terminal":
      return <TerminalMock />;
    case "editor":
      return <EditorMock title={title} />;
    case "notes":
      return <NotesMock />;
  }
}

function TerminalMock() {
  return (
    <div className="h-full bg-[hsl(0,0%,6%)] p-3 font-mono text-[11.5px] leading-relaxed overflow-auto">
      <div className="text-green-400">$ pnpm dev</div>
      <div className="text-muted-foreground mt-0.5">
        <span className="text-muted-foreground/60">&gt;</span> cortex-web@0.1.0 dev
      </div>
      <div className="text-muted-foreground">
        <span className="text-muted-foreground/60">&gt;</span> vite
      </div>
      <div className="mt-2 text-muted-foreground/70">VITE v7.3.1 ready in 412 ms</div>
      <div className="mt-1 text-muted-foreground/70">
        ➜ Local: <span className="text-cyan-400">http://localhost:1420/</span>
      </div>
      <div className="text-muted-foreground/70">➜ press h + enter to show help</div>
      <div className="mt-3 text-green-400 flex items-center gap-2">
        $ <span className="inline-block h-3.5 w-1.5 bg-green-400 animate-pulse" />
      </div>
    </div>
  );
}

function EditorMock({ title }: { title: string }) {
  const lines = [
    { n: 1, c: <><span className="text-pink-400">import</span> <span className="text-sky-300">{"{ useState }"}</span> <span className="text-pink-400">from</span> <span className="text-amber-300">"react"</span>;</> },
    { n: 2, c: <><span className="text-pink-400">import</span> <span className="text-sky-300">{"{ SessionRail }"}</span> <span className="text-pink-400">from</span> <span className="text-amber-300">"./session-rail"</span>;</> },
    { n: 3, c: <>&nbsp;</> },
    { n: 4, c: <><span className="text-pink-400">export function</span> <span className="text-yellow-300">App</span>() {"{"}</> },
    { n: 5, c: <>&nbsp;&nbsp;<span className="text-pink-400">const</span> [view, setView] = <span className="text-yellow-300">useState</span>(<span className="text-amber-300">"canvas"</span>);</> },
    { n: 6, c: <>&nbsp;&nbsp;<span className="text-pink-400">return</span> (</> },
    { n: 7, c: <>&nbsp;&nbsp;&nbsp;&nbsp;&lt;<span className="text-red-300">SessionRail</span> /&gt;</> },
    { n: 8, c: <>&nbsp;&nbsp;);</> },
    { n: 9, c: <>{"}"}</> },
  ];
  return (
    <div className="h-full bg-[hsl(0,0%,9%)] flex flex-col">
      <div className="border-b border-white/[0.04] px-3 py-1.5 text-[11px] text-muted-foreground flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        <span className="font-mono">{title}</span>
      </div>
      <div className="flex-1 overflow-auto font-mono text-[11.5px] leading-[1.7] py-2">
        {lines.map((l) => (
          <div key={l.n} className="flex hover:bg-white/[0.02]">
            <span className="w-10 shrink-0 text-right pr-3 text-muted-foreground/30 select-none">
              {l.n}
            </span>
            <span className="text-foreground/90">{l.c}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function NotesMock() {
  return (
    <div className="h-full bg-[hsl(0,0%,8%)] p-4 overflow-auto">
      <div className="max-w-prose space-y-2 text-[13px]">
        <h2 className="text-base font-semibold text-foreground">Sprint 42 — notes</h2>
        <p className="text-muted-foreground">
          Replicar modelo idx0: sessions + canvas + tiles con webviews. Nada de window
          reparenting.
        </p>
        <ul className="list-disc list-inside text-muted-foreground space-y-1 pl-1">
          <li>
            <span className="text-foreground">Canvas:</span> dockview-react
          </li>
          <li>
            <span className="text-foreground">Editor:</span> code-server en webview
          </li>
          <li>
            <span className="text-foreground">Persistencia:</span> SQLite por sesión
          </li>
          <li>Bookmarks globales + de sesión</li>
        </ul>
        <p className="text-muted-foreground/60 italic text-[12px] pt-2">
          ← Sidebar izquierdo muestra sessions. Inner sidebar muestra bookmarks de la
          sesión activa.
        </p>
      </div>
    </div>
  );
}
