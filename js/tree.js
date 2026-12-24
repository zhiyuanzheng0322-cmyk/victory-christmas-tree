import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup, renderer } from './scene.js';
import { damp } from './utils.js';
import { setPortraitProgress } from './backdrop.js';

const emblemUrl = new URL('../assets/victory-emblem.png', import.meta.url);
const TAU = Math.PI * 2;
const uniforms = {
    time: { value: 0 },
    spread: { value: 0.92 },
    shock: { value: 0 },
    viewport: { value: 1 },
    intro: { value: 0 },
    treeOpacity: { value: 0 },
};
const renderSize = new THREE.Vector2();
let crest;
let previousMode = 'TREE';
let shockAge = 4;
let introAge = 0;
let introStarted = false;
let introDone = false;
let envelopeGroup;
let envelopeFlap;
const particleMaterials = [];

export async function createTree() {
    const emblem = await new THREE.TextureLoader().loadAsync(emblemUrl.href);
    emblem.colorSpace = THREE.SRGBColorSpace;
    emblem.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    createEnvelopeParticles();
    createParticles(CONFIG.particles.count, emblem);
    createParticles(CONFIG.particles.sparkCount);
    createFloor();

    crest = new THREE.Sprite(new THREE.SpriteMaterial({
        map: emblem,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        fog: false,
        toneMapped: false,
    }));
    crest.renderOrder = 4;
    mainGroup.add(crest);
    crest.visible = false;
}

function createParticles(count, emblem) {
    const shape = new Float32Array(count * 3);
    const scatter = new Float32Array(count * 3);
    const traits = new Float32Array(count * 3);
    const { treeHeight, treeRadius } = CONFIG.particles;

    for (let i = 0; i < count; i++) {
        const isRibbon = !emblem && i % 5 < 2;
        const t = Math.pow(Math.random(), 1.23);
        const radius = treeRadius * (1 - t);
        const angle = isRibbon
            ? TAU * (4.4 * t + (i % 5) * 0.5) + THREE.MathUtils.randFloatSpread(0.24)
            : Math.random() * TAU;
        const layer = isRibbon ? 1.02 + Math.random() * 0.12 : 0.25 + Math.sqrt(Math.random()) * 0.78;
        const index = i * 3;
        shape[index] = Math.cos(angle) * radius * layer;
        shape[index + 1] = (t - 0.5) * treeHeight;
        shape[index + 2] = Math.sin(angle) * radius * layer;

        const azimuth = Math.random() * TAU;
        const orbit = 5 + Math.random() ** 0.65 * 24;
        scatter[index] = Math.cos(azimuth) * orbit;
        scatter[index + 1] = Math.sin(azimuth) * orbit * 0.47 + THREE.MathUtils.randFloatSpread(7);
        scatter[index + 2] = Math.sin(azimuth) * orbit * 0.66 + THREE.MathUtils.randFloatSpread(6);

        const seed = Math.random();
        const badgeSize = (0.52 + seed ** 2 * 1.55) * (1 - t * 0.40);
        traits[index] = emblem ? badgeSize : 0.06 + seed ** 4 * 0.5;
        traits[index + 1] = Math.random();
        traits[index + 2] = isRibbon ? 1 : 0;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(shape, 3));
    geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
    geometry.setAttribute('aTraits', new THREE.BufferAttribute(traits, 3));

    const material = new THREE.ShaderMaterial({
        uniforms: { ...uniforms, emblem: { value: emblem } },
        defines: emblem ? { USE_EMBLEM: 1 } : {},
        vertexShader: particleVertex,
        fragmentShader: particleFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    particleMaterials.push(material);
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    mainGroup.add(points);
}

const particleVertex = [
    'uniform float time, spread, viewport, intro;',
    'attribute vec3 aScatter, aTraits;',
    'varying float vTwinkle, vSeed, vRibbon, vTilt, vWave, vBuildFade;',
    'void main() {',
    '    vSeed = aTraits.y;',
    '    vRibbon = aTraits.z;',
    '    float phase = time * (1.4 + vSeed * 2.2) + vSeed * 48.0;',
    '    vTwinkle = 0.49 + 0.51 * pow(0.5 + 0.5 * sin(phase), 2.0);',
    '    float orbit = time * 0.18 + position.y * 0.035;',
    '    vec3 galaxy = aScatter;',
    '    galaxy.xz = mat2(cos(orbit), -sin(orbit), sin(orbit), cos(orbit)) * galaxy.xz;',
    '    float travel = smoothstep(vSeed * 0.14, 0.87 + vSeed * 0.13, spread);',
    '    float arrival = smoothstep(vSeed * 0.78, min(1.0, vSeed * 0.78 + 0.34), intro);',
    '    float azimuth = atan(position.z, position.x);',
    '    float spiralPhase = arrival * 3.14159265;',
    '    float spiralAngle = azimuth + (1.0 - arrival) * 10.0531 + time * 0.28 * (1.0 - arrival);',
    '    float targetRadius = length(position.xz);',
    '    float spiralRadius = targetRadius + (1.0 - arrival) * (1.35 + vSeed * 0.75);',
    '    vec3 spiral = vec3(cos(spiralAngle) * spiralRadius, position.y + (1.0 - arrival) * 0.48 + sin(spiralPhase) * 0.34, sin(spiralAngle) * spiralRadius);',
    '    vec3 formed = mix(spiral, position, smoothstep(0.0, 1.0, arrival));',
    '    vBuildFade = arrival;',
    '    vec3 point = mix(formed, galaxy, travel);',
    '    point.x += sin(phase * 0.48) * (0.10 + travel * 0.55);',
    '    point.y += cos(phase * 0.49) * (0.14 + travel * 0.62);',
    '    vTilt = sin(phase * 0.27) * (0.18 + 0.58 * travel);',
    '    vWave = pow(max(0.0, sin(position.y * 0.55 - time * 3.1)), 5.0) * (1.0 - travel);',
    '    vec4 eye = modelViewMatrix * vec4(point, 1.0);',
    '    gl_PointSize = clamp(viewport * aTraits.x * (0.74 + 0.26 * arrival + 0.46 * travel) / max(-eye.z, 1.0), 1.0, 120.0);',
    '    gl_Position = projectionMatrix * eye;',
    '}',
].join('\n');

const particleFragment = [
    'uniform sampler2D emblem;',
    'uniform float treeOpacity;',
    'varying float vTwinkle, vSeed, vRibbon, vTilt, vWave, vBuildFade;',
    'void main() {',
    '    vec2 point = gl_PointCoord - 0.5;',
    '#ifdef USE_EMBLEM',
    '    point = mat2(cos(vTilt), -sin(vTilt), sin(vTilt), cos(vTilt)) * point;',
    '    vec2 uv = point * vec2(1.03, -2.46) + 0.5;',
    '    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) discard;',
    '    vec4 badge = texture2D(emblem, uv);',
    '    gl_FragColor = vec4(badge.rgb * (0.70 + vTwinkle * 0.48 + vWave * 0.25), badge.a * 0.83 * treeOpacity * vBuildFade);',
    '#else',
    '    float radius = length(point) * 2.0;',
    '    float core = exp(-radius * radius * 14.0);',
    '    float glow = exp(-radius * radius * 3.8) * (1.0 - smoothstep(0.67, 1.0, radius));',
    '    vec3 blue = mix(vec3(0.06, 0.24, 0.94), vec3(0.12, 0.74, 1.0), vSeed);',
    '    blue = mix(blue, vec3(0.90, 0.83, 0.54), step(0.94, vSeed) * 0.72);',
    '    gl_FragColor = vec4(blue * (0.72 + core * 1.7 + vWave * 0.92),',
    '                        (core * 0.7 + glow * 0.47) * (vTwinkle + vRibbon * 0.22) * treeOpacity * vBuildFade);',
    '#endif',
    '}',
].join('\n');

function createEnvelopeParticles() {
    envelopeGroup = new THREE.Group();
    envelopeGroup.position.set(0, 1.3, 2.2);
    envelopeGroup.renderOrder = 6;

    const body = [];
    const flap = [];
    const addLine = (target, from, to, count, jitter = 0.06) => {
        for (let i = 0; i < count; i++) {
            const t = i / Math.max(1, count - 1);
            target.push(
                from[0] + (to[0] - from[0]) * t + THREE.MathUtils.randFloatSpread(jitter),
                from[1] + (to[1] - from[1]) * t + THREE.MathUtils.randFloatSpread(jitter),
                THREE.MathUtils.randFloatSpread(0.16)
            );
        }
    };

    const left = -7.0;
    const right = 7.0;
    const bottom = -3.8;
    const top = 3.8;
    addLine(body, [left, bottom], [right, bottom], 180);
    addLine(body, [right, bottom], [right, top], 180);
    addLine(body, [right, top], [left, top], 180);
    addLine(body, [left, top], [left, bottom], 180);
    addLine(body, [left, top], [0, -0.15], 220);
    addLine(body, [right, top], [0, -0.15], 220);
    addLine(body, [left, bottom], [0, -0.15], 170);
    addLine(body, [right, bottom], [0, -0.15], 170);

    // The flap starts closed. It lifts away from the envelope when the intro reaches its opening beat.
    addLine(flap, [left, top], [0, -0.15], 230);
    addLine(flap, [right, top], [0, -0.15], 230);

    envelopeGroup.add(makeEnvelopePoints(body, 0x5cbcff, 1.0));
    envelopeFlap = makeEnvelopePoints(flap, 0x9edcff, 1.15);
    envelopeGroup.add(envelopeFlap);
    mainGroup.add(envelopeGroup);
}

function makeEnvelopePoints(values, color, opacity) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
    const material = new THREE.PointsMaterial({
        color,
        size: 0.18,
        map: makeDotTexture(),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
}

function makeDotTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'white');
    gradient.addColorStop(0.34, 'rgba(255,255,255,.92)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(canvas);
}

function createFloor() {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({
        uniforms,
        vertexShader: [
            'varying vec2 vUv;',
            'void main() {',
            '    vUv = uv;',
            '    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
            '}',
        ].join('\n'),
        fragmentShader: [
            'uniform float time, spread, shock, treeOpacity;',
            'varying vec2 vUv;',
            'void main() {',
            '    vec2 p = (vUv - 0.5) * 2.0;',
            '    float r = length(p);',
            '    float a = atan(p.y, p.x);',
            '    float arc = 0.20 + 0.80 * pow(0.5 + 0.5 * cos(a * 4.0 - time * 2.1), 3.0);',
            '    float outer = exp(-abs(r - 0.35) * 348.0) * arc;',
            '    float inner = exp(-abs(r - 0.27) * 310.0) * (1.2 - arc);',
            '    float haze = exp(-r * r * 20.0) * 0.23;',
            '    float pulse = exp(-abs(r - mix(0.16, 0.93, shock)) * 112.0) * pow(1.0 - shock, 1.7);',
            '    float light = (outer * 0.82 + inner * 0.64 + haze) * (1.0 - spread * 0.53) + pulse;',
            '    gl_FragColor = vec4(0.27, 0.72, 1.38, light * treeOpacity);',
            '}',
        ].join('\n'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -CONFIG.particles.treeHeight / 2 - 0.45;
    mainGroup.add(floor);
}

export function startIntro() {
    introStarted = true;
    document.body.dataset.introStage = 'tree';
}

export function isIntroStarted() {
    return introStarted;
}

export function advanceIntro(dt) {
    if (introDone) return null;
    if (!introStarted) return 'TREE';
    introAge += dt;
    if (introAge < 7.0) return 'TREE';
    if (introAge < 10.5) return 'SCATTER';
    introDone = true;
    return 'SCATTER';
}

export function updateTree(dt, mode) {
    if (!crest) return;

    const buildProgress = introStarted ? THREE.MathUtils.smoothstep(introAge, 0.15, 4.2) : 0;
    const reveal = introStarted ? THREE.MathUtils.smoothstep(introAge, 0.2, 4.2) : 0;
    uniforms.intro.value = buildProgress;
    for (const material of particleMaterials) material.opacity = reveal;
    const introSpread = introAge < 7.0
        ? 0
        : THREE.MathUtils.smoothstep(introAge, 7.0, 10.5);
    const effectiveSpread = introDone ? (mode === 'TREE' ? 0 : 1) : introSpread;

    if (envelopeGroup) {
        const envelopeVisible = introStarted ? 1 - THREE.MathUtils.smoothstep(introAge, 0.0, 1.15) : 1;
        envelopeGroup.visible = envelopeVisible > 0.01;
        envelopeGroup.rotation.y = 0;
        envelopeGroup.rotation.z = 0;
        envelopeGroup.scale.setScalar(0.88 * (0.96 + 0.04 * envelopeVisible));
        envelopeGroup.traverse((child) => {
            if (child.material) child.material.opacity = envelopeVisible;
        });
    }

    const stage = introDone
        ? 'blessing'
        : !introStarted
        ? 'idle'
        : introAge < 2.8
            ? 'tree'
            : introAge < 4.4
                ? 'text'
                : introAge < 6.2
                    ? 'portrait'
                    : 'shown';
    document.body.dataset.introStage = stage;
    setPortraitProgress(stage === 'portrait'
        ? THREE.MathUtils.smoothstep(introAge, 4.4, 6.2)
        : stage === 'shown' || stage === 'blessing' ? 1 : 0);

    if (mode !== previousMode) {
        shockAge = 0;
        previousMode = mode;
    }
    shockAge += dt;
    uniforms.time.value += dt;
    uniforms.spread.value = THREE.MathUtils.lerp(uniforms.spread.value, effectiveSpread, damp(effectiveSpread ? 1.35 : 2.8, dt));
    uniforms.shock.value = Math.min(1, shockAge / 1.38);
    uniforms.viewport.value = renderer.getDrawingBufferSize(renderSize).y * 1.30;
    for (const material of particleMaterials) {
        material.uniforms.time.value = uniforms.time.value;
        material.uniforms.spread.value = uniforms.spread.value;
        material.uniforms.shock.value = uniforms.shock.value;
        material.uniforms.viewport.value = uniforms.viewport.value;
        material.uniforms.treeOpacity.value = reveal;
    }

    const visibility = 1 - THREE.MathUtils.smoothstep(uniforms.spread.value, 0.08, 0.64);
    const width = 8.1 * (0.65 + visibility * 0.35);
    crest.scale.set(width, width * 155 / 370, 1);
    crest.position.set(0, CONFIG.particles.treeHeight / 2 + 0.82 + 0.22 * Math.sin(uniforms.time.value * 2.1), 0);
    crest.material.opacity = visibility * reveal;
    crest.visible = crest.material.opacity > 0.01;
}
