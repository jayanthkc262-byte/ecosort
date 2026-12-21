"""MobileNetV2 image features and a six-way classifier, for offline CPU use."""
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent
LABELS = ('cardboard', 'glass', 'metal', 'paper', 'plastic', 'trash')
MEAN = np.float32([0.485, 0.456, 0.406])
STD = np.float32([0.229, 0.224, 0.225])


def prepare(raw):
    with Image.open(BytesIO(raw), formats=['JPEG', 'PNG', 'WEBP']) as image:
        if image.width * image.height > 16_000_000 or min(image.size) < 32:
            raise ValueError('Choose an image at least 32 pixels wide and tall, up to 16 megapixels.')
        image = ImageOps.exif_transpose(image).convert('RGB')
        image = image.resize((224, 224), Image.Resampling.BILINEAR)
        arr = np.asarray(image, dtype=np.float32)
    return ((arr / 255.0 - MEAN) / STD).transpose(2, 0, 1)


def engine():
    options = ort.SessionOptions()
    options.intra_op_num_threads = 3
    return ort.InferenceSession(str(ROOT / 'model/features.onnx'), options,
                                providers=['CPUExecutionProvider'])


def embeddings(session, images):
    batch = np.stack(images)
    inputs = np.concatenate([batch, batch[:, :, :, ::-1]], axis=0)
    x = session.run(None, {'input': inputs})[0]
    return (x[:len(batch)] + x[len(batch):]) * 0.5


def predict(session, raw):
    x = embeddings(session, [prepare(raw)])[0]
    with np.load(ROOT / 'model/head.npz', allow_pickle=False) as model:
        z = (model['weights'] @ x + model['bias']) / model['temperature']
    p = np.exp(z - z.max())
    return dict(zip(LABELS, (p / p.sum()).tolist()))
