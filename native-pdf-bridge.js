(function () {
  function isNative() {
    return !!(window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform());
  }
  window.__maiPrintWebView = async function (jobName) {
    if (isNative()) {
      var cap = window.Capacitor;
      if (!window.MediAssistPrinter) {
        if (!cap || typeof cap.registerPlugin !== 'function') {
          throw new Error('MediAssist native print bridge is not loaded.');
        }
        window.MediAssistPrinter = cap.registerPlugin('Printer');
      }
      await window.MediAssistPrinter.printWebView({
        name: jobName || 'MediAssist Prescription'
      });
      return;
    }
    window.print();
  };
})();
