const fs = require("fs"),
  lucide = require("lucide");
const names =
  "Minimize2 FlashlightOff LogOut EyeOff UserRound ScanLine ChartNoAxesCombined History ListChecks Cpu Settings Moon Sun Camera ImagePlus Images Image Upload CloudUpload Maximize2 X CircleCheck Check ChevronDown ChevronRight Leaf Recycle Info CircleHelp CheckCheck Clock Clock3 FlaskConical Languages Sparkles Trash2 Download FileText FileSpreadsheet Menu SlidersHorizontal RefreshCw CircleAlert TriangleAlert Zap ShieldCheck Lock KeyRound Timer Activity CircleStop Aperture SwitchCamera CircleDashed Package Wine Newspaper CupSoda Milk PackageOpen Can Send MessageCircle Bot Search ListFilter CalendarDays PencilLine Lightbulb CircleCheckBig Scan Barcode ScanEye Ellipsis Star PanelsTopLeft ChartColumn Big Small ZoomIn ZoomOut RotateCw ClipboardCheck Layers3 SquareStack LoaderCircle Monitor Smartphone ShieldQuestion FlaskRound ScanSearch Gauge FileDown LayoutDashboard ArrowDownToLine BookOpen Database HardDrive Server Settings2 MessageSquareText Eye XCircle BadgeCheck ClipboardList SquarePen ArrowUpRight CameraOff CheckCircle2 RefreshCcw WifiOff Expand ImageUp Boxes Trash BookMarked HelpCircle History CheckSquare2 CircleGauge Files FolderOpen ListRestart PanelLeft Close CircleUser Headphones Radio Flashlight ScanBarcode Layers CirclePlus ChartPie BarChart3 ScanText GalleryHorizontalEnd Focus Move Expand Cloud CheckCheck ThumbsUp ThumbsDown Globe Grip RotateCcw Contrast SunMedium CloudCheck FileCheck2 WandSparkles CircleDot Waypoints HandHeart Droplets BadgeInfo CircleX UserRoundCheck Pencil Eraser HelpCircle AlertCircle EllipsisVertical".split(
    " ",
  );
const map = Object.fromEntries(
  names.filter((k) => lucide[k]).map((k) => [k, lucide[k][2]]),
);
let source = fs.readFileSync("src/ui.jsx", "utf8");
for (const [, key] of source.matchAll(/<I n="(\w+)"/g))
  if (!map[key]) throw Error("Icon missing " + key);
fs.writeFileSync("src/icons.json", JSON.stringify(map));
require("esbuild").buildSync({
  entryPoints: ["src/ui.jsx"],
  bundle: true,
  external: ["./engine/classifier.mjs", "./report.mjs"],
  format: "esm",
  target: "es2020",
  minify: true,
  outfile: "docs/studio-camera.js",
});
