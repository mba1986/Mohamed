import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const rel=JSON.parse(read('release-version.json')),guide=JSON.parse(read('guide-release.json')),app=read('v6/app-beta3.js'),sw=read('sw.js'),html=read('guide.html');
const require=(condition,message)=>{if(!condition)throw new Error(message)};
require(rel.version===guide.version,'Review and update the guide before releasing.');
require(app.includes("const GUIDE_VERSION22='"+rel.version+"'"),'In-app guide release mismatch.');
require(app.includes("const VERSION='"+rel.version+"'"),'Application release mismatch.');
require(sw.includes("dafati-v"+rel.version),"PWA cache release mismatch.");
require(Array.isArray(guide.reviewedTopics)&&guide.reviewedTopics.length>=6,'Missing reviewed guide topics');
for(const topic of guide.reviewedTopics)require(app.includes("['"+topic+"',"),"Missing topic: "+topic);
require(html.includes("https://mba1986.github.io/Mohamed/"),'Guide application link missing');
require(!html.includes("dafati.qa"),'Unapproved guide domain');

const review=guide.review;
require(typeof guide.reviewRevision==='string'&&guide.reviewRevision.trim(),'Missing guide review revision.');
require(review&&['user-facing','internal-only'].includes(review.classification),'Classify changes before release.');
for(const key of ['summary','pdfReason','ownerApproval'])require(typeof review[key]==='string'&&review[key].trim(),'Missing guide review field: '+key);
require(['updated','unchanged'].includes(review.publicGuide),'Review public guide.');
require(['updated','unchanged'].includes(review.illustratedPdf),'Review approved illustrated PDF.');
require(Array.isArray(review.topics)&&review.topics.every(t=>guide.reviewedTopics.includes(t)),'Invalid affected guide topics.');
if(review.classification==='user-facing')require(review.topics.length>0,'Review affected bilingual guide topics.');
const files=sw.match(/const FILES=\[([^\]]+)\]/);
require(files,'Missing PWA file manifest.');
const tracked=['sw.js',...Array.from(files[1].matchAll(/'\.\/([^']*)'/g),m=>m[1]).filter(Boolean)];
require(tracked.includes('index.html')&&tracked.includes('guide.html')&&tracked.includes('v6/app-beta3.js'),'Missing core reviewed files.');
require(guide.reviewedFiles&&typeof guide.reviewedFiles==='object','Missing reviewed file fingerprints.');
for(const path of new Set(tracked)){
 require(/^[a-f0-9]{40}$/.test(guide.reviewedFiles[path]||''),'Review new runtime file: '+path);
 const bytes=readFileSync(new URL('../'+path,import.meta.url));
 const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 require(sha===guide.reviewedFiles[path],'Runtime file changed without guide review: '+path);
}
const lessonSource=app.match(/const guideLessons21=(\[[\s\S]*?\n\]);/);
require(lessonSource,'Missing guide lesson list.');
const lessons=runInNewContext(lessonSource[1],Object.create(null),{timeout:1000});
for(const topic of guide.reviewedTopics){
 const lesson=lessons.find(x=>x[0]===topic);
 require(lesson&&lesson.length===5&&typeof lesson[1]==='string'&&typeof lesson[2]==='string'&&Array.isArray(lesson[3])&&Array.isArray(lesson[4])&&lesson[3].length>0&&lesson[3].length===lesson[4].length&&[...lesson[3],...lesson[4]].every(x=>typeof x==='string'&&x.trim()),'Incomplete bilingual guide topic: '+topic);
}
execFileSync(process.execPath,['--check',new URL('../v6/app-beta3.js',import.meta.url).pathname],{stdio:'inherit'});
console.log('Guide release checks passed: '+rel.version+' / '+guide.reviewRevision);
