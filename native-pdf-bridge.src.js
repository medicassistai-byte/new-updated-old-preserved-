import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { Printer } from "@capgo/capacitor-printer";

(function installMediAssistNativePDF() {
  const cap = window.Capacitor;
  const isNative = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
  if (!isNative) return;

  const safeFilename = (name) =>
    String(name || "MediAssist.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");

  window.MediAssistNativePDF = {
    async save(dataUri, filename) {
      const raw = String(dataUri || "");
      const comma = raw.indexOf(",");
      const base64 = comma >= 0 ? raw.slice(comma + 1) : raw;
      if (!base64) throw new Error("The PDF could not be prepared.");

      const saved = await Filesystem.writeFile({
        path: "MediAssist/" + safeFilename(filename),
        data: base64,
        directory: Directory.Cache,
        recursive: true
      });

      await Share.share({
        title: "MediAssist PDF",
        text: "Choose Save to device, Drive, or another destination.",
        files: [saved.uri],
        dialogTitle: "Save or share PDF"
      });
      return saved;
    },

    async printCurrentPage(name) {
      return Printer.printWebView({ name: name || "MediAssist Prescription" });
    }
  };

  // The existing prescription screen calls window.print(). Route that action
  // through the native print service inside Capacitor rather than the WebView.
  const nativePrint = () => window.MediAssistNativePDF.printCurrentPage("MediAssist Prescription");
  window.print = nativePrint;
})();
