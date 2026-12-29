import html2canvas from 'html2canvas';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { CERTIFICATE_HEIGHT, CERTIFICATE_WIDTH } from '../components/certificate/CertificateTemplate';

const FONT_LOAD_SPECS = [
  "700 56px 'Playfair Display'",
  "400 56px 'Great Vibes'",
  "700 24px 'Cinzel'",
  "600 17px 'Plus Jakarta Sans'",
  "600 10px 'JetBrains Mono'",
];

async function ensureFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.race([
      Promise.allSettled(FONT_LOAD_SPECS.map((spec) => document.fonts.load(spec))),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
    await document.fonts.ready;
  } catch {
    // Proceed cleanly even if custom font network request is offline
  }
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  if (!url || url.startsWith('data:')) return url || null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 4500);
  try {
    const res = await fetch(url, {
      mode: url.startsWith('http') ? 'cors' : 'same-origin',
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function inlineImagesInClone(root: HTMLElement): Promise<void> {
  const htmlImgs = Array.from(root.querySelectorAll('img'));
  const svgImgs = Array.from(root.querySelectorAll('image'));

  await Promise.all([
    ...htmlImgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:')) return;
      const dataUrl = await fetchImageAsDataUrl(src);
      if (dataUrl) {
        img.removeAttribute('crossorigin');
        img.setAttribute('src', dataUrl);
      }
    }),
    ...svgImgs.map(async (svgImg) => {
      const href = svgImg.getAttribute('href') || svgImg.getAttribute('xlink:href') || '';
      if (!href || href.startsWith('data:')) return;
      const dataUrl = await fetchImageAsDataUrl(href);
      if (dataUrl) {
        svgImg.setAttribute('href', dataUrl);
        if (svgImg.hasAttribute('xlink:href')) {
          svgImg.setAttribute('xlink:href', dataUrl);
        }
      }
    }),
  ]);
}

async function waitForImages(root: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    images.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 2500);
        });
      }
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // Ignore decode error on already-decoded or fallback images
        }
      }
    })
  );
}

function saveDataUrlToA4Pdf(imgData: string, filename: string): void {
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pdfWidth = pdf.internal.pageSize.getWidth(); // 297 mm
  const pdfHeight = pdf.internal.pageSize.getHeight(); // 210 mm

  pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
  pdf.save(filename);
}

async function prepareUnscaledClone(element: HTMLElement, suffix: string): Promise<{
  sandbox: HTMLDivElement;
  clone: HTMLElement;
}> {
  await ensureFontsReady();
  await waitForImages(element);

  const sandbox = document.createElement('div');
  sandbox.setAttribute('aria-hidden', 'true');
  sandbox.style.position = 'fixed';
  sandbox.style.left = '-10000px';
  sandbox.style.top = '0';
  sandbox.style.width = `${CERTIFICATE_WIDTH}px`;
  sandbox.style.height = `${CERTIFICATE_HEIGHT}px`;
  sandbox.style.overflow = 'hidden';
  sandbox.style.backgroundColor = '#FFFFFF';
  sandbox.style.zIndex = '-1';
  sandbox.style.pointerEvents = 'none';

  const clone = element.cloneNode(true) as HTMLElement;
  clone.style.transform = 'none';
  clone.style.width = `${CERTIFICATE_WIDTH}px`;
  clone.style.height = `${CERTIFICATE_HEIGHT}px`;
  clone.style.margin = '0';
  clone.style.boxShadow = 'none';
  clone.id = `${element.id}-${suffix}`;

  await inlineImagesInClone(clone);

  sandbox.appendChild(clone);
  document.body.appendChild(sandbox);

  await waitForImages(clone);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  return { sandbox, clone };
}

/**
 * Exports the fixed 1123×794 A4 Landscape certificate element to a high-DPI
 * single-page landscape A4 PDF (297mm × 210mm) using html2canvas + jsPDF.
 */
export async function downloadCertificatePdf(
  elementId: string,
  filename = 'CraftoLearn-Certificate.pdf'
): Promise<boolean> {
  const element =
    document.getElementById(elementId) || document.getElementById('certificate-canvas');
  if (!element) {
    console.error(`Certificate element "${elementId}" not found.`);
    window.print();
    return false;
  }

  let sandbox: HTMLDivElement | null = null;

  try {
    const prepared = await prepareUnscaledClone(element, 'export-clone');
    sandbox = prepared.sandbox;

    const canvas = await html2canvas(prepared.clone, {
      scale: 2.5,
      width: CERTIFICATE_WIDTH,
      height: CERTIFICATE_HEIGHT,
      windowWidth: CERTIFICATE_WIDTH,
      windowHeight: CERTIFICATE_HEIGHT,
      backgroundColor: '#FFFFFF',
      useCORS: true,
      allowTaint: false,
      logging: false,
      imageTimeout: 8000,
    });

    const imgData = canvas.toDataURL('image/png', 1.0);
    saveDataUrlToA4Pdf(imgData, filename);
    return true;
  } catch (primaryError) {
    console.warn('html2canvas PDF export failed, attempting PNG fallback:', primaryError);

    try {
      const target = (sandbox?.firstElementChild as HTMLElement | null) || element;
      const fallbackData = await toPng(target, {
        quality: 0.98,
        pixelRatio: 2.5,
        width: CERTIFICATE_WIDTH,
        height: CERTIFICATE_HEIGHT,
        backgroundColor: '#FFFFFF',
        cacheBust: true,
        skipAutoScale: true,
      });
      saveDataUrlToA4Pdf(fallbackData, filename);
      return true;
    } catch (fallbackError) {
      console.error('Error generating certificate PDF, opening print dialog:', fallbackError);
      window.print();
      return false;
    }
  } finally {
    if (sandbox && sandbox.parentNode) {
      sandbox.parentNode.removeChild(sandbox);
    }
  }
}

/**
 * Exports the fixed 1123×794 A4 Landscape certificate element as a crisp PNG image.
 */
export async function downloadCertificatePng(
  elementId: string,
  filename = 'CraftoLearn-Certificate.png'
): Promise<boolean> {
  const element =
    document.getElementById(elementId) || document.getElementById('certificate-canvas');
  if (!element) return false;

  let sandbox: HTMLDivElement | null = null;
  try {
    const prepared = await prepareUnscaledClone(element, 'png-clone');
    sandbox = prepared.sandbox;

    let dataUrl = '';
    try {
      const canvas = await html2canvas(prepared.clone, {
        scale: 2.5,
        width: CERTIFICATE_WIDTH,
        height: CERTIFICATE_HEIGHT,
        windowWidth: CERTIFICATE_WIDTH,
        windowHeight: CERTIFICATE_HEIGHT,
        backgroundColor: '#FFFFFF',
        useCORS: true,
        allowTaint: false,
        logging: false,
        imageTimeout: 8000,
      });
      dataUrl = canvas.toDataURL('image/png', 1.0);
    } catch {
      dataUrl = await toPng(prepared.clone, {
        quality: 0.98,
        pixelRatio: 2.5,
        width: CERTIFICATE_WIDTH,
        height: CERTIFICATE_HEIGHT,
        backgroundColor: '#FFFFFF',
        cacheBust: true,
        skipAutoScale: true,
      });
    }

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch (err) {
    console.error('Error exporting certificate PNG:', err);
    return false;
  } finally {
    if (sandbox && sandbox.parentNode) {
      sandbox.parentNode.removeChild(sandbox);
    }
  }
}
