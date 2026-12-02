(() => {
    const revealElements = document.querySelectorAll("[data-reveal]");
    if ("IntersectionObserver" in window) {
        const revealObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    revealObserver.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.16,
            rootMargin: "0px 0px -8% 0px"
        });

        const groupIndexes = new Map();
        revealElements.forEach(element => {
            const parent = element.parentElement;
            const index = groupIndexes.get(parent) || 0;
            groupIndexes.set(parent, index + 1);
            element.style.setProperty("--reveal-index", String(index));
            revealObserver.observe(element);
        });
    } else {
        revealElements.forEach(element => element.classList.add("is-visible"));
    }

    const cardNav = document.querySelector("[data-card-nav]");
    if (cardNav) {
        const panel = cardNav.querySelector(".card-nav__panel");
        const bar = cardNav.querySelector(".card-nav__bar");
        const content = cardNav.querySelector(".card-nav__content");
        const toggle = cardNav.querySelector(".card-nav__menu");

        const updatePanelHeight = () => {
            cardNav.toggleAttribute("data-narrow", cardNav.offsetWidth < 560);
            if (!cardNav.hasAttribute("data-open")) return;
            const desiredHeight = bar.offsetHeight + content.scrollHeight;
            const maxHeight = Math.max(bar.offsetHeight, window.innerHeight - 32);
            panel.style.height = `${Math.min(desiredHeight, maxHeight)}px`;
        };

        const setOpen = open => {
            cardNav.toggleAttribute("data-open", open);
            toggle.setAttribute("aria-expanded", String(open));
            toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");

            if (open) {
                cardNav.setAttribute("data-shown", "");
                content.removeAttribute("inert");
                content.setAttribute("aria-hidden", "false");
                panel.style.height = `${bar.offsetHeight}px`;
                requestAnimationFrame(updatePanelHeight);
                return;
            }

            content.setAttribute("aria-hidden", "true");
            content.setAttribute("inert", "");
            panel.style.height = `${bar.offsetHeight}px`;
        };

        toggle.addEventListener("click", () => {
            setOpen(!cardNav.hasAttribute("data-open"));
        });

        content.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", () => setOpen(false));
        });

        panel.addEventListener("transitionend", event => {
            if (event.target === panel && event.propertyName === "height" && !cardNav.hasAttribute("data-open")) {
                cardNav.removeAttribute("data-shown");
                panel.style.height = "";
            }
        });

        document.addEventListener("pointerdown", event => {
            if (cardNav.hasAttribute("data-open") && !cardNav.contains(event.target)) {
                setOpen(false);
            }
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && cardNav.hasAttribute("data-open")) {
                setOpen(false);
                toggle.focus();
            }
        });

        const navResizeObserver = new ResizeObserver(updatePanelHeight);
        navResizeObserver.observe(cardNav);
        navResizeObserver.observe(content);
        updatePanelHeight();
    }

    const clocks = document.querySelectorAll("[data-flip-words]");

    clocks.forEach((clock, clockIndex) => {
        const text = clock.querySelector(".flip-text");
        const words = clock.dataset.flipWords
            .split(",")
            .map(word => word.trim())
            .filter(Boolean);
        let wordIndex = 0;

        if (!text || words.length < 2) return;

        window.setInterval(() => {
            text.classList.remove("is-flipping");
            void text.offsetWidth;
            text.classList.add("is-flipping");

            window.setTimeout(() => {
                wordIndex = (wordIndex + 1) % words.length;
                text.textContent = words[wordIndex];
            }, 300 + clockIndex * 80);
        }, 2600 + clockIndex * 300);
    });

    const canvas = document.getElementById("grainient-canvas");
    const container = document.getElementById("grainient");
    if (!canvas || !container) return;

    const gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false
    });

    if (!gl) {
        container.style.background =
            "radial-gradient(ellipse at 72% 45%, #414141 0%, #120f17 48%, #090909 76%, #000000 100%)";
        return;
    }

    const vertexSource = `#version 300 es
        in vec2 position;
        out vec2 vUv;
        void main() {
            vUv = position * 0.5 + 0.5;
            gl_Position = vec4(position, 0.0, 1.0);
        }`;

    const fragmentSource = `#version 300 es
        precision highp float;
        in vec2 vUv;
        out vec4 outColor;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform vec2 uPointer;
        uniform vec3 uClick;
        uniform float uGrain;

        float hash(vec2 p) {
            p = fract(p * vec2(123.34, 345.45));
            p += dot(p, p + 34.345);
            return fract(p.x * p.y);
        }

        float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash(i);
            float b = hash(i + vec2(1.0, 0.0));
            float c = hash(i + vec2(0.0, 1.0));
            float d = hash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
            float value = 0.0;
            float amp = 0.5;
            for (int i = 0; i < 5; i++) {
                value += amp * noise(p);
                p = p * 2.03 + vec2(13.7, 9.2);
                amp *= 0.5;
            }
            return value;
        }

        vec3 palette(float value) {
            vec3 c0 = vec3(18.0, 15.0, 23.0) / 255.0;
            vec3 c1 = vec3(65.0, 65.0, 65.0) / 255.0;
            vec3 c2 = vec3(9.0, 9.0, 9.0) / 255.0;
            vec3 c3 = vec3(0.0);
            vec3 c4 = vec3(0.0);
            float t = clamp(value, 0.0, 1.0) * 4.0;
            if (t < 1.0) return mix(c0, c1, smoothstep(0.0, 1.0, t));
            if (t < 2.0) return mix(c1, c2, smoothstep(0.0, 1.0, t - 1.0));
            if (t < 3.0) return mix(c2, c3, smoothstep(0.0, 1.0, t - 2.0));
            return mix(c3, c4, smoothstep(0.0, 1.0, t - 3.0));
        }

        void main() {
            float aspect = uResolution.x / uResolution.y;
            vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
            vec2 pointer = (uPointer - 0.5) * vec2(aspect, 1.0);
            float elapsed = uTime;

            vec2 click = (uClick.xy - 0.5) * vec2(aspect, 1.0);
            float clickAge = max(0.0, elapsed - uClick.z);
            float clickPower = exp(-clickAge * 1.1) * (1.0 - smoothstep(2.0, 2.6, clickAge));
            vec2 fromClick = p - click;
            float twist = clickPower * exp(-dot(fromClick, fromClick) * 3.4) * 1.35;
            float cs = cos(twist);
            float sn = sin(twist);
            p = click + mat2(cs, -sn, sn, cs) * fromClick;

            float time = elapsed * 0.055;
            float n1 = fbm(p * 1.35 + vec2(time * 0.65, -time * 0.35));
            float n2 = fbm(p * 2.1 - vec2(time * 0.35, time * 0.55) + n1);
            float cursorDistance = length(p - pointer);
            float cursorStir = exp(-cursorDistance * cursorDistance * 4.0);
            float warp = n1 * 0.68 + n2 * 0.32;

            float angle = radians(55.0);
            vec2 direction = vec2(sin(angle), cos(angle));
            float extent = aspect * abs(direction.x) + abs(direction.y);
            float along = dot(p, direction) / max(extent, 0.001) + 0.5;
            float field = along + (warp - 0.5) * 0.78 + cursorStir * 0.16;
            vec3 color = palette(field);

            float shade = fbm(p * 3.1 + vec2(time * 0.3, -time * 0.2)) - 0.5;
            float silk = sin(field * 6.28318 + shade * 1.6) * 0.35 + shade * 0.5;
            color *= 1.0 + silk * 0.35;

            float grain = hash(gl_FragCoord.xy + floor(elapsed * 24.0) * 17.0) - 0.5;
            color += grain * uGrain * 0.16;
            outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }`;

    function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(shader));
            return null;
        }
        return shader;
    }

    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vertex || !fragment) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
    );

    gl.useProgram(program);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const resolutionLocation = gl.getUniformLocation(program, "uResolution");
    const timeLocation = gl.getUniformLocation(program, "uTime");
    const pointerLocation = gl.getUniformLocation(program, "uPointer");
    const clickLocation = gl.getUniformLocation(program, "uClick");
    const grainLocation = gl.getUniformLocation(program, "uGrain");
    const pointer = { x: 0.72, y: 0.52, tx: 0.72, ty: 0.52 };
    const click = { x: 0.5, y: 0.5, time: -10 };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.max(1, Math.round(container.clientWidth * dpr));
        const height = Math.max(1, Math.round(container.clientHeight * dpr));
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
            gl.viewport(0, 0, width, height);
        }
    }

    window.addEventListener("resize", resize, { passive: true });
    container.addEventListener("pointermove", event => {
        const rect = container.getBoundingClientRect();
        pointer.tx = (event.clientX - rect.left) / Math.max(1, rect.width);
        pointer.ty = 1 - (event.clientY - rect.top) / Math.max(1, rect.height);
    }, { passive: true });

    container.addEventListener("pointerleave", () => {
        pointer.tx = 0.72;
        pointer.ty = 0.52;
    }, { passive: true });

    container.addEventListener("pointerdown", event => {
        if (reducedMotion) return;
        const rect = container.getBoundingClientRect();
        click.x = (event.clientX - rect.left) / Math.max(1, rect.width);
        click.y = 1 - (event.clientY - rect.top) / Math.max(1, rect.height);
        click.time = (performance.now() - start) / 1000;
    });

    let start = performance.now();
    function render(now) {
        resize();
        if (!reducedMotion) {
            pointer.x += (pointer.tx - pointer.x) * 0.035;
            pointer.y += (pointer.ty - pointer.y) * 0.035;
        }

        gl.useProgram(program);
        gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
        gl.uniform1f(timeLocation, reducedMotion ? 0 : (now - start) / 1000);
        gl.uniform2f(pointerLocation, pointer.x, pointer.y);
        gl.uniform3f(clickLocation, click.x, click.y, click.time);
        gl.uniform1f(grainLocation, 0.08);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (!reducedMotion) requestAnimationFrame(render);
    }

    resize();
    requestAnimationFrame(render);
})();

(() => {
    const section = document.querySelector(".about-panel");
    const paragraphs = Array.from(document.querySelectorAll(".about-copy"));
    if (!section || !paragraphs.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const characters = [];
    paragraphs.forEach(paragraph => {
        const text = paragraph.textContent;
        const fragment = document.createDocumentFragment();
        (text.match(/\s+|[^\s]+/g) || []).forEach(token => {
            if (/^\s+$/.test(token)) {
                fragment.appendChild(document.createTextNode(token));
                return;
            }

            const word = document.createElement("span");
            word.className = "about-scramble-word";
            Array.from(token).forEach(value => {
                const span = document.createElement("span");
                span.className = "about-scramble-char";
                span.setAttribute("aria-hidden", "true");
                span.textContent = value;
                word.appendChild(span);
                characters.push({
                    element: span,
                    value,
                    x: 0,
                    y: 0,
                    introStart: null,
                    introEnd: 0,
                    scrambleUntil: 0,
                    nextSwap: 0
                });
            });
            fragment.appendChild(word);
        });
        paragraph.replaceChildren(fragment);
    });

    const glyphs = ".:";
    const radius = 100;
    const pointer = { x: 0, y: 0, nearText: false };
    let burst = null;
    let animationFrame = 0;
    let introStarted = false;

    const measure = () => {
        characters.forEach(character => {
            const rect = character.element.getBoundingClientRect();
            character.x = rect.left + rect.width / 2;
            character.y = rect.top + rect.height / 2;
        });
    };

    const scramble = (character, now) => {
        if (/\s/.test(character.value) || now < character.nextSwap) return;
        character.element.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
        character.element.classList.add("is-scrambled");
        character.nextSwap = now + 70;
    };

    const restore = character => {
        if (character.element.textContent === character.value) return;
        character.element.textContent = character.value;
        character.element.classList.remove("is-scrambled");
    };

    const schedule = () => {
        if (!animationFrame) animationFrame = requestAnimationFrame(animate);
    };

    const animate = now => {
        animationFrame = 0;
        let active = pointer.nearText;

        characters.forEach(character => {
            let shouldScramble = false;

            if (character.introStart !== null) {
                if (now < character.introEnd) {
                    if (now >= character.introStart) shouldScramble = true;
                    active = true;
                } else {
                    character.introStart = null;
                    restore(character);
                }
            }

            if (pointer.nearText && !/\s/.test(character.value)) {
                const distance = Math.hypot(character.x - pointer.x, character.y - pointer.y);
                if (distance < radius) {
                    const falloff = 1 - (distance / radius) ** 2;
                    character.scrambleUntil = Math.max(character.scrambleUntil, now + 120 + falloff * 360);
                    shouldScramble = true;
                    active = true;
                }
            }

            if (burst) {
                const age = now - burst.start;
                if (age < 1200) {
                    const distance = Math.hypot(character.x - burst.x, character.y - burst.y);
                    const waveRadius = age * 0.28;
                    if (Math.abs(distance - waveRadius) < 38) {
                        character.scrambleUntil = Math.max(character.scrambleUntil, now + 110);
                        shouldScramble = true;
                    }
                    active = true;
                } else {
                    burst = null;
                }
            }

            if (now < character.scrambleUntil) {
                shouldScramble = true;
                active = true;
            }

            if (shouldScramble) scramble(character, now);
            else restore(character);
        });

        if (active) schedule();
    };

    const startIntro = () => {
        if (introStarted) return;
        introStarted = true;
        const now = performance.now();
        characters.forEach((character, index) => {
            if (/\s/.test(character.value)) return;
            character.introStart = now + (index / characters.length) * 520;
            character.introEnd = character.introStart + 240;
        });
        schedule();
    };

    section.addEventListener("pointermove", event => {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.nearText = characters.some(character =>
            !/\s/.test(character.value) &&
            Math.hypot(character.x - pointer.x, character.y - pointer.y) < radius
        );
        schedule();
    }, { passive: true });

    section.addEventListener("pointerleave", () => {
        pointer.nearText = false;
        const now = performance.now();
        characters.forEach(character => {
            if (/\s/.test(character.value)) return;
            const distance = Math.hypot(character.x - pointer.x, character.y - pointer.y);
            if (distance < radius) {
                const falloff = 1 - (distance / radius) ** 2;
                character.scrambleUntil = Math.max(character.scrambleUntil, now + falloff * 600);
            }
        });
        schedule();
    }, { passive: true });

    section.addEventListener("pointerdown", event => {
        burst = { x: event.clientX, y: event.clientY, start: performance.now() };
        schedule();
    });

    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) {
                observer.disconnect();
                measure();
                startIntro();
            }
        }, { rootMargin: "0px 0px -10% 0px" });
        observer.observe(section);
    } else {
        measure();
        startIntro();
    }

    window.addEventListener("resize", measure, { passive: true });
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(section);
})();

(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const progressBar = document.querySelector(".scroll-progress span");
    const hero = document.querySelector(".hero");
    const sideLabel = document.querySelector(".side-label");
    const cornerIndex = document.querySelector(".corner-index");

    const navLinks = Array.from(document.querySelectorAll(".nav-links .nav-link[href^='#']"));
    const sections = navLinks
        .map(link => document.querySelector(link.getAttribute("href")))
        .filter(Boolean);

    let sectionTops = [];

    const measure = () => {
        sectionTops = sections.map(section => ({
            id: section.id,
            top: section.getBoundingClientRect().top + window.scrollY
        }));
    };

    let ticking = false;
    const update = () => {
        ticking = false;
        const y = window.scrollY;
        const viewport = window.innerHeight;
        const max = document.documentElement.scrollHeight - viewport;

        if (progressBar) {
            const progress = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
            progressBar.style.transform = `scaleX(${progress})`;
        }

        if (!reducedMotion) {
            if (hero) hero.style.setProperty("--hero-shift", `${(-y * 0.05).toFixed(1)}px`);
            if (sideLabel) sideLabel.style.setProperty("--parallax", `${(y * 0.12).toFixed(1)}px`);
            if (cornerIndex) cornerIndex.style.setProperty("--parallax", `${(y * 0.12).toFixed(1)}px`);
        }

        if (sectionTops.length) {
            const probe = y + viewport * 0.35;
            let currentId = sectionTops[0].id;
            for (const section of sectionTops) {
                if (section.top <= probe) currentId = section.id;
                else break;
            }
            navLinks.forEach(link => {
                link.classList.toggle("active", link.getAttribute("href") === `#${currentId}`);
            });
        }
    };

    const requestUpdate = () => {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(update);
        }
    };

    measure();
    update();

    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", () => {
        measure();
        requestUpdate();
    }, { passive: true });
    window.addEventListener("load", () => {
        measure();
        requestUpdate();
    });

    document.querySelectorAll("[data-copy-email]").forEach(button => {
        const label = button.querySelector(".contact-copy__label") || button;
        const original = label.textContent;
        let resetTimer;

        button.addEventListener("click", async () => {
            const value = button.getAttribute("data-copy-email");
            let copied = false;

            try {
                if (navigator.clipboard && window.isSecureContext) {
                    await navigator.clipboard.writeText(value);
                    copied = true;
                }
            } catch (error) {
                copied = false;
            }

            if (!copied) {
                const field = document.createElement("textarea");
                field.value = value;
                field.setAttribute("readonly", "");
                field.style.position = "fixed";
                field.style.opacity = "0";
                document.body.appendChild(field);
                field.select();
                try {
                    copied = document.execCommand("copy");
                } catch (error) {
                    copied = false;
                }
                document.body.removeChild(field);
            }

            window.clearTimeout(resetTimer);
            if (copied) {
                label.textContent = "Copied";
                button.classList.add("is-copied");
            }
            resetTimer = window.setTimeout(() => {
                label.textContent = original;
                button.classList.remove("is-copied");
            }, 1800);
        });
    });
})();