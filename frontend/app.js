const API = (window.VISION_TRACK_API || "").replace(/\/$/,"");
const $ = id => document.getElementById(id);
let token = localStorage.getItem("vt_token") || "";
let me = null, qrRows = [], siteRows = [], activeQR = null, selectedSnippet = "";
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date = s => new Date(s).toLocaleString();
function say(id,t){$(id).textContent=t||""}
function setBanner(){ $("setupBanner").classList.toggle("hidden",API.startsWith("http") && !API.includes("YOUR-RENDER")); }
setBanner();
async function api(path, opts={}) {
  if(!API || API.includes("YOUR-RENDER")) throw new Error("Backend URL is not configured in frontend/config.js.");
  const headers = {...(opts.headers||{})};
  if(token) headers.Authorization = "Bearer "+token;
  if(opts.body) headers["Content-Type"]="application/json";
  const res = await fetch(API+path,{...opts,headers});
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || "Request failed ("+res.status+")");
  return data;
}
function authUI(){
 const logged=!!token;
 $("auth").classList.toggle("hidden",logged);$("app").classList.toggle("hidden",!logged);$("logout").classList.toggle("hidden",!logged);
 $("account").textContent=me?.email|| (logged?"Signed in":"Not signed in");
}
async function start(){
 if(!token){authUI();return}
 try{me=await api("/api/me");authUI();await refreshAll()}catch(e){token="";localStorage.removeItem("vt_token");me=null;authUI()}
}
$("loginBtn").onclick=async()=>{try{const d=await api("/api/auth/login",{method:"POST",body:JSON.stringify({email:$("email").value,password:$("password").value})});token=d.token;localStorage.setItem("vt_token",token);await start();say("authMsg","Signed in.")}catch(e){say("authMsg",e.message)}};
$("registerBtn").onclick=async()=>{try{const d=await api("/api/auth/register",{method:"POST",body:JSON.stringify({email:$("email").value,password:$("password").value})});token=d.token;localStorage.setItem("vt_token",token);await start();say("authMsg","Account created.")}catch(e){say("authMsg",e.message)}};
$("logout").onclick=()=>{token="";me=null;localStorage.removeItem("vt_token");authUI()};
document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>openPage(b.dataset.page));
document.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openPage(b.dataset.open));
function openPage(name){document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));$(name+"Page").classList.remove("hidden");document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.page===name));$("pageHeading").textContent=({overview:"Overview",qrs:"Dynamic QR Codes",websites:"Websites",analytics:"Analytics"})[name];if(token)refreshAll()}
async function refreshAll(){await Promise.all([loadStats(),loadQRs(),loadSites(),loadReports()])}
$("qrForm").onsubmit=async e=>{e.preventDefault();try{const q=await api("/api/qrs",{method:"POST",body:JSON.stringify({name:$("qrName").value,destination_url:$("qrDestination").value})});$("qrName").value="";$("qrDestination").value="";say("qrMsg","QR created. Download and test it after deployment.");showQR(q);await refreshAll()}catch(e){say("qrMsg",e.message)}};
function qrRedirectUrl(slug){return API+"/r/"+encodeURIComponent(slug)}
async function showQR(q){activeQR=q;$("modalName").textContent=q.name;const url=qrRedirectUrl(q.slug);$("modalUrl").textContent=url;await QRCode.toCanvas($("qrCanvas"),url,{width:216,margin:2,errorCorrectionLevel:"H"});$("qrModal").classList.remove("hidden")}
$("closeModal").onclick=()=>$("qrModal").classList.add("hidden");
$("download").onclick=()=>{const a=document.createElement("a");a.download=(activeQR?.name||"vision-track-qr").replace(/[^a-z0-9-_]/gi,"-")+".png";a.href=$("qrCanvas").toDataURL("image/png");a.click()};
$("copyUrl").onclick=async()=>{await navigator.clipboard.writeText($("modalUrl").textContent);$("copyUrl").textContent="Copied"};
async function loadQRs(){try{qrRows=await api("/api/qrs");$("qrList").innerHTML=qrRows.length?`<table><thead><tr><th>QR CODE</th><th>DESTINATION</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>${qrRows.map(q=>`<tr><td><b>${esc(q.name)}</b><br><small>${esc(q.slug)}</small></td><td><input id="dest-${q.id}" value="${esc(q.destination_url)}"></td><td>${q.enabled?"Active":"Paused"}</td><td><button class="act" onclick="saveQR('${q.id}')">Save URL</button><button class="act" onclick="openQR('${q.id}')">Show QR</button><button class="act" onclick="pauseQR('${q.id}',${!q.enabled})">${q.enabled?"Pause":"Activate"}</button></td></tr>`).join("")}</tbody></table>`:'<p class="sub">No QR codes yet.</p>'}catch(e){$("qrList").textContent=e.message}}
window.saveQR=async id=>{try{await api("/api/qrs/"+id,{method:"PATCH",body:JSON.stringify({destination_url:$("dest-"+id).value})});alert("Destination updated. QR remains unchanged.");await refreshAll()}catch(e){alert(e.message)}};
window.openQR=id=>showQR(qrRows.find(q=>q.id===id));
window.pauseQR=async(id,enabled)=>{try{await api("/api/qrs/"+id,{method:"PATCH",body:JSON.stringify({enabled})});await refreshAll()}catch(e){alert(e.message)}};
$("siteForm").onsubmit=async e=>{e.preventDefault();try{const s=await api("/api/sites",{method:"POST",body:JSON.stringify({name:$("siteName").value,domain:$("siteDomain").value})});$("siteName").value="";$("siteDomain").value="";selectedSnippet=makeSnippet(s.id);$("snippet").textContent=selectedSnippet;say("siteMsg","Website added. Install its tracking snippet.");await refreshAll()}catch(e){say("siteMsg",e.message)}};
function makeSnippet(id){return `<script async src="https://knowledgeforfun.github.io/vision-track/tracker.js" data-site-id="${id}" data-endpoint="${API}/api/track"></script>`}

async function loadSites(){
  try {
    siteRows = await api("/api/sites");
    $("siteList").innerHTML = siteRows.length
      ? `<table>
          <thead><tr>
            <th>NAME</th><th>DOMAIN</th><th>ID</th><th>ACTION</th>
          </tr></thead>
          <tbody>
            ${siteRows.map(s => `
              <tr>
                <td>${esc(s.name)}</td>
                <td>${esc(s.domain)}</td>
                <td><small>${esc(s.id)}</small></td>
                <td>
                  <button class="act" onclick="getSnippet('${s.id}')">Get snippet</button>
                  <button class="act" onclick="deleteSite('${s.id}')">Delete</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>`
      : '<p class="sub">No websites added.</p>';
  } catch(e) {
    $("siteList").textContent = e.message;
  }
}

window.deleteSite = async id => {
  const site = siteRows.find(s => s.id === id);
  if (!site) return;

  if (!confirm(`Delete website "${site.name}"?\n\nIts analytics history will also be permanently deleted.`)) return;

  try {
    await api("/api/sites/" + id, { method: "DELETE" });
    selectedSnippet = "";
    $("snippet").textContent = "Select a website to generate its tracking snippet.";
    say("siteMsg", "Website deleted successfully.");
    await refreshAll();
  } catch(e) {
    alert(e.message);
  }
};

window.getSnippet=id=>{selectedSnippet=makeSnippet(id);$("snippet").textContent=selectedSnippet};
$("copySnippet").onclick=async()=>{if(!selectedSnippet)return alert("Select a website first.");await navigator.clipboard.writeText(selectedSnippet);$("copySnippet").textContent="Copied"};
async function loadStats(){try{const s=await api("/api/stats");$("sQrs").textContent=s.qrs;$("sScans").textContent=s.scans;$("sEvents").textContent=s.events;$("sSites").textContent=s.sites;$("aScans").textContent=s.scans;$("aViews").textContent=s.page_views;$("aClicks").textContent=s.clicks;$("aSites").textContent=s.sites}catch(e){}}
async function loadReports(){try{const [q,w]=await Promise.all([api("/api/reports/qr"),api("/api/reports/web")]);$("qrReport").innerHTML=q.length?`<table><thead><tr><th>QR</th><th>SCANS</th></tr></thead><tbody>${q.map(x=>`<tr><td>${esc(x.name)}</td><td>${x.scans}</td></tr>`).join("")}</tbody></table>`:'<p class="sub">No QR scan data yet.</p>';$("webReport").innerHTML=w.length?`<table><thead><tr><th>EVENT</th><th>PAGE</th><th>DEVICE</th><th>TIME</th></tr></thead><tbody>${w.map(x=>`<tr><td>${esc(x.event_name)}</td><td>${esc(x.page_url)}</td><td>${esc(x.device||"")}</td><td>${esc(date(x.created_at))}</td></tr>`).join("")}</tbody></table>`:'<p class="sub">No web events yet.</p>';$("recent").innerHTML=q.length?`<table><thead><tr><th>QR</th><th>SCANS</th></tr></thead><tbody>${q.slice(0,8).map(x=>`<tr><td>${esc(x.name)}</td><td>${x.scans}</td></tr>`).join("")}</tbody></table>`:'<p class="sub">No scan activity yet.</p>'}catch(e){}}
start();
