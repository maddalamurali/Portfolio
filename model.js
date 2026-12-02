import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js";

(() => {
    const host = document.querySelector(".model-space");
    if (!host) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: true,
            powerPreference: "high-performance"
        });
    } catch (error) {
        return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const canvas = renderer.domElement;
    canvas.className = "model-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 140);

    // Isometric-style framing: azimuth 45 deg, elevation 24 deg.
    const LOOK_AT = new THREE.Vector3(0, 2.2, 0);
    const VIEW_DIR = new THREE.Vector3(0.646, 0.407, 0.646);
    let fitRadius = 8.8;

    // Everything lives under `room`; `pivot` rotates around the room's centre.
    const pivot = new THREE.Group();
    pivot.position.y = LOOK_AT.y;
    const room = new THREE.Group();
    room.position.y = -LOOK_AT.y;
    pivot.add(room);
    scene.add(pivot);

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------
    const place = (parent, geometry, material, x, y, z, rotation) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        if (rotation) mesh.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    };

    const addBox = (parent, w, h, d, material, x, y, z, rotation) =>
        place(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z, rotation);

    const addCyl = (parent, rt, rb, h, seg, material, x, y, z, rotation) =>
        place(parent, new THREE.CylinderGeometry(rt, rb, h, seg), material, x, y, z, rotation);

    const addSphere = (parent, r, material, x, y, z) =>
        place(parent, new THREE.SphereGeometry(r, 14, 12), material, x, y, z);

    const addStrut = (parent, a, b, radius, material) => {
        const start = new THREE.Vector3(a[0], a[1], a[2]);
        const end = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = end.clone().sub(start);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 10), material);
        mesh.position.copy(start).add(end).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    };

    const box = (w, h, d, m, x, y, z, rot) => addBox(room, w, h, d, m, x, y, z, rot);
    const cyl = (rt, rb, h, seg, m, x, y, z, rot) => addCyl(room, rt, rb, h, seg, m, x, y, z, rot);
    const sphere = (r, m, x, y, z) => addSphere(room, r, m, x, y, z);
    const strut = (a, b, r, m) => addStrut(room, a, b, r, m);

    const makeRandom = seedValue => {
        let s = seedValue;
        return () => {
            s = (s * 16807) % 2147483647;
            return (s - 1) / 2147483646;
        };
    };

    const makeTexture = (width, height, draw, options = {}) => {
        const c = document.createElement("canvas");
        c.width = width;
        c.height = height;
        draw(c.getContext("2d"), width, height);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        if (options.repeat) {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(options.repeat[0], options.repeat[1]);
        }
        tex.anisotropy = 4;
        return tex;
    };

    // ---------------------------------------------------------------
    // Canvas textures
    // ---------------------------------------------------------------
    const floorTexture = makeTexture(512, 512, (ctx, w, h) => {
        const rnd = makeRandom(11);
        const tones = ["#453b52", "#3f364b", "#483e56", "#3a3245", "#423852"];
        const rows = 8;
        const rowH = h / rows;
        for (let r = 0; r < rows; r++) {
            ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
            ctx.fillRect(0, r * rowH, w, rowH);
            ctx.fillStyle = "rgba(16,12,22,0.6)";
            ctx.fillRect(0, r * rowH, w, 3);
            for (let j = 0; j < 2; j++) {
                const jx = ((j + (r % 2) * 0.5 + rnd() * 0.4) * w) / 2;
                ctx.fillRect(jx, r * rowH, 3, rowH);
            }
        }
        for (let i = 0; i < 1400; i++) {
            ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.06)";
            ctx.fillRect(rnd() * w, rnd() * h, 2, 1.4);
        }
    }, { repeat: [3, 3] });

    const nightTexture = makeTexture(768, 368, (ctx, w, h) => {
        const rnd = makeRandom(23);
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#05081f");
        sky.addColorStop(0.55, "#101c4e");
        sky.addColorStop(0.8, "#22346f");
        sky.addColorStop(1, "#0a0f2c");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 130; i++) {
            ctx.fillStyle = `rgba(255,255,255,${(0.25 + rnd() * 0.7).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(rnd() * w, rnd() * h * 0.62, rnd() > 0.86 ? 1.8 : 0.9, 0, Math.PI * 2);
            ctx.fill();
        }

        // Distant buildings with warm lit windows.
        let bx = -20;
        while (bx < w + 20) {
            const bw = 42 + rnd() * 92;
            const bh = 55 + rnd() * 135;
            ctx.fillStyle = "#04050e";
            ctx.fillRect(bx, h - bh, bw, bh);
            if (rnd() > 0.3) {
                const cols = Math.max(1, Math.floor(bw / 26));
                const rowN = Math.max(1, Math.floor(bh / 30));
                for (let cx2 = 0; cx2 < cols; cx2++) {
                    for (let ry = 0; ry < rowN; ry++) {
                        if (rnd() > 0.6) {
                            ctx.fillStyle = rnd() > 0.3 ? "rgba(255,182,72,0.95)" : "rgba(255,224,150,0.9)";
                            ctx.fillRect(bx + 9 + cx2 * 26, h - bh + 14 + ry * 30, 11, 15);
                        }
                    }
                }
            }
            bx += bw + 6 + rnd() * 30;
        }

        // Tree silhouettes on the right.
        for (let t = 0; t < 7; t++) {
            const tx = w * 0.6 + rnd() * w * 0.42;
            const ty = h - 8 - rnd() * 46;
            ctx.fillStyle = "#061109";
            for (let b = 0; b < 5; b++) {
                ctx.beginPath();
                ctx.arc(tx + (rnd() - 0.5) * 55, ty - rnd() * 40, 15 + rnd() * 22, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.fillStyle = "#03040a";
        ctx.fillRect(0, h - 24, w, 24);
    });

    const makeScreenTexture = (moonX, seedValue) => makeTexture(640, 360, (ctx, w, h) => {
        const rnd = makeRandom(seedValue);
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#0d1240");
        sky.addColorStop(0.5, "#243a9a");
        sky.addColorStop(0.74, "#4a5fd0");
        sky.addColorStop(1, "#1a1f5a");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 80; i++) {
            ctx.fillStyle = `rgba(255,255,255,${(0.2 + rnd() * 0.6).toFixed(2)})`;
            ctx.fillRect(rnd() * w, rnd() * h * 0.5, 1.4, 1.4);
        }

        const mx = moonX * w;
        const my = h * 0.3;
        const mr = h * 0.13;
        const glow = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3);
        glow.addColorStop(0, "rgba(205,225,255,0.55)");
        glow.addColorStop(1, "rgba(205,225,255,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mx, my, mr * 3, 0, Math.PI * 2);
        ctx.fill();
        const moonFill = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.2, mx, my, mr);
        moonFill.addColorStop(0, "#f4f8ff");
        moonFill.addColorStop(1, "#c3d4f5");
        ctx.fillStyle = moonFill;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();

        const drawRidge = (baseFrac, ampFrac, color, seedOff) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(0, h);
            ctx.lineTo(0, h * baseFrac);
            const steps = 16;
            for (let i = 1; i <= steps; i++) {
                const x = (i / steps) * w;
                const peak = Math.abs(Math.sin(i * 1.9 + seedOff)) * ampFrac + rnd() * 0.04;
                ctx.lineTo(x, h * (baseFrac - peak));
            }
            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fill();
        };
        drawRidge(0.8, 0.22, "#33449e", 1.2);
        drawRidge(0.88, 0.17, "#212d78", 3.4);
        drawRidge(0.97, 0.12, "#121a4e", 5.6);
    });

    const keysTexture = makeTexture(512, 192, (ctx, w, h) => {
        const rnd = makeRandom(77);
        ctx.fillStyle = "#121218";
        ctx.fillRect(0, 0, w, h);
        const cols = 14;
        const rows = 5;
        const pad = 6;
        const kw = (w - pad * (cols + 1)) / cols;
        const kh = (h - pad * (rows + 1)) / rows;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (r === rows - 1 && c > 4 && c < 9) continue;
                const isSpace = r === rows - 1 && c === 4;
                const x = pad + c * (kw + pad);
                const y = pad + r * (kh + pad);
                ctx.fillStyle = isSpace ? "#2c3f78" : rnd() > 0.82 ? "#31457f" : "#26262f";
                ctx.fillRect(x, y, isSpace ? kw * 6 + pad * 5 : kw, kh);
            }
        }
    });

    // ---------------------------------------------------------------
    // Materials
    // ---------------------------------------------------------------
    const std = (color, roughness, extra) =>
        new THREE.MeshStandardMaterial({ color, roughness, ...(extra || {}) });

    const M = {
        shell: std(0x242a5e, 0.9),
        wall: std(0x776c92, 0.96),
        floor: new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.92 }),
        desk: std(0xb26a35, 0.5),
        shelf: std(0x3f2a20, 0.8),
        frame: std(0x59371f, 0.7),
        curtain: new THREE.MeshStandardMaterial({ color: 0xa4202f, roughness: 0.95, side: THREE.DoubleSide }),
        radiator: std(0xe7e5ec, 0.55),
        black: std(0x17171d, 0.55),
        plastic: std(0x2a2a33, 0.7),
        chair: std(0x23232c, 0.85),
        white: std(0xedeaf1, 0.5),
        whiteDim: std(0xdcd9e2, 0.6),
        metal: std(0x99a0ad, 0.32, { metalness: 0.7 }),
        maroon: std(0x57222e, 0.75),
        maroonFront: std(0x672a39, 0.7),
        rug: std(0x565169, 1),
        soil: std(0x2b211a, 1),
        leaf: std(0x3f9447, 0.85),
        leafDark: std(0x2f7038, 0.85),
        potTerra: std(0x4a352c, 0.9),
        visor: std(0x151a2b, 0.3),
        night: new THREE.MeshBasicMaterial({ map: nightTexture, toneMapped: false }),
        screenA: new THREE.MeshBasicMaterial({ map: makeScreenTexture(0.34, 41), toneMapped: false }),
        screenB: new THREE.MeshBasicMaterial({ map: makeScreenTexture(0.62, 57), toneMapped: false }),
        keys: new THREE.MeshStandardMaterial({ map: keysTexture, roughness: 0.7 }),
        glow: new THREE.MeshBasicMaterial({ color: 0xffe0ae, toneMapped: false, side: THREE.DoubleSide })
    };

    // ---------------------------------------------------------------
    // Room shell: base, floor, walls
    // ---------------------------------------------------------------
    box(10.8, 0.83, 10.8, M.shell, 0, -0.535, 0);
    box(10, 0.12, 10, [M.shell, M.shell, M.floor, M.shell, M.shell, M.shell], 0, -0.06, 0);

    // Left wall (window wall), x from -5.4 to -5.0, with window opening.
    const leftWallMats = [M.wall, M.shell, M.shell, M.shell, M.shell, M.shell];
    const lw = (z0, z1, y0, y1) =>
        box(0.4, y1 - y0, z1 - z0, leftWallMats, -5.2, (y0 + y1) / 2, (z0 + z1) / 2);
    lw(-5.4, 5, -0.3, 2.5);
    lw(-5.4, 5, 4.9, 5.5);
    lw(-5.4, -4, 2.5, 4.9);
    lw(1, 5, 2.5, 4.9);

    // Right wall (desk wall), z from -5.4 to -5.0.
    box(10, 5.8, 0.4, [M.shell, M.shell, M.shell, M.shell, M.shell, M.wall], 0, 2.6, -5.2);

    // ---------------------------------------------------------------
    // Window: night sky, frame, sill
    // ---------------------------------------------------------------
    const night = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.4), M.night);
    night.position.set(-5.15, 3.7, -1.5);
    night.rotation.y = Math.PI / 2;
    night.castShadow = false;
    night.receiveShadow = false;
    room.add(night);

    box(0.2, 2.56, 0.16, M.frame, -4.99, 3.7, -4.0);
    box(0.2, 2.56, 0.16, M.frame, -4.99, 3.7, 1.0);
    box(0.2, 0.16, 5.32, M.frame, -4.99, 4.9, -1.5);
    box(0.2, 0.16, 5.32, M.frame, -4.99, 2.5, -1.5);
    box(0.2, 2.4, 0.14, M.frame, -4.99, 3.7, -1.5);
    box(0.16, 0.09, 2.3, M.frame, -4.99, 3.72, -2.75);
    box(0.16, 0.09, 2.3, M.frame, -4.99, 3.72, -0.25);
    box(0.26, 0.1, 5.4, M.frame, -4.94, 2.5, -1.5);

    // ---------------------------------------------------------------
    // Curtain rod, rings, curtains
    // ---------------------------------------------------------------
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 6.6, 12), M.black);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(-4.7, 5.16, -1.5);
    rod.castShadow = true;
    room.add(rod);

    box(0.32, 0.1, 0.1, M.black, -4.86, 5.16, 1.78);
    box(0.32, 0.1, 0.1, M.black, -4.86, 5.16, -4.78);

    const ringGeo = new THREE.TorusGeometry(0.075, 0.016, 6, 16);
    for (let i = 0; i < 15; i++) {
        const ring = new THREE.Mesh(ringGeo, M.black);
        ring.position.set(-4.7, 5.16, -4.7 + (i / 14) * 6.4);
        ring.castShadow = true;
        room.add(ring);
    }

    const makeCurtain = (width, height, folds, phase, x, y, z) => {
        const geo = new THREE.PlaneGeometry(width, height, 42, 8);
        const pos = geo.getAttribute("position");
        for (let i = 0; i < pos.count; i++) {
            const px = pos.getX(i);
            const py = pos.getY(i);
            const t = (px + width / 2) / width;
            const v = (py + height / 2) / height;
            const amp = 0.13 * (0.6 + 0.4 * (1 - v));
            pos.setZ(i, amp * Math.sin(t * Math.PI * 2 * folds + phase));
        }
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, M.curtain);
        mesh.rotation.y = Math.PI / 2;
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        room.add(mesh);
        return mesh;
    };
    makeCurtain(1.7, 2.8, 3, 0.4, -4.68, 3.63, 0.65);
    makeCurtain(2.2, 2.8, 4, 1.1, -4.68, 3.63, -3.6);

    // ---------------------------------------------------------------
    // Radiator + pipes
    // ---------------------------------------------------------------
    box(0.36, 1.5, 4.6, M.radiator, -4.74, 1.35, -1.5);
    box(0.4, 0.08, 4.64, M.radiator, -4.74, 2.14, -1.5);
    const finGeo = new THREE.BoxGeometry(0.1, 1.4, 0.07);
    for (let i = 0; i < 20; i++) {
        place(room, finGeo, M.radiator, -4.54, 1.35, -3.65 + i * 0.235);
    }
    strut([-4.92, 0.4, 1.75], [-4.92, 5.25, 1.75], 0.05, M.radiator);
    strut([-4.92, 0.75, 1.75], [-4.74, 0.75, 0.7], 0.05, M.radiator);
    strut([-4.92, 5.2, 1.75], [-5.1, 5.2, 1.75], 0.05, M.radiator);

    // ---------------------------------------------------------------
    // Floating shelves + books + plant + astronaut
    // ---------------------------------------------------------------
    box(4.2, 0.13, 0.55, M.shelf, 0.5, 4.535, -4.72);
    box(2.8, 0.13, 0.55, M.shelf, 2.8, 3.135, -4.72);

    const bookCache = new Map();
    const bookMat = color => {
        if (!bookCache.has(color)) bookCache.set(color, std(color, 0.75));
        return bookCache.get(color);
    };

    const makeBooks = (xStart, xEnd, yBase, zCenter, seedValue) => {
        const rnd = makeRandom(seedValue);
        const palette = [0x3b5bdb, 0x5a4b9c, 0x2f7a4f, 0xa63d40, 0xc9a227, 0x44539e, 0x6b3fa0, 0x2b6ea8, 0x8a3d5c];
        let x = xStart;
        while (x < xEnd - 0.12) {
            const bw = 0.1 + rnd() * 0.1;
            const bh = 0.5 + rnd() * 0.35;
            const bd = 0.3 + rnd() * 0.12;
            const color = palette[Math.floor(rnd() * palette.length)];
            box(bw, bh, bd, bookMat(color), x + bw / 2, yBase + bh / 2, zCenter + (rnd() - 0.5) * 0.08);
            x += bw + 0.015;
        }
    };
    makeBooks(-1.2, 1.9, 4.6, -4.74, 5);
    makeBooks(1.7, 3.9, 3.2, -4.74, 9);

    // Trailing plant on the upper shelf.
    cyl(0.24, 0.17, 0.3, 14, M.potTerra, -1.35, 4.75, -4.72);
    cyl(0.21, 0.21, 0.04, 14, M.soil, -1.35, 4.89, -4.72);
    const foliageRnd = makeRandom(31);
    for (let i = 0; i < 13; i++) {
        const fx = -1.35 + (foliageRnd() - 0.5) * 0.62;
        const fy = 4.95 + foliageRnd() * 0.34;
        const fz = -4.72 + (foliageRnd() - 0.5) * 0.5;
        sphere(0.09 + foliageRnd() * 0.08, i % 3 ? M.leaf : M.leafDark, fx, fy, fz);
    }
    const strandSeeds = [
        { x: -1.55, n: 9 },
        { x: -1.3, n: 11 },
        { x: -1.05, n: 7 }
    ];
    strandSeeds.forEach((s, si) => {
        for (let i = 0; i < s.n; i++) {
            const r = 0.075 - (i / s.n) * 0.03;
            sphere(r, (i + si) % 2 ? M.leaf : M.leafDark,
                s.x + Math.sin(i * 0.9 + si) * 0.05,
                4.88 - i * 0.19,
                -4.35 + i * 0.012);
        }
    });

    // Astronaut figurine.
    box(0.1, 0.14, 0.1, M.white, 2.18, 4.67, -4.72);
    box(0.1, 0.14, 0.1, M.white, 2.34, 4.67, -4.72);
    place(room, new THREE.CapsuleGeometry(0.135, 0.14, 4, 12), M.white, 2.26, 4.97, -4.72);
    strut([2.12, 5.0, -4.72], [2.05, 4.76, -4.66], 0.045, M.white);
    strut([2.4, 5.0, -4.72], [2.47, 4.76, -4.66], 0.045, M.white);
    sphere(0.13, M.white, 2.26, 5.28, -4.72);
    const visor = place(room, new THREE.SphereGeometry(0.095, 14, 12), M.visor, 2.26, 5.29, -4.63);
    visor.scale.set(1, 0.9, 0.55);

    // ---------------------------------------------------------------
    // Desk, legs, drawer unit
    // ---------------------------------------------------------------
    box(7.6, 0.12, 2.7, M.desk, 0.8, 1.99, -3.5);
    box(0.14, 1.93, 0.14, M.black, -2.8, 0.965, -4.6);
    box(0.14, 1.93, 0.14, M.black, -2.8, 0.965, -2.45);

    box(1.5, 1.93, 2.1, M.maroon, 3.8, 0.965, -3.6);
    box(1.36, 0.5, 0.06, M.maroonFront, 3.8, 0.36, -2.52);
    box(1.36, 0.5, 0.06, M.maroonFront, 3.8, 1.0, -2.52);
    box(1.36, 0.5, 0.06, M.maroonFront, 3.8, 1.64, -2.52);
    [0.36, 1.0, 1.64].forEach(y => {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 8), M.metal);
        handle.rotation.z = Math.PI / 2;
        handle.position.set(3.8, y + 0.12, -2.46);
        handle.castShadow = true;
        room.add(handle);
    });

    // ---------------------------------------------------------------
    // Monitors, desk mat, keyboard, mouse
    // ---------------------------------------------------------------
    const makeMonitor = (cx, yaw, screenMaterial) => {
        const g = new THREE.Group();
        g.position.set(cx, 0, -4.35);
        g.rotation.y = yaw;
        room.add(g);
        addBox(g, 1.78, 1.02, 0.07, M.black, 0, 3.1, 0);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.9), screenMaterial);
        screen.position.set(0, 3.1, 0.04);
        screen.castShadow = false;
        screen.receiveShadow = false;
        g.add(screen);
        addBox(g, 0.14, 0.58, 0.12, M.plastic, 0, 2.34, -0.01);
        addBox(g, 0.55, 0.05, 0.32, M.plastic, 0, 2.075, -0.05);
    };
    makeMonitor(-0.05, 0.1, M.screenA);
    makeMonitor(1.95, -0.12, M.screenB);

    box(2.7, 0.02, 1.15, std(0x23232b, 0.9), 0.9, 2.06, -3.35);
    addBox(room, 1.2, 0.07, 0.45, [M.black, M.black, M.keys, M.black, M.black, M.black], 0.5, 2.1, -3.4);
    const mouse = place(room, new THREE.SphereGeometry(0.14, 14, 10), M.black, 1.75, 2.1, -3.4);
    mouse.scale.set(0.75, 0.5, 1.15);

    // ---------------------------------------------------------------
    // Desk lamp
    // ---------------------------------------------------------------
    cyl(0.3, 0.34, 0.08, 18, M.black, 4.05, 2.09, -4.5);
    sphere(0.07, M.black, 4.05, 2.16, -4.5);
    strut([4.05, 2.16, -4.5], [3.5, 3.6, -4.4], 0.04, M.black);
    sphere(0.06, M.black, 3.5, 3.6, -4.4);
    strut([3.5, 3.6, -4.4], [3.15, 3.25, -4.28], 0.04, M.black);

    const mouth = new THREE.Vector3(2.95, 3.0, -4.2);
    const shadeDir = new THREE.Vector3(-0.55, -0.75, 0.35).normalize();
    const shade = place(
        room,
        new THREE.CylinderGeometry(0.08, 0.26, 0.36, 18, 1, true),
        M.black,
        mouth.x - shadeDir.x * 0.18,
        mouth.y - shadeDir.y * 0.18,
        mouth.z - shadeDir.z * 0.18
    );
    shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), shadeDir);

    const lampGlow = new THREE.Mesh(new THREE.CircleGeometry(0.25, 20), M.glow);
    lampGlow.position.copy(mouth).addScaledVector(shadeDir, -0.03);
    lampGlow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), shadeDir);
    room.add(lampGlow);

    // ---------------------------------------------------------------
    // Pen cup
    // ---------------------------------------------------------------
    cyl(0.15, 0.13, 0.34, 14, M.plastic, 3.3, 2.22, -3.3);
    [0xc23b3b, 0x3b62c2, 0x3ba55c, 0x2b2b33].forEach((color, i) => {
        addCyl(room, 0.024, 0.024, 0.5, 8, std(color, 0.6),
            3.3 + (i - 1.5) * 0.05, 2.42, -3.3 + ((i % 2) - 0.5) * 0.06,
            { z: (i - 1.5) * 0.08, x: ((i % 2) - 0.5) * 0.1 });
    });

    // ---------------------------------------------------------------
    // Desk plant
    // ---------------------------------------------------------------
    cyl(0.27, 0.19, 0.4, 16, M.white, -2.35, 2.25, -4.15);
    cyl(0.24, 0.24, 0.05, 16, M.soil, -2.35, 2.44, -4.15);
    for (let i = 0; i < 11; i++) {
        const h = i < 5 ? 0.85 + (i % 3) * 0.12 : 0.6 + (i % 3) * 0.1;
        const geo = new THREE.ConeGeometry(0.06, h, 5);
        geo.translate(0, h / 2, 0);
        const blade = place(room, geo, i % 2 ? M.leaf : M.leafDark, -2.35, 2.44, -4.15);
        blade.rotation.order = "YXZ";
        blade.rotation.set(i < 5 ? 0.15 + i * 0.1 : 0.65 + (i % 3) * 0.2, i * 0.57 + 0.3, 0);
    }

    // ---------------------------------------------------------------
    // Office chair
    // ---------------------------------------------------------------
    const chair = new THREE.Group();
    chair.position.set(0.5, 0, -0.6);
    chair.rotation.y = -0.35;
    room.add(chair);

    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        addBox(chair, 0.13, 0.07, 0.9, M.black, Math.sin(a) * 0.4, 0.14, Math.cos(a) * 0.4, { y: a });
        addSphere(chair, 0.075, M.plastic, Math.sin(a) * 0.82, 0.075, Math.cos(a) * 0.82);
    }
    addCyl(chair, 0.07, 0.09, 0.5, 12, M.plastic, 0, 0.45, 0);
    addCyl(chair, 0.055, 0.055, 0.4, 12, M.metal, 0, 0.85, 0);
    addBox(chair, 1.15, 0.18, 1.05, M.chair, 0, 1.1, -0.05);
    addBox(chair, 1.0, 1.3, 0.14, M.chair, 0, 1.85, 0.5, { x: 0.16 });
    [-0.56, 0.56].forEach(x => {
        addBox(chair, 0.09, 0.5, 0.09, M.black, x, 1.4, 0.1);
        addBox(chair, 0.1, 0.07, 0.5, M.chair, x, 1.68, -0.05);
    });

    // ---------------------------------------------------------------
    // Rug, robot vacuum, dock
    // ---------------------------------------------------------------
    box(5.2, 0.05, 5.4, M.rug, -0.2, 0.025, 0.8);

    cyl(0.5, 0.48, 0.3, 24, M.white, -3.4, 0.15, 2.7);
    cyl(0.42, 0.42, 0.05, 24, M.whiteDim, -3.4, 0.32, 2.7);
    cyl(0.14, 0.14, 0.1, 14, M.plastic, -3.4, 0.4, 2.55);
    box(0.6, 0.1, 0.06, M.plastic, -3.4, 0.16, 3.17);
    cyl(0.05, 0.05, 0.02, 10, M.plastic, -3.4, 0.36, 2.85);
    box(0.55, 0.28, 0.4, M.white, -4.3, 0.14, 2.9);

    // ---------------------------------------------------------------
    // Lighting
    // ---------------------------------------------------------------
    room.add(new THREE.HemisphereLight(0x5d6cc0, 0x2a2140, 0.5));
    room.add(new THREE.AmbientLight(0x2a2440, 0.45));

    const moon = new THREE.DirectionalLight(0x93aaff, 1.5);
    moon.position.set(-16, 8, 4);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.left = -10;
    moon.shadow.camera.right = 10;
    moon.shadow.camera.top = 10;
    moon.shadow.camera.bottom = -10;
    moon.shadow.camera.near = 2;
    moon.shadow.camera.far = 40;
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.03;
    room.add(moon);
    const moonTarget = new THREE.Object3D();
    moonTarget.position.set(-2, 1, 0);
    room.add(moonTarget);
    moon.target = moonTarget;

    const lampSpot = new THREE.SpotLight(0xffa15c, 10, 13, 0.8, 0.65, 1.8);
    lampSpot.position.set(2.95, 3.0, -4.2);
    lampSpot.castShadow = true;
    lampSpot.shadow.mapSize.set(1024, 1024);
    lampSpot.shadow.camera.near = 0.4;
    lampSpot.shadow.camera.far = 12;
    lampSpot.shadow.bias = -0.0005;
    lampSpot.shadow.normalBias = 0.02;
    room.add(lampSpot);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(2.5, 2.0, -3.4);
    room.add(spotTarget);
    lampSpot.target = spotTarget;

    const lampFill = new THREE.PointLight(0xff9b55, 2.5, 6, 1.7);
    lampFill.position.set(2.95, 3.0, -4.2);
    room.add(lampFill);

    const ledUpper = new THREE.PointLight(0xffb877, 0.6, 2.4, 1.4);
    ledUpper.position.set(0.5, 4.42, -4.55);
    room.add(ledUpper);

    const ledLower = new THREE.PointLight(0xffb877, 0.5, 2.0, 1.4);
    ledLower.position.set(2.8, 3.02, -4.55);
    room.add(ledLower);

    [-0.05, 1.95].forEach(x => {
        const screenGlow = new THREE.PointLight(0x6a8cff, 0.7, 3, 1.6);
        screenGlow.position.set(x, 3.1, -3.9);
        room.add(screenGlow);
    });

    room.visible = false;
    scene.add(new THREE.HemisphereLight(0xe4eaff, 0x4a5368, 2.1));

    const modelLight = new THREE.DirectionalLight(0x9caaff, 3.2);
    modelLight.position.set(-4, 8, 7);
    scene.add(modelLight);

    const modelFill = new THREE.DirectionalLight(0xffa46b, 2.4);
    modelFill.position.set(6, 3, -5);
    scene.add(modelFill);

    let mixer = null;
    new GLTFLoader().load(
        new URL("./3D Model.glb", import.meta.url).href,
        gltf => {
            const model = gltf.scene;
            const bounds = new THREE.Box3().setFromObject(model);
            const size = bounds.getSize(new THREE.Vector3());
            const center = bounds.getCenter(new THREE.Vector3());
            const largestDimension = Math.max(size.x, size.y, size.z);

            if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
                console.error("The 3D model has no measurable geometry.");
                return;
            }

            model.position.sub(center);
            model.scale.setScalar(6 / largestDimension);
            model.traverse(object => {
                if (object.isMesh) {
                    const positions = object.geometry.getAttribute("position");
                    if (positions && !object.geometry.getAttribute("color")) {
                        if (!object.geometry.getAttribute("normal")) {
                            object.geometry.computeVertexNormals();
                        }

                        const colors = new Float32Array(positions.count * 3);
                        const wallLow = new THREE.Color("#80618f");
                        const wallHigh = new THREE.Color("#b2789d");
                        const floorLow = new THREE.Color("#423b9a");
                        const floorHigh = new THREE.Color("#7661b0");
                        const curtain = new THREE.Color("#bd3159");
                        const wood = new THREE.Color("#e58a4d");
                        const color = new THREE.Color();

                        for (let i = 0; i < positions.count; i++) {
                            const x = (positions.getX(i) - center.x) / size.x;
                            const y = (positions.getY(i) - center.y) / size.y;
                            const z = (positions.getZ(i) - center.z) / size.z;

                            if (y < -0.34) {
                                color.copy(floorLow).lerp(floorHigh, THREE.MathUtils.clamp((x + 0.5) * 0.75 + (z + 0.5) * 0.25, 0, 1));
                            } else {
                                color.copy(wallLow).lerp(wallHigh, THREE.MathUtils.clamp(y + 0.5, 0, 1));
                                if (x < -0.12 && y > -0.18 && y < 0.4 && z > 0.05) {
                                    color.lerp(curtain, 0.78);
                                } else if (x > 0.02 && y > -0.34 && y < -0.08) {
                                    color.lerp(wood, 0.82);
                                }
                            }

                            const variation = 0.97 + ((i * 17) % 13) * 0.005;
                            colors[i * 3] = color.r * variation;
                            colors[i * 3 + 1] = color.g * variation;
                            colors[i * 3 + 2] = color.b * variation;
                        }

                        object.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
                    }

                    if (!object.material || !object.material.vertexColors) {
                        object.material = new THREE.MeshStandardMaterial({
                            vertexColors: true,
                            roughness: 0.78,
                            metalness: 0.04,
                            side: THREE.DoubleSide
                        });
                    }
                    object.castShadow = false;
                    object.receiveShadow = false;
                }
            });
            pivot.add(model);
            host.classList.add("is-model-loaded");
            fitRadius = 4.2;

            if (gltf.animations.length && !reducedMotion) {
                mixer = new THREE.AnimationMixer(model);
                gltf.animations.forEach(clip => mixer.clipAction(clip).play());
            }

            resize();
        },
        undefined,
        error => {
            console.error("Failed to load the hero 3D model.", error);
        }
    );

    // ---------------------------------------------------------------
    // Interaction, loop, sizing
    // ---------------------------------------------------------------
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    window.addEventListener(
        "pointermove",
        event => {
            pointer.targetX = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
            pointer.targetY = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        },
        { passive: true }
    );

    let lastTime = 0;
    let rafId = 0;
    let inView = false;
    let hasSize = false;

    const tick = now => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
        lastTime = now;
        void dt;

        pointer.x += (pointer.targetX - pointer.x) * 0.05;
        pointer.y += (pointer.targetY - pointer.y) * 0.05;

        const t = now / 1000;
        pivot.rotation.y = Math.sin(t * 0.14) * 0.15 + pointer.x * 0.22;
        pivot.rotation.x = Math.sin(t * 0.1) * 0.035 - pointer.y * 0.1;
        if (mixer) mixer.update(dt);

        renderer.render(scene, camera);
    };

    const syncRunState = () => {
        const shouldRun = inView && hasSize && !document.hidden && !reducedMotion;
        if (shouldRun && rafId === 0) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(tick);
        } else if (!shouldRun && rafId !== 0) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    };

    const resize = () => {
        const width = host.clientWidth;
        const height = host.clientHeight;
        hasSize = width > 0 && height > 0;

        if (hasSize) {
            renderer.setSize(width, height, false);
            camera.aspect = width / height;

            const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
            const distance = fitRadius / Math.tan(halfFov) / Math.min(1, camera.aspect);
            camera.position.copy(LOOK_AT).addScaledVector(VIEW_DIR, distance);
            camera.lookAt(LOOK_AT);
            camera.updateProjectionMatrix();

            if (reducedMotion) renderer.render(scene, camera);
        }
        syncRunState();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    const viewObserver = new IntersectionObserver(
        entries => {
            inView = entries.some(entry => entry.isIntersecting);
            syncRunState();
        },
        { threshold: 0 }
    );
    viewObserver.observe(host);

    document.addEventListener("visibilitychange", syncRunState);

    resize();
})();
