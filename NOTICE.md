# Sources and modifications

- The six local example photos come from [TrashNet](https://github.com/garythung/trashnet), by Gary Thung and Mindy Yang. The repository's MIT license is in [TrashNet.txt](licenses/TrashNet.txt). The split manifest identifies the public dataset files. The original test photos corresponding to the samples are listed below.
- The frozen feature extractor is derived from [ONNX Model Zoo MobileNetV2-12](https://github.com/onnx/models/tree/main/validated/vision/classification/mobilenet). The original model documentation specifies the [Apache License 2.0](licenses/Apache-2.0.txt). This build cuts the model at the 1,280-dimensional feature tensor 472, declares its output shape and replaces the original classifier with a separately fitted six-class head. The original architecture was described by Sandler et al., MobileNetV2, CVPR 2018.
- Local copies of React and ReactDOM 18.3.1 come from their npm packages. The MIT notices for [React](licenses/React.txt) and [ReactDOM](licenses/ReactDOM.txt) are bundled.
- This is an AI-assisted reimplementation of the project idea using public material. All reported results are for this implementation.

## Sample provenance

- cardboard.jpg — dataset-resized/cardboard/cardboard290.jpg
- glass.jpg — dataset-resized/glass/glass183.jpg
- metal.jpg — dataset-resized/metal/metal166.jpg
- paper.jpg — dataset-resized/paper/paper140.jpg
- plastic.jpg — dataset-resized/plastic/plastic13.jpg
- trash.jpg — dataset-resized/trash/trash123.jpg


## Browser edition

The [static site](docs/) also includes the TrashNet image `dataset-resized/plastic/plastic393.jpg` as `images/bottle.jpg`. See [browser credits](docs/credits.txt) for the ONNX Runtime Web attribution, [MIT license](docs/licenses/ORT.txt) and [third-party notices](docs/licenses/ThirdPartyNotices.txt). The browser implementation decompresses a copy of the feature extractor and reads the trained classifier in binary form.
