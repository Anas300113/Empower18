import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { prerender } from "react-dom/static";
import { Router } from "wouter";
import { AuthProvider } from "../client/src/_core/hooks/useAuth";
import { trpc } from "../client/src/lib/trpc";
import Empower18 from "../client/src/pages/Empower18";
import { publicPages } from "../shared/pages";

export async function renderPages(template: string, origin: string | null) {
  const pages: Record<string, string> = {};
  const shell = template.replace(
    /<title>[\s\S]*?<meta property="og:type" content="website"\s*\/>/,
    ""
  );
  if (shell === template || !shell.includes('<div id="root"></div>'))
    throw new Error("Unexpected Vite page template");
  pages["shell.html"] = shell.replace(
    "</head>",
    '<title>Empower18</title><meta name="robots" content="noindex,follow"></head>'
  );
  for (const [path, metadata] of Object.entries(publicPages)) {
    const queryClient = new QueryClient();
    const client = trpc.createClient({ links: [] });
    const canonical = origin && new URL(path, origin).href;
    const { prelude } = await prerender(
      <>
        <title>{metadata.title}</title>
        <meta name="description" content={metadata.description} />
        <meta property="og:title" content={metadata.title} />
        <meta property="og:description" content={metadata.description} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Empower18" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={metadata.title} />
        <meta name="twitter:description" content={metadata.description} />
        {canonical && <link rel="canonical" href={canonical} />}
        {canonical && <meta property="og:url" content={canonical} />}
        <div id="root">
          <Router ssrPath={path}>
            <trpc.Provider client={client} queryClient={queryClient}>
              <QueryClientProvider client={queryClient}>
                <AuthProvider>
                  <Empower18 />
                </AuthProvider>
              </QueryClientProvider>
            </trpc.Provider>
          </Router>
        </div>
      </>
    );
    const rendered = await new Response(prelude).text();
    const root = rendered.indexOf('<div id="root">');
    if (root < 0 || !rendered.includes("<h1"))
      throw new Error("Incomplete public page " + path);
    pages[metadata.file] = shell
      .replace("</head>", () => rendered.slice(0, root) + "</head>")
      .replace('<div id="root"></div>', () => rendered.slice(root));
    queryClient.clear();
  }
  return pages;
}
