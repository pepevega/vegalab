# NUVETH · From nothing, into something

Página de José Luis Vega.

Tarjetas NFC de presentación, páginas web, aplicaciones e impresión 3D.

- Sitio estático en `public/`, publicado en Cloudflare Pages.
- Directorio de salida: `public` (sin paso de build).

## Agregar un trabajo nuevo

1. Sube las imágenes a `public/trabajos/` (formato .webp de preferencia).
2. Agrega una entrada en `public/trabajos.json`:
   - Página web: `tipo: "web"`, `escritorio`, `movil`, `link`.
   - Tarjeta NFC: `tipo: "nfc"`, `frente`, `reverso`.
   - Aplicación o impresión 3D: `tipo: "app"` o `"3d"`, `imagen`.
3. Los filtros de la sección "Trabajos" aparecen solos según los tipos que haya.
