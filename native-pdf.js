import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

window.MediAssistNativePDF = {
  async save(dataUri, filename) {
    const base64 = String(dataUri).slice(String(dataUri).indexOf(",") + 1);
    const saved = await Filesystem.writeFile({
      path: "MediAssist/" + filename,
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
};