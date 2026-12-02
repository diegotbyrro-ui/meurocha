# Auditoria de dependências — apps/conviterocha

Gerado em 2026-12-02 14:38 UTC (commit 73d304a).

## npm audit (tudo)
```
found 0 vulnerabilities
```

## npm audit --omit=dev
```
found 0 vulnerabilities
```

## Versões
```
rocha-salao-lp@1.0.0-hostinger /home/runner/work/meurocha/meurocha/apps/conviterocha
├─┬ docx@9.2.0
│ └── nanoid@5.1.16
└─┬ next@15.5.29
  ├─┬ postcss@8.5.23 overridden
  │ └── nanoid@3.3.20
  └── sharp@0.35.6 overridden

```

| Checagem | Resultado |
| --- | --- |
| npm ci | ok |
| Tipos (tsc) | ok |
| next build | ok |

### Saída: ci2
```

added 62 packages in 12s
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
  ├ chunks/255-73938ce8a8eac1ad.js       46.6 kB
  ├ chunks/4bd1b696-c023c6e3521b1417.js  54.2 kB
  └ other shared chunks (total)           1.9 kB


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

```
