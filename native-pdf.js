import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { jsPDF } from "jspdf";
import { applyPlugin } from "jspdf-autotable";
import html2canvas from "html2canvas";

// Keep the existing report-export API compatible with app.js.
applyPlugin(jsPDF);
window.jspdf = { jsPDF };

function isNative() {
  return !!(window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === "function" &&
    window.Capacitor.isNativePlatform());
}

async function saveDataUri(dataUri, filename) {
  const base64 = String(dataUri).slice(String(dataUri).indexOf(",") + 1);
  const saved = await Filesystem.writeFile({
    path: "MediAssist/" + String(filename).replace(/[\\/:*?"<>|]/g, "-"),
    data: base64,
    directory: Directory.Cache,
    recursive: true
  });
  await Share.share({
    title: "MediAssist PDF",
    text: filename,
    url: saved.uri,
    dialogTitle: "Save or share PDF"
  });
  return saved;
}

window.MediAssistNativePDF = {
  async save(dataUri, filename) {
    if (!isNative()) throw new Error("Native PDF saving is only available inside the Android app.");
    return saveDataUri(dataUri, filename);
  },

  async downloadPrescription(sheets, filename) {
    const pages = (Array.isArray(sheets) ? sheets : [sheets]).filter(Boolean);
    if (!pages.length) throw new Error("There is no prescription preview to export.");

    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    for (let i = 0; i < pages.length; i++) {
      const sheet = pages[i];
      const oldTransform = sheet.style.transform;
      const oldMarginTop = sheet.style.marginTop;
      // Capture at the sheet's native 794×1123 CSS-pixel size, not its tiny preview scale.
      sheet.style.transform = "none";
      sheet.style.marginTop = "0";
      try {
        const canvas = await html2canvas(sheet, {
          backgroundColor: "#ffffff",
          scale: Math.min(3, Math.max(2, window.devicePixelRatio || 2)),
          useCORS: true,
          allowTaint: false,
          logging: false,
          width: 794,
          height: 1123,
          windowWidth: 794
        });
        const image = canvas.toDataURL("image/jpeg", 0.96);
        if (i > 0) pdf.addPage("a4", "portrait");
        pdf.addImage(image, "JPEG", 0, 0, 210, 297, undefined, "FAST");
      } finally {
        sheet.style.transform = oldTransform;
        sheet.style.marginTop = oldMarginTop;
      }
    }

    if (isNative()) {
      await saveDataUri(pdf.output("datauristring"), filename);
      return { native: true, pages: pages.length };
    }
    pdf.save(filename);
    return { native: false, pages: pages.length };
  }
};
