import {cp,mkdir,copyFile} from "node:fs/promises";
await mkdir("dist/Review page",{recursive:true});
for(const path of [
  "house-wash.png","driveway.jpg","windows.png","window-before.webp","window-after.webp","gutter-example.png","index.html","club.html","club.mjs","site.css","quote.mjs","chat.mjs","estimate.mjs","offers.mjs","lead.mjs","progress.mjs","review.html","review.mjs","review-words.mjs","review-send.mjs","public-reviews.mjs","nearby.mjs","portfolio.mjs","zip-centers.json",
  "badge-room.css","view-signal.js","connect.html","card-fields.mjs","connect.mjs","connect-steps.mjs","estimate-view.html","refer.html","sign.html","privacy-policy.html","terms.html",
  "logo.png","logo.webp","share.jpg","home.svg","Review page/index.html"
])await copyFile(path,"dist/"+path);
await cp("home","dist/home",{recursive:true});
for(const file of ["leaflet.js","leaflet.css","leaflet.js.map"])await copyFile("node_modules/leaflet/dist/"+file,"dist/"+file);
await copyFile("node_modules/leaflet/LICENSE","dist/leaflet-LICENSE.txt");
