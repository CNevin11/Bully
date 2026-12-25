export function spokenScore(token){
 if(token==='M')return 'Miss';
 if(token==='25')return 'Outer bull, 25';
 if(token==='50')return 'Bullseye, 50';
 if(!/^[SDT](?:[1-9]|1[0-9]|20)$/.test(token))return '';
 return ({S:'Single',D:'Double',T:'Treble'})[token[0]]+' '+token.slice(1);
}
export function createScoreVoice(host=globalThis,onStatus=()=>{}){
 const supported=!!(host.speechSynthesis&&host.SpeechSynthesisUtterance);
 let enabled=true;const pending=new Set();
 function speak(message){
  if(!enabled||!supported||!message)return false;
  try{
   const u=new host.SpeechSynthesisUtterance(message);
   u.lang='en-GB';u.rate=1.12;
   const voices=host.speechSynthesis.getVoices?.()||[];
   const voice=voices.find(v=>v.localService&&v.lang==='en-GB')||voices.find(v=>v.localService&&v.lang?.startsWith('en'));
   if(voice)u.voice=voice;
   pending.add(u);
   u.onstart=()=>onStatus('Voice active');
   u.onend=()=>pending.delete(u);
   u.onerror=e=>{pending.delete(u);if(e.error!=='canceled'&&e.error!=='interrupted')onStatus('Voice unavailable. Tap Test voice and check volume.')};
   host.speechSynthesis.speak(u);return true;
  }catch{onStatus('Voice unavailable. Tap Test voice and check volume.');return false}
 }
 function cancel(){try{host.speechSynthesis?.cancel?.()}catch{}pending.clear()}
 return {supported,speak,announce:t=>speak(spokenScore(t)),test:()=>speak('Bully. Treble 20.'),cancel,setEnabled(v){enabled=!!v;if(!enabled)cancel();onStatus(enabled?'Tap Test voice before throwing.':'Voice off')}};
}
