import { CONFIG } from './config.js';
import { PORTRAIT_COLUMNS, PORTRAIT_INK, PORTRAIT_ROWS } from './sun-quan.js';

const backdrop = document.getElementById('backdrop');
const portraitBackdrop = document.getElementById('portrait-backdrop');
const inkByGlyph = new Map();
for (const [index, glyphs] of PORTRAIT_INK.entries()) {
    const opacity = 0.23 + index / (PORTRAIT_INK.length - 1) * 0.77;
    for (const glyph of glyphs) inkByGlyph.set(glyph, opacity);
}

export function initBackdrop() {
    window.addEventListener('resize', renderBackdrop);
    renderBackdrop();
}

export function setPortraitProgress(progress) {
    portraitBackdrop.style.opacity = String(Math.max(0, Math.min(1, progress)));
}

function renderBackdrop() {
    const scale = Math.min(window.devicePixelRatio, 1.5, 1800 / window.innerWidth);
    const width = Math.round(window.innerWidth * scale);
    const height = Math.round(window.innerHeight * scale);
    backdrop.width = width;
    backdrop.height = height;
    portraitBackdrop.width = width;
    portraitBackdrop.height = height;

    const ctx = backdrop.getContext('2d');
    const night = ctx.createRadialGradient(
        width * 0.50, height * 0.57, 0, width * 0.50, height * 0.57,
        Math.max(width, height) * 0.67
    );
    night.addColorStop(0, '#132747');
    night.addColorStop(0.55, '#090f22');
    night.addColorStop(1, '#04060e');
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, width, height);

    const portraitContext = portraitBackdrop.getContext('2d');
    portraitContext.clearRect(0, 0, width, height);
    drawPortrait(portraitContext, width, height);
}

function drawPortrait(ctx, width, height) {
    const narrow = width / height < 0.85;
    const portraitHeight = narrow ? height * 0.68 : Math.min(height * 0.74, width * 0.64);
    const rowHeight = portraitHeight / PORTRAIT_ROWS.length;
    const columnWidth = rowHeight * 0.64;
    const portraitWidth = PORTRAIT_COLUMNS * columnWidth;
    const faceLeft = width * (narrow ? 0.74 : 0.78) - portraitWidth * 0.46;
    const left = narrow ? faceLeft : Math.min(faceLeft, width * 1.08 - portraitWidth);
    const top = height * 0.18;
    const opacity = narrow ? CONFIG.portrait.mobileOpacity : CONFIG.portrait.desktopOpacity;

    ctx.fillStyle = CONFIG.portrait.color;
    ctx.font = `600 ${rowHeight * 0.98}px ui-monospace, Menlo, monospace`;
    ctx.textBaseline = 'middle';

    for (const [rowIndex, row] of PORTRAIT_ROWS.entries()) {
        const y = top + (rowIndex + 0.5) * rowHeight;
        for (let column = 0; column < row.length; column++) {
            const glyph = row[column];
            if (glyph === ' ') continue;
            const edgeFade = Math.min(1, column / (PORTRAIT_COLUMNS * 0.28));
            ctx.globalAlpha = opacity * inkByGlyph.get(glyph) * edgeFade;
            ctx.fillText(glyph, left + column * columnWidth, y);
        }
    }

    ctx.globalAlpha = 1;
}
