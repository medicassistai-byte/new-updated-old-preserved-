import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { Printer } from "@capgo/capacitor-printer";

window.MediAssistNativePDF = {
  async save(dataUri, filename) {
    const base64 = String(dataUri || "").split(",")[1];
    if (!base64) throw new Error("The PDF data could not be prepared.");

    // Android 11+ restricts Documents to app-owned files. Cache is shareable
    // through Android's FileProvider and lets the user choose Downloads/Drive.
    const safeName = String(filename || "MediAssist.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");
    const saved = await Filesystem.writeFile({
      path: "MediAssist/" + safeName,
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
    return Printer.printWebView({ name: name || "MediAssist" });
  }
};
