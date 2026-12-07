import { next, rewrite } from '@vercel/functions';

export default function proxy(request) {
  const url = new URL(request.url);

  // Dashboard SSO memakai host sendiri; akar situs dialihkan ke sso.html.
  if (url.hostname === 'sso.pbpii.or.id') {
    url.pathname = '/sso.html';
    return rewrite(url);
  }

  // Subdomain kaderisasi: akar situs adalah dashboard, bukan beranda PB PII.
  // Ditangani di proxy karena aturan rewrite "/" diabaikan saat proxy aktif.
  if (url.hostname === 'kaderisasi.pbpii.or.id' && (url.pathname === '/' || url.pathname === '')) {
    url.pathname = '/kaderisasi.html';
    return rewrite(url);
  }

  return next();
}
