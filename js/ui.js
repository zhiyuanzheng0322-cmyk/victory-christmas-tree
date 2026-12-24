import { STATE } from './config.js';
import { handleImageUpload, pickRandomPhoto } from './photos.js';
import { saveImage } from './capture.js';
import { isDemoMode } from './demo.js';
import { initGestures, stopGestures } from './gestures.js';
import { renderer } from './scene.js';
import { isIntroStarted, startIntro } from './tree.js?v=victory-20';

const GREETING_KEY = 'starlight-tree:greeting';

const greeting = document.getElementById('greeting-text');
const greetingDialog = document.getElementById('greeting-dialog');
const greetingInput = document.getElementById('greeting-input');
const cameraButton = document.getElementById('camera-btn');
const webcamWrapper = document.getElementById('webcam-wrapper');
const photoButton = document.getElementById('photo-btn');
const modeButtons = document.querySelectorAll('[data-mode]');
const status = document.getElementById('status-info');
const debug = document.getElementById('debug-info');
const notice = document.getElementById('notice');

let cameraOn = false;
let cameraRequest;
let noticeTimeout;

export function initUI() {
    const hint = document.getElementById('interaction-hint');
    const blessing = document.querySelector('.blessing-card');
    updateHint(hint);

    try {
        greeting.textContent = localStorage.getItem(GREETING_KEY) ?? greeting.textContent;
    } catch {
        // 当前浏览器禁止存储时仍可编辑本次会话。
    }
    document.getElementById('greeting-btn').addEventListener('click', () => {
        greetingDialog.returnValue = '';
        greetingInput.value = greeting.textContent;
        greetingDialog.showModal();
        greetingInput.select();
    });
    greetingDialog.addEventListener('close', () => {
        if (greetingDialog.returnValue !== 'save') return;
        greeting.textContent = greetingInput.value.trim();
        try {
            localStorage.setItem(GREETING_KEY, greeting.textContent);
        } catch {
            showNotice('祝福已更新，可保存图片留存');
        }
    });

    document.getElementById('save-btn').addEventListener('click', onSave);
    document.getElementById('file-input').addEventListener('change', onUpload);
    blessing.addEventListener('click', dismissBlessing);
    blessing.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            dismissBlessing();
        }
    });
    modeButtons.forEach((button) => {
        button.addEventListener('click', () => selectMode(button.dataset.mode));
    });
    cameraButton.addEventListener('click', toggleCamera);
    bindCanvasTap(renderer.domElement);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pagehide', resetCamera);
}

function dismissBlessing() {
    document.body.classList.add('blessing-dismissed');
}

function updateHint(hint = document.getElementById('interaction-hint')) {
    if (!isIntroStarted()) {
        hint.textContent = '点击信封开启 · 拖动旋转 · H 隐藏界面';
        return;
    }
    hint.textContent = matchMedia('(pointer: coarse)').matches
        ? '轻点爆散 · 滑动旋转 · 双指缩放'
        : '点击爆散 · 拖动旋转 · H 隐藏界面';
}

function bindCanvasTap(canvas) {
    let start;

    canvas.addEventListener('pointerdown', (event) => {
        start = event.isPrimary && event.button === 0
            ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() }
            : null;
    });
    canvas.addEventListener('pointermove', (event) => {
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) start = null;
    });
    canvas.addEventListener('pointercancel', () => { start = null; });
    canvas.addEventListener('pointerup', (event) => {
        if (start?.id === event.pointerId && performance.now() - start.time < 500 && !isDemoMode()) {
            if (!isIntroStarted()) {
                startIntro();
                updateHint();
            } else {
                selectMode(STATE.mode === 'TREE' ? 'SCATTER' : 'TREE');
            }
        }
        start = null;
    });
}

function selectMode(mode) {
    const focusTarget = mode === 'FOCUS' ? pickRandomPhoto(STATE.focusTarget) : null;
    if (mode === 'FOCUS' && !focusTarget) return;
    STATE.focusTarget = focusTarget;
    STATE.mode = mode;
    syncModeButtons();
}

export function syncModeButtons() {
    modeButtons.forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.mode === STATE.mode));
    });
}

export function setPhotoAvailable(available) {
    photoButton.disabled = !available;
}

async function onUpload(event) {
    const count = await handleImageUpload(event);
    if (count) setPhotoAvailable(true);
    syncModeButtons();
    showNotice(count ? `已挂上 ${count} 张照片` : '没有添加照片，请检查图片格式或数量');
}

async function toggleCamera() {
    if (cameraOn) {
        resetCamera();
        showNotice('手势已关闭');
        return;
    }

    cameraButton.disabled = true;
    cameraButton.textContent = '正在开启…';
    const request = new AbortController();
    cameraRequest = request;
    const enabled = await initGestures(request.signal);
    if (request.signal.aborted) return;
    cameraOn = enabled;
    webcamWrapper.hidden = !cameraOn;
    cameraButton.disabled = false;
    cameraButton.textContent = cameraOn ? '关闭手势' : '开启手势';
    cameraButton.setAttribute('aria-pressed', String(cameraOn));
    if (!cameraOn) showNotice(status.textContent);
}

function resetCamera() {
    cameraRequest?.abort();
    stopGestures();
    cameraOn = false;
    webcamWrapper.hidden = true;
    cameraButton.disabled = false;
    cameraButton.textContent = '开启手势';
    cameraButton.setAttribute('aria-pressed', 'false');
}

async function onSave(event) {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = '正在保存…';
    try {
        const ok = await saveImage(document.querySelector('h1').textContent, greeting.textContent);
        showNotice(ok ? '已生成圣诞贺卡' : '保存未完成，请允许浏览器打开图片');
    } catch (error) {
        console.error('[tree] 保存图片失败', error);
        showNotice('图片保存失败，请重试');
    } finally {
        button.disabled = false;
        button.textContent = '保存图片';
    }
}

function onKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing ||
        document.querySelector('dialog[open]') || isDemoMode()) return;

    switch (event.key.toLowerCase()) {
        case 'h':
            document.body.classList.toggle('ui-hidden-all');
            break;
        case 'd':
            document.body.classList.toggle('debug-visible');
            break;
        case ' ':
            if (event.target instanceof HTMLElement && event.target.closest('button, input, label, a')) break;
            event.preventDefault();
            if (!event.repeat) selectMode(STATE.mode === 'TREE' ? 'SCATTER' : 'TREE');
            break;
        case 't':
            selectMode('TREE');
            break;
        case 's':
            selectMode('SCATTER');
            break;
    }
}

function showNotice(text) {
    clearTimeout(noticeTimeout);
    notice.textContent = text;
    noticeTimeout = setTimeout(() => { notice.textContent = ''; }, 4200);
}

export function setStatus(text) {
    if (status.textContent !== text) status.textContent = text;
}

export function setDebug(text) {
    if (document.body.classList.contains('debug-visible')) debug.textContent = text;
}

export function hideLoader() {
    const loader = document.getElementById('loader');
    loader.style.opacity = '0';
    setTimeout(() => loader.remove(), 800);
}
