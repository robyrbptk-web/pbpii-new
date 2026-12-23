/* ==========================================================================
   PII SATU DATA — Beranda publik JS (home.js)
   Lightweight pointer/scroll/reveal + SVG network map from real province GeoJSON.
   Tidak menggunakan Three.js atau lib berat; CSS menangani animasi/reveal,
   content tetap terlihat tanpa JS.
   ========================================================================== */

(() => {
  'use strict';

  // Feature detect
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isIntersectionSupported = 'IntersectionObserver' in window;

  // ---------- Pointer parallax (CSS var driven) ----------
  if (!prefersReducedMotion) {
    document.documentElement.style.setProperty('--pointer-x', '0');
    document.documentElement.style.setProperty('--pointer-y', '0');

    document.addEventListener('pointermove', (e) => {
      const x = e.clientX / window.innerWidth;
      const y = e.clientY / window.innerHeight;
      document.documentElement.style.setProperty('--pointer-x', x);
      document.documentElement.style.setProperty('--pointer-y', y);
    }, { passive: true });

    // Shrink on quiet
    let quiet = null;
    document.addEventListener('mousemove', () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        document.documentElement.style.setProperty('--pointer-x', '0');
        document.documentElement.style.setProperty('--pointer-y', '0');
      }, 1200);
    });
  }

  // ---------- Scroll progress bar ----------
  const scrollBar = document.querySelector('.scroll-progress');
  if (scrollBar) {
    const paint = () => {
      const doc = document.documentElement;
      const rest = doc.scrollHeight - window.innerHeight;
      const ratio = rest > 40 ? Math.min(1, Math.max(0, window.scrollY / rest)) : 0;
      scrollBar.style.setProperty('--progress', `${(ratio * 100).toFixed(1)}%`);
      scrollBar.style.opacity = ratio > 0.005 ? '1' : '0';
    };
    window.addEventListener('scroll', paint, { passive: true });
    window.addEventListener('resize', paint);
    paint();
  }

  // ---------- Section progressive reveal (our own observer) ----------
  if (isIntersectionSupported && !prefersReducedMotion) {
    const revealNodes = document.querySelectorAll(
      '.section:not(.pii-home)', /* we neutralize above */ '.pii-reveal'
    );
    if (revealNodes.length) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('pii-in');
            observer.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });

      revealNodes.forEach((node, index) => {
        node.style.transitionDelay = `${Math.min(index, 5) * 120}ms`;
        observer.observe(node);
      });
    }
  }

  // ---------- SVG network map from real province GeoJSON ----------
  const mapContainer = document.getElementById('pii-network-map');
  if (mapContainer && !prefersReducedMotion) {
    const geoJSON = <?= json_encode($g) ?>; // placeholder - will be filled by build step
    // Fallback: if no GeoJSON data inline, skip
    if (typeof geoJSON === 'undefined') return;

    // Build a very lightweight node-link diagram:
    // Each province becomes a small circle at y-position proportional to lat,
    // connected by translucent lines. Keeps it 2D-CSS-friendly.
    const provinces = geoJSON.features.map(f => ({
      name: f.properties.name,
      centroid: centroidOfPolygon(geoJSON.features.find(g => g.properties.name === f.properties.name).geometry)
    }));

    // Compute rough Y positions from centroid latitude
    const latRange = [-6, 6]; // Indonesia lat span
    const svgHeight = 300;

    let svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 360 ' + svgHeight);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', svgHeight);
    svg.setAttribute('aria-label', 'Jaringan provinsi Indonesia');
    svg.style.fontFamily = 'Plus Jakarta Sans, system-ui, sans-serif';

    // Title
    let title = document.createElement('div');
    title.style.position = 'absolute';
    title.style.top = '8px';
    title.style.left = '8px';
    title.style.color = '#fff';
    title.style.fontSize = '.75rem';
    title.style.background = 'rgba(5,5,5,.6)';
    title.style.padding = '4px 6px';
    title.style.borderRadius = '6px';
    title.style.zIndex = '1';
    title.textContent = 'Jaringan Provinsi PB PII';
    mapContainer.appendChild(title);

    // Draw province nodes
    provinces.forEach((p, i) => {
      // Map lat to Y (inverted: higher lat = higher Y in SVG which goes down)
      const latNorm = (p.centroid[1] - latRange[0]) / (latRange[1] - latRange[0]);
      const y = latNorm * (svgHeight - 80) + 40;
      const radius = 3;
      const cx = 180; // center horizontally
      const cy = y;

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', cx);
      circle.setAttribute('cy', cy);
      circle.setAttribute('r', radius);
      circle.setAttribute('fill', '#fff');
      circle.setAttribute('stroke', '#176da8');
      circle.setAttribute('stroke-width', '1');
      circle.setAttribute('class', 'pii-prov-node');
      circle.setAttribute('data-prov', p.name);
      circle.title = p.name;
      svg.appendChild(circle);

      // Label below
      const label = document.createElement('div');
      label.style.position = 'absolute';
      label.style.left = '50%';
      label.style.transform = `translateX(-50%) translateY(${cy + 12}px)`;
      label.style.color = '#fff';
      label.style.fontSize = '.65rem';
      label.style.textAlign = 'center';
      label.style.whiteSpace = 'nowrap';
      label.textContent = abbreviate(p.name);
      label.style.pointerEvents = 'none';
      label.style.zIndex = '2';
      mapContainer.appendChild(label);
    });

    // Draw connecting lines (simple star-like from center)
    const centerX = 180;
    const centerY = svgHeight / 2;
    for (let i = 0; i < provinces.length; i++) {
      const p1 = provinces[i];
      const y1 = ( (p1.centroid[1] - latRange[0]) / (latRange[1] - latRange[0]) ) * (svgHeight - 80) + 40;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', centerX);
      line.setAttribute('y1', centerY);
      line.setAttribute('x2', centerX);
      line.setAttribute('y2', y1);
      line.setAttribute('stroke', '#176da8');
      line.setAttribute('stroke-width', '1');
      line.setAttribute('stroke-opacity', '0.15');
      line.setAttribute('class', 'pii-prov-line');
      svg.appendChild(line);
    }

    mapContainer.appendChild(svg);
  }

  // ---------- orgSummary hydration (optional, from GAS additive field) ----------
  // The GAS publicData_() will include orgSummary when SHEET_ORGS has verified rows.
  // Homepage can optionally display a subtle summary if data is present.
  function displayOrgSummary() {
    if (!document.getElementById('pii-org-summary')) return;
    // If the API already injected a data attribute, use it; otherwise graceful skip.
    const el = document.getElementById('pii-org-summary');
    const summary = el.getAttribute('data-org-summary');
    if (summary) {
      el.innerHTML = summary;
    }
  }
  displayOrgSummary();

  // ---------- Helpers: centroid of polygon ----------
  function centroidOfPolygon(poly) {
    // Very simple centroid for GeoJSON MultiPolygon / Polygon with single ring
    const rings = poly.coordinates;
    if (!rings || rings.length === 0) return [110, -2]; // fallback central Indonesia
    let x = 0, y = 0, total = 0;
    for (let ring of rings) {
      if (!ring || ring.length < 4) continue;
      let ringSumX = 0, ringSumY = 0, ringCount = 0;
      for (let i = 0; i < ring.length - 1; i++) {
        const j = (i + 1) % ring.length;
        const fi = ring[i];
        const fj = ring[j];
        const a = fi[0] * fj[1] - fj[0] * fi[1];
        x += (fi[0] + fj[0]) * a;
        y += (fi[1] + fj[1]) * a;
        total += a;
        ringSumX += fi[0];
        ringSumY += fi[1];
        ringCount++;
      }
    }
    if (total === 0) return [110, -2];
    return [x / (6 * total), y / (6 * total)];
  }

  // ---------- Helper: abbreviate province name ----------
  function abbreviate(name) {
    const parts = name.split(' ');
    if (parts.length <= 2) return name;
    return parts.slice(0, 2).join(' ') + '…';
  }

  // ---------- Reduced motion: kill pointer + hide map ----------
  if (prefersReducedMotion) {
    document.documentElement.style.setProperty('--pointer-x', '0');
    document.documentElement.style.setProperty('--pointer-y', '0');
  }
})();