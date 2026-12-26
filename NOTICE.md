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

## Current model and historical baseline

The previous notes describe the supplied baseline. Its graph and fitted head now live in `model/legacy.onnx` and `model/legacy.npz`. Original sample attributions remain applicable. The current encoder uses TorchVision MobileNetV3 Large with IMAGENET1K_V2 weights. The output classifier was removed and three hidden layers were fused into the exported inference graph. See [TorchVision licence](docs/licenses/TorchVision.txt) and [browser credits](docs/credits.txt) for all additional sample IDs, art provenance and dependency notices.

RealWaste was created by Sam Single, Saeid Iranmanesh and Raad Raad (2023). [UCI dataset and DOI](https://doi.org/10.24432/C5SS4G) · [author repository](https://github.com/sam-single/realwaste). RealWaste images were partitioned, decoded, resized, mirrored and used for fitting and evaluation. The archive README specifies [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), while UCI lists CC BY 4.0. This educational release applies the noncommercial, attribution and share-alike conditions to RealWaste-derived artifacts. Resolve the discrepancy and check upstream weight rights before commercial use. RealWaste photos are excluded from the distribution.

The studio sample and login illustration are AI-generated images. They were excluded from fitting and evaluation. They have no role in establishing accuracy. The assistant uses general sorting information, including [EPA common recyclables](https://www.epa.gov/recycle/how-do-i-recycle-common-recyclables). Local collection rules must be checked separately.


## Camera and supplementary review models

The item locator uses TorchVision SSDLite COCO features and a new convolutional head trained on Student Garbage Classifier data. The unchanged five-bottle tuning example and dataset attribution appear in [browser credits](docs/credits.txt). The camera overlays boxes at runtime. The additional review head uses battery and footwear examples from Mostafa Mohamed's Garbage Classification dataset and electronics from akshat103's E-Waste Image Dataset. [Vision notes](guide/VISION.md) cover partitioning, processing and limitations. The data archives remain separate from this distribution.
