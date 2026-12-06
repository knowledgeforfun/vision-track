// VISION TRACK web analytics. Install only on websites you own/manage.
(function(){
 const s=document.currentScript;if(!s)return;
 const siteId=s.dataset.siteId,endpoint=s.dataset.endpoint;if(!siteId||!endpoint)return;
 const ua=navigator.userAgent||"";
 const device=/iPad|Tablet/i.test(ua)?"Tablet":/Mobi|Android/i.test(ua)?"Mobile":"Desktop";
 const browser=/Edg\//.test(ua)?"Edge":/Chrome\//.test(ua)?"Chrome":/Firefox\//.test(ua)?"Firefox":/Safari\//.test(ua)?"Safari":"Other";
 let sid;try{sid=sessionStorage.getItem("vt_sid");if(!sid){sid=crypto.randomUUID();sessionStorage.setItem("vt_sid",sid)}}catch(e){sid="unavailable"}
 function send(event_name,event_label=""){const payload={site_id:siteId,event_name,event_label,page_url:location.href.slice(0,1400),referrer:document.referrer.slice(0,800),device,browser,session_id:sid};fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),keepalive:true}).catch(()=>{})}
 send("page_view");
 document.addEventListener("click",e=>{const el=e.target.closest("a,button,[data-track]");if(!el)return;send("click",(el.dataset.track||el.innerText||el.getAttribute("aria-label")||"click").trim().slice(0,100))},true);
 window.VisionTrack={track:(name,label="")=>send(String(name).slice(0,60),String(label).slice(0,100))};
})();
