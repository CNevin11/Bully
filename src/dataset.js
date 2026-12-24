// The only image persistence path is explicit opt-in capture. IndexedDB stores
// JPEG crops locally; no server, uploads, or credentials.
const NAME='bully-camera-dataset-v1';
let promise;
function open(){if(!globalThis.indexedDB)return Promise.reject(Error('IndexedDB unavailable'));if(!promise)promise=new Promise((resolve,reject)=>{const req=indexedDB.open(NAME,1);req.onupgradeneeded=()=>req.result.createObjectStore('samples',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});return promise}
async function store(mode,fn){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction('samples',mode),s=t.objectStore('samples');let result;try{const r=fn(s);if(r)r.onsuccess=()=>{result=r.result}}catch(e){reject(e);return}t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Storage aborted'))})}
export const countSamples=()=>store('readonly',s=>s.count());
export async function saveSample(sample){if(await countSamples()>=300)throw Error('Dataset limit reached (300). Export and delete samples before continuing.');return store('readwrite',s=>s.add(sample))}
export const allSamples=()=>store('readonly',s=>s.getAll());
export const deleteSamples=()=>store('readwrite',s=>s.clear());
function blobToBase64(blob){if(!blob)return Promise.resolve(null);return new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=()=>reject(f.error);f.readAsDataURL(blob)})}
export async function exportDataset(){const samples=await allSamples();const out=[];for(const {before,after,...metadata} of samples){out.push({...metadata,beforeImage:await blobToBase64(before),afterImage:await blobToBase64(after)})}return{schema:'bully-camera-dataset-v1',exportedAt:new Date().toISOString(),samples:out}}
