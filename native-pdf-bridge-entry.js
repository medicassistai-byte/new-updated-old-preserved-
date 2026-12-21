import { Printer } from '@capgo/capacitor-printer';

const isNative = () => Boolean(
  window.Capacitor &&
  typeof window.Capacitor.isNativePlatform === 'function' &&
  window.Capacitor.isNativePlatform()
);

window.MediAssistPrinter = Printer;
window.__maiPrintWebView = async function (jobName) {
  if (isNative()) {
    await Printer.printWebView({ name: jobName || 'MediAssist Prescription' });
    return;
  }
  window.print();
};
