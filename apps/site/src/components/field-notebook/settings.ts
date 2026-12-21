export const original = {
  pages: 5, curl: 1, speed: 1, tilt: 30, paper: "lines",
  colors: {
    "inchiostro": "#22305c",
    "tavolo": "#22433b",
    "tavolo-riga": "#e2f0e417",
    "cartone": "#b98d5c",
    "cartone-scuro": "#8f6a42",
    "carta": "#f7f2e7",
    "carta-retro": "#efe8d9",
    "riga": "#5c80aa52",
    "margine-rosso": "#d6685c80",
    "matita-rossa": "#d0483b",
    "giallo": "#f6d455",
    "rosa": "#f4a3b4",
    "stoffa": "#b5552f",
    "metallo": "#c3c9d1",
    "metallo-scuro": "#3a3f47",
    "testo": "#eef1e8",
    "testo-tenue": "#eef1e899",
  },
  text: {
    studio: "Day Miyoshi", series: "field notes", eraser: "DM",
    owner: "Day Miyoshi", subtitle: "螺旋笔记本",
    message: "这是交接预览用的示例。",
    scroll: "Scroll to leaf through the notebook", swipe: "Swipe up to leaf through the notebook",
  },
  sketches: [
    { name: "示例页 1", lines: ["示例页","","","","","",""] },
    { name: "示例页 2", lines: ["示例页","","","","",""] },
    { name: "示例页 3", lines: ["示例页","","","","",""] },
    { name: "示例页 4", lines: ["示例页","","","","","","",""] },
    { name: "示例页 5", lines: ["示例页","","","","","","","","",""] },
  ],
};

export type NotebookSettings = typeof original;
