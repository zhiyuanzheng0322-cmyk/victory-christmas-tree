/**
 * 把当前画面导出成一张可以直接发出去的图片。
 *
 * 用户把自己的照片挂上树之后，最自然的下一步就是截图分享 —— 与其让他们
 * 用系统截图拍到一堆按钮，不如直接给一张干净的、带标题的成品图。
 */
import { composer, renderer } from './scene.js';

const WATERMARK = 'github.com/Timo8848/gesture-Christmas_tree-3d_with_photo';

/**
 * @returns {Promise<boolean>} 是否成功触发保存
 */
export async function saveImage(title, greeting) {
    const gl = renderer.domElement;
    const backdrop = document.getElementById('backdrop');
    await document.fonts.ready;

    // WebGL 默认会在合成后清空绘制缓冲，所以必须在同一个任务里先重绘再取像素
    composer.render();

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(backdrop, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(gl, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    drawTitle(ctx, canvas.width, canvas.height, title, greeting);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;

    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `christmas-tree-${stamp}.png`;

    // 不能用 `'download' in link` 做特性检测 —— 这个属性在所有浏览器上都存在，
    // 包括那些会直接忽略它的 iOS Safari，所以分支永远走不到 else。
    // 只能认平台：iOS 上直接开新标签，让用户长按保存。
    const opened = isIOS() ? window.open(url, '_blank') : clickDownload(url, filename);

    // 给浏览器一点时间读完 blob 再释放
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    // 弹窗被拦截时如实返回 false，不然界面会显示「已保存」但其实什么也没发生
    return Boolean(opened);
}

function clickDownload(url, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    return true;
}

function isIOS() {
    // iPadOS 13 起 userAgent 伪装成 Mac，得靠触摸点数量再确认一次
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function drawTitle(ctx, width, height, title, greeting) {
    const scale = width / document.documentElement.clientWidth;
    const heading = document.querySelector('h1');
    const titleStyle = getComputedStyle(heading);
    const greetingStyle = getComputedStyle(document.getElementById('greeting-text'));
    const titleSize = parseFloat(titleStyle.fontSize) * scale;
    const top = Math.round(heading.getBoundingClientRect().top * scale);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.shadowColor = '#080f17';
    ctx.shadowBlur = 14 * scale;
    ctx.font = `400 ${titleSize}px ${titleStyle.fontFamily}`;
    ctx.fillStyle = titleStyle.color;
    ctx.fillText(title, width / 2, top, width * .88);

    ctx.font = `${parseFloat(greetingStyle.fontSize) * scale}px ${greetingStyle.fontFamily}`;
    ctx.fillStyle = greetingStyle.color;
    ctx.fillText(greeting, width / 2, top + titleSize + 12 * scale, width * .88);

    ctx.shadowBlur = 0;
    ctx.font = `${Math.max(8, 9 * scale)}px system-ui, sans-serif`;
    ctx.fillStyle = '#96b2d5';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(WATERMARK, width - 12 * scale, height - 10 * scale, width * .9);
}
