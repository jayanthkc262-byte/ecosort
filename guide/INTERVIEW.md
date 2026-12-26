# Portfolio and interview guide

## Resume description

**EcoSort | Python, React, ONNX Runtime, FastAPI, SQLite, WebAssembly**

- Developed a waste recognition platform with on-device inference, live and still capture, multi-item scanning, batch processing, private history and a human review queue.
- Trained three neural classification heads on shared MobileNetV3 features and increased top-1 accuracy from 86.73% to 91.09% on the same 505 held-out TrashNet images. Reached 89.28% on 718 held-out RealWaste images across the six shared categories.
- Validated browser and Python decisions on 18 classification fixtures and 27 detector inputs. Added private account storage, deletion and PDF and CSV reports.

Use these lines only for work you understand and can demonstrate. Credit your team and AI assistance where appropriate. Do not describe the project as a detector for every waste type.

## Two-minute demonstration

Open the public site and enter as a guest. Choose Scene and try the sample. Inspect a numbered crop and show how to select a missed item manually. For a live demonstration, disable Auto scan, capture one item, retake and confirm. Upload one photo you have just taken. Open Analytics and export History. End with the two evaluation tables and explain the limits of image-level classification.

## Technical questions

**Why did you replace the original model?** The baseline scored well on TrashNet but struggled with RealWaste scenes. I compared frozen encoders with similarly trained linear readouts. MobileNetV3 had the best domain-balanced validation log loss. The final three-head configuration reduced it further.

**What was trained?** The pretrained image encoder stayed frozen. Three small nonlinear classifiers learned six material labels. A binary classifier learned when food, vegetation or textiles might be present. A secondary classifier suggests one of those labels for human verification. A separate head now checks for batteries, footwear and electronics. A trained convolutional head locates objects on top of frozen SSDLite features.

**How does the updated design reduce latency?** One encoder pass supplies all three heads. The browser runs the graph in a worker, and the local API caches the session and head. Warm latency improved in a CPU benchmark. The larger web payload can still slow a first visit.

**How do accuracy and confidence differ?** Accuracy measures a fraction of correctly predicted labelled images. Confidence is a model score for a single prediction. Temperature scaling uses held-out validation logits and does not guarantee correctness on unfamiliar inputs.

**How do you prevent leakage?** Check SHA-256 digests before splitting, keep mirrors in their parent partition, train on training rows and use validation for selection. Image-level partitions cannot exclude every near-duplicate or location effect.

**What happens when a user disagrees?** The original model label is kept. A separate one-time correction is linked to that prediction. Labelling alone never updates a production model.

**What would you build next?** Collect a new camera-specific evaluation set with permission, separate scenes across folds, measure low-light and mixed-item errors, and compare against the current 39.43% multi-item recall. Measure how often items are both located and correctly classified.
