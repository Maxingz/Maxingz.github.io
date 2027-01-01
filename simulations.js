(() => {
  const overview = document.querySelector('#maxipolis-overview');
  const citySection = document.querySelector('#cities-skylines');
  if (overview) {
    overview.muted = true;
    const slot = document.createElement('div');
    slot.className = 'maxipolis-video-slot';
    overview.before(slot);
    const stage = document.createElement('div');
    stage.className = 'maxipolis-stage';
    const scene = document.createElement('div');
    scene.className = 'maxipolis-scene';
    scene.append(overview);
    stage.append(scene);
    const mapHint = document.createElement('aside');
    mapHint.className = 'maxipolis-map-hint';
    mapHint.setAttribute('aria-label', 'City map instructions');
    const hintTitle = document.createElement('strong');
    hintTitle.textContent = 'Explore Maxipolis';
    const hintText = document.createElement('p');
    hintText.textContent = 'Hover over a city to lift it and see its description. Click on a city to view it.';
    const namingNote = document.createElement('p');
    namingNote.className = 'maxipolis-naming-note';
    namingNote.textContent = 'Most of my cities are nothing like their real-life counterparts. Their names are not an indicator of their role in the metropolitan region.';
    mapHint.append(hintTitle, hintText, namingNote);
    stage.append(mapHint);
    const stamp = document.createElement('span');
    stamp.className = 'city-stamp';
    stamp.innerHTML = '<span>OUTDATED</span>';
    const next = document.createElement('a');
    next.className = 'maxipolis-next';
    next.href = document.querySelector('.maxipolis-launch').href;
    next.title = 'Explore the new Maxipolis in 3D';
    next.setAttribute('aria-label', next.title);
    next.innerHTML = '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="m6 3 13 13L6 29" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>3D';
    stage.append(stamp, next);

    // Only warm the HTTP cache. The renderer runs on the viewer page.
    function prefetchCity() {
      const connection = navigator.connection;
      if (connection?.effectiveType !== '4g' || connection.saveData || connection.downlink < 5 ||
          matchMedia('(prefers-reduced-data: reduce)').matches || !window.WebGL2RenderingContext ||
          location.protocol === 'file:') return;
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.as = 'script';
      link.href = new URL('city.js?v=44591897adea', next.href);
      document.head.append(link);
    }
    let reachedMap = false;
    const scrollCue = document.createElement('div');
    scrollCue.className = 'maxipolis-scroll-cue';
    scrollCue.innerHTML = '<span>Scroll down to continue</span><span class="scroll-cue-arrow-track" aria-hidden="true"><svg class="scroll-cue-arrow" viewBox="0 0 24 24"><path d="M12 0v17m-6-6 6 6 6-6"/></svg></span>';
    stage.append(scrollCue);
    slot.append(stage);
    // Boundaries traced from the supplied overview. Coordinates use its 2048 × 1050 frame.
    // Names, descriptions, colours, and pointer positions are editable independently.
    const districts = [
      { name: 'Inland Communities', description: 'Multiple cities further inland.', color: '#75cf9a', point: [600,300], label: [180,65], path: 'M185 325 L682 231 L983 292 L532 347 Z' },
      { name: "Abbotsford", description: "Small farming district.", color: '#f8ca6c', point: [1060,335], label: [760,65], path: 'M869 368 L1038 320 L1293 320 L1049 379 Z' },
      { name: "Coquitlam", description: "High land value suburban residential.", color: '#aeb4ff', point: [1140,463], label: [1050,65], path: 'M944 432 L1368 473 L1426 480 L1407 507 L858 474 Z' },
      { name: "Delta", description: "Industrial region to kickstart goods production.", color: '#f3a0ca', point: [1647,295], label: [1630,65], path: 'M1569 264 L1689 273 L1723 308 L1485 308 Z' },
      { name: "Metrotown", description: "High density city centre.", color: '#65cfe3', point: [1485,340], label: [1830,440], path: 'M1341 308 L1485 308 L1723 308 L1896 304 L1819 374 L1253 355 Z' },
      { name: "New West", description: "Affordable housing stationed conveniently next to industrial and commercial zones.", color: '#f1a36c', point: [1255,434], label: [470,65], path: 'M1034 388 L1478 415.407407 L1426 480 L1368 473 L944 432 Z' },
      { name: "Burnaby", description: "High density tech hub with a great transportation network.", color: '#e9a1a0', point: [975,595], label: [490,970], path: 'M670 463 L858 474 L1407 507 L1258 713 L1012 680 L566 585 Z' },
      { name: 'Brentwood', description: 'A neighbourhood beside the waterfront.', color: '#9ccf72', point: [1565,495], label: [1740,560], path: 'M1478 415.407407 L1798 435.160494 L1258 713 L1407 507 L1426 480 Z' },
      { name: "White Rock", description: "Oceanfront tourist trap.", color: '#b9a1f3', point: [1750,560], label: [1815,690], path: 'M1798 435.160494 L1925 443 L1822 658 L1438.509972 620.124442 Z' },
      { name: "Surrey", description: "Maxipolis's oil industry providing one-third of the city's consumed power.", color: '#6bc8bd', point: [610,785], label: [200,900], path: 'M566 585 L1012 680 L681 968 L183 832 Z' },
      { name: 'MNK Airport', description: 'The city’s gateway to the wider world.', color: '#80b7ef', point: [1370,777], label: [1390,970], path: 'M1012 680 L1258 713 L1438.509972 620.124442 L1822 658 L1745 927 L681 968 Z' }
    ];
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    // Both map levels share the same polygon, pin, hover and extrusion behaviour.
    function createDistrictMap(districts, scene, stage, viewBox = '0 0 2048 1050', horizon = 180) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs) => {
      const element = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
      return element;
    };
    const overlay = svg('svg', { viewBox, preserveAspectRatio: 'none', class: 'maxipolis-districts', role: 'img', 'aria-label': 'Maxipolis districts with placeholder names and descriptions' });
    const areas = svg('g', { class: 'district-areas' });
    const labels = svg('g', { class: 'district-labels' });
    const hits = svg('g', { class: 'district-hover-targets' });
    const tiles = [];
    districts.forEach((district, index) => {
      const group = svg('g', { 'data-district': index + 1, style: `--district-color:${district.color}` });
      const shadow = svg('path', { d: district.path, class: 'district-slice-shadow', opacity: 0 });
      const sides = svg('g', { class: 'district-slice-sides', opacity: 0 });
      const top = svg('path', { d: district.path, class: 'district-area' });
      const coords = district.path.match(/-?\d+(?:\.\d+)?/g).map(Number);
      const points = [];
      for (let i = 0; i < coords.length; i += 2) points.push([coords[i], coords[i + 1]]);
      const winding = Math.sign(points.reduce((sum, a, i) => {
        const b = points[(i + 1) % points.length];
        return sum + a[0] * b[1] - b[0] * a[1];
      }, 0));
      const faces = [];
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length];
        // Only the camera-facing walls are visible beneath the raised surface.
        if ((b[0] - a[0]) * winding >= 0) return;
        const brightness = b[1] > a[1] ? 0.55 : 0.72;
        const rgb = [1, 3, 5].map(offset => Math.round(parseInt(district.color.slice(offset, offset + 2), 16) * brightness));
        const face = svg('path', { fill: `rgb(${rgb.join(',')})`, class: 'district-slice-face' });
        sides.append(face);
        faces.push({ a, b, face });
      });
      group.append(shadow, sides, top);
      areas.append(group);
      const [x, y] = district.point;
      const marker = svg('g', { class: 'district-marker', 'data-district-label': index + 1, 'data-hover-district': index, style: `--district-color:${district.color}` });
      // Invisible hit area connects the name and pin without a visible label box.
      marker.append(svg('rect', { x: x - 60, y: y - 76, width: 120, height: 82, class: 'district-hit-area' }));
      marker.append(svg('path', { d: `M${x} ${y} C${x-5} ${y-9} ${x-17} ${y-20} ${x-17} ${y-32} A17 17 0 1 1 ${x+17} ${y-32} C${x+17} ${y-20} ${x+5} ${y-9} ${x} ${y} Z`, class: 'district-pin' }));
      marker.append(svg('circle', { cx: x, cy: y-32, r: 6, class: 'district-pin-center' }));
      const title = svg('text', { x, y: y - 59, 'text-anchor': 'middle', class: 'district-name' });
      title.textContent = district.name;
      const description = svg('text', { x, y: y - 59, 'text-anchor': 'middle', class: 'district-description' });
      description.textContent = district.description;
      marker.append(title, description);
      // Keep visual sizing independent from the outer marker's hover-lift transform.
      const markerVisual = svg('g', {});
      markerVisual.append(...marker.childNodes);
      marker.append(markerVisual);
      labels.append(marker);
      hits.append(svg('path', { d: district.path, class: 'district-hover-target', 'data-hover-district': index }));
      tiles.push({ group, marker, markerVisual, top, shadow, sides, faces, anchorX: x, anchorY: y, lift: 0 });
    });
    overlay.append(areas, hits, labels);
    scene.append(overlay);

    let hoveredDistrict = -1;
    let liftFrame = null;
    let lastLiftTime = 0;
    function drawLift(time) {
      liftFrame = null;
      const dt = Math.min((time - lastLiftTime) / 1000 || 1 / 60, 0.05);
      lastLiftTime = time;

      let moving = false;
      for (const tile of tiles) {
        const target = tile === tiles[hoveredDistrict] && !document.hidden ? 1 : 0;
        tile.lift += (target - tile.lift) * (1 - Math.exp(-12 * dt));
        if (Math.abs(target - tile.lift) < 0.002) tile.lift = target;
        // Equal world-space height projects smaller near the distant horizon.
        // Apply the same projection to the top and walls, including depth within a district.
        const horizonY = horizon;
        const liftScale = reducedMotion.matches ? 0 : tile.lift * 34 / (800 - horizonY);
        const raisedY = y => y - (y - horizonY) * liftScale;
        tile.top.setAttribute('transform', `matrix(1 0 0 ${1 - liftScale} 0 ${horizonY * liftScale})`);
        tile.marker.setAttribute('transform', `translate(0 ${raisedY(tile.anchorY) - tile.anchorY})`);
        tile.top.style.fillOpacity = 0.26 + tile.lift * 0.16;
        tile.shadow.setAttribute('opacity', tile.lift * 0.22);
        tile.sides.setAttribute('opacity', liftScale > 0 ? 0.9 : 0);
        for (const { a, b, face } of tile.faces) {
          face.setAttribute('d', `M${a[0]} ${a[1]} L${b[0]} ${b[1]} L${b[0]} ${raisedY(b[1])} L${a[0]} ${raisedY(a[1])} Z`);
        }
        tile.marker.classList.toggle('is-hovered', Boolean(target));
        if (tile.lift !== target) moving = true;
      }
      if (moving && !document.hidden) liftFrame = requestAnimationFrame(drawLift);
    }
    function setHoveredDistrict(index) {
      if (index === hoveredDistrict) return;
      hoveredDistrict = index;
      for (let i = 0; i < tiles.length; i++) {
        const hidden = index >= 0 && i !== index;
        tiles[i].group.classList.toggle('district-muted', hidden);
        tiles[i].marker.classList.toggle('district-muted', hidden);
      }
      if (index >= 0) {
        areas.append(tiles[index].group);
        labels.append(tiles[index].marker);
      }
      if (liftFrame === null) {
        lastLiftTime = performance.now();
        liftFrame = requestAnimationFrame(drawLift);
      }
    }
    // Observe movement outside the SVG too: its transparent gaps pass events through.
    let lastPointer = null;
    function syncDistrictHover(element) {
      const target = element?.closest?.('[data-hover-district]');
      const index = stage.classList.contains('show-districts') && target && overlay.contains(target)
        ? Number(target.dataset.hoverDistrict) : -1;
      setHoveredDistrict(index);
    }
    function clearDistrictHover() {
      lastPointer = null;
      setHoveredDistrict(-1);
    }
    document.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      lastPointer = { x: event.clientX, y: event.clientY };
      syncDistrictHover(event.target);
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', clearDistrictHover);
    document.addEventListener('pointercancel', clearDistrictHover);
    window.addEventListener('blur', clearDistrictHover);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearDistrictHover(); });

      return { overlay, tiles, hover: setHoveredDistrict, clear: clearDistrictHover, refresh() {
        if (lastPointer) syncDistrictHover(document.elementFromPoint(lastPointer.x, lastPointer.y));
      } };
    }
    const mainMap = createDistrictMap(districts, scene, stage);
    const { overlay, tiles } = mainMap;
    const clearDistrictHover = () => mainMap.clear();
    const districtViewer = document.createElement('dialog');
    districtViewer.className = 'district-viewer';
    districtViewer.setAttribute('aria-label', 'Inland Communities video');
    const districtVideo = document.createElement('video');
    districtVideo.muted = true;
    districtVideo.loop = true;
    districtVideo.playsInline = true;
    districtVideo.controls = false;
    districtVideo.preload = 'none';
    const districtClips = {
      3: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.28.53.15%20-%20Web.mp4' },
      1: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.27.32.13%20-%20Web.mp4' },
      4: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.25.50.11%20-%20Web.mp4' },
      5: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.24.55.10%20-%20Web.mp4' },
      2: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.24.03.09%20-%20Web.mp4' },
      0: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.30.09.16%20-%20Web.mp4', loopEnd: 7 },
      6: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.23.02.08%20-%20Web.mp4' },
      7: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.20.28.05%20-%20Web.mp4' },
      8: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.19.54.04%20-%20Web.mp4' },
      9: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.22.03.07%20-%20Web.mp4' },
      10: { src: 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.19.12.03%20-%20Web.mp4' }
    };
    let selectedDistrict = null;
    let viewingTransitStation = false;
    let viewingInlandSection = null;
    function prepareDistrictClip(index) {
      const clip = districtClips[index];
      if (!clip || (districtVideo.getAttribute('src') === clip.src && !districtVideo.error)) return;
      districtVideo.preload = 'auto';
      districtVideo.src = clip.src;
      districtVideo.load();
    }
    overlay.addEventListener('pointerover', event => {
      const target = event.target.closest('[data-hover-district]');
      if (target && !districtViewer.open) prepareDistrictClip(Number(target.dataset.hoverDistrict));
    });
    // Inland Communities uses only the opening seven seconds; the source file stays intact.
    function loopDistrictOpening() {
      const end = viewingInlandSection === null ? districtClips[selectedDistrict]?.loopEnd : null;
      if (end && districtVideo.currentTime >= end) districtVideo.currentTime = 0;
    }
    districtVideo.addEventListener('timeupdate', loopDistrictOpening);
    if ('requestVideoFrameCallback' in districtVideo) {
      const checkDistrictFrame = () => {
        loopDistrictOpening();
        districtVideo.requestVideoFrameCallback(checkDistrictFrame);
      };
      districtVideo.requestVideoFrameCallback(checkDistrictFrame);
    }
    const backButton = document.createElement('button');
    backButton.type = 'button';
    backButton.className = 'district-viewer-back';
    backButton.textContent = '← Back to Maxipolis';
    const viewerStatus = document.createElement('p');
    viewerStatus.className = 'district-viewer-status';
    viewerStatus.setAttribute('role', 'status');
    const viewerTitle = document.createElement('h2');
    viewerTitle.className = 'district-viewer-title';
    const districtInfo = document.createElement('aside');
    districtInfo.className = 'district-viewer-info';
    districtInfo.setAttribute('aria-label', 'About this district');
    districtInfo.hidden = true;
    districtViewer.append(districtVideo, backButton, viewerStatus, viewerTitle, districtInfo);
    const airportPointers = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    airportPointers.setAttribute('viewBox', '0 0 2258 1270.125');
    airportPointers.setAttribute('role', 'img');
    airportPointers.setAttribute('aria-label', 'Intercity bus terminal and Rapid transit train terminal locations');
    airportPointers.classList.add('airport-pointers');
    // Points follow the supplied airport reference in the uncropped 16:9 video frame.
    airportPointers.innerHTML = '<g><circle cx="952" cy="189" r="9"/><circle class="airport-pointer-dot" cx="952" cy="189" r="2.5"/><path d="M960 194 L1102 281 L1126 281"/><text class="airport-pointer-number" x="1140" y="263">01 / GROUND CONNECTION</text><text x="1140" y="292">Intercity bus terminal</text></g><g><circle cx="1589" cy="788" r="9"/><circle class="airport-pointer-dot" cx="1589" cy="788" r="2.5"/><path d="M1585 780 L1509 641 L1485 641"/><text class="airport-pointer-number" x="1471" y="623" text-anchor="end">02 / GROUND CONNECTION</text><text x="1471" y="652" text-anchor="end">Rapid transit train terminal</text></g>';
    districtViewer.append(airportPointers);
    const whiteRockPointers = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    // Reference: 1913 × 1112 screenshot, with the horizontal cover crop restored.
    whiteRockPointers.setAttribute('viewBox', '0 0 1976.889 1112');
    whiteRockPointers.setAttribute('role', 'group');
    whiteRockPointers.setAttribute('aria-label', 'White Rock points of interest: rapid transit rail station, three hotels, oceanfront park, and tram line');
    whiteRockPointers.classList.add('airport-pointers', 'white-rock-pointers');
    const poiCircle = (x, y) => `<circle cx="${x}" cy="${y}" r="9"/><circle class="airport-pointer-dot" cx="${x}" cy="${y}" r="2.5"/>`;
    whiteRockPointers.innerHTML = `
      <g class="white-rock-boundary" aria-label="White Rock city boundary">
        <path class="white-rock-boundary-shadow" d="M-20 395 C35 383 94 385 142 385 C172 382 196 332 224 330 C251 328 280 327 306 338 C411 384 526 400 651 426 C735 443 809 465 871 482 C919 495 972 514 1015 519 C1095 529 1167 550 1245 560 C1304 570 1362 581 1421 589 C1485 598 1545 608 1603 615 C1683 624 1761 633 1833 641 C1890 647 1948 648 2000 653"/>
        <path class="white-rock-boundary-line" d="M-20 395 C35 383 94 385 142 385 C172 382 196 332 224 330 C251 328 280 327 306 338 C411 384 526 400 651 426 C735 443 809 465 871 482 C919 495 972 514 1015 519 C1095 529 1167 550 1245 560 C1304 570 1362 581 1421 589 C1485 598 1545 608 1603 615 C1683 624 1761 633 1833 641 C1890 647 1948 648 2000 653"/>
      </g>
      <g class="transit-poi" role="button" tabindex="0" aria-label="Watch rapid transit rail station clip" transform="translate(240 -16)"><rect x="780" y="319" width="345" height="62" fill="transparent"/>${poiCircle(631, 500)}<path d="M637 493 L754 358 L778 358"/>
        <text class="airport-pointer-number" x="792" y="340">01 / POINT OF INTEREST</text>
        <text x="792" y="369">Rapid transit rail station</text></g>
      <g transform="translate(200 -32)">${poiCircle(454, 565)}${poiCircle(858, 654)}${poiCircle(297, 676)}
        <path d="M462 570 L574 635 M849 654 L676 654 M306 675 L574 654"/>
        <text class="airport-pointer-number" x="590" y="630">02 / POI</text>
        <text x="590" y="659">Hotels</text></g>
      <g transform="translate(75 -80)">${poiCircle(1482, 974)}<path d="M1479 965 L1390 714 L1366 714"/>
        <text class="airport-pointer-number" x="1352" y="696" text-anchor="end">03 / POINT OF INTEREST</text>
        <text x="1352" y="725" text-anchor="end">Oceanfront park</text></g>
      <g transform="translate(0 0)">${poiCircle(1893, 697)}<path d="M1886 691 L1690 470 L1666 470"/>
        <text class="airport-pointer-number" x="1652" y="452" text-anchor="end">04 / POINT OF INTEREST</text>
        <text x="1652" y="481" text-anchor="end">Tram line</text></g>`;
    districtViewer.append(whiteRockPointers);
    const brentwoodPointers = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    brentwoodPointers.setAttribute('viewBox', '0 0 1976.889 1112');
    brentwoodPointers.setAttribute('role', 'group');
    brentwoodPointers.setAttribute('aria-label', 'Brentwood points of interest: freight terminal, recycling station, central park, WR tram line, and bus depot');
    brentwoodPointers.classList.add('airport-pointers', 'brentwood-pointers');
    brentwoodPointers.innerHTML = `
      <g class="brentwood-tram-route" aria-hidden="true">
        <path d="M-25 797 C39 781 109 789 164 807 C235 830 305 857 378 882 C446 906 501 929 564 943 C606 952 646 955 691 955 C771 957 838 958 903 954 C987 950 1069 951 1144 948 L1203 947 Q1223 947 1223 927 L1220 868 Q1219 847 1198 849 L1162 853 Q1142 855 1144 875 L1148 948"/>
      </g>
      <g>${poiCircle(560, 254)}<path d="M553 261 L470 400 L446 400"/>
        <text class="airport-pointer-number" x="432" y="382" text-anchor="end">01 / POINT OF INTEREST</text>
        <text x="432" y="411" text-anchor="end">Freight terminal</text></g>
      <g>${poiCircle(1220, 219)}<path d="M1213 226 L1115 380 L1091 380"/>
        <text class="airport-pointer-number" x="1077" y="362" text-anchor="end">02 / POINT OF INTEREST</text>
        <text x="1077" y="391" text-anchor="end">Recycling station</text></g>
      <g>${poiCircle(946, 690)}<path d="M953 683 L1050 560 L1074 560"/>
        <text class="airport-pointer-number" x="1088" y="542">03 / POINT OF INTEREST</text>
        <text x="1088" y="571">Central park</text></g>
      <g class="brentwood-tram-poi" tabindex="-1" role="img" aria-label="WR tram line: highlight route"><rect x="375" y="763" width="200" height="60" fill="transparent"/>${poiCircle(691, 950)}<path d="M684 943 L600 800 L576 800"/>
        <text class="airport-pointer-number" x="562" y="782" text-anchor="end">04 / POINT OF INTEREST</text>
        <text x="562" y="811" text-anchor="end">WR tram line</text></g>
      <g>${poiCircle(1450, 240)}<path d="M1457 247 L1545 360 L1569 360"/>
        <text class="airport-pointer-number" x="1583" y="342">05 / POINT OF INTEREST</text>
        <text x="1583" y="371">Bus depot</text></g>`;
    districtViewer.append(brentwoodPointers);
    const surreyPointers = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    surreyPointers.setAttribute('viewBox', '0 0 1976.889 1112');
    surreyPointers.setAttribute('role', 'img');
    surreyPointers.setAttribute('aria-label', 'Surrey points of interest: Worker barracks, Boat terminal, Freight terminal, and Landfill');
    surreyPointers.classList.add('airport-pointers', 'surrey-pointers');
    // Reference markers mapped into the full video frame, including its centred vertical crop.
    surreyPointers.innerHTML = `
      <g transform="translate(0 24)">${poiCircle(453, 596)}<path d="M448 588 L362 440 L338 440"/>
        <text class="airport-pointer-number" x="324" y="422" text-anchor="end">01 / POINT OF INTEREST</text>
        <text x="324" y="451" text-anchor="end">Worker barracks</text></g>
      <g transform="translate(0 24)">${poiCircle(926, 990)}<path d="M930 982 L1010 850 L1034 850"/>
        <text class="airport-pointer-number" x="1048" y="832">02 / POINT OF INTEREST</text>
        <text x="1048" y="861">Boat terminal</text></g>
      <g transform="translate(0 24)">${poiCircle(1328, 678)}<path d="M1322 671 L1205 535 L1181 535"/>
        <text class="airport-pointer-number" x="1167" y="517" text-anchor="end">03 / POINT OF INTEREST</text>
        <text x="1167" y="546" text-anchor="end">Freight terminal</text></g>
      <g transform="translate(0 24)">${poiCircle(1272, 364)}<path d="M1266 357 L1135 250 L1111 250"/>
        <text class="airport-pointer-number" x="1097" y="232" text-anchor="end">04 / POINT OF INTEREST</text>
        <text x="1097" y="261" text-anchor="end">Landfill</text></g>`;
    districtViewer.append(surreyPointers);
    const burnabyPointers = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    burnabyPointers.setAttribute('viewBox', '0 0 1976.889 1112');
    burnabyPointers.setAttribute('role', 'img');
    burnabyPointers.setAttribute('aria-label', 'Burnaby points of interest: rapid transit rail terminal, eco-brutalist university, and plaza');
    burnabyPointers.classList.add('airport-pointers', 'burnaby-pointers');
    // Anchors checked against the Burnaby clip's full video frame.
    burnabyPointers.innerHTML = `
      <g>${poiCircle(925, 575)}<path d="M930 567 L1000 450 L1024 450"/>
        <text class="airport-pointer-number" x="1038" y="432">01 / POINT OF INTEREST</text>
        <text x="1038" y="461">Rapid transit rail terminal</text></g>
      <g>${poiCircle(870, 961)}<path d="M878 957 L978 915 L1002 915"/>
        <text class="airport-pointer-number" x="1016" y="897">02 / POINT OF INTEREST</text>
        <text x="1016" y="926">Eco-brutalist university</text></g>
      <g>${poiCircle(1434, 750)}<path d="M1439 743 L1508 632 L1532 632"/>
        <text class="airport-pointer-number" x="1546" y="614">03 / POINT OF INTEREST</text>
        <text x="1546" y="643">Plaza</text></g>`;
    districtViewer.append(burnabyPointers);
    const transitPoi = whiteRockPointers.querySelector('.transit-poi');
    transitPoi.addEventListener('click', () => switchTransitView(true));
    transitPoi.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        switchTransitView(true);
      }
    });
    document.body.append(districtViewer);


    // Four straight-edged sections traced from the supplied Inland Communities reference.
    // Reference viewport: 2468 × 1226, centred over the 16:9 video.
    const districtOneSections = [
      { name: 'Coastal Communities', description: 'Cities along the coast.', color: '#75cf9a',
        point: [1560, 280], path: 'M680 200 L1068 110 L2405 165 L2425 256 L1435 380 Z' },
      { name: 'Section 02', description: 'High-rise living beside the bay.', color: '#f8ca6c',
        point: [1320, 520], path: 'M1060 390 L1255 337 L1535 409 L1590 529 L1478 606 L1140 606 Z' },
      { name: 'Section 03', description: 'The eastern streets and local industry.', color: '#b9a1f3',
        point: [1960, 630], path: 'M1555 458 L2185 456 L2439 746 L1630 768 L1545 560 L1590 529 Z' },
      { name: 'Section 04', description: 'Homes and winding roads along the coast.', color: '#65cfe3',
        point: [875, 910], path: 'M103 1125 L410 799 L1010 597 L1140 606 L1478 606 L1545 560 L1630 768 L1470 1000 L237 1220 Z' }
    ];
    const detailScene = document.createElement('div');
    detailScene.className = 'district-detail-scene';
    // Convert the traced viewport coordinates into uncropped video coordinates.
    const referenceWidth = 2468, referenceHeight = referenceWidth * 9 / 16;
    const referenceOffset = (referenceHeight - 1226) / 2;
    const detailSections = districtOneSections.map(section => ({
      ...section,
      point: [section.point[0], section.point[1] + referenceOffset],
      path: section.path.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g,
        (_, x, y) => x + ' ' + (Number(y) + referenceOffset))
    }));
    const detailMap = createDistrictMap(detailSections, detailScene, detailScene,
      '0 0 ' + referenceWidth + ' ' + referenceHeight, 90 + referenceOffset);
    detailMap.overlay.setAttribute('aria-label', 'Inland Communities neighbourhood sections');
    detailMap.tiles.forEach((tile, index) => {
      tile.marker.setAttribute('tabindex', '0');
      tile.marker.setAttribute('aria-label', detailSections[index].name + ': ' + detailSections[index].description);
      tile.marker.addEventListener('focus', () => detailMap.hover(index));
      tile.marker.addEventListener('blur', detailMap.clear);
    });
    detailMap.overlay.addEventListener('click', event => {
      const target = event.target.closest('[data-hover-district]');
      if (target?.dataset.hoverDistrict === '0') returnToMap();
      if (target && ['1', '2', '3'].includes(target.dataset.hoverDistrict)) switchInlandSection(Number(target.dataset.hoverDistrict));
    });
    const coastalPin = detailMap.tiles[0].marker;
    coastalPin.setAttribute('role', 'button');
    coastalPin.setAttribute('aria-label', 'Coastal Communities: return to the main Maxipolis map');
    coastalPin.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        returnToMap();
      }
    });
    [1, 2, 3].forEach(index => {
      const pin = detailMap.tiles[index].marker;
      pin.setAttribute('role', 'button');
      pin.setAttribute('aria-label', `View ${detailSections[index].name}`);
      pin.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          switchInlandSection(index);
        }
      });
    });
    const detailHint = document.createElement('aside');
    detailHint.className = 'maxipolis-map-hint district-detail-hint';
    detailHint.innerHTML = '<strong>Explore Inland Communities</strong><p>Hover over a section to lift it and reveal its description. Click Coastal Communities to return to the main Maxipolis map.</p>';
    districtViewer.append(detailScene, detailHint);
    function syncDetailMap() {
      const visible = districtViewer.open && selectedDistrict === 0 && viewingInlandSection === null &&
        districtViewer.classList.contains('is-ready') && !closingViewer;
      detailScene.classList.toggle('show-districts', visible);
      districtViewer.classList.toggle('show-detail-map', visible);
      detailScene.setAttribute('aria-hidden', String(!visible));
      detailScene.inert = !visible;
      if (!visible) detailMap.clear();
      // Match object-fit: cover and its centred crop exactly at every viewport size.
      const ratio = districtVideo.videoWidth / districtVideo.videoHeight || 16 / 9;
      const width = Math.max(districtViewer.clientWidth, districtViewer.clientHeight * ratio);
      detailScene.style.width = width + 'px';
      detailScene.style.height = width / ratio + 'px';
      airportPointers.style.width = width + 'px';
      airportPointers.style.height = width / ratio + 'px';
      airportPointers.classList.toggle('is-visible', districtViewer.open && selectedDistrict === 10 && districtViewer.classList.contains('is-ready') && !closingViewer);
      whiteRockPointers.style.width = width + 'px';
      whiteRockPointers.style.height = width / ratio + 'px';
      const showWhiteRockPointers = districtViewer.open && selectedDistrict === 8 && !viewingTransitStation && districtViewer.classList.contains('is-ready') && !closingViewer;
      whiteRockPointers.classList.toggle('is-visible', showWhiteRockPointers);
      transitPoi.setAttribute('tabindex', showWhiteRockPointers ? '0' : '-1');
      brentwoodPointers.style.width = width + 'px';
      brentwoodPointers.style.height = width / ratio + 'px';
      brentwoodPointers.classList.toggle('is-visible', districtViewer.open && selectedDistrict === 7 && districtViewer.classList.contains('is-ready') && !closingViewer);
      brentwoodPointers.querySelector('.brentwood-tram-poi').setAttribute('tabindex', brentwoodPointers.classList.contains('is-visible') ? '0' : '-1');
      surreyPointers.style.width = width + 'px';
      surreyPointers.style.height = width / ratio + 'px';
      surreyPointers.classList.toggle('is-visible', districtViewer.open && selectedDistrict === 9 && districtViewer.classList.contains('is-ready') && !closingViewer);
      burnabyPointers.style.width = width + 'px';
      burnabyPointers.style.height = width / ratio + 'px';
      burnabyPointers.classList.toggle('is-visible', districtViewer.open && selectedDistrict === 6 && districtViewer.classList.contains('is-ready') && !closingViewer);
      // Both SVG maps have different coordinate systems. Match the main map's
      // actual on-screen label and pin dimensions without moving their anchors.
      const mainWidth = parseFloat(scene.style.width) || scene.clientWidth;
      const mainHeight = parseFloat(scene.style.height) || scene.clientHeight;
      const scaleX = (mainWidth / 2048) / (width / referenceWidth);
      const scaleY = (mainHeight / 1050) / ((width / ratio) / referenceHeight);
      if (scaleX > 0 && scaleY > 0) {
        detailMap.tiles.forEach(tile => {
          tile.markerVisual.setAttribute('transform', `translate(${tile.anchorX} ${tile.anchorY}) scale(${scaleX} ${scaleY}) translate(${-tile.anchorX} ${-tile.anchorY})`);
        });
      }
      detailMap.refresh();
    }
    window.addEventListener('resize', syncDetailMap);
    districtVideo.addEventListener('loadedmetadata', syncDetailMap);

    let arrivalAnimation = null;

    let previousOverflow = '';
    function revealDistrictVideo() {
      if (!districtViewer.open || closingViewer || districtVideo.seeking || districtVideo.readyState < 2 || districtViewer.classList.contains('is-ready')) return;
      districtViewer.classList.add('is-ready');
      syncDetailMap();
      arrivalAnimation = districtVideo.animate([
        { opacity: 0 },
        { opacity: 1 }
      ], { duration: reducedMotion.matches ? 0 : 400, easing: 'ease-in-out' });
      viewerStatus.textContent = '';
      arrivalAnimation.finished.then(() => { if (districtViewer.open) overview.pause(); }).catch(() => {});
    }
    // Seeking a cached clip back to zero need not fire loadeddata again.
    for (const event of ['loadeddata', 'canplay', 'playing', 'seeked']) {
      districtVideo.addEventListener(event, revealDistrictVideo);
    }
    districtVideo.addEventListener('error', () => {
      viewerStatus.textContent = 'The clip could not load. Please try again in Chrome or Edge.';
    });
    let closingViewer = false;
    function switchInlandSection(index) {
      if (!districtViewer.open || selectedDistrict !== 0 || closingViewer) return;
      viewingInlandSection = index;
      arrivalAnimation?.cancel();
      districtViewer.classList.remove('is-ready');
      districtVideo.pause();
      districtInfo.hidden = true;
      const title = index === null ? 'Inland Communities' : detailSections[index].name;
      viewerTitle.textContent = title;
      viewerTitle.hidden = index === null;
      districtViewer.setAttribute('aria-label', `${title} video`);
      backButton.textContent = index === null ? '← Back to Maxipolis' : '← Back to Inland Communities';
      viewerStatus.textContent = `Loading ${title}…`;
      syncDetailMap();
      districtVideo.src = index === null ? districtClips[0].src
        : index === 1
          ? 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.31.26.18%20-%20Web.mp4'
          : index === 2
            ? 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.30.44.17%20-%20Web.mp4'
            : 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.32.00.19%20-%20Web.mp4';
      districtVideo.loop = true;
      districtVideo.load();
      districtVideo.play().then(revealDistrictVideo).catch(error => {
        if (error.name !== 'AbortError') viewerStatus.textContent = 'The clip could not play. Please go back and try again.';
      });
      backButton.focus();
    }
    function switchTransitView(showStation) {
      if (!districtViewer.open || selectedDistrict !== 8 || closingViewer) return;
      viewingTransitStation = showStation;
      arrivalAnimation?.cancel();
      districtViewer.classList.remove('is-ready');
      districtVideo.pause();
      districtInfo.hidden = showStation;
      const title = showStation ? 'Rapid transit rail station' : 'White Rock';
      viewerTitle.textContent = title;
      districtViewer.setAttribute('aria-label', `${title} video`);
      backButton.textContent = showStation ? '← Back to White Rock' : '← Back to Maxipolis';
      viewerStatus.textContent = `Loading ${title}…`;
      syncDetailMap();
      districtVideo.src = showStation
        ? 'assets/simulations/cities-skylines/Cities%20Skylines%202026.11.15%20-%2016.21.20.06%20-%20Web.mp4'
        : districtClips[8].src;
      districtVideo.load();
      districtVideo.play().then(revealDistrictVideo).catch(error => {
        if (error.name !== 'AbortError') viewerStatus.textContent = 'The clip could not play. Please go back and try again.';
      });
      backButton.focus();
    }
    function returnToMap() {
      if (closingViewer) return;
      if (viewingInlandSection !== null) { switchInlandSection(null); return; }
      if (viewingTransitStation) { switchTransitView(false); return; }
      closingViewer = true;
      syncDetailMap();
      overview.play().catch(() => {});
      arrivalAnimation?.cancel();
      const fade = districtVideo.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: reducedMotion.matches ? 0 : 400, easing: 'ease-in-out', fill: 'forwards'
      });
      fade.finished.then(() => {
        districtViewer.close();
        fade.cancel();
        closingViewer = false;
      }).catch(() => { closingViewer = false; });
    }
    backButton.addEventListener('click', returnToMap);
    districtViewer.addEventListener('cancel', event => { event.preventDefault(); returnToMap(); });
    districtViewer.addEventListener('close', () => {

      districtVideo.pause();
      viewingTransitStation = false;
      viewingInlandSection = null;
      backButton.textContent = '← Back to Maxipolis';
      districtViewer.classList.remove('is-ready');
      syncDetailMap();

      arrivalAnimation?.cancel();

      document.body.style.overflow = previousOverflow;
      stage.classList.remove('is-visiting-district');
      clearDistrictHover();
      scheduleSize();
      syncOverview();
    });
    function visitDistrict(index) {
      if (!districtClips[index] || districtViewer.open || !stage.classList.contains('show-districts')) return;
      selectedDistrict = index;
      const infoTemplates = { 10: '#mnk-airport-info', 8: '#white-rock-info', 7: '#brentwood-info', 9: '#surrey-info', 6: '#burnaby-info' };
      const infoTemplate = infoTemplates[index] ? document.querySelector(infoTemplates[index]) : null;
      districtInfo.replaceChildren();
      districtInfo.hidden = !infoTemplate;
      districtInfo.classList.toggle('white-rock-info', index === 8);
      districtInfo.classList.toggle('brentwood-info', index === 7);
      districtInfo.classList.toggle('surrey-info', index === 9);
      districtInfo.classList.toggle('burnaby-info', index === 6);
      if (infoTemplate) districtInfo.append(infoTemplate.content.cloneNode(true));
      viewerTitle.textContent = districts[index].name;
      viewerTitle.hidden = index === 0;
      districtViewer.setAttribute('aria-label', `${districts[index].name} video`);
      clearDistrictHover();
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      stage.classList.add('is-visiting-district');
      districtViewer.showModal();
      syncDetailMap();
      backButton.focus();
      viewerStatus.textContent = `Loading ${districts[index].name}…`;
      prepareDistrictClip(index);
      if (districtVideo.readyState >= 1) districtVideo.currentTime = 0;
      // Start loading/decoding from the click itself, rather than waiting for a
      // readiness event before requesting playback (which can stall the handoff).
      districtVideo.play().then(revealDistrictVideo).catch(error => {
        if (!districtViewer.open || error.name === 'AbortError') return;
        viewerStatus.textContent = error.name === 'NotAllowedError'
          ? 'Playback was blocked by this browser. Try Chrome or Edge.'
          : 'The clip could not play. Please return to the map and try again.';
      });
      revealDistrictVideo();
    }
    overlay.addEventListener('click', event => {
      const target = event.target.closest('[data-hover-district]');
      if (target) visitDistrict(Number(target.dataset.hoverDistrict));
    });
    Object.keys(districtClips).forEach(key => {
      const index = Number(key), pin = tiles[index].marker;
      pin.setAttribute('role', 'button');
      pin.setAttribute('tabindex', '0');
      pin.setAttribute('aria-label', `View ${districts[index].name}`);
      pin.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); visitDistrict(index); }
      });
    });
    let scrollFrame = null;
    const updateSize = () => {
      scrollFrame = null;
      const height = window.innerHeight;
      const expanded = citySection?.querySelector('.project-toggle')?.getAttribute('aria-expanded') !== 'false';
      const naturalHeight = slot.clientWidth * 9 / 16;
      // Reserve the fullscreen hold in document flow rather than covering nearby text.
      const slotHeight = reducedMotion.matches ? naturalHeight : Math.max(naturalHeight, height) + height * 0.5;
      const desiredHeight = `${slotHeight}px`;
      if (slot.style.height !== desiredHeight) slot.style.height = desiredHeight;
      const rect = slot.getBoundingClientRect();
      const baseTop = Math.min(Math.max(rect.top, 0), rect.bottom - naturalHeight);
      const entry = (height * 0.6 - rect.top) / (height * 0.6);
      const exit = (rect.bottom - height * 0.4) / (height * 0.6);
      const progress = expanded && !reducedMotion.matches && rect.height > 0
        ? Math.max(0, Math.min(1, entry, exit)) : 0;
      const amount = progress * progress * (3 - 2 * progress);
      if (amount > 0) {
        // Escape the accordion's clipping while retaining the video's layout space.
        if (stage.parentElement !== document.body) document.body.append(stage);
        stage.classList.add('is-scroll-expanded');
        Object.assign(stage.style, {
          left: `${rect.left * (1 - amount)}px`,
          // Keep the heading and 3D link clear until the map reaches the top.
          top: `${baseTop > 0 ? baseTop : baseTop * (1 - amount)}px`,
          width: `${rect.width + (document.documentElement.clientWidth - rect.width) * amount}px`,
          height: `${naturalHeight + (height - naturalHeight) * amount}px`,
          borderRadius: `${0.6 * (1 - amount)}rem`
        });
      } else {
        if (stage.parentElement !== slot) slot.append(stage);
        stage.classList.remove('is-scroll-expanded');
        stage.removeAttribute('style');
        stage.style.height = `${naturalHeight}px`;
        stage.style.top = `${baseTop - rect.top}px`;
      }
      const width = rect.width + (document.documentElement.clientWidth - rect.width) * amount;
      const stageHeight = naturalHeight + (height - naturalHeight) * amount;
      const ratio = overview.videoWidth && overview.videoHeight ? overview.videoWidth / overview.videoHeight : 16 / 9;
      // Fill the viewport without side bars; keep the foreground and crop the sky.
      const sceneWidth = Math.max(width, stageHeight * ratio);
      scene.style.width = `${sceneWidth}px`;
      scene.style.height = `${sceneWidth / ratio}px`;
      if (districtViewer.open) syncDetailMap();
      stage.classList.toggle('show-districts', amount > 0.85);
      stage.classList.toggle('is-maximized', amount === 1);
      if (amount === 1 && !reachedMap) {
        reachedMap = true;
        prefetchCity();
      }
      if (amount <= 0.85) mainMap.clear();
      overlay.setAttribute('aria-hidden', String(amount <= 0.85));
      // Scrolling/resizing can move the map away from a stationary cursor.
      mainMap.refresh();
    };
    const scheduleSize = () => {
      if (scrollFrame === null) scrollFrame = requestAnimationFrame(updateSize);
    };
    window.addEventListener('scroll', scheduleSize, { passive: true });
    window.addEventListener('resize', scheduleSize);
    overview.addEventListener('loadedmetadata', scheduleSize);
    reducedMotion.addEventListener('change', scheduleSize);
    new ResizeObserver(scheduleSize).observe(slot);
    citySection?.addEventListener('toggle', scheduleSize);
    scheduleSize();
    let inView = false;
    const syncOverview = () => {
      const expanded = citySection?.querySelector('.project-toggle')?.getAttribute('aria-expanded') !== 'false';
      if (inView && !document.hidden && expanded && !districtViewer.open) {
        overview.play().catch(() => {});
      } else overview.pause();
    };
    const observer = new IntersectionObserver(entries => {
      inView = entries[0].isIntersecting;
      syncOverview();
    });
    observer.observe(slot);
    document.addEventListener('visibilitychange', syncOverview);
    citySection?.addEventListener('toggle', syncOverview);
  }
  document.querySelectorAll('.simulation-education').forEach(section => section.addEventListener('toggle', () => {
    // Re-measure text for line-by-line reveals when hidden content opens.
    section.closest('.project-entry')?.dispatchEvent(new Event('toggle'));
  }));
})();
