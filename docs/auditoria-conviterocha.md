# Auditoria de dependências — apps/conviterocha

Gerado em 2026-12-02 14:24 UTC (commit ebf10eb).

## npm audit (tudo)
```
# npm audit report

next  <=15.5.28
Severity: critical
Next.js: Unauthenticated Remote Code Execution in Image Optimization API when SVG files are used - https://github.com/advisories/GHSA-2464-fhr4-w9xw
Next.js: Denial of Service in App Router using Server Actions - https://github.com/advisories/GHSA-p3m5-59mp-jv5r
Next.js: SVG rejection bypass in the image optimization - https://github.com/advisories/GHSA-7qx7-33qx-rqx2
Next.js: HttpOnly cookie exposure through internal response header on Next.js Edge runtime routes - https://github.com/advisories/GHSA-f3mh-rxg3-f5g2
Next.js: Cross-client response injection and disclosure in self-hosted Next.js applications forwarding fetched responses - https://github.com/advisories/GHSA-pc58-hwjq-p385
fix available via `npm audit fix --force`
Will install next@15.5.29, which is outside the stated dependency range
node_modules/next

sharp  <0.35.5
Severity: high
sharp : Vulnerability in librsvg dependency CVE-2026-96889 - https://github.com/advisories/GHSA-wq5f-xc86-pv6w
fix available via `npm audit fix`
node_modules/sharp

zod  <4.6.6
Severity: high
Zod can exhaust memory while validating oversized constrained collections - https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
fix available via `npm audit fix --force`
Will install zod@4.6.7, which is a breaking change
node_modules/zod

3 vulnerabilities (2 high, 1 critical)

To address issues that do not require attention, run:
  npm audit fix

To address all issues (including breaking changes), run:
  npm audit fix --force
```

## npm audit --omit=dev
```
next  <=15.5.28 || 15.6.0-canary.0 - 16.3.0-preview.10
Severity: critical
Next.js: Unauthenticated Remote Code Execution in Image Optimization API when SVG files are used - https://github.com/advisories/GHSA-2464-fhr4-w9xw
Next.js: Denial of Service in App Router using Server Actions - https://github.com/advisories/GHSA-p3m5-59mp-jv5r
Next.js: SVG rejection bypass in the image optimization - https://github.com/advisories/GHSA-7qx7-33qx-rqx2
Next.js: HttpOnly cookie exposure through internal response header on Next.js Edge runtime routes - https://github.com/advisories/GHSA-f3mh-rxg3-f5g2
Next.js: Cross-client response injection and disclosure in self-hosted Next.js applications forwarding fetched responses - https://github.com/advisories/GHSA-pc58-hwjq-p385
Depends on vulnerable versions of sharp
fix available via `npm audit fix --force`
Will install next@15.5.29, which is outside the stated dependency range
node_modules/next

sharp  <0.35.5
Severity: high
sharp : Vulnerability in librsvg dependency CVE-2026-96889 - https://github.com/advisories/GHSA-wq5f-xc86-pv6w
fix available via `npm audit fix --force`
Will install next@15.5.29, which is outside the stated dependency range
node_modules/sharp

zod  <4.6.6
Severity: high
Zod can exhaust memory while validating oversized constrained collections - https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
fix available via `npm audit fix --force`
Will install zod@4.6.7, which is a breaking change
node_modules/zod

3 vulnerabilities (2 high, 1 critical)

To address all issues (including breaking changes), run:
  npm audit fix --force
```

## Versões
```
rocha-salao-lp@1.0.0-hostinger /home/runner/work/meurocha/meurocha/apps/conviterocha
├─┬ docx@9.2.0
│ └── nanoid@5.1.16
└─┬ next@15.5.27
  ├─┬ postcss@8.5.23 overridden
  │ └── nanoid@3.3.20
  └── sharp@0.35.4 overridden

```

| Checagem | Resultado |
| --- | --- |
| npm ci | ok |
| Tipos (tsc) | ok |
| next build | ok |

### Saída: ci2
```

added 62 packages in 7s
```

### Saída: tc2
```
```

### Saída: bd2
```
 ✓ Generating static pages (10/10)
   Finalizing page optimization ...
   Collecting build traces ...

Route (app)                                 Size  First Load JS
┌ ○ /                                    2.27 kB         105 kB
├ ○ /_not-found                            995 B         104 kB
├ ƒ /admin                               3.75 kB         106 kB
├ ƒ /admin/corretores/[id]                1.2 kB         104 kB
├ ƒ /api/admin/brokerages                  151 B         103 kB
├ ƒ /api/admin/brokerages/[id]             151 B         103 kB
├ ƒ /api/admin/export/docx                 151 B         103 kB
├ ƒ /api/admin/export/xlsx                 151 B         103 kB
├ ƒ /api/admin/leads/[id]                  151 B         103 kB
├ ƒ /api/admin/login                       151 B         103 kB
├ ƒ /api/admin/logout                      151 B         103 kB
├ ƒ /api/brokerages                        151 B         103 kB
├ ƒ /api/invite/validate                   151 B         103 kB
├ ƒ /api/leads                             151 B         103 kB
├ ○ /icon.png                                0 B            0 B
└ ○ /robots.txt                            151 B         103 kB
+ First Load JS shared by all             103 kB
  ├ chunks/255-ce8c7c75002f810b.js       46.5 kB
  ├ chunks/4bd1b696-c023c6e3521b1417.js  54.2 kB
  └ other shared chunks (total)           1.9 kB


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

```
