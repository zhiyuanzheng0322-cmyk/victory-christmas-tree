/**
 * 入口：按顺序搭好场景，先跑起渲染循环，再去后台加载手势模型。
 */
import { initBackdrop } from './backdrop.js';
import { CONFIG, STATE, applyQuality } from './config.js';
import { initScene, composer, controls, mainGroup, clock } from './scene.js';
import { createTree, updateTree, advanceIntro, isIntroStarted } from './tree.js?v=victory-20';
import { createSnow, updateSnow } from './snow.js';
import { initPhotos, loadInitialPhotos, pickRandomPhoto } from './photos.js';
import { updateParticles } from './particle.js';
import { initUI, hideLoader, setPhotoAvailable, syncModeButtons } from './ui.js';
import { initDemo, updateDemo } from './demo.js';

export async function boot() {
    const tier = applyQuality();
    console.info(
        `[tree] 画质档位：${tier}（徽记 ${CONFIG.particles.count} / 星尘 ${CONFIG.particles.sparkCount} / 雪花 ${CONFIG.particles.snowCount}）` +
        ' · 可用 ?quality=high|medium|low 强制指定'
    );

    // 要在 initUI 之前确定，否则首次引导会盖在演示画面上
    initDemo(pickRandomPhoto);

    initBackdrop();
    initScene();
    await createTree();
    createSnow();
    initPhotos();
    initUI();

    // 关键：先让画面动起来再做别的。
    // 旧版本要 await 完 MediaPipe 才调 animate()，模型下载失败就是一片永久黑屏。
    animate();
    hideLoader();

    loadInitialPhotos().then((count) => { if (count) setPhotoAvailable(true); });
}

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.1); // 切回标签页时 dt 会很大，钳一下防止粒子瞬移

    updateDemo(dt, pickRandomPhoto);
    const introMode = advanceIntro(dt);
    if (introMode) {
        STATE.mode = introMode;
        syncModeButtons();
    }
    updateRotation(dt);

    // 必须在 updateParticles 之前刷新：FOCUS 模式要把世界坐标换算回 mainGroup
    // 的局部坐标，而 matrixWorld 默认要等到 render() 才更新 —— 那样用的就是上一帧
    // 的朝向，被选中的照片在树旋转时会跟着飘而不是钉在镜头前。
    mainGroup.updateMatrixWorld(true);

    updateParticles(dt, STATE.mode, STATE.focusTarget);
    updateSnow(dt);
    updateTree(dt, STATE.mode);

    controls.update();
    composer.render();
}

/** 手势散开时由手的位置驱动旋转，否则缓慢自转。 */
function updateRotation(dt) {
    if (!isIntroStarted()) {
        STATE.rotation.x = 0;
        STATE.rotation.y = 0;
        mainGroup.rotation.x = 0;
        mainGroup.rotation.y = 0;
        return;
    }

    if (STATE.mode === 'SCATTER' && STATE.hand.detected) {
        const targetY = STATE.hand.x * Math.PI * 0.9;
        const targetX = STATE.hand.y * Math.PI * 0.25;
        STATE.rotation.y += (targetY - STATE.rotation.y) * 3.0 * dt;
        STATE.rotation.x += (targetX - STATE.rotation.x) * 3.0 * dt;
    } else if (!STATE.userControllingCamera) {
        const spin = STATE.mode === 'TREE' ? 0.18 : 0.1;
        STATE.rotation.y += spin * dt;
        if (STATE.mode === 'TREE') {
            STATE.rotation.x += (0 - STATE.rotation.x) * 2.0 * dt;
        }
    }

    mainGroup.rotation.y = STATE.rotation.y;
    mainGroup.rotation.x = STATE.rotation.x;
}
