// QA only. An actual MediaStream backed by an image on a canvas instead of a physical lens.
Object.defineProperty(navigator, "mediaDevices", {
  configurable: true,
  value: {
    async getUserMedia() {
      const image = new Image();
      image.src = "images/bottle.jpg";
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const stream = canvas.captureStream(4);
      const draw = () => canvas.getContext("2d").drawImage(image, 0, 0);
      const id = setInterval(() => {
        if (stream.active) draw();
        else clearInterval(id);
      }, 250);
      draw();
      return stream;
    },
  },
});
