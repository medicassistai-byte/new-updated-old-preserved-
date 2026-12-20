import { registerPlugin } from "@capacitor/core";

const Filesystem = registerPlugin("Filesystem");
const Share = registerPlugin("Share");

window.MediAssistNativePDF = {
  async save(dataUri, filename) {
    const base64 = String(dataUri).split(",")[1];
    if (!base64) throw new Error("The PDF data could not be prepared.");
    const saved = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: "DOCUMENTS",
      recursive: true
    });
    await Share.share({
      title: "MediAssist PDF",
      text: "PDF exported from MediAssist",
      url: saved.uri,
      dialogTitle: "Save or share PDF"
    });
    return saved;
  }
};
