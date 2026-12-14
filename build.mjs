import {mkdir,copyFile} from "node:fs/promises";
await mkdir("dist/Review page",{recursive:true});
for(const path of [
  "index.html","estimate-view.html","refer.html","sign.html","privacy-policy.html","terms.html",
  "public-reviews.mjs","nearby.mjs","logo.png","zip-centers.json","Review page/index.html","Review page/app.js",
  "Review page/logo.png","Review page/style.css"
])await copyFile(path,"dist/"+path);
