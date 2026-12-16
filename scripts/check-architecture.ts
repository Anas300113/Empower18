import ts from "typescript";
import { relative, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const config = ts.readConfigFile("tsconfig.json", ts.sys.readFile).config;
const options = ts.convertCompilerOptionsFromJson(
  config.compilerOptions,
  root
).options;
const graph = new Map<string, Set<string>>();
const errors: string[] = [];
const lazy = new Set<string>();
const shell = "client/src/pages/Empower18.tsx";
const workspace = "client/src/pages/workspace/";
const auth = "client/src/_core/";
const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" }
)
  .split("\0")
  .filter(
    f =>
      /^(?:client\/src|shared|server|routes|drizzle)\/.*\.tsx?$/.test(f) &&
      ts.sys.fileExists(f)
  );
const tests = /(?:\.test\.|\.spec\.|\/_tests\/|\/__fixtures__\/)/;
let providers = 0;

function inspect(file: string) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true
  );
  const edges = new Set<string>();
  graph.set(file, edges);
  const frontend = file.startsWith("client/");
  const common = file.startsWith("shared/");
  function check(node: ts.Node, message: string) {
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    errors.push(file + ":" + line + " " + message);
  }

  function dependency(
    node: ts.Node,
    specifier: ts.Expression,
    typeOnly = false,
    dynamic = false
  ) {
    if (!ts.isStringLiteralLike(specifier)) {
      if (frontend || common)
        check(node, "Use a statically resolvable module path");
      return;
    }
    const name = specifier.text;
    if (
      (frontend || common) &&
      !typeOnly &&
      (isBuiltin(name) || /^(?:postgres|pg|drizzle-orm)(?:$|\/)/.test(name))
    )
      check(node, "Server-only dependency " + name);
    const resolved = ts.resolveModuleName(
      name,
      resolve(file),
      options,
      ts.sys
    ).resolvedModule;
    if (!resolved || resolved.isExternalLibraryImport) return;
    const to = relative(root, resolved.resolvedFileName).replaceAll("\\", "/");
    if (!typeOnly) edges.add(to);
    if (tests.test(to)) check(node, "Production code imports a test fixture");
    const routerBridge =
      file === "client/src/lib/trpc.ts" &&
      typeOnly &&
      to === "server/routers.ts";
    const schemaBridge =
      file === "shared/types.ts" && typeOnly && to === "drizzle/schema.ts";
    if (frontend && !/^(client|shared)\//.test(to) && !routerBridge)
      check(node, "Client imports " + to);
    if (common && !to.startsWith("shared/") && !schemaBridge)
      check(node, "Shared module imports " + to);
    if (!frontend && to.startsWith("client/"))
      check(node, "Browser dependency in server code");
    if (file.startsWith("routes/") && /^(drizzle|server\/db)\//.test(to))
      check(node, "Route adapters must delegate persistence");
    if (file.startsWith("server/db/") && /^server\/routers[./]/.test(to))
      check(node, "Persistence depends on a router");
    if (
      file.startsWith("server/_core/connectors/") &&
      !file.endsWith("/ingestion.ts") &&
      /^(drizzle|server\/db)\//.test(to) &&
      !typeOnly
    )
      check(node, "Connector adapters cannot write to the database");
    if (
      to.startsWith(workspace) &&
      /\/[A-Z]\w+\.tsx$/.test(to) &&
      !to.includes("/components/") &&
      !to.endsWith("/Landing.tsx") &&
      !typeOnly
    ) {
      if (file === shell && dynamic) lazy.add(to);
      else check(node, "Load screens on demand from the workspace shell");
    }
  }
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node))
      dependency(node, node.moduleSpecifier, node.importClause?.isTypeOnly);
    if (ts.isExportDeclaration(node) && node.moduleSpecifier)
      dependency(node, node.moduleSpecifier, node.isTypeOnly);
    if (
      ts.isCallExpression(node) &&
      node.arguments.length &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText(source) === "require")
    )
      dependency(
        node,
        node.arguments[0],
        false,
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      );
    if (
      frontend &&
      ts.isIdentifier(node) &&
      node.text === "onAuthStateChange" &&
      file !== auth + "auth.ts" &&
      file !== auth + "authSessionStore.ts"
    )
      check(
        node,
        "Only the shared session store can subscribe to auth changes"
      );
    if (
      frontend &&
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      node.tagName.getText(source) === "AuthProvider"
    ) {
      providers++;
      if (file !== "client/src/main.tsx")
        check(node, "Mount AuthProvider at the root");
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

for (const file of files) {
  if (tests.test(file)) continue;
  if (
    /^client\/src\/pages\/(?:workspace\/)?[^/]+\.tsx$/.test(file) &&
    !/\/[A-Z]\w+\.tsx$/.test(file)
  )
    errors.push(file + " must use PascalCase");
  if (
    /^server\/(db|routers)\/[^/]+\.ts$/.test(file) &&
    !/\/[a-z][a-z0-9-]*\.ts$/.test(file)
  )
    errors.push(file + " must use a lowercase domain name");
  inspect(file);
}

if (providers !== 1) errors.push("Expected one root AuthProvider");
for (const name of [
  "Home",
  "Explore",
  "Tracker",
  "Goals",
  "Profile",
  "Alerts",
]) {
  if (!lazy.has(workspace + name + ".tsx"))
    errors.push("Missing lazy workspace screen " + name);
}

const visited = new Set<string>();
const stack = new Set<string>();
function walk(file: string) {
  if (stack.has(file)) {
    const path = [...stack];
    errors.push(
      "Runtime cycle " +
        path.slice(path.indexOf(file)).concat(file).join(" -> ")
    );
    return;
  }
  if (visited.has(file)) return;
  visited.add(file);
  stack.add(file);
  for (const child of graph.get(file) ?? []) walk(child);
  stack.delete(file);
}
for (const file of graph.keys()) walk(file);
if (errors.length) throw new Error(errors.join("\n"));
console.log(graph.size + " production modules checked");
