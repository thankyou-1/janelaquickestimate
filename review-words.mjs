// Short true-to-life sentences a customer can tap instead of facing an empty box. All of it stays editable.
export const GOOD=[
  ["On time","Kyle showed up right on time."],
  ["Windows look great","My windows look brand new."],
  ["House looks new","The house looks so much better."],
  ["Driveway came clean","The driveway came out great."],
  ["Easy to talk to","Kyle was friendly and easy to talk to."],
  ["Careful with my things","Kyle was careful around my plants and furniture."],
  ["Fair price","The price was fair."],
  ["Easy to book","It was easy to get on the schedule."],
  ["I'd call again","I'll be calling again."]
];
export const FIX=[
  ["Missed a spot","Some spots were missed."],
  ["Came late","The crew came later than planned."],
  ["Price changed","The price was different from what I expected."],
  ["Hard to reach","It was hard to get in touch."],
  ["Something got damaged","Something was damaged during the work."]
];
export const STARTS=["What I noticed first was ","Before Kyle came, ","If a neighbor asked me, I'd say ","One thing that could be better is "];
export function toggleWords(text,sentence,on){
  if(on)return text.includes(sentence)?text:[text.trim(),sentence].filter(Boolean).join(" ");
  const at=text.indexOf(sentence);
  if(at<0)return text;
  const before=text.slice(0,at).trimEnd(),after=text.slice(at+sentence.length).replace(/^ +/,"");
  return before&&after?before+" "+after:before||after;
}
// A tapped starter only counts once the customer has finished it. One left hanging comes out before anything is posted.
const plain=s=>s.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),hanging=new RegExp(`(?:${STARTS.map(plain).join("|")})[\\s.,…]*(?=$|${[...GOOD,...FIX].map(r=>r[1]).concat(STARTS).map(plain).join("|")})`,"g");
export const finished=text=>text.replace(hanging,"").trim();
export function startWith(text,start){
  const before=finished(text);
  return (before?before+" ":"")+start;
}
