/* 鲸鱼娘 3D：深度置换 + 正交相机 + 动态光影
 * 依赖 three.min.js（本地）。
 */
(function () {
  var canvas = document.getElementById('pet3d');
  var pet = document.getElementById('pet');
  var intro = document.getElementById('intro');
  if (!canvas || !pet) return;

  function fallback() {
    if (canvas) canvas.style.display = 'none';
    if (intro) intro.style.display = 'none';
    pet.classList.add('ready');
    document.documentElement.classList.remove('intro-lock');
  }

  if (!window.THREE || !canvas.getContext) { fallback(); return; }

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, premultipliedAlpha: false });
  } catch (e) { fallback(); return; }
  if (!renderer) { fallback(); return; }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  var W = window.innerWidth, H = window.innerHeight;
  var scene = new THREE.Scene();
  var camera = new THREE.OrthographicCamera(0, W, H, 0, -2000, 2000);

  var uniforms = {
    map: { value: null },
    depthMap: { value: null },
    uDepth: { value: 90.0 },
    uLight: { value: new THREE.Vector3(-0.45, -0.55, 1.0).normalize() },
    uOpacity: { value: 0.0 }
  };

  var vert = [
    'uniform sampler2D depthMap;',
    'uniform float uDepth;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  vec3 p = position;',
    '  float d = texture2D(depthMap, uv).r;',
    '  p.z += d * uDepth;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
    '}'
  ].join('\n');

  var frag = [
    'uniform sampler2D map;',
    'uniform sampler2D depthMap;',
    'uniform vec3 uLight;',
    'uniform float uOpacity;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec4 c = texture2D(map, vUv);',
    '  if (c.a < 0.4) discard;',
    '  float e = 1.0 / 420.0;',
    '  float dx = texture2D(depthMap, vUv + vec2(e, 0.0)).r - texture2D(depthMap, vUv - vec2(e, 0.0)).r;',
    '  float dy = texture2D(depthMap, vUv + vec2(0.0, e)).r - texture2D(depthMap, vUv - vec2(0.0, e)).r;',
    '  vec3 n = normalize(vec3(-dx * 7.0, dy * 7.0, 1.0));',
    '  float lam = max(dot(n, normalize(uLight)), 0.0);',
    '  vec3 col = c.rgb * (0.70 + 0.45 * lam);',
    '  gl_FragColor = vec4(col, c.a * uOpacity);',
    '}'
  ].join('\n');

  var mat = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true
  });

  var geo = new THREE.PlaneGeometry(1, 1, 72, 104);
  var mesh = new THREE.Mesh(geo, mat);
  geo.translate(0, 0, 0);
  mesh.position.set(W / 2, H / 2, 0);
  scene.add(mesh);

  // 地面阴影
  var sc = document.createElement('canvas');
  sc.width = 128; sc.height = 128;
  var sctx = sc.getContext('2d');
  var g = sctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(35,55,85,0.55)');
  g.addColorStop(0.55, 'rgba(35,55,85,0.18)');
  g.addColorStop(1, 'rgba(35,55,85,0)');
  sctx.fillStyle = g;
  sctx.fillRect(0, 0, 128, 128);
  var shadowTex = new THREE.CanvasTexture(sc);
  var shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  scene.add(shadow);

  var aspect = 431 / 620;

  var loaded = 0;

  function ready() {
    loaded++;
    if (loaded < 2) return;
    canvas.classList.add('on');
    pet.classList.add('webgl');
    if (window.LOCK_SOLVED || !document.getElementById('lock')) {
      startIntro();
    } else {
      window.unlockPetIntro = startIntro;
    }
  }

  function loadTex(url, key) {
    var img = new Image();
    img.onload = function () {
      var t = new THREE.Texture(img);
      t.needsUpdate = true;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      uniforms[key].value = t;
      ready();
    };
    img.onerror = function () { fallback(); };
    img.src = url;
  }

  loadTex(window.PET_TEXTURES.color, 'map');
  loadTex(window.PET_TEXTURES.depth, 'depthMap');

  // 看门狗：1.5 秒还没成功就回落
  setTimeout(function () {
    if (loaded < 2) fallback();
  }, 1500);

  // ---------------- 开场时间线 ----------------
  var T = { start: 0, done: false };
  var introActive = false;

  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function startIntro() {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var skip = /[?&]nointro/.test(location.search);
    if (reduce || skip) { finishIntro(); return; }
    introActive = true;
    T.start = performance.now();
    document.documentElement.classList.add('intro-lock');
  }

  function finishIntro() {
    if (T.done) return;
    T.done = true;
    introActive = false;
    if (intro) {
      intro.classList.add('hide');
      setTimeout(function () { if (intro.parentNode) intro.parentNode.removeChild(intro); }, 500);
    }
    pet.classList.add('ready');
    document.documentElement.classList.remove('intro-lock');
  }

  // 跳过
  document.addEventListener('pointerdown', function () { if (introActive) finishIntro(); });

  // ---------------- 交互 ----------------
  var mx = 0, my = 0, yawT = 0, pitchT = 0, yaw = 0, pitch = 0;
  document.addEventListener('mousemove', function (e) {
    mx = (e.clientX / window.innerWidth) * 2 - 1;
    my = (e.clientY / window.innerHeight) * 2 - 1;
    yawT = mx * 0.22;
    pitchT = my * 0.16;
  }, { passive: true });

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    camera.right = W;
    camera.top = H;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------- 渲染循环 ----------------
  var clock = 0;

  function frame(now) {
    clock = now * 0.001;

    var rect = pet.getBoundingClientRect();
    var restW = rect.width || 132;
    var restH = rect.height || 165;
    var restX = rect.left + rect.width / 2;
    var restY = rect.top + rect.height / 2;

    var cx = restX, cy = restY, hgt = restH * 0.98;
    var yawExtra = 0, opacity = 1;

    if (introActive) {
      var el = now - T.start;
      var bigH = Math.min(H * 0.66, 560);
      var bigX = W / 2, bigY = H * 0.47;

      // 0.00-0.35s 出现
      var appear = clamp01(el / 350);

      // 擦拭：0.60s / 1.12s / 1.66s
      var wipeOff = 0;
      function seg(t0, t1, from, to) {
        var t = clamp01((el - t0) / (t1 - t0));
        return from + (to - from) * easeInOut(t);
      }
      if (el > 600 && el < 1020) wipeOff = seg(600, 1020, 0, -74);
      else if (el >= 1020 && el < 1120) wipeOff = -74;
      else if (el >= 1120 && el < 1580) wipeOff = seg(1120, 1580, -74, 78);
      else if (el >= 1580 && el < 1660) wipeOff = 78;
      else if (el >= 1660 && el < 2040) wipeOff = seg(1660, 2040, 78, -26);
      else if (el >= 2040) wipeOff = -26;

      yawExtra = (wipeOff / 80) * 0.28;

      var grow = 0.94 + 0.06 * easeInOut(appear);
      var shrink = clamp01((el - 2120) / 880);
      var k = easeInOut(shrink);

      cx = bigX + wipeOff + (restX - (bigX + wipeOff)) * k;
      cy = bigY + (restY - bigY) * k;
      hgt = bigH * grow + (restH - bigH * grow) * k;
      opacity = appear;

      if (el > 3050) finishIntro();
    }

    // 待机浮动
    var bob = Math.sin(clock * 1.2) * (introActive ? 4 : 2.2);
    cy += bob;
    if (!introActive) {
      yawExtra = Math.sin(clock * 0.55) * 0.06;
    }

    yaw += (yawT + yawExtra - yaw) * 0.09;
    pitch += (pitchT - pitch) * 0.09;

    var w = hgt * aspect;
    mesh.scale.set(w, hgt, 1);
    mesh.position.set(cx, H - cy, -600);
    mesh.rotation.set(pitch, yaw, 0);

    // 阴影
    shadow.position.set(cx + yaw * hgt * 0.16, H - (cy + hgt * 0.52), -620);
    shadow.scale.set(w * 0.85, hgt * 0.14, 1);
    shadow.material.opacity = 0.55 * opacity;

    uniforms.uOpacity.value = opacity;
    uniforms.uDepth.value = hgt * 0.16;

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
