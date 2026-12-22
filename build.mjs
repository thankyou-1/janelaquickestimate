import {mkdir,copyFile} from "node:fs/promises";
await mkdir("dist/Review page",{recursive:true});
for(const path of [
  "index.html","badge-room.css","view-signal.js","connect.html","card-fields.mjs","connect.mjs","connect-steps.mjs","estimate-view.html","refer.html","sign.html","privacy-policy.html","terms.html",
  "public-reviews.mjs","nearby.mjs","logo.png","zip-centers.json","Review page/index.html","Review page/app.js",
  "Review page/logo.png","Review page/style.css"
])await copyFile(path,"dist/"+path);
for(const file of ["leaflet.js","leaflet.css","leaflet.js.map"])await copyFile("node_modules/leaflet/dist/"+file,"dist/"+file);
await copyFile("node_modules/leaflet/LICENSE","dist/leaflet-LICENSE.txt");
await copyFile("portfolio.mjs","dist/portfolio.mjs");
await copyFile("home.svg","dist/home.svg");
