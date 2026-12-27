export function required(html){
 return [...new Set(Array.from(String(html||'').matchAll(/ data-risk="(glass|wash)"/g),m=>m[1]))]
}
