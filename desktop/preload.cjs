const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("plmDesktop", {
  isMac: process.platform === "darwin",
  platform: process.platform,
  version: "1.0.0",
});
