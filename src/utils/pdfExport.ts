import html2canvas from 'html2canvas';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { CERTIFICATE_HEIGHT, CERTIFICATE_WIDTH } from '../components/certificate/CertificateTemplate';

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
          // Ignore decode error on cross-origin or already-decoded data URLs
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

/**
 * Exports the fixed 1123x794 A4 Landscape certificate element to a high-DPI
 * single-page landscape A4 PDF using html2canvas + jsPDF.
 * Always waits for document.fonts.ready and clones the element unscaled off-screen
 * so mobile preview scaling never clips or shrinks the downloaded PDF.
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
    // 1. Wait for web fonts (Cinzel, Playfair Display, Plus Jakarta Sans, JetBrains Mono)
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }

    // 2. Wait for QR code and optional signature images to decode
    await waitForImages(element);

    // 3. Create unscaled off-screen 1123x794 clone so responsive transform never affects capture
    sandbox = document.createElement('div');
    sandbox.setAttribute('aria-hidden', 'true');
    sandbox.style.position = 'fixed';
    sandbox.style.left = '-10000px';
    sandbox.style.top = '0';
    sandbox.style.width = `${CERTIFICATE_WIDTH}px`;
    sandbox.style.height = `${CERTIFICATE_HEIGHT}px`;
    sandbox.style.overflow = 'hidden';
    sandbox.style.backgroundColor = '#FFFDF7';
    sandbox.style.zIndex = '-1';
    sandbox.style.pointerEvents = 'none';

    const clone = element.cloneNode(true) as HTMLElement;
    clone.style.transform = 'none';
    clone.style.width = `${CERTIFICATE_WIDTH}px`;
    clone.style.height = `${CERTIFICATE_HEIGHT}px`;
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.id = `${element.id}-export-clone`;

    sandbox.appendChild(clone);
    document.body.appendChild(sandbox);

    await waitForImages(clone);
    // Allow one layout frame so fonts and SVGs settle in the clone
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    // 4. Primary export via html2canvas (2.5x scale => ~2807x1985px crisp A4 landscape)
    const canvas = await html2canvas(clone, {
      scale: 2.5,
      width: CERTIFICATE_WIDTH,
      height: CERTIFICATE_HEIGHT,
      windowWidth: CERTIFICATE_WIDTH,
      windowHeight: CERTIFICATE_HEIGHT,
      backgroundColor: '#FFFDF7',
      useCORS: true,
      allowTaint: false,
      logging: false,
      imageTimeout: 8000,
    });

    const imgData = canvas.toDataURL('image/png', 1.0);
    saveDataUrlToA4Pdf(imgData, filename);
    return true;
  } catch (primaryError) {
    console.warn('html2canvas PDF export failed, attempting browser-native PNG fallback:', primaryError);

    try {
      const target = sandbox?.firstElementChild as HTMLElement | null;
      const fallbackData = await toPng(target || element, {
        quality: 0.98,
        pixelRatio: 2.5,
        width: CERTIFICATE_WIDTH,
        height: CERTIFICATE_HEIGHT,
        backgroundColor: '#FFFDF7',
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
 * Exports the fixed 1123x794 A4 Landscape certificate element as a crisp PNG image.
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
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }
    await waitForImages(element);

    sandbox = document.createElement('div');
    sandbox.setAttribute('aria-hidden', 'true');
    sandbox.style.position = 'fixed';
    sandbox.style.left = '-10000px';
    sandbox.style.top = '0';
    sandbox.style.width = `${CERTIFICATE_WIDTH}px`;
    sandbox.style.height = `${CERTIFICATE_HEIGHT}px`;
    sandbox.style.overflow = 'hidden';
    sandbox.style.backgroundColor = '#FFFDF7';
    sandbox.style.zIndex = '-1';
    sandbox.style.pointerEvents = 'none';

    const clone = element.cloneNode(true) as HTMLElement;
    clone.style.transform = 'none';
    clone.style.width = `${CERTIFICATE_WIDTH}px`;
    clone.style.height = `${CERTIFICATE_HEIGHT}px`;
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.id = `${element.id}-png-clone`;

    sandbox.appendChild(clone);
    document.body.appendChild(sandbox);

    await waitForImages(clone);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    let dataUrl = '';
    try {
      const canvas = await html2canvas(clone, {
        scale: 2.5,
        width: CERTIFICATE_WIDTH,
        height: CERTIFICATE_HEIGHT,
        windowWidth: CERTIFICATE_WIDTH,
        windowHeight: CERTIFICATE_HEIGHT,
        backgroundColor: '#FFFDF7',
        useCORS: true,
        allowTaint: false,
        logging: false,
        imageTimeout: 8000,
      });
      dataUrl = canvas.toDataURL('image/png', 1.0);
    } catch {
      dataUrl = await toPng(clone, {
        quality: 0.98,
        pixelRatio: 2.5,
        width: CERTIFICATE_WIDTH,
        height: CERTIFICATE_HEIGHT,
        backgroundColor: '#FFFDF7',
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
