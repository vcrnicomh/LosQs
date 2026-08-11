---
name: Cremería design system migration
description: Lessons from migrating the cremeria web app to consume @workspace/cremeria-ds
---

## Bulk import rewrite — quote styles

When doing a mass sed rewrite of import paths across a TypeScript codebase, always handle **both** quote styles in the same command. The app's files use single quotes; a sed pattern with double quotes silently matches nothing.

```bash
# Both quote variants in one pass
find . -name "*.tsx" -o -name "*.ts" | xargs sed -i \
  "s|'@/components/ui/|'@workspace/cremeria-ds/components/ui/|g; \
   s|'@/lib/utils'|'@workspace/cremeria-ds/lib/utils'|g; \
   s|\"@/components/ui/|\"@workspace/cremeria-ds/components/ui/|g; \
   s|\"@/lib/utils\"|\"@workspace/cremeria-ds/lib/utils\"|g"
```

**Why:** The sed patterns must match the literal quote character in the file. Double-quoted shell patterns don't match single-quoted import paths.

## Migration checklist (cremeria → cremeria-ds)

1. Add `@workspace/cremeria-ds: workspace:*` to `dependencies` in `package.json`
2. Run `pnpm install`
3. Replace `artifacts/cremeria/src/index.css` with `@import "@workspace/cremeria-ds/styles.css"` + keep app-specific (print) styles
4. Bulk-rewrite `@/components/ui/*` → `@workspace/cremeria-ds/components/ui/*` (both quote styles)
5. Bulk-rewrite `@/lib/utils` → `@workspace/cremeria-ds/lib/utils`
6. Bulk-rewrite `@/hooks/use-toast` → `@workspace/cremeria-ds/hooks/use-toast`
7. `rm -rf src/components/ui/ src/lib/utils.ts src/hooks/use-toast.ts`
8. Run typecheck — expected: zero DS-import errors; any remaining errors are app-specific

## connect-pg-simple table.sql warning

The API server logs `ENOENT … dist/table.sql` on every restart. This is connect-pg-simple trying to create the session table from a bundled SQL file that esbuild doesn't copy. It does NOT break the app (the session table exists from Drizzle), but it logs an error and prevents periodic session pruning. Fix: copy `node_modules/connect-pg-simple/table.sql` to `dist/` in the esbuild script, or configure connect-pg-simple with `createTableIfMissing: false`.
